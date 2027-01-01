"""Houses and things of the courtyard, and every floor somebody can walk on."""
import math

from shapely import Polygon, box, unary_union

import plan as P
import ruin
import terrace
from castle_kit import (DARK, IRON, PLANKS, SHINGLE, SLAB, STONE, STONE_PALE, TRIM, UP, WHITE, WOOD, Hole,
                        lerp, triangulate, unit)
from castle_parts import STRAIGHT, circle, cone, polar, ring
from castle_walls import door, lean_roof, offset
from bastions import WEST_CENTRE, WEST_R, outline
from walls import FLIGHTS, GALLERY, landing

PAVING, GRASS, DECK = 'floor_stone_rubble__848074', 'green_lawn', 'floor_wood_planks__6b5643'
PANE = 'plain__20262b'


def window(s, y, w=0.95, h=1.35, arch=0.0):
    return Hole(s, y, w, h, arch, back=PANE, deep=0.2, trim=TRIM, sill=True)


def house(m, low, high, y_low, y_high, mat, front, side=None, roof=SHINGLE, floor=None):
    """Lean-to against a wall: `low` is its front line, `high` the line at the wall (left to right
    seen from the courtyard)."""
    a, b = low
    c, d = high
    floor = floor if floor is not None else min(P.yard(a[0]), P.yard(b[0]))
    m.panel(mat, a, b, P.DEEP, y_low, front)
    for p, q, turn in ((c, a, 1), (b, d, 1)):
        m.panel(mat, p, q, P.DEEP, y_low, side or ())
        near = q if turn and p is c else p
        far = c if p is c else d
        out = (near[0] - (b if p is c else a)[0], 0, near[1] - (b if p is c else a)[1])
        m.face(mat, [(near[0], y_low, near[1]), (far[0], y_low, far[1]), (far[0], y_high, far[1])], out)
    lean_roof(m, roof, (a, b), (c, d), y_low, y_high)
    depth = math.dist(lerp(a, b, 0.5), lerp(c, d, 0.5))
    m.solid(lerp(a, c, 0.5), lerp(b, d, 0.5), depth / 2, P.DEEP, y_low + 1)


# The end walls of the barracks: no photograph shows them whole, so two plain windows.
GABLE = (window(-2.4, 43.4, 0.9, 1.3, 0.25), window(2.4, 43.4, 0.9, 1.3, 0.25))


def houses(m):
    """Barracks, the ruin at the gate and the two houses in the south."""
    B = P.BARRACKS_EAST
    long = [window(s, 43.6, 1.0, 1.5, 0.3) for s in (-15.6, -12.4, -8.8, -5.6, -1.2, 5.2, 8.6, 12.0, 15.2)]
    long += [door(2.0, 42.0, 1.3, 2.4, 0.4)]
    house(m, (B[1], B[2]), (B[0], B[3]), 46.6, 50.7, WHITE, long, side=GABLE, floor=42.0)
    B = P.BARRACKS_WEST
    long = [window(s, 43.6, 1.0, 1.5, 0.3) for s in (-21, -17.4, -13.8, -7, -3.4, 3.4, 7, 13.8, 17.4, 21)]
    long += [door(-10.4, 42.0, 1.3, 2.4, 0.4), door(10.4, 42.0, 1.3, 2.4, 0.4)]
    house(m, (B[1], B[2]), (B[0], B[3]), 46.6, 50.7, WHITE, long, side=GABLE, floor=42.0)
    if m.full:
        for (a, b) in ((P.BARRACKS_EAST[1], P.BARRACKS_EAST[2]), (P.BARRACKS_WEST[1], P.BARRACKS_WEST[2])):
            for t in (0.18, 0.5, 0.82):                     # chimneys on the slope
                p, up = lerp(a, b, t), (0.5, -0.86)
                x, z = p[0] + up[0] * 7, p[1] + up[1] * 7
                m.box(STONE_PALE, (x, z), (0.86, 0.5), 0.4, 0.3, 48.4, 50.9, top=SLAB)
    ruin.ruin(m)
    ruin.cellar(m)
    W = P.WHITE_HOUSE
    grey = 'wood_shingle__706e6b'
    house(m, (W[1], W[2]), (W[0], W[4]), 45.6, 48.6, WHITE,
          [window(-8.6, 43.4), window(-5.4, 43.4), door(-2.0, 41.41, 1.2, 2.2, 0.3), window(1.6, 43.4),
           window(5, 43.4), window(8.6, 43.4)], roof=grey)
    shop(m, W[1], W[2])
    S = P.STONE_HOUSE
    red = 'wood_planks__5e2a24'
    house(m, (S[2], S[1]), (S[3], (-767.6, 396.4)), 43.4, 47.0, STONE,
          [door(-3.2, 39.38, 1.3, 2.3, 0.38, red, STONE_PALE), door(1.6, 39.68, 1.3, 2.3, 0.38, red, STONE_PALE),
           window(4.6, 41.2, 0.6, 0.8)], roof=grey)
    # The averaged box cuts across the eastern doorstep. Follow the actual facade.
    m.solids.pop()
    m.solid(*offset([S[2], S[1]], 6.1), 6.1, P.DEEP, 44.4)
    sheds(m)


def shop(m, a, b):
    """Grey plinth and the carved boards around the first window."""
    d = unit((b[0] - a[0], b[1] - a[1]))
    x, z = lerp(a, b, 0.5)
    at = lambda s, w: (x + d[0] * s - d[1] * w, z + d[1] * s + d[0] * w)
    half = math.dist(a, b) / 2
    for start, end in ((-half, -2.62), (-1.38, half)):
        for i in range(10):
            p, q = (at(start + (end - start) * k / 10, 0.025) for k in (i, i + 1))
            m.face('plaster_worn__787977', [(u, P.yard(u) + h, v) for (u, v), h in
                   ((p, -0.06), (q, -0.06), (q, 0.5), (p, 0.5))], (-d[1], 0, d[0]))
    boards = [(-8.6, 44.98, 1.03)] + [(-8.6 + side * 0.89, 43.43 + 0.32 * k, 0.23)
                                      for side in (-1, 1) for k in range(5)]
    for s, y, w in boards:
        m.box('wood_raw__b5713a', at(s, 0.085), d, w, 0.06, y, y + 0.21, bottom=True)
        if m.full:
            for side in (-1, 1):
                p = at(s + side * (w - 0.07), 0.15)
                m.box(WOOD, p, d, 0.024, 0.01, y + 0.07, y + 0.14)
            m.box(WOOD, at(s, 0.15), d, w - 0.14, 0.01, y + 0.09, y + 0.115)


def sheds(m):
    """Timber sheds under the gallery: the smithy, the bakery, the tavern."""
    line = offset(GALLERY, 6.2)
    back = offset(GALLERY, 3.6)
    for k, s0, s1 in ((1, 0.05, 0.95), (2, 0.1, 0.8), (6, 0.12, 0.42)):
        a, b = lerp(line[k], line[k + 1], s0), lerp(line[k], line[k + 1], s1)
        c, d = lerp(back[k], back[k + 1], s0), lerp(back[k], back[k + 1], s1)
        lean_roof(m, SHINGLE, (b, a), (d, c), 44.7, 45.8, 0.3)
        for p in (a, b, lerp(a, b, 0.5)):
            m.beam(WOOD, (p[0], P.YARD, p[1]), (p[0], 44.7, p[1]), 0.18)
        if m.full:
            for p, q in ((a, b),):
                m.beam(WOOD, (p[0], 44.6, p[1]), (q[0], 44.6, q[1]), 0.16)
                m.beam(PLANKS, (*lerp(p, q, 0.1)[:1], 43.0, lerp(p, q, 0.1)[1]),
                       (*lerp(p, q, 0.6)[:1], 43.0, lerp(p, q, 0.6)[1]), 0.6, 0.08)


def props(m):
    """Well, guns, stage, kiosk of the ticket office, benches."""
    ruin.well_head(m)
    terrace.board(m)
    terrace.grille(m)
    for x in (-774, -771):
        keep_gun(m, x, 387.4)
    c, floor = (-846.0, 340.0), P.YARD                      # well under a little roof
    ring(m, STONE_PALE, c, [(1.05, floor - 0.3), (1.05, floor + 0.85)], 12)
    m.lid(DARK, circle(c, 1.05, 12), floor + 0.8)
    m.round_solid(c, 1.1, floor, floor + 0.9)
    for s in (-1, 1):
        m.beam(WOOD, (c[0] + s * 1.2, floor, c[1]), (c[0] + s * 1.2, floor + 2.3, c[1]), 0.18)
    m.beam(WOOD, (c[0] - 1.2, floor + 1.7, c[1]), (c[0] + 1.2, floor + 1.7, c[1]), 0.22)
    cone(m, SHINGLE, c, 1.9, floor + 2.3, 1.2, 4, STRAIGHT, math.pi / 4, 0.1)
    for (x, z, turn) in ((-822.0, 352.0, 0.5), (-818.6, 353.8, 0.5), (-815.2, 355.6, 0.5)):
        cannon(m, x, z, turn, P.yard(x))
    x0, z0, d = -873.4, 313.4, (0.8, -0.6)                  # stage before the casemates
    m.box(PLANKS, (x0 - 2.0, z0 + 2.2), d, 3.4, 1.7, floor - 0.3, floor + 0.55)
    m.solid((x0 - 2.0 - d[0] * 3.4, z0 + 2.2 - d[1] * 3.4), (x0 - 2.0 + d[0] * 3.4, z0 + 2.2 + d[1] * 3.4), 1.7, floor - 1, floor + 0.5)
    from approach import ticket_office
    ticket_office(m)
    for x, z, turn in ((-838.0, 346.0, 0.52), (-829.0, 351.0, 0.52), (-797.0, 356.0, 0.4), (-850.0, 336.0, 0.52)):
        d = (math.cos(turn), math.sin(turn))
        y = P.yard(x)
        m.box(PLANKS, (x, z), d, 0.95, 0.22, y + 0.42, y + 0.5, bottom=True)
        for s in (-0.7, 0.7):
            m.box(STONE_PALE, (x + d[0] * s, z + d[1] * s), d, 0.12, 0.2, y - 0.2, y + 0.42)


def keep_gun(m, x, z):
    """Short stepped cheeks and a banded iron barrel, muzzle to the court."""
    y = P.yard(x)
    for side in (-1, 1):
        for k in range(3):
            m.box(WOOD, (x + side * 0.26, z + 0.09 - k * 0.09), (0, 1), 0.68 - k * 0.13, 0.1,
                  y - 0.04 + k * 0.21, y + 0.17 + k * 0.21)
    m.beam(IRON, (x - 0.4, y + 0.6, z), (x + 0.4, y + 0.6, z), 0.12)
    profile = [(0.56, 0.1), (0.46, 0.19), (0.34, 0.19), (0.32, 0.16), (-1, 0.115),
               (-1.04, 0.15), (-1.16, 0.15), (-1.16, 0.084), (-0.94, 0.084)]

    def point(t, r, angle):
        return x + r * math.cos(angle), y + 0.7 - 0.12 * t + r * math.sin(angle), z + t

    n = 12 if m.full else 6
    for p, q in zip(profile, profile[1:]):
        for k in range(n):
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            r, t = p[0] - q[0], q[1] - p[1]
            m.face(IRON, [point(*p, a), point(*p, b), point(*q, b), point(*q, a)],
                   (r * math.cos(a), r * math.sin(a), t))
    for p, sign in ((profile[0], 1), (profile[-1], -1)):
        m.face(DARK, [point(*p, 2 * math.pi * k / n) for k in range(n)], (0, 0, sign))
    m.solid((x, z - 1.16), (x, z + 0.77), 0.36, y - 0.05, y + 1)


def cannon(m, x, z, turn, y):
    """A field gun on a timber carriage."""
    d, w = (math.cos(turn - math.pi / 2), math.sin(turn - math.pi / 2)), (math.cos(turn), math.sin(turn))
    at = lambda u, v, h: (x + d[0] * u + w[0] * v, y + h, z + d[1] * u + w[1] * v)
    m.beam(IRON, at(-0.7, 0, 0.82), at(1.35, 0, 1.12), 0.26)
    m.beam(IRON, at(1.2, 0, 1.1), at(1.4, 0, 1.13), 0.33)
    m.beam(WOOD, at(-1.7, 0, 0.14), at(0.5, 0, 0.72), 0.34, 0.2)
    for v in (-0.55, 0.55):
        for k in range(12 if m.full else 6):
            n = 12 if m.full else 6
            a, b = 2 * math.pi * k / n, 2 * math.pi * (k + 1) / n
            m.beam(WOOD, at(0.52 * math.cos(a), v, 0.55 + 0.52 * math.sin(a)),
                   at(0.52 * math.cos(b), v, 0.55 + 0.52 * math.sin(b)), 0.09)
        for k in range(3 if m.full else 0):
            a = math.pi * k / 3
            m.beam(WOOD, at(-0.5 * math.cos(a), v, 0.55 - 0.5 * math.sin(a)),
                   at(0.5 * math.cos(a), v, 0.55 + 0.5 * math.sin(a)), 0.06)
    m.beam(WOOD, at(0, -0.62, 0.55), at(0, 0.62, 0.55), 0.12)
    m.solid(at(-1.5, 0, 0)[::2], at(1.2, 0, 0)[::2], 0.6, y, y + 1.1)


# --- floors ---
COURT = [(-749.0, 356.3), (-753.6, 378.6), (-754.9, 385.2), (-757.5, 397.2), (-767.0, 396.4), (-777.0, 396.5),
         (-782.9, 395.0), (-793.3, 391.9), (-804.7, 386.0), (-811.3, 383.8), (-827.6, 380.5), (-841.5, 373.3),
         (-849.1, 367.4), (-854.5, 363.9), (-864.9, 358.1), (-868.9, 354.7), (-873.7, 347.0), (-882.7, 340.5),
         (-892.5, 326.8), (-898.6, 318.3), (-894.7, 308.7), (-891.1, 305.5), (-882.5, 313.2), (-873.0, 306.2),
         (-865.5, 304.4), (-854.3, 302.9), (-836.2, 314.4), (-813.6, 327.1), (-806.1, 331.7), (-785.2, 344.3),
         (-768.1, 352.5), (-762.5, 340.7), (-752.1, 346.5)]
# Grass has taken the middle of the court; the setts show along the houses, the gallery and the gate.
LAWNS = ([(-872, 334), (-866, 345), (-857, 353), (-846, 359), (-834, 366), (-822, 372), (-811, 376), (-805, 372),
          (-807, 364), (-817, 356), (-829, 349), (-842, 342), (-853, 335), (-863, 328)],
         [(-797, 374), (-792, 377), (-786, 376), (-787, 372), (-794, 371)],
         [(-884, 325), (-880, 331), (-875.5, 331), (-874, 326.5), (-878.5, 322.5)])


def ragged(points, step=1.6, reach=0.55):
    """The edge of a lawn that nobody trims."""
    out = []
    for a, b in zip(points, points[1:] + points[:1]):
        length = math.dist(a, b)
        n = ((b[1] - a[1]) / length, (a[0] - b[0]) / length)
        count = max(1, round(length / step))
        for k in range(count):
            p = lerp(a, b, k / count)
            by = reach * math.sin(p[0] * 2.1 + p[1] * 1.3) * math.cos(p[0] * 0.7 - p[1] * 1.9)
            out.append((p[0] + n[0] * by, p[1] + n[1] * by))
    return out


def court(m):
    """Stone paving with the lawns cut out of it, sloping east of x = -800 and level west of it."""
    lawns = [Polygon(ragged(lawn)) for lawn in LAWNS]
    ruin.landing(m)
    terrace.terrace(m)
    paved = terrace.lane(m, Polygon(COURT)).difference(unary_union(lawns))
    cuts = sorted([-800.0, -760.0, -752.0] + [round(lawn.centroid.x, 1) for lawn in lawns])
    edges = [-1000.0] + cuts + [0.0]
    for west, east in zip(edges, edges[1:]):                # strips without holes
        strip = box(west, 0, east, 1000)
        for mat, area in [(PAVING, paved)] + [(GRASS, lawn) for lawn in lawns]:
            for part in polygons(area.intersection(strip)):
                slab(m, mat, list(part.exterior.coords)[:-1], P.yard)


def polygons(shape):
    return [part for part in getattr(shape, 'geoms', [shape]) if part.geom_type == 'Polygon' and part.area > 0.01]


def slab(m, mat, ring_points, y, lift=0.0):
    for tri in triangulate(ring_points):
        m.face(mat, [(x, (y(x) if callable(y) else y) + lift, z) for x, z in tri], UP)


def grounds(m):
    """Stone paving of the court, its two lawns, the terrace, the battery, the planks of the gallery."""
    court(m)
    slab(m, PAVING, outline(P.NEW_EAST), P.GATE, 0.02)
    keep = Polygon([polar(P.PAPAL, 6.6, math.radians(49 + 90 * k)) for k in range(4)])
    hall = unary_union([Polygon(P.NEW_WEST), Polygon(circle(WEST_CENTRE, WEST_R - 0.6, 24)), Polygon(P.DAY)]).buffer(-0.2)
    for room in (keep, hall):                               # floors of the towers with an open door
        for part in polygons(room.difference(Polygon(COURT))):
            slab(m, PAVING, list(part.exterior.coords)[:-1], P.yard)
    slab(m, GRASS, P.TERRACE_WALL + [(-768.1, 352.5), (-785.2, 344.3), (-806.1, 331.7), (-813.6, 327.1), (-836.2, 314.4),
                                    (-854.3, 302.9)], P.TERRACE)
    slab(m, PAVING, P.BATTERY_OUT + [(-882.5, 313.2), (-873.0, 306.2), (-865.5, 304.4), (-859.0, 302.0)], P.BATTERY)
    path = GALLERY
    near, far = offset(path, 0.95), offset(path, 3.5)
    for k in range(len(path) - 1):
        slab(m, DECK, [near[k], near[k + 1], far[k + 1], far[k]], P.WALK)
    for (top, foot) in FLIGHTS:                             # landings and the slope under the steps
        platform(m, top, foot)
    slope(m, PAVING, (-871.6, 320.6, P.YARD), (-866.6, 305.6, P.BATTERY), 1.3, end=1.4)
    from approach import ramp
    ramp(m)


def slope(m, mat, a, b, half, end=0.0):
    length = math.dist(a[:2], b[:2])
    d = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
    n = (-d[1] * half, d[0] * half)
    at = lambda s, w, y: (a[0] + d[0] * s + n[0] * w, y, a[1] + d[1] * s + n[1] * w)
    m.face(mat, [at(0, -1, a[2]), at(0, 1, a[2]), at(length, 1, b[2]), at(length, -1, b[2])], UP)
    if end:
        m.face(mat, [at(length, -1, b[2]), at(length, 1, b[2]), at(length + end, 1, b[2]), at(length + end, -1, b[2])], UP)


def platform(m, top, foot):
    """The slope under a flight to the gallery and the planks of its landing."""
    slope(m, DECK, (*foot, P.yard(foot[0])), (*top, P.WALK), 1.05)
    d, side, p = landing(top, foot)
    at = lambda u, v: (p[0] + d[0] * u + side[0] * v, P.WALK, p[1] + d[1] * u + side[1] * v)
    m.face(DECK, [at(-1.05, -1.05), at(1.05, -1.05), at(1.05, 2.6), at(-1.05, 2.6)], UP)
    m.deck(0.6, *[(x, z, y) for x, y, z in (at(0, -0.8), at(0, 2.6))])
