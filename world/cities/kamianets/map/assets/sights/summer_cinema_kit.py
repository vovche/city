"""Ruined walls for the summer cinema: thick masonry with ragged openings, fallen plaster, bare blocks, creeper.

`Side` is a wall line of the kits with a zero of its own: heights are metres over that zero.
"""
import math

from sight_kit import UP, Frame, lathe, sprout

WHITE, INSIDE = 'plaster_worn__d5d4ce', 'plaster_worn__a7a59d'
TAN, RUDDY, GREEN = 'plaster_worn__a88e76', 'plaster_worn__a5705a', 'plaster_worn__93a698'
BLOCKS = ('plaster_worn__bbb09b', 'plaster_worn__aca18c', 'plaster_worn__c6bdab')
TAR = 'plaster_worn__4a4842'
SOOT, REVEAL = 'plaster_worn__55524a', 'plaster_worn__8a867b'
STAINED = ('plaster_worn__8c877a', 'plaster_worn__767266', 'plaster_worn__9b9586')
CREEPER = ('plain__4d6d30', 'plain__5d8138', 'plain__415f2a', 'plain__6b8e42')
HEART = 'plain__354a24'


def chance(*key):
    """A steady number from 0 to 1 for every key."""
    v = math.sin(sum((k + 1.37) * w for k, w in zip(key, (12.9898, 78.233, 37.719, 9.151)))) * 43758.5453
    return v - math.floor(v)


class Side(Frame):
    def __init__(self, a, b, zero):
        super().__init__(a, b)
        self.zero = zero

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, self.zero + y, z

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        super().block(m, mat, s0, s1, self.zero + y0, self.zero + y1, o0, o1)

    def solid(self, m, s0, s1, y0, y1, o=-.26, half=.26):
        m.solid(self.at(s0, o), self.at(s1, o), half, self.zero + y0, self.zero + y1)


def along(line, s, right):
    """Height of a line of (s, y) at s; `right`: just to the right of a step."""
    pairs = list(zip(line, line[1:]))
    for (a, ya), (b, yb) in pairs if not right else reversed(pairs):
        if b > a and a - 1e-9 <= s <= b + 1e-9:
            return ya + (yb - ya) * (s - a) / (b - a)
    raise ValueError(f'{s} outside of the line')


def box_gap(s0, s1, y0, y1):
    return [(s0, y0, y1), (s1, y0, y1)]


def wall(m, f, mats, low, top, gaps=(), o=0.0, deep=.45):
    """A wall of two faces under the line `top` [(s, y), ...]; a gap is [(s, sill, head), ...], ragged if need be.

    mats: outer face, inner face, broken top, reveals."""
    out, back = f.out, tuple(-k for k in f.out)
    cuts = sorted({s for s, _ in top} | {p[0] for g in gaps for p in g})
    for a, b in zip(cuts, cuts[1:]):
        a0, b0 = low, low
        inside = [g for g in gaps if g[0][0] <= a + 1e-9 and g[-1][0] >= b - 1e-9]
        for g in sorted(inside, key=lambda g: g[0][1]):
            sill, head = [(p[0], p[1]) for p in g], [(p[0], p[2]) for p in g]
            a1, b1, a2, b2 = along(sill, a, True), along(sill, b, False), along(head, a, True), along(head, b, False)
            faces(m, f, mats, (a, b, a0, b0, a1, b1), o, deep, out, back)
            for ya, yb, sign in ((a1, b1, 1), (a2, b2, -1)):
                m.face(mats[3], [f.p(a, ya, o), f.p(b, yb, o), f.p(b, yb, o - deep), f.p(a, ya, o - deep)], (0, sign,
                                                                                                             0))
            a0, b0 = a2, b2
        ya, yb = along(top, a, True), along(top, b, False)
        faces(m, f, mats, (a, b, a0, b0, ya, yb), o, deep, out, back)
        m.face(mats[2], [f.p(a, ya, o), f.p(b, yb, o), f.p(b, yb, o - deep), f.p(a, ya, o - deep)], UP)
    upright = lambda mat, s, y0, y1, sign: y1 - y0 > .001 and m.face(
        mat, [f.p(s, y0, o), f.p(s, y1, o), f.p(s, y1, o - deep), f.p(s, y0, o - deep)], (f.d[0] * sign, 0,
                                                                                          f.d[1] * sign))
    for g in gaps:
        upright(mats[3], g[0][0], g[0][1], g[0][2], 1)
        upright(mats[3], g[-1][0], g[-1][1], g[-1][2], -1)
    upright(mats[0], top[0][0], low, top[0][1], -1)
    upright(mats[0], top[-1][0], low, top[-1][1], 1)
    for (a, ya), (b, yb) in zip(top, top[1:]):
        if a == b:
            upright(mats[2], a, min(ya, yb), max(ya, yb), 1 if ya > yb else -1)


def faces(m, f, mats, strip, o, deep, out, back):
    a, b, a0, b0, a1, b1 = strip
    m.face(mats[0], [f.p(a, a0, o), f.p(b, b0, o), f.p(b, b1, o), f.p(a, a1, o)], out)
    m.face(mats[1], [f.p(a, a0, o - deep), f.p(b, b0, o - deep), f.p(b, b1, o - deep), f.p(a, a1, o - deep)], back)


def ragged(points, rough=.07, step=.3):
    out = []
    for (a, b), (c, d) in zip(points, points[1:] + points[:1]):
        long = math.dist((a, b), (c, d))
        count = max(1, round(long / step))
        for k in range(count):
            t, by = k / count, rough * (2 * chance(k, a, b) - 1) if k else 0
            out.append((a + (c - a) * t - (d - b) / long * by, b + (d - b) * t + (c - a) / long * by))
    return out


def fallen(m, f, mat, points, o=0.0, edge=WHITE, bare=()):
    """Bare undercoat or masonry inside `points`, with the broken rim of the plaster round it; no rim inside the
    figures of `bare`, where the next patch begins."""
    if not m.full:
        f.shape(m, mat, points, o + .03)
        return
    ring = ragged(points)
    f.shape(m, mat, ring, o + .022)
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else -1
    rim = []
    for a, b, c in zip(ring[-1:] + ring[:-1], ring, ring[1:] + ring[:1]):
        long = math.dist(a, c) or 1
        rim.append((b[0] + (c[1] - a[1]) / long * turn * .05, b[1] - (c[0] - a[0]) / long * turn * .05))
    for k, (a, b) in enumerate(zip(ring, ring[1:] + ring[:1])):
        c, d = rim[(k + 1) % len(ring)], rim[k]
        if any(within(r, (c[0] + d[0]) / 2, (c[1] + d[1]) / 2) for r in bare):
            continue
        m.face(edge, [f.p(*a, o + .045), f.p(*b, o + .045), f.p(*c, o + .004), f.p(*d, o + .004)], f.out)
        inward = (-(b[1] - a[1]) * turn, (b[0] - a[0]) * turn)
        m.face(edge, [f.p(*a, o + .045), f.p(*b, o + .045), f.p(*b, o + .022), f.p(*a, o + .022)],
               (f.d[0] * inward[0], inward[1], f.d[1] * inward[0]))


def within(points, s, y):
    odd = False
    for (a, b), (c, d) in zip(points, points[1:] + points[:1]):
        if (b > y) != (d > y) and s < a + (y - b) * (c - a) / (d - b):
            odd = not odd
    return odd


def masonry(m, f, points, key, o=0.0, tones=BLOCKS, high=.2):
    """Courses of small sawn blocks laid bare inside `points`."""
    if not m.full:
        return
    s0, s1 = min(p[0] for p in points), max(p[0] for p in points)
    y, row = min(p[1] for p in points), 0
    while y < max(p[1] for p in points):
        s, n = s0 - .3 * chance(key, row), 0
        while s < s1:
            q = s + .26 + .2 * chance(key, row, n)
            if all(within(points, *c) for c in ((s + .02, y + .02), (q - .02, y + high - .02), (s + .02,
                                                                                                y + high - .02),
                                                (q - .02, y + .02))):
                f.block(m, tones[int(chance(key, row, n, 1) * 3)], s + .012, q - .012, y + .012, y + high - .012,
                        o - .03,
                        o + .05 + .035 * chance(key, row, n, 2))
            s, n = q, n + 1
        y, row = y + high, row + 1


def coping(m, f, line, key, o0=-.5, o1=.12, rows=2):
    """Courses of stained blocks on edge along `line`, some of the upper ones gone, under a ragged sheet of tar.
    Where two slopes meet, the pieces are cut on the bisector."""
    units = [((b - a) / math.dist((a, ya), (b, yb)), (yb - ya) / math.dist((a, ya), (b, yb)))
             for (a, ya), (b, yb) in zip(line, line[1:])]
    lean = [0.0] + [math.tan((math.atan2(v[1], v[0]) - math.atan2(u[1], u[0])) / 2)
                    for u, v in zip(units, units[1:])] + [0.0]
    for n, ((a, ya), (b, yb), u) in enumerate(zip(line, line[1:], units)):
        long = math.dist((a, ya), (b, yb))

        def piece(mat, t0, t1, h0, h1, out):
            """From t0 to t1 along the slope, h0 to h1 over it; an end of the slope follows the bisector."""
            along_at = lambda t, h: t + (lean[n] * h if t == 0 else -lean[n + 1] * h if t == long else 0)
            ring = [(a + u[0] * q - u[1] * h, ya + u[1] * q + u[0] * h)
                    for t, h in ((t0, h0), (t1, h0), (t1, h1), (t0, h1)) for q in (along_at(t, h),)]
            f.shape(m, mat, ring, out, out - o0)

        if not m.full:
            piece(STAINED[1], 0, long, 0, .15 * rows + .08, o1)
            continue
        count = max(1, round(long / .3))
        for row in range(rows):
            for k in range(count):
                loose = chance(key, k, row, a)
                if row and loose > .93 and 0 < k < count - 1:
                    continue
                t0, t1 = (long * (k + d) / count for d in (.03 if k else 0, .97 if k < count - 1 else 1))
                piece(STAINED[int(3 * chance(key, k, row))], t0, t1, .15 * row, .15 * row + .137,
                      o1 + .05 * loose + .05 * row)
        count = max(1, round(long / .42))
        for k in range(count):                                # the sheet of tar, torn along its edge
            loose, base = chance(key, k, 7, a), .15 * rows - .02
            piece(TAR, long * k / count, long if k == count - 1 else long * (k + 1) / count, base,
                  base + .06 + .07 * loose, o1 + .05 * rows + .025 + .07 * chance(key, k, 8, a))


def mantle(m, f, s0, s1, low, high, key, o=0.0, thick=.3, leaves=30, over=.54, size=.15):
    """A coat of creeper from `low` to `high` (numbers or functions of s) that curls over the top of the wall.

    leaves: how many on a square metre."""
    low, high = (h if callable(h) else (lambda s, h=h: h) for h in (low, high))
    cell = .45 if m.full else 1.3
    across = max(2, round((s1 - s0) / cell))
    up = max(2, round((high((s0 + s1) / 2) - low((s0 + s1) / 2)) / cell))

    def point(i, j):
        s = s0 + (s1 - s0) * i / across
        y0 = low(s) + (.7 * chance(key, i) if m.full else .3)
        t, side = j / up, min(1, 3 * min(i, across - i) / across)
        s += (chance(key, i, j) - .5) * cell * .6 if m.full else 0
        swell = thick * (.25 + .75 * chance(key, i, j, 2)) * min(1, .35 + t) * (.4 + .6 * side)
        return s, y0 + (high(s) + .12 * chance(key, i, 5) - y0) * t, o + .05 + swell

    grid = [[point(i, j) for j in range(up + 1)] for i in range(across + 1)]
    for i in range(across):
        for j in range(up):
            ring = [grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1]]
            m.face(HEART if m.full else CREEPER[0], [f.p(*q) for q in ring[:3]], f.out)
            m.face(HEART if m.full else CREEPER[2], [f.p(*q) for q in (ring[0], ring[2], ring[3])], f.out)
        a, b = grid[i][up], grid[i + 1][up]
        if over:
            back = [(b[0], b[1] + .05, o - over), (a[0], a[1] + .05, o - over)]
            m.face(CREEPER[0], [f.p(*q) for q in (a, b, *back)], UP)
            m.face(HEART, [f.p(*q) for q in (*back, (a[0], a[1] - .5, o - over), (b[0], b[1] - .5, o - over))],
                   tuple(-k for k in f.out))
    if m.full:
        area = (s1 - s0) * (high((s0 + s1) / 2) - low((s0 + s1) / 2))
        for k in range(int(leaves * area)):
            i, j = int(chance(key, k, 1) * across), min(up, int(chance(key, k, 2) * (up + 1)))
            a, b = grid[i][j], grid[i + 1][max(0, j - 1)]
            t, v = chance(key, k, 3), chance(key, k, 4)
            leaf(m, f, a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * v, max(a[2], b[2]) + .01 + .09 * chance(k, key),
                 size * (.7 + .7 * chance(k, key, 6)), k)


def leaf(m, f, s, y, o, size, k):
    """A folded leaf that hangs from its stalk and looks out and up."""
    turn = (chance(k, 3) - .5) * 1.8
    c, d = math.cos(turn), math.sin(turn)
    at = lambda u, v, w: f.p(s + u * c + v * d, y + v * c - u * d, o + w)
    top, tip, left, right = at(0, size * .5, 0), at(0, -size * .75, .05), at(-size * .62, 0, -.02), at(size * .62, 0,
                                                                                                       -.02)
    look = (f.out[0], .5, f.out[2])
    m.face(CREEPER[k % 4], [top, left, tip], look)
    m.face(CREEPER[(k + 1) % 4], [top, tip, right], look)


def thicket(m, c, y, radius, height, key):
    """Brushwood: a low dark heart in a coat of single leaves and a few shoots over it."""
    rows = [(radius * .7, 0), (radius * .82, height * .3), (radius * .62, height * .62), (.03, height * .8)]
    if not m.full:
        lathe(m, CREEPER[key % 3], c, y, [(r * 1.15, h * 1.15) for r, h in rows], 6)
        return
    lathe(m, HEART, c, y, rows, 7, key)
    for k in range(int(70 + 70 * radius * height)):
        up, a = chance(key, k), 2.4 * k + key
        r = radius * (.98 - .8 * up ** 2.2) * (.85 + .3 * chance(key, k, 1))
        d = (math.cos(a), math.sin(a))
        spot = (c[0] + d[0] * r, c[1] + d[1] * r)
        f = Side((spot[0] - d[1] * .5, spot[1] + d[0] * .5), (spot[0] + d[1] * .5, spot[1] - d[0] * .5), y)
        leaf(m, f, 0, .06 + height * .95 * up, 0, .15 + .13 * chance(key, k, 2), k)
    for k in range(4):
        a = 1.7 * k + key
        spot = (c[0] + radius * .45 * math.cos(a), c[1] + radius * .45 * math.sin(a))
        sprout(m, CREEPER[k], spot, y + height * .4, .3, height * (.6 + .25 * chance(key, k, 7)), 4, a)


def strands(m, f, s0, s1, y0, y1, o, count, key):
    """Loose shoots of the creeper with few leaves."""
    if m.full:
        for k in range(count):
            leaf(m, f, s0 + (s1 - s0) * chance(key, k), y0 + (y1 - y0) * chance(key, k, 1) ** .8,
                 o + .04 + .08 * chance(key, k, 2), .09 + .08 * chance(key, k, 3), k)
