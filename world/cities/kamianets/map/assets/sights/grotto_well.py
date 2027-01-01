"""The grotto-well on the edge of the canyon, OpenStreetMap way 274560609.

One photograph shows it by its title, well-grotto/19, and it looks out of the room: a flat barrel vault of split stones,
black with damp, low over the head; a doorway about 0.95 m wide and 2 m high under a low arch, its sides splayed
towards the room; a floor of trodden earth with flat stones, a step of two large slabs in the doorway, slabs that rise from it;
1.3 m behind the door a wall 2 m high of dry split stones, patched with brick at the top left and in a band at two thirds of its
height, a smooth ochre patch under the band; weathered boards over that wall; a loose stone wall with a creeper to the
left, close to the door; the slabs go on to the right. So the door opens on a narrow passage without a roof.
guess: which way the door looks (here east, to the street, the passage opens to the south: the ground is highest there, and
the west side is taken by the next house, way 274560596); everything outside: walls of the same stone on the outline of
the map, turf over the vault; the back of the room with the well and a niche.
well-grotto/17 («Грот») is a cleft in a natural rock face without masonry: another place, unknown. well-grotto/18 and 20-25
are the grotto «Орел», node 6791001152 at (379, -229): it stands in swan_lake.py (nest).
"""
import math

from grotto_well_parts import (BRICK, FACE, FACE_DARK, OCHRE, PALE, bricks, chance, place, plate, rim, rock,
                               rubble, side)
from grotto_well_room import AXIS, INNER, LONG, OUTER, PASS, ROOM, WIDE, floors, front_door, room
from sight_kit import UP, Sight, bush, leaves, sprout

LAWN, WOOD, WOOD_DARK = 'green_lawn', 'wood_raw__7d7263', 'wood_raw__5b5148'
ROWS_A = (0, .55, 1.6, 2.7, 3.8, PASS, 6.0, 7.0, 7.75, 8.6, 9.93, LONG)
ROWS_B = (0, INNER, 1.3, OUTER, 2.6, 3.6, 4.7, 5.8, 6.9, 7.9, 8.5, WIDE)
PALEST, MOSSY = 'limestone_slab__bdb8a9', 'limestone_slab__7c8262'
CREEPER = ('plain__b4c179', 'plain__9db35c', 'plain__7d9646')
BOARDED = (PASS, 7.75)                                    # the stretch of the free wall under the boards
WALLS = (((LONG, 0), (0, 0)), ((0, 0), (0, WIDE)), ((0, WIDE), (LONG, WIDE)), ((LONG, WIDE), (LONG, OUTER)),
         ((LONG, INNER), (LONG, 0)), ((PASS, INNER), (LONG, INNER)), ((PASS, OUTER), (PASS, INNER)),
         ((LONG, OUTER), (PASS, OUTER)))


class Levels:
    """Floors: the passage lies on the highest ground under it, the room 32 cm lower but over its own ground."""

    def __init__(self, grade):
        spots = lambda a0, a1, b0, b1: [grade(*place(a0 + (a1 - a0) * i / 8, b0 + (b1 - b0) * j / 8))
                                        for i in range(9) for j in range(9)]
        self.passage = max(max(spots(PASS, LONG, INNER, OUTER)) + .07, max(spots(*ROOM)) + .38)
        self.room = self.passage - .32
        self.foot = min(spots(0, LONG, 0, WIDE)) - .9
        self.eaves = self.passage + 2.0

    def knot(self, a, b):
        """Crest of the walls and the turf that swells over the vault, at the lines of ROWS_A and ROWS_B."""
        i, j = round(a * 7), round(b * 7)
        if a >= PASS and b <= INNER:                       # the wall that stands free, level under the boards
            return self.passage + 2.1 + (0 if a <= BOARDED[1] else .16 * chance(i, j, 3))
        gap = math.hypot(max(0, PASS - a), max(0, b - OUTER))      # from the passage, whose walls are 2.1 m high too
        edge = min(a, LONG - a, b, WIDE - b, gap) / 3
        return self.passage + 2.1 + .95 * min(1, max(0, edge)) ** .7 + .1 * chance(i, j, 3)

    def top(self, a, b):
        """The same anywhere between those lines."""
        def cell(rows, v):
            k = max(0, min(len(rows) - 2, sum(r <= v for r in rows) - 1))
            return rows[k], rows[k + 1], min(1, max(0, (v - rows[k]) / (rows[k + 1] - rows[k])))
        (a0, a1, t), (b0, b1, u) = cell(ROWS_A, a), cell(ROWS_B, b)
        return ((self.knot(a0, b0) * (1 - t) + self.knot(a1, b0) * t) * (1 - u)
                + (self.knot(a0, b1) * (1 - t) + self.knot(a1, b1) * t) * u)


def body(m, grade, y):
    """Outer walls, walls of the passage and the turf on top."""
    for k, (p, q) in enumerate(WALLS):
        f, holes, half = side(p, q), (), math.dist(p, q) / 2
        if k == 7:
            hole = front_door(y, f)
            holes = (hole,)
            rim(m, f, hole, (PALE, FACE, FACE_DARK), .06, .2)
        f.wall(m, FACE_DARK, -half, half, y.foot, y.eaves, 0, holes)
        spots = crest(m, y, p, q, f)
        if k == 5:
            continue
        top = lambda s: next(h0 + (h1 - h0) * (s - s0) / (s1 - s0) for (s0, h0), (s1, h1) in zip(spots, spots[1:])
                             if s <= s1 + 1e-6 or s1 == spots[-1][0]) - .015
        low = (lambda s: y.passage - .06) if k > 5 else (lambda s: grade(*f.at(s)) - .12)
        size = (.3, .14) if k > 5 else (.6, .205)
        rubble(m, f, (-half, half), (y.passage - (.04 if k > 5 else 1.6), max(h for _, h in spots)), k + 1, size,
               (FACE, FACE_DARK, PALE, FACE), top, low, [(h, .21) for h in holes])


def turf(m, y):
    """Grass over the vault, a stony rim round it."""
    for a0, a1 in zip(ROWS_A, ROWS_A[1:]):
        for b0, b1 in zip(ROWS_B, ROWS_B[1:]):
            if a0 >= PASS and INNER <= b0 < OUTER:
                continue
            stony = b1 <= INNER or a1 <= .55 or a0 > 9.9 or b0 >= 8.5
            pts = [(place(*p)[0], y.knot(*p), place(*p)[1]) for p in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))]
            for tri in (pts[:3], [pts[0], *pts[2:]]):
                m.face(FACE_DARK if stony else LAWN, tri, UP)


def crest(m, y, p, q, f):
    """The uneven top of a wall under the turf; gives its points (s, height)."""
    n = 0 if p[1] == q[1] else 1                          # the coordinate that runs along the wall
    lo, hi = sorted((p[n], q[n]))
    rows = [v for v in (ROWS_A, ROWS_B)[n] if lo - 1e-6 <= v <= hi + 1e-6]
    spots = sorted((abs(v - p[n]) - f.length / 2, y.knot(*((v, p[1]) if n == 0 else (p[0], v)))) for v in rows)
    for (s0, h0), (s1, h1) in zip(spots, spots[1:]):
        m.face(FACE_DARK, [f.p(s0, y.eaves), f.p(s1, y.eaves), f.p(s1, h1), f.p(s0, h0)], f.out)
    return spots


def coping(m, y):
    """The last course: flat stones side by side, half sunk in the turf."""
    if not m.full:
        return
    for k, (p, q) in enumerate(WALLS):
        if k == 5:
            continue
        f, wide = side(p, q), (.3, .42)
        s, end, n = -f.length / 2 + (.46 if k in (0, 1, 2, 3) else .02), f.length / 2 - .01, 0
        while s < end - .1:
            e = s + .28 + .42 * chance(k, n, 11)
            e, n = (end if end - e < .2 else e), n + 1
            a = p[0] + (q[0] - p[0]) * ((s + e) / 2 / f.length + .5)
            if k != 0 or a > BOARDED[1] + .3 or a < BOARDED[0] - .4:
                o = [.03 * chance(k, n, 12), .03 * chance(k, n, 13), -wide[0] - (wide[1] - wide[0]) * chance(k, n, 14),
                     -wide[0] - (wide[1] - wide[0]) * chance(k, n, 15)]
                spots = [(s + .008, o[0]), (e - .008, o[1]), (e - .02, o[2]), (s + .02, o[3])]
                back = lambda u, v: (p[0] + (q[0] - p[0]) * (u / f.length + .5) + (0, 1, 0, -1, -1, 0, 1, 0)[k] * -v,
                                     p[1] + (q[1] - p[1]) * (u / f.length + .5) + (1, 0, -1, 0, 0, 0, 0, 1)[k] * -v)
                rise = .03 + .08 * chance(k, n, 16)
                tops = [y.top(*back(u, min(v, -.01))) + rise + .02 * chance(k, n, 17 + i) for i, (u, v) in enumerate(spots)]
                lows = [y.top(*back(u, min(v, -.01))) - (.012 if i < 2 else .1) for i, (u, v) in enumerate(spots)]
                lump(m, (FACE, PALE, FACE_DARK)[int(3 * chance(k, n, 21))], f, spots, lows, tops)
            s = e


def lump(m, mat, f, spots, lows, tops):
    """A six-sided stone over four points (s, o) of a wall."""
    top, low = ([f.p(s, h, o) for (s, o), h in zip(spots, row)] for row in (tops, lows))
    for tri in ((0, 1, 2), (0, 2, 3)):
        m.face(mat, [top[i] for i in tri], UP)
        m.face(mat, [low[i] for i in tri], (0, -1, 0))
    c = [sum(p[n] for p in top) / 4 for n in range(3)]
    for i in range(4):
        j = (i + 1) % 4
        m.face(mat, [low[i], low[j], top[j], top[i]],
               tuple((top[i][n] + top[j][n]) / 2 - c[n] if n != 1 else 0 for n in range(3)))


def patched_wall(m, y):
    """The wall behind the door as the photograph has it, measured from it with the eye 1.11 m over the passage: bricks
    at the top left, a band of them, the ochre patch, a straight joint to its right, two mossy blocks at the foot."""
    f = side((PASS, INNER), (LONG, INNER))
    s0, p = -f.length / 2, y.passage
    at = lambda s, h: (s0 + AXIS - PASS + s, p + h)
    box = lambda a, b, low, high: (at(a, 0)[0], at(b, 0)[0], p + low, p + high)
    big = box(-.66, -.335, 1.36, 1.53)
    patch, rough, feet = box(-.6, .235, .64, 1.355), box(-.6, .235, .215, .635), box(-.6, .235, 0, .21)
    right = (box(.26, .7, 0, .185), box(.26, .66, .19, .37))
    free = [box(-.66, .66, 2.015, 2.1), box(-.66, -.19, 1.69, 2.015), box(-.19, .2, 1.935, 2.015), big,
            box(-.33, .235, 1.37, 1.455), box(.235, .66, 1.265, 1.35), box(2.3, 3.1, 1.3, 1.55), patch, rough, feet, *right]
    rubble(m, f, (s0, f.length / 2), (p - .03, p + 2.2), 21, (.225, .11), (PALE, PALEST, PALE, FACE, PALEST),
           lambda s: y.top(PASS + s - s0, INNER) - .012, free=free, kept=.99, gap=.005)
    if not m.full:
        return
    block = lambda q, mat, o, *d: plate(m, f, mat, [(q[0] + .008, q[2] + .006 + d[0]), (q[1] - .008, q[2] + .006),
                                                    (q[1] - .012, q[3] - d[1]), (q[0] + .012, q[3] - .006)], o, o + .01)
    block(big, PALEST, .045, .0, .012)
    block(patch, OCHRE, .022, .02, .004)
    middle = rough[0] + .47
    block((rough[0], middle, rough[2] + .19, rough[3]), 'limestone_slab__9b9179', .026, 0, .03)
    block((middle, rough[1], rough[2] + .16, rough[3]), 'limestone_slab__a39a82', .02, 0, .005)
    block((rough[0], rough[1], rough[2], rough[2] + .185), 'limestone_slab__8f8a70', .03, .01, .03)
    block(feet, MOSSY, .05, 0, .02)
    block(right[0], MOSSY, .045, 0, .01)
    block(right[1], 'limestone_slab__8b8d70', .035, 0, .02)
    for a, b, low, rows in ((-.65, .65, 2.02, 1), (-.65, -.17, 1.695, 4), (-.19, .2, 1.94, 1), (-.33, .235, 1.377, 1),
                            (.24, .66, 1.272, 1), (2.3, 3.1, 1.3, 3)):
        bricks(m, f, at(a, 0)[0], at(b, 0)[0], p + low, rows)
    for s, h, w in ((.1, .655, .13), (-.05, 1.12, .1), (.3, .56, .055)):
        plate(m, f, BRICK, [at(s, h), at(s + w, h + .005), at(s + w, h + .055), at(s, h + .05)], .05, .06)


def loose_wall(m, y):
    """Dry stones laid in the north end of the passage up to 1.2 m, with a thin creeper that leaves them in sight."""
    if not m.full:
        return
    for row in range(9):
        reach = .5 - .022 * row                            # how far it stands out of the end wall
        for k in range(7):
            b = INNER + .08 + .215 * (k + .3 + .5 * chance(row, k, 1))
            size, low = .2 + .1 * chance(row, k, 2), y.passage - .06 + .135 * row
            a = PASS + reach - size / 2 - .09 * chance(row, k, 3)
            rock(m, (FACE, PALE, FACE_DARK, PALE)[int(4 * chance(row, k, 4))], place(a, b), size * 1.2, size, low,
                 low + .125 + .03 * chance(row, k, 5), row * 9 + k)
    for k in range(46):
        h = 1.32 * ((k + .5) / 46) ** 1.15
        b = OUTER - .12 - 1.2 * chance(k, 6) ** 1.6
        a = PASS + .5 - .16 * h + .14 * chance(k, 8) ** 2 - .02
        sprout(m, CREEPER[k % 3], place(a, b), y.passage + h - .03, .08 + .06 * chance(k, 7), .1 + .07 * chance(k, 9), 4, k)


def boards(m, y):
    """Weathered boards that lean from the outer edge of the wall over a beam on its inner edge, some broken off."""
    top = y.passage + 2.1
    ends = [place(a, INNER - .09) for a in (PASS - .25, BOARDED[1] - .1)]
    m.beam(WOOD_DARK, *((x, top + .06, z) for x, z in ends), .15)
    count, width = (15, 2.55 / 15) if m.full else (1, 2.55)
    for k in range(count):
        if m.full and k in (4, 11):
            continue
        a, tilt = PASS + .03 + width * (k + .5), .127 / (INNER - .13)
        out = .82 + .22 * chance(k, 31) - (.3 if k in (7, 13) else 0)
        p, q = place(a, .03), place(a + .04 * chance(k, 32) * (k < 14), out)
        lift = lambda b: top + .012 + .004 * (k % 3) + tilt * (b - .03) + .012
        m.beam((WOOD, WOOD_DARK)[k % 2], (p[0], lift(.03), p[1]), (q[0], lift(out), q[1]), width * .9, .035)


def stops(m, y):
    """Nobody walks through the walls."""
    a0, a1, b0, b1 = ROOM
    low, high = y.foot, y.passage + 2.9
    for p, q, half in (((0, .28), (LONG, .28), .27), ((LONG - .28, OUTER), (LONG - .28, WIDE), .28), ((.28, 0), (.28, WIDE), .28),
                       ((0, WIDE - .5), (LONG, WIDE - .5), .5), ((a0 - .3, INNER), (a0 - .3, WIDE), .3),
                       ((a1 + .3, OUTER), (a1 + .3, WIDE), .3), ((PASS - .1, INNER), (PASS - .1, OUTER), .25),
                       ((a0, 2.47), (AXIS - .5, 2.47), .42), ((AXIS + .5, 2.47), (LONG, 2.47), .42)):
        m.solid(place(*p), place(*q), half, low, high)


def growth(m, y):
    """Herbs on the turf, elder bushes at the north and south sides."""
    if not m.full:
        return
    for k in range(54):
        a, b = .7 + (LONG - 1.4) * chance(k, 85), .7 + (WIDE - 1.4) * chance(k, 86)
        if a > PASS - .3 and b < OUTER + .2:
            continue
        h = min(y.top(a + d, b + e) for d in (-.2, .2) for e in (-.2, .2)) - .04
        if k % 6 == 0:
            leaves(m, place(a, b), h, .3 + .25 * chance(k, 87), .45, 'plain__57733a')
        else:
            sprout(m, ('plain__6c8440', 'plain__54702f')[k % 2], place(a, b), h, .22, .32 + .2 * chance(k, 88), 5, k)
    for a, b, high in ((-1.3, 2.2, 2.3), (-1.6, 5.4, 2.8), (LONG + 1.5, 4.6, 1.9), (LONG + 1.3, 7.2, 2.4)):
        bush(m, place(a, b), high)


def build(m, grade):
    y = Levels(grade)
    body(m, grade, y)
    turf(m, y)
    coping(m, y)
    patched_wall(m, y)
    loose_wall(m, y)
    boards(m, y)
    floors(m, grade, y)
    stops(m, y)
    growth(m, y)
    if m.full:
        room(m, y)


SIGHTS = {'grotto-well': Sight('Грот-колодязь', 274560609, build, replaces=(274560609,))}
