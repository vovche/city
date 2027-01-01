"""Parts of the old power station: a wall measured from its left end, windows with bars, boxes with a parapet."""
import math

from sight_kit import DOWN, UP, Frame, Hole

DOOR = 5.5                                                 # the level of the door on the map; heights below count from it
HALL, FRONT = 'stone_plinth__b9b5aa', 'stone_plinth__aaa69a'
MORTAR, COURSE, BLOCK = 'plain__7d786c', .29, .58           # the joints, height and length of a block
WHITE, VENT = 'plaster_worn__e4e2dc', 'roof_tin__4d6b52'
PLASTER, SLAB = 'plaster_worn__a19e96', 'plaster_worn__8f8c85'
GLASS, FRAME, RED = 'glass__2a3238', 'plain__dfe0dc', 'metal_painted__7a4030'
BOARDS, PIPE, RUST = 'wood_planks__5d5750', 'metal_painted__7d8c96', 'metal_painted__6e4433'
TIN, GREEN, FELT, SOOT = 'roof_tin__a3adb3', 'roof_tin__62735e', 'plain__45474a', 'metal_painted__2a2927'

# Kinds of windows: colour of the bars, heights of the cross bars and the uprights of each tier, as shares.
KINDS = {
    'cross': (FRAME, (.55,), ((.5,), (.5,))),
    'six': (FRAME, (.36, .7), ((.5,), (.5,), (.5,))),
    'three': (FRAME, (), ((.34, .66),)),
    'tee': (FRAME, (.58,), ((.32, .68), (.5,))),
    'door': (FRAME, (), ((.34, .66),)),
}
BACKS = {'boards': BOARDS, 'slats': SOOT}


class Wall:
    """A wall from a (left, seen from outside) to b: `s` from its left end, `y` over the door."""

    def __init__(self, a, b, grade):
        self.f = Frame(a, b)
        self.length, self.half = self.f.length, self.f.length / 2
        count = int(self.length) + 1
        self.foot = min(grade(*self.at(self.length * k / count, .3)) for k in range(count + 1)) - 1.2 - DOOR

    def at(self, s, o=0.0):
        return self.f.at(s - self.half, o)

    def p(self, s, y, o=0.0):
        return self.f.p(s - self.half, y + DOOR, o)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        self.f.block(m, mat, s0 - self.half, s1 - self.half, y0 + DOOR, y1 + DOOR, o0, o1)

    def shape(self, m, mat, outline, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.half, y + DOOR) for s, y in outline], o, deep)

    def panel(self, m, mat, s0, s1, y0, y1, windows=(), o=0.0, deep=.2):
        """`windows`: (middle, sill, width, height, kind); kind 'tall', 'slats', 'boards' or one of KINDS."""
        mid, holes = (s0 + s1) / 2, []
        for s, y, w, h, kind in windows:
            holes.append(Hole(s - mid, y + DOOR, w, h, 0, BACKS.get(kind, GLASS), deep))
        m.panel(mat, self.at(s0, o), self.at(s1, o), y0 + DOOR, y1 + DOOR, holes)
        for row in windows if m.full else ():
            bars(m, self, row, o - deep)
        if m.full and mat in (HALL, FRONT):
            self.joints(m, s0, s1, y0, y1, windows, o + .008)

    def joints(self, m, s0, s1, y0, y1, windows, o):
        """The mortar between courses of rough blocks (power/05-07), left out over the windows and under the ground."""
        quad = lambda a, b, c, d: m.face(MORTAR, [self.p(a, c, o), self.p(b, c, o), self.p(b, d, o), self.p(a, d, o)],
                                         (self.f.n[0], 0, self.f.n[1]))
        for row in range(math.ceil((y0 + .75) / COURSE), int((y1 - .02) / COURSE) + 1):
            y, gaps = row * COURSE, [(s0, s0)]
            gaps += sorted((s - w / 2, s + w / 2) for s, low, w, h, _ in windows if low - .02 < y + COURSE and y < low + h + .02)
            clear = [(a[1], b[0]) for a, b in zip(gaps, gaps[1:] + [(s1, s1)]) if b[0] - a[1] > .05]
            solid = [(s0, s1)] if not any(low - .02 < y < low + h + .02 for _, low, _, h, _ in windows) else clear
            for a, b in solid:
                n = math.ceil((b - a) / 3)                 # a longer strip is thrown out as a sliver
                for k in range(n):
                    quad(a + (b - a) * k / n, a + (b - a) * (k + 1) / n, y - .009, y + .009)
            for a, b in clear if y + COURSE < y1 else ():
                first = math.ceil((a + .1) / BLOCK - row % 2 / 2)
                for k in range(first, int((b - .1) / BLOCK - row % 2 / 2) + 1):
                    s = (k + row % 2 / 2 + .09 * math.sin(k * 7.3 + row * 2.9)) * BLOCK
                    if a + .06 < s < b - .06:
                        quad(s - .008, s + .008, y + .009, y + COURSE - .009)

    def porthole(self, m, s, y, r):
        """A small round window with a ring of concrete."""
        rim = lambda q: [(s + q * math.cos(math.pi * k / 8), y + q * math.sin(math.pi * k / 8)) for k in range(16)]
        self.shape(m, SLAB, rim(r + .13), .05, .1)
        self.shape(m, GLASS, rim(r), .065)

    def solid(self, m, s0, s1, y1):
        m.solid(self.at(s0, -.3), self.at(s1, -.3), .3, self.foot + DOOR, y1 + DOOR)

    def pipe(self, m, s, y1, wide=.07, mat=PIPE):
        """A square downpipe, `wide` to either side, held by clamps."""
        if m.full:
            self.block(m, mat, s - wide, s + wide, self.foot + .9, y1, .05, .05 + 2 * wide)
            for y in range(int(self.foot) + 3, int(y1), 3):
                self.block(m, mat, s - wide - .025, s + wide + .025, y, y + .06, -.02, .075 + 2 * wide)


def bars(m, wall, row, o):
    """Frame, cross bars and uprights standing before the glass."""
    s, y, w, h, kind = row
    if kind == 'boards':
        return
    if kind == 'slats':
        for k in range(int(h / .28)):
            wall.block(m, FELT, s - w / 2, s + w / 2, y + .1 + k * .28, y + .19 + k * .28, o + .015, o + .14)
        return
    if kind == 'tall':
        tall_bars(m, wall, row, o)
        return
    mat, cross, tiers = KINDS[kind]
    left, t = s - w / 2, .07

    def bar(s0, s1, y0, y1, out=.08):
        wall.block(m, mat, s0, s1, y0, y1, o + .015, o + out)
    levels = [0, *cross, 1]
    for s0 in (left, left + w - t):
        bar(s0, s0 + t, y, y + h)
    for y0 in (y, y + h - t, *(y + h * c - t / 2 for c in cross)):
        bar(left + t, left + w - t, y0, y0 + t)
    for (low, high), uprights in zip(zip(levels, levels[1:]), tiers):
        for u in uprights:
            bar(left + w * u - t / 2, left + w * u + t / 2, y + h * low + t / 2, y + h * high - t / 2, .075)
    if kind == 'door':
        bar(left + t, left + w - t, y + t, y + h * .38, .06)


def tall_bars(m, wall, row, o):
    """Rust-red steel frame of the hall: four lights in three tiers, thin bars between small panes."""
    s, y, w, h, _ = row
    left, t = s - w / 2, .1

    def bar(s0, s1, y0, y1, out):
        wall.block(m, RED, s0, s1, y0, y1, o + .015, o + out)
    ups, tiers = (0, .22, .5, .78, 1), (0, .29, .7, 1)
    for u in ups:
        c = left + t / 2 + (w - t) * u
        bar(c - t / 2, c + t / 2, y, y + h, .12)
    for v in tiers:
        c = y + t / 2 + (h - t) * v
        bar(left, left + w, c - t / 2, c + t / 2, .105)
    for a, b in zip(ups, ups[1:]):
        c = left + w * (a + b) / 2
        bar(c - .015, c + .015, y + t, y + h - t, .05)
    for (a, b), rows in zip(zip(tiers, tiers[1:]), (2, 3, 2)):
        for k in range(1, rows):
            c = y + h * (a + (b - a) * k / rows)
            bar(left + t, left + w - t, c - .015, c + .015, .045)


def parapet(m, corners, roof, top, stone, thick=.35):
    """The inner faces and the coping of a parapet over a flat roof; `corners` run round the outer edge."""
    ring = list(corners)
    inner = []
    for k, p in enumerate(ring):
        f, g = Frame(ring[k - 1], p), Frame(p, ring[(k + 1) % len(ring)])
        inner.append((p[0] - (f.n[0] + g.n[0]) * thick, p[1] - (f.n[1] + g.n[1]) * thick))
    for k, a in enumerate(ring):
        j = (k + 1) % len(ring)
        b, a1, b1 = ring[j], inner[k], inner[j]
        m.panel(stone, b1, a1, roof + DOOR, top + DOOR)
        m.face(SLAB, [(q[0], top + DOOR, q[1]) for q in (a, b, b1, a1)], UP)
    m.lid(FELT, inner, roof + DOOR)


def sheet(m, wall, mat, low, high, thick, pieces=6):
    """A roof slope between its eaves `low` and its upper edge `high`, each two points (s, y, o) from near to far."""
    mix = lambda edge, t: tuple(a + (b - a) * t for a, b in zip(*edge))
    p = lambda q, drop=0.0: wall.p(q[0], q[1] - drop, q[2])
    out = wall.f.out
    side = tuple(k * (1 if high[0][0] > low[0][0] else -1) for k in (wall.f.d[0], 0, wall.f.d[1]))
    for k in range(pieces):
        a, b, c, d = mix(low, k / pieces), mix(low, (k + 1) / pieces), mix(high, (k + 1) / pieces), mix(high, k / pieces)
        m.face(mat, [p(q) for q in (a, b, c, d)], UP)
        m.face(mat, [p(q, thick) for q in (a, b, c, d)], DOWN)
        for u, v, sign in ((a, b, -1), (c, d, 1)):
            m.face(mat, [p(u), p(v), p(v, thick), p(u, thick)], tuple(sign * n for n in side))
    for k, sign in ((0, 1), (1, -1)):
        u, v = low[k], high[k]
        m.face(mat, [p(u), p(v), p(v, thick), p(u, thick)], tuple(sign * n for n in out))


def ventilator(m, wall, s, o, y0, y1):
    """A square green ventilator with a flat pyramid of a cap."""
    wall.block(m, VENT, s - .36, s + .36, y0, y1 - .16, o - .36, o + .36)
    wall.block(m, VENT, s - .44, s + .44, y1 - .16, y1 - .08, o - .44, o + .44)
    rim = [(s - .44, o - .44), (s + .44, o - .44), (s + .44, o + .44), (s - .44, o + .44)]
    for (s0, o0), (s1, o1) in zip(rim, rim[1:] + rim[:1]):
        m.face('roof_tin__a9b3a6', [wall.p(s0, y1 - .08, o0), wall.p(s1, y1 - .08, o1), wall.p(s, y1 + .06, o)], UP)


def turned(m, mat, c, y, rows, sides):
    """A turned body whose profile (radius, height) may also go down: hollow tops and rims, smooth round the axis."""
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        rise, run = (n / math.hypot(h1 - h0, r1 - r0) for n in (h1 - h0, r0 - r1))
        normal = lambda t: (math.cos(t) * rise, run, math.sin(t) * rise)
        for k in range(sides):
            a, b = (2 * math.pi * j / sides for j in (k, k + 1))
            pts = [(c[0] + math.cos(t) * r, y + h, c[1] + math.sin(t) * r)
                   for t, r, h in ((a, r0, h0), (b, r0, h0), (b, r1, h1), (a, r1, h1))]
            m.face(mat, pts, normal((a + b) / 2), normals=[normal(t) for t in (a, b, b, a)])


def vanes(m, c, y0, y1, r0, r1, count, turn, thick=.03, wide=.2):
    """Slanting blades from the radius r0 at the height y0 to r1 at y1."""
    for k in range(count):
        a = 2 * math.pi * k / count
        lo, hi = ((c[0] + math.cos(t) * r, y, c[1] + math.sin(t) * r) for t, r, y in ((a, r0, y0), (a + turn, r1, y1)))
        m.beam(RUST, lo, hi, thick, wide)


def runner(m, c, y):
    """The small wheel: a skirt, a cone of blades that widens to the ground, a double rim and the stub of the shaft."""
    turned(m, RUST, c, y, [(.5, 0), (.52, .03), (.52, .2), (.45, .24), (.37, .3), (.31, .66), (.4, .67), (.41, .71),
                           (.39, .73), (.41, .75), (.41, .8), (.36, .82), (.33, .79), (.2, .8), (.18, .86), (.1, .87), (.1, 1.1),
                           (.02, 1.11)], 20)
    vanes(m, c, y + .22, y + .7, .43, .34, 14, .3, .05)


def guide_ring(m, c, y):
    """The guide wheel: a broad flat plate on blocks, on it a disc with a circle of upright vanes with pins, open inside."""
    for k in range(3):
        a = 2.1 * k + .4
        m.box('wood_raw__5b4838', (c[0] + math.cos(a) * .85, c[1] + math.sin(a) * .85), (1.0, 0.0), .12, .1, y - .1, y + .16)
    pale = 'metal_painted__86766a'
    turned(m, pale, c, y + .15, [(.75, 0), (1.12, .01), (1.15, .04), (1.15, .1), (1.12, .12), (.78, .12), (.77, .03),
                           (.02, .02)], 28)
    turned(m, RUST, c, y + .2, [(.62, 0), (.71, .03), (.72, .14), (.68, .18), (.3, .19), (.29, .27), (.23, .28), (.22, .2),
                           (.13, .2), (.12, .42), (.02, .43)], 24)
    for k in range(13):
        a = 2 * math.pi * k / 13
        at, along = (c[0] + math.cos(a) * .52, c[1] + math.sin(a) * .52), (math.cos(a + .75), math.sin(a + .75))
        m.box(RUST, at, along, .13, .035, y + .36, y + .68)
        m.box(RUST, at, along, .03, .025, y + .67, y + .78)


def drum(m, c, y):
    """The great wheel: a broad ring on the ground, a nearly upright drum of blades, a wide rim with a dished top."""
    turned(m, RUST, c, y, [(1.15, 0), (1.2, .04), (1.2, .16), (1.16, .2), (.98, .2), (.96, .12), (.72, .11), (.74, .2), (.8, .74),
                           (.88, .75), (.89, .84), (.84, .86), (.8, .82), (.3, .77), (.26, .8), (.2, .93), (.02, .94)], 28)
    vanes(m, c, y + .13, y + .76, .77, .83, 18, .22, .045, .16)
