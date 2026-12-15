#!/usr/bin/env python3
"""Generate AI pixel-art fish as Aseprite atlas via xAI grok-imagine-image-2.0.

Primary output under assets/<sample-id>/<W>x<H>/:
  fish.png   — single horizontal atlas
  fish.json  — Aseprite hash export with meta.frameTags

Tags (left→right): idle1 idle2 swim1 swim2 turn1 turn2
Local frame 0 of every tag = shared neutral rest (copy of base.png).
idle/swim last frames that return to rest also copy base.png (no AI edit).

Pose prompts use short IDENTITY + TAG LAW + DELTA + MUST KEEP/NOT structure.
Magenta #FF00FF chroma prompts + chroma_key post-process are required.

Raw intermediates stay in scripts/_ai_<sample-id>_raw/ (pose frames gitignored).
base.png in that raw dir is retained after a successful run (never unlinked/cleaned).
Does NOT write idle/swim/turn-sheet.png.

Requires: XAI_API_KEY, pillow. Never prints the API key.

Examples:
  python3 scripts/generate-ai-fish-sheets.py --species bass --from-reference
  python3 scripts/generate-ai-fish-sheets.py --species trout --from-reference --no-reuse-raw
  python3 scripts/generate-ai-fish-sheets.py --species snakehead --only-missing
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
from dataclasses import dataclass
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[1]
API = "https://api.x.ai/v1/images"
MODEL = "grok-imagine-image-2.0"

ALL_RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]
# Product default — overridden by --resolution / FISH_ATLAS_RESOLUTION (see resolve_resolutions).
RESOLUTIONS = list(ALL_RESOLUTIONS)

# --- Pose tags (must match fish.json meta.frameTags / TS catalog) ---
# idle3 removed — atlas is idle1, idle2, swim1, swim2, turn1, turn2 only.
ATLAS_TAGS: list[dict] = [
    {"id": "idle1", "frames": 4, "mouth": "closed", "label": "closed mouth micro-motion", "duration": 125},
    {"id": "idle2", "frames": 6, "mouth": "open-close", "label": "idle with mouth cycle", "duration": 125},
    {"id": "swim1", "frames": 6, "label": "natural cruise mild S-curve", "duration": 100},
    {"id": "swim2", "frames": 6, "label": "deep / aggressive wag", "duration": 83},
    {"id": "turn1", "frames": 5, "label": "standard SE→front→SW", "duration": 120},
    {"id": "turn2", "frames": 5, "label": "banked / tight roll", "duration": 110},
]
IDLE_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("idle")]
SWIM_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("swim")]
TURN_VARIANTS = [t for t in ATLAS_TAGS if t["id"].startswith("turn")]
ATLAS_FRAME_COUNT = sum(t["frames"] for t in ATLAS_TAGS)  # 32
IDLE_SHEET_FRAMES = sum(v["frames"] for v in IDLE_VARIANTS)
SWIM_SHEET_FRAMES = sum(v["frames"] for v in SWIM_VARIANTS)
TURN_SHEET_FRAMES = sum(v["frames"] for v in TURN_VARIANTS)

CHROMA = (255, 0, 255)
# Model often emits impure hot-pink screens (~#E8019F), not perfect #FF00FF.
# Key via edge flood-fill so rose/coral body paint is not punched out.
CHROMA_TOL = 48
CHROMA_G_MAX = 72
MUST_KEEP = (
    "same fish identity, same scale/crop, solid pure magenta #FF00FF background, "
    "pixel-art, 1px outline, no text"
)
MUST_NOT_COMMON = (
    "photorealism; extra fish; watermark; UI text; changing species colors; holes in body"
)

TAG_LAWS: dict[str, str] = {
    "idle1": (
        "TAG LAW idle1: Stay in place. Mouth CLOSED on EVERY frame. Alive micro-motion only "
        "(soft dorsal/pectoral/breathing). No jaw open, no swim S-curve, no turn, no travel."
    ),
    "idle2": (
        "TAG LAW idle2: Stay-in-place idle with a mouth open-close cycle. Soft living "
        "micro-motion OK (fins/breathing). Not swim wag, not turn. Mouth must clearly open "
        "and close across frames."
    ),
    "swim1": (
        "TAG LAW swim1: REDRAW the fish in a natural gentle CRUISE swim pose. Do NOT copy the "
        "reference rest silhouette. Whole-body mild S-curve with CONNECTED spine (mid-body + "
        "peduncle + caudal bend together — never hinge/warp only the tail). Facing RIGHT. "
        "Mouth CLOSED. Clearly swimming, not idle. Amplitude SMALL vs swim2 deep wag. "
        "Reference image = identity/colors/crop only."
    ),
    "swim2": (
        "TAG LAW swim2: Aggressive deep wag. Strong caudal extremes + pronounced S. "
        "Facing RIGHT. Clearly LARGER motion than swim1. Mouth closed."
    ),
    "turn1": (
        "TAG LAW turn1: Standard yaw turn. Path: RIGHT side → SE 3/4 → FRONT → SW 3/4 → "
        "LEFT exit rest. Small bank only. Not a rolled/banked spin."
    ),
    "turn2": (
        "TAG LAW turn2: Banked/tight roll turn. Same facing milestones as turn1 but HEAVY "
        "dorsal lean / tilt. Must look different from turn1."
    ),
}

TAG_MUST_NOT: dict[str, str] = {
    "idle1": "open mouth; jaw drop; swim S-curve; travel; turn; extreme fin pose",
    "idle2": "swim wag; turn; travel; extreme body S-curve",
    "swim1": (
        "idle-only micro-motion; straight motionless body/tail; looking like idle1; "
        "detached/warped-only tail; head/tail separation; open mouth wide; turn; "
        "travel out of place; swim2-level extreme deep wag"
    ),
    "swim2": "tiny cruise-only motion; open mouth wide; turn",
    "turn1": "heavy roll/bank; spin; open mouth; leaving the SE→front→SW path",
    "turn2": "flat yaw-only turn identical to turn1; open mouth",
}

IDENTITY_CARDS: dict[str, str] = {
    "largemouth bass": (
        "IDENTITY: same largemouth bass as reference — olive back, cream belly, dark lateral "
        "blotches, oversized jaw. Facing RIGHT unless this is a turn mid/end frame. "
        "Magenta #FF00FF BG."
    ),
    "rainbow trout": (
        "IDENTITY: same rainbow trout as reference — silvery-olive body, rose/coral lateral "
        "stripe (not #FF00FF), dark spots, forked tail. Facing RIGHT unless turn mid/end. "
        "Magenta #FF00FF BG."
    ),
    "northern snakehead": (
        "IDENTITY: same northern snakehead as reference — elongated torpedo body, flat "
        "snake-like head, mottled dark-olive / brown blotches, long continuous dorsal, "
        "rounded caudal. Facing RIGHT unless turn mid/end. Magenta #FF00FF BG."
    ),
}


@dataclass(frozen=True)
class PoseFrame:
    """One atlas frame: copy base or AI edit (base = identity ref, not pixel warp)."""

    name: str
    tag: str
    local_i: int
    mode: str  # "copy_base" | "edit"
    delta: str
    ref: str  # "base" | "prev" — edit source image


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
    "snakehead": (
        "northern snakehead",
        "snakehead-ai",
        "16-bit era indie game pixel art sprite of one adult northern snakehead "
        "(Channa argus, 雷魚／鱸魚風格). Elongated torpedo body, flat snake-like head "
        "with wide jaw, mottled dark olive-brown irregular blotches over a lighter "
        "flank, long continuous soft dorsal fin, long anal fin, rounded caudal, "
        "visible predatory eye. Body fill must stay opaque (no holes). Hard chunky "
        "pixels, limited palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, "
        "no photorealism. Flat solid pure magenta #FF00FF background (chroma key).",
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


def is_cream_belly(r: int, g: int, b: int) -> bool:
    """Bass/trout cream–ivory belly paint (must not be fringe-stripped)."""
    if r < 165 or g < 145:
        return False
    # G tracks R; B not magenta-elevated; modest warm sat
    if abs(r - g) > 45 or g < b - 5 or (r - b) > 95:
        return False
    # Avoid pink: cream keeps G clearly in the warm-white band with B trailing
    mx = max(r, g, b)
    mn = min(r, g, b)
    if mx <= 0:
        return False
    sat = (mx - mn) / mx
    if sat > 0.42:
        return False
    return True


def is_eye_orange(r: int, g: int, b: int) -> bool:
    """Amber/orange iris pixels (must not be fringe-stripped)."""
    if r < 170 or b > 130 or g > 200:
        return False
    if (r - g) < 15 or (r - b) < 55:
        return False
    # Orange/amber: R dominant, G mid, B low
    return g >= 60 and g <= 190


def is_fringe_spill(r: int, g: int, b: int) -> bool:
    """Edge-adjacent pink/magenta/peach chroma spill (not cream belly / eye orange).

    Broader than is_chroma_bg: catches dark impure magenta leftovers and pale pink
    blends that survive the flood-fill but still rim the silhouette.
    """
    if is_cream_belly(r, g, b) or is_eye_orange(r, g, b):
        return False
    if is_chroma_bg(r, g, b):
        return True
    magenta_dir = (r + b) - (2 * g)
    # Strong magenta/fuchsia incl. dark screen leftovers (e.g. #32001E)
    if (
        magenta_dir >= 50
        and (r - g) >= 25
        and (b - g) >= 15
        and r >= 40
        and b >= 25
        and (g <= 40 or magenta_dir >= 80)
    ):
        return True
    # Hot pink / rose leftovers
    if (
        r >= 120
        and b >= 70
        and g <= 110
        and (r - g) >= 45
        and magenta_dir >= 60
    ):
        return True
    # Pale pink / peach chroma blend (R lifts, B stays with R — not olive/tan)
    if (
        r >= 140
        and g >= 70
        and b >= 95
        and (r - g) >= 40
        and b >= g - 5
        and not (g > b + 20 and b < 110)
    ):
        return True
    return False


def strip_edge_fringe(img: Image.Image, *, grow: int = 3) -> Image.Image:
    """Clear fringe-spill pixels that touch (or sit next to) transparency."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    alpha = rgba.split()[-1]
    inv = Image.eval(alpha, lambda v: 255 - v)
    # Odd kernel size required by MaxFilter
    k = grow if grow % 2 == 1 else grow + 1
    halo = inv.filter(ImageFilter.MaxFilter(k))
    halo_px = halo.load()
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            if halo_px[x, y] <= 200:
                continue
            r, g, b, a = px[x, y]
            if a and is_fringe_spill(r, g, b):
                px[x, y] = (0, 0, 0, 0)
    return rgba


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

    # Soft fringe: edge-adjacent pink/magenta/peach spill only (not cream / eye)
    return strip_edge_fringe(rgba, grow=5)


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
    # Second fringe pass at output resolution (NN can re-expose spill rims)
    return strip_edge_fringe(canvas, grow=3)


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


def identity_card(fish: str) -> str:
    key = fish.strip().lower()
    if key in IDENTITY_CARDS:
        return IDENTITY_CARDS[key]
    return (
        f"IDENTITY: same {fish} as reference. Facing RIGHT unless this is a turn mid/end "
        "frame. Magenta #FF00FF BG."
    )


def build_edit_prompt(fish: str, frame: PoseFrame) -> str:
    """Short IDENTITY + TAG LAW + DELTA + MUST KEEP/NOT edit prompt."""
    tag_n = next(t["frames"] for t in ATLAS_TAGS if t["id"] == frame.tag)
    extra = TAG_MUST_NOT.get(frame.tag, "")
    must_not = f"{MUST_NOT_COMMON}; {extra}" if extra else MUST_NOT_COMMON
    return (
        f"{identity_card(fish)}\n\n"
        f"{TAG_LAWS[frame.tag]}\n\n"
        f"This frame ({frame.tag}_{frame.local_i}/{tag_n}): {frame.delta}\n"
        f"Keep: {MUST_KEEP}.\n"
        f"Must not: {must_not}."
    )


# swim1 mid-frame direction: positive = caudal tip UP phase, negative = DOWN.
# Single-pass edits from rest often collapse to idle; two-pass AI edit first forces a
# connected whole-body S, then softens to mild cruise (still no pixel warp_base).
SWIM1_PHASE: dict[int, str] = {
    1: "up",
    2: "up_peak",
    3: "down",
    4: "down_return",
}


def build_swim1_force_prompt(fish: str, phase: str) -> str:
    """Pass 1: swim2-strength verbs so the model leaves rest (mild wording collapses)."""
    # Intentionally mirrors swim2 wording — "gentle/mild" in pass 1 yields idle copies.
    phase_delta = {
        "up": "STRONG caudal UP + pronounced whole-body S. Mid-body opposite bow. Connected spine.",
        "up_peak": "EXTREME caudal UP, deep body arch / pronounced S. Connected whole fish.",
        "down": "STRONG caudal DOWN + opposite pronounced S. Mid-body opposite bow. Connected spine.",
        "down_return": "STRONG caudal mid-DOWN returning from stroke; still clear reverse S. Connected spine.",
    }[phase]
    return (
        f"{identity_card(fish)}\n\n"
        "TAG LAW: REDRAW entire fish. STRONG caudal + pronounced whole-body S-curve. "
        "Connected spine (never hinged/detached tail). Facing RIGHT. Mouth CLOSED. "
        "Reference is identity/colors only — do NOT copy rest silhouette.\n\n"
        f"PASS 1 — FORCE POSE (temporary): {phase_delta} "
        "Motion must clearly change the silhouette vs rest.\n"
        f"Keep: {MUST_KEEP}.\n"
        f"Must not: {MUST_NOT_COMMON}; copying rest pose; hinged detached tail only; open mouth; turn."
    )


def build_swim1_soften_prompt(fish: str, phase: str) -> str:
    """Pass 2: keep connected S direction; cut amplitude to mild cruise (~⅓ of pass 1)."""
    phase_note = {
        "up": "caudal tip gently UP",
        "up_peak": "caudal tip UP (cruise peak, below deep-wag extremes)",
        "down": "caudal tip gently DOWN",
        "down_return": "caudal mid-down, almost leveling but still swimming",
    }[phase]
    return (
        f"{identity_card(fish)}\n\n"
        "TAG LAW swim1: Keep the SAME connected whole-body S-curve direction, but REDUCE the "
        "bend a LOT — about ONE-THIRD of the current caudal tip displacement — for a gentle "
        f"cruise ({phase_note}). Spine stays continuous (head/body/tail one fish). "
        "Still clearly swimming, not idle/rest. Facing RIGHT. Mouth CLOSED.\n\n"
        f"Keep: {MUST_KEEP}.\n"
        f"Must not: {MUST_NOT_COMMON}; extreme deep wag; flattening completely to straight rest; "
        "hinged/detached tail; open mouth."
    )


def build_swim1_return_prompt(fish: str) -> str:
    """Return mid-frame: soften prior down-stroke toward rest while staying a swim pose."""
    return (
        f"{identity_card(fish)}\n\n"
        "TAG LAW swim1: Soften this cruise stroke toward rest, but KEEP a mild reverse S — "
        "caudal tip still slightly DOWN, body almost leveling. Connected whole-body spine. "
        "Facing RIGHT. Mouth CLOSED. Still clearly swimming (not straight idle).\n\n"
        f"Keep: {MUST_KEEP}.\n"
        f"Must not: {MUST_NOT_COMMON}; flattening completely to straight rest; hinged tail; "
        "open mouth; extreme wag."
    )


def edit_swim1_cruise(
    base: Image.Image,
    fish: str,
    local_i: int,
    *,
    prev: Image.Image | None = None,
) -> Image.Image:
    """AI cruise edit (no warp_base). base = identity only.

    Mid strokes 1–3: two-pass (swim2-strength force → soften to ~⅓).
    Frame 4 (return): edit from prior down-stroke when available — two-pass from rest
    often collapses the return frame back to idle.
    """
    if local_i == 4 and prev is not None:
        print("  swim1 return AI edit ← prev down-stroke (no warp_base)")
        return edit(prev, build_swim1_return_prompt(fish))
    phase = SWIM1_PHASE[local_i]
    print(f"  swim1 two-pass AI edit phase={phase} (no warp_base)")
    forced = edit(base, build_swim1_force_prompt(fish, phase))
    return edit(forced, build_swim1_soften_prompt(fish, phase))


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
            "One horizontal atlas. Tag local frame 0 = copy of base.png neutral rest. "
            "Tags: idle1/2, swim1/2, turn1/2 (no idle3). Open fish.json → meta.frameTags."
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


def pose_plan(fish: str) -> list[PoseFrame]:
    """Ordered pose frames. Anchor / return-to-rest frames copy base.png (no AI edit)."""
    _ = fish  # species identity is applied in build_edit_prompt
    frames: list[PoseFrame] = [
        # --- idle1 (4): closed mouth, alive micro-motion ---
        PoseFrame("idle1_0", "idle1", 0, "copy_base", "= base (mouth CLOSED, neutral)", "base"),
        PoseFrame(
            "idle1_1",
            "idle1",
            1,
            "edit",
            "Dorsal fin lifts 1–2px; mouth stays CLOSED; stay in place.",
            "base",
        ),
        PoseFrame(
            "idle1_2",
            "idle1",
            2,
            "edit",
            "Pectoral tip slightly down / gill cover micro-move; mouth CLOSED; stay in place.",
            "base",
        ),
        PoseFrame("idle1_3", "idle1", 3, "copy_base", "= base return (mouth CLOSED)", "base"),
        # --- idle2 (6): stay-in-place idle WITH mouth open-close (+ living micro-motion) ---
        PoseFrame("idle2_0", "idle2", 0, "copy_base", "= base, mouth CLOSED", "base"),
        PoseFrame(
            "idle2_1",
            "idle2",
            1,
            "edit",
            "Lower jaw begins to open; soft living fin/breathing micro-motion OK.",
            "base",
        ),
        PoseFrame(
            "idle2_2",
            "idle2",
            2,
            "edit",
            "Mouth half-open; stay side-view RIGHT; soft micro-motion OK.",
            "base",
        ),
        PoseFrame(
            "idle2_3",
            "idle2",
            3,
            "edit",
            "Mouth at maximum open (still side-view RIGHT); soft micro-motion OK.",
            "base",
        ),
        PoseFrame(
            "idle2_4",
            "idle2",
            4,
            "edit",
            "Mouth closing mid-way; stay in place.",
            "base",
        ),
        PoseFrame("idle2_5", "idle2", 5, "copy_base", "= base, mouth CLOSED", "base"),
        # --- swim1 (6): natural AI cruise (base = identity only, not pixel warp) ---
        PoseFrame("swim1_0", "swim1", 0, "copy_base", "= base (no wag yet)", "base"),
        PoseFrame(
            "swim1_1",
            "swim1",
            1,
            "edit",
            "CHANGE POSE: redraw whole fish as cruise swim — mild S-curve, mid-body "
            "bows slightly DOWN while peduncle/caudal tip shift UP (~10–15% body height). "
            "Head stays facing RIGHT with slight counter-tilt. Continuous spine; no "
            "hinged/detached tail. Must look different from rest; smaller than swim2.",
            "base",
        ),
        PoseFrame(
            "swim1_2",
            "swim1",
            2,
            "edit",
            "CHANGE POSE: peak gentle cruise S — stronger connected arch than prior mid "
            "stroke; caudal tip higher UP; mid-body opposite bow. Whole fish redrawn as "
            "one silhouette. Propulsive swim, not rest/idle; still milder than deep wag.",
            "base",
        ),
        PoseFrame(
            "swim1_3",
            "swim1",
            3,
            "edit",
            "CHANGE POSE: opposite cruise stroke — mild reverse S, mid-body bows slightly "
            "UP, peduncle/caudal tip shift DOWN (~10–15% body height). Continuous spine; "
            "cohesive head/body/tail; clearly swimming; smaller than swim2.",
            "base",
        ),
        PoseFrame(
            "swim1_4",
            "swim1",
            4,
            "edit",
            "Returning cruise from prior down-stroke: softer reverse S, caudal mid-down, "
            "body almost leveling but still a swim silhouette (not straight rest). "
            "Connected whole fish; no tail-only hinge.",
            "prev",
        ),
        PoseFrame("swim1_5", "swim1", 5, "copy_base", "= base return", "base"),
        # --- swim2 (6): deep wag ---
        PoseFrame("swim2_0", "swim2", 0, "copy_base", "= base (no wag yet)", "base"),
        PoseFrame(
            "swim2_1",
            "swim2",
            1,
            "edit",
            "STRONG caudal UP + pronounced S. Motion must read larger than cruise.",
            "base",
        ),
        PoseFrame(
            "swim2_2",
            "swim2",
            2,
            "edit",
            "EXTREME caudal UP, deep body arch. LARGER than swim1.",
            "base",
        ),
        PoseFrame(
            "swim2_3",
            "swim2",
            3,
            "edit",
            "STRONG caudal DOWN, opposite deep S. LARGER than swim1.",
            "base",
        ),
        PoseFrame(
            "swim2_4",
            "swim2",
            4,
            "edit",
            "Caudal mid-down returning from DEEP stroke.",
            "base",
        ),
        PoseFrame("swim2_5", "swim2", 5, "copy_base", "= base return", "base"),
        # --- turn1 (5): standard ---
        PoseFrame("turn1_0", "turn1", 0, "copy_base", "= base, facing RIGHT", "base"),
        PoseFrame(
            "turn1_1",
            "turn1",
            1,
            "edit",
            "SE three-quarter toward camera; light foreshorten; small bank only.",
            "prev",
        ),
        PoseFrame(
            "turn1_2",
            "turn1",
            2,
            "edit",
            "FRONT view head-on; small bank only; not rolled.",
            "prev",
        ),
        PoseFrame(
            "turn1_3",
            "turn1",
            3,
            "edit",
            "SW three-quarter; continuing standard yaw; small bank only.",
            "prev",
        ),
        PoseFrame(
            "turn1_4",
            "turn1",
            4,
            "edit",
            "LEFT-facing exit rest: head LEFT, tail RIGHT, body level, mouth CLOSED, fins relaxed.",
            "prev",
        ),
        # --- turn2 (5): banked ---
        PoseFrame("turn2_0", "turn2", 0, "copy_base", "= base, facing RIGHT", "base"),
        PoseFrame(
            "turn2_1",
            "turn2",
            1,
            "edit",
            "SE three-quarter with HEAVY dorsal lean / bank toward camera.",
            "prev",
        ),
        PoseFrame(
            "turn2_2",
            "turn2",
            2,
            "edit",
            "Near head-on but rolled/tilted; dorsal offset; banked tight roll.",
            "prev",
        ),
        PoseFrame(
            "turn2_3",
            "turn2",
            3,
            "edit",
            "Rolling out to SW three-quarter; still heavily tilted/banked.",
            "prev",
        ),
        PoseFrame(
            "turn2_4",
            "turn2",
            4,
            "edit",
            "LEFT-facing exit rest (same as turn1 end): level, mouth CLOSED, head LEFT.",
            "prev",
        ),
    ]
    assert len(frames) == ATLAS_FRAME_COUNT, len(frames)
    return frames


def pose_jobs(fish: str) -> list[tuple[str, str]]:
    """Ordered (name, prompt) for dry-run / pack tooling. Copy-base frames use a marker prompt."""
    out: list[tuple[str, str]] = []
    for frame in pose_plan(fish):
        if frame.mode == "copy_base":
            out.append((frame.name, f"[COPY_BASE] {frame.delta}"))
        else:
            out.append((frame.name, build_edit_prompt(fish, frame)))
    return out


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


def parse_resolution_token(token: str) -> tuple[int, int]:
    cleaned = token.strip().lower().replace("×", "x")
    m = re.fullmatch(r"(\d+)x(\d+)", cleaned)
    if not m:
        raise argparse.ArgumentTypeError(
            f"invalid resolution {token!r}; expected WxH like 96x48"
        )
    return int(m.group(1)), int(m.group(2))


def resolve_resolutions(args: argparse.Namespace) -> list[tuple[int, int]]:
    """Product path: one resolution via --resolution or FISH_ATLAS_RESOLUTION (default 96x48).

    Lab playground may pass --all-resolutions to rebuild every size.
    """
    if args.all_resolutions:
        return list(ALL_RESOLUTIONS)
    tokens: list[str] = []
    if args.resolution:
        tokens.extend(args.resolution)
    env = os.environ.get("FISH_ATLAS_RESOLUTION", "").strip()
    if env:
        tokens.append(env)
    if not tokens:
        tokens = ["96x48"]
    out: list[tuple[int, int]] = []
    seen: set[tuple[int, int]] = set()
    for token in tokens:
        pair = parse_resolution_token(token)
        if pair not in ALL_RESOLUTIONS:
            raise SystemExit(
                f"ERROR: unsupported resolution {token!r}; "
                f"allowed: {', '.join(f'{w}x{h}' for w, h in ALL_RESOLUTIONS)}"
            )
        if pair not in seen:
            seen.add(pair)
            out.append(pair)
    return out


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
    p.add_argument(
        "--resolution",
        action="append",
        default=None,
        metavar="WxH",
        help="Only assemble this resolution (repeatable). Default/env FISH_ATLAS_RESOLUTION=96x48.",
    )
    p.add_argument(
        "--all-resolutions",
        action="store_true",
        help="Assemble every lab resolution (32/48/64/96). Overrides --resolution / env.",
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
    resolutions: list[tuple[int, int]] | None = None,
) -> None:
    global RESOLUTIONS
    RESOLUTIONS = list(resolutions) if resolutions else list(ALL_RESOLUTIONS)

    raw_dir = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    out_root = ROOT / "assets" / sample_id
    plan = pose_plan(species_name)

    print(f"species={species_name!r} sample_id={sample_id!r} frames={len(plan)}")
    print(f"atlas frames={ATLAS_FRAME_COUNT} → fish.png + fish.json")
    print(f"resolutions: {', '.join(f'{w}x{h}' for w, h in RESOLUTIONS)}")
    print(
        "tags: "
        + ",".join(t["id"] for t in ATLAS_TAGS)
        + f" (idle={IDLE_SHEET_FRAMES} swim={SWIM_SHEET_FRAMES} turn={TURN_SHEET_FRAMES})"
    )
    copy_n = sum(1 for f in plan if f.mode == "copy_base")
    edit_n = sum(1 for f in plan if f.mode == "edit")
    print(f"anchors: copy_base={copy_n} edit={edit_n}")

    if dry_run:
        for frame in plan:
            if frame.mode == "copy_base":
                marker = "COPY"
            elif frame.tag == "swim1" and frame.mode == "edit":
                marker = "EDIT←prev" if frame.ref == "prev" else "EDIT2P←base"
            else:
                marker = f"EDIT←{frame.ref}"
            print(f"  {frame.name:10} {marker:10} {frame.delta[:60]}")
        return

    raw_dir.mkdir(parents=True, exist_ok=True)
    out_root.mkdir(parents=True, exist_ok=True)
    ensure_legacy_aliases(raw_dir)

    base_path = raw_dir / "base.png"
    base: Image.Image | None = None

    if not assemble_only:
        ref = find_reference(sample_id) if from_reference else None
        print("== Base ==")
        if reuse_raw and base_path.is_file() and ref is None:
            base = Image.open(base_path).convert("RGBA")
            print(f"  reuse {base_path.relative_to(ROOT)}")
        elif ref is not None:
            base = ref
            save_png(base_path, base)
        elif base_path.is_file():
            # Prefer retaining existing base even on --no-reuse-raw for pose frames.
            base = Image.open(base_path).convert("RGBA")
            print(f"  keep existing {base_path.relative_to(ROOT)} (pose regen)")
        else:
            base_prompt = (
                f"{base_style} Straight side orthographic view, fish facing RIGHT, "
                "mouth CLOSED, neutral fins, centered, filling most of the frame. "
                "Single sprite only. Flat solid pure magenta #FF00FF background."
            )
            base = generate(base_prompt)
            save_png(base_path, base)

        assert base is not None
        prev_by_tag: dict[str, Image.Image] = {}
        for frame in plan:
            out_path = raw_dir / f"{frame.name}.png"
            if reuse_raw and out_path.is_file():
                print(f"== {frame.name} == (reuse)")
                prev_by_tag[frame.tag] = Image.open(out_path).convert("RGBA")
                continue
            if frame.mode == "copy_base":
                print(f"== {frame.name} == (copy base.png)")
                save_png(out_path, base)
                prev_by_tag[frame.tag] = base
                continue
            print(f"== {frame.name} ==")
            if frame.tag == "swim1" and frame.mode == "edit":
                # base = identity only; AI natural cruise (never warp_base)
                framed = edit_swim1_cruise(
                    base,
                    species_name,
                    frame.local_i,
                    prev=prev_by_tag.get(frame.tag),
                )
            else:
                if frame.ref == "prev" and frame.tag in prev_by_tag:
                    src = prev_by_tag[frame.tag]
                else:
                    src = base
                prompt = build_edit_prompt(species_name, frame)
                framed = edit(src, prompt)
            save_png(out_path, framed)
            prev_by_tag[frame.tag] = framed

    raw_by_name: dict[str, Image.Image] = {}
    missing = []
    for frame in plan:
        p = raw_dir / f"{frame.name}.png"
        if not p.is_file():
            missing.append(frame.name)
            continue
        raw_by_name[frame.name] = Image.open(p).convert("RGBA")
    if missing:
        print(f"ERROR: missing raw frames: {missing}", file=sys.stderr)
        sys.exit(1)

    # Same pose order as pose_plan / ATLAS_TAGS (idle* then swim* then turn*).
    ordered_names = [f.name for f in plan]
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
        "pipeline": "pose-redesign-v1",
        "neutral": {
            "sharedLocalFrame": 0,
            "notes": (
                "Anchor frames (tag local 0 and idle/swim return-to-rest) copy base.png; "
                "turn* last = left-facing exit rest (AI edit). Magenta chroma + chroma_key. "
                "swim1 mids = AI two-pass cruise (base=identity only; no warp_base); "
                "swim1_4 softens from prior down-stroke."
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
        "frameModes": {f.name: f.mode for f in plan},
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
    resolutions = resolve_resolutions(args)
    run_generation(
        name,
        sample_id,
        style,
        from_reference=from_ref,
        reuse_raw=reuse,
        dry_run=args.dry_run,
        assemble_only=args.assemble_only,
        resolutions=resolutions,
    )


if __name__ == "__main__":
    main()
