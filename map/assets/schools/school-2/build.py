#!/usr/bin/env python3
"""Build School No. 2 (пров. Сумський, 35 / OSM way 446586599) model.glb.

Run with Blender: blender --background --python "$PWD/build.py"
Writes model.glb and site.json next to this script from ../build_sites.py.
"""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_sites.py'
sys.argv = [str(SCRIPT), '--', '--site', 'school2', '--out-dir', str(HERE),
            '--out-name', 'model.glb', '--no-render', '--no-blend']
runpy.run_path(str(SCRIPT), run_name='__main__')
