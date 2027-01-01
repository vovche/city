"""The ground before the peacock: a fan of yellow setts that widens to the kerb, the kerb and the paved square behind it.

Photographs a-kor-1/03 and 06: the fan runs into the kerb about 4.5 m wide, 3 m before the bird; 02: he stands in a long patch
of earth with a kerb like a U, open to the square, roses before him (03). The kerb is an arc, measured in 05.
guess: the square lies only where the mapped walks (343681939, 343681948) leave ground; they carry their own surface.
"""
import math

from land_bank_garden import AXIS, BIRD, GREEN, SOIL
from sight_kit import UP, sprout

TILES, STONE = ('floor_stone_plinth__cdb383', 'floor_stone_plinth__c2a674'), 'stone_plinth__9d998f'
SETTS = 'floor_stone_plinth__9f9997', 'floor_stone_plinth__989291'
KERB = [(-12.2, 14.6), (-10.6, 17.0), (-8.8, 18.7), (-6.3, 20.0), (-3.0, 20.9), (.5, 21.4), (4.5, 21.5), (7.5, 21.2)]
WALKS = [(-15.2, 15.9), (-14.5, 20.8), (-13.9, 29.3), (-11.1, 28.8), (-6.7, 27.5), (-2.3, 26.2), (2.6, 24.5), (5.9, 22.7)]
WIDE = ((0, .5), (.08, .82), (.25, 1.05), (.45, 1.4), (.7, 1.85), (1, 2.3))   # half width of the fan along its length
BACK = -1.05


def at(u, v):
    """Metres from the bird towards the square and across."""
    d, e = (-math.cos(AXIS), -math.sin(AXIS)), (math.sin(AXIS), -math.cos(AXIS))
    return BIRD[0] + d[0] * u + e[0] * v, BIRD[1] + d[1] * u + e[1] * v


def reach(v):
    """How far the kerb is from the bird, v to the side."""
    p, q = at(0, v), at(1, v)
    d = q[0] - p[0], q[1] - p[1]
    for a, b in zip(KERB, KERB[1:]):
        e = b[0] - a[0], b[1] - a[1]
        cross = d[0] * e[1] - d[1] * e[0]
        t = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / cross
        if 0 <= t <= 1:
            return ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / cross
    raise ValueError(v)


def between(table, s):
    """The value at s of a broken line of (s, value)."""
    for (a, x), (b, y) in zip(table, table[1:]):
        if s <= b:
            return x + (y - x) * (s - a) / (b - a)
    return table[-1][1]


def sheet(m, ground, mats, at, columns, rows, lift):
    """Two shades of paving over the terrain; at(i, j) are its (x, z) corners."""
    up = lambda p: (p[0], ground(*p) + lift, p[1])
    for i in range(columns):
        for j in range(rows):
            four = [up(at(*q)) for q in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))]
            for three in (four[:3], [four[0], *four[2:]]):
                m.face(mats[(i + j) % 2] if m.full else mats[0], three, UP)


def curb(m, ground, points, wide, high):
    """A low kerb along (x, z) points."""
    for p, q in zip(points, points[1:]):
        m.beam(STONE, (p[0], ground(*p) + high / 2 - .06, p[1]), (q[0], ground(*q) + high / 2 - .06, q[1]), wide, high + .12)


def fan(m, ground):
    """The yellow fan with the patch of earth."""
    columns, rows = (6, 9) if m.full else (2, 3)

    def spot(i, j):
        s, t = j / rows, 2 * i / columns - 1
        return at(BACK + (.25 * t * t if j == 0 else 0) + s * (reach(2.3 * t) - .12 - BACK), t * between(WIDE, s))
    sheet(m, ground, TILES, spot, columns, rows, .05 if m.full else .08)
    if not m.full:
        return
    for i in (0, columns):
        curb(m, ground, [spot(i, j) for j in range(rows + 1)], .08, .07)
    curb(m, ground, [spot(i, 0) for i in range(columns + 1)], .08, .07)
    loop = [(1.55, -.46), (.6, -.5), (.0, -.48), (-.4, -.3), (-.52, 0), (-.4, .3), (.0, .48), (.6, .5), (1.55, .46)]
    ring = [at(*p) for p in loop]
    curb(m, ground, ring, .1, .13)
    up = lambda p: (p[0], ground(*p) + .105, p[1])
    for a, b in zip(ring, ring[1:]):
        m.face(SOIL, [up(BIRD), up(a), up(b)], UP)
    m.face(SOIL, [up(BIRD), up(ring[-1]), up(ring[0])], UP)
    for k, (u, v) in enumerate(((.75, -.25), (.95, .2), (1.3, -.1))):
        p = at(u, v)
        sprout(m, GREEN, p, ground(*p) + .1, .2, .3, 5, k)


def square(m, ground):
    """The kerb of the lawn and the paving behind it."""
    n = 3 if m.full else 2
    line = lambda pts, i: tuple(p + (q - p) * (i % n) / n for p, q in zip(pts[i // n], pts[min(i // n + 1, len(pts) - 1)]))
    columns, rows = n * (len(KERB) - 1), 6 if m.full else 3
    spot = lambda i, j: tuple(p + (q - p) * j / rows for p, q in zip(line(KERB, i), line(WALKS, i)))
    sheet(m, ground, SETTS, spot, columns, rows, .08 if m.full else .1)
    if m.full:
        curb(m, ground, [line(KERB, i) for i in range(columns + 1)], .14, .17)


def forecourt(m, ground):
    fan(m, ground)
    square(m, ground)
