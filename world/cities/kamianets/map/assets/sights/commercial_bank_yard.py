"""Before the former commercial bank: the steps between brick walls, the iron fence on white posts, the gate, the balcony grille.

The posts were placed by crossing the views of photographs 05, 09, 10 and 13. guess: the fence along the street south of
the gate past its first bays (12 shows a long row of the same posts), the short piece from its last post to the wing, shrubs.
"""
import math

from commercial_bank_parts import BRICK, IRON, STEP, WHITE, Side
from sight_kit import bush, leaves, ring

CAP, WALL = 'metal_painted__8a9297', 'stone_rubble__a39c8c'
STREET = 3.1                                          # the line of the fence
LANE = ((-8.6, -.95), (-1.6, -15.5))                  # the fence along the lane


def wire(m, f, a, b, wide=.02, o=0.0):
    """A flat iron bar between (s, y) points, seen from both sides."""
    long = math.dist(a, b)
    u, v = (a[1] - b[1]) / long * wide / 2, (b[0] - a[0]) / long * wide / 2
    pts = [f.p(a[0] - u, a[1] - v, o), f.p(b[0] - u, b[1] - v, o), f.p(b[0] + u, b[1] + v, o), f.p(a[0] + u, a[1] + v, o)]
    for k in (1, -1):
        m.face(IRON, pts, tuple(k * q for q in f.out))


def hoop(m, f, s, y, r, wide=.03, o=.0, steps=14):
    pts = [(s + r * math.cos(2 * math.pi * k / steps), y + r * math.sin(2 * math.pi * k / steps)) for k in range(steps + 1)]
    for a, b in zip(pts, pts[1:]):
        wire(m, f, a, b, wide, o)


def lattice(m, f, s0, s1, y0, y1, step=.27):
    """Crossed bars in a frame."""
    high, wide = y1 - y0, s1 - s0
    count = int((wide + high) / step)
    for k in range(1, count + 1):
        x = (wide + high) * k / (count + 1)
        a, b = (max(0, x - high), min(high, x)), (min(wide, x), max(0, x - wide))
        wire(m, f, (s0 + a[0], y0 + a[1]), (s0 + b[0], y0 + b[1]))
        wire(m, f, (s1 - a[0], y0 + a[1]), (s1 - b[0], y0 + b[1]))


def grille(m, f, s0, s1, y, high=1.05, medal=True, disc=True):
    """A bay of the fence: lattice, a band of rings, short pickets, a round medallion or a plain bar in the middle."""
    if not m.full:                                       # from afar the rails and a few uprights
        for h in (.06, high - .1):
            wire(m, f, (s0, y + h), (s1, y + h), .05)
        count = max(2, round((s1 - s0) / .7)) if medal else 0
        for j in range(1, count):
            wire(m, f, (s0 + (s1 - s0) * j / count, y), (s0 + (s1 - s0) * j / count, y + high), .06)
        return
    bar = lambda h, t=.035: m.beam(IRON, f.p(s0, y + h), f.p(s1, y + h), t)
    bar(high - .1)
    bar(.06)
    bar(high - .27, .025)
    lattice(m, f, s0, s1, y + .06, y + high - .27)
    count = max(2, round((s1 - s0) / .2))
    for k in range(count):
        s = s0 + (s1 - s0) * (k + .5) / count
        wire(m, f, (s, y + high - .27), (s, y + high + .08), .022)
        if medal:
            hoop(m, f, s, y + high - .185, .07, .018, .0, 5)
    if not disc:
        wire(m, f, ((s0 + s1) / 2, y), ((s0 + s1) / 2, y + high + .2), .04, .02)
    elif medal and s1 - s0 > 1.6:
        s, r = (s0 + s1) / 2, (high - .35) / 2
        h = y + .05 + r
        hoop(m, f, s, h, r, .05, .02)
        hoop(m, f, s, h, r * .74, .03, .02)
        wire(m, f, (s, y), (s, y + high + .2), .04, .02)
        for k in (-1, 1):
            hoop(m, f, s + k * .11, h - .08, .09, .025, .02, 8)


def post(m, c, y, height, half=.22, turn=(1.0, 0.0), foot=None):
    """A white post under a zinc pyramid."""
    foot = y - .9 if foot is None else foot
    m.box(WHITE, c, turn, half, half, foot, y + height)
    if m.full:
        m.box(WHITE, c, turn, half + .05, half + .05, y + height, y + height + .09, bottom=True)
    a = math.pi / 4 - math.atan2(turn[1], turn[0])
    ring(m, CAP, c, [((half + .09) * 1.414, y + height + .09 * m.full), (.02, y + height + .36)], 4, turn=a, smooth=False)
    m.solid((c[0] - half, c[1]), (c[0] + half, c[1]), half, foot, y + height + .3)


def run(m, ground, a, b, bays, first=True, last=True, tips=None, medal=True, discs=()):
    """Posts from a to b on a low wall, iron between them. Their tips follow the ground or a line between two heights;
    `discs`: the bays with a medallion, () for all."""
    line = Side(a, b)
    step = line.length / bays
    tip = lambda k: tips[0] + (tips[1] - tips[0]) * k / bays if tips else ground(*line.at(step * k)) + 1.91
    for k in range(bays + 1):
        c = line.at(step * k)
        if (k or first) and (k < bays or last):
            post(m, c, tip(k) - .36, 0, turn=line.d, foot=ground(*c) - .9)
        if k == bays:
            break
        ends = [line.at(step * k), line.at(step * (k + 1))]
        level = min(tip(k), tip(k + 1))
        top, low = max(level - 1.6, max(ground(*p) for p in ends) + .02), min(ground(*p) for p in ends) - .8
        s0, s1 = step * k + .2 * bool(k or first), step * (k + 1) - .2 * bool(k + 1 < bays or last)
        line.block(m, WALL, s0, s1, low, top, -.16, .16)
        grille(m, line, s0, s1, top + .03, level - .42 - top, medal, not discs or k in discs)
        m.solid(line.at(s0), line.at(s1), .16, low, top + 1.1)


def steps(m, ground):
    """Six bowed steps before the door between brick walls."""
    foot = min(ground(9.4, 3), ground(12, 3.3), ground(15, 3)) - .5
    street = ground(12.2, 3.4)
    count = max(3, round(-street / .155))
    for k in range(count):
        top, front = street + (-.03 - street) * (k + 1) / count, 2.75 - (2.75 - 1.15) * k / (count - 1)
        parts = 10 if m.full else 2
        arc = [(9.72 + 5.1 * q / parts, front + .45 * (1 - (2 * q / parts - 1) ** 2)) for q in range(parts + 1)]
        shape = [(9.72, .0), *arc, (14.82, .0)]
        m.lid(STEP, shape, top)
        for a, b in zip(arc, arc[1:]):
            m.panel(STEP, a, b, foot if not k else top - .25, top)
    for x, end in ((9.52, 3.05), (15.02, 2.75)):
        m.box(BRICK, (x, end / 2), (0, 1), end / 2, .19, foot, .6)
        m.box(STEP, (x, end / 2), (0, 1), end / 2 + .05, .24, .6, .68, bottom=True)
        m.box(BRICK, (x, end - .1), (0, 1), .27, .27, foot, .72)
        m.solid((x, 0), (x, end), .2, foot, .72)
    m.deck(2.45, (12.27, 3.6, street), (12.27, 1.45, -.03), (12.27, .1, -.03))


def gate(m, ground):
    """The iron gate south of the house: two leaves under a sagging rail."""
    a, b = (27.45, STREET), (31.0, STREET)
    for c in (a, b):
        post(m, c, ground(*c), 1.95, .27)
    f, y = Side(a, b), max(ground(*a), ground(*b)) + .08
    for k, (s0, s1) in enumerate(((.32, 1.74), (1.8, 3.23))):
        rise = lambda s: y + 1.35 + .35 * math.sin(math.pi * (s - .32) / 2.91)
        for s in (s0, s1):
            m.beam(IRON, f.p(s, y), f.p(s, rise(s)), .05)
        parts = 5 if m.full else 1
        for q in range(parts):
            u, v = s0 + (s1 - s0) * q / parts, s0 + (s1 - s0) * (q + 1) / parts
            m.beam(IRON, f.p(u, rise(u)), f.p(v, rise(v)), .045)
        for h in (.06, 1.15):
            m.beam(IRON, f.p(s0, y + h), f.p(s1, y + h), .035)
        if m.full:
            lattice(m, f, s0, s1, y + .06, y + 1.15)
            for q in range(1, 7):
                s = s0 + (s1 - s0) * q / 7
                wire(m, f, (s, y + 1.15), (s, rise(s)), .022)
            hoop(m, f, (s0 + s1) / 2, y + .6, .3, .04, .02)
    m.solid(f.at(.3), f.at(3.25), .1, y - .5, y + 1.8)


def balcony(m, f):
    """The balcony of the southern part: a slab on a sloped cove and a wrought grille."""
    s0, s1, top, out = 1.19, 5.49, 3.86, 1.12
    f.block(m, WHITE, s0, s1, top - .2, top, 0, out)
    under = 'plaster_worn__cfc7b6'
    f.block(m, CAP, s0 - .03, s1 + .03, top, top + .03, 0, out + .04)
    low = [(s0 + .1, top - .2, out - .08), (s1 - .1, top - .2, out - .08), (s1 - .45, top - .52, .0), (s0 + .45, top - .52, .0)]
    m.face(under, [f.p(*p) for p in low], (0, -1, .1))
    for a, b, k in ((low[0], low[3], -1), (low[1], low[2], 1)):
        m.face(under, [f.p(*a), f.p(*b), f.p(b[0], top - .2, 0)], (k, -.5, 0))
    for a, b in ((f.at(s0 + .15, .05), f.at(s0 + .15, out - .06)), (f.at(s0 + .15, out - .06), f.at(s1 - .15, out - .06)),
                 (f.at(s1 - .15, out - .06), f.at(s1 - .15, .05))):
        side = Side(a, b)
        for h in (.08, .95):
            m.beam(IRON, side.p(0, top + h), side.p(side.length, top + h), .035)
        for s in (0, side.length):
            m.beam(IRON, side.p(s, top), side.p(s, top + .98), .035)
        if m.full:
            lattice(m, side, 0, side.length, top + .08, top + .95, .17)
            if side.length > 2:
                mid = side.length / 2
                hoop(m, side, mid, top + .5, .41, .05, .02, 18)
                for k in (-1, 1):
                    hoop(m, side, mid + k * .15, top + .34, .14, .03, .02, 10)
                    hoop(m, side, mid + k * .12, top + .66, .1, .03, .02, 8)
                    hoop(m, side, mid + k * (mid - .3), top + .5, .2, .03, .02, 10)
                wire(m, side, (mid, top + .1), (mid, top + .9), .035, .02)


def garden(m, ground):
    """Steps, fences, gate and a few shrubs."""
    steps(m, ground)
    run(m, ground, (-8.2, STREET), (6.55, STREET), 5, tips=(.44, 1.01), discs=(1, 3))
    run(m, ground, (6.77, STREET), (9.3, STREET), 1, False, False, tips=(1.01, 1.09))
    run(m, ground, (15.25, 2.7), (20.4, 2.7), 1, False, False, tips=(1.09, 1.14))
    run(m, ground, LANE[0], (-8.2, STREET), 1, True, False, tips=(.36, .44))
    run(m, ground, LANE[1], LANE[0], 6, True, False, tips=(.36, .36), discs=(0, 2, 4))    # a retaining wall under it
    run(m, ground, (2.4, LANE[1][1]), LANE[1], 1, False, False, tips=(.36, .36), discs=(1,))
    gate(m, ground)
    run(m, ground, (31.0, STREET), (57.0, STREET), 9, False, medal=False)
    for x, z, h in ((-3.6, -6.5, 1.9), (-5.6, -1.6, 1.5), (18.2, 1.4, 1.7)):
        bush(m, (x, z), h)
    for x, z, r, h in ((-3.0, 1.6, .5, .55), (5.2, 1.7, .45, .5), (7.8, 1.6, .5, .55), (-.6, -11.0, .55, .6),
                       (16.4, 1.5, .4, .45)):
        leaves(m, (x, z), ground(x, z) - .05, r, h)
