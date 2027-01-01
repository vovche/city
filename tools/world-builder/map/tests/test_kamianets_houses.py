"""Numbers that the map keeps on a point, and the roof of a church in the shape of a cross."""
import sys
from pathlib import Path
from types import ModuleType

import pytest
from shapely.geometry import Polygon

MAP = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(MAP / 'generator'), str(MAP / 'kamianets')]
sys.modules.setdefault('tifffile', ModuleType('tifffile'))      # only the heights need it
import prepare  # noqa: E402

XY = lambda p: (p['lon'], p['lat'])


def house(way, x, size, **tags):
    ring = [(x, 0), (x + size, 0), (x + size, size), (x, size), (x, 0)]
    return {'type': 'way', 'id': way, 'tags': {'building': 'yes', **tags}, 'geometry': [{'lon': a, 'lat': b} for a, b in ring]}


def point(x, number):
    return {'type': 'node', 'id': 1, 'lon': x, 'lat': 5, 'tags': {'addr:housenumber': number}}


def test_a_private_house_takes_the_number_of_the_point_inside_it():
    own, known, large, two = house(1, 0, 10), house(2, 20, 10, **{'addr:housenumber': '7'}), house(3, 40, 14), house(4, 60, 10)
    points = [point(5, '25/3'), point(25, '9'), point(47, '1'), point(63, '2'), point(66, '4')]
    assert list(prepare.numbers_on_points([own, known, large, two, *points], XY)) == [1]
    assert own['tags']['addr:housenumber'] == '25/3' and known['tags']['addr:housenumber'] == '7'
    assert 'addr:housenumber' not in large['tags'] and 'addr:housenumber' not in two['tags']


def test_churches_get_a_body_under_their_tower():
    far = [{'type': 'way', 'id': way, 'tags': {'building': 'church'}, 'geometry': [{'lon': 2000, 'lat': 0}]} for way in (5, 795716046, 274499797)]
    assert list(prepare.low_churches(far, XY)) == [5, 795716046, 274499797]
    assert [e['tags']['height'] for e in far] == ['7', '5.5', '7']
    assert ['_roofWings' in e['tags'] for e in far] == [False, False, True]


def test_a_cross_has_a_gable_over_each_arm():
    text = (MAP / 'generator/stages/10_kit_buildings.py').read_text(encoding='utf-8')
    roof, wall = [], []
    scope = {'flat_roof': lambda *args: None, 'add_oriented': lambda m, *t: roof.append(t), 'add_triangle': lambda m, *t: wall.append(t)}
    exec(text[text.index('def wing_roofs('):text.index('def kit_cell(')], scope)
    cross = Polygon([(0, 3), (7, 3), (7, 0), (13, 0), (13, 3), (20, 3), (20, 10), (13, 10), (13, 13), (7, 13), (7, 10), (0, 10)])
    scope['wing_roofs'](cross, 7.0, 'roof', 'wall')
    tops = [max(p[1] for p in t) for t in roof]
    assert max(tops) == pytest.approx(7 + 3.5 * 0.6 + 0.03)                   # the ridge of the long arm
    assert {round(p[2], 1) for t in roof for p in t if p[1] > 9.1} == {6.5}    # which runs along its middle
    ends = {(round(p[0]), round(p[2])) for t in wall for p in t}
    assert {(0, 3), (0, 10), (20, 3), (20, 10), (7, 0), (13, 0), (7, 13), (13, 13)} <= ends
