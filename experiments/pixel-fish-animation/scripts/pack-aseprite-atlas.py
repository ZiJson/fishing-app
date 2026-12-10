#!/usr/bin/env python3
"""Optional: rebuild Aseprite fish.png + fish.json from AI raw frames.

Primary path is `generate-ai-fish-sheets.py`, which writes the atlas directly.
This script only reassembles from `scripts/_ai_<sample-id>_raw/` (gitignored)
when you already have raw pose PNGs and do not want to call the API again.

Does NOT read idle/swim/turn-sheet.png (those are no longer lab assets).

Examples:
  python3 scripts/pack-aseprite-atlas.py --sample bass-ai
  python3 scripts/pack-aseprite-atlas.py --sample trout-ai --res 48x24
"""
from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLES = ["bass-ai", "trout-ai", "snakehead-ai"]
RESOLUTIONS = [(32, 16), (48, 24), (64, 32), (96, 48)]


def load_gen_module():
    path = ROOT / "scripts" / "generate-ai-fish-sheets.py"
    spec = importlib.util.spec_from_file_location("gen_ai_fish", path)
    if spec is None or spec.loader is None:
        raise RuntimeError(f"Cannot load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main() -> None:
    p = argparse.ArgumentParser(
        description="Rebuild fish.png+json from AI raw (optional; gen writes atlas directly)."
    )
    p.add_argument(
        "--sample", default=None, help="bass-ai | trout-ai | snakehead-ai (default: all)"
    )
    p.add_argument("--res", default=None, help="e.g. 48x24 (default: all)")
    args = p.parse_args()

    gen = load_gen_module()
    samples = [args.sample] if args.sample else SAMPLES
    resolutions = RESOLUTIONS
    if args.res:
        w, h = args.res.lower().split("x")
        resolutions = [(int(w), int(h))]

    for sample in samples:
        raw_dir = ROOT / "scripts" / f"_ai_{sample}_raw"
        if not raw_dir.is_dir():
            print(f"SKIP no raw dir {raw_dir.relative_to(ROOT)}", file=sys.stderr)
            continue
        # Derive species label from generation-meta or sample id
        species = sample.replace("-ai", "").replace("-", " ")
        meta_path = ROOT / "assets" / sample / "generation-meta.json"
        if meta_path.is_file():
            import json

            species = json.loads(meta_path.read_text()).get("species", species)

        gen.ensure_legacy_aliases(raw_dir)
        jobs = gen.pose_jobs(species)
        ordered = [n for n, _ in jobs]
        missing = [n for n in ordered if not (raw_dir / f"{n}.png").is_file()]
        if missing:
            print(f"ERROR {sample}: missing raw {missing[:5]}…", file=sys.stderr)
            sys.exit(1)

        tag_meta: list[tuple[str, int, int]] = []
        for tag in gen.ATLAS_TAGS:
            for i in range(tag["frames"]):
                tag_meta.append((tag["id"], i, tag["duration"]))

        print(f"== {sample} from raw ==")
        out_root = ROOT / "assets" / sample
        for fw, fh in resolutions:
            res_dir = out_root / f"{fw}x{fh}"
            rows = []
            for name, (tag, local_i, duration) in zip(ordered, tag_meta):
                raw = __import__("PIL.Image", fromlist=["Image"]).Image.open(
                    raw_dir / f"{name}.png"
                ).convert("RGBA")
                face_right = tag.startswith("idle") or tag.startswith("swim")
                rows.append(
                    (tag, local_i, gen.fit_frame(raw, fw, fh, face_right=face_right), duration)
                )
            gen.write_aseprite_atlas(
                res_dir,
                rows,
                fw=fw,
                fh=fh,
                sample_id=sample,
                species_name=species,
            )
            for legacy in ("idle-sheet.png", "swim-sheet.png", "turn-sheet.png"):
                lp = res_dir / legacy
                if lp.is_file():
                    lp.unlink()
                    print(f"  removed {lp.relative_to(ROOT)}")
    print("DONE")


if __name__ == "__main__":
    main()
