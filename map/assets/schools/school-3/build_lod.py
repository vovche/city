#!/usr/bin/env python3
"""School hero LOD: bake the 1024 atlas from the full model and write model_lod.glb."""
import runpy
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE.parent / 'build_school_lod.py'
sys.argv = [str(SCRIPT), '--asset', 'school-3', '--asset-dir', str(HERE)]
runpy.run_path(str(SCRIPT), run_name='__main__')
