"""The carved stone portal of the Armenian trade house, its iron gate with an open wicket, and the wall lamps.

Photograph 04, taken straight on: opening 2.52 x 3.27 m with an elliptic head from 2.42 m, pilasters .45 m wide, spandrels with a
large flower each, seven flowers and ovals on the archivolt, a carved keystone; grid of iron strips over the plates of the gate.
"""
import math

from sight_kit import DOWN, UP, Frame, ball, ring
from armenian_trade_house_kit import GATE, IRON, PLINTH, WHITE, lattice

LEAF, STUD = 'metal_painted__343536', 'metal_painted__3e3f40'
SPRING, RISE, REVEAL = 2.42, .85, .49
WICKET = (.1, 1.1)                                             # from the middle of the gate towards the east


def ellipse(s, half, spring, rise, steps):
    return [(s + half * math.cos(math.pi * k / steps), spring + rise * math.sin(math.pi * k / steps)) for k in range(steps + 1)]


def arch_ring(m, f, s, y, w, spring, rise, wide, o):
    """A plain white portal: two pilasters with capitals and a band over the arch."""
    steps = 14 if m.full else 6
    for side in (-1, 1):
        a, b = sorted((s + side * w / 2, s + side * (w / 2 + wide)))
        f.block(m, WHITE, a, b, y - .6, y + spring, -REVEAL, o)
        f.block(m, WHITE, a - .06, b + .06, y + spring - .22, y + spring, -.1, o + .08)
    inner, outer = (ellipse(s, w / 2 + d, y + spring, rise + d, steps) for d in (0, wide - .04))
    for a, b, c, d in zip(inner, inner[1:], outer[1:], outer):
        m.face(WHITE, [f.p(*p, o) for p in (a, b, c, d)], f.out)
        m.face(WHITE, [f.p(*p, q) for p, q in ((d, o), (c, o), (c, 0), (d, 0))],
               (f.d[0] * (d[0] - s), d[1] - y - 1, f.d[1] * (d[0] - s)))
        m.face(WHITE, [f.p(*p, q) for p, q in ((a, o), (b, o), (b, -REVEAL), (a, -REVEAL))],
               (f.d[0] * (s - a[0]), -1, f.d[1] * (s - a[0])))


def flower(m, f, s, y, r, o, petals=6):
    """A flower in low relief: pointed petals round a boss."""
    n = petals * 2
    rim = [(s + r * (1 if k % 2 else .74) * math.cos(math.pi * k / petals),
            y + r * (1 if k % 2 else .74) * math.sin(math.pi * k / petals))
           for k in range(n)]
    boss = [(s + r * .3 * math.cos(math.pi * k / petals), y + r * .3 * math.sin(math.pi * k / petals)) for k in range(n)]
    for k in range(n):
        a, b, c, d = rim[k], rim[(k + 1) % n], boss[(k + 1) % n], boss[k]
        m.face(WHITE, [f.p(*a, o), f.p(*b, o), f.p(*c, o + r * .28), f.p(*d, o + r * .28)], f.out)
        if k % 2 == 0:
            e = boss[(k + 2) % n]
            m.face(WHITE, [f.p(*d, o + r * .28), f.p(*c, o + r * .28), f.p(*e, o + r * .28), f.p(s, y, o + r * .5)], f.out)


def oval(m, f, s, y, a, b, turn, o):
    """A smooth raised medallion."""
    c, d = math.cos(turn), math.sin(turn)
    at = lambda t, k: (s + (a * math.cos(t) * c - b * math.sin(t) * d) * k, y + (a * math.cos(t) * d + b * math.sin(t) * c) * k)
    for k in range(10):
        t0, t1 = math.pi * k / 5, math.pi * (k + 1) / 5
        m.face(WHITE, [f.p(*at(t0, 1), o), f.p(*at(t1, 1), o), f.p(*at(t1, .7), o + .035), f.p(*at(t0, .7), o + .035)], f.out)
        m.face(WHITE, [f.p(*at(t0, .7), o + .035), f.p(*at(t1, .7), o + .035), f.p(s, y, o + .045)], f.out)


def portal(m, f, s, y, foot):
    w, top, side, o = GATE[1] / 2, 3.78, GATE[1] / 2 + .45, .12
    curve = ellipse(s, w, y + SPRING, RISE, 18 if m.full else 6)
    for a, b in zip(curve, curve[1:]):
        m.face(WHITE, [f.p(*a, o), f.p(a[0], y + top, o), f.p(b[0], y + top, o), f.p(*b, o)], f.out)
        m.face(WHITE, [f.p(*a, o), f.p(*b, o), f.p(*b, -REVEAL), f.p(*a, -REVEAL)],
               (f.d[0] * (s - a[0]), -1, f.d[1] * (s - a[0])))
        if not m.full:                                         # the dark opening up to the curve
            m.face('plain__15130f', [f.p(s, y + SPRING, .07), f.p(*a, .07), f.p(*b, .07)], f.out)
    for k in (-1, 1):
        a, b = sorted((s + k * w, s + k * side))
        f.wall(m, WHITE, a, b, y + SPRING, y + top, o)
        e = s + k * side
        m.face(WHITE, [f.p(e, y + SPRING, 0), f.p(e, y + SPRING, o), f.p(e, y + top, o), f.p(e, y + top, 0)],
               (f.d[0] * k, 0, f.d[1] * k))
        f.block(m, WHITE, a, b, y + .3, y + SPRING - .2, -REVEAL, o + .02)
        f.block(m, PLINTH, a - .07, b + .07, foot, y + .22, -.1, o + .12)
        f.block(m, WHITE, a - .05, b + .05, y + .22, y + .36, -.1, o + .08)
        for low, high, out in ((-.24, -.12, .05), (-.12, -.06, .09), (-.06, 0, .13)):
            f.block(m, WHITE, a - out, b + out, y + SPRING + low, y + SPRING + high, -.1, o + out)
        m.solid(f.at(a, .05), f.at(b, .05), .2, foot, y + 3)
    m.face(WHITE, [f.p(s - side, y + top, 0), f.p(s + side, y + top, 0), f.p(s + side, y + top, o),
                   f.p(s - side, y + top, o)], UP)
    if m.full:
        carving(m, f, s, y, w, side, o)


def carving(m, f, s, y, w, side, o):
    for grow, thick in ((.03, .05), (.4, .045)):               # two rolls along the archivolt
        line = ellipse(s, w + grow, y + SPRING, RISE + grow * .92, 18)
        for a, b in zip(line, line[1:]):
            if max(a[1], b[1]) < y + 3.76:
                m.beam(WHITE, f.p(*a, o), f.p(*b, o), thick)
    on = lambda t: (s + (w + .21) * math.cos(t), y + SPRING + (RISE + .2) * math.sin(t))
    for k in range(9):
        t = math.pi * (k + .55) / 9.1
        if k == 4:
            continue
        p = on(t)
        if k % 2 == 0:
            flower(m, f, *p, .15, o)
        else:
            oval(m, f, *p, .2, .1, t + math.pi / 2, o)
    for k in (-1, 1):
        flower(m, f, s + k * (side - .3), y + 3.45, .25, o, 7)
        m.beam(WHITE, f.p(s + k * (side - .5), y + 3.62, o), f.p(s + k * (side - .85), y + 3.68, o), .05)
        c = s + k * (w + .225)
        for v, r in ((1.85, .12), (1.0, .12)):
            flower(m, f, c, y + v, r, o + .02)
        for v, h in ((2.1, .12), (1.42, .24), (.6, .2)):
            oval(m, f, c, y + v, h, .1, math.pi / 2, o + .02)
    for low, high, half, out in ((3.2, 3.32, .19, .2), (3.32, 3.66, .15, .27), (3.66, 3.8, .2, .33)):   # keystone
        f.block(m, WHITE, s - half, s + half, y + low, y + high, 0, out)
    for q in (-.1, 0, .1):
        m.beam(WHITE, f.p(s + q, y + 3.32, .26), f.p(s + q, y + 3.66, .3), .05)


def gate(m, f, s, y):
    """Two iron leaves under a lattice; people walk through the wicket of the eastern one. East is on the left of the front."""
    o, w, high = -.4, GATE[1] / 2, 2.52
    low = y + .07
    m.solid(f.at(s - WICKET[0] + .02, o), f.at(s + w, o), .06, y - .5, y + 3)
    if not m.full:
        return
    s0, s1 = s - WICKET[1], s - WICKET[0]
    parts = ((s + .004, s + w, low, y + high), (s1, s - .004, low, y + high), (s - w, s0, low, y + high),
             (s0, s1, y + 1.98, y + high))
    for a, b, y0, y1 in parts:
        f.block(m, LEAF, a, b, y0, y1, o - .03, o + .03)
    f.block(m, LEAF, s - w, s + w, y + high, y + high + .12, o - .05, o + .06)
    for a, b in ((s - .09, s - .02), (s + .02, s + .09), (s + w - .08, s + w - .01), (s - w + .01, s - w + .08)):
        f.block(m, STUD, a, b, low, y + high, o - .04, o + .045)
        for k in range(12):
            f.block(m, IRON, (a + b) / 2 - .015, (a + b) / 2 + .015, low + .1 + k * .2, low + .13 + k * .2, o, o + .06)
    strips(m, f, s + .1, s + w - .08, low, y + high, o + .032)
    strips(m, f, s - w + .08, s - .1, y + 2.02, y + high, o + .032)
    arc = lambda q: y + SPRING + RISE * math.sqrt(max(0, 1 - ((q - s) / w) ** 2)) - .01
    lattice(m, f, s, y + high + .12, GATE[1], .63, o, step=.17, slope=1.7, bar=.022, top=arc)
    leaf = Frame(f.at(s0, o - .04), f.at(s0 + .1, o - 1.0))    # the wicket, swung into the passage
    leaf.block(m, LEAF, -leaf.length / 2, leaf.length / 2, low + .05, y + 1.95, -.02, .02)


def strips(m, f, s0, s1, y0, y1, o):
    """Iron strips in a grid of diamonds over a plate."""
    lattice(m, f, (s0 + s1) / 2, y0, s1 - s0, y1 - y0, o, STUD, .36, 1.3, .03)


def wall_lamp(m, f, s, y, reach, size=1.0):
    """A lantern on a wrought scroll."""
    if not m.full:
        return
    path = [(0, 0), (.12, .3), (.1, .55), (.3, .85), (.62, .92), (.92, .8), (1, .6)]
    pts = [f.p(s, y + v, q * reach + .02) for q, v in path]
    for a, b in zip(pts, pts[1:]):
        m.beam(IRON, a, b, .035)
    for q, v in ((.05, .15), (.3, .7), (.5, .8)):
        ball(m, IRON, f.p(s, y + v, q * reach + .05), .05, 5)
    m.beam(IRON, f.p(s, y + 1.25, 0), f.p(s, y + .87, .5 * reach), .015)
    c, top = f.at(s, reach + .02), y + .58
    ring(m, IRON, c, [(.05 * size, top - .56 * size), (.09 * size, top - .5 * size)], 6, smooth=False)
    ring(m, 'plain__dfe3dc', c, [(.09 * size, top - .5 * size), (.17 * size, top - .14 * size)], 6, smooth=False)
    ring(m, 'metal_painted__3c4a43', c, [(.21 * size, top - .14 * size), (.07 * size, top - .02), (.01, top + .06)], 6,
         smooth=False)
    m.lid('metal_painted__3c4a43', [(c[0] + .21 * size * math.cos(math.pi * k / 3), c[1] + .21 * size * math.sin(math.pi * k / 3))
                                    for k in range(6)],
          top - .14 * size, DOWN)
