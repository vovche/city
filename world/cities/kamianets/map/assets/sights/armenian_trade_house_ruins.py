"""Foundations of the church of John the Baptist, way 441584714: broad low walls of dry stone in a flagged yard over the street.

Plan in metres inside the outline of the map: u east from its south-western corner, v north. Photograph 02 looks along the nave,
05, 13, 14 and 16 come from the south-western corner, 03 shows the southern wall from the lawn and the fence behind it: stone
posts 2.8 m apart with tin pyramids, forged spears between them, a gate opposite the portal of the Armenian house. The yard is
level and lies about a metre over the street behind a stone wall. An eight-pointed wooden cross stands at the end of the lawn.
guess: the eastern end (photographs show it from afar), the steps at the gate, the fence beyond u = 18.
"""
import math

from sight_kit import UP, Frame, flight, leaves, outline
from armenian_church_ground import chance

WALL, SLAB = 'limestone_slab__b0a998', 'stone_plinth__aaa392'
TOP = 'limestone_slab__b3ac99'          # not `floor_`: the game draws floors a little deeper, and the sides show through
FLAGS, FLAGS_DARK, JOINTS = 'floor_stone_rubble__bdb79f', 'floor_stone_rubble__b3ac99', 'floor_stone_rubble__9da183'
GRASS, TIMBER = 'green_lawn', 'wood_raw__6b5138'
POST, TIN, IRON = 'plaster_worn__8f8d84', 'roof_tin__b9c0be', 'metal_painted__2b2523'
SITE = outline(441584714)
AXIS = Frame(SITE[0], SITE[3])
YARD = 58.6                                                    # height of the flags
WEST, EAST, SOUTH, NORTH = -5.9, 25.6, -2.6, 13.9              # edges of the yard
GATE = (3.1, 4.5)
MEADOW = [(5.2, -2.35), (25.3, -2.35), (25.3, .8), (19.0, 1.8), (9.4, 1.6), (3.2, 1.6), (2.2, .2),
          (4.8, -1.0)]                                         # south of the walls
LAWN = [(0.4, 6.5), (3.4, 6.4), (3.4, 3.3), (23.2, 3.3), (23.2, 9.9), (5.6, 9.9), (4.4, 8.6), (0.6, 8.5)]
# u0, u1, v0, v1, height: the walls, from the street to the north and from the west to the east
BEDS = ((0, 3.6, 1.4, 6.4, .68), (3.6, 7.2, 1.4, 3.5, .68), (7.2, 9.6, 1.5, 3.55, .77), (9.6, 13.2, 1.4, 3.5, .86),
        (8.6, 12.2, -.6, 1.4, .8), (13.2, 19.4, 1.7, 3.5, .66), (14.0, 18.4, -.2, .8, .34), (18.4, 20.2, -.3, 1.7, .5),
        (21.2, 24.6, .6, 3.2, .58), (24.0, 25.0, 3.2, 10.2, .3),
        (0, 3.2, 8.7, 10.4, .14), (3.2, 5.6, 9.6, 11.0, .2), (5.6, 9.2, 9.8, 11.7, .3), (9.2, 13.2, 9.5, 11.3, .66),
        (10.2, 12.6, 11.3, 12.6, .36), (15.4, 18.6, 10.3, 11.9, .52), (18.6, 20.2, 10.7, 12.8, .4), (21.6, 24.0, 10.2, 11.6, .3))


def at(u, v):
    return AXIS.at(u - AXIS.length / 2, -v)


def bed(m, k, u0, u1, v0, v1, high, foot):
    """One piece of wall: rubble under a course of slabs that stand out a little, flat stones on top."""
    y = YARD + high
    c, half, across = at((u0 + u1) / 2, (v0 + v1) / 2), (u1 - u0) / 2, (v1 - v0) / 2
    if not m.full:
        m.box(WALL, c, AXIS.d, half, across, foot, y, TOP)
    else:
        m.box(WALL, c, AXIS.d, half - .03, across - .03, foot, y - .05, TOP)
        rim(m, k, (u0, u1, v0, v1), y)
        if high < .4:
            rubble(m, k, (u0, u1, v0, v1), y)
    along, wide = (half, across) if half > across else (across, half)
    a, b = ((at(u0 + .2, (v0 + v1) / 2), at(u1 - .2, (v0 + v1) / 2)) if half > across else
            (at((u0 + u1) / 2, v0 + .2), at((u0 + u1) / 2, v1 - .2)))
    m.deck(wide - .1, (*a, y), (*b, y))
    if high > .45:
        a, b = ((at(u0, (v0 + v1) / 2), at(u1, (v0 + v1) / 2)) if half > across else
                (at((u0 + u1) / 2, v0), at((u0 + u1) / 2, v1)))
        m.solid(a, b, wide, foot, y - .06)


def rim(m, k, box, y):
    """Slabs along the edges of a wall and flat stones between them."""
    u0, u1, v0, v1 = box
    deep = min(.55, (v1 - v0) / 2.6, (u1 - u0) / 2.6)
    for side, (a, b, line, sign) in enumerate(((u0, u1, v0, 1), (u0, u1, v1, -1), (v0 + deep, v1 - deep, u0, 1),
                                               (v0 + deep, v1 - deep, u1, -1))):
        s, n = a, 0
        while s < b - .05:
            e = min(b, s + .45 + .55 * chance(k, side, n))
            e = b if b - e < .3 else e
            out = .03 * chance(n, k, side)
            thick, lift = .09 + .05 * chance(side, n, k), .035 * chance(n, side, k)
            lo, hi = sorted((line - sign * out, line + sign * deep))
            mid = at((s + e) / 2, (lo + hi) / 2) if side < 2 else at((lo + hi) / 2, (s + e) / 2)
            size = ((e - s) / 2 - .012, (hi - lo) / 2) if side < 2 else ((hi - lo) / 2, (e - s) / 2 - .012)
            m.box(SLAB, mid, AXIS.d, *size, y - .05 - thick, y - .02 + lift, TOP)
            s, n = e, n + 1
    if u1 - u0 > 2 * deep + .4 and v1 - v0 > 2 * deep + .4:
        m.box(TOP, at((u0 + u1) / 2, (v0 + v1) / 2), AXIS.d, (u1 - u0) / 2 - deep + .02, (v1 - v0) / 2 - deep + .02, y - .1,
              y - .025)


def rubble(m, k, box, y):
    """Loose stones on the lowest walls."""
    u0, u1, v0, v1 = box
    for n in range(int((u1 - u0) * (v1 - v0) / 1.6)):
        c = at(u0 + (u1 - u0) * chance(n, k, 1), v0 + (v1 - v0) * chance(n, k, 2))
        t = 3.1 * chance(n, k, 3)
        m.box(SLAB, c, (math.cos(t), math.sin(t)), .14 + .2 * chance(n, k, 4), .1 + .12 * chance(n, k, 5), y - .12,
              y + .04 + .1 * chance(n, k, 6), TOP)


def pavement(m, grade):
    """The level yard: flags with grass between them, laid over the terrain, which falls to the street; the lawn of the nave."""
    corners = [at(WEST, SOUTH), at(EAST, SOUTH), at(EAST, NORTH), at(WEST, NORTH)]
    m.lid(JOINTS if m.full else FLAGS, corners, YARD, UP)
    m.lid(GRASS, [at(*p) for p in LAWN], YARD + .05, UP)
    m.lid(GRASS, [at(*p) for p in MEADOW], YARD + .045, UP)
    if m.full:
        flags(m)
    v = SOUTH + .5
    while v < NORTH:                                           # where the terrain lies lower one walks on the flags
        if min(grade(*at(u, v)) for u in range(int(WEST), int(EAST))) < YARD - .05:
            m.deck(.52, (*at(WEST, v), YARD), (*at(EAST, v), YARD))
        v += 1.0


def flags(m):
    """Irregular stones round the walls: a bent grid with gaps; few and sunken in the meadow, fewer still in the east."""
    size, rows, cols = .62, int((NORTH - SOUTH) / .62), int((EAST - WEST) / .62)
    knot = lambda i, j: (WEST + (i + .5 * (j % 2) + .62 * (chance(i, j, 1) - .5)) * size,
                         SOUTH + (j + .6 * (chance(i, j, 2) - .5)) * size)
    blocked = [(b[0], b[1], b[2], b[3]) for b in BEDS]
    for i in range(cols):
        for j in range(rows):
            quad = [knot(i, j), knot(i + 1, j), knot(i + 1, j + 1), knot(i, j + 1)]
            if j % 2:                                          # rows are shifted by half a stone
                quad = [knot(i, j), knot(i + 1, j), knot(i + 2, j + 1), knot(i + 1, j + 1)]
            u, v = (sum(p[k] for p in quad) / 4 for k in (0, 1))
            if any(a - .1 < u < b + .1 and c - .1 < v < d + .1 for a, b, c, d in blocked) or inside(u, v) or chance(i, j, 7) < .1:
                continue
            meadow = inside(u, v, MEADOW)
            if meadow and chance(i, j, 9) > (.45 if u < 6 else .3 if u < 13 else .12):
                continue
            quad = [(max(WEST + .02, min(EAST - .02, u + (p[0] - u) * .93)),
                     max(SOUTH + .3, min(NORTH - .02, v + (p[1] - v) * .93)))
                    for p in quad]
            m.lid(FLAGS if chance(i, j, 8) > .3 else FLAGS_DARK, [at(*p) for p in quad], YARD + (.07 if meadow else .02), UP)


def inside(u, v, ring=None):
    ring, odd = ring or LAWN, False
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        if (b > v) != (d > v) and u < a + (v - b) * (c - a) / (d - b):
            odd = not odd
    return odd


def cross(m):
    """Eight-pointed, of squared timber, about four metres high."""
    c = at(23.0, 7.3)
    along = (AXIS.n[0], AXIS.n[1])
    p = lambda s, h: (c[0] + along[0] * s, YARD + h, c[1] + along[1] * s)
    m.box(TIMBER, c, along, .075, .075, YARD - .5, YARD + 3.9)
    for s, h0, h1 in ((.45, 3.4, 3.4), (1.25, 2.8, 2.8), (.42, 1.25, .75)):
        m.beam(TIMBER, p(-s, h0), p(s, h1), .13, .15)
    m.solid(p(-.1, 0)[::2], p(.1, 0)[::2], .1, YARD - .5, YARD + 3.9)
    if m.full:
        for k in range(7):
            q = at(23.0 + .45 * math.cos(k), 7.3 + .45 * math.sin(k))
            m.box(SLAB, q, (math.cos(k * 2), math.sin(k * 2)), .2, .13, YARD - .1, YARD + .14 + .1 * chance(k, 3))


def post(m, u, foot):
    """A plastered post with sunk panels under a pyramid of tin."""
    c, y = at(u, SOUTH), YARD + .3
    m.box(POST, c, AXIS.d, .24, .24, foot, y + 1.62)
    m.box(POST, c, AXIS.d, .31, .31, y + 1.62, y + 1.8, bottom=m.full)
    if m.full:
        m.box(POST, c, AXIS.d, .27, .27, foot, y + .18)
        m.box(POST, c, AXIS.d, .27, .27, y + 1.38, y + 1.46, bottom=True)
        for k in (-1, 1):                                      # raised edges leave a sunk panel
            f = Frame(at(u - k * .3, SOUTH - k * .24), at(u + k * .3, SOUTH - k * .24))
            for s in (-.2, .2):
                f.block(m, POST, s - .04, s + .04, y + .18, y + 1.38, -.02, .025)
    ring = [at(u + a, SOUTH + b) for a, b in ((-.36, -.36), (.36, -.36), (.36, .36), (-.36, .36))]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        out = ((a[0] + b[0]) / 2 - c[0], .4, (a[1] + b[1]) / 2 - c[1])
        m.face(TIN, [(a[0], y + 1.84, a[1]), (b[0], y + 1.84, b[1]), (c[0], y + 2.2, c[1])], out)
        m.face(TIN, [(a[0], y + 1.79, a[1]), (b[0], y + 1.79, b[1]), (b[0], y + 1.84, b[1]), (a[0], y + 1.84, a[1])],
               (out[0], 0, out[2]))
    m.lid(TIN, ring, y + 1.79, (0, -1, 0))
    m.solid(at(u - .24, SOUTH), at(u + .24, SOUTH), .24, foot, y + 2)


def fence(m, grade):
    """The wall that holds the yard over the street, posts and forged spears on it."""
    posts = [-5.6, -2.85, -.1, 3.1 - .24, 4.5 + .24, 7.4, 10.2, 13.0, 15.7, 18.5, 21.4, 24.2]
    f = Frame(at(WEST, SOUTH), at(EAST, SOUTH))
    s = lambda u: u - (WEST + EAST) / 2
    foot = min(grade(*at(u, SOUTH - q)) for u in range(int(WEST), int(EAST) + 1) for q in (0, .5)) - 1.0
    for u0, u1 in ((WEST, GATE[0]), (GATE[1], EAST)):
        f.block(m, WALL, s(u0), s(u1), foot, YARD + .24, -.2, .2)
        m.solid(at(u0, SOUTH), at(u1, SOUTH), .2, foot, YARD + 1.8)
        n = round((u1 - u0) / .8)
        for k in range(n if m.full else 0):
            a, b = u0 + (u1 - u0) * k / n, u0 + (u1 - u0) * (k + 1) / n
            f.block(m, SLAB, s(a) + .01, s(b) - .01, YARD + .22, YARD + .29 + .04 * chance(k, 5), -.24 - .03 * chance(k, 6),
                    .24 + .03 * chance(k, 7))
    f.block(m, WALL, s(GATE[0]), s(GATE[1]), foot, YARD - .03, -.2, .2)
    for u in posts:
        post(m, u, foot)
    for u0, u1 in zip(posts, posts[1:]):
        if u1 != posts[4]:
            spears(m, f, s(u0) + .24, s(u1) - .24)
    if m.full:                                                 # the open leaf of the gate, turned into the yard
        spears(m, Frame(at(GATE[0] + .04, SOUTH + .3), at(GATE[0] + .04, SOUTH + 1.5)), -.6, .6, YARD - .2)


def spears(m, f, s0, s1, y=YARD + .3):
    if not m.full:
        for h in (.12, 1.2):
            f.block(m, IRON, s0, s1, y + h, y + h + .05, -.02, .02)
        for k in range(int((s1 - s0) / .5)):
            c = s0 + .25 + k * .5
            f.wall(m, IRON, c - .03, c + .03, y, y + 1.45)
        return
    for h in (.12, 1.05, 1.22):
        f.block(m, IRON, s0, s1, y + h, y + h + .035, -.018, .018)
    n = round((s1 - s0) / .16)
    for k in range(n):
        c = s0 + (s1 - s0) * (k + .5) / n
        x, z = f.at(c)
        for (a, b, h0, h1) in ((.011, .011, .02, 1.42), (.026, .002, 1.42, 1.56)):
            low = [(x + f.d[0] * i * a + f.n[0] * j * a, y + h0, z + f.d[1] * i * a + f.n[1] * j * a) for i,
                   j in ((-1, 0), (0, 1), (1, 0), (0, -1))]
            top = [(x + f.d[0] * i * b + f.n[0] * j * b, y + h1, z + f.d[1] * i * b + f.n[1] * j * b) for i,
                   j in ((-1, 0), (0, 1), (1, 0), (0, -1))]
            for q in range(4):
                r = (q + 1) % 4
                out = (low[q][0] + low[r][0] - 2 * x, 0, low[q][2] + low[r][2] - 2 * z)
                m.face(IRON, [low[q], low[r], top[r], top[q]], out)


def edges(m, grade):
    """Low walls in the west and east that end the flags over lower ground."""
    for u, v0, v1, high in ((EAST, SOUTH, NORTH, .42), (WEST, SOUTH, 2.0, .12)):
        c = at(u, (v0 + v1) / 2)
        foot = min(grade(*at(u + q, v0 + (v1 - v0) * k / 8)) for k in range(9) for q in (-.3, .3)) - .9
        m.box(WALL, c, AXIS.n, (v1 - v0) / 2 + .2, .24, foot, YARD + high, TOP)
        if high > .3:
            m.solid(at(u, v0), at(u, v1), .24, foot, YARD + high)
    foot = min(grade(*at(u, NORTH)) for u in range(int(WEST), int(EAST) + 1)) - .6
    m.box(WALL, at((WEST + EAST) / 2, NORTH), AXIS.d, (EAST - WEST) / 2, .12, foot, YARD + .015, TOP)


def ruins(m, grade):
    foot = min(grade(*at(u, v)) for u in range(-1, 26, 2) for v in range(0, 14, 2)) - .8
    pavement(m, grade)
    for k, box in enumerate(BEDS):
        bed(m, k, *box, foot)
    cross(m)
    fence(m, grade)
    edges(m, grade)
    a, b = at((GATE[0] + GATE[1]) / 2, SOUTH - .15), at((GATE[0] + GATE[1]) / 2, SOUTH - 2.0)
    flight(m, SLAB, b, a, .7, grade(*b), YARD, grade=grade)
    if not m.full:
        return
    box = at(1.2, .6)                                          # a collecting box on a post (photographs 05, 13, 14 and 16)
    m.box('wood_planks__b08a45', box, AXIS.d, .04, .04, YARD - .3, YARD + 1.0)
    m.box('wood_planks__b08a45', box, AXIS.d, .16, .13, YARD + 1.0, YARD + 1.38, bottom=True)
    for k in range(34):                                        # weeds at the foot of the walls
        u0, u1, v0, v1, _ = BEDS[k % len(BEDS)]
        u = u0 + (u1 - u0) * chance(k, 21)
        c = at(u, v0 - .12 if k % 2 else v1 + .12)
        leaves(m, c, YARD - .03, .1 + .14 * chance(k, 22), .12 + .28 * chance(k, 23), ('plain__5c7a32', 'plain__71883f')[k % 2])
