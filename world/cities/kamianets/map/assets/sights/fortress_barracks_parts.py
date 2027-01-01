"""Parts of the fortress barracks: facades in bands of colour, a leaning foot, windows, mouldings.

Heights in this file are metres over FLOOR, the level of the two courts and of the passage. Points are (x, z).
A facade runs from a to b, the left and the right end seen from outside.
"""
import math
import random

from sight_kit import DOWN, UP, Frame, Hole

FLOOR = 26.0
HIGH = 12.4                                               # eaves of the pavilions
STRING, UPPER = 3.85, 7.8                                 # tops of the string courses over the ground and first storeys
LEAN = .09                                                # of the canyon walls under the first string course

STONE, FOOT = 'stone_rubble__a89f8a', 'stone_rubble__9d9480'
OCHRE, OCHRE_LOW, OCHRE_GREY = 'plaster_worn__d8bd8a', 'plaster_worn__cbb78f', 'plaster_worn__cbb98f'
PALE, BLIND = 'stone_plinth__c2b9a3', 'plaster_worn__b3aa95'
SLATE, TIN, RUST = 'roof_slate__8b887f', 'roof_tin__7a4f43', 'roof_tin__8a5a45'
BRICK, DARK, GLASS = 'brick_red__a5674f', 'plain__15130f', 'glass__4a5558'
SASH, BOARDS, IRON = 'wood_raw__5a3a2e', 'wood_planks__6b3a2e', 'metal_painted__3a3330'
VAULT, GREY = 'plaster_worn__8f8674', 'wood_planks__7d7468'
PATCHY, STACK = 'plaster_worn__bfb8a6', 'brick_old__8c7e6e'     # the west end of the cross range (04), grey chimneys (05, 06)

# Rows of windows: sill, width, height. T, U, G, B: second and first floor, ground floor, basement; H: U of the west end (04).
ROWS = {'T': (8.65, 1.0, 1.85), 'U': (4.65, 1.0, 2.0), 'H': (5.3, 1.0, 1.8), 'G': (.7, 1.0, 1.85), 'B': (-3.3, 1.0, 1.9)}
DOOR = (.12, 1.3, 2.45)


def meet(p, q, r, s):
    """Where the line through p and q meets the line through r and s."""
    d, e = (q[0] - p[0], q[1] - p[1]), (s[0] - r[0], s[1] - r[1])
    t = ((r[0] - p[0]) * e[1] - (r[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0])
    return p[0] + d[0] * t, p[1] + d[1] * t


def even(n, length, margin):
    """n places along a wall, `margin` metres clear at both ends."""
    return [0.0] if n == 1 else [-length / 2 + margin + (length - 2 * margin) * k / (n - 1) for k in range(n)]


class Facade:
    """One wall: `bands` [(top, material), ...] from the ground upwards; under STRING it may lean outwards."""

    def __init__(self, m, grade, a, b, bands, lean=0.0, base=None, solid=True):
        self.m, self.f, self.lean, self.grade = m, Frame(a, b), lean, grade
        self.h = self.f.length / 2
        spots = [self.f.at(self.f.length * (k / 8 - .5), .5) for k in range(9)]
        self.base = min(grade(*p) for p in spots) - FLOOR - 1.0 if base is None else base
        self.bands, self.holes = [b for b in bands if b[0] > self.base], []
        if solid:
            push = lean * (STRING - self.base) / 2
            m.solid(self.f.at(-self.h, push - .3), self.f.at(self.h, push - .3), .4 + push / 2,
                    FLOOR + self.base, FLOOR + bands[-1][0])

    def off(self, y):
        return self.lean * max(0.0, STRING - y)

    def at(self, s, y, o=0.0):
        return self.f.p(s, FLOOR + y, o + self.off(y))

    def row(self, key, places, states):
        """A row of windows, one letter each: see `add`; '-' leaves the place empty."""
        for s, state in zip(places, states):
            if state != '-':
                self.add(s, *(DOOR if state == 'd' else ROWS[key]), state)
        return self

    def add(self, s, y, w, h, state='e'):
        """e empty, g glazed, b walled up, s boarded, r barred, d door. Nothing where the ground is higher."""
        if y > self.grade(*self.f.at(s, .6)) - FLOOR + (-.5 if state == 'd' else .2):
            self.holes.append((s, y, w, h, state))
        return self

    def build(self):
        low = self.base
        for top, mat in self.bands:
            n = self.f.n
            a0, b0, a1, b1 = (self.f.at(s, self.off(y)) for y in (low, top) for s in (-self.h, self.h))
            back = {'b': BLIND, 's': BOARDS, 'd': BOARDS}
            holes = [Hole(s, FLOOR + y, w, h, back=back.get(state, 'dark'),
                          deep=.14 if state in 'bs' else .3 if state == 'd' else .55)
                     for s, y, w, h, state in self.holes if low <= y < top]
            leans = abs(self.off(low) - self.off(top)) > 1e-6
            self.m.panel(mat, a0, b0, FLOOR + low, FLOOR + top, holes, a1 if leans else None, b1 if leans else None)
            low = top
        for k, hole in enumerate(self.holes):
            self.surround(*hole)
            if self.m.full:
                self.sash(k, *hole)
        return self

    def surround(self, s, y, w, h, state):
        """The flat pale frame round every opening, .2 wide."""
        g, o, out = .2, .04, self.f.out
        if not self.m.full:
            loop = [(s - w / 2 - g, y - g), (s + w / 2 + g, y - g), (s + w / 2 + g, y + h + g), (s - w / 2 - g, y + h + g)]
            self.m.face(PALE, [self.at(*p, .02) for p in loop], out)
            return
        inner = [(s - w / 2, y), (s + w / 2, y), (s + w / 2, y + h), (s - w / 2, y + h)]
        outer = [(s - w / 2 - g, y - g), (s + w / 2 + g, y - g), (s + w / 2 + g, y + h + g), (s - w / 2 - g, y + h + g)]
        for k, side in enumerate(((0, -1), (1, 0), (0, 1), (-1, 0))):
            j, d = (k + 1) % 4, self.f.d
            turn = (d[0] * side[0], side[1], d[1] * side[0])
            self.m.face(PALE, [self.at(*p, o) for p in (inner[k], outer[k], outer[j], inner[j])], out)
            self.m.face(PALE, [self.at(*outer[k], 0), self.at(*outer[j], 0), self.at(*outer[j], o), self.at(*outer[k], o)], turn)
            self.m.face(PALE, [self.at(*inner[k], 0), self.at(*inner[j], 0), self.at(*inner[j], o), self.at(*inner[k], o)],
                        tuple(-v for v in turn))

    def bar(self, mat, p, q, thick, o):
        self.m.beam(mat, self.at(*p, o), self.at(*q, o), thick)

    def sash(self, k, s, y, w, h, state):
        """What is left of the red-brown window frames: a transom at two thirds, panes in some of them."""
        x0, x1, t, o = s - w / 2 + .05, s + w / 2 - .05, y + h * .68, -.24
        if state in 'eg':
            for p, q in (((x0, y), (x0, y + h)), ((x1, y), (x1, y + h)),
                         ((x0, y + h - .05), (x1, y + h - .05)), ((x0, t), (x1, t))):
                self.bar(SASH, p, q, .08, o)
            panes = [(t + .04, y + h - .09)] if state == 'g' or k % 3 else []
            for y0, y1 in panes + ([(y + .04, t - .04)] if state == 'g' else []):
                self.m.face(GLASS, [self.at(*p, o) for p in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))], self.f.out)
            if state == 'g':
                self.bar(SASH, (s, y), (s, t), .06, o)
        elif state == 'r':
            for j in range(1, 6):
                self.bar(IRON, (s - w / 2 + w * j / 6, y), (s - w / 2 + w * j / 6, y + h), .025, -.12)
            for j in (.33, .66):
                self.bar(IRON, (s - w / 2, y + h * j), (s + w / 2, y + h * j), .03, -.12)
        elif state == 'd':
            self.bar(SASH, (s, y), (s, y + h), .06, -.27)
            for side in (-.27, .27):
                for low, high in ((.12, .42), (.5, .9)):
                    loop = [(s + side * w - .2, y + h * low), (s + side * w + .2, y + h * low),
                            (s + side * w + .2, y + h * high), (s + side * w - .2, y + h * high)]
                    self.m.face(SASH, [self.at(*p, -.26) for p in loop], self.f.out)

    def flakes(self, count, seed, y0, y1, mat=STONE):
        """Places where the plaster has come off the rubble, clear of the openings."""
        r, busy = random.Random(seed), list(self.holes)
        for _ in range(count if self.m.full else 0):
            s, y = (r.uniform(-self.h + 1.1, self.h - 1.1), r.uniform(y0, y1))
            w, h = r.uniform(.5, 1.0), r.uniform(.25, .6)
            if any(abs(s - q[0]) < w + q[2] / 2 + .25 and q[1] - h - .25 < y < q[1] + q[3] + h + .25 for q in busy):
                continue
            busy.append((s, y - h, 2 * w, 2 * h))
            points = [(s + math.cos(t) * w * k, FLOOR + y + math.sin(t) * h * k)
                      for t, k in ((2 * math.pi * j / 9, r.uniform(.6, 1)) for j in range(9))]
            self.f.shape(self.m, mat, points, .015)
        return self


def corner(m, mat1, mat2, p, wall1, wall2, base):
    """Fills the edge between two walls that meet at p when one or both of them lean outwards under STRING."""
    reach = [w.lean * (STRING - base) for w in (wall1, wall2)]
    (n1, d1), (n2, d2) = ((w.f.n, w.f.d) for w in (wall1, wall2))
    foot1, foot2 = ((p[0] + n[0] * r, p[1] + n[1] * r) for n, r in zip((n1, n2), reach))
    q = meet(foot1, (foot1[0] + d1[0], foot1[1] + d1[1]), foot2, (foot2[0] + d2[0], foot2[1] + d2[1]))
    top, low = (p[0], FLOOR + STRING, p[1]), FLOOR + base
    for mat, foot, n in ((mat1, foot1, n1), (mat2, foot2, n2)):
        m.face(mat, [top, (foot[0], low, foot[1]), (q[0], low, q[1])], (n[0], LEAN, n[1]))


def moulding(m, mat, line, y0, y1, o, closed=False, skip=()):
    """A moulding along the walls of `line` with mitred corners; `skip`: numbers of the walls without it."""
    n = len(line)
    walls = [Frame(line[k], line[(k + 1) % n]) for k in range(n if closed else n - 1)]

    def edge(k):
        """The outer corner at point k."""
        near = [walls[j % len(walls)] for j in (k - 1, k) if closed or 0 <= j < len(walls)]
        if len(near) == 1:
            return line[k][0] + near[0].n[0] * o, line[k][1] + near[0].n[1] * o
        a, b = near
        t = o / (1 + a.n[0] * b.n[0] + a.n[1] * b.n[1])
        return line[k][0] + (a.n[0] + b.n[0]) * t, line[k][1] + (a.n[1] + b.n[1]) * t

    low, high = FLOOR + y0, FLOOR + y1
    for k, f in enumerate(walls):
        if k in skip:
            continue
        a, b, c, d = f.a, f.b, edge((k + 1) % n), edge(k)
        m.panel(mat, d, c, low, high)
        m.face(mat, [(p[0], high, p[1]) for p in (a, b, c, d)], UP)
        m.face(mat, [(p[0], low, p[1]) for p in (a, b, c, d)], DOWN)
        for p, q, j, way in ((a, d, k - 1, -1), (b, c, k + 1, 1)):
            if (not closed and not 0 <= j < len(walls)) or j % n in skip:
                m.face(mat, [(p[0], low, p[1]), (q[0], low, q[1]), (q[0], high, q[1]), (p[0], high, p[1])],
                       (f.d[0] * way, 0, f.d[1] * way))


def cornice(m, line, top, closed=False, deep=.75):
    """The eaves cornice: a flat band and a bolder one over it."""
    moulding(m, PALE, line, top - deep, top - deep * .55 + .03, .1, closed)
    moulding(m, PALE, line, top - deep * .55, top - .02, .28, closed)


def front(m, f):
    """The ladder and the drainpipe right of the arch (05, 13)."""
    m.beam(IRON, f.at(3.9, HIGH - .8, .16), f.at(3.9, 5.1, .16), .15)
    if not m.full:
        return
    for s in (6.35, 6.95):
        m.beam(IRON, f.at(s, .3, .35), f.at(s, 9.6, .35), .05)
    for k in range(30):
        m.beam(IRON, f.at(6.35, .6 + .3 * k, .35), f.at(6.95, .6 + .3 * k, .35), .025)
    for y in (2.6, 4.4, 6.2, 8.0):
        ring = [(6.35, .35), (6.3, .8), (6.65, 1.0), (7.0, .8), (6.95, .35)]
        for (s0, o0), (s1, o1) in zip(ring, ring[1:]):
            m.beam(IRON, f.at(s0, y, o0), f.at(s1, y, o1), .03)
        m.beam(IRON, f.at(6.35, y, 0), f.at(6.35, y, .35), .03)
        m.beam(IRON, f.at(6.95, y, 0), f.at(6.95, y, .35), .03)


def pipe(m, f, s, y, o, length, r):
    """The round end of a stove pipe that sticks out of a wall."""
    n = 10 if m.full else 5
    rim = [(s + math.cos(2 * math.pi * k / n) * r, y + math.sin(2 * math.pi * k / n) * r) for k in range(n)]
    for (s0, y0), (s1, y1) in zip(rim, rim[1:] + rim[:1]):
        side = ((s0 + s1) / 2 - s, (y0 + y1) / 2 - y)
        m.face(IRON, [f.p(s0, y0, o), f.p(s1, y1, o), f.p(s1, y1, o + length), f.p(s0, y0, o + length)],
               (f.d[0] * side[0], side[1], f.d[1] * side[0]))
    m.face(DARK, [f.p(*q, o + length - .03) for q in rim], f.out)
