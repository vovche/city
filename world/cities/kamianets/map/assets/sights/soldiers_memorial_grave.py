"""The second bed of the common grave: slabs of names among ferns (photograph c12-hrush-74/03)."""
import math
import random

from memory_square_parts import draped
from sight_kit import shade
from soldiers_memorial_parts import SOIL, Plot, both, columbine, fern, names

WOOL, PINK = 'plain__1d3a33', 'plain__c76bb0'
SLABS = (-2.4, .6, 3.6)


def west(m, plot):
    """Three slabs in a row among ferns, their feet to the reader, who stands at -b; bare litter round each."""
    for k, a in enumerate(SLABS):
        rim = [plot.at(a + .1 + .98 * math.cos(.7 * j + k), .68 + 1.16 * math.sin(.7 * j + k)) for j in range(9)]
        draped(m, SOIL, plot.grade, [rim], .025)
        names(m, Plot(plot.grade, plot.at(a, .75), tuple(-v for v in plot.u)), 40 + k, 29 - k, False)
    dice = random.Random(4)
    for k in range(112 if m.full else 17):
        a, b = -3.9 + 9.0 * ((k * .618034) % 1), -.2 + 4.3 * ((k * .7548777) % 1)
        near = min(abs(a - s) for s in SLABS)
        if near < .95 and b < 2.0:
            continue
        high = dice.uniform(.42, .62) if b < 2.3 else dice.uniform(.6, .85)
        fern(m, plot.at(a, b), plot.level(a, b) - .03, .55 if m.full else .9, high, k, 6 if m.full else 4)
    for s in SLABS if m.full else ():                      # smaller plants that lean over the edges of the slab
        for k, (a, b) in enumerate(((-.5, 1.78), (-.1, 1.9), (.3, 1.8), (.68, 1.7), (-.82, 1.35), (-.85, .85),
                                    (-.8, .3), (1.0, 1.2), (1.05, .5), (-.35, -.12), (.25, -.15))):
            low = b < 0
            fern(m, plot.at(s + a, b), plot.level(s + a, b) - .03, .2 if low else .38, .16 if low else .42,
                 k + round(9 * s), 4)
    for k, (a, b) in enumerate(((-.9, .5), (2.1, 1.1), (1.9, 2.6), (4.5, .2)) if m.full else ()):
        columbine(m, plot.at(a, b), plot.level(a, b), .75, k)
    for k, (a, b) in enumerate(((1.5, .95), (4.55, 1.5)) if m.full else ()):
        cornflower(m, plot.at(a, b), plot.level(a, b), .62, k)
    hoop(m, plot, SLABS[1], 1.5)


def hoop(m, plot, a, b):
    """The little wreath of green tinsel that stands behind the head of a slab: only its arch is seen."""
    y = plot.level(a, b) + .24
    count = 12 if m.full else 5
    line = [(a - .26 * math.cos(math.pi * k / count), .15 * math.sin(math.pi * k / count)) for k in range(count + 1)]
    for p, q in zip(line, line[1:]):
        ends = [(*plot.at(e[0], b), y + e[1]) for e in (p, q)]
        m.beam(WOOL, *((x, h, z) for x, z, h in ends), .075)
    foot = plot.at(a, b + .03)
    m.beam(WOOL, (foot[0], y - .35, foot[1]), (foot[0], y + .12, foot[1]), .02)
    out = (plot.u[0], 0, plot.u[1])
    for k in range(260 if m.full else 0):
        t, turn = math.pi * (k * .618034 % 1), math.tau * (k * .7548777 % 1)
        spot = lambda r, e: (a - (.26 + r * math.cos(turn)) * math.cos(t + e), b + r * math.sin(turn),
                             y + (.15 + r * math.cos(turn)) * math.sin(t + e))
        tri = [(x, h, z) for x, z, h in ((*plot.at(p, q), h) for p, q, h in (spot(.03, -.05), spot(.03, .05),
                                                                             spot(.066, 0)))]
        both(m, shade(WOOL, (.8, 1.2, 1.9)[k % 3]), tri, (out[0] * .3 + .01, .4, out[2] + .8))


def cornflower(m, c, y, high, seed):
    """A pink head of narrow petals on a tall stalk."""
    m.beam('plain__4c7a34', (c[0], y, c[1]), (c[0], y + high, c[1]), .008)
    for r, lift, count in ((.06, .01, 12), (.035, .035, 9)):
        for k in range(count):
            t = math.tau * k / count + lift * 20 + seed
            p, q = ((c[0] + r * math.cos(t + e), y + high + lift, c[1] + r * math.sin(t + e)) for e in (-.2, .2))
            both(m, shade(PINK, 1 - 6 * lift), [(c[0], y + high, c[1]), p, q], (0, 1, 0))
