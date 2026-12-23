"""OKH-G2 regression: seamless wall maps, undistorted panel crops, margins, seam gate in --check."""
import ast
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_brick_textures as bt  # noqa: E402
import build_house_facades as bhf  # noqa: E402

WALL_MAPS = ('brick-red', 'brick-white', 'panel-gray')


def build_work(work):
    for spec in bt.SPECS:
        Image.fromarray(bt.build(spec)).save(work / spec['name'])


def ratios(path):
    gray = np.asarray(Image.open(path).convert('RGB')).astype(np.float64).mean(axis=2)
    return bt.seam_ratio(gray, 1)[0], bt.seam_ratio(gray, 0)[0]


def test_build_glb_keeps_seamless_maps():
    """D7: materials/*.jpg sheet crops must not override the seamless PNGs for the three wall maps."""
    tree = ast.parse((HERE / 'build_glb.py').read_text())
    loop = next(n for n in tree.body if isinstance(n, ast.For) and isinstance(n.target, ast.Name) and n.target.id == 'key')
    crops = next(n for n in tree.body if isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') == 'SHEET_CROP_TEXTURES')
    ns = {}
    exec(compile(ast.Module([crops], []), 'g', 'exec'), ns)
    assert not set(ns['SHEET_CROP_TEXTURES']) & {'brick_red_tex', 'brick_white_tex', 'panel_gray_tex'}
    assert loop.iter.id == 'SHEET_CROP_TEXTURES'


def test_materials_crops_inside_quadrant_and_not_stretched():
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['bun', str(HERE / 'build_materials.mjs'), tmp], check=True)
        src = (HERE / 'build_materials.mjs').read_text()
    import re
    for name in ('panel-gray', 'panel-low'):
        m = re.search(r"\[\"%s\", \"[\w-]+\", \[(\d+), (\d+), (\d+), (\d+)\]" % name, src)
        x, y, r, b = map(int, m.groups())
        assert abs((r - x) - (b - y)) <= 2, f'{name} crop {r - x}x{b - y} is stretched into a square tile'
        assert r <= 2036 - 8 and x >= 1372 + 8 and y >= 844 + 8 and b <= 1146 - 8


def test_seam_gate_fails_on_unseamless_map():
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        build_work(work)
        bhf.check_seams(work)  # passes on the procedural maps
        rng = np.random.default_rng(1)
        ramp = np.linspace(0, 255, 256)[None, :, None] * np.ones((256, 1, 3))
        Image.fromarray(np.clip(ramp + rng.normal(0, 3, ramp.shape), 0, 255).astype(np.uint8)).save(work / 'panel-gray.png')
        with pytest.raises(SystemExit):
            bhf.check_seams(work)


def test_procedural_maps_pass_gate():
    with tempfile.TemporaryDirectory() as tmp:
        work = Path(tmp)
        build_work(work)
        for stem in WALL_MAPS:
            assert max(ratios(work / f'{stem}.png')) <= bt.MAX_SEAM_RATIO


def test_build_glb_panel_gray_prefers_png():
    src = (HERE / 'build_glb.py').read_text()
    assert "'panel_gray_tex': 'panel-gray.png' if" in src
