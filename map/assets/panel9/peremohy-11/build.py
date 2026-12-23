#!/usr/bin/env python3
"""Panel-9 asset `peremohy-11` (way/184779883): deterministic Blender model generator.

Rebuilds model.glb from the shared parameterised ../build_panel9.py with this
building's OSM MRR footprint (76.1062 x 11.2571 m), OSM levels (9) and seed (way id).
Run with Blender (flatpak): blender --background --python "$PWD/build.py"
"""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_panel9.py'
sys.argv = [
    str(SCRIPT), '--',
    '--length', '76.1062', '--depth', '11.2571', '--floors', '9', '--seed', '184779883',
    '--out', str(HERE / 'model.glb'), '--no-render', '--no-blend',
]
runpy.run_path(str(SCRIPT), run_name='__main__')
