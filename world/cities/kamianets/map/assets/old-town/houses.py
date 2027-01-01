"""The plain houses of rows.py on their real outlines.

`houses.json` holds, for every house, its outline in map metres and the middles of the walls that
stand against the next house: `python build.py --plan osm.json` writes it.
"""
import json
import math
from pathlib import Path

import old_houses
from details import EXTRAS
from old_roofs import clean, edges, outward
from rows import HOUSES, JOINED, LOW
from rows_east import MOVED, RUIN
from town_kit import Hole

_FILE = Path(__file__).resolve().parent / 'houses.json'
PLAN = json.loads(_FILE.read_text(encoding='utf-8')) if _FILE.exists() else {}
SIDES = {'e': (1, 0), 's': (0, 1), 'w': (-1, 0), 'n': (0, -1)}


def side_of(n):
    return max(SIDES, key=lambda k: n[0] * SIDES[k][0] + n[1] * SIDES[k][1])


def house(m, way, grade):
    """One house; every main wall takes the rules `by` its side of the world."""
    spec = {k: v for k, v in HOUSES[way].items() if k not in ('by', 'photo')}
    by, plan = HOUSES[way]['by'], PLAN[str(way)]
    ring = outward([tuple(p) for p in plan['ring']])
    shared = lambda a, b: any(math.dist(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), p) < 0.3 for p in plan['party'])
    faces, public = {}, set()
    sides = edges(ring)
    for k, (a, b, length, _, n) in enumerate(sides):
        side = side_of(n)
        longest = max(s[2] for s in sides if side_of(s[4]) == side)
        if side in by and length > 0.55 * longest:
            faces[str(k)] = {'doors': {}, **by[side]}
            if not by[side].get('plain'):   # a street front whose roof has no dormers
                public.add((a, b))
        elif any('doors' in rules for rules in by.values()):
            faces[str(k)] = {'doors': {}}
    foot, floor, eave, top = old_houses.house(
        m, ring, {**spec, 'faces': faces}, grade, lambda a, b: int(not by or (a, b) in public), shared, Hole)
    for a, b, length, _, _ in sides:
        if length > 0.6:
            m.solid(a, b, 0.25, foot, eave)
    if way in EXTRAS:
        EXTRAS[way](m, ring, foot, floor, eave, top, grade)


def row(ways):
    def build(m, grade):
        for way in ways:
            house(m, way, grade)
    return build


def save_plan(osm, target):
    """Outlines and party walls from an OpenStreetMap extract (© OpenStreetMap contributors, ODbL)."""
    from shapely.geometry import Point, Polygon
    from shapely.ops import unary_union
    lat0, lon0 = 48.6765, 26.57424
    scale = 111320 * math.cos(math.radians(lat0))
    shapes = {}
    for e in json.loads(Path(osm).read_text(encoding='utf-8'))['elements']:
        if e['type'] == 'way' and 'building' in (e.get('tags') or {}) and len(e.get('geometry') or ()) > 3:
            shapes[e['id']] = [(round((p['lon'] - lon0) * scale, 2), round((lat0 - p['lat']) * 110574, 2))
                               for p in e['geometry'][:-1]]
    for way, points in MOVED.items():
        shapes[way] = [next((new for old, new in points if math.dist(old, p) < 0.3), p) for p in shapes[way]]
    solid = {i: Polygon(r).buffer(0) for i, r in shapes.items()}
    out = {}
    for way in (*HOUSES, RUIN):
        whole = unary_union([solid[i].buffer(0.05) for i in (way, *JOINED.get(way, ()))]).buffer(-0.05, join_style=2)
        ring = outward(clean([(round(x, 2), round(z, 2)) for x, z in whole.exterior.coords[:-1]])) if way in JOINED else outward(shapes[way])
        beside = [p for i, p in solid.items() if i != way and i not in LOW and i not in JOINED.get(way, ()) and p.distance(solid[way]) < 1]
        party = []
        for a, b, _, _, n in edges(ring):
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if any(p.distance(Point(c[0] + n[0] * 0.4, c[1] + n[1] * 0.4)) < 0.3 for p in beside):
                party.append([round(c[0], 2), round(c[1], 2)])
        out[str(way)] = {'ring': [list(p) for p in ring], 'party': party}
    target.write_text(json.dumps(out, separators=(',', ':')).replace('},', '},\n') + '\n', encoding='utf-8', newline='\n')
