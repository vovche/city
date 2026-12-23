"""OKH-G4 regression (D2/D3/D4): ground, roads, water and roofs are wound upward and single-sided."""
import ast
import json
import math
import os
import shutil
import struct
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
import pytest

HERE = Path(__file__).resolve().parents[1] / 'generator'


def helpers():
    tree = ast.parse((HERE / 'build_glb.py').read_text())
    keep = [n for n in tree.body
            if (isinstance(n, ast.FunctionDef) and n.name in ('is_upward_material', 'upward_triangle'))
            or (isinstance(n, ast.Assign) and getattr(n.targets[0], 'id', '') == 'UPWARD_PREFIXES')]
    ns = {'math': math}
    exec(compile(ast.Module(keep, []), 'g', 'exec'), ns)
    return ns


def normal_y(tri):
    (ax, _, az), (bx, _, bz), (cx, _, cz) = tri
    return (bz - az) * (cx - ax) - (bx - ax) * (cz - az)


def test_upward_triangle_flips_down_only():
    ns = helpers()
    up = ((0, 0, 0), (1, 0, 1), (1, 0, 0))
    assert normal_y(up) > 0
    assert ns['upward_triangle'](up)[0] == up
    down = (up[0], up[2], up[1])
    fixed, uv = ns['upward_triangle'](down, ('a', 'b', 'c'))
    assert normal_y(fixed) > 0 and uv == ('a', 'c', 'b')
    wall = ((0, 0, 0), (1, 0, 0), (1, 2, 0))
    assert ns['upward_triangle'](wall)[0] == wall


def test_upward_material_names():
    is_up = helpers()['is_upward_material']
    for name in ('terrain', 'ground_field_0', 'green_forest', 'sidewalk', 'road_minor', 'water', 'roof_flat', 'house_trim_roof'):
        assert is_up(name), name
    for name in ('building_default', 'fence_green', 'tree_canopy_a', 'kit_atlas', 'window_glass'):
        assert not is_up(name), name


def read_glb(path):
    raw = path.read_bytes()
    length = struct.unpack_from('<I', raw, 12)[0]
    doc = json.loads(raw[20:20 + length])
    off = 20 + length + 8
    ctype = {5126: np.float32, 5123: np.uint16, 5125: np.uint32}

    def accessor(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        start = off + v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(raw, ctype[a['componentType']], a['count'] * n, start).reshape(a['count'], -1)

    return doc, accessor


@pytest.mark.skipif(not shutil.which('blender') and not os.environ.get('BLENDER'), reason='blender missing')
def test_glb_ground_and_roofs_face_up_and_are_single_sided():
    """Production boundary: build_glb.py in Blender -> GLB -> geometric normals and doubleSided."""
    def tri(a, b, c, y=0.0):
        return [(a[0], y, a[1]), (b[0], y, b[1]), (c[0], y, c[1])]

    cw = tri((0, 0), (1, 0), (1, 1))   # data-space y-normal negative (wound down)
    ccw = tri((0, 0), (1, 1), (1, 0))
    data = {'groups': [
        {'material': 'green_forest', 'triangles': [cw, ccw]},
        {'material': 'road_minor', 'triangles': [cw]},
        {'material': 'water', 'triangles': [cw]},
        {'material': 'roof_flat', 'triangles': [cw, ccw]},
        {'material': 'fence_green', 'triangles': [[(0, 0, 0), (1, 0, 0), (1, 2, 0)]]},
    ]}
    assert normal_y(cw) < 0 < normal_y(ccw)
    # Blender may be a flatpak whose sandbox does not share /tmp, so work under the home cache.
    cache = Path.home() / '.cache' / 'okhtyrka-test'
    cache.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=cache) as work:
        Path(work, 'data.json').write_text(json.dumps(data))
        env = dict(os.environ, OKHTYRKA_WORK=work)
        exe = os.environ.get('BLENDER') or shutil.which('blender')
        subprocess.run([exe, '-b', '--factory-startup', '--python-exit-code', '1',
                        '--python', str(HERE / 'build_glb.py')], check=True, env=env,
                       stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        doc, accessor = read_glb(Path(work, 'okhtyrka.glb'))
    mats = {m['name']: m for m in doc['materials']}
    for name in ('green_forest', 'road_minor', 'water', 'roof_flat'):
        assert not mats[name].get('doubleSided'), name
    assert mats['fence_green'].get('doubleSided')
    checked = 0
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            name = doc['materials'][prim['material']]['name']
            if name == 'fence_green':
                continue
            pos = accessor(prim['attributes']['POSITION'])
            idx = accessor(prim['indices']).ravel().astype(np.int64)
            a, b, c = pos[idx[0::3]], pos[idx[1::3]], pos[idx[2::3]]
            assert (np.cross(b - a, c - a)[:, 1] > 0).all(), name
            checked += len(a)
    assert checked == 6
