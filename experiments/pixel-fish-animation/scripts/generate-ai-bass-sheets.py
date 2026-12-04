#!/usr/bin/env python3
"""Thin alias for bass — prefer generate-ai-fish-sheets.py --species bass."""
from __future__ import annotations

import runpy
import sys
from pathlib import Path

TARGET = Path(__file__).with_name("generate-ai-fish-sheets.py")
# Inject --species bass unless the caller already passed --species / --list-presets
extra = sys.argv[1:]
has_species = any(a == "--species" or a.startswith("--species=") for a in extra)
has_list = "--list-presets" in extra
argv = [str(TARGET)]
if not has_species and not has_list:
    argv.extend(["--species", "bass"])
argv.extend(extra)
sys.argv = argv
runpy.run_path(str(TARGET), run_name="__main__")
