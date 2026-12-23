#!/usr/bin/env python3
"""Panel-9 asset `kyivska-101` (way/185421660): deterministic Blender model generator.

Rebuilds model.glb from the shared parameterised ../build_panel9.py with this
building's OSM MRR footprint (77.2703 x 11.9663 m), OSM levels (9) and seed (way id).
Run with Blender (flatpak): blender --background --python "$PWD/build.py"
"""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_panel9.py'
sys.argv = [
    str(SCRIPT), '--',
    '--length', '77.2703', '--depth', '11.9663', '--floors', '9', '--seed', '185421660',
    '--out', str(HERE / 'model.glb'), '--no-render', '--no-blend',
]
runpy.run_path(str(SCRIPT), run_name='__main__')
