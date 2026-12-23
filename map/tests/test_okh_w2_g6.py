"""OKH-W2-G6 regression: D6 road z-fighting, D15 stale kit atlas, D16 gable UV.

Run: python3 -m pytest map/tests/test_okh_w2_g6.py
Set OKH_W2_G6_DATA=<work>/data.json to also gate a real build on coplanar road overlaps (D6).
"""
import ast
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import pytest

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
ATLAS_PY = HERE / 'build_kit_atlas.py'
ROAD_MATERIALS = ('path', 'road_dirt', 'road_gravel', 'road_concrete', 'road_service',
                  'road_minor', 'road_major')


def build_data_names(*names):
    """Exec only the named top-level defs/assignments of build_data.py (it is a script, not a module)."""
    tree = ast.parse(build_data.source())
    keep = []
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name in names:
            keep.append(node)
        elif isinstance(node, ast.Assign) and getattr(node.targets[0], 'id', '') in names:
            keep.append(node)
    ns = {'math': math, 'triangles': [], 'groups': {}}

    def add_triangle(material, *tri):
        ns['triangles'].append((material, tri, None))

    def add_triangle_uv(material, a, b, c, uvs):
        ns['triangles'].append((material, (a, b, c), uvs))

    ns['add_triangle'], ns['add_triangle_uv'] = add_triangle, add_triangle_uv
    exec(compile(ast.Module(keep, []), 'build_data', 'exec'), ns)
    return ns


# --- D6 -------------------------------------------------------------------------------

def test_road_surfaces_never_share_a_plane_within_a_class():
    ns = build_data_names('ROAD_LIFT', 'ROAD_SURFACE_LIFT', 'road_surface_lift')
    lift = ns['road_surface_lift']
    for kind in ns['ROAD_LIFT']:
        heights = [lift(kind, material) for material in ROAD_MATERIALS]
        assert len(set(round(h, 6) for h in heights)) == len(heights), kind


def test_road_class_order_survives_the_surface_tiebreak():
    ns = build_data_names('ROAD_LIFT', 'ROAD_SURFACE_LIFT', 'road_surface_lift')
    lift, classes = ns['road_surface_lift'], ns['ROAD_LIFT']
    for a, base_a in classes.items():
        for b, base_b in classes.items():
            if base_a < base_b:
                assert all(lift(a, ma) < lift(b, mb) for ma in ROAD_MATERIALS for mb in ROAD_MATERIALS), (a, b)


def test_production_roads_use_the_surface_lift():
    src = build_data.source()
    assert 'road_pieces.append((material, road_surface_lift(kind, material), poly, road_uv))' in src


def test_overlapping_surfaces_of_one_class_are_cut_not_stacked():
    shapely = pytest.importorskip('shapely')
    from shapely.geometry import box
    ns = build_data_names('drape_road_pieces')
    draped = []
    ns['STRtree'] = shapely.STRtree
    ns['drape_polygon'] = lambda material, poly, lift, road_uv=None: draped.append((material, lift, poly))
    dirt = box(0, 0, 10, 4)
    major = box(4, -2, 6, 6)
    far = box(0, 0, 10, 4)
    cut = ns['drape_road_pieces']([('road_dirt', 0.122, dirt, None),
                                   ('road_major', 0.129, major, None),
                                   ('road_major', 0.209, far, None)])   # `far` is another class: untouched
    by_material = {(m, round(l, 3)): p for m, l, p in draped}
    assert cut == 1
    assert by_material[('road_dirt', 0.122)].intersection(major).area == pytest.approx(0.0)
    assert by_material[('road_dirt', 0.122)].area == pytest.approx(40 - 8)
    assert by_material[('road_major', 0.129)].area == pytest.approx(major.area)


def coplanar_road_overlaps(data, min_area=0.02, tol=0.004):
    """Pairs of road triangles of different materials that overlap in plan and lie within `tol` m of each other."""
    from shapely.geometry import Polygon
    from shapely import STRtree
    tris = []
    for group in data['groups']:
        if group['material'] in ROAD_MATERIALS:
            for t in group['triangles']:
                tris.append((group['material'], t))
    polys = [Polygon([(t[i * 3], t[i * 3 + 2]) for i in range(3)]) if isinstance(t[0], (int, float))
             else Polygon([(p[0], p[2]) for p in t]) for _, t in tris]
    tree = STRtree(polys)

    def height(t, x, z):
        pts = [(t[i * 3], t[i * 3 + 1], t[i * 3 + 2]) for i in range(3)] if isinstance(t[0], (int, float)) \
            else [tuple(p) for p in t]
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = pts
        det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        if abs(det) < 1e-12:
            return None
        l1 = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det
        l2 = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det
        return l1 * ay + l2 * by + (1 - l1 - l2) * cy

    count = 0
    for i, poly in enumerate(polys):
        for j in tree.query(poly):
            j = int(j)
            if j <= i or tris[i][0] == tris[j][0]:
                continue
            inter = poly.intersection(polys[j])
            if inter.area < min_area:
                continue
            c = inter.representative_point()
            ya, yb = height(tris[i][1], c.x, c.y), height(tris[j][1], c.x, c.y)
            if ya is not None and yb is not None and abs(ya - yb) < tol:
                count += 1
    return count


@pytest.mark.skipif(not os.environ.get('OKH_W2_G6_DATA') or not shutil.which('python3'), reason='needs a built data.json')
def test_built_data_has_no_coplanar_road_overlaps():
    data = json.loads(Path(os.environ['OKH_W2_G6_DATA']).read_text())
    # 1348 before D6. The 14 left are road_concrete (rail-crossing decks / track ring) and a few
    # road_dirt/road_minor strips drawn outside the road loop; they are not part of this fix.
    assert coplanar_road_overlaps(data) <= 14


def test_coplanar_detector_sees_a_planted_overlap():
    pytest.importorskip('shapely')
    quad = lambda y: [[0, y, 0], [4, y, 0], [4, y, 4], [0, y, 4]]
    tri = lambda y: [quad(y)[0], quad(y)[1], quad(y)[2]]
    same = {'groups': [{'material': 'road_dirt', 'triangles': [tri(0.1)]},
                       {'material': 'road_major', 'triangles': [tri(0.1)]}]}
    apart = {'groups': [{'material': 'road_dirt', 'triangles': [tri(0.1)]},
                        {'material': 'road_major', 'triangles': [tri(0.109)]}]}
    assert coplanar_road_overlaps(same) == 1
    assert coplanar_road_overlaps(apart) == 0


# --- D15 ------------------------------------------------------------------------------

def run_atlas(*args):
    return subprocess.run([sys.executable, str(ATLAS_PY), *args], capture_output=True, text=True)


def test_atlas_check_fails_on_a_stale_cell_and_passes_when_fresh():
    from PIL import Image
    with tempfile.TemporaryDirectory() as tmp:
        fresh = Path(tmp) / 'fresh.png'
        assert run_atlas('--check', '--out', str(fresh)).returncode == 0
        ok = run_atlas('--check', '--out', str(Path(tmp) / 'again.png'), '--against', str(fresh))
        assert ok.returncode == 0, ok.stdout
        assert json.loads(ok.stdout)['stale_cells'] == []
        stale = Path(tmp) / 'stale.png'
        image = Image.open(fresh).convert('RGB')
        image.paste((1, 2, 3), (7 * 256 + 20, 20, 7 * 256 + 60, 60))   # slot 7
        image.save(stale)
        bad = run_atlas('--check', '--out', str(Path(tmp) / 'out.png'), '--against', str(stale))
        assert bad.returncode == 1
        assert json.loads(bad.stdout)['stale_cells'] == [7]
        missing = run_atlas('--check', '--out', str(Path(tmp) / 'o2.png'), '--against', str(Path(tmp) / 'no.png'))
        assert missing.returncode == 1


# --- D16 ------------------------------------------------------------------------------

def gable_uvs(width, rise):
    ns = build_data_names('add_kit_gable')
    cell = (0.25, 0.5, 0.25 + 256 / 2048, 0.5 + 256 / 2048)
    ring = [(0, 0), (width, 0), (width, 10), (0, 10)]
    ns['add_kit_gable'](ring, 0.0, 3.0, 3.0 + rise, 'roof_slate', cell)
    return cell, [t for t in ns['triangles'] if t[0] == 'kit_atlas']


def test_gable_uv_is_metric_like_walls():
    cell, tris = gable_uvs(8.0, 2.4)
    assert len(tris) == 2
    for _, _, uvs in tris:
        du = abs(uvs[1][0] - uvs[0][0])
        dv = abs(uvs[2][1] - uvs[0][1])
        assert du == pytest.approx(8.0 * 8 / 2048) or du == pytest.approx(10.0 * 8 / 2048)
        assert dv == pytest.approx(2.4 * 8 / 2048)
        assert du / dv == pytest.approx(abs(uvs[1][0] - uvs[0][0]) / dv)
        assert all(cell[0] - 1e-9 <= u <= cell[2] + 1e-9 and cell[1] - 1e-9 <= v <= cell[3] + 1e-9 for u, v in uvs)


def test_gable_texel_density_is_isotropic():
    """Same px/m horizontally and vertically (the old mapping squeezed 3x and 10x)."""
    for width, rise in ((6.0, 2.0), (9.0, 3.5)):
        _, tris = gable_uvs(width, rise)
        for _, (p, q, r), uvs in tris:
            base = math.hypot(q[0] - p[0], q[2] - p[2])
            height = r[1] - p[1]
            u_px = abs(uvs[1][0] - uvs[0][0]) * 2048 / base
            v_px = abs(uvs[2][1] - uvs[0][1]) * 2048 / height
            assert u_px == pytest.approx(8.0, rel=1e-6)
            assert v_px == pytest.approx(8.0, rel=1e-6)


def test_oversized_gable_shrinks_uniformly_inside_the_cell():
    cell, tris = gable_uvs(40.0, 2.4)
    for _, (p, q, r), uvs in tris:
        base = math.hypot(q[0] - p[0], q[2] - p[2])
        height = r[1] - p[1]
        assert abs(uvs[1][0] - uvs[0][0]) <= cell[2] - cell[0] + 1e-9
        assert (abs(uvs[1][0] - uvs[0][0]) / base) == pytest.approx(abs(uvs[2][1] - uvs[0][1]) / height)
