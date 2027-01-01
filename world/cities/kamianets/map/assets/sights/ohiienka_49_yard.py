"""The fence on the left of Ohiienka street 49: a piece of pink wall, two brick posts under green tiles, a gate and a wicket."""
import math

from ohiienka_49_kit import BRICK, IRON, RED, STRING, plate
from shevchenka_17_kit import spiral, wire
from sight_kit import UP

LINE = -.14                                                 # metres behind the front of the house
END, POSTS, HALF = -6.62, ((-5.94, -5.3), (-1.72, -1.16)), .27
GREEN = 'roof_metal_tile__47664f'
GATE, WICKET = (POSTS[0][1] + .03, POSTS[1][0] - .03), (POSTS[1][1] + .03, -.12)


def fence(m, f):
    for a, b in POSTS:
        f.block(m, BRICK, a, b, f.foot, 2.1, LINE - HALF, LINE + HALF)
        cap(m, f, a, b)
    a, b = END, POSTS[0][0]
    f.block(m, RED, a, b, f.foot, 1.9, LINE - .12, LINE + .12)
    f.block(m, STRING, a, b, 1.9, 1.95, LINE - .15, LINE + .15)
    for k in range(5) if m.full else ():
        plate(m, f, RED, a, b, .3 + .32 * k, .58 + .32 * k, LINE + .12, LINE + .15)
    if m.full:
        comb(m, f, a, b, 1.95, lambda t: 2.22 + .16 * t, 4)
    middle = sum(GATE) / 2
    leaf(m, f, GATE[0], middle - .02, lambda t: 1.92 + .46 * math.sin(math.pi / 2 * t), 12)
    leaf(m, f, middle + .02, GATE[1], lambda t: 1.92 + .46 * math.cos(math.pi / 2 * t), 12)
    leaf(m, f, *WICKET, lambda t: 1.7 + .32 * math.sin(math.pi * t), 7)
    m.solid(f.at(END, LINE), f.at(-.02, LINE), .15, f.y + f.foot, f.y + 2.3)


def cap(m, f, a, b):
    """Green metal tiles, falling to the street and to the yard."""
    s0, s1, reach, low, top = a - .12, b + .12, HALF + .16, 2.08, 2.3
    d, n = f.f.d, f.f.out
    for sign in (1, -1):
        edge = LINE + sign * reach
        m.face(GREEN, [f.p(s0, top, LINE), f.p(s1, top, LINE), f.p(s1, low, edge), f.p(s0, low, edge)], UP)
        for k in range(4) if m.full else ():
            s = s0 + (s1 - s0) * (k + .5) / 4
            m.beam(GREEN, f.p(s, top + .01, LINE), f.p(s, low + .01, edge + sign * .01), .1, .04)
    m.face(GREEN, [f.p(s0, low, LINE - reach), f.p(s1, low, LINE - reach), f.p(s1, low, LINE + reach),
                   f.p(s0, low, LINE + reach)], (0, -1, 0))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(GREEN, [f.p(s, low, LINE - reach), f.p(s, low, LINE + reach), f.p(s, top, LINE)], (d[0] * sign, 0, d[1] * sign))


def spear(m, f, s, y):
    """The point of a bar."""
    d, n = f.f.d, f.f.out
    for sign in (1, -1):
        m.face(IRON, [f.p(s - .022, y + .04, LINE), f.p(s, y, LINE), f.p(s + .022, y + .04, LINE), f.p(s, y + .15, LINE)],
               tuple(sign * k for k in n))
        m.face(IRON, [f.p(s, y + .04, LINE - .022), f.p(s, y, LINE), f.p(s, y + .04, LINE + .022), f.p(s, y + .15, LINE)],
               (d[0] * sign, 0, d[1] * sign))


def comb(m, f, a, b, low, top, count):
    """The low arch of scrolls and points on the wall."""
    at = lambda t: a + (b - a) * t
    for k in range(count):
        m.beam(IRON, f.p(at(k / count), top(k / count), LINE), f.p(at((k + 1) / count), top((k + 1) / count), LINE), .035)
        s = at((k + .5) / count)
        m.beam(IRON, f.p(s, low, LINE), f.p(s, top((k + .5) / count) + .1, LINE), .02)
        spear(m, f, s, top((k + .5) / count) + .1)
        wire(m, f, IRON, spiral(s + .06, low + .13, .06, 1, 180, 1.2, 7), LINE, .02)


def leaf(m, f, a, b, top, count):
    """One leaf of the gate: a frame, bars that end in points over the arch, two rows of rings, scrolls between the bars."""
    at = lambda t: a + (b - a) * t
    steps = count if m.full else 3
    for drop in (0, .16) if m.full else (.08,):
        for k in range(steps):
            m.beam(IRON, f.p(at(k / steps), top(k / steps) - drop, LINE),
                   f.p(at((k + 1) / steps), top((k + 1) / steps) - drop, LINE), .03)
    for t in (0, 1):
        m.beam(IRON, f.p(at(t), .06, LINE), f.p(at(t), top(t), LINE), .05)
    for y in (.12, .78, .92) if m.full else (.12, .85):
        m.beam(IRON, f.p(a, y, LINE), f.p(b, y, LINE), .03)
    for k in range(1, steps if m.full else 5):
        t = k / (steps if m.full else 5)
        m.beam(IRON, f.p(at(t), .12, LINE), f.p(at(t), top(t) + (.12 if m.full else 0), LINE), .02 if m.full else .03)
        if m.full:
            spear(m, f, at(t), top(t) + .12)
    step = (b - a) / count
    for k in range(count) if m.full else ():
        s, t = at((k + .5) / count), (k + .5) / count
        ring = [(math.cos(math.pi * j / 3), math.sin(math.pi * j / 3)) for j in range(7)]
        for y in (top(t) - .08, .85):
            wire(m, f, IRON, [(s + step * .4 * u, y + .055 * v) for u, v in ring], LINE, .014, True)
        if k % 3 == 1:
            for y, high in ((1.32, .2), (.45, .16)):         # the drop of two scrolls between two bars
                for side in (-1, 1):
                    drop = [(s, y - high * 1.3), (s + side * step * .42, y - high * .5), (s + side * step * .2, y),
                            (s + side * step * .42, y + high * .5),
                            (s, y + high * 1.3)]
                    wire(m, f, IRON, drop, LINE, .018, True)
            for side in (-1, 1):
                wire(m, f, IRON, spiral(s + side * step * .24, top(t) - .3, step * .23, side, 0, 1.1, 7), LINE, .014, True)
