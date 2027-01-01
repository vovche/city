"""Walls of the Farenholts stairs: a line of a flight, a wall along it with its coping, posts and quoins."""
import bisect
import math
import random

from sight_kit import DOWN, UP

WALL, DARK, COPING = 'stone_rubble__928f8a', 'stone_rubble__807d79', 'stone_plinth__9c9a95'
TURF = 'plain__646d43'
QUOIN = 'stone_plinth__969490'
DEEP = 1.3               # foundations under the lowest ground at a wall


class Line:
    """A straight flight: `at(s, o)` is s metres up from its lower end, o metres to the right of its axis
    (the right hand is the side of the road and the valley)."""

    def __init__(self, a, b, levels=()):
        self.a, self.length = a, math.dist(a, b)
        self.d = ((b[0] - a[0]) / self.length, (b[1] - a[1]) / self.length)
        self.n = (-self.d[1], self.d[0])
        self.levels = [((x - a[0]) * self.d[0] + (z - a[1]) * self.d[1], y) for x, z, y in levels]

    def at(self, s, o):
        return self.a[0] + self.d[0] * s + self.n[0] * o, self.a[1] + self.d[1] * s + self.n[1] * o

    def y(self, s):
        """Height of the treads; level beyond both ends."""
        rows = self.levels
        k = bisect.bisect([r[0] for r in rows], s)
        if k in (0, len(rows)):
            return rows[min(k, len(rows) - 1)][1]
        (s0, y0), (s1, y1) = rows[k - 1], rows[k]
        return y0 + (y1 - y0) * (s - s0) / (s1 - s0)

    def meet(self, o, other, c):
        """Where the line `o` metres off this axis crosses the one `c` metres off another."""
        x, z = self.at(0, o)
        off = (x - other.a[0]) * other.n[0] + (z - other.a[1]) * other.n[1]
        return (c - off) / (self.d[0] * other.n[0] + self.d[1] * other.n[1])


class Run:
    """A wall along a line between the offsets o0 (towards the stairs) and o1; `lo`, `hi`: its ends, s for
    each of the two offsets, so that walls meet in a mitre."""

    def __init__(self, m, grade, line, o0, o1, lo, hi, mat=WALL):
        self.m, self.grade, self.line, self.o, self.lo, self.hi, self.mat = m, grade, line, (o0, o1), lo, hi, mat
        self.start, self.end = sum(lo) / 2, sum(hi) / 2
        self.dice = random.Random(round(line.a[0] * 7 + o0 * 100))

    def spot(self, s, k, over=0.0):
        """Point of the edge k (0 towards the stairs) at s, `over` metres outside the wall; k = .5 is the middle."""
        t = (s - self.start) / (self.end - self.start)
        o = self.o[0] + (self.o[1] - self.o[0]) * k + over * math.copysign(1, (self.o[1] - self.o[0]) * (k - .5))
        return self.line.at(self.lo[0] + (self.lo[1] - self.lo[0]) * k
                            + (self.hi[0] - self.lo[0] + (self.hi[1] - self.lo[1] - self.hi[0] + self.lo[0]) * k) * t, o)

    def out(self, k):
        turn = math.copysign(1, self.o[k] - self.o[1 - k])
        return self.line.n[0] * turn, 0.0, self.line.n[1] * turn

    def foot(self, s):
        return min(self.grade(*self.spot(s, k, more)) for k in (0, 1) for more in (0, .6)) - DEEP

    def wall(self, tops, coping=True, guard=0.0):
        """`tops`: [(s, height)] of its upper edge; `guard`: how far over the edge a walker is held."""
        m, d = self.m, self.line.d
        for (s0, y0), (s1, y1) in zip(tops, tops[1:]):
            f0, f1 = self.foot(s0), self.foot(s1)
            for k in (0, 1):
                a, b = self.spot(s0, k), self.spot(s1, k)
                m.face(self.mat, [(a[0], f0, a[1]), (b[0], f1, b[1]), (b[0], y1, b[1]), (a[0], y0, a[1])], self.out(k))
            steep = coping and abs(y1 - y0) > .25 * (s1 - s0)
            ring = [(*self.spot(s, k), y) for s, y, k in ((s0, y0, 0), (s1, y1, 0), (s1, y1, 1), (s0, y0, 1))]
            m.face(COPING if steep and not m.full else self.mat, [(x, y, z) for x, z, y in ring], UP)
            if coping and m.full:
                self.slabs(s0, y0, s1, y1, COPING if steep else self.mat, (.05, .08) if steep else (.015, .05))
            ends = [tuple(sum(v) / 2 for v in zip(self.spot(s, 0), self.spot(s, 1))) for s in (s0, s1)]
            m.solid(*ends, max(abs(self.o[1] - self.o[0]) / 2, .27), min(f0, f1), max(y0, y1) + guard)
        for (s, y), turn in ((tops[0], -1), (tops[-1], 1)):
            (a, b), f = (self.spot(s, k) for k in (0, 1)), self.foot(s)
            m.face(self.mat, [(a[0], f, a[1]), (b[0], f, b[1]), (b[0], y, b[1]), (a[0], y, a[1])], (d[0] * turn, 0, d[1] * turn))

    def slabs(self, s0, y0, s1, y1, mat, lifts):
        """Flat broken stones that lie on the edge, flush with both faces; a thick wall has two in a row."""
        count, wide = max(1, round((s1 - s0) / .65)), abs(self.o[1] - self.o[0]) > .6
        cuts = [0.0] + [(k + self.dice.uniform(-.25, .25)) / count for k in range(1, count)] + [1.0]
        for t0, t1 in zip(cuts, cuts[1:]):
            middle = [self.dice.uniform(.3, .7)] if wide else []
            for k0, k1 in zip([0, *middle], [*middle, 1]):
                lift, gap = self.dice.uniform(*lifts), .008
                rows = [(s0 + (s1 - s0) * t, y0 + (y1 - y0) * t) for t in (t0 + gap / (s1 - s0), t1 - gap / (s1 - s0))]
                sides = (k0 + (gap if k0 else 0), k1 - (gap if k1 < 1 else 0))
                ring = [(*self.spot(s, k), y) for (s, y), k in zip((*rows, *rows[::-1]), (*sides[:1] * 2, *sides[1:] * 2))]
                stone(self.m, mat, ring, 0, lift)


def turf(m, grade, a, b, d, y):
    """Earth held by walls: level from the wall a-b along d until it runs into the slope, with a deck to walk on."""
    reach = lambda p: next((t / 4 for t in range(4, 60) if grade(p[0] + d[0] * t / 4, p[1] + d[1] * t / 4) > y + .1), 15)
    far = max(reach(a), reach(b)) + .3
    go = lambda p, t: (p[0] + d[0] * t, p[1] + d[1] * t)
    m.face(TURF, [(x, y, z) for x, z in (a, b, go(b, far), go(a, far))], UP)
    middle = tuple((p + q) / 2 for p, q in zip(a, b))
    m.deck(round(abs((b[0] - a[0]) * d[1] - (b[1] - a[1]) * d[0]) / 2, 2), (*go(middle, -.1), y), (*go(middle, far), y))


def stone(m, mat, ring, down, up, worn=()):
    """A slab on four corners (x, z, y), from `down` under them (0: it lies on something) to `up` over them;
    `worn`: how far the first two corners of its upper edge are rubbed off."""
    cx, cz = (sum(p[k] for p in ring) / 4 for k in (0, 1))
    top, low = ([(x, y + h, z) for x, z, y in ring] for h in (up, -down))
    for i, w in enumerate(worn):
        (x, y, z), (u, _, v) = top[i], top[3 - i]
        t = w / math.hypot(u - x, v - z)
        top[i] = (x + (u - x) * t, y, z + (v - z) * t)
    m.face(mat, top, UP)
    if down:
        m.face(mat, low, DOWN)
    for i in range(4):
        j = (i + 1) % 4
        out = ((ring[i][0] + ring[j][0]) / 2 - cx, 0, (ring[i][1] + ring[j][1]) / 2 - cz)
        sides = [low[i], low[j], top[j], top[i]]
        if worn and i == 0:                                 # the rubbed edge is only 5 cm deep
            rim = [(x, y + up - .05, z) for x, z, y in ring[:2]]
            m.face(mat, [*rim, top[1], top[0]], out)
            sides[2:] = rim[::-1]
        m.face(mat, sides, out)


def post(m, grade, c, d, y, tall=1.25, half=.26, mat=WALL):
    """A square rubble post under one rough capstone, which slopes on four sides to a blunt top."""
    foot = min(grade(*c), y) - DEEP
    m.box(mat, c, d, half, half, foot, y + tall, top=COPING)
    low, dice = y + tall + .06, random.Random(round(c[0] * 31 + c[1] * 17))
    rim = m.box(COPING, c, d, half + .04, half + .04, y + tall - .02, low, bottom=m.full)
    shift = [dice.uniform(-.04, .04) for _ in range(2)]
    top = [(*(c[k] + (p[k] - c[k]) * .34 + shift[k] for k in (0, 1)), low + dice.uniform(.13, .17)) for p in rim]
    for i in range(4):
        a, b, p, q = rim[i], rim[(i + 1) % 4], top[(i + 1) % 4], top[i]
        out = (a[0] + b[0] - 2 * c[0], .6, a[1] + b[1] - 2 * c[1])
        for tri in ((a, b, p), (a, p, q)):
            m.face(COPING, [(v[0], v[2] if len(v) > 2 else low, v[1]) for v in tri], out)
    m.lid(COPING, [p[:2] for p in top], lambda x, z: next(p[2] for p in top if p[:2] == (x, z)))


def quoins(m, run, s, turn, y0, y1, half=.3):
    """Dressed stones at the end of a wall, a long and a short one in each course, which meet in a joint."""
    if not m.full:
        return
    d, dice, y, i, width = run.line.d, run.dice, y0, 0, abs(run.o[1] - run.o[0])
    while y < y1 - .1:
        h = min(dice.uniform(.2, .3), y1 - y)
        for k in (0, 1):
            long = (i + k) % 2
            along, across = half * (1 if long else .55), (width * (.6 if long else .4) + .02) / 2 - .004
            c = run.spot(s - turn * (along - .025), k, .02 - across)
            m.box(QUOIN, c, d, along, across, y + .008, y + h - .008, bottom=True)
        y, i = y + h, i + 1
