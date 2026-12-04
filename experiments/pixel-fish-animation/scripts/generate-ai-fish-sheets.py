#!/usr/bin/env python3
"""Generate per-action AI pixel-art fish sheets via xAI grok-imagine-image-2.0.

Layout under assets/<sample-id>/<W>x<H>/:
  idle-sheet.png  — packed idle variants (idle1/idle2/idle3)
  swim-sheet.png
  turn-sheet.png

Neutral contract: every clip/variant local frame 0 is the shared rest pose
(same body as idle1 frame 0). Swim first+last and turn first match that rest;
turn last is left-facing exit rest.

Requires: XAI_API_KEY, pillow. Never prints the API key.

Examples:
  python3 scripts/generate-ai-fish-sheets.py --species bass
  python3 scripts/generate-ai-fish-sheets.py --species trout --from-reference
  python3 scripts/generate-ai-fish-sheets.py --species shark
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import sys
import time
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.x.ai/v1/images"
MODEL = "grok-imagine-image-2.0"

RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]

# Idle variants packed left→right on idle-sheet
IDLE_VARIANTS = [
    {"id": "idle1", "frames": 4, "mouth": "closed"},
    {"id": "idle2", "frames": 6, "mouth": "open-close"},
    {"id": "idle3", "frames": 4, "mouth": "closed"},
]
SWIM_FRAMES = 6
TURN_FRAMES = 5
IDLE_SHEET_FRAMES = sum(v["frames"] for v in IDLE_VARIANTS)  # 14

CHROMA = (255, 0, 255)
CHROMA_TOL = 85
NO_TEXT = (
    " Absolutely no text, letters, numbers, captions, labels, watermarks, or UI "
    "anywhere in the image. Only the fish sprite on solid pure magenta #FF00FF."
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
        "(Oncorhynchus mykiss). Silvery body with pink-magenta lateral stripe, "
        "small dark spots on back and dorsal/caudal fins, soft adipose fin hint, "
        "forked tail. Hard chunky pixels, limited palette (~24 colors), crisp "
        "1-pixel outline, no anti-aliasing. Flat solid pure magenta #FF00FF background.",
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


def chroma_key(img: Image.Image) -> Image.Image:
    rgba = img.convert("RGBA")
    px = rgba.load()
    w, h = rgba.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if (
                abs(r - CHROMA[0]) <= CHROMA_TOL
                and abs(b - CHROMA[2]) <= CHROMA_TOL
                and g <= CHROMA_TOL + 60
            ):
                px[x, y] = (0, 0, 0, 0)
            elif r > 248 and g > 248 and b > 248:
                px[x, y] = (0, 0, 0, 0)
            elif r >= 180 and b >= 150 and g <= 150 and (r + b) > 2 * g + 60:
                px[x, y] = (0, 0, 0, 0)
            elif a and r > g + 40 and b > g + 20 and r > 160:
                px[x, y] = (0, 0, 0, 0)
    alpha = rgba.split()[-1]
    inv = Image.eval(alpha, lambda v: 255 - v)
    grow = inv.filter(ImageFilter.MaxFilter(5))
    grow_px = grow.load()
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            if grow_px[x, y] > 180:
                r, g, b, a = px[x, y]
                if a and ((r >= 160 and b >= 140 and g < 160) or (r > g + 30 and b > g + 15)):
                    px[x, y] = (0, 0, 0, 0)
    return rgba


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


def fit_frame(img: Image.Image, fw: int, fh: int) -> Image.Image:
    keyed = chroma_key(img)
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
    """Prefer prior raw base/idle0; else first frame of legacy combined sheet."""
    raw = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    for name in ("base.png", "idle0.png", "neutral.png"):
        p = raw / name
        if p.is_file():
            print(f"  reference: {p.relative_to(ROOT)}")
            return Image.open(p).convert("RGBA")
    legacy = ROOT / "assets" / sample_id / "fish-96x48.png"
    if legacy.is_file():
        print(f"  reference: legacy sheet {legacy.relative_to(ROOT)} (frame 0)")
        im = Image.open(legacy).convert("RGBA")
        return im.crop((0, 0, 96, 48)).resize((1408, 704), Image.Resampling.NEAREST)
    # New per-action path
    idle = ROOT / "assets" / sample_id / "96x48" / "idle-sheet.png"
    if idle.is_file():
        print(f"  reference: {idle.relative_to(ROOT)} (frame 0)")
        im = Image.open(idle).convert("RGBA")
        return im.crop((0, 0, 96, 48)).resize((1408, 704), Image.Resampling.NEAREST)
    return None


def pose_jobs(fish: str) -> list[tuple[str, str]]:
    """Ordered (name, prompt) for all frames to generate."""
    n = neutral_desc(fish)
    jobs: list[tuple[str, str]] = []

    # idle1 (4) — closed mouth, master neutral at 0
    jobs.append(
        (
            "idle1_0",
            f"Edit into MASTER {n} Magenta #FF00FF background." + NO_TEXT,
        )
    )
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

    # idle2 (6) — open/close mouth; local 0 = neutral
    jobs.append(
        (
            "idle2_0",
            f"CRITICAL: idle2 start MUST MATCH master neutral. {n} Magenta #FF00FF." + NO_TEXT,
        )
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
            f"CRITICAL: idle2 end returns to neutral (mouth CLOSED). {n} Magenta #FF00FF."
            + NO_TEXT,
        )
    )

    # idle3 (4) — closed mouth, fin focus; local 0 = neutral
    jobs.append(
        (
            "idle3_0",
            f"CRITICAL: idle3 start MUST MATCH master neutral. {n} Magenta #FF00FF." + NO_TEXT,
        )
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
        (
            "idle3_3",
            f"Idle3 settle to neutral, mouth CLOSED. {n} Magenta #FF00FF." + NO_TEXT,
        )
    )

    # swim (6)
    jobs.append(
        (
            "swim_0",
            f"CRITICAL: swim start = master neutral (no wag yet). {n} Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim_1",
            f"Swim: {fish} facing RIGHT, caudal UP, slight S-curve. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim_2",
            f"Swim: {fish} facing RIGHT, caudal mid-up. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim_3",
            f"Swim: {fish} facing RIGHT, caudal strongly DOWN. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim_4",
            f"Swim: {fish} facing RIGHT, caudal mid-down returning. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "swim_5",
            f"CRITICAL: swim end returns to master neutral. {n} Magenta #FF00FF." + NO_TEXT,
        )
    )

    # turn (5)
    jobs.append(
        (
            "turn_0",
            f"CRITICAL: turn START = master neutral. {n} Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn_1",
            f"Turn SE three-quarter toward camera: {fish}, foreshortened. Magenta #FF00FF."
            + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn_2",
            f"Turn FRONT VIEW head-on: {fish}. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn_3",
            f"Turn SW three-quarter left-ish: {fish}. Magenta #FF00FF." + NO_TEXT,
        )
    )
    jobs.append(
        (
            "turn_4",
            f"CRITICAL: turn END = EXIT NEUTRAL facing LEFT, body level, fins relaxed "
            f"(mirror of master rest). Same {fish} identity. Magenta #FF00FF." + NO_TEXT,
        )
    )
    return jobs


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
    p = argparse.ArgumentParser(description="Per-action AI fish sheets (idle/swim/turn).")
    p.add_argument("--species", default="bass", help="Preset key or free-form name")
    p.add_argument("--sample-id", default=None)
    p.add_argument("--prompt-extra", default=None)
    p.add_argument(
        "--from-reference",
        action="store_true",
        help="Seed from existing raw/legacy art when available (bass/trout regen)",
    )
    p.add_argument("--list-presets", action="store_true")
    p.add_argument("--dry-run", action="store_true")
    return p.parse_args(argv)


def run_generation(
    species_name: str,
    sample_id: str,
    base_style: str,
    *,
    from_reference: bool,
    dry_run: bool,
) -> None:
    raw_dir = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    out_root = ROOT / "assets" / sample_id
    jobs = pose_jobs(species_name)

    print(f"species={species_name!r} sample_id={sample_id!r} frames={len(jobs)}")
    print(f"idle-sheet={IDLE_SHEET_FRAMES} swim={SWIM_FRAMES} turn={TURN_FRAMES}")

    if dry_run:
        print("DRY RUN", [n for n, _ in jobs])
        return

    raw_dir.mkdir(parents=True, exist_ok=True)
    out_root.mkdir(parents=True, exist_ok=True)

    ref = find_reference(sample_id) if from_reference else None
    print("== Base ==")
    if ref is not None:
        base = ref
        save_png(raw_dir / "base.png", base)
    else:
        base_prompt = (
            f"{base_style} Straight side orthographic view, fish facing RIGHT, "
            "centered, filling most of the frame. Single sprite only."
        )
        base = generate(base_prompt)
        save_png(raw_dir / "base.png", base)

    raw_by_name: dict[str, Image.Image] = {}
    for name, prompt in jobs:
        print(f"== {name} ==")
        # Always edit from base for identity; neutral frames especially.
        framed = edit(base, prompt)
        save_png(raw_dir / f"{name}.png", framed)
        raw_by_name[name] = framed

    idle_names = [n for n, _ in jobs if n.startswith("idle")]
    swim_names = [n for n, _ in jobs if n.startswith("swim_")]
    turn_names = [n for n, _ in jobs if n.startswith("turn_")]
    assert len(idle_names) == IDLE_SHEET_FRAMES
    assert len(swim_names) == SWIM_FRAMES
    assert len(turn_names) == TURN_FRAMES

    meta = {
        "model": MODEL,
        "species": species_name,
        "sampleId": sample_id,
        "layout": "per-action sheets: idle-sheet / swim-sheet / turn-sheet",
        "neutral": {
            "sharedLocalFrame": 0,
            "notes": (
                "idle1_0 master rest; each variant/swim/turn starts at local 0 = that rest; "
                "swim last returns to rest; turn last = left-facing exit rest"
            ),
        },
        "idle": {
            "sheet": "idle-sheet.png",
            "variants": [],
        },
        "swim": {"sheet": "swim-sheet.png", "frameCount": SWIM_FRAMES},
        "turn": {"sheet": "turn-sheet.png", "frameCount": TURN_FRAMES},
        "resolutions": [f"{w}x{h}" for w, h in RESOLUTIONS],
    }
    cursor = 0
    for v in IDLE_VARIANTS:
        meta["idle"]["variants"].append(
            {
                "id": v["id"],
                "startFrame": cursor,
                "frameCount": v["frames"],
                "mouth": v["mouth"],
                "neutralLocalFrame": 0,
            }
        )
        cursor += v["frames"]

    print("== Assemble per-action sheets ==")
    for fw, fh in RESOLUTIONS:
        res_dir = out_root / f"{fw}x{fh}"
        idle_fitted = [fit_frame(raw_by_name[n], fw, fh) for n in idle_names]
        swim_fitted = [fit_frame(raw_by_name[n], fw, fh) for n in swim_names]
        turn_fitted = [fit_frame(raw_by_name[n], fw, fh) for n in turn_names]
        save_png(res_dir / "idle-sheet.png", assemble_sheet(idle_fitted, fw, fh))
        save_png(res_dir / "swim-sheet.png", assemble_sheet(swim_fitted, fw, fh))
        save_png(res_dir / "turn-sheet.png", assemble_sheet(turn_fitted, fw, fh))

    meta_path = out_root / "generation-meta.json"
    with open(meta_path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")
    print(f"  wrote {meta_path.relative_to(ROOT)}")
    print("DONE")


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    if args.list_presets:
        for key, (name, sample_id, _) in SPECIES_PRESETS.items():
            print(f"  {key:12} → {name}  (sample-id={sample_id})")
        return
    # Default: use reference for bass/trout regenerations when available
    from_ref = args.from_reference or args.species.strip().lower() in {"bass", "trout"}
    name, sample_id, style = resolve_species(args)
    run_generation(name, sample_id, style, from_reference=from_ref, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
