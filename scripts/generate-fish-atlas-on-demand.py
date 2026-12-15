#!/usr/bin/env python3
"""DEPRECATED for the product path.

ZiJason: local machines may have no Python. Use the Node entrypoint instead:

  node scripts/generate-fish-atlas-on-demand.mjs ...

This file remains only as a historical reference of the prior Pillow CLI.
"""

from __future__ import annotations

import sys

sys.stderr.write(
    "ERROR: product atlas generation is Node-only.\n"
    "Use: node scripts/generate-fish-atlas-on-demand.mjs …\n"
)
sys.exit(2)
