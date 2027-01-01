"""Windows and doors of the People's House: arched, square, half-round, blind; frames and leaves."""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import slab
from commercial_bank_windows import bars
from pushkin_house_parts import CREAM, DOOR, FRAME, GLASS, ROSE, SILL
from sight_kit import Hole


class Round(Hole):
    """An opening under a half circle."""

    def __init__(self, s, y, w, h, back=GLASS, deep=.25):
        super().__init__(s, y, w, h, w / 2, back=back, deep=deep)

    def top(self, grow=0.0, steps=6):
        return super().top(grow, 10 if steps >= 6 else 4)


def hoop(m, f, s, y, r0, r1, o0, o1, mat=ROSE, foot=0.0):
    """A flat raised band round a half circle, with straight legs `foot` metres long."""
    steps = 8 if m.full else 4
    line = lambda r: [(s + r, y - foot)] * (foot > 0) + [(s + r * math.cos(math.pi * k / steps),
                                                          y + r * math.sin(math.pi * k / steps))
                                                        for k in range(steps + 1)] + [(s - r, y - foot)] * (foot > 0)
    inner, outer = line(r0), line(r1)
    for a, b, c, d in zip(inner, outer, outer[1:], inner[1:]):
        m.face(mat, [f.p(*q, o1) for q in (a, b, c, d)], f.out)
        for p, q, sign in ((b, c, 1), (a, d, -1)) if m.full else ():
            u, v = sign * ((p[0] + q[0]) / 2 - s), sign * max((p[1] + q[1]) / 2 - y, 0)
            m.face(mat, [f.p(*p, o1), f.p(*q, o1), f.p(*q, o0), f.p(*p, o0)], (f.d[0] * u, v, f.d[1] * u))


def arched(m, f, s, y, w, h, o=0.0, deep=.25, mat=FRAME):
    """An arched window: a fan of thin bars in its head, a middle post, a rail at 0.4 of the straight part."""
    at, spring = o - deep + .06, h - w / 2
    if m.full:
        bars(m, f, s, y, w, spring, [(0, 0, spring)], [spring * .4, spring - .06], o=at, mat=mat)
        rim = [[(s + r * math.cos(math.pi * k / 10), y + spring + r * math.sin(math.pi * k / 10)) for k in range(11)]
               for r in (w / 2, w / 2 - .08)]
        for a, b, c, d in zip(rim[0], rim[0][1:], rim[1][1:], rim[1]):
            m.face(mat, [f.p(*q, at) for q in (a, b, c, d)], f.out)
        for k in range(1, 5):                            # thin pale bars between the panes
            c, d = math.cos(math.pi * k / 5), math.sin(math.pi * k / 5)
            line = [(s + q * c - e * d, y + spring + q * d + e * c) for q, e in
                    ((w * .24, -.012), (w * .46, -.012), (w * .46, .012), (w * .24, .012))]
            m.face('metal_painted__8c8a84', [f.p(*q, at - .02) for q in line], f.out)
    return Round(s, y, w, h, deep=deep)


def square(m, f, s, y, w, h, o=0.0, deep=.22, post=True):
    """A square window with a rail at 0.7 of its height."""
    bars(m, f, s, y, w, h, [(0, 0, h * .7)] if post else [], [h * .7, h - .07], .08, o - deep + .06, FRAME)
    return Hole(s, y, w, h, back=GLASS, deep=deep)


def border(m, f, s, y0, y1, w, side=.28, o=0.0, foot=True, mat=ROSE):
    """A flat moulded frame round a square opening; `foot`: a sill under it."""
    for k in (-1, 1):
        a, b = sorted((s + k * w / 2, s + k * (w / 2 + side)))
        slab(m, f, mat, a, b, y0, y1, o + .06, o)
    slab(m, f, mat, s - w / 2 - side, s + w / 2 + side, y1, y1 + side, o + .06, o)
    if m.full:
        slab(m, f, mat, s - w / 2 - side - .04, s + w / 2 + side + .04, y1 + side * .72, y1 + side * 1.08, o + .11, o)
    if foot:
        slab(m, f, mat, s - w / 2 - side, s + w / 2 + side, y0 - .18, y0 - .03, o + .06, o)
        slab(m, f, SILL, s - w / 2 - .05, s + w / 2 + .05, y0 - .03, y0 + .01, o + .13, o - .1)


def door(m, f, s, w, h, y=0.0, o=0.0, glazed=False):
    """Two panelled leaves under a row of small panes, or glazed leaves."""
    at = o - .3
    if m.full:
        slab(m, f, FRAME, s - .03, s + .03, y, y + h * .8, at + .05, at)
        slab(m, f, FRAME, s - w / 2, s + w / 2, y + h * .8, y + h * .84, at + .05, at)
        for k in range(4):
            x = s + w * (k - 1.5) / 4
            quad(m, f, GLASS, x - w * .1, x + w * .1, y + h * .86, y + h * .97, at + .02)
        for k in (-1, 1):
            for low, high in ((.05, .3), (.34, .76)):
                a, b = s + k * w * .25 - w * .17, s + k * w * .25 + w * .17
                pane = glazed and low > .1
                slab(m, f, GLASS if pane else DOOR, a, b, y + h * low, y + h * high, at + (.02 if pane else .035), at)
        slab(m, f, 'metal_painted__9b8a5c', s + .07, s + .1, y + 1.0, y + 1.25, at + .1, at)
    return Hole(s, y + .025, w, h - .025, back=FRAME if glazed else DOOR, deep=.3)     # a threshold over the paving


def fan(m, f, s, y, r=.66, o=0.0):
    """A half-round window in a raised moulding over a square one."""
    if m.full:
        for k in (1, 2, 3, 4):
            c, d = math.cos(math.pi * k / 5), math.sin(math.pi * k / 5)
            line = [(s + q * c - e * d, y + q * d + e * c) for q, e in ((.1, -.02), (r, -.02), (r, .02), (.1, .02))]
            m.face(FRAME, [f.p(*q, o - .14) for q in line], f.out)
    for r0, r1, up in ((r, r + .26, .07), (r + .14, r + .27, .12)):
        hoop(m, f, s, y, r0, r1, o, o + up)
    return Round(s, y, 2 * r, r, deep=.2)


def blind(m, f, s, y, w, h):
    """A blind arch in a raised band; the hole goes to the wall."""
    hoop(m, f, s, y + h - w / 2, w / 2, w / 2 + .16, 0, .06, foot=h - w / 2)
    return Round(s, y, w, h, back=CREAM, deep=.14)
