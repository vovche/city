"""OKH-W2-G5 regression (D12/D13/D14): dilated facade atlas, power-of-two size, centred doorstep, u sign."""
import ast
import math
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
sys.path.insert(0, str(HERE))
import build_house_facades as bhf  # noqa: E402


@pytest.fixture(scope='module')
def atlas():
    import subprocess
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(['bun', str(HERE / 'build_materials.mjs'), tmp], check=True)
        return np.asarray(bhf.build(Path(tmp)))


def cell_mask():
    mask = np.zeros((bhf.ATLAS_H, bhf.ATLAS_W), bool)
    for row in range(len(bhf.TYPES)):
        for wall in range(3):
            x, y = bhf.cell_origin(row, wall)
            mask[y:y + int(bhf.WALL_H_M * bhf.PX_M), x:x + int(bhf.WALLS_M[wall] * bhf.PX_M)] = True
    return mask


def test_atlas_is_power_of_two(atlas):
    assert atlas.shape == (512, 1024, 3)


def test_gutters_are_dilated_not_black(atlas):
    """D12: every non-wall texel repeats its nearest wall edge texel; no texel next to a wall is (0,0,0)."""
    mask = cell_mask()
    assert not mask.all() and (~mask).sum() > 0
    gutter = atlas[~mask]
    assert not (gutter.sum(axis=1) == 0).any()
    for row in range(len(bhf.TYPES)):
        for wall in range(3):
            x, y = bhf.cell_origin(row, wall)
            w, h = int(bhf.WALLS_M[wall] * bhf.PX_M), int(bhf.WALL_H_M * bhf.PX_M)
            # the gutter columns to the right / rows below equal the edge column / row of the cell
            assert (atlas[y:y + h, x + w] == atlas[y:y + h, x + w - 1]).all() or bhf.GUTTER < 2
            assert (atlas[y:y + h, x - 1] == atlas[y:y + h, x]).all() or bhf.GUTTER < 2
    # mip 3 averages 8 px: the darkest 8x8 block touching a wall edge must stay near wall brightness
    lum = atlas.astype(float).mean(axis=2)
    ys, xs = np.nonzero(~mask)
    assert lum[ys, xs].min() > 20


def test_cells_do_not_overlap_and_fit():
    seen = np.zeros((bhf.ATLAS_H, bhf.ATLAS_W), int)
    for row in range(len(bhf.TYPES)):
        for wall in range(3):
            x, y = bhf.cell_origin(row, wall)
            w, h = int(bhf.WALLS_M[wall] * bhf.PX_M), int(bhf.WALL_H_M * bhf.PX_M)
            assert x >= 0 and y >= 0 and x + w <= bhf.ATLAS_W and y + h <= bhf.ATLAS_H
            seen[y:y + h, x:x + w] += 1
    assert seen.max() == 1


def test_doorstep_centred_on_door():
    src = (HERE / 'build_house_facades.py').read_text()
    # door 2.74..3.86 (centre 3.30); step 1.44 wide must be centred on it
    assert 'rect_m(draw, 0, 0, 2.58, 0.85, 1.44, 0.08' in src
    assert abs((2.58 + 1.44 / 2) - (2.74 + 1.12 / 2)) < 1e-9


def right_of(nx, nz):
    return (nz, -nx)   # right-hand direction of a viewer outside the wall, y up


@pytest.mark.parametrize('angle', range(0, 360, 15))
def test_u_span_reads_left_to_right(angle):
    """D14: u at the right-hand end of the wall (seen from outside) is the larger one."""
    a = math.radians(angle)
    nx, nz = math.cos(a), math.sin(a)
    for sign in (1, -1):
        rx, rz = right_of(nx, nz)
        tx, tz = sign * rx, sign * rz
        u_p0, u_p1 = bhf.u_span(tx, tz, nx, nz, 0.2, 0.8)
        # p1 is at +t from p0; the right-hand end is p1 when t points right
        assert (u_p1 - u_p0) * sign > 0


def build_data_facade_ns():
    tree = ast.parse(build_data.source())
    fn = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == 'add_facade_wall')
    calls = []

    def add_triangle_uv(mat, a, b, c, uv):
        calls.append((a, b, c, uv))
    ns = {'facades': bhf, 'PRIVATE_TYPES': bhf.TYPES, 'FACADE_ROW_H': bhf.ROW_H,
          'add_triangle_uv': add_triangle_uv}
    exec(compile(ast.Module([fn], []), 'bd', 'exec'), ns)
    return ns, calls


@pytest.mark.parametrize('angle', range(0, 360, 45))
def test_production_facade_is_not_mirrored(angle):
    a = math.radians(angle)
    nx, nz = math.cos(a), math.sin(a)
    rx, rz = right_of(nx, nz)
    for sign in (1, -1):
        ns, calls = build_data_facade_ns()
        ns['add_facade_wall'](0.0, 0.0, sign * rx, sign * rz, nx, nz, 0.0, 3.85, 'red-brick', 0)
        (p0, p1, _p2, uv) = calls[0]
        # screen x of a world point is its dot with the right-hand direction; u must grow with it
        sx = lambda p: p[0] * rx + p[2] * rz
        du = uv[1][0] - uv[0][0]
        dx = sx(p1) - sx(p0)
        assert du * dx > 0
