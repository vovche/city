"""Walls of the old seminary: levels, twin windows with their white surrounds, the ground floor. All heights here are
metres over PL, the white ledge on top of the plinth.
"""
import math

from boys_gymnasium_kit import GLASS, quad
from sight_kit import DOWN, UP, Frame, Hole

PL = 100.85
RED, PINK, WHITE = 'plaster_worn__a8492f', 'plaster_worn__d3a185', 'plaster_worn__e2dfd6'
JOINT, PATCH, GREY = 'plaster_worn__b98a70', 'plaster_worn__cfac92', 'plaster_worn__857d6e'
SASH, DARK_SASH, PALE = 'wood_raw__7c4a2c', 'wood_raw__5a2326', 'plaster_worn__d9d5c8'
BAND, FIRST, BELT, SECOND, FRIEZE, TOP = 3.35, 4.45, 8.98, 9.45, 13.12, 14.25
STEPS = 5                                                # pieces of a small round arch
KEEL = ((-1.02, 2.22), (-.99, 2.58), (-.83, 2.92), (-.55, 3.11), (-.27, 3.2), (-.1, 3.34), (0, 3.55))
SHOULDER = 3.2                                           # where the plate of an upper window leaves its straight sides
CROWN = ((-1, SHOULDER), (-.94, 3.34), (-.73, 3.49), (-.42, 3.61), (0, FRIEZE - SECOND))
ROWS = (2.27, 3.29, 3.44, 3.59, FRIEZE - SECOND)          # heights of the white blocks between those windows


class Side(Frame):
    """A wall that counts heights from PL; `fine`: a front at a street, with all its dress."""
    fine = True

    def p(self, s, h, o=0.0):
        return super().p(s, PL + h, o)

    def panel(self, m, mat, s0, s1, h0, h1, holes=(), o=0.0):
        mid = (s0 + s1) / 2
        moved = [Light(h.s - mid, PL + h.y, h.w, h.h, h.arch, back=h.back, deep=h.deep) for h in holes]
        for h, old in zip(moved, holes):
            h.steps = getattr(old, 'steps', STEPS)
        m.panel(mat, self.at(s0, o), self.at(s1, o), PL + h0, PL + h1, moved)

    def slab(self, m, mat, s0, s1, h0, h1, o, ends=(-1, 1), under=True):
        """A box on the wall without its back; `ends`: which of its ends are closed, -1 the left one."""
        q = self.p
        m.face(mat, [q(s0, h0, o), q(s1, h0, o), q(s1, h1, o), q(s0, h1, o)], self.out)
        if not m.full:
            return
        m.face(mat, [q(s0, h1, 0), q(s1, h1, 0), q(s1, h1, o), q(s0, h1, o)], UP)
        if under:
            m.face(mat, [q(s0, h0, 0), q(s1, h0, 0), q(s1, h0, o), q(s0, h0, o)], DOWN)
        for s, k in ((s0, -1), (s1, 1)):
            if k not in ends:
                continue
            m.face(mat, [q(s, h0, 0), q(s, h1, 0), q(s, h1, o), q(s, h0, o)], (self.d[0] * k, 0, self.d[1] * k))

    def ribbon(self, m, mat, inner, outer, o, back=0.0, edges="outer"):
        """A band between two lines [(s, h), ...] and its edges down to `back`: outer, inner, both or none."""
        for a, b, c, d in zip(inner, inner[1:], outer[1:], outer):
            m.face(mat, [self.p(*v, o) for v in (a, b, c, d)], self.out)
            for name, (p, q), (r, _) in (('outer', (d, c), (a, b)), ('inner', (a, b), (d, c))) if m.full else ():
                if edges not in (name, 'both'):
                    continue
                side = (q[1] - p[1], p[0] - q[0])
                turn = 1 if side[0] * (p[0] - r[0]) + side[1] * (p[1] - r[1]) > 0 else -1
                m.face(mat, [self.p(*p, back), self.p(*q, back), self.p(*q, o), self.p(*p, o)],
                       (self.d[0] * side[0] * turn, side[1] * turn, self.d[1] * side[0] * turn))

    def ends(self, m, mat, inner, outer, o):
        """Closes both ends of a ribbon that stands `o` out of the wall."""
        for k, a, b in ((-1, inner[0], outer[0]), (1, inner[-1], outer[-1])):
            m.face(mat, [self.p(*a, 0), self.p(*a, o), self.p(*b, o), self.p(*b, 0)], (self.d[0] * k, 0, self.d[1] * k))

    def rim(self, m, mat, line, middle, o, back=0.0):
        """Only the edge of a plate along the line [(s, h), ...]; `middle` is a point inside of the plate."""
        for p, q in zip(line, line[1:]):
            side = (q[1] - p[1], p[0] - q[0])
            turn = 1 if side[0] * (p[0] - middle[0]) + side[1] * (p[1] - middle[1]) > 0 else -1
            m.face(mat, [self.p(*p, back), self.p(*q, back), self.p(*q, o), self.p(*p, o)],
                   (self.d[0] * side[0] * turn, side[1] * turn, self.d[1] * side[0] * turn))


class Light(Hole):
    """A round-headed light with a lighter arch than the common Hole; `steps`: pieces of the arch."""
    steps = STEPS

    def top(self, grow=0.0, steps=None):
        return super().top(grow, steps or self.steps)


def moved(line, s, h):
    return [(s + a, h + b) for a, b in line]


def mirror(line):
    """The left half [(s, h), ...] that ends on the axis, with its right half."""
    return list(line) + [(-a, b) for a, b in line[-2::-1]]


def arch(s, h, r, steps=STEPS, side=0):
    """Half circle from left to right; `side` keeps the arch of one light on its own half of the window."""
    pts = [(-r * math.cos(math.pi * k / steps), r * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    limit = -.4 * side
    return [(s + (max(a, limit) if side > 0 else min(a, limit) if side < 0 else a), h + b) for a, b in pts]


def rhomb(m, f, s, h, a, b, o):
    m.face(RED, [f.p(s + x * a, h + y * b, o) for x, y in ((-1, 0), (0, -1), (1, 0), (0, 1))], f.out)


def twin(m, f, s, floor, high, half, plate, first):
    """Two round-headed lights under one white plate, `half` wide to each side. Returns the hole of the wall."""
    y = floor + .03
    if not m.full:
        quad(m, f, WHITE, s - half, s + half, y, floor + plate, .05)
        m.face(GLASS, [f.p(a, h, .1) for a, h in ((s - .75, y), (s + .75, y), (s + .75, y + high - .3), (s + .4, y + high),
                                                (s - .4, y + high), (s - .75, y + high - .3))], f.out)
        return None
    holes = [Light(s + k * .4, y, .7, high, .35, back='open', deep=.27) for k in (-1, 1)]
    for hole in holes:
        hole.steps = STEPS if f.fine else 4
    f.panel(m, WHITE, s - half, s + half, y, floor + plate, holes, .06)
    for k in (-1, 1):
        f.rim(m, WHITE, [(s + k * half, y), (s + k * half, floor + plate)], (s, y), .06)
    spring = y + high - .35
    for k in (-1, 1):
        if f.fine:
            f.ribbon(m, WHITE, arch(s + k * .4, spring, .36, side=k), arch(s + k * .4, spring, .5, side=k), .11, .06, 'both')
            m.face(WHITE, [f.p(s + k * q, spring, o) for q, o in ((.76, .06), (.76, .11), (.9, .11), (.9, .06))], DOWN)
        sash(m, f, s + k * .4, y, spring, first)
    f.slab(m, SASH, s - .085, s + .085, y, spring + .02, .085, under=False)
    quad(m, f, GLASS, s - .78, s + .78, y - .02, y + high + .02, -.205)
    return Hole(s, y - .02, 1.56, high + .05, back='open', deep=0)


def sash(m, f, s, y, spring, first):
    """Brown leaves with pale bars and a fan in the arch."""
    o = -.15
    bar = lambda mat, a, b, h0, h1, k=0.0: quad(m, f, mat, a, b, h0, h1, o + k)
    for k in (-1, 1):
        bar(SASH, s + k * .32 - .04, s + k * .32 + .04, y, spring)
    bar(SASH, s - .35, s + .35, spring - .05, spring + .04, .01)
    if not f.fine:
        bar(SASH, s - .35, s + .35, y + 1.1, y + 1.17, .01)
        return
    for k in (1, 2, 3):
        h = y + (spring - y) * k / 4
        main = first and k == 2
        bar(SASH if main else PALE, s - .29, s + .29, h - (.05 if main else .018), h + (.05 if main else .018), .005)
    for k in (-1, 1):
        m.face(PALE, [f.p(s + a, spring + h, o) for a, h in ((-.02, .04), (.02, .04), (k * .17 + .02, .3), (k * .17 - .02, .3))],
               f.out)


def second_window(m, f, s, half=1.42):
    """Upper floor: a white plate whose flat arch touches the frieze, a keel arch drawn over the twin lights, a red rhomb."""
    y = SECOND
    hole = twin(m, f, s, y, 2.65, half, SHOULDER if f.fine else 2.8, False)
    crown = [(s + half * a, y + b) for a, b in mirror(CROWN)]
    if not f.fine:
        f.slab(m, WHITE, s - half - .05, s + half + .05, y + 2.8, y + 2.95, .13)
        return hole
    if not m.full:
        m.face(WHITE, [f.p(*crown[k], .05) for k in (0, 2, 4, 6, 8)], f.out)
        return hole
    m.face(WHITE, [f.p(*q, .06) for q in crown], f.out)
    f.rim(m, WHITE, crown, (s, y), .06)
    keel = mirror(KEEL)
    f.ribbon(m, WHITE, moved(keel, s, y), moved([(a * .93, b - .08) for a, b in keel], s, y), .11, .06)
    rhomb(m, f, s, y + 3.05, .12, .14, .085)
    for k in (-1, 1):
        a, b = sorted((s + k * .93, s + k * half))
        f.slab(m, WHITE, a, b, y + 2.15, y + 2.27, .13, ends=(-k,))
    return hole


def between(m, f, left, right):
    """The white block over the red pier between two upper windows (`None`: the corner of the house)."""
    y, h = SECOND, f.length / 2
    a, b = (left[0] + left[1] if left else -h), (right[0] - right[1] if right else h)
    street = f.length > 50                               # at its corners the belt meets the belt of the next front
    more = [.13 if end is None and (street or f.at(s)[0] < 490) else 0 for end, s in ((left, -h), (right, h))]
    shut = [k for k, end, on in ((-1, left, more[0]), (1, right, more[1])) if end is None and not on]
    f.slab(m, WHITE, a - more[0], b + more[1], y + 2.15, y + 2.27, .13, ends=shut)
    if not m.full:
        if b - a > .5:
            quad(m, f, WHITE, a + .1, b - .1, y + 2.3, FRIEZE, .05)
        return
    middle = (left[0] + right[0]) / 2 if left and right else None

    def edge(window, k):
        """The side of the block, upwards: upright, then a thin red line away from the arch of the window."""
        if not window:
            return [(-k * (h - .3), y + v) for v in ROWS]
        s, half = window
        line = [(s + k * q, y + v) for q, v in zip((half + .11, half + .11, half * .97, half * .75, half * .5), ROWS)]
        return line if middle is None else [((min if k > 0 else max)(q, middle), v) for q, v in line]
    f.ribbon(m, WHITE, edge(left, 1), edge(right, -1), .05, 0, 'both')


def crest(h, half=1.42, rise=.32):
    """The broken line of the hoods over the first floor."""
    return mirror([(-half, h), (-.64, h + .02), (0, h + rise)])


def first_window(m, f, s, half=1.27):
    """First floor: a plate under a broken cornice with small consoles, red corners and a rhomb over the lights."""
    y = FIRST
    hole = twin(m, f, s, y, 2.65, half, 3.1 if f.fine else 2.95, True)
    if not f.fine:
        f.slab(m, WHITE, s - half - .12, s + half + .12, y + 2.95, y + 3.13, .2)
        return hole
    low, high = moved(crest(3.44, half), s, y), moved(crest(3.84, half + .14), s, y)
    base = [(q, y + 3.1) for q, _ in low]
    f.ribbon(m, WHITE, base, low, .06 if m.full else .05, 0, 'none')
    if not m.full:
        f.ribbon(m, WHITE, low, high, .14)
        return hole
    step = moved(crest(3.62, half + .05), s, y)
    f.ribbon(m, WHITE, low, step, .15, .06, 'inner')
    f.ribbon(m, WHITE, step, high, .24, 0, 'both')
    for one, two, o in ((base, low, .06), (low, step, .15), (step, high, .24)):
        f.ends(m, WHITE, one, two, o)
    f.ribbon(m, WHITE, moved(crest(3.2, 1.0), s, y), moved(crest(3.12, 1.0), s, y), .1, .06)
    rhomb(m, f, s, y + 3.05, .17, .13, .085)
    for k in (-1, 1):
        m.face(RED, [f.p(s + k * a, y + h, .085) for a, h in ((.96, 3.02), (.96, 2.68), (.52, 3.02))], f.out)
        bracket(m, f, s + k * (half - .1), y + 3.0, y + 3.42, .07, .2)
    return hole


def bracket(m, f, s, h0, h1, half, o):
    """A console: deep on top, thin at its foot."""
    pts = lambda k: [f.p(s + k * half, h1, .02), f.p(s + k * half, h1, o), f.p(s + k * half, h1 - (h1 - h0) * .35, o),
                     f.p(s + k * half, h0, o * .45), f.p(s + k * half, h0, .02)]
    a, b = pts(-1), pts(1)
    for k in (1, 2, 3):
        slope = (f.out[0], (0, -.6, -4)[k - 1], f.out[2])
        m.face(WHITE, [a[k], b[k], b[k + 1], a[k + 1]], slope)
    for q, k in ((a, -1), (b, 1)):
        m.face(WHITE, q, (f.d[0] * k, 0, f.d[1] * k))


def ground_window(m, f, s, sill):
    """Ground floor: a low arch in a white frame whose head is broader than its sides."""
    w, top, rise = 1.15, 2.12, .24
    if not m.full:
        quad(m, f, WHITE, s - .9, s + .9, sill, 2.75, .04)
        quad(m, f, GLASS, s - w / 2, s + w / 2, sill, top, .09)
        return None
    steps = STEPS if f.fine else 4
    turns = [math.pi * k / steps for k in range(steps + 1)]
    head = [(s - w / 2 * math.cos(t), top - rise + rise * math.sin(t)) for t in turns]
    crown = [(s - .98 * math.cos(t), 2.2 + .62 * math.sin(t)) for t in turns]
    crown[0], crown[-1] = (s - .98, 1.78), (s + .98, 1.78)
    f.ribbon(m, WHITE, head, crown, .09)
    for k in (-1, 1):
        a, b = sorted((s + k * w / 2, s + k * .86))
        f.slab(m, WHITE, a, b, sill, top - rise, .07, under=False)
        m.face(WHITE, [f.p(s + k * q, v, o) for q, v, o in ((w / 2, top - rise, 0), (w / 2, top - rise, .09), (.98, 1.78, .09),
                                                           (.98, 1.78, 0))], DOWN)
    f.slab(m, WHITE, s - .92, s + .92, sill - .1, sill, .16)
    for a in (-w / 2 + .04, 0, w / 2 - .04):
        quad(m, f, DARK_SASH, s + a - .045, s + a + .045, sill, top - (.02 if not a else rise), -.17)
    high = top - sill
    for h, t in ((.03, .04), (high * .62, .05), (high - .06 - rise, .03)):
        quad(m, f, DARK_SASH, s - w / 2, s + w / 2, sill + h - t, sill + h + t, -.16)
    hole = Light(s, sill, w, top - sill, rise, back=GLASS, deep=.22)
    hole.steps = steps
    return hole
