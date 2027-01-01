"""On the roof of the Rolle house: chimneys and flues, the hatch, the mast, two aerials, a dish."""
import math

from rolle_house_parts import CREAM, GLASS, IRON, PLASTIC, SOOT, TIN, UPPER, ZINC


def chimneys(m, f):
    """The tall plastered slab across the roof, three low ones, the flat-topped hatch."""
    for s0, s1, o0, o1, y0, y1 in ((8.03, 8.52, -2.2, -.36, 9.05, 11.42), (6.75, 7.2, -1.9, -1.2, 9.2, 9.98),
                                   (.95, 1.5, -1.9, -1.2, 9.2, 9.93), (12.55, 13.1, -1.9, -1.3, 9.2, 10.0)):
        f.block(m, UPPER, s0, s1, y0, y1, o0, o1)
        f.block(m, CREAM, s0 - .05, s1 + .05, y1, y1 + .08, o0 - .05, o1 + .05)
    f.block(m, SOOT, 10.95, 12.15, 9.2, 10.08, -2.5, -1.35)
    f.block(m, TIN, 10.75, 12.35, 10.08, 10.15, -2.7, -1.15)
    f.block(m, UPPER, 8.0, 8.57, 9.1, 10.62, -2.23, -.33)    # the lower half of the slab is thicker
    f.block(m, CREAM, 7.5, 7.72, 9.2, 10.24, -1.62, -1.4)
    if m.full:                                             # two zinc flues in its back end, the window of the hatch
        for s, o, top in ((8.2, -1.99, 12.0), (8.2, -1.58, 11.9)):
            f.tube(m, ZINC, [(s, 11.45, o), (s, top, o)], .11)
        f.block(m, GLASS, 11.6, 12.05, 9.62, 10.02, -1.4, -1.33)
        f.block(m, PLASTIC, 11.18, 11.24, 9.62, 10.02, -1.4, -1.31)


def aerials(m, f):
    """A tall mast and two television aerials."""
    m.beam(IRON, f.p(11.5, 9.3, -1.08), f.p(11.62, 16.0, -1.08), .04)
    yagi(m, f, 11.72, 11.75, -1.08)
    for s, y in ((7.45, 11.6), (14.0, 11.0)):
        m.beam(IRON, f.p(s, 9.2, -1.9), f.p(s, y, -1.9), .035)
        yagi(m, f, s, y - .3, -1.9)


def yagi(m, f, s, y, o):
    """An upright aerial: short rods one over another."""
    m.beam(IRON, f.p(s - .12, y, o), f.p(s + .12, y, o), .02)
    m.beam(IRON, f.p(s, y - .45, o + .05), f.p(s, y + .45, o + .05), .025)
    for k in range(6):
        m.beam(IRON, f.p(s - .22, y - .42 + .165 * k, o + .05), f.p(s + .22, y - .42 + .165 * k, o + .05), .012)


def dish(m, f):
    """A white dish south of the hatch, turned to the south; seen in rolle/00 only."""
    c, r, n = f.p(10.42, 10.05, -1.5), .34, (-.32, .4, .86)
    side = (n[2] / math.hypot(n[0], n[2]), 0, -n[0] / math.hypot(n[0], n[2]))
    up = (n[1] * side[2], n[2] * side[0] - n[0] * side[2], -n[1] * side[0])
    at = lambda a, q, lift: tuple(c[k] + q * (side[k] * math.cos(a) + up[k] * math.sin(a)) + n[k] * lift for k in range(3))
    for k in range(14):
        a, b = 2 * math.pi * k / 14, 2 * math.pi * (k + 1) / 14
        for sign, sink in ((1, 0), (-1, .015)):
            out = tuple(sign * v for v in n)
            m.face(PLASTIC, [at(a, 0, -.1 - sink), at(a, r * .6, -.065 - sink), at(b, r * .6, -.065 - sink)], out)
            m.face(PLASTIC, [at(a, r * .6, -.065 - sink), at(a, r, -sink), at(b, r, -sink), at(b, r * .6, -.065 - sink)], out)
        rim = at((a + b) / 2, r, 0)
        m.face(PLASTIC, [at(a, r, 0), at(b, r, 0), at(b, r, -.015), at(a, r, -.015)], tuple(p - q for p, q in zip(rim, c)))
    m.beam(ZINC, at(0, 0, -.115), f.p(10.42, 9.3, -1.62), .045)
    m.beam(ZINC, at(-math.pi / 2, r, -.01), at(0, 0, .3), .02)
    m.beam(ZINC, at(0, 0, .28), at(0, 0, .36), .06)
