"""Walls of the university: openings, windows, white mouldings and the striped ground floor.

Heights `h` are metres over PL, the top of the plinth of the front. Side is a Frame that counts them so.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole

PL = 79.0
RED, ROSE, WHITE = 'plaster_worn__b04d31', 'plaster_worn__c26a52', 'plaster_worn__e4e3df'
GLASS, FRAME, PLINTH = 'glass__3a444d', 'wood_raw__6e4129', 'stone_plinth__6d6a66'
JOINT = 'plaster_worn__b9b8b4'
STOREYS = ((0.0, 3.2), (3.2, 8.3), (8.3, 12.1), (12.1, 17.0))
STRIPES, BENT = (.12, .55, 1.0, 1.45, 1.92), ((2.4, 16), (2.86, 56))   # white stripes; the upper two bend towards the arch
STRIPE = .13


class Side(Frame):
    """One wall between two corners, seen from outside; `h` counts from the top of the plinth. `fine`: a wall of the
    front, with every small part."""
    fine = True

    def p(self, s, h, o=0.0):
        return super().p(s, PL + h, o)

    def sheet(self, m, mat, s0, s1, h0, h1, wins=(), o=0.0, deep=.26, back=GLASS, edge=None):
        mid = (s0 + s1) / 2
        holes = [Hole(w.s - mid, PL + w.h, w.w, w.high, w.arch, back=w.back or back, deep=deep) for w in wins] if m.full else ()
        m.panel(mat, self.at(s0, o), self.at(s1, o), PL + h0, PL + h1, holes, edge=edge)

    def slab(self, m, mat, s0, s1, h0, h1, o, ends=True):
        """A flat moulding: a box without its back."""
        q = self.p
        m.face(mat, [q(s0, h0, o), q(s1, h0, o), q(s1, h1, o), q(s0, h1, o)], self.out)
        if not m.full and o < .1:
            return
        m.face(mat, [q(s0, h1, 0), q(s1, h1, 0), q(s1, h1, o), q(s0, h1, o)], UP)
        m.face(mat, [q(s0, h0, 0), q(s1, h0, 0), q(s1, h0, o), q(s0, h0, o)], DOWN)
        for s, k in ((s0, -1), (s1, 1)) if ends else ():
            m.face(mat, [q(s, h0, 0), q(s, h1, 0), q(s, h1, o), q(s, h0, o)], (self.d[0] * k, 0, self.d[1] * k))

    def ribbon(self, m, mat, inner, outer, o):
        """A band between two lines [(s, h), ...] with its outer and inner edges."""
        for k in range(len(inner) - 1):
            a, b, c, d = inner[k], inner[k + 1], outer[k + 1], outer[k]
            m.face(mat, [self.p(*v, o) for v in (a, b, c, d)], self.out)
            for (p, q), (r, _) in (((d, c), (a, b)), ((a, b), (d, c))):
                side = (q[1] - p[1], p[0] - q[0])
                turn = 1 if side[0] * (p[0] - r[0]) + side[1] * (p[1] - r[1]) > 0 else -1
                m.face(mat, [self.p(*p), self.p(*q), self.p(*q, o), self.p(*p, o)],
                       (self.d[0] * side[0] * turn, side[1] * turn, self.d[1] * side[0] * turn))


class Win:
    """An opening: middle `s`, sill `h`, width, height, rise of the arch."""

    def __init__(self, s, h, w, high, arch=0.0, back=None):
        self.s, self.h, self.w, self.high, self.arch, self.back = s, h, w, high, arch, back

    def lift(self, sill):
        """The same opening with its sill no lower than `sill`: the yard lies higher than the street."""
        up = max(0.0, sill - self.h)
        return Win(self.s, self.h + up, self.w, self.high - up, self.arch, self.back)

    def curve(self, grow=0.0, steps=6):
        """Left foot, arch or flat head, right foot of a line `grow` metres outside of the opening."""
        r, spring = self.w / 2 + grow, self.h + self.high - self.arch
        if not self.arch:
            return [(self.s - r, self.h), (self.s - r, spring + grow), (self.s + r, spring + grow), (self.s + r, self.h)]
        ring = [(self.s - r * math.cos(math.pi * k / steps), spring + (self.arch + grow) * math.sin(math.pi * k / steps))
                for k in range(steps + 1)]
        return [(self.s - r, self.h), *ring, (self.s + r, self.h)]


def openings(kind, s):
    """Openings of one bay on the four storeys: 'pair' on the wings, 'one' in the middle, 'plain' behind."""
    if kind == 'pair':
        two = lambda *k: [Win(s + e * .68, *k) for e in (-1, 1)]
        return [Win(s, .1, 1.14, 2.42, .57)], two(4.52, .8, 2.36, .4), two(9.05, .98, 2.35), two(13.75, .95, 2.05)
    if kind == 'one':
        return ([Win(s, .1, 1.16, 2.4, .58)], [Win(s, 4.55, 1.2, 2.55, .6)], [Win(s, 9.1, 1.22, 2.4)],
                [Win(s, 13.8, 1.22, 2.06)])
    return [Win(s, 1.35, 1.3, 1.45)], [Win(s, 4.6, 1.3, 2.3)], [Win(s, 9.1, 1.3, 2.3)], [Win(s, 13.8, 1.3, 2.0)]


def sill(f, m, w):
    """The front and the top of a white sill."""
    s0, s1, q = w.s - w.w / 2 - .1, w.s + w.w / 2 + .1, f.p
    m.face(WHITE, [q(s0, w.h - .1, .09), q(s1, w.h - .1, .09), q(s1, w.h, .09), q(s0, w.h, .09)], f.out)
    m.face(WHITE, [q(s0, w.h, 0), q(s1, w.h, 0), q(s1, w.h, .09), q(s0, w.h, .09)], UP)
    if f.fine:
        m.face(WHITE, [q(s0, w.h - .1, 0), q(s1, w.h - .1, 0), q(s1, w.h - .1, .09), q(s0, w.h - .1, .09)], DOWN)


def glaze(f, m, w, deep=.26):
    """Brown bars before the glass; from afar the whole opening is one dark pane."""
    if not m.full:
        pts = [f.p(s, h, .17) for s, h in w.curve(0, 4)]
        m.face(GLASS, pts, f.out)
        return
    o, r, top = -deep + .05, w.w / 2, w.h + w.high
    cross = w.h + (w.high - w.arch) * (.68 if not w.arch else 1)
    bar = lambda s0, s1, h0, h1: m.face(FRAME, [f.p(s0, h0, o), f.p(s1, h0, o), f.p(s1, h1, o), f.p(s0, h1, o)], f.out)
    bar(w.s - .04, w.s + .04, w.h, top - .02)
    for s0, s1 in ((w.s - r, w.s - .04), (w.s + .04, w.s + r)):
        bar(s0, s1, cross - .04, cross + .04)
    if f.fine:
        bar(w.s - r + .06, w.s + r - .06, w.h, w.h + .07)
        line, inside = w.curve(), w.curve(-.06)
        for k in range(len(line) - 1):
            m.face(FRAME, [f.p(*v, o + .01) for v in (line[k], line[k + 1], inside[k + 1], inside[k])], f.out)


def keystone(f, m, s, h0, h1, o, w=.13):
    if m.full:
        f.ribbon(m, WHITE, [(s - w, h0), (s - w * 1.6, h1)], [(s + w, h0), (s + w * 1.6, h1)], o)


def arch_trim(f, m, w, grow, o, key):
    if m.full:
        f.ribbon(m, WHITE, w.curve(), w.curve(grow), o)
        keystone(f, m, w.s, w.h + w.high + .02, key, o + .05)
    else:
        m.face(WHITE, [f.p(s, h, .1) for s, h in w.curve(grow, 4)], f.out)


def stripe(f, m, s0, s1, h):
    """A raised stripe on the front, a painted one elsewhere."""
    if f.fine and m.full:
        f.slab(m, WHITE, s0, s1, h, h + STRIPE, .045, ends=False)
    else:
        top = h + STRIPE * (1 if m.full else 1.7)
        m.face(WHITE, [f.p(s0, h, .03), f.p(s1, h, .03), f.p(s1, top, .03), f.p(s0, top, .03)], f.out)


def stripes(f, m, s0, s1, wins):
    """White stripes of the ground floor from s0 to s1; beside an arch the upper ones turn towards its centre."""
    half = f.length / 2                                   # round the corners of the building the stripes meet
    s0, s1 = s0 - (.045 if abs(s0 + half) < .01 else 0), s1 + (.045 if abs(s1 - half) < .01 else 0)
    marks = [None, *sorted(wins, key=lambda w: w.s), None]
    for a, b in zip(marks, marks[1:]):
        left, right = a.s + a.w / 2 + .1 if a else s0, b.s - b.w / 2 - .1 if b else s1
        for h in STRIPES if m.full else (.12, 1.08):
            stripe(f, m, left, right, h)
        for h, angle in BENT if m.full else ():
            c, d = math.cos(math.radians(angle)), math.sin(math.radians(angle))
            bend = 1.0 if angle < 40 else .72
            left, right = a.s + bend if a else s0, b.s - bend if b else s1
            if right - left < .1:
                continue
            stripe(f, m, left, right, h)
            for w, k, s in ((a, 1, left), (b, -1, right)):
                if w:
                    r, spring = w.w / 2 + .1, w.h + w.high - w.arch
                    tip = [(w.s + k * (r * c + e * d), spring + r * d - e * c) for e in (STRIPE / 2, -STRIPE / 2)]
                    if f.fine:
                        f.ribbon(m, WHITE, [(s, h), tip[0]], [(s, h + STRIPE), tip[1]], .045)
                    else:
                        m.face(WHITE, [f.p(*q, .03) for q in ((s, h), tip[0], tip[1], (s, h + STRIPE))], f.out)
        if not m.full:
            f.slab(m, WHITE, left, right, 2.1, 2.3, .045)
    for w in wins:
        arch_trim(f, m, w, .13, .07, 2.98)


def moulding(f, m, s0, s1):
    """The white double moulding between the second and the third storey."""
    f.slab(m, WHITE, s0, s1, 7.4, 7.95 if not m.full else 7.68, .07, ends=False)
    if m.full:
        f.slab(m, WHITE, s0, s1, 7.68, 7.95, .13)


def pair_trim(f, m, s, wide, two, three):
    """White dress of a bay on the wings: twin arches, over them twin windows in one frame."""
    s0, s1 = s - wide / 2, s + wide / 2
    moulding(f, m, s0, s1)
    f.slab(m, WHITE, s0, s1, 4.32, 4.52, .11, ends=False)
    for w in two:
        arch_trim(f, m, w, .16, .08, 7.4)
    for a, b in ((s0, s - 1.24), (s - .12, s + .12), (s + 1.24, s1)) if m.full else ():
        f.slab(m, WHITE, a, b, 6.32, 6.48, .07)
    half = wide / 2 if wide < 3.5 else 1.58
    f.sheet(m, WHITE, s - half, s + half, 8.72, 11.86, three, .08, .08, 'open')
    f.slab(m, WHITE, s - half - (.06 if half < wide / 2 else 0), s + half + (.06 if half < wide / 2 else 0), 8.55, 8.76, .14)
    if m.full:
        f.slab(m, WHITE, s - .13, s + .13, 8.76, 11.86, .13)
        if half < wide / 2:
            for k in (-1, 1):
                a = [(s + k * half, 8.76), (s + k * half, 11.86)]
                f.ribbon(m, WHITE, [(v - k * .2, h) for v, h in a], a, .12)


def one_trim(f, m, w2, w3):
    """White dress of a single window: a broad arch, a square frame over it."""
    s = w2.s
    if not m.full:
        f.sheet(m, WHITE, s - .87, s + .87, 4.5, 7.2, (), .07)
    else:
        arch_trim(f, m, w2, .27, .08, 7.42)
    f.sheet(m, WHITE, s - .95, s + .95, 9.0, 11.86, [w3], .07, .07, 'open')
    if m.full and f.fine:
        a = [(s - .95, 9.0), (s - .95, 11.6), (s + .95, 11.6), (s + .95, 9.0)]
        f.ribbon(m, WHITE, [(s - .8, 9.0), (s - .8, 11.72), (s + .8, 11.72), (s + .8, 9.0)],
                 [(v, h + (.26 if h > 10 else 0)) for v, h in a], .12)


def pilaster(f, m, s0, s1):
    """A white pilaster of two storeys with joints and a leafy capital."""
    f.slab(m, RED, s0 - .05, s1 + .05, 3.4, 4.2, .14)
    if not m.full:
        f.slab(m, WHITE, s0, s1, 4.2, 11.86, .14)
        return
    f.slab(m, WHITE, s0 - .06, s1 + .06, 4.2, 4.5, .19)
    f.slab(m, WHITE, s0, s1, 4.5, 10.98, .13)
    f.slab(m, WHITE, s0 - .04, s1 + .04, 6.32, 6.5, .17)
    for k in range(14 if f.fine else 0):
        h = 4.95 + .45 * k
        if abs(h - 6.4) > .2:
            m.face(JOINT, [f.p(s0, h, .136), f.p(s1, h, .136), f.p(s1, h + .025, .136), f.p(s0, h + .025, .136)], f.out)
    capital(f, m, s0, s1)


def capital(f, m, s0, s1):
    """Two rows of leaves, corner scrolls and a thin slab on top."""
    f.slab(m, WHITE, s0 - .05, s1 + .05, 10.92, 11.0, .18)
    f.slab(m, WHITE, s0, s1, 11.0, 11.74, .15)
    f.slab(m, WHITE, s0 - .12, s1 + .12, 11.74, 11.86, .3)
    wide = s1 - s0

    def leaf(s, h, w, high, o):
        tip, foot = f.p(s, h + high, o + .13), [f.p(s - w / 2, h, o), f.p(s + w / 2, h, o)]
        top = [f.p(s - w / 2, h + high * .8, o), f.p(s + w / 2, h + high * .8, o)]
        mid = f.p(s, h + high * .4, o + .06)
        for a, b, k in ((foot[0], foot[1], 0), (foot[0], top[0], -1), (foot[1], top[1], 1)):
            m.face(WHITE, [a, b, mid], (f.out[0] + f.d[0] * k * .3, 0, f.out[2] + f.d[1] * k * .3))
        for t, k in ((top[0], -1), (top[1], 1)):
            m.face(WHITE, [t, mid, tip], (f.out[0] + f.d[0] * k * .3, 0, f.out[2] + f.d[1] * k * .3))
        m.face(WHITE, [top[0], top[1], tip], UP)
    for k in range(3):
        leaf(s0 + wide * (k + .5) / 3, 11.0, wide / 3 - .02, .36, .15)
    for k in range(2):
        leaf(s0 + wide * (k + 1) / 3, 11.28, wide / 3, .34, .15)
    for s in (s0 + .02, s1 - .02):
        f.slab(m, WHITE, s - .1, s + .1, 11.52, 11.72, .27)
