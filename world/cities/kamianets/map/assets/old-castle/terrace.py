"""The fan of setts inside the gate and the lawn above it."""
import math

from shapely import LineString, Polygon, box

import plan as P
from castle_kit import DARK, IRON, SHINGLE_DARK, SLAB, STONE, STONE_PALE, UP, lerp, triangulate, unit
from castle_walls import lean_roof, offset, stairs
from gate import at as gate_at

NORTH = [(-752.4, 364.9), (-757, 363.4), (-766, 362.6), (-773, 362)]
SOUTH = [(-753, 369), (-757.5, 368.9), (-766, 369.8), (-771, 372.5), (-773.5, 377)]
SETTS = 'floor_stone_setts__62666f'
FLAGS = 'floor_stone_rubble__898987'
# Turn the nose back before the space reserved for turning cars.
FRONT = offset(SOUTH[:4] + [(-772.68, 375.524)], 0.25) + [
    (-772.52, 375.96), (-772.46, 376.35), (-772.23, 376.72), (-771.37, 377.26),
    (-771.09, 377.55), (-771, 378.25)]
BACK = [(-771, 380.47), (-769, 380.47), (-767, 379.45), (-755, 382.95)]
LAWN = FRONT + BACK + [(-753.6, 378.6)]
AXIS = (1, 0)


def height(x, z):
    return P.yard(x) + 0.75


def lane(m, court):
    """Cut the lane, the forecourt of the ruin and the strip at the house out of the old floor."""
    # The approach already paves the throat, 1.9 m in from the wall axis.
    half = P.GATE_HALF
    throat = [gate_at(s, o) for s, o in ((-half, -1.9), (half, -1.9), (half, 1), (-half, 1))]
    points = [throat[0], *NORTH, *SOUTH[:0:-1], gate_at(2.35, -1.85), throat[1]]
    setts = Polygon(points)
    north = Polygon(NORTH + [(-773, 338), (-748, 338), (-748, 356)]).intersection(court)
    strip = Polygon(BACK + offset(BACK, -1.8)[::-1]).intersection(court)
    for tri in triangulate(points):
        m.face(SETTS, [(x, P.yard(x), z) for x, z in tri], UP)
    # Split the flags at the foot of the grade, just outside the tower door.
    for area in (north.intersection(box(-780, 330, -752, 370)), north.intersection(box(-752, 330, -740, 370)), strip):
        m.lid(FLAGS, list(area.exterior.coords)[:-1], P.yard)
    return court.difference(setts.union(north).union(strip).union(Polygon(throat)))


def retaining(m, path):
    """Continuous rubble with short, individually bedded capstones."""
    left, right = offset(path, 0.225), offset(path, -0.225)
    for i, (a, b) in enumerate(zip(path, path[1:])):
        d = unit((b[0] - a[0], b[1] - a[1]))
        normal = (d[1], 0, -d[0])
        base = min(P.yard(*a), P.yard(*b)) - 0.2
        for line, sign in ((left, 1), (right, -1)):
            p, q = line[i:i + 2]
            m.face(STONE, [(p[0], base, p[1]), (q[0], base, q[1]), (q[0], height(*q), q[1]),
                           (p[0], height(*p), p[1])], tuple(sign * k for k in normal))
        m.lid(STONE, [left[i], left[i + 1], right[i + 1], right[i]], height)
        count = max(1, round(math.dist(a, b) / 0.62)) if m.full else 1
        for k in range(count):
            u, v = (k + 0.009) / count, (k + 0.991) / count
            points = [lerp(*line[i:i + 2], t) for line, t in ((left, u), (left, v), (right, v), (right, u))]
            cap = 0.1 + 0.018 * math.sin(k * 14 + i)
            m.lid(STONE_PALE, points, lambda x, z: height(x, z) + cap)
            for p, q in zip(points, points[1:] + points[:1]):
                m.face(SLAB, [(x, height(x, z) + h, z) for (x, z), h in
                              ((p, 0), (q, 0), (q, cap), (p, cap))], (q[1] - p[1], 0, p[0] - q[0]))
        m.solid(a, b, 0.225, base, max(height(*a), height(*b)) + 0.1)


def terrace(m):
    retaining(m, FRONT)
    retaining(m, BACK)
    m.lid('green_lawn', LAWN, height)
    # East-west strips follow the fall of the courtyard, stopping inside the coping.
    lawn = Polygon(LAWN)
    for i in range(70):
        z = 369.1 + i * 0.2
        section = lawn.intersection(LineString([(-780, z), (-750, z)]))
        for line in getattr(section, 'geoms', [section]):
            if line.length > 0.1:
                m.deck(0.1, *((x, z, height(x, z)) for x, z in line.coords))
    foot, top = -773.6, -771
    stairs(m, STONE_PALE, (foot, 379.36, P.yard(foot)), (top, 379.36, height(top, 379.36)), 0.9, rise=0.197)
    for z in (378.25, 380.47):
        for i in range(3):
            a, b = lerp((foot, z), (top, z), i / 3), lerp((foot, z), (top, z), (i + 1) / 3)
            y = P.yard(foot) + (i + 1) * 0.197 + 0.1
            m.box(STONE, lerp(a, b, 0.5), AXIS, (b[0] - a[0]) / 2, 0.21, 40, y, top=SLAB)
            m.solid(a, b, 0.21, 40, y)


def board(m):
    """Three museum panels under shingles, and a lamp beside them."""
    x, z = -766.5, 372
    y = height(x, z)
    d = unit((1, -0.3))
    at = lambda u, v: (x + d[0] * u - d[1] * v, z + d[1] * u + d[0] * v)
    wood = 'wood_raw__422f23'
    for s in (-1, 1):
        m.box(wood, at(s * 1.33, 0), d, 0.075, 0.09, y - 0.15, y + 2.17)
        lean_roof(m, SHINGLE_DARK, (at(-1.6, s * 0.43), at(1.6, s * 0.43)),
                  (at(-1.6, 0), at(1.6, 0)), y + 2.02, y + 2.32, over=0, thick=0.08)
    m.box(wood, at(0, 0), d, 1.43, 0.07, y + 0.55, y + 2.08, bottom=True)
    m.solid(at(-1.43, 0), at(1.43, 0), 0.1, y - 0.15, y + 2.4)
    for j in range(3):
        u = 0.89 * (j - 1)

        def patch(centre, w, low, h, colour, depth=0.083):
            m.panel('plain__' + colour, at(u + centre + w / 2, -depth), at(u + centre - w / 2, -depth),
                    y + low, y + low + h)

        patch(0, 0.82, 0.65, 1.33, 'ebdfbf', 0.074)
        patch(0, 0.74, 1.8, 0.1, '895336')
        for k in range(4):
            v = 0.74 + k * 0.26
            side = (-1) ** (k + j)
            patch(side * 0.208, 0.31, v, 0.21, ('6b7957', 'ab8055', '70838a')[(j + k) % 3])
            if m.full:
                for i in range(3):
                    patch(-side * 0.19, 0.34 - i * 0.032, v + 0.07 * i, 0.03, '968671')
    c = at(-2, 0)
    y = height(*c)
    m.box(IRON, c, d, 0.14, 0.14, y - 0.05, y + 0.22)
    m.box('plain__eae1c9', c, d, 0.12, 0.12, y + 0.22, y + 0.61)
    m.box(IRON, c, d, 0.18, 0.18, y + 0.61, y + 0.68, bottom=True)
    for u in (-0.12, 0.12):
        for v in (-0.12, 0.12):
            m.box(IRON, at(-2 + u, v), d, 0.018, 0.018, y + 0.21, y + 0.62)
    m.round_solid(c, 0.16, y, y + 0.68)


def grille(m):
    x, z = -764, 379
    y = height(x, z)
    m.box(STONE, (x, z), AXIS, 1.3, 0.9, y - 0.12, y + 0.21, top=DARK)
    for s in (-1, 1):
        m.box(STONE_PALE, (x, z + s * 0.8), AXIS, 1.3, 0.1, y + 0.2, y + 0.31)
        m.box(STONE_PALE, (x + s * 1.2, z), AXIS, 0.1, 0.7, y + 0.2, y + 0.31)
    for k in range(-8, 9, 1 if m.full else 4):
        m.box(IRON, (x + k * 0.126, z), AXIS, 0.018, 0.7, y + 0.26, y + 0.3)
    for k in (-1, 0, 1):
        m.box(IRON, (x, z + k * 0.48), AXIS, 1.1, 0.024, y + 0.23, y + 0.27)
    m.solid((x - 1.3, z), (x + 1.3, z), 0.9, y - 0.12, y + 0.31)
