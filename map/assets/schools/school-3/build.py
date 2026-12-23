#!/usr/bin/env python3
"""Build Lyceum No. 3 (вул. Шевченка, 22 / OSM way 362766748) model.glb.

Run with Blender: blender --background --python "$PWD/build.py"
Writes model.glb and site.json next to this script from ../build_school3.py.
"""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_school3.py'
sys.argv = [str(SCRIPT), '--', '--out-dir', str(HERE), '--out-name', 'model.glb',
            '--no-render', '--no-blend']
runpy.run_path(str(SCRIPT), run_name='__main__')
