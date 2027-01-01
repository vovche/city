"""Walls of the former City Duma: straight and round sides with one set of tools, openings, slabs, mouldings.

`h` counts from PL, the lower edge of the white belt over the ground floor; `s` runs from the left end of a side.
"""
import math

from sight_kit import DOWN, UP, Frame, triangulate

PL = 73.2
WHITE, YELLOW, PINK = 'plaster_worn__e2e2de', 'plaster_worn__dfa83e', 'plaster_worn__dfbfba'
ORANGE, JOINT, GREY = 'plaster_worn__c4673b', 'plaster_worn__8f4527', 'plaster_worn__aaa297'
CREAM, PALE, BRICK = 'plaster_worn__e3cfb4', 'plaster_worn__e2dad2', 'brick_old__a4603c'
GLASS, BROWN, DARK = 'glass__2f3a42', 'wood_raw__6a3c26', 'wood_raw__2f3a3c'
TIN, PIPE = 'roof_tin__6d7174', 'metal_painted__85898b'


class Side(Frame):
    """A straight wall from corner to corner, seen from outside."""

    def spot(self, s, o=0.0):
        return self.at(s - self.length / 2, o)

    def p(self, s, h, o=0.0):
        x, z = self.spot(s, o)
        return x, PL + h, z

    def norm(self, s):
        return self.out

    def cuts(self, s0, s1, step=.55):
        return [s0, s1]


class Bend:
    """A quarter circle with straight ends that go on along its tangents, seen from outside left to right."""

    def __init__(self, c, r, start):
        self.c, self.r, self.start, self.length = c, r, start, r * math.pi / 2

    def norm(self, s):
        a = self.start - min(max(s, 0), self.length) / self.r
        return math.cos(a), 0.0, math.sin(a)

    def spot(self, s, o=0.0):
        n, more = self.norm(s), s - min(max(s, 0), self.length)
        return self.c[0] + n[0] * (self.r + o) + n[2] * more, self.c[1] + n[2] * (self.r + o) - n[0] * more

    def p(self, s, h, o=0.0):
        x, z = self.spot(s, o)
        return x, PL + h, z

    def cuts(self, s0, s1, step=.55):
        a, b = min(max(s0, 0), self.length), min(max(s1, 0), self.length)
        n = max(1, math.ceil((b - a) / step))
        inner = [a + (b - a) * k / n for k in range(n + 1)] if b > a else []
        return [s0, *(s for s in inner if s0 + .01 < s < s1 - .01), s1]


def face(f, m, mat, pts, out=None):
    """A face from (s, h, o) points; turned to the outside of the wall, smooth on the round part."""
    if out is None and isinstance(f, Bend):
        m.face(mat, [f.p(*q) for q in pts], f.norm(sum(q[0] for q in pts) / len(pts)), [(q[0], -q[1]) for q in pts],
               [f.norm(q[0]) for q in pts])
    else:
        m.face(mat, [f.p(*q) for q in pts], out or f.norm(pts[0][0]))


def strip(f, m, mat, s0, s1, h0, h1, o=0.0):
    marks = f.cuts(s0, s1, .55 if m.full else 1.6)
    for a, b in zip(marks, marks[1:]):
        face(f, m, mat, [(a, h0, o), (b, h0, o), (b, h1, o), (a, h1, o)])


def slab(f, m, mat, s0, s1, h0, h1, o, o0=0.0, back=False, top=None):
    """A box on the wall between `o0` and `o` metres out; thin ones are flat from afar."""
    strip(f, m, mat, s0, s1, h0, h1, o)
    if not m.full and o - o0 < .13:
        return
    marks = f.cuts(s0, s1, .55 if m.full else 1.6)
    for a, b in zip(marks, marks[1:]):
        face(f, m, top or mat, [(a, h1, o0), (b, h1, o0), (b, h1, o), (a, h1, o)], UP)
        if m.full:
            face(f, m, mat, [(a, h0, o0), (b, h0, o0), (b, h0, o), (a, h0, o)], DOWN)
        if back:
            n = f.norm((a + b) / 2)
            face(f, m, mat, [(a, h0, o0), (b, h0, o0), (b, h1, o0), (a, h1, o0)], (-n[0], 0, -n[2]))
    for s, k in ((s0, -1), (s1, 1)):
        n = f.norm(s)
        face(f, m, mat, [(s, h0, o0), (s, h1, o0), (s, h1, o), (s, h0, o)], (-n[2] * -k, 0, n[0] * -k))


def run(f, m, mat, s0, s1, profile):
    """A moulding along the wall, profile [(o, h), ...] from its foot to its top, ends closed."""
    marks = f.cuts(s0, s1, .55 if m.full else 1.6)
    for a, b in zip(marks, marks[1:]):
        for (o0, h0), (o1, h1) in zip(profile, profile[1:]):
            n = f.norm((a + b) / 2)
            face(f, m, mat, [(a, h0, o0), (b, h0, o0), (b, h1, o1), (a, h1, o1)],
                 (n[0] * (h1 - h0), o0 - o1, n[2] * (h1 - h0)) if abs(o0 - o1) > 1e-6 else None)
    for s, k in ((s0, -1), (s1, 1)):
        n = f.norm(s)
        for tri in triangulate(profile):
            face(f, m, mat, [(s, h, o) for o, h in tri], (n[2] * k, 0, -n[0] * k))


class Win:
    """An opening: middle, sill, width, height, rise of a round top."""

    def __init__(self, s, h, w, high, arch=0.0, frame=BROWN, back=GLASS):
        self.s, self.h, self.w, self.high, self.arch, self.frame, self.back = s, h, w, high, arch, frame, back
        self.top = h + high

    def curve(self, grow=0.0, steps=8, low=None):
        """From the left foot over the top to the right one, `grow` metres outside of the opening."""
        r, spring, low = self.w / 2 + grow, self.top - self.arch, self.h if low is None else low
        if not self.arch:
            return [(self.s - r, low), (self.s - r, spring + grow), (self.s + r, spring + grow), (self.s + r, low)]
        bow = [(self.s - r * math.cos(math.pi * k / steps), spring + (self.arch + grow) * math.sin(math.pi * k / steps))
               for k in range(steps + 1)]
        return [(self.s - r, low), *bow, (self.s + r, low)]


def wall(f, m, mat, s0, s1, h0, h1, wins=(), o=0.0, deep=.24, edge=None):
    """A wall with one row of openings that have depth, glass and bars."""
    if not m.full:
        strip(f, m, mat, s0, s1, h0, h1, o)
        for w in wins:
            face(f, m, w.back, [(s, h, o + .04) for s, h in w.curve(0, 3)])
        return
    at = s0
    for w in sorted(wins, key=lambda w: w.s):
        a, b = w.s - w.w / 2, w.s + w.w / 2
        strip(f, m, mat, at, a, h0, h1, o)
        if w.h > h0 + .001:
            strip(f, m, mat, a, b, h0, w.h, o)
        line = w.curve()
        for p, q in zip(line[1:-1], line[2:-1]):
            face(f, m, mat, [(*p, o), (*q, o), (q[0], h1, o), (p[0], h1, o)])
        opening(f, m, w, o, deep, edge or mat)
        at = b
    strip(f, m, mat, at, s1, h0, h1, o)


def opening(f, m, w, o, deep, edge):
    """Reveals, glass and the bars before it."""
    line, n = w.curve(), f.norm(w.s)
    middle = w.h + w.high / 2
    for p, q in zip(line, line[1:] + line[:1]):
        ds, dh = w.s - (p[0] + q[0]) / 2, middle - (p[1] + q[1]) / 2
        if abs(p[0] - q[0]) < 1e-6:
            dh = 0
        face(f, m, edge, [(*p, o), (*q, o), (*q, o - deep), (*p, o - deep)], (n[2] * ds, dh, -n[0] * ds))
    face(f, m, w.back, [(*q, o - deep) for q in line])
    if w.back != GLASS:
        return
    inner = Win(w.s, w.h + .07, w.w - .14, w.high - .14, max(0, w.arch - .07)).curve()
    for a, b, c, d in zip(line, line[1:], inner[1:], inner):
        face(f, m, w.frame, [(*q, o - deep + .05) for q in (a, b, c, d)])
    cross = w.top - w.arch if w.arch else w.h + w.high * .66
    for a, b, h0, h1 in ((w.s - w.w / 2, w.s + w.w / 2, w.h, w.h + .07), (w.s - w.w / 2, w.s + w.w / 2, cross - .05, cross + .04),
                         (w.s - .05, w.s + .05, w.h, cross)):
        face(f, m, w.frame, [(a, h0, o - deep + .06), (b, h0, o - deep + .06), (b, h1, o - deep + .06), (a, h1, o - deep + .06)])


def ribbon(f, m, mat, inner, outer, o, o0=0.0):
    """A raised band between two lines of (s, h) points."""
    for a, b, c, d in zip(inner, inner[1:], outer[1:], outer):
        face(f, m, mat, [(*q, o) for q in (a, b, c, d)])
        if not m.full:
            continue
        n = f.norm(a[0])
        for p, q, k in ((d, c, 1), (a, b, -1)):
            ds, dh = (d[0] + c[0] - a[0] - b[0]) * k, (d[1] + c[1] - a[1] - b[1]) * k
            face(f, m, mat, [(*p, o), (*q, o), (*q, o0), (*p, o0)], (-n[2] * -ds, dh, n[0] * -ds))


def plate(f, m, mat, pts, o, o0=0.0):
    """A flat figure of (s, h) points with thickness."""
    for tri in triangulate(pts):
        face(f, m, mat, [(*q, o) for q in tri])
    if not m.full and o - o0 < .13:
        return
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1])) > 0 else -1
    for a, b in zip(pts, pts[1:] + pts[:1]):
        n, ds, dh = f.norm(a[0]), (b[1] - a[1]) * turn, (a[0] - b[0]) * turn
        face(f, m, mat, [(*a, o), (*b, o), (*b, o0), (*a, o0)], (n[2] * ds, dh, -n[0] * ds))


def disc(f, m, mat, s, h, r, o, o0=0.0, sides=8, flat=1.0):
    plate(f, m, mat, [(s + r * math.cos(2 * math.pi * k / sides), h + r * flat * math.sin(2 * math.pi * k / sides))
                      for k in range(sides)], o, o0)


def tube(m, mat, points, width=.13):
    for a, b in zip(points, points[1:]) if m.full else ():
        m.beam(mat, a, b, width)
