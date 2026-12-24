#!/usr/bin/env python3
"""Copy the preset snapshot of nirs4all-recipes for shared UI consumers."""

from __future__ import annotations

import argparse
from pathlib import Path

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--recipes", type=Path, required=True)
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    output = Path(__file__).resolve().parents[1] / "src" / "pipelines" / "studio-presets.json"
    content = (args.recipes / "catalog" / "studio-presets.json").read_bytes()
    if args.check:
        if output.read_bytes() != content:
            raise SystemExit("Shared Studio presets are stale; copy the snapshot again.")
    else:
        output.write_bytes(content)
