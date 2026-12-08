#!/usr/bin/env python3
"""Pack per-action sheets into one Aseprite-compatible atlas + JSON.

Input (existing lab layout):
  assets/<sample>/<W>x<H>/{idle,swim,turn}-sheet.png

Output:
  assets/<sample>/<W>x<H>/fish.png
  assets/<sample>/<W>x<H>/fish.json

Frame order (left → right, documented in meta.frameTags):
  idle1 (4) · idle2 (6) · idle3 (4) · swim1 (6) · swim2 (6) · turn1 (5) · turn2 (5)
  = 36 frames. Local frame 0 of every tag = shared neutral rest pose.

JSON shape (Aseprite hash export):
  frames: { "<tag>_<i>": { frame:{x,y,w,h}, duration, ... }, ... }
  meta.frameTags: [{ name, from, to, direction: "forward" }, ...]
  meta.image: "fish.png"

Examples:
  python3 scripts/pack-aseprite-atlas.py
  python3 scripts/pack-aseprite-atlas.py --sample bass-ai --res 48x24
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ["bass-ai", "trout-ai", "shark-ai"]
RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]

# Must match src/data/fish-sheet.ts / generation-meta
TAGS: list[dict] = [
    {"name": "idle1", "action": "idle", "frames": 4, "duration": 125, "note": "mouth closed"},
    {"name": "idle2", "action": "idle", "frames": 6, "duration": 125, "note": "mouth open-close"},
    {"name": "idle3", "action": "idle", "frames": 4, "duration": 125, "note": "fin flick closed"},
    {"name": "swim1", "action": "swim", "frames": 6, "duration": 100, "note": "cruise S-curve"},
    {"name": "swim2", "action": "swim", "frames": 6, "duration": 83, "note": "deep / aggressive wag"},
    {"name": "turn1", "action": "turn", "frames": 5, "duration": 120, "note": "standard SE→front→SW"},
    {"name": "turn2", "action": "turn", "frames": 5, "duration": 110, "note": "banked / tight roll"},
]

ACTION_SHEETS = {
    "idle": "idle-sheet.png",
    "swim": "swim-sheet.png",
    "turn": "turn-sheet.png",
}


def pack_one(sample: str, fw: int, fh: int) -> None:
    res = f"{fw}x{fh}"
    src_dir = ROOT / "assets" / sample / res
    if not src_dir.is_dir():
        print(f"SKIP missing {src_dir.relative_to(ROOT)}", file=sys.stderr)
        return

    # Slice frames from each per-action sheet in TAG order.
    frames_rgba: list[Image.Image] = []
    frame_entries: dict[str, dict] = {}
    tags_meta: list[dict] = []
    cursor = 0

    # Cache opened sheets
    sheets: dict[str, Image.Image] = {}
    action_offset: dict[str, int] = {"idle": 0, "swim": 0, "turn": 0}
    # Track how many frames we've already taken from each action sheet
    taken: dict[str, int] = {"idle": 0, "swim": 0, "turn": 0}

    for tag in TAGS:
        action = tag["action"]
        sheet_name = ACTION_SHEETS[action]
        sheet_path = src_dir / sheet_name
        if not sheet_path.is_file():
            raise FileNotFoundError(sheet_path)
        if action not in sheets:
            sheets[action] = Image.open(sheet_path).convert("RGBA")
            # sanity: height matches
            if sheets[action].height != fh:
                print(
                    f"WARN {sheet_path.relative_to(ROOT)} height {sheets[action].height} != {fh}",
                    file=sys.stderr,
                )

        sheet = sheets[action]
        n = tag["frames"]
        start_local = taken[action]
        for i in range(n):
            src_i = start_local + i
            box = (src_i * fw, 0, (src_i + 1) * fw, fh)
            crop = sheet.crop(box)
            if crop.size != (fw, fh):
                # pad / crop to exact cell
                cell = Image.new("RGBA", (fw, fh), (0, 0, 0, 0))
                cell.alpha_composite(crop.resize((fw, fh), Image.Resampling.NEAREST) if crop.size != (fw, fh) else crop)
                crop = cell
            atlas_i = cursor + i
            x = atlas_i * fw
            key = f"{tag['name']}_{i}"
            frames_rgba.append(crop)
            frame_entries[key] = {
                "frame": {"x": x, "y": 0, "w": fw, "h": fh},
                "rotated": False,
                "trimmed": False,
                "spriteSourceSize": {"x": 0, "y": 0, "w": fw, "h": fh},
                "sourceSize": {"w": fw, "h": fh},
                "duration": tag["duration"],
            }
        tags_meta.append(
            {
                "name": tag["name"],
                "from": cursor,
                "to": cursor + n - 1,
                "direction": "forward",
                "data": tag["note"],
            }
        )
        taken[action] += n
        cursor += n

    total = len(frames_rgba)
    atlas = Image.new("RGBA", (fw * total, fh), (0, 0, 0, 0))
    for i, fr in enumerate(frames_rgba):
        atlas.alpha_composite(fr, (i * fw, 0))

    out_png = src_dir / "fish.png"
    out_json = src_dir / "fish.json"
    atlas.save(out_png, format="PNG", optimize=True)

    meta = {
        "app": "Pixel Fish Animation Lab packer",
        "version": "1.0",
        "image": "fish.png",
        "format": "RGBA8888",
        "size": {"w": fw * total, "h": fh},
        "scale": "1",
        "frameTags": tags_meta,
        "layers": [{"name": "fish", "opacity": 255, "blendMode": "normal"}],
        "sliceNotes": (
            "One horizontal atlas. Tag local frame 0 = shared neutral rest for handoffs. "
            "Tags: idle1/2/3, swim1/2, turn1/2. ZiJason: open fish.json → meta.frameTags."
        ),
        "sampleId": sample,
        "resolution": res,
        "frameWidth": fw,
        "frameHeight": fh,
        "frameCount": total,
    }
    payload = {"frames": frame_entries, "meta": meta}
    # Also emit array form index list for easy player lookup
    meta["frameKeys"] = [f"{t['name']}_{i}" for t in TAGS for i in range(t["frames"])]

    with open(out_json, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2)
        fh.write("\n")

    print(f"  wrote {out_png.relative_to(ROOT)} ({atlas.width}x{atlas.height})")
    print(f"  wrote {out_json.relative_to(ROOT)} tags={[t['name'] for t in tags_meta]}")


def main() -> None:
    p = argparse.ArgumentParser(description="Pack per-action sheets → Aseprite fish.png+json")
    p.add_argument("--sample", default=None, help="bass-ai | trout-ai | shark-ai (default: all)")
    p.add_argument("--res", default=None, help="e.g. 48x24 (default: all)")
    args = p.parse_args()
    samples = [args.sample] if args.sample else SAMPLES
    resolutions = RESOLUTIONS
    if args.res:
        w, h = args.res.lower().split("x")
        resolutions = [(int(w), int(h))]

    for sample in samples:
        for fw, fh in resolutions:
            print(f"== {sample} {fw}x{fh} ==")
            pack_one(sample, fw, fh)
    print("DONE")


if __name__ == "__main__":
    main()
