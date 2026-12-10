#!/usr/bin/env python3
"""On-demand Aseprite atlas generation for the product aquarium API.

Writes fish.png + fish.json into --out-dir (catch-scoped). Does not rely on
Metro-bundled app assets.

Modes (FISH_ATLAS_GENERATOR or --mode):
  lab         — run experiments/.../generate-ai-fish-sheets.py (xAI + pillow),
                then copy the configured resolution into --out-dir.
  procedural  — synthesize a valid 32-frame atlas locally (no xAI). Useful for
                local plumbing tests; not a substitute for lab art quality.

Examples:
  python3 scripts/generate-fish-atlas-on-demand.py \\
    --species bass --sample-id bass-ai --resolution 96x48 \\
    --out-dir .generated/atlases/catch-1 --mode lab

  FISH_ATLAS_GENERATOR=procedural python3 scripts/generate-fish-atlas-on-demand.py \\
    --species trout --resolution 96x48 --out-dir /tmp/aq/1 --mode procedural
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
LAB_ROOT = ROOT / "experiments" / "pixel-fish-animation"
LAB_SCRIPT = LAB_ROOT / "scripts" / "generate-ai-fish-sheets.py"

# Must match lab ATLAS_TAGS / runtime player.
ATLAS_TAGS: list[dict] = [
    {"id": "idle1", "frames": 4, "duration": 125},
    {"id": "idle2", "frames": 6, "duration": 125},
    {"id": "swim1", "frames": 6, "duration": 100},
    {"id": "swim2", "frames": 6, "duration": 83},
    {"id": "turn1", "frames": 5, "duration": 120},
    {"id": "turn2", "frames": 5, "duration": 110},
]


def parse_res(token: str) -> tuple[int, int]:
    cleaned = token.strip().lower().replace("×", "x")
    w, h = cleaned.split("x", 1)
    return int(w), int(h)


def slugify(name: str) -> str:
    import re

    s = name.strip().lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return re.sub(r"-+", "-", s).strip("-") or "fish"


def write_aseprite_atlas(
    out_dir: Path,
    frames: list[Image.Image],
    *,
    fw: int,
    fh: int,
    sample_id: str,
    species_name: str,
    durations: list[int],
) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    sheet_w = fw * len(frames)
    sheet_h = fh
    sheet = Image.new("RGBA", (sheet_w, sheet_h), (0, 0, 0, 0))
    frame_map: dict = {}
    frame_keys: list[str] = []
    for i, im in enumerate(frames):
        fitted = im.convert("RGBA").resize((fw, fh), Image.Resampling.NEAREST)
        sheet.paste(fitted, (i * fw, 0), fitted)
        key = f"frame_{i:04d}"
        frame_keys.append(key)
        frame_map[key] = {
            "frame": {"x": i * fw, "y": 0, "w": fw, "h": fh},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": fw, "h": fh},
            "sourceSize": {"w": fw, "h": fh},
            "duration": durations[i],
        }

    cursor = 0
    frame_tags = []
    for tag in ATLAS_TAGS:
        n = tag["frames"]
        frame_tags.append(
            {
                "name": tag["id"],
                "from": cursor,
                "to": cursor + n - 1,
                "direction": "forward",
            }
        )
        cursor += n

    meta = {
        "app": "fishing-app-on-demand",
        "version": "1.0",
        "image": "fish.png",
        "format": "RGBA8888",
        "size": {"w": sheet_w, "h": sheet_h},
        "scale": "1",
        "frameTags": frame_tags,
        "frameKeys": frame_keys,
        "frameWidth": fw,
        "frameHeight": fh,
        "frameCount": len(frames),
        "sampleId": sample_id,
        "resolution": f"{fw}x{fh}",
        "species": species_name,
    }
    sheet.save(out_dir / "fish.png")
    (out_dir / "fish.json").write_text(
        json.dumps({"frames": frame_map, "meta": meta}, indent=2) + "\n",
        encoding="utf-8",
    )


def draw_fish_frame(fw: int, fh: int, *, phase: float, tag: str, color: tuple[int, int, int]) -> Image.Image:
    im = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # Body
    margin_x = max(2, fw // 12)
    margin_y = max(2, fh // 5)
    body = [margin_x, margin_y, fw - margin_x - fw // 8, fh - margin_y]
    d.ellipse(body, fill=(*color, 255))
    # Tail wag
    wag = int((phase - 0.5) * (fh // 4))
    tail = [
        (fw - margin_x - fw // 8, fh // 2),
        (fw - 2, fh // 2 - fh // 4 + wag),
        (fw - 2, fh // 2 + fh // 4 + wag),
    ]
    d.polygon(tail, fill=(*color, 255))
    # Eye
    ex = margin_x + (body[2] - body[0]) // 4
    ey = fh // 2 - max(1, fh // 10)
    er = max(1, min(fw, fh) // 16)
    d.ellipse([ex - er, ey - er, ex + er, ey + er], fill=(20, 20, 20, 255))
    # Mouth open on idle2 mid frames
    if tag == "idle2" and 0.3 < phase < 0.7:
        d.line([(ex, fh // 2 + er), (ex + er * 2, fh // 2 + er)], fill=(20, 20, 20, 255), width=1)
    return im


def species_color(name: str) -> tuple[int, int, int]:
    key = name.lower()
    if "trout" in key or "鱒" in name or "鳟" in name:
        return (180, 140, 120)
    if "snake" in key or "雷" in name or "黑魚" in name or "黑鱼" in name:
        return (60, 90, 70)
    if "bass" in key or "鱸" in name or "鲈" in name:
        return (90, 120, 70)
    # Stable hash color for free-form species
    h = sum(ord(c) for c in name) % 180
    return (40 + h % 80, 80 + (h * 3) % 90, 70 + (h * 5) % 80)


def generate_procedural(out_dir: Path, *, fw: int, fh: int, sample_id: str, species: str) -> None:
    color = species_color(species)
    frames: list[Image.Image] = []
    durations: list[int] = []
    for tag in ATLAS_TAGS:
        n = tag["frames"]
        for i in range(n):
            phase = 0 if i == 0 else i / max(1, n - 1)
            frames.append(draw_fish_frame(fw, fh, phase=phase, tag=tag["id"], color=color))
            durations.append(int(tag["duration"]))
    write_aseprite_atlas(
        out_dir,
        frames,
        fw=fw,
        fh=fh,
        sample_id=sample_id,
        species_name=species,
        durations=durations,
    )
    print(f"procedural atlas → {out_dir / 'fish.png'}")


def generate_lab(out_dir: Path, *, species: str, sample_id: str, resolution: str) -> None:
    if not LAB_SCRIPT.is_file():
        raise SystemExit(f"ERROR: lab script missing at {LAB_SCRIPT}")
    env = os.environ.copy()
    env["FISH_ATLAS_RESOLUTION"] = resolution
    cmd = [
        sys.executable,
        str(LAB_SCRIPT),
        "--species",
        species,
        "--sample-id",
        sample_id,
        "--resolution",
        resolution,
        "--from-reference",
    ]
    print("running:", " ".join(cmd), flush=True)
    subprocess.check_call(cmd, cwd=str(LAB_ROOT), env=env)
    src = LAB_ROOT / "assets" / sample_id / resolution
    png = src / "fish.png"
    js = src / "fish.json"
    if not png.is_file() or not js.is_file():
        raise SystemExit(f"ERROR: lab did not produce {png} / {js}")
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(png, out_dir / "fish.png")
    shutil.copy2(js, out_dir / "fish.json")
    print(f"lab atlas copied → {out_dir / 'fish.png'}")


def main() -> None:
    p = argparse.ArgumentParser(description="On-demand fish atlas for product API")
    p.add_argument("--species", required=True)
    p.add_argument("--sample-id", default=None)
    p.add_argument("--resolution", default=os.environ.get("FISH_ATLAS_RESOLUTION", "96x48"))
    p.add_argument("--out-dir", required=True)
    p.add_argument(
        "--mode",
        default=os.environ.get("FISH_ATLAS_GENERATOR", "lab"),
        choices=("lab", "procedural"),
    )
    args = p.parse_args()
    sample_id = args.sample_id or f"{slugify(args.species)}-ai"
    fw, fh = parse_res(args.resolution)
    out_dir = Path(args.out_dir).resolve()
    if args.mode == "procedural":
        generate_procedural(out_dir, fw=fw, fh=fh, sample_id=sample_id, species=args.species)
    else:
        generate_lab(out_dir, species=args.species, sample_id=sample_id, resolution=f"{fw}x{fh}")
    print("DONE")


if __name__ == "__main__":
    main()
