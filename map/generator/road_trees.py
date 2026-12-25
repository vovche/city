"""No tree stands on a roadway.

Trees come from many places (streets, yards, woods, river banks, open canopy data), each with its
own rules; this is the one rule all of them pass through before they are written.
"""
import math

import shapely
from shapely import STRtree
from shapely.geometry import LineString

# Ways a car drives on. Footways, cycleways and pedestrian areas may carry trees.
DRIVABLE = frozenset((
    'motorway', 'motorway_link', 'trunk', 'trunk_link', 'primary', 'primary_link', 'secondary',
    'secondary_link', 'tertiary', 'tertiary_link', 'residential', 'unclassified', 'living_street',
    'service', 'road', 'track'))
# Room a trunk keeps from the edge of the asphalt, m.
TRUNK_CLEAR_M = 0.4


def corridors(segments):
    """segments: (kind, points, drawn width) → the drivable strips, trunk room included."""
    return [LineString(pts).buffer(width / 2 + TRUNK_CLEAR_M, cap_style=2, join_style=2)
            for kind, pts, width in segments if kind in DRIVABLE and len(pts) >= 2]


def on_carriageway(points, strips):
    """points: [(x, z)] → one bool each: the point lies in a strip."""
    hit = [False] * len(points)
    if not points or not strips:
        return hit
    at = shapely.points(points)
    for index in STRtree(strips).query(at, predicate='intersects')[0]:
        hit[int(index)] = True
    return hit


def drop_from_rows(rows, ranges, strips):
    """Removes the rows of trees.json that stand in a strip, in place; `ranges` follows.

    rows: [x, base, z, ...]; ranges: {name: [start, end)}. Returns how many went.
    """
    hit = on_carriageway([(row[0], row[2]) for row in rows], strips)
    kept_before = [0]
    for gone in hit:
        kept_before.append(kept_before[-1] + (not gone))
    for name, (start, end) in ranges.items():
        ranges[name] = [kept_before[start], kept_before[end]]
    rows[:] = [row for row, gone in zip(rows, hit) if not gone]
    return len(hit) - len(rows)


def deck_strips(rows, inset=0.0):
    """Bridge and embankment rows of drive.json, [halfWidth, x, z, h, ...] → their strips."""
    return [LineString(list(zip(row[1::3], row[2::3]))).buffer(row[0] - inset, cap_style=2,
                                                              join_style=2)
            for row in rows if len(row) >= 7 and row[0] > inset]


def middle_of_roads(roads, class_widths, bridges):
    """Strips no tree may be in whatever the drawn width: the middle half of every drivable way
    of drive.json ([kind, points, ...]) and the decks without their edges."""
    narrow = [(row[0], row[1], max(class_widths.get(row[0], 5) / 2, 3)) for row in roads]
    return corridors(narrow) + deck_strips(bridges, inset=1.0)


# Width of a road class where drive.json gives none, m.
ROAD_WIDTHS = {'motorway': 22, 'trunk': 21, 'primary': 18, 'secondary': 15, 'tertiary': 11,
               'residential': 7, 'unclassified': 7, 'service': 6, 'living_street': 7}


def middle_of_drive(drive):
    """middle_of_roads of a whole drive.json, town and region."""
    return middle_of_roads(drive.get('roads', []) + drive.get('regionRoads', []), ROAD_WIDTHS,
                           drive.get('bridges', []))


# Where a tree that stands on a trodden path or a pavement goes: the nearest of these, m.
ASIDE_M = (0.8, 1.4, 2.0, 2.8)
# Room a trunk keeps from the edge of a path, m.
PATH_CLEAR_M = 0.3


def walkways(triangles):
    """The drawn paths and pavements, [((x, y, z), (x, y, z), (x, y, z))] → strips."""
    if not triangles:
        return []
    at = [[(a[0], a[2]), (b[0], b[2]), (c[0], c[2])] for a, b, c in triangles]
    return list(shapely.buffer(shapely.polygons(at), PATH_CLEAR_M, quad_segs=2))


def move_off_walkways(rows, ranges, paths, taken, ground):
    """A tree on a path steps aside to the nearest free place (x, z: its row changes, in place);
    with none it goes. `taken`: where it may not go besides the paths (roads, houses).
    ground(x, z) → height there. Returns (moved, dropped)."""
    hit = on_carriageway([(row[0], row[2]) for row in rows], paths)
    stuck = [i for i, on in enumerate(hit) if on]
    ways = [(math.cos(k * math.pi / 4) * far, math.sin(k * math.pi / 4) * far)
            for far in ASIDE_M for k in range(8)]
    places = [(rows[i][0] + dx, rows[i][2] + dz) for i in stuck for dx, dz in ways]
    closed = on_carriageway(places, paths + taken)
    gone = set()
    for n, i in enumerate(stuck):
        for k in range(len(ways)):
            if not closed[n * len(ways) + k]:
                x, z = places[n * len(ways) + k]
                rows[i][0], rows[i][1], rows[i][2] = float(x), float(ground(x, z)), float(z)
                break
        else:
            gone.add(i)
    kept_before = [0]
    for i in range(len(rows)):
        kept_before.append(kept_before[-1] + (i not in gone))
    for name, (start, end) in ranges.items():
        ranges[name] = [kept_before[start], kept_before[end]]
    rows[:] = [row for i, row in enumerate(rows) if i not in gone]
    return len(stuck) - len(gone), len(gone)
