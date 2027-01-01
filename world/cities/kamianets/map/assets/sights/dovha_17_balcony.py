"""The iron balcony of Dovha street 17: a shallow floor on two scrolled brackets, a railing of crossed bars and scrolls."""
import math

from dovha_17_parts import IRON, scroll, shade, strip
from sight_kit import Frame


def balcony(m, f):
    """A shallow iron balcony before the glazed door; its floor is hung on two scrolled brackets."""
    s0, s1, out, floor, rail = 2.95, 4.68, .66, 3.68, 4.62
    f.block(m, shade(IRON, 1.2), s0, s1, floor - .09, floor, -.03, out)
    sides = [Frame(f.at(s0, out), f.at(s1, out)), Frame(f.at(s0, 0), f.at(s0, out)), Frame(f.at(s1, out), f.at(s1, 0))]
    for g in sides:
        railing(m, g, f.y + floor, f.y + rail)
    m.solid(f.at(s0, out - .1), f.at(s1, out - .1), .1, f.y + floor, f.y + rail)
    if not m.full:
        return
    for s in (s0 + .12, s1 - .12):
        g = Side(f, s)
        scroll(m, g, .32, floor - .24, .13, 1, 1.4, 0, .025)
        scroll(m, g, .12, floor - .5, .09, -1, .6, 0, .025)
        strip(m, g, [(out - .05, floor - .1), (.42, floor - .16), (.2, floor - .34), (.1, floor - .62)], .03, 0)


class Side:
    """A plane square to the wall: metres out of it for `s`."""

    def __init__(self, f, s):
        self.f, self.y = Frame(f.at(s, 0), f.at(s, 1)), f.y

    def p(self, s, y, o=0.0):
        return self.f.p(s - .5, self.y + y, o)


class Strip(Side):
    def __init__(self, g, y):
        self.f, self.y = g, y


def railing(m, g, y0, y1):
    """Hoop work: a band of scrolls under the rail, crossed bars with hearts, scrolls at the foot."""
    half = g.length / 2
    for y, t in ((y0 + .06, .025), (y1 - .2, .02), (y1 - .02, .045)):
        g.block(m, IRON, -half, half, y - t / 2, y + t / 2, -.018, .018)
    n = max(2, round(g.length / .22)) if m.full else max(1, round(g.length / .45))
    for k in range(n + 1):
        s = -half + g.length * k / n
        g.block(m, IRON, s - .009, s + .009, y0, y1, -.009, .009) if m.full or k % 2 == 0 else None
    if not m.full:
        return
    h = Strip(g, 0.0)
    h.p = lambda s, y, o=0.0: g.p(s, y, o)
    for k in range(n):
        a, b = -half + g.length * k / n, -half + g.length * (k + 1) / n
        c, w = (a + b) / 2, (b - a) / 2
        for q in (-1, 1):
            strip(m, h, [(c + q * w, y0 + .1), (c - q * w, y0 + .42), (c + q * w, y1 - .22)], .014, .006 * q)
            scroll(m, h, c + q * w * .5, y1 - .11, .055, q, math.pi / 2, 0, .014, 4.8, 7)
            scroll(m, h, c + q * w * .5, y0 + .15, .055, -q, -math.pi / 2, 0, .014, 4.8, 7)
