#!/usr/bin/env python3
"""Panel-9 LOD for asset `peremohy-11`: bake the facade atlas from the full model and export
the box-massed model_lod.glb (same footprint/params as build.py). Plain python3, drives Blender.

    python3 build_lod.py
"""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_panel9_lod.py'
sys.argv = [
    str(SCRIPT),
    '--length', '76.1062', '--depth', '11.2571', '--floors', '9', '--seed', '184779883',
    '--asset-dir', str(HERE), '--id', 'peremohy-11',
]
runpy.run_path(str(SCRIPT), run_name='__main__')
