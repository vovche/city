"""What the Tailors' and the Butchers' towers share: turf on a spur of bedded rock, shingles, worn stones, the vane."""
import math
import sys

from castle_kit import cross as normal
from castle_parts import ball
from sight_kit import DOWN, HERE, UP, Frame, Hole, circle, lathe, ring, sprout

sys.path.append(str(HERE.parent / 'ramparts'))
from rampart_kit import GRASS, ROCK, chance, pieces  # noqa: E402
from sky import figure, pole

IRON, LEAD = 'metal_painted__26272a', 'metal_painted__4b4a4c'
TIMBER = 'wood_raw__4a3d32'
SHINGLES = ('wood_shingle__8a8176', 'wood_shingle__867d71', 'wood_shingle__8f867b')
GREENS = ('plain__66703c', 'plain__4f6233')
LAMB = ('.......', '.##..#.', '.#####.', '.####..', '.#..#..', '.......')


def tuft(m, p, r):
    sprout(m, GREENS[chance(p[0], p[2]) > .5], (p[0], p[2]), p[1] - .03, r * 1.3, r * 2.2, 6, p[0])


def turf(m, near, far, height, steps, to=lambda *p: p):
    """Grass between two rows of (x, z) points, following height(x, z); `to` turns other coordinates into those."""
    steps = steps if m.full else max(1, steps // 2)
    rows = [[to(a[0] + (b[0] - a[0]) * k / steps, a[1] + (b[1] - a[1]) * k / steps) for a, b in zip(near, far)]
            for k in range(steps + 1)]
    for low, high in zip(rows, rows[1:]):
        for quad in zip(low, low[1:], high[1:], high):
            p = [(x, height(x, z), z) for x, z in quad]
            m.face(GRASS, p[:3], UP)
            m.face(GRASS, [p[0], *p[2:]], UP)


class Arch(Hole):
    """An opening whose top is a smoother curve; `flat`: a piece of a circle instead of half an ellipse."""

    def __init__(self, *args, flat=False, **more):
        super().__init__(*args, **more)
        self.flat = flat

    def top(self, grow=0.0, steps=12):
        if not self.flat:
            return super().top(grow, steps)
        half, spring = self.w / 2 + grow, self.y + self.h - self.arch
        r = (half * half + self.arch ** 2) / (2 * self.arch)
        xs = [half * (1 - 2 * k / steps) for k in range(steps + 1)]
        return [(self.s + x, spring + self.arch - r + math.sqrt(max(0, r * r - x * x))) for x in xs]


def settle(y, x, z, edge, grade):
    """The turf comes down to the terrain where it meets the path: `edge` metres from there."""
    low, t = grade(x, z), max(0, min(1, edge / 1.6))
    return low - .06 + (max(y, low + .06) - low + .06) * t


def wave(x, y=0, key=0):
    """Smooth noise from 0 to 1, a lattice of one unit."""
    i, j = math.floor(x), math.floor(y)
    a, b = (v * v * (3 - 2 * v) for v in (x - i, y - j))
    low, high = (chance(i, n, key) * (1 - a) + chance(i + 1, n, key) * a for n in (j, j + 1))
    return low * (1 - b) + high * b


def outwards(pts, along, reach=3.5):
    """Direction away from the tower at every point of the rim: that of its neighbourhood, so corners become round."""
    out = []
    for here in along:
        x = z = 0
        for a, b, u, v in zip(pts, pts[1:], along, along[1:]):
            weight = (v - u) * max(.001, 1 - abs((u + v) / 2 - here) / reach)
            f = Frame(b, a).out
            x, z = x + f[0] * weight, z + f[2] * weight
        out.append((x / math.hypot(x, z), z / math.hypot(x, z)))
    return out


def crag(m, rim, height, grade, most=10.0):
    """The slope under a tower: from the turf at `rim` (outside on the left) down to the terrain. Solid.

    The terrain of the game falls from the path to the foot of the cliff in one step, in life there is an
    overgrown slope (kravets/01, 03): grass with outcrops, and a cliff that comes and goes 6 to 8 m under the walls."""
    pts, _ = pieces(rim, [0] * len(rim), 1.1 if m.full else 2.8)
    along = [0]
    for a, b in zip(pts, pts[1:]):
        along.append(along[-1] + math.dist(a, b))
    out = outwards(pts, along)
    zones = (5, 4, 5) if m.full else (2, 2, 2)
    bare_rock = f'far_{ROCK}' if m.full else ROCK           # laid by its place, like the cliff of the generator beside it
    grid, bare, wide, tops = [], [], [], []
    for i, (p, n, u) in enumerate(zip(pts, out, along)):
        go = lambda r: (p[0] + n[0] * r, p[1] + n[1] * r)
        top = height(*p)
        w = min(most, .55 * max(.3, top - grade(*go(4)))) * (.88 + .24 * wave(u / 4, 0, 5))
        foot = min(top - .3, grade(*go(w)) - 1)
        cliff = max(0, min(1, 3.2 * wave(u / 3.1, 0, 21) - 1.25)) * min(1, w / 5)
        a = .3 + .16 * wave(u / 6, 0, 2)
        b = a + .26
        marks = [(0, 0), (a, a + (.5 - a) * cliff), (b, b + (.57 - b) * cliff), (1, 1)]
        before, line = 0, [(*go(-.25), top - .1), (*go(0), top - .005)]
        for (t0, r0), (t1, r1), count in zip(marks, marks[1:], zones):
            for k in range(1, count + 1):
                t, r = t0 + (t1 - t0) * k / count, r0 + (r1 - r0) * k / count
                loose = min(1, t * 5, (1 - t) * 5) * (min(1, w / 5) if m.full else 0)
                r = r * w + loose * (1.5 * wave(u / 1.9, len(line) / 1.6 - .6, 8) - .75)
                t += loose * .04 * (wave(u / 1.5, len(line), 9) - .5)
                before = max(before + .02, r)             # nothing overhangs
                line.append((*go(before), top + (foot - top) * t))
        grid.append([(x, y, z) for x, z, y in line])
        bare.append(cliff)
        wide.append(w)
        tops.append(top)
    first, last = zones[0] + 1, zones[0] + zones[1] + 1
    for i, (a, b) in enumerate(zip(grid, grid[1:])):
        for k in range(len(a) - 1):
            away = (out[i][0], .4, out[i][1])
            for half, tri in ((.3, [a[k], b[k], b[k + 1]]), (-.3, [a[k], b[k + 1], a[k + 1]])):
                u, v = i + .5 + half, k + .5 - half
                strong = (bare[i] + bare[i + 1]) / 2 + .8 * (wave(u / 1.8, v / 1.3, 3) - .5) - .12 * abs(v - (first + last) / 2)
                if m.full:
                    rock = first - 1 <= k <= last and strong > .5 or k > 2 and wide[i] > 2 and wave(u / 2.4, v / 1.7, 4) > .79
                else:
                    rock = first <= k < last and strong > .42
                run, rise = ([q[n] - tri[0][n] for n in range(3)] for q in tri[1:])
                n = normal(run, rise)
                steep = abs(n[1]) < .72 * math.hypot(*n)          # the game draws turf on such a slope as bare grey soil
                m.face(bare_rock if rock or steep else GRASS, tri, away)
    for i in range(0, len(pts) - 1, 3):
        j = min(i + 3, len(pts) - 1)
        half = min(wide[i:j + 1]) / 2
        if m.full and half > .8 and math.dist(pts[i], pts[j]) > .5:
            a, b = ((pts[n][0] + out[n][0] * (half + .25), pts[n][1] + out[n][1] * (half + .25)) for n in (i, j))
            m.solid(a, b, half, min(tops[i:j + 1]) - 26, max(tops[i:j + 1]) + 1)


def shingles(m, at, rows, course=.3):
    """A square roof from [(half its width, y), ...]; `at`(u, v) turns the square into the map. Every course lies on
    the one below it with a lip."""
    count = 0
    for (h0, y0), (h1, y1) in zip(rows, rows[1:]):
        n = max(1, round(math.hypot(h0 - h1, y1 - y0) / course)) if m.full else 1
        for k in range(n):
            (a, ya), (b, yb) = ((h0 + (h1 - h0) * t, y0 + (y1 - y0) * t) for t in (k / n, (k + 1) / n))
            lip, count = .035 if m.full else 0, count + 1
            for side in range(4):
                mat = SHINGLES[int(chance(count, side // 2, 7) * 3)] if m.full else SHINGLES[0]
                corner = lambda h, s: at(*[(-h, -h), (-h, h), (h, h), (h, -h)][(side + s) % 4])
                p, q, r, s = corner(a + lip, 0), corner(a + lip, 1), corner(b, 1), corner(b, 0)
                out = Frame(p, q).out
                m.face(mat, [(p[0], ya, p[1]), (q[0], ya, q[1]), (r[0], yb, r[1]), (s[0], yb, s[1])], (out[0], .3, out[2]))
                if lip and count > 1:
                    r, s = corner(a - .01, 1), corner(a - .01, 0)
                    m.face(TIMBER, [(p[0], ya, p[1]), (q[0], ya, q[1]), (r[0], ya, r[1]), (s[0], ya, s[1])], DOWN)


def vane(m, c, y, turn=.35):
    """Lead cap, ball, and the flag of the guild with a lamb cut out of it, three tails, an arrow to the other side."""
    ring(m, LEAD, c, [(.44, y - .12), (.17, y + .28), (.07, y + .85)], 8 if m.full else 4)
    ball(m, LEAD, (c[0], y + 1.0, c[1]), .2, 10 if m.full else 5)
    d = (math.cos(turn), math.sin(turn))
    at = lambda s, h: (c[0] + d[0] * s, y + h, c[1] + d[1] * s)
    if not m.full:
        figure(m, IRON, c, y + 1.1, d, [(-.06, .06, 0, 2.1), (.06, 1.3, 1.1, 1.6)], .12)
        return
    ball(m, IRON, at(0, 3.22), .07, 6)
    m.beam(IRON, at(-.9, 2.1), at(0, 2.1), .05)
    m.beam(IRON, at(-.6, 2.12), at(0, 2.62), .035)
    size, low = .1, 2.12
    pole(m, IRON, c, y + 1.1, d, 2.1, .06, (.08, low - 1.1, low - .5))
    rects = [(.08, .16, low, low + .6)]
    for j, row in enumerate(reversed(LAMB)):
        k = 0
        while k < len(row):
            end = next((n for n in range(k, len(row)) if row[n] != row[k]), len(row))
            if row[k] == '.':
                rects.append((.16 + k * size, .16 + end * size, low + j * size, low + (j + 1) * size))
            k = end
    for sign in (-1, 1):
        out = (-d[1] * sign, 0, d[0] * sign)
        for s0, s1, h0, h1 in rects:
            m.face(IRON, [at(s0, h0), at(s1, h0), at(s1, h1), at(s0, h1)], out)
        for k in range(3):
            h = low + .2 * k
            m.face(IRON, [at(.86, h), at(1.3, h + .04), at(1.3, h + .11), at(.86, h + .2)], out)
        m.face(IRON, [at(-1.08, 2.1), at(-.88, 1.99), at(-.88, 2.21)], out)


def band(m, f, mat, inner, outer, o=.05):
    """A flat frame of dressed stone between two lines [(s, y), ...] on the wall."""
    for k in range(len(inner) - 1):
        m.face(mat, [f.p(*p, o) for p in (inner[k], outer[k], outer[k + 1], inner[k + 1])], f.out)
        for a, b, sign in ((outer[k], outer[k + 1], 1), (inner[k + 1], inner[k], 1)):
            side = ((b[1] - a[1]) * sign, (a[0] - b[0]) * sign)
            m.face(mat, [f.p(*a, o), f.p(*b, o), f.p(*b, -.01), f.p(*a, -.01)],
                   (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def voussoirs(m, f, hole, mats, long=.45, count=17, o=.03):
    """Slabs on edge over an opening, like the rays of a fan, uneven in length."""
    curve = hole.top(steps=count)
    for k, (p, q) in enumerate(zip(curve, curve[1:])):
        n = (q[1] - p[1], p[0] - q[0])
        size = math.hypot(*n)
        far = long * (.8 + .4 * chance(k, hole.s, hole.y))
        # The fan opens less than the normals of the curve do, else the slabs near the springing would lie flat.
        n = (n[0] / size * .75 * far, abs(n[1]) / size * far + .12)
        gap = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
        a, b = gap(p, q, .06), gap(p, q, .94)
        a, b = ((v[0] - n[0] * .06, v[1] - n[1] * .06) for v in (a, b))    # a little proud of the reveal
        shape = [a, b, (b[0] + n[0], b[1] + n[1]), (a[0] + n[0], a[1] + n[1])]
        f.shape(m, mats[k % len(mats)], shape, o + .02 * chance(k, 5, hole.s), .12)


def stubs(m, f, mats, count, low, high, free, key=0, out=.02):
    """Stones of another shade, about `count` spread evenly over a wall, `out` before it or a little more; `free`(s, y) tells
    where there is wall. Each keeps to its own cell of a grid, so they never overlap."""
    rows = max(1, round(math.sqrt(count * (high - low) * 2 / f.length)))
    cols = max(1, round(count / rows))
    wide, deep = f.length / cols, (high - low) / rows
    for k in range(rows * cols):
        i, j = k % cols, k // cols
        half, tall = min(wide / 2 - .03, .1 + .17 * chance(k, key, 1)), min(deep / 2 - .02, .035 + .06 * chance(k, key, 2))
        s = -f.length / 2 + wide * (i + .5) + (wide / 2 - half - .02) * (2 * chance(k, key, 3) - 1)
        y = low + deep * (j + .5) + (deep / 2 - tall - .01) * (2 * chance(k, key, 4) - 1)
        if all(free(s + a * (half + .05), y + b * (tall + .05)) for a in (-1, 0, 1) for b in (-1, 1)):
            f.block(m, mats[int(3 * chance(k, key, 7)) % len(mats)], s - half, s + half, y - tall, y + tall, -.05,
                    out + .008 * chance(k, key, 6))


def heap(m, c, y, r, mat, count=6):
    """Fallen stones."""
    for k in range(count if m.full else 0):
        d = 2 * math.pi * chance(k, c[0], 1)
        p = circle(c, r * chance(k, c[1], 2), 1, d)[0]
        size = .1 + .16 * chance(k, c[0], 3)
        m.box(mat, p, (math.cos(d * 3), math.sin(d * 3)), size * 1.4, size, y - .15, y + size * .8)
