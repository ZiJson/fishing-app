#!/usr/bin/env python3
"""Generate AI pixel-art fish as Aseprite atlas via xAI grok-imagine-image-2.0.

Primary output under assets/<sample-id>/<W>x<H>/:
  fish.png   — single horizontal atlas
  fish.json  — Aseprite hash export with meta.frameTags

Tags (left→right): idle1 idle2 idle3 swim1 swim2 turn1 turn2
Local frame 0 of every tag = shared neutral rest for handoffs.

Raw intermediates stay in scripts/_ai_<sample-id>_raw/ (pose frames gitignored).
base.png in that raw dir is retained after a successful run (never unlinked/cleaned).
Does NOT write idle/swim/turn-sheet.png.

Requires: XAI_API_KEY, pillow. Never prints the API key.

Examples:
  python3 scripts/generate-ai-fish-sheets.py --species bass --from-reference
  python3 scripts/generate-ai-fish-sheets.py --species shark --reuse-raw
  python3 scripts/generate-ai-fish-sheets.py --species trout --only-missing
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import shutil
import sys
import time
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.x.ai/v1/images"
MODEL = "grok-imagine-image-2.0"

RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]

# --- Pose tags (must match fish.json meta.frameTags / TS catalog) ---
ATLAS_TAGS: list[dict] = [
    {"id": "idle1", "frames": 4, "mouth": "closed", "label": "closed fins", "duration": 125},
    {"id": "idle2", "frames": 6, "mouth": "open-close", "label": "mouth open-close", "duration": 125},
    {"id": "idle3", "frames": 4, "mouth": "closed", "label": "fin flick closed", "duration": 125},
    {"id": "swim1", "frames": 6, "label": "cruise S-curve", "duration": 100},
    {"id": "swim2", "frames": 6, "label": "deep / aggressive wag", "duration": 83},
    {"id": "turn1", "frames": 5, "label": "standard SE→front→SW", "duration": 120},
    {"id": "turn2", "frames": 5, "label": "banked / tight roll", "duration": 110},
]
IDLE_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("idle")]
SWIM_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("swim")]
TURN_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("turn")]
ATLAS_FRAME_COUNT = sum(t["frames"] for t in ATLAS_TAGS)  # 36
IDLE_SHEET_FRAMES = sum(v["frames"] for v in IDLE_VARIANTS)
SWIM_SHEET_FRAMES = sum(v["frames"] for v in SWIM_VARIANTS)
TURN_SHEET_FRAMES = sum(v["frames"] for v in TURN_VARIANTS)

CHROMA = (255, 0, 255)
# Model often emits impure hot-pink screens (~#E8019F), not perfect #FF00FF.
# Key via edge flood-fill so rose/coral body paint is not punched out.
CHROMA_TOL = 48
CHROMA_G_MAX = 72
NO_TEXT = (
    " Absolutely no text, letters, numbers, captions, labels, watermarks, or UI "
    "anywhere in the image. Only the fish sprite on solid pure magenta #FF00FF."
)
# Appended to every idle/swim frame so tags never flip mid-loop.
FACE_RIGHT_LOCK = (
    " ORIENTATION LOCK: full side view facing RIGHT only — head and snout on the "
    "RIGHT side of the frame, tail on the LEFT. Do NOT mirror, flip, face left, "
    "or show a frontal/three-quarter turn. Keep the same facing as the reference."
)

SPECIES_PRESETS: dict[str, tuple[str, str, str]] = {
    "bass": (
        "largemouth bass",
        "bass-ai",
        "16-bit era indie game pixel art sprite of one adult largemouth bass "
        "(Micropterus salmoides, 大嘴黑鱸). Olive-green back fading to cream belly, "
        "dark lateral blotches, oversized jaw, spiny then soft dorsal fins, "
        "forked caudal fin, visible eye with dark iris. Hard chunky pixels, limited "
        "palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, no blur, "
        "no photorealism. Flat solid pure magenta #FF00FF background (chroma key).",
    ),
    "trout": (
        "rainbow trout",
        "trout-ai",
        "16-bit era indie game pixel art sprite of one adult rainbow trout "
        "(Oncorhynchus mykiss). Opaque silvery-olive body with a rose/coral lateral "
        "stripe (NOT pure magenta #FF00FF — that color is background only), small dark "
        "spots on back and dorsal/caudal fins, soft adipose fin hint, forked tail. "
        "Body fill must stay opaque (no holes). Hard chunky pixels, limited palette "
        "(~24 colors), crisp 1-pixel outline, no anti-aliasing. Flat solid pure magenta "
        "#FF00FF background (chroma key).",
    ),
    "shark": (
        "reef shark",
        "shark-ai",
        "16-bit era indie game pixel art sprite of one adult grey reef shark. "
        "Sleek grey dorsal fading to white belly, pointed snout, tall triangular "
        "dorsal fin, crescent caudal fin, visible eye, no cartoon smile. Hard chunky "
        "pixels, limited palette (~24 colors), crisp 1-pixel outline, no anti-aliasing. "
        "Flat solid pure magenta #FF00FF background (chroma key).",
    ),
}


def slugify(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return re.sub(r"-+", "-", s).strip("-") or "fish"


def api_key() -> str:
    key = os.environ.get("XAI_API_KEY", "").strip()
    if not key:
        print("ERROR: XAI_API_KEY missing", file=sys.stderr)
        sys.exit(2)
    return key


def post_json(path: str, payload: dict, timeout: int = 180) -> dict:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        f"{API}{path}",
        data=data,
        headers={
            "Authorization": f"Bearer {api_key()}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def b64_to_image(b64: str) -> Image.Image:
    return Image.open(BytesIO(base64.b64decode(b64))).convert("RGBA")


def generate(prompt: str, *, aspect_ratio: str = "2:1", quality: str = "medium") -> Image.Image:
    body = {
        "model": MODEL,
        "prompt": prompt,
        "n": 1,
        "aspect_ratio": aspect_ratio,
        "resolution": "1k",
        "quality": quality,
        "response_format": "b64_json",
    }
    print(f"  generate… ({len(prompt)} chars)")
    t0 = time.time()
    out = post_json("/generations", body)
    print(f"  done in {time.time() - t0:.1f}s")
    item = out["data"][0]
    if item.get("b64_json"):
        return b64_to_image(item["b64_json"])
    with urllib.request.urlopen(item["url"], timeout=60) as r:
        return Image.open(BytesIO(r.read())).convert("RGBA")


def edit(
    image: Image.Image,
    prompt: str,
    *,
    aspect_ratio: str = "2:1",
    quality: str = "medium",
) -> Image.Image:
    buf = BytesIO()
    image.convert("RGB").save(buf, format="JPEG", quality=92)
    data_url = "data:image/jpeg;base64," + base64.b64encode(buf.getvalue()).decode("ascii")
    body = {
        "model": MODEL,
        "prompt": prompt,
        "image": {"url": data_url, "type": "image_url"},
        "aspect_ratio": aspect_ratio,
        "resolution": "1k",
        "quality": quality,
        "response_format": "b64_json",
    }
    print(f"  edit… ({len(prompt)} chars)")
    t0 = time.time()
    out = post_json("/edits", body)
    print(f"  done in {time.time() - t0:.1f}s")
    item = out["data"][0]
    if item.get("b64_json"):
        return b64_to_image(item["b64_json"])
    with urllib.request.urlopen(item["url"], timeout=60) as r:
        return Image.open(BytesIO(r.read())).convert("RGBA")


def is_chroma_bg(r: int, g: int, b: int) -> bool:
    """Magenta / hot-pink screen colors (incl. impure model output).

    Rejects silver/grey (g high) and peach/coral body paint (g mid, lower B).
    """
    if g > CHROMA_G_MAX:
        return False
    if r < 150:
        return False
    # Near-pure #FF00FF
    if abs(r - 255) <= CHROMA_TOL and abs(b - 255) <= CHROMA_TOL:
        return True
    # Impure fuchsia/hot-pink screens (e.g. #E8019F): high R, low G, elevated B
    if b >= 90 and r >= 180 and (r + b) > (2 * g + 100) and (r - g) >= 120:
        return True
    return False


def chroma_key(img: Image.Image) -> Image.Image:
    """Remove screen BG via edge flood-fill — keep enclosed fish body (incl. rose)."""
    from collections import deque

    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size

    def is_bg_pixel(r: int, g: int, b: int, a: int) -> bool:
        if a < 8:
            return True
        if is_chroma_bg(r, g, b):
            return True
        # Near-white spill only (not trout silver mid-greys)
        if r >= 252 and g >= 252 and b >= 252:
            return True
        return False

    seen = bytearray(w * h)
    q: deque[tuple[int, int]] = deque()

    def enqueue(x: int, y: int) -> None:
        i = y * w + x
        if seen[i]:
            return
        r, g, b, a = px[x, y]
        if not is_bg_pixel(r, g, b, a):
            return
        seen[i] = 1
        q.append((x, y))

    for x in range(w):
        enqueue(x, 0)
        enqueue(x, h - 1)
    for y in range(h):
        enqueue(0, y)
        enqueue(w - 1, y)

    while q:
        x, y = q.popleft()
        px[x, y] = (0, 0, 0, 0)
        if x > 0:
            enqueue(x - 1, y)
        if x + 1 < w:
            enqueue(x + 1, y)
        if y > 0:
            enqueue(x, y - 1)
        if y + 1 < h:
            enqueue(x, y + 1)

    # Soft fringe: only clear remaining chroma-like pixels that touch transparency
    alpha = rgba.split()[-1]
    inv = Image.eval(alpha, lambda v: 255 - v)
    grow = inv.filter(ImageFilter.MaxFilter(3))
    grow_px = grow.load()
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            if grow_px[x, y] > 200:
                r, g, b, a = px[x, y]
                if a and is_chroma_bg(r, g, b):
                    px[x, y] = (0, 0, 0, 0)
    return rgba


def facing_hint(img: Image.Image) -> str | None:
    """Guess side-view facing from snout thinness. None if frontal/ambiguous."""
    alpha = img.split()[-1]
    box = alpha.getbbox()
    if not box:
        return None
    l, t, r, b = box
    bw, bh = r - l, b - t
    if bw < 8 or bh < 4:
        return None
    px = alpha.load()
    band = max(2, bw // 5)

    def max_col_h(x0: int, x1: int) -> int:
        best = 0
        for x in range(x0, x1):
            col = sum(1 for y in range(t, b) if px[x, y] > 16)
            if col > best:
                best = col
        return best

    left_h = max_col_h(l, l + band)
    right_h = max_col_h(r - band, r)
    # Frontal / rolled views look similarly thick on both ends
    if abs(left_h - right_h) < max(2, int(0.18 * max(left_h, right_h, 1))):
        return None
    # Thinner end = snout
    return "left" if left_h < right_h else "right"


def force_facing_right(img: Image.Image) -> Image.Image:
    """Mirror if side-view clearly faces left (idle/swim tags)."""
    hint = facing_hint(img)
    if hint == "left":
        return ImageOps.mirror(img)
    return img


def bbox_opaque(img: Image.Image, pad_frac: float = 0.06) -> tuple[int, int, int, int]:
    box = img.split()[-1].getbbox()
    if not box:
        return (0, 0, img.width, img.height)
    l, t, r, b = box
    pad_x = int((r - l) * pad_frac)
    pad_y = int((b - t) * pad_frac)
    return (
        max(0, l - pad_x),
        max(0, t - pad_y),
        min(img.width, r + pad_x),
        min(img.height, b + pad_y),
    )


def fit_frame(
    img: Image.Image,
    fw: int,
    fh: int,
    *,
    face_right: bool = False,
) -> Image.Image:
    keyed = chroma_key(img)
    if face_right:
        keyed = force_facing_right(keyed)
    cropped = keyed.crop(bbox_opaque(keyed))
    margin = max(1, min(fw, fh) // 16)
    max_w, max_h = fw - 2 * margin, fh - 2 * margin
    scale = min(max_w / cropped.width, max_h / cropped.height)
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    scaled = cropped.resize((nw, nh), Image.Resampling.NEAREST)
    canvas = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    canvas.alpha_composite(scaled, ((fw - nw) // 2, (fh - nh) // 2))
    return canvas


def assemble_sheet(frames: list[Image.Image], fw: int, fh: int) -> Image.Image:
    sheet = Image.new("RGBA", (fw * len(frames), fh), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.alpha_composite(fr, (i * fw, 0))
    return sheet


def save_png(path: Path, img: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)
    print(f"  wrote {path.relative_to(ROOT)} ({img.width}x{img.height})")


def generic_base_style(species_name: str, extra: str | None) -> str:
    extra_bit = f" {extra.strip()}" if extra and extra.strip() else ""
    return (
        f"16-bit era indie game pixel art sprite of one adult {species_name}."
        f"{extra_bit} Hard chunky pixels, limited palette (~24 colors), crisp "
        "1-pixel outline, no anti-aliasing, no photorealism. Flat solid pure magenta "
        "#FF00FF background (chroma key). No text, watermark, shadow, water, or extras."
    )


def neutral_desc(fish: str) -> str:
    return (
        f"NEUTRAL REST POSE for {fish}: FULL SIDE VIEW facing RIGHT, body level, "
        "spine straight (no S-curve), caudal fin centered/relaxed, pectoral and dorsal "
        "fins relaxed, mouth closed, same crop scale and pixel-art identity. Shared "
        "default frame for clip handoffs."
    )


def find_reference(sample_id: str) -> Image.Image | None:
    """Prefer prior raw base; else first frame of existing fish.png atlas."""
    raw = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    for name in ("base.png", "idle1_0.png", "idle0.png", "neutral.png"):
        p = raw / name
        if p.is_file():
            print(f"  reference: {p.relative_to(ROOT)}")
            return Image.open(p).convert("RGBA")
    atlas = ROOT / "assets" / sample_id / "96x48" / "fish.png"
    if atlas.is_file():
        print(f"  reference: {atlas.relative_to(ROOT)} (frame 0)")
        im = Image.open(atlas).convert("RGBA")
        return im.crop((0, 0, 96, 48)).resize((1408, 704), Image.Resampling.NEAREST)
    return None


def write_aseprite_atlas(
    out_dir: Path,
    fitted_by_tag_frame: list[tuple[str, int, Image.Image, int]],
    *,
    fw: int,
    fh: int,
    sample_id: str,
    species_name: str,
) -> None:
    """Write fish.png + fish.json from ordered (tag, local_i, rgba, duration_ms)."""
    total = len(fitted_by_tag_frame)
    atlas = Image.new("RGBA", (fw * total, fh), (0, 0, 0, 0))
    frames: dict[str, dict] = {}
    tags_meta: list[dict] = []
    frame_keys: list[str] = []
    cursor = 0
    # Group for frameTags
    tag_spans: dict[str, list[int]] = {}
    for tag, local_i, img, duration in fitted_by_tag_frame:
        key = f"{tag}_{local_i}"
        x = cursor * fw
        atlas.alpha_composite(img, (x, 0))
        frames[key] = {
            "frame": {"x": x, "y": 0, "w": fw, "h": fh},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": fw, "h": fh},
            "sourceSize": {"w": fw, "h": fh},
            "duration": duration,
        }
        frame_keys.append(key)
        tag_spans.setdefault(tag, []).append(cursor)
        cursor += 1

    for tag in [t["id"] for t in ATLAS_TAGS]:
        idxs = tag_spans[tag]
        note = next(t.get("label", tag) for t in ATLAS_TAGS if t["id"] == tag)
        tags_meta.append(
            {
                "name": tag,
                "from": idxs[0],
                "to": idxs[-1],
                "direction": "forward",
                "data": note,
            }
        )

    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / "fish.png"
    json_path = out_dir / "fish.json"
    atlas.save(png_path, format="PNG", optimize=True)
    meta = {
        "app": "Pixel Fish Animation Lab AI generator",
        "version": "1.0",
        "image": "fish.png",
        "format": "RGBA8888",
        "size": {"w": fw * total, "h": fh},
        "scale": "1",
        "frameTags": tags_meta,
        "frameKeys": frame_keys,
        "layers": [{"name": "fish", "opacity": 255, "blendMode": "normal"}],
        "sliceNotes": (
            "One horizontal atlas. Tag local frame 0 = shared neutral rest. "
            "Tags: idle1/2/3, swim1/2, turn1/2. Open fish.json → meta.frameTags."
        ),
        "sampleId": sample_id,
        "species": species_name,
        "resolution": f"{fw}x{fh}",
        "frameWidth": fw,
        "frameHeight": fh,
        "frameCount": total,
        "model": MODEL,
    }
    with open(json_path, "w", encoding="utf-8") as fh:
        json.dump({"frames": frames, "meta": meta}, fh, indent=2)
        fh.write("\n")
    print(f"  wrote {png_path.relative_to(ROOT)} ({atlas.width}x{atlas.height})")
    print(f"  wrote {json_path.relative_to(ROOT)} tags={[t['name'] for t in tags_meta]}")


def pose_jobs(fish: str) -> list[tuple[str, str]]:
    """Ordered (name, prompt) for all frames across all action variants."""
    n = neutral_desc(fish)
    jobs: list[tuple[str, str]] = []

    # --- idle1 (4) closed ---
    jobs.append(("idle1_0", f"Edit into MASTER {n} Magenta #FF00FF background." + NO_TEXT))
    jobs.append(
        (
            "idle1_1",
            f"Idle1 variant of {fish}: facing RIGHT, slight dorsal lift, mouth CLOSED, "
            "near-neutral. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle1_2",
            f"Idle1 variant of {fish}: facing RIGHT, pectoral tip down, mouth CLOSED. "
            "Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle1_3",
            f"Idle1 variant of {fish}: facing RIGHT, settle toward neutral, mouth CLOSED. "
            "Magenta #FF00FF." + NO_TEXT,
        )
    )

    # --- idle2 (6) open-close ---
    jobs.append(
        ("idle2_0", f"CRITICAL: idle2 start MUST MATCH master neutral. {n} Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        (
            "idle2_1",
            f"Idle2 mouth cycle: {fish} facing RIGHT, jaw beginning to open. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle2_2",
            f"Idle2 mouth cycle: {fish} facing RIGHT, mouth OPEN mid. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle2_3",
            f"Idle2 mouth cycle: {fish} facing RIGHT, mouth wide open briefly. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle2_4",
            f"Idle2 mouth cycle: {fish} facing RIGHT, mouth closing. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle2_5",
            f"CRITICAL: idle2 end returns to neutral (mouth CLOSED). {n} Magenta #FF00FF." + NO_TEXT,
        )
    )

    # --- idle3 (4) closed fin flick ---
    jobs.append(
        ("idle3_0", f"CRITICAL: idle3 start MUST MATCH master neutral. {n} Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        (
            "idle3_1",
            f"Idle3 fin idle: {fish} facing RIGHT, mouth CLOSED, soft dorsal wave. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "idle3_2",
            f"Idle3 fin idle: {fish} facing RIGHT, mouth CLOSED, pectoral flick. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        ("idle3_3", f"Idle3 settle to neutral, mouth CLOSED. {n} Magenta #FF00FF." + NO_TEXT)
    )

    # --- swim1 (6) cruise — facing must stay RIGHT for every local frame ---
    jobs.append(
        (
            "swim1_0",
            f"CRITICAL: swim1 start = master neutral (no wag yet). {n} Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim1_1",
            f"Swim1 cruise: {fish} facing RIGHT, mild caudal UP, slight S-curve. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim1_2",
            f"Swim1 cruise: {fish} facing RIGHT, caudal mid-up. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim1_3",
            f"Swim1 cruise: {fish} facing RIGHT, caudal mildly DOWN. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim1_4",
            f"Swim1 cruise: {fish} facing RIGHT, caudal mid-down returning. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim1_5",
            f"CRITICAL: swim1 end returns to master neutral. {n} Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )

    # --- swim2 (6) deep / aggressive wag (distinct from swim1) ---
    jobs.append(
        (
            "swim2_0",
            f"CRITICAL: swim2 start MUST MATCH master neutral. {n} Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim2_1",
            f"Swim2 DEEP wag (different from cruise): {fish} facing RIGHT, STRONG caudal UP, "
            "pronounced S-curve, body pitched slightly. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim2_2",
            f"Swim2 DEEP wag: {fish} facing RIGHT, caudal extreme UP, body arched. Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim2_3",
            f"Swim2 DEEP wag: {fish} facing RIGHT, STRONG caudal DOWN, opposite S-curve. "
            "Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim2_4",
            f"Swim2 DEEP wag: {fish} facing RIGHT, caudal mid-down returning from deep stroke. "
            "Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim2_5",
            f"CRITICAL: swim2 end returns to master neutral. {n} Magenta #FF00FF."
            + FACE_RIGHT_LOCK
            + NO_TEXT,
        )
    )

    # --- turn1 (5) standard ---
    jobs.append(
        ("turn1_0", f"CRITICAL: turn1 START = master neutral. {n} Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        (
            "turn1_1",
            f"Turn1 SE three-quarter toward camera: {fish}, foreshortened. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        ("turn1_2", f"Turn1 FRONT VIEW head-on: {fish}. Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        ("turn1_3", f"Turn1 SW three-quarter left-ish: {fish}. Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        (
            "turn1_4",
            f"CRITICAL: turn1 END = EXIT NEUTRAL facing LEFT, body level, fins relaxed "
            f"(mirror of master rest). Same {fish} identity. Magenta #FF00FF." + NO_TEXT,
        )
    )

    # --- turn2 (5) banked / tight roll (distinct from turn1) ---
    jobs.append(
        ("turn2_0", f"CRITICAL: turn2 START = master neutral. {n} Magenta #FF00FF." + NO_TEXT)
    )
    jobs.append(
        (
            "turn2_1",
            f"Turn2 BANKED roll (different from turn1): {fish} tipping/banking hard toward "
            "camera, dorsal leaning, foreshortened. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn2_2",
            f"Turn2 BANKED: {fish} near head-on but rolled/tilted, dorsal offset. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn2_3",
            f"Turn2 BANKED: {fish} rolling out to left, still tilted, SW three-quarter. "
            "Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn2_4",
            f"CRITICAL: turn2 END = EXIT NEUTRAL facing LEFT (same exit rest as turn1). "
            f"Same {fish} identity. Magenta #FF00FF." + NO_TEXT,
        )
    )
    # Ensure every idle/swim prompt carries the orientation lock (idempotent).
    locked: list[tuple[str, str]] = []
    for name, prompt in jobs:
        if (name.startswith("idle") or name.startswith("swim")) and FACE_RIGHT_LOCK not in prompt:
            prompt = prompt + FACE_RIGHT_LOCK
        locked.append((name, prompt))
    return locked


# Legacy raw names → new variant-prefixed names (swim_0 → swim1_0, turn_0 → turn1_0)
LEGACY_ALIASES = {
    **{f"swim_{i}": f"swim1_{i}" for i in range(6)},
    **{f"swim{i}": f"swim1_{i}" for i in range(6)},
    **{f"turn_{i}": f"turn1_{i}" for i in range(5)},
    **{f"turn{i}": f"turn1_{i}" for i in range(5)},
}


def ensure_legacy_aliases(raw_dir: Path) -> None:
    """Copy legacy swim_*/turn_* into swim1_*/turn1_* when missing."""
    for old, new in LEGACY_ALIASES.items():
        src = raw_dir / f"{old}.png"
        dst = raw_dir / f"{new}.png"
        if src.is_file() and not dst.is_file():
            shutil.copy2(src, dst)
            print(f"  aliased {old}.png → {new}.png")


def resolve_species(args: argparse.Namespace) -> tuple[str, str, str]:
    key = args.species.strip().lower()
    if key in SPECIES_PRESETS and not args.prompt_extra and not args.sample_id:
        return SPECIES_PRESETS[key]
    if key in SPECIES_PRESETS:
        name, default_id, style = SPECIES_PRESETS[key]
        sample_id = args.sample_id or default_id
        if args.prompt_extra:
            style = generic_base_style(name, args.prompt_extra)
        return name, sample_id, style
    name = args.species.strip()
    return name, args.sample_id or f"{slugify(name)}-ai", generic_base_style(name, args.prompt_extra)


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Per-action AI fish sheets with pose variants.")
    p.add_argument("--species", default="bass", help="Preset key or free-form name")
    p.add_argument("--sample-id", default=None)
    p.add_argument("--prompt-extra", default=None)
    p.add_argument(
        "--from-reference",
        action="store_true",
        help="Seed from existing raw/legacy art when available",
    )
    p.add_argument(
        "--reuse-raw",
        action="store_true",
        default=True,
        help="Reuse existing raw frame PNGs when present (default on)",
    )
    p.add_argument(
        "--no-reuse-raw",
        action="store_true",
        help="Force regenerate every frame",
    )
    p.add_argument(
        "--only-missing",
        action="store_true",
        help="Only generate frames that are missing under _ai_*_raw (implies reuse)",
    )
    p.add_argument("--list-presets", action="store_true")
    p.add_argument("--dry-run", action="store_true")
    p.add_argument(
        "--assemble-only",
        action="store_true",
        help="Skip API; assemble sheets from existing raw frames",
    )
    return p.parse_args(argv)


def variant_meta_block(variants: list[dict], sheet_name: str) -> dict:
    cursor = 0
    out = []
    for v in variants:
        entry = {
            "id": v["id"],
            "startFrame": cursor,
            "frameCount": v["frames"],
            "neutralLocalFrame": 0,
            "label": v.get("label", v["id"]),
        }
        if "mouth" in v:
            entry["mouth"] = v["mouth"]
        out.append(entry)
        cursor += v["frames"]
    return {"sheet": sheet_name, "variants": out, "frameCount": cursor}


def run_generation(
    species_name: str,
    sample_id: str,
    base_style: str,
    *,
    from_reference: bool,
    reuse_raw: bool,
    dry_run: bool,
    assemble_only: bool,
) -> None:
    raw_dir = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    out_root = ROOT / "assets" / sample_id
    jobs = pose_jobs(species_name)

    print(f"species={species_name!r} sample_id={sample_id!r} frames={len(jobs)}")
    print(f"atlas frames={ATLAS_FRAME_COUNT} → fish.png + fish.json")
    print(
        "tags: "
        + ",".join(t["id"] for t in ATLAS_TAGS)
        + f" (idle={IDLE_SHEET_FRAMES} swim={SWIM_SHEET_FRAMES} turn={TURN_SHEET_FRAMES})"
    )

    if dry_run:
        print("DRY RUN", [n for n, _ in jobs])
        return

    raw_dir.mkdir(parents=True, exist_ok=True)
    out_root.mkdir(parents=True, exist_ok=True)
    ensure_legacy_aliases(raw_dir)

    if not assemble_only:
        ref = find_reference(sample_id) if from_reference else None
        print("== Base ==")
        base_path = raw_dir / "base.png"
        if reuse_raw and base_path.is_file() and ref is None:
            base = Image.open(base_path).convert("RGBA")
            print(f"  reuse {base_path.relative_to(ROOT)}")
        elif ref is not None:
            base = ref
            save_png(base_path, base)
        else:
            base_prompt = (
                f"{base_style} Straight side orthographic view, fish facing RIGHT, "
                "centered, filling most of the frame. Single sprite only."
            )
            base = generate(base_prompt)
            save_png(base_path, base)

        for name, prompt in jobs:
            out_path = raw_dir / f"{name}.png"
            if reuse_raw and out_path.is_file():
                print(f"== {name} == (reuse)")
                continue
            print(f"== {name} ==")
            framed = edit(base, prompt)
            save_png(out_path, framed)

    raw_by_name: dict[str, Image.Image] = {}
    missing = []
    for name, _ in jobs:
        p = raw_dir / f"{name}.png"
        if not p.is_file():
            missing.append(name)
            continue
        raw_by_name[name] = Image.open(p).convert("RGBA")
    if missing:
        print(f"ERROR: missing raw frames: {missing}", file=sys.stderr)
        sys.exit(1)

    # Same pose order as pose_jobs / ATLAS_TAGS (idle* then swim* then turn*).
    ordered_names = [n for n, _ in jobs]
    assert len(ordered_names) == ATLAS_FRAME_COUNT, len(ordered_names)

    # Build (tag, local_i, duration) list aligned with ordered_names.
    tag_frame_meta: list[tuple[str, int, int]] = []
    for tag in ATLAS_TAGS:
        for i in range(tag["frames"]):
            tag_frame_meta.append((tag["id"], i, tag["duration"]))
    assert len(tag_frame_meta) == len(ordered_names)

    meta = {
        "model": MODEL,
        "species": species_name,
        "sampleId": sample_id,
        "layout": "Aseprite atlas fish.png + fish.json (meta.frameTags)",
        "neutral": {
            "sharedLocalFrame": 0,
            "notes": (
                "idle1_0 master rest; each variant local 0 = that rest; "
                "swim* last returns to rest; turn* last = left-facing exit rest"
            ),
        },
        "tags": [
            {
                "id": t["id"],
                "frameCount": t["frames"],
                "duration": t["duration"],
                "label": t.get("label", t["id"]),
                **({"mouth": t["mouth"]} if "mouth" in t else {}),
            }
            for t in ATLAS_TAGS
        ],
        "resolutions": [f"{w}x{h}" for w, h in RESOLUTIONS],
    }

    print("== Assemble Aseprite atlas (fish.png + fish.json) ==")
    for fw, fh in RESOLUTIONS:
        res_dir = out_root / f"{fw}x{fh}"
        fitted_rows: list[tuple[str, int, Image.Image, int]] = []
        for name, (tag, local_i, duration) in zip(ordered_names, tag_frame_meta):
            # idle/swim must face RIGHT within the tag; turn* intentionally rotates.
            face_right = tag.startswith("idle") or tag.startswith("swim")
            fitted_rows.append(
                (
                    tag,
                    local_i,
                    fit_frame(raw_by_name[name], fw, fh, face_right=face_right),
                    duration,
                )
            )
        write_aseprite_atlas(
            res_dir,
            fitted_rows,
            fw=fw,
            fh=fh,
            sample_id=sample_id,
            species_name=species_name,
        )
        # Remove legacy per-action sheets if present from older runs.
        # Never touch raw_dir/base.png — retained for inspection / re-edits.
        for legacy in ("idle-sheet.png", "swim-sheet.png", "turn-sheet.png"):
            lp = res_dir / legacy
            if lp.name == "base.png":
                continue
            if lp.is_file():
                lp.unlink()
                print(f"  removed {lp.relative_to(ROOT)}")

    meta_path = out_root / "generation-meta.json"
    with open(meta_path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")
    print(f"  wrote {meta_path.relative_to(ROOT)}")

    # Keep raw base.png after a successful run (do not delete / clean it up).
    kept_base = raw_dir / "base.png"
    if kept_base.is_file():
        print(f"  retained {kept_base.relative_to(ROOT)}")
    elif not assemble_only:
        print(f"ERROR: expected retained {kept_base.relative_to(ROOT)} missing", file=sys.stderr)
        sys.exit(1)
    print("DONE")


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    if args.list_presets:
        for key, (name, sample_id, _) in SPECIES_PRESETS.items():
            print(f"  {key:12} → {name}  (sample-id={sample_id})")
        return
    from_ref = args.from_reference or args.species.strip().lower() in {"bass", "trout"}
    reuse = not args.no_reuse_raw
    if args.only_missing:
        reuse = True
    name, sample_id, style = resolve_species(args)
    run_generation(
        name,
        sample_id,
        style,
        from_reference=from_ref,
        reuse_raw=reuse,
        dry_run=args.dry_run,
        assemble_only=args.assemble_only,
    )


if __name__ == "__main__":
    main()
