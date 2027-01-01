"""Things of the park Hunski krynytsi: walls with a sloping top, railings, benches, lamps, grasses, rocks and jets."""
import math
import random

from sight_kit import DOWN, UP, bench, lathe
from sky import drawn, knit
from castle_kit import unit

CAP, RUBBLE = 'plaster_worn__cf9474', 'stone_rubble__a39c90'
POLE, SEAT, BIN = 'metal_painted__1f6b55', 'wood_planks__e4e2da', 'metal_painted__2b5a48'
RAIL, LAMP = 'metal_painted__e6e8ea', 'plain__e9ebe4'
ROCK, ROCK_DARK = 'limestone_rock__b3a27a', 'limestone_rock__8f8366'
SPRAY, STEM, VEIL = 'plain__dfe9ec', 'plain__f4f8f8', 'plain__c9d8da'
REED, REED_PALE, JUNIPER = 'plain__71903c', 'plain__a3b45a', 'plain__3f6430'


def sloped(m, mat, a, b, half, foot, top, lid=None):
    """A wall from (x, z) a to b; `foot` and `top` are heights at both ends."""
    length = math.dist(a, b)
    d = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
    n = (-d[1], d[0])
    at = lambda p, o, y: (p[0] + n[0] * o, y, p[1] + n[1] * o)
    for o in (-half, half):
        m.face(mat, [at(a, o, foot[0]), at(b, o, foot[1]), at(b, o, top[1]), at(a, o, top[0])], (n[0] * o, 0, n[1] * o))
    for p, k, sign in ((a, 0, -1), (b, 1, 1)):
        m.face(mat, [at(p, o, y) for o, y in ((-half, foot[k]), (half, foot[k]), (half, top[k]), (-half, top[k]))],
               (d[0] * sign, 0, d[1] * sign))
    for ys, out, skin in ((top, UP, lid or mat), (foot, DOWN, mat)):
        if out == UP or lid is None:
            m.face(skin, [at(p, o, ys[k]) for p, k, o in ((a, 0, -half), (b, 1, -half), (b, 1, half), (a, 0, half))], out)


def coped(m, points, half, foot, wall=RUBBLE, cap=CAP, solid=True):
    """Rubble under terracotta slabs along [(x, z, top), ...]; `foot(x, z)` is its lower edge."""
    for (ax, az, ya), (bx, bz, yb) in zip(points, points[1:]):
        a, b = (ax, az), (bx, bz)
        low = foot(*a), foot(*b)
        sloped(m, wall, a, b, half, low, (ya - .09, yb - .09), cap)
        grow = .04 / math.dist(a, b)                      # the slabs end beyond the rubble, not flush with it
        (a1, y0), (b1, y1) = (((ax + (bx - ax) * t, az + (bz - az) * t), ya + (yb - ya) * t) for t in (-grow, 1 + grow))
        sloped(m, cap, a1, b1, half + .06, (y0 - .1, y1 - .1), (y0, y1))
        if solid:
            m.solid(a, b, half, min(low), max(ya, yb) + .3)


def railing(m, a, b, y, height=.95, bays=6):
    """White welded railing: flat posts, a broad rail on top and thin bars."""
    n = bays if m.full else 2
    at = lambda t, h: (a[0] + (b[0] - a[0]) * t, y + h, a[1] + (b[1] - a[1]) * t)
    m.beam(RAIL, at(0, height), at(1, height), .1, .16)
    m.beam(RAIL, at(0, .12), at(1, .12), .05)
    for k in range(n + 1):
        m.beam(RAIL, at(k / n, -.05), at(k / n, height - .06), .07)
    if m.full:
        m.beam(RAIL, at(0, height * .5), at(1, height * .5), .035)
        for k in range(n * 4):
            if k % 4:
                m.beam(RAIL, at(k / n / 4, .12), at(k / n / 4, height - .08), .022)
    m.solid(a, b, .1, y - .3, y + height + .2)


def lamp(m, c, y):
    """Park lamp: a green pole and a ribbed white shade that widens upwards."""
    had = drawn(m)
    lathe(m, POLE, c, y - .3, [(.09, 0), (.09, 1.2), (.05, 1.25), (.04, 3.7)], 6)
    lathe(m, POLE, c, y + 3.36, [(.06, 0), (.12, .06)], 6)
    lathe(m, LAMP, c, y + 3.42, [(.1, 0), (.17, .5), (.19, .55)], 8)
    lathe(m, POLE, c, y + 3.97, [(.21, 0), (.2, .04), (.04, .1)], 8)
    knit(m, had, POLE)


def bollard(m, c, y):
    lathe(m, BIN, c, y - .2, [(.07, 0), (.07, .55)], 6)
    lathe(m, LAMP, c, y + .35, [(.075, 0), (.075, .16), (.02, .19)], 6)


def bin_(m, c, y):
    lathe(m, BIN, c, y - .1, [(.2, 0), (.24, .75)], 10)
    lathe(m, 'plain__1b1f1c', c, y + .64, [(.225, 0), (.02, .01)], 10)


def seat(m, c, y, along):
    bench(m, c, y, along, 2.5, SEAT, POLE, back=False)


def tuft(m, c, y, height, seed):
    """Ornamental grass: blades which bend outwards, seen from both sides."""
    rnd = random.Random(seed)
    if not m.full:
        lathe(m, REED, c, y - .1, [(height * .3, 0), (height * .62, height * .5), (.05, height * .85)], 5)
        return
    lathe(m, REED, c, y - .1, [(height * .12, 0), (height * .2, height * .22), (.03, height * .5)], 7)
    for k in range(170):
        a, lean, h = rnd.uniform(0, 2 * math.pi), rnd.uniform(.2, .95), height * rnd.uniform(.65, 1.15)
        d, w = (math.cos(a), math.sin(a)), .03
        rows = [(.06, 0), (.08 + lean * h * .36, h * .62), (.08 + lean * h * .8, h * (1 - lean * .5))]
        pts = [(c[0] + d[0] * r, y - .05 + v, c[1] + d[1] * r) for r, v in rows]
        side = (-d[1] * w, d[0] * w)
        left = [(p[0] - side[0], p[1], p[2] - side[1]) for p in pts[:2]]
        right = [(p[0] + side[0], p[1], p[2] + side[1]) for p in pts[:2]]
        up = (-d[0] * .7, .6, -d[1] * .7)
        for sign in (1, -1):
            out = tuple(sign * v for v in up)
            mat = REED if k % 3 else REED_PALE
            m.face(mat, [left[0], right[0], right[1], left[1]], out)
            m.face(mat, [left[1], right[1], pts[2]], out)


def boulder(m, mat, c, y, size, height, seed, lean=(0.0, 0.0)):
    """A split stone: three uneven rings of corners and a small top, flat faces."""
    rnd = random.Random(seed)
    sides = 6 if m.full else 5
    rows = []
    for r, h in ((1.0, -.6), (1.04, .2), (.84, .7), (.42, 1.0)):
        rows.append([(c[0] + lean[0] * h + size[0] * r * rnd.uniform(.82, 1.12) * math.cos(2 * math.pi * k / sides + seed),
                      y + height * h * (rnd.uniform(.72, 1.12) if h > 0 else 1),
                      c[1] + lean[1] * h + size[1] * r * rnd.uniform(.82, 1.12) * math.sin(2 * math.pi * k / sides + seed))
                     for k in range(sides)])
    for low, high in zip(rows, rows[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            out = (low[k][0] + low[j][0] - 2 * c[0], height * .4, low[k][2] + low[j][2] - 2 * c[1])
            m.face(mat, [low[k], low[j], high[j]], out)
            m.face(mat, [low[k], high[j], high[k]], out)
    top = tuple(sum(p[i] for p in rows[-1]) / sides for i in range(3))
    for k in range(sides):
        m.face(mat, [rows[-1][k], rows[-1][(k + 1) % sides], top], UP)


def island(m, c, y):
    """Blocks of rock leaning on each other round the nozzles, some 2.6 m across."""
    stones = [((-.1, .2), (.5, .42), 1.0, ROCK, (.12, -.1)), ((.5, -.02), (.24, .46), .85, ROCK_DARK, (-.22, 0)),
              ((-.72, .42), (.46, .36), .5, ROCK, (.1, -.1)), ((-1.2, -.05), (.34, .32), .42, ROCK, (.05, 0)),
              ((.12, -.55), (.5, .3), .72, ROCK_DARK, (0, .18)), ((1.0, .22), (.3, .34), .5, ROCK_DARK, (-.16, 0)),
              ((.25, .68), (.48, .26), .4, ROCK_DARK, (0, -.1)), ((-.7, -.4), (.3, .28), .6, ROCK_DARK, (.1, .1))]
    for k, ((dx, dz), size, h, mat, lean) in enumerate(stones if m.full else stones[:4]):
        boulder(m, mat, (c[0] + dx, c[1] + dz), y, size, h, 11 + k, lean)
    if m.full:
        for k in range(5):
            a = 2 * math.pi * k / 5
            p = (c[0] + .12 * math.cos(a), c[1] + .12 * math.sin(a))
            m.beam('metal_painted__4a4f52', (p[0], y + .5, p[1]), (p[0], y + 1.2, p[1]), .06)


def shard(m, mat, p, length, width, turn):
    """A slender double spindle of three sides: one streak of falling water."""
    ring = [(p[0] + width * math.cos(turn + 2.094 * k), p[1], p[2] + width * math.sin(turn + 2.094 * k)) for k in range(3)]
    ends = (p[0], p[1] + length * .35, p[2]), (p[0], p[1] - length * .65, p[2])
    for k in range(3):
        a, b = ring[k], ring[(k + 1) % 3]
        out = (a[0] + b[0] - 2 * p[0], 0, a[2] + b[2] - 2 * p[2])
        for tip in ends:
            m.face(mat, [a, b, tip], out)


def spindle(m, mat, rows, sides=5):
    """A closed slender body along [((x, y, z), radius), ...], pointed at both ends."""
    ring = lambda c, r: [(c[0] + r * math.cos(6.2832 * k / sides), c[1], c[2] + r * math.sin(6.2832 * k / sides))
                         for k in range(sides)]
    for (a, r0), (b, r1) in zip(rows, rows[1:]):
        low, high = ring(a, r0), ring(b, r1)
        for k in range(sides):
            j, mid = (k + 1) % sides, 6.2832 * (k + .5) / sides
            for tri in ((low[k], low[j], high[j]), (low[k], high[j], high[k])):
                m.face(mat, list(tri), (math.cos(mid), 0, math.sin(mid)))


def jet(m, c, y, height, lean, angle, seed, water, dense):
    """One jet: a thin straight stem, a feather over its upper part and a veil of drops down to the water."""
    rnd = random.Random(seed)
    d = (math.cos(angle), math.sin(angle))

    def path(t, aside=0.0):
        out = lean * max(t, 0) ** 1.15 + aside
        return c[0] + d[0] * out, y + height * t, c[1] + d[1] * out
    wide = (0, .022), (.3, .03), (.55, .05), (.72, .09), (.86, .13), (.95, .1), (1, 0)
    if not m.full:
        spindle(m, STEM, [(path(t), r * 1.7) for t, r in ((-.05, 0), *wide)], 4)
        for k in range(3):                               # the veil: closed spindles which hang from the feather
            x, h, z = path(.62 + .12 * k, .12 + .1 * k)
            turn = 2.1 * k + seed
            low = (x + .3 * math.cos(turn), water - .05, z + .3 * math.sin(turn))
            spindle(m, VEIL, [(low, 0), ((low[0], water + (h - water) * .4, low[2]), .085), ((x, h, z), 0)], 3)
        return
    spindle(m, STEM, [(path(-.03), 0), *((path(t), r) for t, r in wide)])
    for k in range(int(400 * dense)):                    # the feather
        t = 1 - .42 * rnd.random() ** 1.2
        x, h, z = path(t, .05 * rnd.random())
        spread = .06 + .24 * (1 - t) ** .6
        length = rnd.uniform(.14, .38)
        shard(m, STEM if k % 3 else SPRAY, (x + rnd.gauss(0, spread), h - length * .3, z + rnd.gauss(0, spread)), length,
              rnd.uniform(.018, .042), rnd.random() * 6)
    for k in range(int(380 * dense)):                    # the veil
        t = rnd.uniform(.5, .97)
        x, h, z = path(t, abs(rnd.gauss(0, .3)))
        fall = rnd.random() ** .8
        length = rnd.uniform(.7, 1.9)
        spread = .1 + .32 * fall
        middle = max(water - .02 + length * .65, h - (h - water) * fall)
        shard(m, SPRAY if k % 4 == 0 else VEIL, (x + rnd.gauss(0, spread), min(middle, h), z + rnd.gauss(0, spread)), length,
              rnd.uniform(.008, .017), rnd.random() * 6)


def plume(m, c, y, water):
    """Three jets of some 7 m, a fourth beside them and a low one, spread like fingers (fountain/08); `y`: nozzles."""
    for k, (height, lean, angle, dense) in enumerate((
            (6.5, 1.75, 3.3, 1), (7.0, .2, 4.6, 1), (6.8, .95, .1, 1), (6.2, 1.1, 1.4, .9), (3.9, 1.1, -.5, .6))):
        jet(m, c, y, height, lean, angle, 40 + k, water, dense)


def heap(m, c, y, radius, height, seed, mat=JUNIPER):
    """A low spreading shrub: an uneven dome with flat faces."""
    boulder(m, mat, c, y, (radius, radius), height, seed)


def side_of(a, b):
    """Unit direction from a to b and its right-hand normal."""
    d = unit((b[0] - a[0], 0.0, b[1] - a[1]))
    return (d[0], d[2]), (-d[2], d[0])


def off(p, line):
    """Distance from a point to a line of points."""
    best = math.inf
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz)
        t = min(1, max(0, t))
        best = min(best, math.dist(p, (a[0] + dx * t, a[1] + dz * t)))
    return best


def stations(line, step):
    """Points every `step` metres along a line and its direction there."""
    left = 3.0
    for a, b in zip(line, line[1:]):
        length = math.dist(a, b)
        d, _ = side_of(a, b)
        while left < length:
            yield (a[0] + d[0] * left, a[1] + d[1] * left), d
            left += step
        left -= length
