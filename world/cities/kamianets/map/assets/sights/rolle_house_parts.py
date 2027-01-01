"""Parts of the Rolle house: a wall counted from its left end, windows, the balcony, the gate, chimneys, pipes, paving.

Heights are metres over the zero of rolle_house.py. Colours: the photographs were taken under a dark sky, so the paints are
scaled by the white window frames beside them.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, sprout

UPPER, LOWER = 'plaster_worn__d3c9b2', 'plaster_worn__c9bca0'
CREAM, DIM, TRIM, WHITE = 'plaster_worn__cdc3ad', 'plaster_worn__a39a88', 'plaster_worn__d9d2c2', 'plaster_worn__e6e3dc'
DAMP, SOOT = 'plaster_worn__908a80', 'plaster_worn__6b655c'
STONE, SILT, PLASTIC = 'stone_plinth__8d8678', 'stone_plinth__6f6259', 'plain__e9eae8'
WINE, BROWN, RUST = 'wood_planks__6e3428', 'wood_planks__3c2521', 'metal_painted__4e2d27'
SHEET = 'metal_painted__35231f'
BOARD, IRON, YELLOW = 'wood_planks__452f20', 'metal_painted__1f2022', 'metal_painted__b98d2a'
TIN, ZINC, GLASS, CURTAIN = 'roof_tin__5f6663', 'roof_tin__a9adae', 'glass__333b40', 'glass__6d7678'
DARK, GRASS = 'plain__15130f', ('plain__4f6630', 'plain__5d7038', 'plain__6d7a42')


class Wall:
    """A Frame counted from its left end, heights over the zero `y`; `foot` is where its walls begin."""

    def __init__(self, a, b, y, foot):
        self.f, self.y, self.foot = Frame(a, b), y, foot
        self.length = self.f.length

    def at(self, s, o=0.0):
        return self.f.at(s - self.length / 2, o)

    def p(self, s, y, o=0.0):
        return self.f.p(s - self.length / 2, self.y + y, o)

    def hole(self, s, y, w, h, **more):
        return Hole(s, self.y + y, w, h, **more)

    def archway(self, m, s, wide, crown, arch, deep):
        """The opening of a gateway for `panel`; from afar a dark arch on the unbroken wall."""
        hole = self.hole(s, self.foot, wide, crown - self.foot, arch=arch, back='open', deep=deep)
        if m.full:
            return [hole]
        self.shape(m, DARK, [(s - wide / 2, self.foot), (s + wide / 2, self.foot),
                             *((q, y - self.y) for q, y in hole.top())], .04)
        return []

    def panel(self, m, mat, s0, s1, y0, y1, holes=()):
        for h in holes:
            h.s -= (s0 + s1) / 2
        m.panel(mat, self.at(s0), self.at(s1), self.y + y0, self.y + y1, holes)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        half = self.length / 2
        self.f.block(m, mat, s0 - half, s1 - half, self.y + y0, self.y + y1, o0, o1)

    def shape(self, m, mat, outline, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.length / 2, self.y + y) for s, y in outline], o, deep)

    def tube(self, m, mat, points, width):
        for a, b in zip(points, points[1:]) if m.full else ():
            m.beam(mat, self.p(*a), self.p(*b), width)

    def moulding(self, m, mat, profile):
        """A profile [(metres out, height), ...] drawn along the whole wall, its ends closed."""
        for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
            n = self.f.out
            m.face(mat, [self.p(0, y0, o0), self.p(self.length, y0, o0), self.p(self.length, y1, o1), self.p(0, y1, o1)],
                   (n[0] * (y1 - y0), o0 - o1, n[2] * (y1 - y0)))
        for s, sign in ((0, -1), (self.length, 1)):
            for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
                m.face(mat, [self.p(s, y0, 0), self.p(s, y0, o0), self.p(s, y1, o1), self.p(s, y1, 0)],
                       (self.f.d[0] * sign, 0, self.f.d[1] * sign))

    def solid(self, m, s0, s1, top):
        m.solid(self.at(s0, -.3), self.at(s1, -.3), .3, self.y + self.foot, self.y + top)


def sheet(m, mat, pts, thick):
    """A slab of tin through four points, `thick` metres downwards."""
    low = [(x, y - thick, z) for x, y, z in pts]
    m.face(mat, pts, UP)
    m.face(mat, low, DOWN)
    c = [sum(p[k] for p in pts) / 4 for k in range(3)]
    for i in range(4):
        j = (i + 1) % 4
        m.face(mat, [low[i], low[j], pts[j], pts[i]], ((pts[i][0] + pts[j][0]) / 2 - c[0], 0, (pts[i][2] + pts[j][2]) / 2 - c[2]))


# --- windows ---
def opening(m, f, s, y, w, h, kind, paint):
    """A window or a door: its frame and bars are drawn at once, the hole goes to the wall.
    old: two casements with a small pane; tee: two leaves under a light; single: one leaf; three: three side by side."""
    deep, left, right, top = .2, s - w / 2, s + w / 2, y + h
    if kind == 'door':
        if m.full:
            f.block(m, paint, s - .02, s + .02, y, top, -.19, -.12)
            for y0, y1 in ((.15, .95), (1.1, 1.95)):
                for a in (left + .1, s + .08):
                    f.block(m, paint, a, a + w / 2 - .18, y + y0, y + y1, -.19, -.15)
        return f.hole(s, y, w, h, back=paint, deep=deep)
    if m.full:
        bar = lambda s0, s1, y0, y1, o=-.11: f.block(m, paint, s0, s1, y0, y1, -.19, o)
        rail = y + h * (.62 if kind == 'old' else .7)
        for s0, s1, y0, y1 in ((left, left + .07, y, top), (right - .07, right, y, top), (left + .07, right - .07, y, y + .08),
                               (left + .07, right - .07, top - .07, top)):
            bar(s0, s1, y0, y1)
        if kind != 'three':
            bar(left + .07, right - .07, rail - .045, rail + .045, -.1)
        if kind == 'old':
            bar(s - .045, s + .045, y + .08, top - .07, -.09)
            bar(left + .07, s - .045, rail - .37, rail - .3, -.1)
            bar(s + .045, right - .07, rail - .35, rail - .32, -.13)
            for a in (left + .07, s - .075):               # the small pane has a frame of its own
                bar(a, a + .03, rail - .3, rail - .045, -.105)
            for y0, y1 in ((y + .08, rail - .045), (rail + .045, top - .07)):
                for a in (left + .07, s - .063, s + .045, right - .088):
                    f.block(m, WHITE, a, a + .018, y0, y1, -.19, -.15)
        if kind == 'tee':
            bar(s - .05, s + .05, y + .08, rail - .045)
        for k in (-1, 1) if kind == 'three' else ():
            bar(s + k * w / 6 - .05, s + k * w / 6 + .05, y + .08, top - .07)
    elif h > 1:                                            # from afar the glass lies on the wall, under a cross of bars
        uprights = {'three': (s - w / 6, s + w / 6), 'single': ()}.get(kind, (s,))
        for a in uprights:
            f.block(m, paint, a - .05, a + .05, y, y + h * (1 if kind == 'three' else .7), -.05, .06)
        if kind != 'three':
            f.block(m, paint, left, right, y + h * .66, y + h * .74, -.05, .07)
    return f.hole(s, y, w, h, back=GLASS, deep=deep)


def surround(m, f, paint, s, y, w, h):
    """The flat band round a window upstairs, a small cornice over it and a moulded sill."""
    left, right, top = s - w / 2 - .02, s + w / 2 + .02, y + h
    for k in (-1, 1):
        f.block(m, paint, *sorted((s + k * (w / 2 + .02), s + k * (w / 2 + .22))), y - .02, top + .02, -.05, .05)
        if m.full:
            f.block(m, paint, *sorted((s + k * (w / 2 + .17), s + k * (w / 2 + .25))), y - .02, top + .16, -.05, .08)
    f.block(m, paint, left - .2, right + .2, top + .02, top + .18, -.05, .05)
    if m.full:
        f.block(m, paint, left - .27, right + .27, top + .18, top + .24, -.05, .11)
        f.block(m, paint, left - .32, right + .32, top + .24, top + .29, -.05, .16)
        f.block(m, paint, left - .25, right + .25, y - .17, y - .1, -.05, .08)
    f.block(m, paint, left - .3, right + .3, y - .1, y - .02, -.05, .13)


# --- the gate ---
def gate(m, f, grade, middle, wide):
    """Two iron leaves behind the arch, sheet metal below and bars above that follow the arch. The right one stands open."""
    half, o = wide / 2, -.75
    low = grade(*f.at(middle, o)) - f.y + .08
    leaf(m, f.p(middle - half, low, o), f.p(middle - .02, low, o), 2.55, 2.95)
    leaf(m, f.p(middle + half + .02, low, o), f.p(middle + half - .06, low, o - half + .02), 2.55, 2.95)
    m.solid(f.at(middle - half, o), f.at(middle, o), .06, f.y + low - .3, f.y + low + 2.9)


def leaf(m, hinge, end, side, middle):
    """One leaf from its hinge to its free edge."""
    length = math.dist(hinge, end)
    at = lambda t, y: (hinge[0] + (end[0] - hinge[0]) * t, hinge[1] + y, hinge[2] + (end[2] - hinge[2]) * t)
    top = lambda t: side + (middle - side) * math.sin(math.pi / 2 * t)
    d = ((end[0] - hinge[0]) / length, (end[2] - hinge[2]) / length)
    c = at(.5, 0)
    m.box(SHEET, (c[0], c[2]), d, length / 2, .012, c[1] + .04, c[1] + 1.05, bottom=True)
    for t in (0, 1):
        m.beam(IRON, at(t, 0), at(t, top(t)), .06)
    for y in (.04, 1.07, 2.1):
        m.beam(IRON, at(0, y), at(1, y), .045)
    for k in range(1, 9):
        m.beam(IRON, at(k / 9, 1.07), at(k / 9, top(k / 9) + .1), .022)
    for k in range(6):
        for drop in (0, .22):
            m.beam(IRON, at(k / 6, top(k / 6) - drop), at((k + 1) / 6, top((k + 1) / 6) - drop), .035)


# --- on the front and before it ---
def gas_pipe(m, f):
    """Yellow: up beside the third window, along over the windows, down to the gateway."""
    f.tube(m, YELLOW, [(7.85, .35, .16), (7.85, 3.4, .16), (17.0, 3.4, .16), (17.0, 3.05, .16), (17.0, 3.05, 0)], .055)
    f.tube(m, YELLOW, [(8.75, 3.4, .16), (8.75, 3.22, .16), (8.75, 3.22, 0)], .035)
    f.block(m, YELLOW, 7.79, 7.91, 2.05, 2.25, .1, .22)
    f.block(m, IRON, 7.79, 7.91, .0, .42, .1, .22)


def damp(m, f):
    """Grey patches where the paint has gone from the foot of the wall, with ragged edges."""
    def ragged(outline):
        out = []
        for i, ((s0, y0), (s1, y1)) in enumerate(zip(outline, outline[1:] + outline[:1])):
            for k in range(4):
                shift = .035 * math.sin(7.3 * i + 2.6 * k + 5 * s0) if k and max(y0, y1) > .5 else 0
                out.append((s0 + (s1 - s0) * k / 4 + shift * .4, y0 + (y1 - y0) * k / 4 + shift))
        return out
    for mat, o, outline in (
            (DAMP, .02, [(.6, .95), (1.4, .9), (2.5, .86), (3.2, .7), (4.8, .72), (5.5, .9), (5.55, 1.48), (4.85, 1.54),
                         (4.75, 1.33), (3.55, 1.33), (3.5, 1.85), (3.15, 1.93), (2.74, 1.8), (2.62, 1.33), (1.4, 1.33),
                         (1.35, 1.6), (1.05, 1.66), (.72, 1.5)]),
            (SOOT, .045, [(.4, .3), (6.4, .3), (6.0, .56), (4.7, .62), (3.3, .71), (1.8, .82), (.9, .78), (.5, .62)]),
            (SOOT, .045, [(7.1, .3), (10.7, .3), (10.1, .47), (9.0, .66), (8.3, .58), (7.9, .74), (7.4, .66)]),
            (DAMP, .02, [(5.75, 1.25), (6.1, .8), (6.85, .78), (7.1, 1.14), (6.6, 1.0), (6.3, 1.1)]),
            (DAMP, .02, [(8.5, .8), (8.8, .78), (8.85, 1.02), (8.6, 1.06)]),
            (DAMP, .02, [(9.5, .74), (10.05, .68), (10.55, .82), (10.3, 1.04), (9.95, 1.24), (9.72, 1.0)]),
            (DAMP, .02, [(15.05, .78), (15.5, .84), (15.68, 1.14), (15.3, 1.0)]),
            (DAMP, .02, [(16.1, .66), (16.95, .62), (16.95, .98), (16.5, 1.02)])):
        f.shape(m, mat, ragged(outline), o)


def cellar_hatch(m, f):
    """The low box over a cellar window at the foot of the wall, under a bent sheet of tin."""
    f.block(m, SILT, 4.0, 4.78, -.5, .4, 0, .75)
    for s0 in (3.82, 4.96):                                # both halves of the tin fall forwards from the wall
        sheet(m, TIN, [f.p(s0, .45, .02), f.p(s0, .4, .95), f.p(4.39, .57, 1.02), f.p(4.39, .8, .02)], .02)
    f.shape(m, SOOT, [(4.0, .36), (4.78, .36), (4.39, .52)], .8)


def strip(m, f, grade, mat, s0, s1, o0, o1, across, lift=.03):
    """A thin floor laid on the terrain in `across` pieces along the wall and away from it."""
    at = lambda s, o: (f.at(s, o)[0], grade(*f.at(s, o)) + lift, f.at(s, o)[1])
    for k in range(across[0]):
        for j in range(across[1]):
            a, b = (s0 + (s1 - s0) * q / across[0] for q in (k, k + 1))
            c, d = (o0 + (o1 - o0) * q / across[1] for q in (j, j + 1))
            m.face(mat, [at(a, c), at(b, c), at(b, d)], UP)
            m.face(mat, [at(a, c), at(b, d), at(a, d)], UP)


def paving(m, f, grade, middle):
    """Flags along the wall and setts through the gateway."""
    strip(m, f, grade, 'floor_limestone_slab__8f8b80', 0, 9.2, .1, .8, (10, 1))
    strip(m, f, grade, 'floor_limestone_slab__8f8b80', 9.2, f.length, .1, 1.7, (12, 2))
    strip(m, f, grade, 'floor_cobble_setts__7c7a76', middle - 1.42, middle + 1.42, -10.9, .1, (2, 6))


def grass(m, f, grade):
    """A thick green strip before the southern half, single tufts on to the gateway; the street begins 3.1 m from the wall."""
    strip(m, f, grade, 'green_lawn', -.4, 9.2, .8, 2.7, (10, 2) if m.full else (5, 1), .05)
    if not m.full:
        return
    spots = [(-.3 + 9.4 * (k * .75488 % 1), .8 + 1.85 * (k * .56984 % 1), 1) for k in range(520)]
    for s, o, count in ((9.8, 1.9, 16), (11.3, 2.1, 22), (12.4, 2.2, 14), (14.2, 2.2, 9), (16.4, 1.9, 18), (19.4, 1.6, 7)):
        spots += [(s + .55 * math.sqrt(k / count) * math.cos(2.4 * k), o + .3 * math.sqrt(k / count) * math.sin(2.4 * k), .8)
                  for k in range(count)]
    for k, (s, o, size) in enumerate(spots):
        c = f.at(s, o)
        if not (3.7 < s < 5.1 and o < 1.1):
            sprout(m, GRASS[k % 3], c, grade(*c) + .02, (.08 + .035 * (k % 3)) * size, (.16 + .055 * (k % 5)) * size, 6, k)
