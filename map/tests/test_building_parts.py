"""Unit probes for map/generator/building_parts.py (plain python, uses shapely).

Run with the Okhtyrka venv python:
    python map/tests/test_building_parts.py
"""
import math
import sys
from pathlib import Path

from shapely.geometry import Point, Polygon
from shapely.ops import unary_union

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import building_parts  # noqa: E402

L_SHAPE = [(0, 0), (10, 0), (10, 4), (4, 4), (4, 10), (0, 10)]
U_SHAPE = [(0, 0), (12, 0), (12, 10), (9, 10), (9, 3), (3, 3), (3, 10), (0, 10)]
H_SHAPE = [(0, 0), (3, 0), (3, 4), (7, 4), (7, 0), (10, 0), (10, 10), (7, 10),
           (7, 6), (3, 6), (3, 10), (0, 10)]
# School No. 7 (OSM way 202371930), local x/z from the drive collider bug report.
SCHOOL_7 = [(2240.6, -4.6), (2237.2, 8.4), (2248.8, 41.6), (2238.7, 45.7),
            (2225.2, 8.0), (2231.4, -21.3), (2278.3, -10.7), (2275.3, 2.4)]
SCHOOL_7_OLD_RECT = [(2278.3, -10.7), (2231.4, -21.3), (2217.4, 40.9), (2264.3, 51.5)]
# A comb footprint (10 teeth) that needs more than 8 exact quads.
_COMB = [(0, 0), (100, 0), (100, 4)]
for _i in range(9, -1, -1):
    _x0, _x1 = _i * 10, _i * 10 + 3
    _COMB += [(_x1, 4), (_x1, 20), (_x0, 20), (_x0, 4)]
COMB = _COMB


def flat_to_ring(flat):
    return [(flat[i], flat[i + 1]) for i in range(0, 8, 2)]


def convex_quad(part):
    poly = Polygon(flat_to_ring(part)).buffer(0)
    assert poly.geom_type == 'Polygon' and poly.area > 1e-4, part
    assert poly.area >= 0.999 * poly.convex_hull.area, f'not convex: {part}'
    return poly


def check_parts(poly, parts, *, exact=True):
    assert 0 < len(parts) <= building_parts.MAX_PARTS, len(parts)
    polygons = [convex_quad(part) for part in parts]
    for polygon in polygons:
        outside = polygon.difference(poly.buffer(0.5, quad_segs=16))
        assert outside.is_empty or outside.area < 1e-6, (
            f'part {list(polygon.exterior.coords)} leaves the footprint by '
            f'{outside.area:.3f} m2')
    covered = unary_union(polygons).intersection(poly).area / poly.area
    if exact:
        assert covered > 0.999, f'coverage {covered:.4f}'
    return polygons, covered


def test_l_u_h_shapes():
    for name, ring, expected in (('L', L_SHAPE, 2), ('U', U_SHAPE, 3), ('H', H_SHAPE, 3)):
        poly = Polygon(ring)
        parts = building_parts.decompose_footprint(poly)
        assert len(parts) == expected, (name, len(parts), parts)
        check_parts(poly, parts)
        assert building_parts.needs_parts(poly), name


def test_school_7_exact_polygon():
    poly = Polygon(SCHOOL_7)
    old_rect = Polygon(SCHOOL_7_OLD_RECT)
    assert poly.area > 1200 and old_rect.area > 3000
    parts = building_parts.decompose_footprint(poly)
    assert len(parts) == 3, parts
    polygons, _ = check_parts(poly, parts)
    # Tight: the sum of part areas matches the footprint, not the 47x64 m rectangle.
    total = sum(p.area for p in polygons)
    assert abs(total - poly.area) < 1.0, (total, poly.area)
    # A point on Shevchenka street inside the old rectangle but outside the school is free.
    road_point = Point(2229.7, 41.5)
    assert old_rect.contains(road_point) and not poly.buffer(0.2).contains(road_point)
    assert not any(p.buffer(1e-6).contains(road_point) for p in polygons)


def test_rectangle_needs_no_parts():
    poly = Polygon([(0, 0), (20, 0), (20, 12), (0, 12)])
    assert not building_parts.needs_parts(poly)
    assert building_parts.decompose_footprint(poly) == []


def test_complex_footprint_is_capped_and_tight():
    poly = Polygon(COMB)
    parts = building_parts.decompose_footprint(poly)
    assert len(parts) == building_parts.MAX_PARTS, len(parts)
    _polygons, covered = check_parts(poly, parts, exact=False)
    assert covered > 0.7, covered


def test_footprint_parts_indexing():
    poly = Polygon(L_SHAPE)
    rows = building_parts.footprint_parts(poly, 42)
    assert len(rows) == 2
    for row in rows:
        assert len(row) == 9 and row[0] == 42
        assert all(isinstance(v, (int, float)) and math.isfinite(v) for v in row)


if __name__ == '__main__':
    test_l_u_h_shapes()
    test_school_7_exact_polygon()
    test_rectangle_needs_no_parts()
    test_complex_footprint_is_capped_and_tight()
    test_footprint_parts_indexing()
    print('building_parts: all probes passed')
