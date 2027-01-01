"""Parts of the old brewery: a wall measured from its left end, windows with iron bars, long roofs of two slopes."""
import math

from sight_kit import DOWN, UP, Frame, Hole, lathe

BASE = 12.6                                                # the street before the brewery; heights below count from it
WALL, WALL_LOW, WALL_EAST, STRIP = 'plaster_worn__a89d8d', 'plaster_worn__aaa295', 'plaster_worn__a59d8e', 'plaster_worn__aca497'
BARE, RUBBLE, PALE = 'stone_plinth__a0967f', 'stone_rubble__858079', 'plaster_worn__b8afa0'
BRICK, BOARDS, TIMBER = 'brick_old__85594a', 'wood_planks__5f5247', 'wood_raw__4b3f35'
IRON, GLASS, PANE, DARK = 'metal_painted__3b302a', 'glass__20282b', 'glass__5d6b6c', 'plain__15130f'
TILE, SHEETS, SMOOTH, FELT = 'roof_clay_tile__7b7469', 'roof_slate__85807a', 'roof_slate__a8a49b', 'roof_slate__74757a'
BARS = {'lattice': (4, 3), 'cross': (2, 2), 'bars': (5, 6), 'tall': (3, 6)}       # panes across and up


class Wall:
    """A wall from a (left, seen from outside) to b: `s` from its left end, `y` over BASE, `o` outwards."""

    def __init__(self, a, b, grade):
        self.f = Frame(a, b)
        self.length, self.half = self.f.length, self.f.length / 2
        count = int(self.length) + 1
        self.foot = min(grade(*self.at(self.length * k / count)) for k in range(count + 1)) - 1.0 - BASE

    def at(self, s, o=0.0):
        return self.f.at(s - self.half, o)

    def p(self, s, y, o=0.0):
        return self.f.p(s - self.half, y + BASE, o)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        self.f.block(m, mat, s0 - self.half, s1 - self.half, y0 + BASE, y1 + BASE, o0, o1)

    def shape(self, m, mat, outline, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.half, y + BASE) for s, y in outline], o, deep)

    def panel(self, m, mat, s0, s1, y0, y1, windows=(), o=0.0):
        """`windows`: (middle, sill, width, height, rise of the arch, kind); kind: one of BARS, 'open' (dark),
        or the material that closes the opening."""
        mid, holes = (s0 + s1) / 2, []
        for s, y, w, h, arch, kind in windows:
            back = GLASS if kind in BARS else DARK if kind == 'open' else kind
            holes.append(Hole(s - mid, y + BASE, w, h, arch, back, .16 if '__' in kind else .42))
        round_tops = [] if m.full else [h for h in holes if h.arch]    # from afar the kit would make them pointed
        m.panel(mat, self.at(s0, o), self.at(s1, o), y0 + BASE, y1 + BASE, [h for h in holes if h not in round_tops])
        for h in round_tops:
            half, face = h.w / 2, Frame(self.at(s0, o), self.at(s1, o))
            face.shape(m, h.back, [(h.s - half, h.y), (h.s + half, h.y)] + h.top(), .04)
        for row in windows if m.full else ():
            if row[-1] in BARS:
                lattice(m, self, row, o - .3)

    def frame(self, m, s, y, w, h, mat=PALE, wide=.13):
        """A flat smooth band of plaster round an opening, with a sill."""
        if not m.full:
            return
        for s0, s1, y0, y1 in ((s - w / 2 - wide, s - w / 2, y, y + h), (s + w / 2, s + w / 2 + wide, y, y + h),
                               (s - w / 2 - wide, s + w / 2 + wide, y + h, y + h + wide)):
            self.block(m, mat, s0, s1, y0, y1, 0, .025)
        self.block(m, mat, s - w / 2 - wide - .04, s + w / 2 + wide + .04, y - .12, y, 0, .08)

    def solid(self, m, top, s0=0.0, s1=None):
        m.solid(self.at(s0, -.3), self.at(self.length if s1 is None else s1, -.3), .3, self.foot + BASE, top + BASE)


def lattice(m, wall, row, o):
    """Rusty bars before broken glass; a window with a tall arch gets a fan in it."""
    s, y, w, h, arch, kind = row
    left, fan = s - w / 2, kind == 'tall'
    top = y + h - arch - (.4 if fan else 0)

    def bar(s0, s1, y0, y1, out=.03):
        wall.block(m, IRON, s0, s1, y0, y1, o - out, o + out)
    across, up = BARS[kind]
    if fan:
        across, up = 7, 10
        bar(left, left + w, top - .05, top + .05, .06)
        bar(s - .04, s + .04, y, top, .06)
    for k in range(across + 1):
        c = left + .03 + (w - .06) * k / across
        bar(c - .02, c + .02, y, top)
    for k in range(up + (not fan)):
        c = y + .03 + (top - y - .06) * k / up
        bar(left, left + w, c - .02, c + .02, .025)
    for k in range(across * up):                           # panes that are left catch the light
        if (k * 7 + int(s * 3)) % 5 == 0:
            i, j = k % across, k // across
            s0, y0, ds, dy = left + w * i / across + .04, y + (top - y) * j / up + .04, w / across - .08, (top - y) / up - .08
            wall.shape(m, PANE, [(s0, y0), (s0 + ds, y0), (s0 + ds, y0 + dy * .8), (s0 + ds * .3, y0 + dy)], o - .06)
    if fan:
        spokes(m, wall, s, y + h - arch, arch, top, o)


def spokes(m, wall, s, y, r, low, o):
    """The fan of the great arched windows: rays out of a small half ring."""
    for k in range(9):
        a = math.pi * k / 8
        c, q = math.cos(a), math.sin(a)
        m.beam(IRON, wall.p(s + c * .34, y + q * .34 - (.3 if k in (0, 8) else .1), o), wall.p(s + c * r, y + q * r, o), .04)
    for ring in (.34, .68):
        pts = [wall.p(s + ring * math.cos(math.pi * k / 8), y + ring * math.sin(math.pi * k / 8) - .1 * (ring < .5), o)
               for k in range(9)]
        for a, b in zip(pts, pts[1:]):
            m.beam(IRON, a, b, .04)
    for side in (-1, 1):
        wall.block(m, IRON, s + side * (r - .05) - .03, s + side * (r - .05) + .03, low, y, o - .03, o + .03)


def anchor(m, wall, s, y):
    """The cast-iron plate at the end of a tie, with its bolt."""
    if m.full:
        for r, out in ((.24, .1), (.13, .16)):
            wall.shape(m, IRON, [(s + r * math.cos(k * math.pi / 6), y + r * math.sin(k * math.pi / 6)) for k in range(12)],
                       out, out + .02)
        wall.block(m, IRON, s - .2, s + .2, y - .025, y + .025, .14, .21)


class Range:
    """A long body behind a front wall: `d` metres in from the front, `s` along it.

    left, right: the edges of the roof as [(d, s), ...]; rear: the back wall [(s, d), ...] from left to right."""

    def __init__(self, front, eaves, ridge, depth, left, right, rear, fall):
        self.w, self.eaves, self.ridge, self.depth = front, eaves, ridge, depth
        self.left, self.right, self.rear, self.fall = left, right, rear, fall

    def high(self, d):
        if d < self.depth:
            return self.eaves + (self.ridge - self.eaves) * d / self.depth
        return self.ridge - self.fall * (d - self.depth)

    def p(self, s, d, lift=0.0):
        return self.w.p(s, self.high(d) + lift, -d)

    @staticmethod
    def along(rows, v):
        for (a, p), (b, q) in zip(rows, rows[1:]):
            if v <= b:
                break
        return p + (q - p) * (v - a) / (b - a)

    def s(self, t, d):
        a, b = self.along(self.left, d), self.along(self.right, d)
        return a + (b - a) * t

    def slab(self, m, mat, t0, t1, d0, d1, thick=.09, under=TIMBER):
        """A piece of roof between two shares of its length; d0 and d1 hold the depths at t0 and t1."""
        ring = [(self.s(t0, d0[0]), d0[0]), (self.s(t1, d0[1]), d0[1]), (self.s(t1, d1[1]), d1[1]), (self.s(t0, d1[0]), d1[0])]
        m.face(mat, [self.p(*q, thick) for q in ring], UP)
        m.face(under, [self.p(*q) for q in ring], DOWN)
        middle = [sum(q[k] for q in ring) / 4 for k in (0, 1)]
        for a, b in zip(ring, ring[1:] + ring[:1]):
            away = [p - q for p, q in zip(self.w.at((a[0] + b[0]) / 2, -(a[1] + b[1]) / 2), self.w.at(middle[0], -middle[1]))]
            m.face(mat, [self.p(*a), self.p(*b), self.p(*b, thick), self.p(*a, thick)], (away[0], 0, away[1]))

    def front_slope(self, m, mat, over, cuts=(0, 1)):
        for t0, t1 in zip(cuts, cuts[1:]):
            self.slab(m, mat, t0, t1, (-over, -over), (self.depth, self.depth))

    def pierced(self, m, mat, over, holes, thick=.09):
        """The front slope with ragged holes, given as rings of (s, d): it is cut into columns at every corner of a ring."""
        rings = [[(s / self.s(1, d), d) for s, d in ring] for ring in holes]
        edges = [e for ring in rings for e in zip(ring, ring[1:] + ring[:1])]
        cuts = sorted({0, 1, *(round(t, 6) for ring in rings for t, _ in ring)})
        for t0, t1 in zip(cuts, cuts[1:]):
            deep = lambda e, t: e[0][1] + (e[1][1] - e[0][1]) * (t - e[0][0]) / (e[1][0] - e[0][0])
            mid = (t0 + t1) / 2
            hit = sorted((e for e in edges if min(e[0][0], e[1][0]) < mid < max(e[0][0], e[1][0])), key=lambda e: deep(e, mid))
            rows = [(-over, -over), *((deep(e, t0), deep(e, t1)) for e in hit), (self.depth, self.depth)]
            for (a0, a1), (b0, b1) in zip(rows[::2], rows[1::2]):
                self.slab(m, mat, t0, t1, (a0, a1), (b0, b1), thick)

    def rear_slope(self, m, mat, over):
        for (s0, d0), (s1, d1) in zip(self.rear, self.rear[1:]):
            if s1 - s0 > .05:
                share = lambda s, d: (s - self.s(0, d)) / (self.s(1, d) - self.s(0, d))
                t0, t1 = max(0, share(s0, d0)), min(1, share(s1, d1))
                if t1 - t0 > .004:
                    self.slab(m, mat, t0, t1, (self.depth, self.depth), (d0 + over, d1 + over))

    def side(self, m, mat, rows, sign, foot):
        """An end wall under both slopes along `rows` of (d, s)."""
        d1 = rows[-1][0]
        stops = [0, self.depth, d1] if d1 > self.depth else [0, d1]
        out = (self.w.f.d[0] * sign, 0, self.w.f.d[1] * sign)
        for a, b in zip(stops, stops[1:]):
            m.face(mat, [self.w.p(self.along(rows, d), y, -d) for d, y in
                         ((a, foot), (b, foot), (b, self.high(b)), (a, self.high(a)))], out)

    def patch(self, m, mat, s0, s1, d0, d1, lift=.115):
        """A sheet of another colour on the slope, or a dark gap."""
        if m.full:
            m.face(mat, [self.p(s, d, lift) for s, d in ((s0, d0), (s1, d0), (s1, d1), (s0, d1))], UP)


def back_wall(m, body, a, b, grade, mat, windows=()):
    """A rear wall from a to b (left to right seen from outside) up to the slope over it."""
    wall = Wall(a, b, grade)
    f = body.w.f
    tops = [body.high(-((q[0] - f.c[0]) * f.n[0] + (q[1] - f.c[1]) * f.n[1])) for q in (a, b)]
    low = min(tops)
    wall.panel(m, mat, 0, wall.length, wall.foot, low, windows)
    if max(tops) - low > .02:
        wall.shape(m, mat, [(0, low), (wall.length, low), (0, tops[0]) if tops[0] > low else (wall.length, tops[1])], 0)
    wall.solid(m, low)
    return wall


def gable_roof(m, grade, ring, eaves, ridge, mat, windows=(), over=.35, bury=0.0, low=None):
    """A low house whose ring is a, b (its near end, inside another building), c, d (its far end); the ridge runs from
    the middle of ab, `bury` metres deeper into that building, to the middle of cd; `low`: eaves of the side
    da when they lie lower than those of bc. `windows`: {number of wall: rows}."""
    low = eaves if low is None else low
    a, b, c, d = ring
    mix = lambda p, q, t: tuple(u + (v - u) * t for u, v in zip(p, q))
    walls = [Wall(p, q, grade) for p, q in ((b, c), (c, d), (d, a))]
    for k, (w, top) in enumerate(zip(walls, (eaves, low, low))):
        w.panel(m, WALL_LOW, 0, w.length, w.foot, top, dict(windows).get(k, ()))
        w.solid(m, top)
    walls[1].shape(m, WALL_LOW, [(0, low), (walls[1].length, low), (walls[1].half, ridge), (0, eaves)], 0)
    near, far = mix(a, b, .5), mix(c, d, .5)
    long = math.dist(near, far)
    near, far = mix(near, far, -bury / long), mix(near, far, 1 + over / long)
    for w, foot, line in ((walls[0], eaves, (walls[0].at(0, over), walls[0].at(walls[0].length + over, over))),
                          (walls[2], low, (walls[2].at(walls[2].length, over), walls[2].at(-over, over)))):
        drop = (ridge - foot) * over / (math.dist(c, d) / 2)
        point = lambda q, y: (q[0], y + BASE, q[1])
        for k in range(8):                                 # the slopes are warped: the ends differ in width
            u, v = k / 8, (k + 1) / 8
            quad = [point(mix(*line, u), foot - drop), point(mix(*line, v), foot - drop),
                    point(mix(near, far, v), ridge), point(mix(near, far, u), ridge)]
            under = [(x, y - .1, z) for x, y, z in quad]
            m.face(mat, quad, UP)
            m.face(TIMBER, under, DOWN)
            m.face(mat, [quad[0], quad[1], under[1], under[0]], w.f.out)
        m.face(mat, [quad[1], quad[2], under[2], under[1]], walls[1].f.out)


def ragged(m, wall, mat, s0, s1, top, o, seed=0, low=None, drop=.55):
    """Bare masonry where the plaster fell: from the foot (or `low`) to about `top`, with an uneven edge
    whose steps stay within `drop`."""
    if m.full:
        count = max(3, round((s1 - s0) / (.45 if low is None else .24)))
        noise = lambda k: .5 + .5 * math.sin(k * 2.4 + seed) * math.cos(k * 1.1 + seed * 3)
        step = (s1 - s0) / count                           # courses end in steps, not in slopes
        high = [top - drop * noise(k) + k * 1e-3 for k in range(count)]
        ends = [(k, e) for k in range(count) for e in (.03 * (k > 0), 1 - .03 * (k < count - 1))]
        rows = [(s0 + step * (k + e), high[k]) for k, e in ends]
        base = [(s0, wall.foot), (s1, wall.foot)] if low is None else [
            (s0 + step * (k + e), low + drop * noise(k + 5)) for k, e in ends]
        wall.shape(m, mat, base + rows[::-1], o)


def ventilator(m, c, y):
    """An iron pipe with a wide flat hood on the ridge."""
    lathe(m, IRON, c, y + BASE - .5, [(.36, 0), (.33, 1.55), (.42, 1.6), (.7, 1.66), (.68, 1.76), (.1, 2.02), (.02, 2.04)], 10)


def stack(m, c, y0, y1):
    """The brick chimney: eight sides, thinner upwards, two iron hoops, a sooty head with a step."""
    red, grey = 'brick_red__96604a', 'brick_red__85705f'
    wide = lambda y: .86 - .1 * (y - y0) / (y1 - y0)
    knee = y0 + (y1 - y0) * .66
    for mat, a, b, r in ((red, y0, knee, 0), (grey, knee, y1 - .45, 0), (grey, y1 - .45, y1 - .1, .1), (grey, y1 - .1, y1, .04)):
        rows = [(wide(a) + r, a), (wide(b) + r, b)]
        turn = lambda k: math.pi * (k + .1) / 4
        corner = lambda q, h, k: (c[0] + q * math.cos(turn(k)), h + BASE, c[1] + q * math.sin(turn(k)))
        for k in range(8):
            mid = math.pi * (k + .6) / 4
            m.face(mat, [corner(*rows[0], k), corner(*rows[0], k + 1), corner(*rows[1], k + 1), corner(*rows[1], k)],
                   (math.cos(mid), 0, math.sin(mid)))
        ring = [corner(*rows[1], k) for k in range(8)]
        m.face(DARK if b == y1 else mat, ring, UP)
        if r:
            m.face(mat, [corner(*rows[0], k) for k in range(8)], DOWN)
    for y in (y0 + (y1 - y0) * .32, knee) if m.full else ():
        lathe(m, IRON, c, y + BASE, [(wide(y) - .02, 0), (wide(y) + .03, .01), (wide(y) + .03, .09), (wide(y) - .02, .1)], 8,
              math.pi / 40)
