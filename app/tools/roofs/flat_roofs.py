"""Which collider rows of drive.json have a flat roof, from the drawn triangles of the map build.

    python3 app/tools/roofs/flat_roofs.py .map-work/build/data.json app/src/drive

flat-roofs.json: [x, z, under], the middle of the row in decimetres and how far the roof deck lies
under the collider top, cm. roof-rooms.json: [x, z, x, z, x, z, x, z, top], the lift and stair
rooms standing on those decks, decimetres. Both need a new run after a map rebuild that moves or
reshapes houses.
"""
import collections
import glob
import json
import math
import os
import re
import sys

import numpy as np

CELL_M = 40
MIN_HEIGHT_M = 2.5
# A face with a normal this vertical is flat; a steeper one above UP_MIN is a pitched roof.
FLAT_NY = 0.995
UP_MIN = 0.3
# Flat deck area as a share of the footprint, and the pitched share that still counts as flat.
DECK_SHARE = 0.6
PITCHED_SHARE = 0.12
ROOFS = ('roof', 'parapet', 'concrete', 'panel', 'plaster', 'brick', 'metal', 'landmark')

data = json.load(open(sys.argv[1]))
tri = np.concatenate([np.asarray(g['triangles'], np.float32).reshape(-1, 9)
                      for g in data['groups'] if g['material'].startswith(ROOFS) and len(g['triangles'])])
cross = np.cross(tri[:, 3:6] - tri[:, 0:3], tri[:, 6:9] - tri[:, 0:3])
length = np.linalg.norm(cross, axis=1) + 1e-9
ny = np.abs(cross[:, 1]) / length
keep = ny > UP_MIN
tri, ny, area = tri[keep], ny[keep], length[keep] / 2
mid = tri.reshape(-1, 3, 3).mean(1)
cells = collections.defaultdict(list)
for i, (x, _, z) in enumerate(mid):
    cells[(int(x // CELL_M), int(z // CELL_M))].append(i)

# L-shaped houses fill only part of their rectangle: their parts tell the real area.
areas = collections.defaultdict(float)
for part in data['driveBuildingParts']:
    q = np.array(part[1:9], float).reshape(4, 2)
    areas[part[0]] += abs(float(np.dot(q[:, 0], np.roll(q[:, 1], -1))
                                - np.dot(q[:, 1], np.roll(q[:, 0], -1)))) / 2

out = []
for index, row in enumerate(data['driveBuildings']):
    corners = np.array(row[:8]).reshape(4, 2)
    base, top = row[8], row[9]
    if top - base < MIN_HEIGHT_M:
        continue
    centre = corners.mean(0)
    u, v = corners[1] - corners[0], corners[3] - corners[0]
    lu, lv = np.linalg.norm(u), np.linalg.norm(v)
    if lu < 3 or lv < 3:
        continue
    u, v = u / lu, v / lv
    reach = max(lu, lv)
    near = [i for ix in range(int((centre[0] - reach) // CELL_M), int((centre[0] + reach) // CELL_M) + 1)
            for iz in range(int((centre[1] - reach) // CELL_M), int((centre[1] + reach) // CELL_M) + 1)
            for i in cells.get((ix, iz), ())]
    if not near:
        continue
    k = np.array(near)
    rel = mid[k][:, [0, 2]] - centre
    k = k[(np.abs(rel @ u) < lu / 2 * 0.9) & (np.abs(rel @ v) < lv / 2 * 0.9)
          & (mid[k][:, 1] > base + 2) & (mid[k][:, 1] < top + 0.5)]
    if not len(k):
        continue
    flat = ny[k] > FLAT_NY
    heights = collections.Counter()
    for h, a in zip(np.round(mid[k][flat, 1], 1), area[k][flat]):
        heights[float(h)] += float(a)
    if not heights:
        continue
    deck = max(heights, key=heights.get)
    above = mid[k][:, 1] > deck - 0.3
    pitched = float(area[k][above & ~flat].sum())
    footprint = areas.get(index) or lu * lv
    if heights[deck] < DECK_SHARE * footprint * 0.81 * 0.75 or pitched > PITCHED_SHARE * footprint:
        continue
    # A deck far under the top is a floor or a yard, not the roof.
    if top - deck > 1.8:
        continue
    out.append([int(round(centre[0] * 10)), int(round(centre[1] * 10)), int(round((top - deck) * 100))])

def write(name, rows):
    with open(f'{sys.argv[2]}/{name}', 'w') as file:
        file.write('[\n' + ',\n'.join('  ' + json.dumps(row) for row in sorted(rows)) + '\n]\n')


def rooms():
    """The dark caps of the machine rooms, one quad per box."""
    caps = [g for g in data['groups'] if g['material'] == 'roof_cap']
    faces = [t for g in caps for t in np.asarray(g['triangles'], np.float64).reshape(-1, 3, 3)]
    keys = [{tuple(np.round(p, 2)) for p in t} for t in faces]
    boxes = []
    for points in keys:
        joined = [b for b in boxes if b & points]
        boxes = [b for b in boxes if not b & points] + [points.union(*joined)]
    result = []
    for box in boxes:
        top = max(p[1] for p in box)
        corners = np.array(sorted({(p[0], p[2]) for p in box if p[1] > top - 0.01}))
        if len(corners) != 4:
            continue
        rel = corners - corners.mean(0)
        order = np.argsort(np.arctan2(rel[:, 1], rel[:, 0]))
        result.append([int(round(v * 10)) for v in [*corners[order].ravel(), top]])
    return result


def hero_rooms():
    """Lift rooms of the nine-storey hero blocks, laid out as map/assets/panel9/build_panel9.py."""
    root = os.path.join(os.path.dirname(__file__), '../../../map/assets/panel9')
    result = []
    for script in glob.glob(f'{root}/*/build.py'):
        folder = os.path.dirname(script)
        place = json.load(open(f'{folder}/asset.json'))['placement']
        text = open(script).read()
        length, depth = (float(re.search(f"'--{n}', '([0-9.]+)'", text)[1]) for n in ('length', 'depth'))
        row = min(data['driveBuildings'], key=lambda r: math.hypot(
            sum(r[0:8:2]) / 4 - place['x'], sum(r[1:8:2]) / 4 - place['z']))
        corners = np.array(row[:8]).reshape(4, 2)
        side = max((corners[1] - corners[0], corners[3] - corners[0]), key=np.linalg.norm)
        side = side if side[0] >= 0 else -side
        yaw = math.atan2(side[1], side[0]) + place['yaw']
        c, s = math.cos(yaw), math.sin(yaw)
        sections = max(1, round(length / (3.2 * 6)))
        bay = length / (sections * 6)
        for section in range(sections):
            # The stair is the fourth bay of a section, the third of a mirrored one.
            middle = -length / 2 + (section * 6 + (3 if section % 2 == 0 else 2) + 0.5) * bay
            quad = []
            for lx, lz in ((-1.8, depth / 2 - 5.1), (1.8, depth / 2 - 5.1),
                           (1.8, depth / 2 - 0.5), (-1.8, depth / 2 - 0.5)):
                x = middle + lx
                quad += [place['x'] + c * x - s * lz, place['z'] + s * x + c * lz]
            result.append([int(round(v * 10)) for v in [*quad, row[8] + 30.65]])
    return result


ROOMS = rooms() + hero_rooms()
write('flat-roofs.json', out)
write('roof-rooms.json', ROOMS)
print(len(out), 'flat roofs of', len(data['driveBuildings']), 'rows,', len(ROOMS), 'roof rooms')
