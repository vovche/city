"""The rock of a cliff (rock_walls.py): where its lowest bed gives way to the shelf under it."""
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import rock_walls

KAMIANETS = Path(__file__).resolve().parents[4] / 'world/cities/kamianets/map'
# x, z, normal to the low side (+z), height of the wall
WALL = {'points': [[float(x), 0.0, 0.0, 1.0, 20.0] for x in range(0, 41, 5)]}


def cliff(_, z):
    """Level above, 12 m down within 2 m, then a bank that goes 1.7 m out per metre down."""
    return float(np.interp(z, [-1, 1, 6], [20, 8, 8 - 5 / 1.7]))


def bare_gap(*gentle):
    """Metres of the face without rock between its lowest bed and the next one."""
    triangles = rock_walls.face(WALL, cliff, 1000, lambda x, z: False, *gentle)
    bands = sorted({(min(ys), max(ys)) for material, tri in triangles if material == 'cliff_rock'
                    for ys in [[p[1] for p in tri]] if max(ys) - min(ys) > 0.02})
    return max(low - high for (_, high), (low, _) in zip(bands, bands[1:]))


def test_only_an_unbroken_cliff_has_no_loose_bed_at_its_foot():
    assert bare_gap() == bare_gap(rock_walls.GENTLE) > 1.5
    assert bare_gap(rock_walls.UNBROKEN) < 0.02


def test_the_named_cliffs_are_cliffs_of_the_map():
    site = json.loads((KAMIANETS / 'site.json').read_text(encoding='utf-8'))
    osm = json.loads((KAMIANETS / 'inputs/osm.json').read_text(encoding='utf-8'))
    cliffs = {e['id'] for e in osm['elements'] if (e.get('tags') or {}).get('natural') == 'cliff'}
    assert site['unbrokenCliffs'] and set(site['unbrokenCliffs']) <= cliffs
