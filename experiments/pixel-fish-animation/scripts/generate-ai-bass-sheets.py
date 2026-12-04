#!/usr/bin/env python3
"""Generate AI pixel-art largemouth bass sheets via xAI grok-imagine-image-2.0.

Pipeline:
  1. Text→image base fish (side view, facing right, chroma-key BG)
  2. Image edits for Idle / Swim / Turn poses (same subject)
  3. Chroma-key → RGBA, crop, nearest-neighbor downscale to lab canvases
  4. Assemble horizontal 15-frame strips under assets/bass-ai/

Requires: XAI_API_KEY, pillow, requests
Never prints the API key.
"""
from __future__ import annotations

import base64
import json
import os
import sys
import time
import urllib.request
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
RAW_DIR = ROOT / "scripts" / "_ai_bass_raw"
OUT_DIR = ROOT / "assets" / "bass-ai"
META_PATH = ROOT / "assets" / "bass-ai" / "generation-meta.json"

API = "https://api.x.ai/v1/images"
MODEL = "grok-imagine-image-2.0"

# Lab canvases — at least 48×24 + one higher res; ship full set for UI parity
RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]
FRAMES = 15  # 4 idle + 6 swim + 5 turn

# Magenta chroma key (bright, uncommon on bass greens)
CHROMA = (255, 0, 255)
CHROMA_TOL = 85
NO_TEXT = (
    " Absolutely no text, letters, numbers, captions, labels, watermarks, or UI "
    "anywhere in the image. Only the fish sprite on solid pure magenta #FF00FF."
)

BASE_STYLE = (
    "16-bit era indie game pixel art sprite of one adult largemouth bass "
    "(Micropterus salmoides, 大嘴黑鱸). Olive-green back fading to cream belly, "
    "dark lateral blotches, oversized jaw, spiny then soft dorsal fins, "
    "forked caudal fin, visible eye with dark iris. Hard chunky pixels, limited "
    "palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, no blur, "
    "no photorealism, no watercolor. Flat solid pure magenta #FF00FF background "
    "filling the entire canvas behind the fish (chroma key). No text, no watermark, "
    "no ground shadow, no water, no rocks, no other animals."
)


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
    print(f"  generate… ({len(prompt)} chars prompt)")
    t0 = time.time()
    out = post_json("/generations", body)
    print(f"  done in {time.time() - t0:.1f}s")
    item = out["data"][0]
    if item.get("b64_json"):
        return b64_to_image(item["b64_json"])
    # fallback URL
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
    # JPEG is fine for chroma BG; keep RGB for smaller payload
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
    print(f"  edit… ({len(prompt)} chars prompt)")
    t0 = time.time()
    out = post_json("/edits", body)
    print(f"  done in {time.time() - t0:.1f}s")
    item = out["data"][0]
    if item.get("b64_json"):
        return b64_to_image(item["b64_json"])
    with urllib.request.urlopen(item["url"], timeout=60) as r:
        return Image.open(BytesIO(r.read())).convert("RGBA")


def chroma_key(img: Image.Image) -> Image.Image:
    """Make near-magenta pixels transparent; scrub pink fringe."""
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
    # Grow transparency into pink edge pixels
    alpha = rgba.split()[-1]
    inv = Image.eval(alpha, lambda v: 255 - v)
    grow = inv.filter(ImageFilter.MaxFilter(5))
    grow_px = grow.load()
    px = rgba.load()
    for y in range(h):
        for x in range(w):
            if grow_px[x, y] > 180:
                r, g, b, a = px[x, y]
                if a and (
                    (r >= 160 and b >= 140 and g < 160) or (r > g + 30 and b > g + 15)
                ):
                    px[x, y] = (0, 0, 0, 0)
    return rgba


def bbox_opaque(img: Image.Image, pad_frac: float = 0.06) -> tuple[int, int, int, int]:
    alpha = img.split()[-1]
    box = alpha.getbbox()
    if not box:
        return (0, 0, img.width, img.height)
    l, t, r, b = box
    pad_x = int((r - l) * pad_frac)
    pad_y = int((b - t) * pad_frac)
    l = max(0, l - pad_x)
    t = max(0, t - pad_y)
    r = min(img.width, r + pad_x)
    b = min(img.height, b + pad_y)
    return (l, t, r, b)


def fit_frame(img: Image.Image, fw: int, fh: int) -> Image.Image:
    """Crop to content, letterbox into fw×fh with NN downscale (crisp pixels)."""
    keyed = chroma_key(img)
    box = bbox_opaque(keyed)
    cropped = keyed.crop(box)
    # Scale to fit inside frame with small margin
    margin = max(1, min(fw, fh) // 16)
    max_w, max_h = fw - 2 * margin, fh - 2 * margin
    # Prefer width-dominant fish silhouette
    scale = min(max_w / cropped.width, max_h / cropped.height)
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    # Nearest-neighbor for pixel look
    scaled = cropped.resize((nw, nh), Image.Resampling.NEAREST)
    # Optional: further quantize toward crisp palette after scale
    canvas = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    ox = (fw - nw) // 2
    oy = (fh - nh) // 2
    canvas.alpha_composite(scaled, (ox, oy))
    return canvas


def assemble_sheet(frames: list[Image.Image], fw: int, fh: int) -> Image.Image:
    assert len(frames) == FRAMES
    sheet = Image.new("RGBA", (fw * FRAMES, fh), (0, 0, 0, 0))
    for i, fr in enumerate(frames):
        sheet.alpha_composite(fr, (i * fw, 0))
    return sheet


def save_png(path: Path, img: Image.Image) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path, format="PNG", optimize=True)
    print(f"  wrote {path.relative_to(ROOT)} ({img.width}x{img.height})")


POSE_PROMPTS: list[tuple[str, str]] = [
    # Idle 0–3
    (
        "idle0",
        "Edit into a game sprite idle pose: largemouth bass side view facing RIGHT, "
        "body level, fins relaxed, mouth slightly closed. Keep solid pure magenta #FF00FF "
        "background. Same pixel-art style, same fish identity, same crop scale."
        + NO_TEXT,
    ),
    (
        "idle1",
        "Edit idle variation: same bass facing RIGHT, dorsal fin lifted slightly, "
        "subtle gill flare. Magenta #FF00FF background. Same pixel style and framing."
        + NO_TEXT,
    ),
    (
        "idle2",
        "Edit idle variation: same bass facing RIGHT, pectoral fin angled down slightly, "
        "tail tip nudged up. Magenta #FF00FF background. Same pixel style." + NO_TEXT,
    ),
    (
        "idle3",
        "Edit idle variation: same bass facing RIGHT, fins settle, tiny jaw open. "
        "Magenta #FF00FF background. Same pixel style and framing." + NO_TEXT,
    ),
    # Swim 4–9
    (
        "swim0",
        "Edit swim stroke: bass facing RIGHT mid-stroke, caudal fin bent UP, "
        "body S-curve slight. Magenta #FF00FF background. Same pixel fish identity."
        + NO_TEXT,
    ),
    (
        "swim1",
        "Edit swim stroke: bass facing RIGHT, caudal fin mid-up, body pushed forward. "
        "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
    ),
    (
        "swim2",
        "Edit swim stroke: bass facing RIGHT, caudal fin straight, body stretched. "
        "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
    ),
    (
        "swim3",
        "Edit swim stroke: bass facing RIGHT, caudal fin bent strongly DOWN, body gentle "
        "S-curve. Keep centered side-view framing. Magenta #FF00FF background."
        + NO_TEXT,
    ),
    (
        "swim4",
        "Edit swim stroke: bass facing RIGHT, caudal fin mid-down, power stroke. "
        "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
    ),
    (
        "swim5",
        "Edit swim stroke: bass facing RIGHT, caudal fin returning toward center. "
        "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
    ),
    # Turn 10–14: right → SE → front → SW → left
    (
        "turn0",
        "Replace the fish pose with a clean game sprite: largemouth bass FULL SIDE VIEW "
        "facing RIGHT, body level, mouth slightly open. Same pixel-art bass identity. "
        "Solid pure magenta #FF00FF fills all empty space." + NO_TEXT,
    ),
    (
        "turn1",
        "Change the pose to a three-quarter turn toward the camera (southeast): body "
        "foreshortened, head angled toward viewer but still more right than left. "
        "Same pixel-art largemouth bass. Solid magenta #FF00FF background." + NO_TEXT,
    ),
    (
        "turn2",
        "Change the pose to FRONT VIEW facing the camera: narrow head-on silhouette, "
        "both eyes, mouth visible. Same pixel-art largemouth bass. Magenta #FF00FF "
        "background." + NO_TEXT,
    ),
    (
        "turn3",
        "Change the pose to three-quarter turn away (southwest): mostly facing left-ish, "
        "body foreshortened. Same pixel-art largemouth bass. Magenta #FF00FF background."
        + NO_TEXT,
    ),
    (
        "turn4",
        "Change the pose to FULL SIDE VIEW facing LEFT (heading left). Same pixel-art "
        "largemouth bass identity. Solid magenta #FF00FF background." + NO_TEXT,
    ),
]


def main() -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    print("== Base generate ==")
    base_prompt = (
        f"{BASE_STYLE} Straight side orthographic view, fish facing to the RIGHT, "
        "centered, filling most of the frame horizontally. Single sprite only."
    )
    base = generate(base_prompt, aspect_ratio="2:1", quality="medium")
    save_png(RAW_DIR / "base.png", base)

    raw_frames: list[Image.Image] = []
    for name, prompt in POSE_PROMPTS:
        print(f"== Pose {name} ==")
        # Seed from base for first idle; thereafter from previous for continuity
        src = base if not raw_frames else raw_frames[-1]
        # Prefer editing from base for turn extremes to avoid drift
        if name.startswith("turn") or name.startswith("idle"):
            src = base
        if name.startswith("swim"):
            src = base
        framed = edit(src, prompt, aspect_ratio="2:1", quality="medium")
        save_png(RAW_DIR / f"{name}.png", framed)
        raw_frames.append(framed)

    assert len(raw_frames) == FRAMES

    meta = {
        "model": MODEL,
        "approach": (
            "grok-imagine-image-2.0 text→image base + 15 image edits for Idle(4)/Swim(6)/Turn(5); "
            "magenta chroma-key; nearest-neighbor fit into lab canvases; horizontal strip"
        ),
        "clips": {"idle": 4, "swim": 6, "turn": 5},
        "resolutions": [f"{w}x{h}" for w, h in RESOLUTIONS],
        "frameCount": FRAMES,
    }

    print("== Assemble sheets ==")
    for fw, fh in RESOLUTIONS:
        fitted = [fit_frame(im, fw, fh) for im in raw_frames]
        sheet = assemble_sheet(fitted, fw, fh)
        save_png(OUT_DIR / f"fish-{fw}x{fh}.png", sheet)

    with open(META_PATH, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")
    print(f"  wrote {META_PATH.relative_to(ROOT)}")
    print("DONE")


if __name__ == "__main__":
    main()
