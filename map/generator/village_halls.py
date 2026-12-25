"""The buildings of a village that are not one rectangular house: large ones and irregular outlines.

The map data says no more about them than `building=yes` (or `ruins`), so what each one is drawn as
is read from its shape, its distance to a road and its neighbours; no sign or name is given to it.
An irregular outline is split into rectangular wings, and every wing gets walls and a roof.
"""
import math

from shapely import affinity
from shapely.geometry import Point, Polygon, box

import village_houses as vh

WING_SIDE_M = 3.0
MAX_WINGS = 4
MERGE_M = 2.0             # vertices closer than this along an axis make one cut
CELL_SHARE = 0.55         # a cut cell belongs to the outline when this much of it lies inside
FLOOR_M = 3.0             # floor height of the facades the shader draws
SKIRT_M = 0.6             # wall between the ground and the first floor
BAY_M = 3.2
# app/src/render/city/facade-contract.ts
WINDOWS, BLIND, SHOP, CIVIC = 0, 1, 3, 6

SHOP_WALLS = ('facade_plaster__e2d3a8', 'facade_plaster__c9d6cc', 'facade_silicate__ffffff')
PUBLIC_WALLS = ('facade_plaster__e6dcc0', 'facade_brick__ffffff', 'facade_silicate__ffffff',
                'facade_plaster__d8b9a0')
FLAT_WALLS = ('facade_silicate__ffffff', 'facade_brick__ffffff')
FARM_WALLS = ('brick_silicate__ffffff', 'brick_red__ffffff')
DOOR = 'metal_painted__5a4030'
GATE = 'metal_painted__4a5a50'
DECK = 'roof_flat'


def wings(outline):
    """Rectangles (four corners each) that together cover an outline, the largest first."""
    frame = list(outline.minimum_rotated_rectangle.exterior.coords)
    edge = max(zip(frame, frame[1:]), key=lambda e: math.dist(*e))
    angle = math.atan2(edge[1][1] - edge[0][1], edge[1][0] - edge[0][0])
    pivot = outline.centroid
    flat = affinity.rotate(outline, -angle, origin=pivot, use_radians=True)
    ring = list(flat.simplify(1.0).exterior.coords)

    def cuts(axis):
        values = sorted(point[axis] for point in ring)
        kept = [values[0]]
        for value in values[1:]:
            if value - kept[-1] > MERGE_M:
                kept.append(value)
        kept[-1] = values[-1]
        return kept

    xs, ys = cuts(0), cuts(1)
    if len(xs) < 2 or len(ys) < 2:
        return []
    free = {(i, j) for i in range(len(xs) - 1) for j in range(len(ys) - 1)
            if flat.intersection(box(xs[i], ys[j], xs[i + 1], ys[j + 1])).area
            >= CELL_SHARE * (xs[i + 1] - xs[i]) * (ys[j + 1] - ys[j])}
    found = []
    while free and len(found) < MAX_WINGS:
        best = None
        for i0, j0 in free:
            for i1 in range(i0 + 1, len(xs)):
                for j1 in range(j0 + 1, len(ys)):
                    cells = {(i, j) for i in range(i0, i1) for j in range(j0, j1)}
                    if not cells <= free:
                        break
                    width, depth = xs[i1] - xs[i0], ys[j1] - ys[j0]
                    if min(width, depth) >= WING_SIDE_M and (not best or width * depth > best[0]):
                        best = (width * depth, cells, (xs[i0], ys[j0], xs[i1], ys[j1]))
        if not best or (found and best[0] < 0.06 * flat.area):
            break
        free -= best[1]
        found.append(best[2])
    result = []
    for bounds in found:
        turned = affinity.rotate(box(*bounds), angle, origin=pivot, use_radians=True)
        result.append([(float(x), float(z)) for x, z in turned.exterior.coords[:4]])
    return result


def classify(tag, area, length, width, road_m, repeated):
    """What a large footprint is drawn as: 'ruin', 'flats', 'farm', 'shop' or 'public'."""
    if tag == 'ruins':
        return 'ruin'
    # several equal blocks side by side are the two-storey flats every large village has
    if repeated and 250 <= area <= 500 and 10 <= width <= 17 and 22 <= length <= 45:
        return 'flats'
    if road_m > 90 or (road_m > 30 and length >= 2.6 * width and length >= 30):
        return 'farm'
    if area <= 520 and road_m <= 45 and length < 2.8 * width:
        return 'shop'
    return 'public'


def _wall(emit, house, start, end, out, low, top, material, kind):
    """A wall whose windows the shader draws by floor and bay."""
    n = house.dirn(*out)
    p, q = house.at(*start, low), house.at(*end, low)
    if (q[0] - p[0]) * n[2] - (q[2] - p[2]) * n[0] < 0:
        p, q = q, p
    bays = max(1, round(math.hypot(q[0] - p[0], q[2] - p[2]) / BAY_M))
    u0, u1 = kind * vh.KIND_STEP + vh.INSET, kind * vh.KIND_STEP + bays - vh.INSET
    v0, v1 = 1.0 + SKIRT_M / FLOOR_M, 1.0 - (top - low - SKIRT_M) / FLOOR_M
    emit.quad(material, p, q, (q[0], top, q[2]), (p[0], top, p[2]), n,
              ((u0, v0), (u1, v0), (u1, v1), (u0, v1)))


def _panel(emit, house, out, along, width, y0, y1, material, proud=0.06):
    """A flat thing on a wall (door, gate, window): `along` is its middle from the wall middle."""
    hl, hw = house.hl, house.hw
    n = house.dirn(*out)

    def at(side, y):
        if out[0] == 0:
            return house.at(side, out[1] * (hw + proud), y)
        return house.at(out[0] * (hl + proud), side, y)

    a, b = along - width / 2, along + width / 2
    emit.quad(material, at(a, y0), at(b, y0), at(b, y1), at(a, y1), n)


def _entrance(emit, house, out, along, floor, ground):
    """Double door with a surround, a canopy and two steps."""
    _panel(emit, house, out, along, 2.3, floor, floor + 2.55, vh.CONCRETE, 0.05)
    _panel(emit, house, out, along, 1.7, floor, floor + 2.3, DOOR, 0.09)
    nx, _, nz = house.dirn(*out)
    reach = house.hw if out[0] == 0 else house.hl

    def at(side, depth, y):
        a, b = (side, out[1] * (reach + depth)) if out[0] == 0 else (out[0] * (reach + depth), side)
        return house.at(a, b, y)

    a, b = along - 1.4, along + 1.4
    emit.quad(vh.CONCRETE, at(a, 0, floor + 2.75), at(b, 0, floor + 2.75),
              at(b, 1.1, floor + 2.65), at(a, 1.1, floor + 2.65), (nx * 0.2, 1, nz * 0.2))
    for depth, y in ((0.6, floor), (1.0, (floor + ground) / 2)):
        emit.quad(vh.CONCRETE, at(a, 0, y), at(b, 0, y), at(b, depth, y), at(a, depth, y), (0, 1, 0))
        emit.quad(vh.CONCRETE, at(a, depth, ground - 0.3), at(b, depth, ground - 0.3),
                  at(b, depth, y), at(a, depth, y), (nx, 0, nz))


def _length(wall):
    start, end, _ = wall
    return math.hypot(end[0] - start[0], end[1] - start[1])


def _outside(house, out, taken):
    """Whether the middle of a wall is open air, not the inside of another wing."""
    reach = (house.hw if out[0] == 0 else house.hl) + 0.8
    x, _, z = house.at(out[0] * reach, out[1] * reach, 0.0)
    return not taken(x, z)


def wing(emit, corners, kind, seed, ground, roads, main, taken):
    """One rectangle of a large building; returns its collision top."""
    house = vh.House(corners)
    sx, sz = seed
    low = ground - 0.35
    front, _ = vh.front_of(house, roads)
    walls = house.walls()
    if not _outside(house, front, taken):
        front = next((out for _, _, out in walls if _outside(house, out, taken)), front)

    def one_of(options, salt):
        return options[int(vh.pick(sx, sz, salt) * len(options))]

    if kind == 'ruin':
        for start, end, out in walls:
            steps = max(1, math.ceil(_length((start, end, out)) / 2.5))
            for k in range(steps):
                a, b = (tuple(start[i] + (end[i] - start[i]) * t / steps for i in (0, 1))
                        for t in (k, k + 1))
                top = low + 0.6 + 2.0 * vh.pick(sx + k, sz, 3 + out[0] * 2 + out[1])
                emit.quad('brick_red__ffffff', house.at(*a, low), house.at(*b, low),
                          house.at(*b, top), house.at(*a, top), house.dirn(*out))
        return low + 1.5

    if kind == 'farm':
        top = low + 3.4 + vh.pick(sx, sz, 2) * 0.8
        material = one_of(FARM_WALLS, 4)
        for start, end, out in walls:
            emit.quad(material, house.at(*start, low), house.at(*end, low), house.at(*end, top),
                      house.at(*start, top), house.dirn(*out))
            length = _length((start, end, out))
            if length <= 2 * house.hw + 0.01 and out[0] != 0:
                _panel(emit, house, out, 0.0, min(3.6, length - 1.0), low, top - 0.4, GATE)
                continue
            count = int((length - 2.0) // 4.5)
            for k in range(count):
                along = (k - (count - 1) / 2) * 4.5
                _panel(emit, house, out, along, 1.1, top - 1.4, top - 0.7, vh.GLASS, 0.04)
        rise = min(3.2, house.hw * 0.42)
        vh._roof(emit, house, 'roof_slate', material, top, rise, False)
        return top + rise * 0.5

    floors = {'flats': 2, 'shop': 1}.get(kind, 2 if 4 * house.hl * house.hw >= 600 else 1)
    material = one_of({'flats': FLAT_WALLS, 'shop': SHOP_WALLS}.get(kind, PUBLIC_WALLS), 4)
    floor = low + SKIRT_M
    eave = floor + FLOOR_M * floors + 0.3
    parapet = kind == 'shop' or house.hw > 9.0
    top = eave + 0.45 if parapet else eave
    for start, end, out in walls:
        sort = {'shop': SHOP if out == front else WINDOWS, 'public': CIVIC}.get(kind, WINDOWS)
        if _length((start, end, out)) < 4.5:
            sort = BLIND
        _wall(emit, house, start, end, out, low, top, material, sort)
    if parapet:
        el, ew, y = house.hl, house.hw, eave
        emit.quad(DECK, house.at(-el, -ew, y), house.at(el, -ew, y), house.at(el, ew, y),
                  house.at(-el, ew, y), (0, 1, 0))
        # the coping on the parapet
        for start, end, out in walls:
            inner = lambda p: (p[0] * (1 - 0.3 / house.hl), p[1] * (1 - 0.3 / house.hw))
            emit.quad(vh.CONCRETE, house.at(*start, top), house.at(*end, top),
                      house.at(*inner(end), top), house.at(*inner(start), top), (0, 1, 0))
        height = top
    else:
        roof = vh._roof_material(vh.pick(sx, sz, 7))
        rise = min(3.4, house.hw * 0.55)
        vh._roof(emit, house, roof, material, top, rise, True)
        height = top + rise * 0.5
    if main:
        long_side = front[0] == 0
        for along in ((-house.hl / 2, house.hl / 2) if kind == 'flats' and long_side else (0.0,)):
            _entrance(emit, house, front, along, floor, ground)
    return height


def build(outline, kind, grounds, roads):
    """(triangles by material, collision top, wing rectangles) of a large or irregular footprint."""
    parts = wings(outline)
    if not parts:
        return None
    shapes = [Polygon(corners) for corners in parts]
    centre = outline.centroid
    seed = (centre.x, centre.y)
    ground = min(grounds)
    emit = vh.Emit()
    top = ground
    for index, corners in enumerate(parts):
        def taken(x, z, own=index):
            return any(shape.contains(Point(x, z)) for i, shape in enumerate(shapes) if i != own)

        if kind == 'house':
            triangles, height = vh.build(corners, shapes[index].area, grounds, roads,
                                         lambda ring: False, seed=seed, door=index == 0,
                                         taken=taken)
            for material, tris in triangles.items():
                emit.parts.setdefault(material, []).extend(tris)
        else:
            height = wing(emit, corners, kind, seed, ground, roads, index == 0, taken)
        top = max(top, height)
    return emit.parts, top, parts
