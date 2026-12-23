"""OKH-W3-G8 regression: D5 one terrain height function (triangle plane), D37 sign_face texture node.

Run: python3 -m pytest map/tests/test_okh_w3_g8.py
Vertical-ray check: a point is lifted onto the plane of the terrain triangle the mesh really has
(a,b,c / a,c,d, the loop at the top of build_data.py) and must agree with what terrain_at /
build_world.at() return. Before D5 they returned the bilinear surface (up to metres off on slopes).
"""
import ast
import math
import random
import re
from pathlib import Path

import sys

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
GRID, HALF, CELL = 64, 1052.8, 32.9


def script(name):
    return build_data.source() if name == 'build_data.py' else (HERE / name).read_text()


def exec_names(path, *names, ns=None):
    tree = ast.parse(script(path))
    keep = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
    assert {n.name for n in keep} == set(names)
    ns = ns if ns is not None else {}
    exec(compile(ast.Module(keep, []), path, 'exec'), ns)
    return ns


def make_heights(seed=3):
    rng = random.Random(seed)
    return [[rng.uniform(0, 12) for _ in range(GRID + 1)] for _ in range(GRID + 1)]


def mesh_height(heights, x, z):
    """Height of the terrain mesh under (x, z): barycentric on the triangle as generated."""
    ix = min(max(int((x + HALF) / CELL), 0), GRID - 1)
    iz = min(max(int((z + HALF) / CELL), 0), GRID - 1)
    x0, z0 = -HALF + ix * CELL, -HALF + iz * CELL
    a = (x0, heights[iz][ix], z0)
    b = (x0 + CELL, heights[iz][ix + 1], z0)
    c = (x0 + CELL, heights[iz + 1][ix + 1], z0 + CELL)
    d = (x0, heights[iz + 1][ix], z0 + CELL)
    for p, q, r in ((a, b, c), (a, c, d)):
        det = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2])
        l1 = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / det
        l2 = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / det
        l3 = 1 - l1 - l2
        if min(l1, l2, l3) >= -1e-9:
            return l1 * p[1] + l2 * q[1] + l3 * r[1]
    raise AssertionError('point outside both triangles')


def bilinear(heights, x, z):
    gx, gz = (x + HALF) / CELL, (z + HALF) / CELL
    ix, iz = min(max(int(gx), 0), GRID - 1), min(max(int(gz), 0), GRID - 1)
    fx, fz = gx - ix, gz - iz
    return (heights[iz][ix] * (1 - fx) + heights[iz][ix + 1] * fx) * (1 - fz) + (
        heights[iz + 1][ix] * (1 - fx) + heights[iz + 1][ix + 1] * fx) * fz


def build_data_terrain_at():
    return exec_names('build_data.py', 'terrain_at', ns={'HALF_X': HALF, 'HALF_Z': HALF, 'GRID': GRID})['terrain_at']


def build_world_at(heights):
    ns = {'heights': heights, 'grid': GRID, 'cell_x': CELL, 'cell_z': CELL, 'half_x': HALF, 'half_z': HALF}
    return exec_names('build_world.py', 'at', ns=ns)['at']


def sample_points(n=4000):
    rng = random.Random(7)
    return [(rng.uniform(-HALF + 1, HALF - 1), rng.uniform(-HALF + 1, HALF - 1)) for _ in range(n)]


def test_terrain_at_matches_the_rendered_triangle():
    heights, fn = make_heights(), build_data_terrain_at()
    worst = max(abs(fn(x, z, heights, CELL, CELL) - mesh_height(heights, x, z)) for x, z in sample_points())
    assert worst < 1e-6


def test_build_world_at_matches_the_rendered_triangle():
    heights = make_heights()
    at = build_world_at(heights)
    worst = max(abs(at(x, z) - mesh_height(heights, x, z)) for x, z in sample_points())
    assert worst < 1e-6


def test_terrain_at_and_world_at_agree_at_corners_and_edges():
    heights, fn, at = make_heights(), build_data_terrain_at(), build_world_at(make_heights())
    for x, z in [(-HALF, -HALF), (HALF, HALF), (-HALF, HALF), (0.0, 0.0), (HALF + 50, -HALF - 50)]:
        assert math.isfinite(fn(x, z, heights, CELL, CELL))
        assert abs(fn(x, z, heights, CELL, CELL) - at(x, z)) < 1e-9


def test_old_bilinear_diverged_so_the_gate_is_meaningful():
    heights = make_heights()
    diffs = sorted(abs(bilinear(heights, x, z) - mesh_height(heights, x, z)) for x, z in sample_points())
    assert diffs[-1] > 0.5  # the bug this brief removes


def test_no_bilinear_height_left_in_build_scripts():
    for name in ('build_data.py', 'build_world.py'):
        assert '* (1 - fx) + h10 * fx) * (1 - fz)' not in script(name)
        assert '(1 - fx) + heights[iz][ix + 1] * fx) * (1 - fz)' not in script(name)


# --- D37 --------------------------------------------------------------------------------

def test_sign_face_has_one_texture_node_clamped_without_alpha_link():
    src = (HERE / 'build_glb.py').read_text()
    body = src[src.index('def textured_material'):src.index('triangles_count = 0')]
    assert body.count("new('ShaderNodeTexImage')") == 1
    assert "outputs['Alpha']" not in body  # a second link from the node is what triggers the warning
    assert "'EXTEND' if name in ATLAS_CLAMP" in body
    assert "ATLAS_CLAMP = ('sign_face', 'river_atlas')" in src
    assert "alphaMode'] = 'MASK'" in src  # alpha still reaches the GLB through the post-export patch


def test_sign_uvs_keep_a_gutter_inside_the_atlas_cell():
    ns = exec_names('build_data.py', '_sign_box', ns={})
    ns.update(ATLAS_COLS=4, ATLAS_ROWS=8, ATLAS_CELL=256, SIGN_UV={'x': (1, 2)}, SIGN_GUTTER_PX=2)
    src = build_data.source()
    assert re.search(r'^SIGN_GUTTER_PX = 2$', src, re.M)
    u0, u1, v0, v1 = ns['_sign_box']('x')
    assert u0 == 0.25 + 2 / 1024 and abs(u1 - (0.5 - 2 / 1024)) < 1e-12
    assert abs(v0 - (1 - 3 / 8 + 2 / 2048)) < 1e-12 and abs(v1 - (1 - 2 / 8 - 2 / 2048)) < 1e-12
