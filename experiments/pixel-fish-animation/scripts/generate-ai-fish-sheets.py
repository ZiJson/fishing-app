#!/usr/bin/env python3
"""Generate AI pixel-art fish sheets via xAI grok-imagine-image-2.0.

Species-parameterized: any fish name / sample id. Bass is one preset.

Pipeline:
  1. Text→image base fish (side view, facing right, chroma-key BG)
  2. Image edits for Idle / Swim / Turn poses (same subject)
  3. Chroma-key → RGBA, crop, nearest-neighbor downscale to lab canvases
  4. Assemble horizontal 15-frame strips under assets/<sample-id>/

Requires: XAI_API_KEY, pillow
Never prints the API key.

Examples:
  python3 scripts/generate-ai-fish-sheets.py --species bass
  python3 scripts/generate-ai-fish-sheets.py --species "rainbow trout" --sample-id trout-ai
  python3 scripts/generate-ai-fish-sheets.py --list-presets
  npm run generate-ai-fish -- --species bass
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

# Lab canvases — at least 48×24 + one higher res; ship full set for UI parity
RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]
FRAMES = 15  # 4 idle + 6 swim + 5 turn

# Magenta chroma key (bright, uncommon on fish greens/silvers)
CHROMA = (255, 0, 255)
CHROMA_TOL = 85
NO_TEXT = (
    " Absolutely no text, letters, numbers, captions, labels, watermarks, or UI "
    "anywhere in the image. Only the fish sprite on solid pure magenta #FF00FF."
)

# Built-in species presets: cli key → (display name, sample id, style paragraph)
SPECIES_PRESETS: dict[str, tuple[str, str, str]] = {
    "bass": (
        "largemouth bass",
        "bass-ai",
        "16-bit era indie game pixel art sprite of one adult largemouth bass "
        "(Micropterus salmoides, 大嘴黑鱸). Olive-green back fading to cream belly, "
        "dark lateral blotches, oversized jaw, spiny then soft dorsal fins, "
        "forked caudal fin, visible eye with dark iris. Hard chunky pixels, limited "
        "palette (~24 colors), crisp 1-pixel outline, no anti-aliasing, no blur, "
        "no photorealism, no watercolor. Flat solid pure magenta #FF00FF background "
        "filling the entire canvas behind the fish (chroma key). No text, no watermark, "
        "no ground shadow, no water, no rocks, no other animals.",
    ),
    "trout": (
        "rainbow trout",
        "trout-ai",
        "16-bit era indie game pixel art sprite of one adult rainbow trout "
        "(Oncorhynchus mykiss). Silvery body with pink-magenta lateral stripe, "
        "small dark spots on back and dorsal/caudal fins, soft adipose fin hint, "
        "forked tail, streamer-shaped profile. Hard chunky pixels, limited palette "
        "(~24 colors), crisp 1-pixel outline, no anti-aliasing, no blur, no photorealism. "
        "Flat solid pure magenta #FF00FF background filling the entire canvas behind "
        "the fish (chroma key). No text, no watermark, no ground shadow, no water, "
        "no rocks, no other animals.",
    ),
}


def slugify(name: str) -> str:
    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    s = re.sub(r"-+", "-", s).strip("-")
    return s or "fish"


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
    margin = max(1, min(fw, fh) // 16)
    max_w, max_h = fw - 2 * margin, fh - 2 * margin
    scale = min(max_w / cropped.width, max_h / cropped.height)
    nw = max(1, int(round(cropped.width * scale)))
    nh = max(1, int(round(cropped.height * scale)))
    scaled = cropped.resize((nw, nh), Image.Resampling.NEAREST)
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


def generic_base_style(species_name: str, extra: str | None) -> str:
    extra_bit = f" {extra.strip()}" if extra and extra.strip() else ""
    return (
        f"16-bit era indie game pixel art sprite of one adult {species_name}."
        f"{extra_bit} Hard chunky pixels, limited palette (~24 colors), crisp "
        "1-pixel outline, no anti-aliasing, no blur, no photorealism, no watercolor. "
        "Flat solid pure magenta #FF00FF background filling the entire canvas behind "
        "the fish (chroma key). No text, no watermark, no ground shadow, no water, "
        "no rocks, no other animals."
    )


def pose_prompts(species_label: str) -> list[tuple[str, str]]:
    """Idle / Swim / Turn edit prompts parameterized by species label.

    Neutral handoff contract (lab waits on local frame 0 before clip switches):
      idle0 = master rest pose (shared visual)
      swim0 + swim5 = identical to idle0 (rest; no mid-wag)
      turn0 = identical to idle0 (entry rest, facing right)
      turn4 = mirror of idle0 facing LEFT (exit rest)
    """
    fish = species_label
    neutral = (
        f"NEUTRAL REST POSE for {fish}: FULL SIDE VIEW facing RIGHT, body perfectly level, "
        "spine straight (no S-curve), caudal fin centered/relaxed (not bent up or down), "
        "pectoral and dorsal fins relaxed, mouth slightly closed, same crop scale and "
        "pixel-art identity. This is the shared default frame for clip handoffs."
    )
    return [
        (
            "idle0",
            f"Edit into the MASTER {neutral} Keep solid pure magenta #FF00FF background."
            + NO_TEXT,
        ),
        (
            "idle1",
            f"Edit idle variation from the same {fish}: facing RIGHT, dorsal fin lifted slightly, "
            "subtle gill flare, still nearly the neutral rest pose. Magenta #FF00FF background. "
            "Same pixel style and framing." + NO_TEXT,
        ),
        (
            "idle2",
            f"Edit idle variation: same {fish} facing RIGHT, pectoral fin angled down slightly, "
            "tail tip barely nudged (still close to neutral). Magenta #FF00FF background."
            + NO_TEXT,
        ),
        (
            "idle3",
            f"Edit idle variation: same {fish} facing RIGHT, fins settle back toward neutral rest, "
            "tiny jaw open. Magenta #FF00FF background. Same framing." + NO_TEXT,
        ),
        (
            "swim0",
            f"CRITICAL: first swim frame must MATCH the master neutral rest pose exactly. {neutral} "
            "Do NOT bend the tail yet — this is the swim cycle start/rest for handoffs. "
            "Magenta #FF00FF background." + NO_TEXT,
        ),
        (
            "swim1",
            f"Edit swim stroke from neutral: {fish} facing RIGHT, caudal fin bent UP, "
            "body slight S-curve. Magenta #FF00FF background. Same pixel fish identity."
            + NO_TEXT,
        ),
        (
            "swim2",
            f"Edit swim stroke: {fish} facing RIGHT, caudal fin mid-up, body pushed forward. "
            "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
        ),
        (
            "swim3",
            f"Edit swim stroke: {fish} facing RIGHT, caudal fin bent strongly DOWN, body gentle "
            "S-curve. Keep centered side-view framing. Magenta #FF00FF background."
            + NO_TEXT,
        ),
        (
            "swim4",
            f"Edit swim stroke: {fish} facing RIGHT, caudal fin mid-down returning toward center. "
            "Magenta #FF00FF background. Same pixel style." + NO_TEXT,
        ),
        (
            "swim5",
            f"CRITICAL: last swim frame must RETURN to the master neutral rest pose (same as swim0/"
            f"idle0). {neutral} Magenta #FF00FF background." + NO_TEXT,
        ),
        (
            "turn0",
            f"CRITICAL: turn START must MATCH the master neutral rest pose. {neutral} "
            "Solid pure magenta #FF00FF fills all empty space." + NO_TEXT,
        ),
        (
            "turn1",
            "Change the pose to a three-quarter turn toward the camera (southeast): body "
            f"foreshortened, head angled toward viewer but still more right than left. "
            f"Same pixel-art {fish}. Solid magenta #FF00FF background." + NO_TEXT,
        ),
        (
            "turn2",
            "Change the pose to FRONT VIEW facing the camera: narrow head-on silhouette, "
            f"both eyes, mouth visible. Same pixel-art {fish}. Magenta #FF00FF background."
            + NO_TEXT,
        ),
        (
            "turn3",
            "Change the pose to three-quarter turn away (southwest): mostly facing left-ish, "
            f"body foreshortened. Same pixel-art {fish}. Magenta #FF00FF background."
            + NO_TEXT,
        ),
        (
            "turn4",
            f"CRITICAL: turn END is the EXIT NEUTRAL — same rest body as idle0 but FULL SIDE VIEW "
            f"facing LEFT (heading left), body level, caudal fin centered/relaxed, fins settled. "
            f"Same pixel-art {fish} identity and crop scale. Solid magenta #FF00FF background."
            + NO_TEXT,
        ),
    ]


def resolve_species(args: argparse.Namespace) -> tuple[str, str, str]:
    """Return (display_name, sample_id, base_style)."""
    key = args.species.strip().lower()
    if key in SPECIES_PRESETS and not args.prompt_extra and not args.sample_id:
        name, sample_id, style = SPECIES_PRESETS[key]
        return name, sample_id, style

    # Custom or override path
    if key in SPECIES_PRESETS:
        name, default_id, style = SPECIES_PRESETS[key]
        sample_id = args.sample_id or default_id
        if args.prompt_extra:
            style = generic_base_style(name, args.prompt_extra)
        return name, sample_id, style

    # Free-form species name
    name = args.species.strip()
    sample_id = args.sample_id or f"{slugify(name)}-ai"
    style = generic_base_style(name, args.prompt_extra)
    return name, sample_id, style


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    p = argparse.ArgumentParser(
        description="Generate AI pixel-art fish sprite sheets (Idle/Swim/Turn) via grok-imagine.",
    )
    p.add_argument(
        "--species",
        default="bass",
        help='Species preset key (bass, trout) or free-form name (e.g. "bluegill"). Default: bass',
    )
    p.add_argument(
        "--sample-id",
        default=None,
        help="Asset folder / lab sample id (default: preset id or <slug>-ai)",
    )
    p.add_argument(
        "--prompt-extra",
        default=None,
        help="Extra visual traits appended into a generic base style (custom species)",
    )
    p.add_argument(
        "--list-presets",
        action="store_true",
        help="Print built-in species presets and exit",
    )
    p.add_argument(
        "--dry-run",
        action="store_true",
        help="Resolve paths/prompts and print plan without calling the API",
    )
    return p.parse_args(argv)


def run_generation(species_name: str, sample_id: str, base_style: str, *, dry_run: bool) -> None:
    raw_dir = ROOT / "scripts" / f"_ai_{sample_id}_raw"
    out_dir = ROOT / "assets" / sample_id
    meta_path = out_dir / "generation-meta.json"
    prompts = pose_prompts(species_name)

    print(f"species={species_name!r} sample_id={sample_id!r}")
    print(f"raw={raw_dir.relative_to(ROOT)} out={out_dir.relative_to(ROOT)}")

    if dry_run:
        print("DRY RUN — no API calls")
        print(f"base style ({len(base_style)} chars): {base_style[:160]}…")
        print(f"poses: {[n for n, _ in prompts]}")
        return

    raw_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    print("== Base generate ==")
    base_prompt = (
        f"{base_style} Straight side orthographic view, fish facing to the RIGHT, "
        "centered, filling most of the frame horizontally. Single sprite only."
    )
    base = generate(base_prompt, aspect_ratio="2:1", quality="medium")
    save_png(raw_dir / "base.png", base)

    raw_frames: list[Image.Image] = []
    for name, prompt in prompts:
        print(f"== Pose {name} ==")
        src = base
        framed = edit(src, prompt, aspect_ratio="2:1", quality="medium")
        save_png(raw_dir / f"{name}.png", framed)
        raw_frames.append(framed)

    assert len(raw_frames) == FRAMES

    meta = {
        "model": MODEL,
        "species": species_name,
        "sampleId": sample_id,
        "approach": (
            "grok-imagine-image-2.0 text→image base + 15 image edits for Idle(4)/Swim(6)/Turn(5); "
            "magenta chroma-key; nearest-neighbor fit into lab canvases; horizontal strip; "
            "shared neutral rest pose on idle0/swim0/swim5/turn0 (+ turn4 exit-left rest)"
        ),
        "neutral": {
            "sharedLocalFrame": 0,
            "sheetFrame": 0,
            "notes": (
                "idle0 master rest; swim0+swim5 match idle0; turn0 matches idle0; "
                "turn4 = left-facing exit rest for flipFacingOnComplete handoff"
            ),
        },
        "clips": {"idle": 4, "swim": 6, "turn": 5},
        "resolutions": [f"{w}x{h}" for w, h in RESOLUTIONS],
        "frameCount": FRAMES,
    }

    print("== Assemble sheets ==")
    for fw, fh in RESOLUTIONS:
        fitted = [fit_frame(im, fw, fh) for im in raw_frames]
        sheet = assemble_sheet(fitted, fw, fh)
        save_png(out_dir / f"fish-{fw}x{fh}.png", sheet)

    with open(meta_path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2)
        fh.write("\n")
    print(f"  wrote {meta_path.relative_to(ROOT)}")
    print("DONE")
    print(
        f"Lab tip: assets/{sample_id}/ sheets use shared neutral local frame 0 "
        "(idle0/swim0/swim5/turn0; turn4 = left exit rest)."
    )


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    if args.list_presets:
        for key, (name, sample_id, _) in SPECIES_PRESETS.items():
            print(f"  {key:12} → {name}  (sample-id={sample_id})")
        return
    species_name, sample_id, base_style = resolve_species(args)
    run_generation(species_name, sample_id, base_style, dry_run=args.dry_run)


if __name__ == "__main__":
    main()
