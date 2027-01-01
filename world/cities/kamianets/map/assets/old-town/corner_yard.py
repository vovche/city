"""The street side of the yard between the corner house and the timber stand on Starobulvarna: a stone fence, a stone hut.

domm_075 (2017): low rubble wall, square piers under tiled caps, arched iron panels, lanterns, a wicket, then the open
way into the yard (guest_house.py). The hut (800120439) behind the stand is a guess: st 126 (2025) shows only the end of a
stone wall under a brown tiled eave there. A guess as well: the length of single panels.
"""
import math

from bastion_kit import fresh, lines
from market_back_kit import foot_of
from piatnytska_kit import roof
from side_kit import pillar
from town_kit import IRON, LAMP, Frame, drawn, knit

STONE, TILE = 'stone_rubble__a58d66', 'roof_clay_tile__9c4a40'
START, END = (-176.2, 229.2), (-179.2, 236.4)               # from the steps of the corner house to the stand


def shed(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    walls = lines([(-172.1, 238.8), (-174.2, 242.6), (-168.5, 245.7), (-166.4, 241.8)])
    foot, high = foot_of(walls, grade), min(grade(*f.at(0)) for f in walls) + 2.6
    for f in walls:
        f.wall(m, STONE, -f.length / 2, f.length / 2, foot, high)
        m.solid(f.a, f.b, .3, foot, high)
    roof(m, [f.a for f in walls], high, 'roof_clay_tile__7c4d40', 24, .45)
    fence(m, grade)


def fence(m, grade):
    f = Frame(START, END)
    h = f.length / 2
    ground = lambda s: grade(*f.at(s))
    piers = (-h + .3, -h + 2.2, -h + 3.95, -h + 4.95, h - .3)
    for s in piers:
        x, z = f.at(s)
        pillar(m, x, z, ground(s), 2.05, f.d, .3, STONE, TILE)
        m.solid(f.at(s - .3), f.at(s + .3), .3, ground(s) - .3, ground(s) + 2.05)
    for a, b in ((piers[0], piers[1]), (piers[1], piers[2])):
        low = min(ground(a), ground(b))
        base = max(ground(a), ground(b)) + .95
        f.block(m, STONE, a + .3, b - .3, low - .4, base, -.2, .2)
        m.solid(f.at(a), f.at(b), .2, low - .4, base + 1)
        panel(m, f, a + .3, b - .3, base, .85, .3)
        c = (a + b) / 2
        had = drawn(m)
        m.beam(IRON, f.p(c, base, 0), f.p(c, base + 1.45, 0), .07)
        m.box(LAMP, f.at(c), f.d, .1, .1, base + 1.45, base + 1.72)
        m.box(IRON, f.at(c), f.d, .15, .15, base + 1.72, base + 1.8)
        knit(m, had, IRON)
    a, b = piers[2] + .3, piers[3] - .3                     # the wicket, shut
    panel(m, f, a, b, max(ground(a), ground(b)) + .08, 1.75, 0)
    m.solid(f.at(a), f.at(b), .1, ground(a) - .2, ground(a) + 1.9)


def panel(m, f, a, b, y, tall, rise):
    """Upright bars under a rail that arches by `rise`."""
    n = max(2, round((b - a) / .15)) if m.full else 4
    top = lambda t: y + tall + rise * math.sin(math.pi * t)
    at = lambda t: a + (b - a) * t
    for k in range(n):
        t, u = k / n, (k + 1) / n
        m.beam(IRON, f.p(at(t), top(t), 0), f.p(at(u), top(u), 0), .045)
        m.beam(IRON, f.p(at(t), y, 0), f.p(at(t), top(t), 0), .025)
    for q in (.1, .5):
        m.beam(IRON, f.p(a, y + tall * q, 0), f.p(b, y + tall * q, 0), .035)
