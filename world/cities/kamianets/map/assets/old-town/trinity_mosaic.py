"""The mosaic triptych in the street wall of Trinity church: the Mother of God between two archangels.

A block of masonry in the street wall with three arched niches; the figures in them are in trinity_figures.py.
"""
import math

from town_kit import GOLD, IRON, PALE, WHITE, Hole, ball, ring
from trinity_figures import BACK, DEEP, GABRIEL, GROUND, MICHAEL, MOTHER, PURPLE, RED, TOWN
from trinity_parts import Arch, voussoirs

STONE, CAP = 'stone_rubble__a39b86', 'stone_plinth__928a7b'
LEAF, BLOOM = 'plain__3d5a2f', 'plain__c96a2a'
STEP, SUNK = .021, .27


def niche(m, f, s, y, w, h, scale, figure, o):
    """The glass ground with its border, then the layers of the figure; returns the opening."""
    hole = Arch(s, y, w, h, w / 2, BACK, SUNK)
    inner = Hole(s, y + .05, w - .1, h - .1, w / 2 - .05)
    if not m.full:
        f.shape(m, GROUND, [(s - w / 2 + .05, y + .05), (s + w / 2 - .05, y + .05)] + inner.top(steps=3), o + .08)
        figure = [row for row in figure if row[1] in (RED, DEEP, GOLD, PURPLE) and row[0] < 6 and len(row[2][0]) > 5][:6]
        for k, (_, mat, outlines) in enumerate(figure):
            f.shape(m, mat, [(s + u * scale, y + v * scale) for u, v in outlines[0]], o + .11 + k * .021)
        return hole
    f.shape(m, GROUND, [(s - w / 2 + .05, y + .05), (s + w / 2 - .05, y + .05)] + inner.top(steps=16), o + .03 - SUNK)
    for layer, mat, outlines in figure:
        for outline in outlines:
            f.shape(m, mat, [(s + u * scale, y + v * scale) for u, v in outline], o + .03 - SUNK + layer * STEP)
    voussoirs(m, f, hole, .24, o)
    return hole


def sun(m, f, y, o):
    """The gilded sun on a white drum."""
    ring(m, WHITE, f.at(0, o), [(.3, y - .22), (.2, y - .02), (.23, y + .02), (.02, y + .05)], 10 if m.full else 5)
    m.beam(GOLD, f.p(0, y, o), f.p(0, y + .4, o), .035 if m.full else .05)
    if not m.full:
        tips = [(.3 if k % 2 else .16, math.pi * k / 8) for k in range(16)]
        f.shape(m, GOLD, [(r * math.cos(a), y + .56 + r * math.sin(a)) for r, a in tips], o + .02, .04)
        return
    ball(m, GOLD, f.p(0, y + .2, o), .05, 6)
    ring(m, GOLD, f.at(0, o), [(.055, y + .03), (.025, y + .17)], 6)
    at = lambda r, a: (r * math.cos(a), y + .56 + r * math.sin(a))
    for k in range(18):
        a, b = math.pi * k / 9, math.pi * (k + 1) / 9
        m.beam(GOLD, f.p(*at(.135, a), o), f.p(*at(.135, b), o), .035)
        far, sway = .31 - .03 * (k % 3), .035 * (-1) ** k               # thin tongues, every other one bent back
        ray = [at(.135, a - .12), at(.215, a - .06 + sway), at(far, a), at(.215, a + .06 + sway), at(.135, a + .12)]
        f.shape(m, GOLD, ray, o + .012, .024)
    for turn in range(3):                                               # the tracery inside the wreath
        curl = [at(.13 - .1 * math.sin(math.pi * j / 5), 2.1 * turn + .5 * j) for j in range(6)]
        for p, q in zip(curl, curl[1:]):
            m.beam(GOLD, f.p(*p, o), f.p(*q, o), .02)


def low_rail(m, f, s0, s1, y, height, o, mat=None):
    """Forged border of little wheels; `mat` gilds the crosses inside."""
    if not m.full:
        return
    for t in (.03, height):
        m.beam(IRON, f.p(s0, y + t, o), f.p(s1, y + t, o), .022)
    n = max(1, round((s1 - s0) / (height * 1.15)))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        m.beam(IRON, f.p(s, y - .03, o), f.p(s, y + height + .13, o), .024)
        if k == n:
            break
        c, v, r = s + (s1 - s0) / n / 2, y + height / 2 + .015, height * .4
        rim = [(c + r * math.cos(math.pi * j / 5), v + r * math.sin(math.pi * j / 5)) for j in range(11)]
        for a, b in zip(rim, rim[1:]):
            m.beam(IRON, f.p(*a, o), f.p(*b, o), .016)
        for u, w in ((r * .8, .028), (.028, r * .8)):
            f.block(m, mat or IRON, c - u, c + u, v - w, v + w, o - .012 - w / 9, o + .012 + w / 9)


def triptych(m, f, y):
    """A block of masonry 4.3 m wide, 0.4 m behind the street wall; y is the pavement."""
    o, back, half = -.4, -1.8, 2.15
    holes = [niche(m, f, -1.23, y + .58, .82, 1.66, .0014, GABRIEL, o),
             niche(m, f, 1.23, y + .58, .82, 1.66, .0014, MICHAEL, o),
             niche(m, f, 0, y + .58, 1.03, 2.2, .00193, MOTHER + TOWN, o)]
    f.wall(m, STONE, -half, half, y - 1.2, y + 2.8, o, holes)
    for a, b in ((f.at(half, o), f.at(half, back)), (f.at(half, back), f.at(-half, back)), (f.at(-half, back), f.at(-half, o))):
        m.panel(STONE, a, b, y - 1.2, y + 2.8)
    m.solid(f.at(-half, (o + back) / 2), f.at(half, (o + back) / 2), (o - back) / 2, y - 1, y + 3.3)
    f.block(m, STONE, -.92, .92, y + 2.8, y + 3.32, back + .02, o)
    f.block(m, WHITE, -1.03, 1.03, y + 3.3, y + 3.37, back - .04, o + .12)
    arch = Hole(0, y + 3.35, 1.76, .39, .39)
    steps = 12 if m.full else 4
    f.shape(m, STONE, arch.top(steps=steps), o + .02, 1.36)
    f.shape(m, WHITE, arch.top(.11, steps) + arch.top(steps=steps)[::-1], o + .11, 1.52)
    sun(m, f, y + 4.0, (o + back) / 2 + .3)
    if m.full:
        lamp = [(.05, 3.38), (.07, 3.42), (.04, 3.44), (.05, 3.52), (.08, 3.54), (.01, 3.6)]
        ring(m, IRON, f.at(0, o + .1), [(r, y + t) for r, t in lamp], 6)
    for s in (-1, 1):
        f.block(m, WHITE, *sorted((s * .9, s * (half + .07))), y + 2.78, y + 2.87, back - .07, o + .08)
        low_rail(m, f, *sorted((s * .98, s * 1.72)), y + 2.9, .3, o - .12, GOLD)
        f.block(m, STONE, s * 2.37 - .2, s * 2.37 + .2, y - 1.2, y + 1.09, -.7, .24)
        f.block(m, CAP, s * 2.37 - .24, s * 2.37 + .24, y + 1.07, y + 1.15, -.74, .28)
        f.block(m, PALE, s * 2.37 - .17, s * 2.37 + .17, y + 1.14, y + 1.34, -.12, .16)
        ball(m, LEAF, f.p(s * 2.37, y + 1.5, .02), .2, 8 if m.full else 5)
    f.block(m, STONE, -2.14, 2.14, y - 1.2, y + .3, -.02, .16)
    f.block(m, CAP, -2.14, 2.14, y + .28, y + .35, -.05, .2)
    f.block(m, LEAF, -2.14, 2.14, y - .5, y + .36, o + .02, -.04)
    low_rail(m, f, -2.12, 2.12, y + .38, .27, .07)
    if m.full:
        for k in range(17):
            s = -1.92 + .24 * k
            ball(m, LEAF, f.p(s, y + .38, -.2 + .05 * math.sin(5 * k)), .1 + .03 * math.sin(3 * k), 5)
            if k % 3 == 0:
                ball(m, BLOOM, f.p(s + .06, y + .5, -.17), .035, 4)
