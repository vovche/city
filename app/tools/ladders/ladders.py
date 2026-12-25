"""Where the fire ladders of the multi-storey buildings stand, from the map build.

    python3 app/tools/ladders/ladders.py .map-work/build/data.json app/src/drive

A building has three floors or more when its walls (deck of a flat roof, eave of a pitched one)
are MIN_WALL_M high. The ladder goes on the narrow end wall farthest from the road, on the other
end when that one is blocked. ladders.json: [x, z, nx, nz, top, flat]: the point on the wall,
decimetres; the outward normal, hundredths; the top of the wall, decimetres; 1 on a flat roof.
Reads flat-roofs.json and roof-rooms.json of the same folder (tools/roofs). Needs a new run after
a map rebuild that moves or reshapes houses.
"""
import collections
import json
import math
import sys

import numpy as np

MIN_WALL_M = 8.4
CELL_M = 40
ROAD_HALF_M = {'primary': 5.0, 'secondary': 4.5, 'tertiary': 4.0, 'unclassified': 3.0,
               'residential': 3.0, 'living_street': 2.5, 'pedestrian': 2.0}
# Offsets along the end wall tried from its middle, m.
ALONG_M = (0, 1.5, -1.5, 3, -3, 4.5, -4.5)
SIDE_MARGIN_M = 0.6
# How far inside the bounding rectangle the real wall may be, m.
NOTCH_M = 1.5
# Free room in front of the wall, m.
CLEAR_M = (0.3, 0.8, 1.3)
HERO_WALL_M = 27.7
HERO_DECK_M = 0.15
PARAPET_FROM_M = 9.5

data = json.load(open(sys.argv[1]))
folder = sys.argv[2]
rows = data['driveBuildings']
flat_under = {(x, z): under / 100 for x, z, under in json.load(open(f'{folder}/flat-roofs.json'))}
parts = collections.defaultdict(list)
for part in data['driveBuildingParts']:
    parts[part[0]].append(np.array(part[1:9], float).reshape(4, 2))
rooms = [(np.array(r[:8], float).reshape(4, 2) / 10, r[8] / 10)
         for r in json.load(open(f'{folder}/roof-rooms.json'))]


def quads_of(index):
    return parts.get(index) or [np.array(rows[index][:8], float).reshape(4, 2)]


def inside(quad, p):
    signs = [(quad[(i + 1) % 4][0] - quad[i][0]) * (p[1] - quad[i][1])
             - (quad[(i + 1) % 4][1] - quad[i][1]) * (p[0] - quad[i][0]) for i in range(4)]
    return all(s >= -1e-6 for s in signs) or all(s <= 1e-6 for s in signs)


def cell(p):
    return (int(p[0] // CELL_M), int(p[1] // CELL_M))


def around(table, p):
    cx, cz = cell(p)
    for ix in (cx - 1, cx, cx + 1):
        for iz in (cz - 1, cz, cz + 1):
            yield from table.get((ix, iz), ())


blocks = collections.defaultdict(list)
for index in range(len(rows)):
    for quad in quads_of(index):
        lo, hi = quad.min(0), quad.max(0)
        for ix in range(int(lo[0] // CELL_M), int(hi[0] // CELL_M) + 1):
            for iz in range(int(lo[1] // CELL_M), int(hi[1] // CELL_M) + 1):
                blocks[(ix, iz)].append((index, quad))

roads = collections.defaultdict(list)
for kind, points, _ in data['driveRoads']:
    half = ROAD_HALF_M.get(kind, 2.5)
    for a, b in zip(points, points[1:]):
        a, b = np.array(a[:2], float), np.array(b[:2], float)
        steps = max(1, int(np.linalg.norm(b - a) // CELL_M) + 1)
        for key in {cell(a + (b - a) * t / steps) for t in range(steps + 1)}:
            roads[key].append((a, b, half))


def to_segment(p, a, b):
    d = b - a
    t = min(1.0, max(0.0, float((p - a) @ d) / (float(d @ d) or 1.0)))
    return float(np.linalg.norm(p - a - d * t))


def road_distance(p):
    near = [to_segment(p, a, b) - half for a, b, half in around(roads, p)]
    if near:
        return min(near)
    return min(to_segment(p, a, b) - half for segments in roads.values() for a, b, half in segments)


def roof_triangles():
    groups = [g for g in data['groups'] if g['material'].startswith('roof')
              and g['material'] not in ('roof_cap', 'roof_ridge') and len(g['triangles'])]
    tri = np.concatenate([np.asarray(g['triangles'], float).reshape(-1, 3, 3) for g in groups])
    cross = np.cross(tri[:, 1] - tri[:, 0], tri[:, 2] - tri[:, 0])
    ny = np.abs(cross[:, 1]) / (np.linalg.norm(cross, axis=1) + 1e-9)
    tri = tri[(ny > 0.3) & (ny < 0.995)]
    table = collections.defaultdict(list)
    for t in tri:
        table[cell(t.mean(0)[[0, 2]])].append(t)
    return table


pitched = roof_triangles()


def wall_top(index):
    """(height of the top of the wall, flat roof) or None when nothing drawn tells it."""
    row = rows[index]
    base, top = row[8], row[9]
    centre = np.array(row[:8], float).reshape(4, 2).mean(0)
    if abs(top - base - HERO_WALL_M) < 0.05:
        return top + HERO_DECK_M, True
    under = flat_under.get((int(round(centre[0] * 10)), int(round(centre[1] * 10))))
    if under is not None:
        return top - under, True
    quads = quads_of(index)
    eaves = [v[1] for t in around(pitched, centre)
             if any(inside(q, t.mean(0)[[0, 2]]) for q in quads)
             for v in t if base + 2 < v[1] < top + 0.5]
    return (float(np.percentile(eaves, 5)), False) if eaves else None


def place(index, top, flat):
    """The wall point and normal, or the reason there is none."""
    corners = np.array(rows[index][:8], float).reshape(4, 2)
    centre = corners.mean(0)
    sides = [(corners[i], corners[(i + 1) % 4]) for i in range(4)]
    lengths = [np.linalg.norm(b - a) for a, b in sides]
    first = 0 if lengths[0] + lengths[2] <= lengths[1] + lengths[3] else 1
    ends = [sides[first], sides[first + 2]]
    ends.sort(key=lambda s: -road_distance((s[0] + s[1]) / 2))
    own = quads_of(index)
    reason = 'no wall at the end'
    for a, b in ends:
        middle, along = (a + b) / 2, (b - a) / np.linalg.norm(b - a)
        out = np.array([along[1], -along[0]])
        if out @ (middle - centre) < 0:
            out = -out
        half = np.linalg.norm(b - a) / 2 - SIDE_MARGIN_M
        for offset in (o for o in ALONG_M if abs(o) <= max(half, 0)):
            start = middle + along * offset
            depth = next((s / 10 for s in range(int(NOTCH_M * 10))
                          if any(inside(q, start - out * (s / 10 + 0.02)) for q in own)), None)
            if depth is None:
                continue
            wall = start - out * depth
            if not all(any(inside(q, wall + along * w - out * 0.2) for q in own) for w in (-0.3, 0.3)):
                continue
            front = [wall + out * d + along * w for d in CLEAR_M for w in (-0.3, 0.3)]
            if any(inside(q, p) for p in front for _, q in around(blocks, p)):
                reason = 'another building in front'
                continue
            if road_distance(wall + out * 0.7) < 0.3:
                reason = 'would stand on a roadway'
                continue
            step = wall - out * 0.7
            if flat and any(inside(q, step) and abs(t - top) < 4 for q, t in rooms):
                reason = 'a lift room at the top'
                continue
            return wall, out
    return reason


ladders, skipped = [], collections.Counter()
multi = 0
for index, row in enumerate(rows):
    base, top = row[8], row[9]
    if top - base < MIN_WALL_M:
        continue
    found = wall_top(index)
    if found is None:
        skipped['no drawn roof (landmark model)'] += 1
        continue
    height, flat = found
    if height - base < MIN_WALL_M:
        continue
    multi += 1
    spot = place(index, height, flat)
    if isinstance(spot, str):
        skipped[spot] += 1
        continue
    wall, out = spot
    ladders.append([int(round(wall[0] * 10)), int(round(wall[1] * 10)),
                    int(round(out[0] * 100)), int(round(out[1] * 100)),
                    int(round(height * 10)), int(flat)])

with open(f'{folder}/ladders.json', 'w') as file:
    file.write('[\n' + ',\n'.join('  ' + json.dumps(row) for row in sorted(ladders)) + '\n]\n')
print(multi, 'multi-storey,', len(ladders), 'ladders,', sum(row[5] for row in ladders), 'on flat roofs')
print('skipped', dict(skipped))
