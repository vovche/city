"""What kind of street a road of the private sector is. Pure: roads and houses in, a class out.

`main`   asphalt, pavements, markings
`street` asphalt with dirt verges, a pavement only where blocks of flats stand
`lane`   too narrow for pavements: packed earth or gravel from fence to fence
"""
import math

from shapely import STRtree
from shapely.geometry import LineString, Point

MAIN = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary'}
LOCAL = {'residential', 'unclassified', 'living_street'}
DRIVEN = MAIN | LOCAL
MARKED = MAIN
# Whose centre line goes on through a junction: a road of the same or a smaller number breaks it.
MARKING_RANK = {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2, 'tertiary': 3}
LANE_WORDS = ('провулок', 'тупик', 'проїзд', 'заїзд')
NARROW_M = 13.0         # between the house fronts of both sides less than this: no room for pavements
LONG_LANE_M = 600.0     # a «провулок» longer than this carries traffic: a street, though without slabs
SHORT_M = 160.0         # an unnamed or blind road shorter than this is a lane
END_M = 1.5


def is_lane_name(name):
    return any(word in name.lower() for word in LANE_WORDS)


def corridor(line, houses):
    """Usual free width between the fronts of the houses on both sides, m; None: a side is empty."""
    tree, shapes = houses
    if tree is None:
        return None
    count = max(2, int(line.length // 15))
    widths = []
    for k in range(count):
        s = (k + 0.5) * line.length / count
        at, ahead = line.interpolate(s), line.interpolate(min(line.length, s + 0.5))
        back = line.interpolate(max(0.0, s - 0.5))
        tx, tz = ahead.x - back.x, ahead.y - back.y
        length = math.hypot(tx, tz) or 1.0
        tx, tz = tx / length, tz / length
        sides = []
        for side in (1, -1):
            ray = LineString([(at.x, at.y), (at.x - tz * side * 30, at.y + tx * side * 30)]).buffer(4, cap_style=2)
            near = [at.distance(shapes[int(i)]) for i in tree.query(ray, predicate='intersects')]
            if near:
                sides.append(min(near))
        if len(sides) == 2:
            widths.append(sum(sides))
    return sorted(widths)[len(widths) // 2] if len(widths) >= max(2, count // 4) else None


def classify(roads, houses=()):
    """{road id: {'class', 'why', 'length', 'blind', 'corridor'}} of every drivable road.

    roads: dicts with `id`, `kind`, `name`, `pts`; houses: outlines of the mapped buildings.
    """
    roads = [road for road in roads if road['kind'] in DRIVEN and len(road['pts']) >= 2]
    lines = {road['id']: LineString(road['pts']) for road in roads}
    ends = STRtree(list(lines.values()))
    house_index = (STRtree(houses) if houses else None, houses)
    named = {}
    for road in roads:
        if road['name']:
            named[road['name']] = named.get(road['name'], 0.0) + lines[road['id']].length
    result = {}
    for road in roads:
        line = lines[road['id']]
        free = [end for end in (line.coords[0], line.coords[-1])
                if len(ends.query(Point(end), predicate='dwithin', distance=END_M)) < 2]
        length = named.get(road['name'], line.length)
        name, width = road['name'].lower(), None
        if road['kind'] in MAIN:
            kind, why = 'main', road['kind']
        elif is_lane_name(name) and length <= LONG_LANE_M:
            kind, why = 'lane', 'name'
        elif (width := corridor(line, house_index)) is not None and width < NARROW_M:
            kind, why = 'lane', 'narrow'
        elif length < SHORT_M and (free or not name):
            kind, why = 'lane', 'short'
        else:
            kind, why = 'street', 'local'
        result[road['id']] = {'class': kind, 'why': why, 'length': round(length), 'blind': bool(free),
                              'corridor': None if width is None else round(width, 1)}
    return result
