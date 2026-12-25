"""Private houses of the villages listed in map/sources/villages (outer region tiles).

One real footprint becomes one building: walls, a hip or gable roof, chimney and porch, or a shed
when the footprint is too small to live in. Nothing is placed where the data has no footprint.
Windows, shutters, door, plinth, cornice and the wall finish (silicate, red brick, painted or
whitewashed) cost no triangle: the wall shader of the game draws them on `facade_cottage` walls
(app/src/render/city/facade-contract.ts). village_halls.py draws the large and irregular
buildings, village_yards.py the fences and fruit trees and ties the three together.
"""
import math

from shapely.geometry import Polygon

# app/src/render/city/facade-contract.ts
KIND_STEP = 64
BLIND, COTTAGE, COTTAGE_DOOR = 1, 7, 8
BAY_M = 2.9
PLINTH_M = 0.85           # floor of the house above the lowest edge of its walls
NARROWEST_SIDE_M = 4.5
INSET = 1e-4

SKIRT_M = 0.35            # wall below the lowest ground of the footprint
EAVE_M = PLINTH_M + 2.8   # wall height from its lowest edge to the eave
OVERHANG_M = 0.4
SHED_M2 = 36.0
LARGEST_HOUSE_M2 = 300.0
PITCH = (0.62, 0.95)      # rise per metre of half width
ATTIC_PITCH = 0.85        # steeper roofs have a window in the gable
PORCH_DEPTH_M = 1.5
PORCH_WIDTH_M = 2.2

WALL = 'facade_cottage__ffffff'
SHED_WALLS = ('wood_planks__7d6046', 'brick_red__ffffff', 'brick_silicate__ffffff')
GABLES = ('metal_profiled__d9cfae', 'metal_profiled__8fa9a0', 'wood_planks__8a6844',
          'wood_planks__5f7f6e', 'brick_silicate__ffffff', 'plaster_smooth__e8e4d6')
# (material, share of a hundred): slate, metal tile, profiled sheet
ROOFS = (('roof_slate', 46), ('roof_metal_red', 14), ('roof_metal_brown', 18),
         ('roof_metal_green', 12), ('roof_metal_blue', 10))
CONCRETE = 'concrete_raw__a39e92'
TIMBER = 'wood_planks__d8d4c8'
CHIMNEY = 'chimney_brick'
GLASS = 'window_glass'


FENCE = 'fence_tex'       # drawn by the shader: a strip of house_textures.FENCE_STRIP_ORDER per fence

# Colours for the renderer before the pages of the town; the pages take scans by material name.
COLOURS = {
    WALL: '#cfc8b4', 'wood_planks__7d6046': '#7d6046', 'brick_red__ffffff': '#8a5040',
    'brick_silicate__ffffff': '#cfc9bb', 'metal_profiled__d9cfae': '#d9cfae',
    'metal_profiled__8fa9a0': '#8fa9a0', 'wood_planks__8a6844': '#8a6844',
    'wood_planks__5f7f6e': '#5f7f6e', 'plaster_smooth__e8e4d6': '#e8e4d6',
    'roof_slate': '#77797a', 'roof_metal_red': '#80342a', 'roof_metal_brown': '#5d4336',
    'roof_metal_green': '#35584a', 'roof_metal_blue': '#3c5275', CONCRETE: '#a39e92',
    FENCE: '#55705c',
    'facade_plaster__e2d3a8': '#e2d3a8', 'facade_plaster__c9d6cc': '#c9d6cc',
    'facade_plaster__e6dcc0': '#e6dcc0', 'facade_plaster__d8b9a0': '#d8b9a0',
    'facade_brick__ffffff': '#8a5040', 'facade_silicate__ffffff': '#cfc9bb',
    'metal_painted__5a4030': '#5a4030', 'metal_painted__4a5a50': '#4a5a50', 'roof_flat': '#55565a',
    TIMBER: '#d8d4c8', CHIMNEY: '#8a5040', GLASS: '#40525e',
}


def material_defs(hex_linear):
    return {name: {'color': hex_linear(colour), 'roughness': 0.9, 'metallic': 0.0,
                   'doubleSided': True} for name, colour in COLOURS.items()}


def pick(cx, cz, salt):
    """0..1 from the place of a footprint: the same house on every build."""
    return (math.sin(round(cx, 1) * 12.9898 + round(cz, 1) * 78.233 + salt * 37.719) * 43758.5453) % 1.0


def _roof_material(value):
    value *= 100
    for name, share in ROOFS:
        value -= share
        if value < 0:
            return name
    return ROOFS[0][0]


class House:
    """A rectangle in its own frame: `a` runs along the ridge, `b` across it."""

    def __init__(self, corners):
        cx = sum(p[0] for p in corners) / 4.0
        cz = sum(p[1] for p in corners) / 4.0
        e0 = (corners[1][0] - corners[0][0], corners[1][1] - corners[0][1])
        e1 = (corners[2][0] - corners[1][0], corners[2][1] - corners[1][1])
        l0, l1 = math.hypot(*e0), math.hypot(*e1)
        long_edge, self.hl, self.hw = (e0, l0 / 2, l1 / 2) if l0 >= l1 else (e1, l1 / 2, l0 / 2)
        length = math.hypot(*long_edge) or 1.0
        self.cx, self.cz = cx, cz
        self.u = (long_edge[0] / length, long_edge[1] / length)
        self.w = (-self.u[1], self.u[0])

    def at(self, a, b, y):
        return (self.cx + self.u[0] * a + self.w[0] * b, y, self.cz + self.u[1] * a + self.w[1] * b)

    def dirn(self, a, b):
        return (self.u[0] * a + self.w[0] * b, 0.0, self.u[1] * a + self.w[1] * b)

    def walls(self):
        """(from, to, outward) of the four walls, in the frame."""
        hl, hw = self.hl, self.hw
        return (((-hl, -hw), (hl, -hw), (0, -1)), ((hl, -hw), (hl, hw), (1, 0)),
                ((hl, hw), (-hl, hw), (0, 1)), ((-hl, hw), (-hl, -hw), (-1, 0)))


def front_of(house, roads):
    """Outward normal (frame) of the wall that faces the nearest road, and the distance to it."""
    target = roads(house.cx, house.cz)
    if target is None:
        return (0, 1), None
    dx, dz = target[0] - house.cx, target[1] - house.cz
    a, b = dx * house.u[0] + dz * house.u[1], dx * house.w[0] + dz * house.w[1]
    # a long wall faces the street unless the road is clearly past an end of the house
    if abs(b) * 1.6 >= abs(a):
        return (0, 1 if b >= 0 else -1), math.hypot(dx, dz)
    return (1 if a >= 0 else -1, 0), math.hypot(dx, dz)


def door_side(walls, front, yard_door):
    """Which wall has the door: the street wall, or on some houses a wall round the corner."""
    def long_enough(index):
        start, end, _ = walls[index]
        return math.hypot(end[0] - start[0], end[1] - start[1]) >= NARROWEST_SIDE_M

    outs = [out for _, _, out in walls]
    street = outs.index(front)
    side = [i for i, out in enumerate(outs) if (out[0] != 0) != (front[0] != 0)]
    for index in (side + [street] if yard_door else [street] + side):
        if long_enough(index):
            return index
    return street


def _metres(p, out):
    """Texture coordinates in metres: along and up a wall, over the ground for what lies."""
    flat = math.hypot(out[0], out[2])
    if flat < abs(out[1]):
        return (p[0], p[2])
    return ((p[0] * out[2] - p[2] * out[0]) / flat, -p[1])


class Emit:
    """Triangles by material; walls of the shader carry texture coordinates."""

    def __init__(self):
        self.parts = {}

    def tri(self, material, a, b, c, out, uv=None):
        if uv is None and '__' in material:
            uv = tuple(_metres(p, out) for p in (a, b, c))   # painted scans are laid by these
        self.parts.setdefault(material, []).append((a, b, c, out, uv))

    def quad(self, material, a, b, c, d, out, uv=None):
        self.tri(material, a, b, c, out, uv and (uv[0], uv[1], uv[2]))
        self.tri(material, a, c, d, out, uv and (uv[0], uv[2], uv[3]))


def _wall_uv(length, kind):
    """u at the left and right end of a wall (seen from outside) and its number of bays."""
    bays = max(1, round(length / BAY_M))
    return kind * KIND_STEP + INSET, kind * KIND_STEP + bays - INSET, bays


def _facade(emit, house, start, end, out, low, top, kind):
    """A wall with windows. The shader reads u growing along (nz, -nx) of the outward normal."""
    n = house.dirn(*out)
    tx, tz = n[2], -n[0]
    p, q = house.at(*start, low), house.at(*end, low)
    if (q[0] - p[0]) * tx + (q[2] - p[2]) * tz < 0:
        p, q = q, p
    u0, u1, _ = _wall_uv(math.hypot(q[0] - p[0], q[2] - p[2]), kind)
    v0 = 1.0 - (-PLINTH_M) / 3.0
    v1 = 1.0 - (top - low - PLINTH_M) / 3.0
    emit.quad(WALL, p, q, (q[0], top, q[2]), (p[0], top, p[2]), n,
              ((u0, v0), (u1, v0), (u1, v1), (u0, v1)))
    return p, q


def _porch(emit, house, p, q, out, ground, low, roof):
    """Landing, step, two posts and a lean-to roof before the door, which stands in the first bay."""
    length = math.hypot(q[0] - p[0], q[2] - p[2])
    _, _, bays = _wall_uv(length, COTTAGE_DOOR)
    t = 0.5 / bays
    door = (p[0] + (q[0] - p[0]) * t, p[2] + (q[2] - p[2]) * t)
    tx, tz = (q[0] - p[0]) / length, (q[2] - p[2]) / length
    nx, _, nz = house.dirn(*out)

    def at(side, depth, y):
        return (door[0] + tx * side + nx * depth, y, door[1] + tz * side + nz * depth)

    half = PORCH_WIDTH_M / 2
    floor = low + PLINTH_M
    for depth, y, foot in ((PORCH_DEPTH_M * 0.65, floor - 0.02, ground - 0.3),
                           (PORCH_DEPTH_M, (floor + ground) / 2, ground - 0.3)):
        a, b = at(-half * 0.7, 0.0, y), at(half * 0.7, 0.0, y)
        c, d = at(half * 0.7, depth, y), at(-half * 0.7, depth, y)
        emit.quad(CONCRETE, a, b, c, d, (0, 1, 0))
        emit.quad(CONCRETE, (d[0], foot, d[2]), (c[0], foot, c[2]), c, d, (nx, 0, nz))
    high, edge = floor + 2.5, floor + 2.2
    a, b = at(-half, 0.0, high), at(half, 0.0, high)
    c, d = at(half, PORCH_DEPTH_M + 0.15, edge), at(-half, PORCH_DEPTH_M + 0.15, edge)
    emit.quad(roof, a, b, c, d, (nx * 0.2, 1, nz * 0.2))
    for side in (-half + 0.12, half - 0.12):
        depth = PORCH_DEPTH_M
        emit.quad(TIMBER, at(side - 0.06, depth, ground - 0.1), at(side + 0.06, depth, ground - 0.1),
                  at(side + 0.06, depth, edge), at(side - 0.06, depth, edge), (nx, 0, nz))
        emit.quad(TIMBER, at(side, depth - 0.06, ground - 0.1), at(side, depth + 0.06, ground - 0.1),
                  at(side, depth + 0.06, edge), at(side, depth - 0.06, edge), (tx, 0, tz))
    return [at(-half, 0.0, 0), at(half, 0.0, 0), at(half, PORCH_DEPTH_M, 0), at(-half, PORCH_DEPTH_M, 0)]


def _roof(emit, house, material, gable, y, rise, hipped, overhang=OVERHANG_M):
    """Roof over the rectangle; `gable` fills the two ends of a saddle roof."""
    hl, hw = house.hl, house.hw
    el, ew = hl + overhang, hw + overhang
    drop = y - overhang * rise / hw
    ridge = y + rise
    half_ridge = max(0.0, hl - hw * 0.85) if hipped else el
    for side in (-1, 1):
        out = house.dirn(0, side * 0.6)
        normal = (out[0], 0.8, out[2])
        a, b = house.at(-el, side * ew, drop), house.at(el, side * ew, drop)
        c, d = house.at(half_ridge, 0, ridge), house.at(-half_ridge, 0, ridge)
        if half_ridge > 0:
            emit.quad(material, a, b, c, d, normal)
        else:
            emit.tri(material, a, b, c, normal)
    for side in (-1, 1):
        out = house.dirn(side, 0)
        if hipped:
            emit.tri(material, house.at(side * el, -ew, drop), house.at(side * el, ew, drop),
                     house.at(side * half_ridge, 0, ridge), (out[0] * 0.6, 0.8, out[2] * 0.6))
        else:
            emit.tri(gable, house.at(side * hl, -hw, y), house.at(side * hl, hw, y),
                     house.at(side * hl, 0, ridge - 0.02), out)


def build(corners, area, grounds, roads, blocked, porches=None, seed=None, door=True,
          taken=None):
    """(triangles by material, collision top) of one footprint.

    corners: its minimum rectangle; area: of the real footprint; grounds: terrain heights at the
    corners; roads(x, z): nearest point of a road or None; blocked(ring): the ground there is taken.
    """
    house = House(corners)
    cx, cz = seed or (house.cx, house.cz)
    emit = Emit()
    ground = min(grounds)
    shed = area < SHED_M2 or house.hw * 2 < 3.6
    low = ground - SKIRT_M
    front, _ = front_of(house, roads)
    roof = _roof_material(pick(cx, cz, 7))

    if shed:
        top = low + 2.5 + pick(cx, cz, 2) * 0.4
        wall = SHED_WALLS[int(pick(cx, cz, 4) * len(SHED_WALLS))]
        for start, end, out in house.walls():
            emit.quad(wall, house.at(*start, low), house.at(*end, low), house.at(*end, top),
                      house.at(*start, top), house.dirn(*out))
        rise = house.hw * 0.45
        _roof(emit, house, 'roof_slate' if pick(cx, cz, 8) < 0.7 else roof, wall, top, rise, False, 0.25)
        return emit.parts, top + rise * 0.5

    top = low + EAVE_M + pick(cx, cz, 2) * 0.3
    walls = house.walls()
    door_at = door_side(walls, front, pick(cx, cz, 9) < 0.34) if door else None
    if door_at is not None and taken is not None:
        x, _, z = house.at(walls[door_at][2][0] * (house.hl + 0.8),
                           walls[door_at][2][1] * (house.hw + 0.8), 0.0)
        if taken(x, z):
            door_at = None
    door_wall = None
    for index, (start, end, out) in enumerate(walls):
        length = math.hypot(end[0] - start[0], end[1] - start[1])
        kind = COTTAGE if length >= NARROWEST_SIDE_M else BLIND
        if index == door_at:
            kind = COTTAGE_DOOR
        p, q = _facade(emit, house, start, end, out, low, top, kind)
        if kind == COTTAGE_DOOR:
            door_wall = (p, q, out)

    pitch = PITCH[0] + pick(cx, cz, 11) * (PITCH[1] - PITCH[0])
    rise = min(3.6, house.hw * pitch)
    hipped = pick(cx, cz, 13) < 0.45
    gable = GABLES[int(pick(cx, cz, 15) * len(GABLES))]
    _roof(emit, house, roof, gable, top, rise, hipped)
    if not hipped and pitch >= ATTIC_PITCH and house.hw >= 2.6:
        for side in (-1, 1):
            a = side * (house.hl + 0.03)
            emit.quad(GLASS, house.at(a, -0.45, top + rise * 0.2), house.at(a, 0.45, top + rise * 0.2),
                      house.at(a, 0.45, top + rise * 0.2 + 0.8), house.at(a, -0.45, top + rise * 0.2 + 0.8),
                      house.dirn(side, 0))

    # chimney through one roof slope, a little off the ridge
    a = (pick(cx, cz, 17) - 0.5) * house.hl * 0.8
    b = house.hw * 0.3 * (1 if pick(cx, cz, 19) < 0.5 else -1)
    foot, head = top + rise * 0.4, top + rise + 0.45
    r = 0.24
    for (a0, b0), (a1, b1), out in (((-r, -r), (r, -r), (0, -1)), ((r, -r), (r, r), (1, 0)),
                                    ((r, r), (-r, r), (0, 1)), ((-r, r), (-r, -r), (-1, 0))):
        emit.quad(CHIMNEY, house.at(a + a0, b + b0, foot), house.at(a + a1, b + b1, foot),
                  house.at(a + a1, b + b1, head), house.at(a + a0, b + b0, head), house.dirn(*out))

    if door_wall is not None:
        p, q, out = door_wall
        porch = Emit()
        ring = _porch(porch, house, p, q, out, ground, low, roof)
        landing = Polygon([(v[0], v[2]) for v in ring])
        if not blocked(landing):
            if porches is not None:
                porches.append(landing)
            for material, tris in porch.parts.items():
                emit.parts.setdefault(material, []).extend(tris)
    return emit.parts, top + rise * 0.5


def village_at(villages, x, z):
    """The village of map/sources/villages that a point belongs to, or None."""
    return next((v for v in villages if math.hypot(x - v['x'], z - v['z']) <= v['radius']), None)


HOUSE_TAGS = (None, 'yes', 'house', 'detached', 'residential', 'bungalow', 'shed', 'garage', 'barn',
              'ruins')
RECT_FILL = 0.7           # below this an outline is split into wings instead of taking its box


def wanted(villages, tag, x, z):
    """Whether this footprint is drawn as a village building."""
    return tag in HOUSE_TAGS and village_at(villages, x, z) is not None
