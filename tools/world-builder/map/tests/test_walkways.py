"""Paths and stairs of a canyon (canyon_ways.py, walkways.py) and the ground cut for them (relief.py)."""
import sys
from pathlib import Path

import numpy as np
import pytest
import shapely

MAP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(MAP / 'generator'), str(MAP / 'kamianets')]
import canyon_ways
import walkway_builder
import walkways

SITE = {'river': {'widthM': 16}, 'bridges': [{'wayIds': [9], 'style': 'foot'}]}


def way(way_id, points, **tags):
    return {'type': 'way', 'id': way_id, 'tags': tags, 'geometry': [{'lon': x, 'lat': z} for x, z in points]}


def xy(p, z=None):
    return (p['lon'], p['lat']) if z is None else (p, z)


def geo(x, z):
    return {'lon': x, 'lat': z}


RIVER = way(1, [(-200, 0), (200, 0)], waterway='river')


def mark(*elements, walks=None):
    elements = [RIVER, *elements]
    canyon_ways.mark(elements, xy, geo, {**SITE, 'walks': walks or {}})
    return {e['id']: e for e in elements}


def test_only_the_ways_of_the_canyon_are_marked():
    out = mark(way(2, [(0, 30), (50, 30)], highway='path'), way(3, [(0, 400), (50, 400)], highway='path'),
               way(4, [(0, 30), (50, 30)], highway='footway', footway='sidewalk'), way(9, [(0, -20), (0, 20)], highway='footway'),
               way(5, [(0, 30), (50, 30)], highway='residential'))
    assert [i for i, e in out.items() if e['tags'].get('_walk')] == [2]


def test_a_path_drawn_in_the_water_goes_ashore():
    out = mark(way(2, [(0, 3), (50, 3)], highway='path'), way(3, [(80, -20), (80, 20)], highway='path'))
    middle = [p['lat'] for p in out[2]['geometry'][1:-1]]
    assert min(middle) > 8 and max(middle) < 11
    assert len(out[3]['geometry']) == 2          # a ford stays


def test_site_changes_and_adds_ways():
    walks = {'2': {'points': [[0, 30, 5], [10, 30, 9]], '_rail': 'parapet'},
             '77': {'highway': 'steps', 'points': [[10, 30, 9], [20, 30, 12]]}}
    out = mark(way(2, [(0, 30), (50, 30)], highway='steps'), walks=walks)
    assert out[2]['tags']['_levels'] == [5, 9] and out[2]['tags']['_rail'] == 'parapet'
    assert out[77]['tags']['_walk'] and out[77]['tags']['_rail'] == 'pipe'


def built(tags, points, ground):
    triangles = []
    builder = walkway_builder.Builder(lambda material, *tri: triangles.append((material, tri)), ground)
    walk = walkways.Walk(5, {'highway': 'path', **tags}, points)
    s, h = builder.build(walk)
    return walk, s, h, triangles, builder


def test_a_path_is_level_across_and_nowhere_under_the_ground():
    slope = lambda x, z: 0.5 * z + 0.1 * x
    walk, s, h, triangles, _ = built({'_widthM': 1.6}, [(0, 0), (40, 0)], slope)
    assert (h > 0.5 * walk.half + 0.1 * s).all()
    top = [tri for material, tri in triangles if material == 'path' and max(abs(p[2]) for p in tri) < 1.0]
    for tri in top:
        by_x = {}
        for x, y, _ in tri:
            by_x.setdefault(round(x, 3), []).append(y)
        assert all(max(ys) - min(ys) < 1e-6 for ys in by_x.values())


def test_a_stair_has_steps_of_one_height():
    walk, s, h, _, builder = built({'highway': 'steps', '_levels': [0, 6], '_rail': 'pipe'}, [(0, 0), (14, 0)], lambda x, z: 0.0)
    steps = walkways.treads(walk, s, h)
    rise = np.diff([y for _, _, y in steps])
    assert rise == pytest.approx(np.full(len(rise), walkways.RISER_M))
    assert steps[0][0] == 0 and steps[-1][1] == pytest.approx(14)
    assert all(a[1] == pytest.approx(b[0]) for a, b in zip(steps, steps[1:]))
    assert builder.decks and all(row[-1] == 1 for row in builder.solids)


def test_ways_that_meet_have_one_height():
    ground = lambda x, z: 10.0 if x < 0 else 0.0
    steep = walkways.Walk(1, {'highway': 'path'}, [(-10, 0), (6, 0)])
    along = walkways.Walk(2, {'highway': 'path'}, [(6, 0), (6, 30)])
    walkways.settle([steep, along], ground, {(6, 30): 4.0})
    assert walkways.height_at([steep], (6, 0)) == pytest.approx(walkways.height_at([along], (6, 0)))
    assert walkways.height_at([along], (6, 30)) == 4.0
    for walk in (steep, along):
        s, h = walk.profile
        assert (np.abs(np.diff(h)) <= walkways.STEEPEST_PATH * np.diff(s) + 0.01).all()


def test_a_ford_is_not_a_dam():
    out = mark(way(2, [(0, -30), (0, 30)], highway='path'))
    (a, b), = out[2]['tags']['_fords']
    assert 16 < b - a < 20
    bed = lambda x, z: 0.0 if abs(z) < 9 else 6.0
    walk = walkways.Walk(2, out[2]['tags'], [(0, -30), (0, 30)])
    walkways.settle([walk], bed, {})
    s, h = walk.profile
    assert h[np.abs(s - 30) < 5].max() < 0.2


def test_railing_leaves_the_inside_of_a_turn_free():
    # x to the east, then z to the south: the inside of the turn is on the right-hand side
    *_, builder = built({'highway': 'steps', '_levels': [0, 4, 8], '_rail': 'parapet', '_widthM': 2}, [(0, 0), (8, 0), (8, 8)],
                        lambda x, z: 0.0)
    outlines = [shapely.Polygon(list(zip(r[0:8:2], r[1:8:2]))) for r in builder.solids]
    rails = [p for p in outlines if p.area / (p.length / 2) < 0.5]            # not the body of the stair
    path = shapely.LineString([(0, 0), (7.6, 0.4), (8, 8)])          # cuts the corner
    assert min(r.distance(path) for r in rails) > 0.35
    assert any(r.distance(shapely.Point(8, -1)) < 0.5 for r in rails)      # the outside is closed


def test_a_way_climbs_from_the_edge_of_a_street():
    walk = walkways.Walk(1, {'highway': 'steps', '_widthM': 2}, [(0, 0), (20, 0)])
    street = shapely.box(-3, -5, 3, 5)
    ground = lambda x, z: 0.0 if x < 3 else min((x - 3) * 0.55, 5)
    walk.bed = [[0, 0, 1.5], [20, 0, 5]]
    walkways.settle([walk], ground, {}, street)
    s, h = walk.profile
    assert np.interp(2.9, s, h) < 0.2
    assert (np.diff(h) / np.diff(s)).max() < walkways.STEEPEST_STAIR + 0.02


def test_a_stair_of_known_heights_keeps_its_steps_beside_a_street():
    street = shapely.box(7, -5, 12, 5)
    for tags, reach in (({'_levels': [0, 4]}, 9.9), ({}, 7.2)):
        found = []
        builder = walkway_builder.Builder(lambda m, *t: found.append((m, t)), lambda x, z: x * 0.4, street)
        builder.build_all([walkways.Walk(1, {'highway': 'steps', '_widthM': 2, **tags}, [(0, 0), (10, 0)])])
        assert max(p[0] for m, t in found if m.startswith('floor') for p in t) == pytest.approx(reach, abs=0.4)
