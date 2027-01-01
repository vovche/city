"""The brick building behind Starobulvarna 6 and 8 (82674957), under construction since the 2010s on old walls.

Commons, house 8 in 2016 and 2017 and house 6 in 2017 show the south-east side: old white plaster on the two lower storeys, new
brick above, pairs of openings under concrete lintels, brick gablets with half-round openings along the roof, slotted white
chimneys. The storeys are measured against house 8 before it, within about a metre. A guess: the north-west side, both ends
and how many bays the long side has.
"""
import math

from bastion_kit import fresh
from boulevard_kit import over, slotted
from market_back_kit import HOLLOW, foot_of
from piatnytska_kit import row
from pink_parts import Arch
from side_kit import skirt, slab
from town_kit import Frame

BRICK, OLD, LIME = 'brick_old__a4563c', 'plaster_worn__d8cfba', 'plaster_worn__efece6'
BEAM, ROOF, WHITE = 'plaster_worn__b7b1a4', 'roof_metal_tile__6e3330', 'plaster_worn__ecebe6'
RING = [(-279.34, 265.21), (-260.31, 276.31), (-221.18, 210.11), (-240.22, 199.01)]
A, B, C = 3.7, 7.2, 10.7                                    # floors over the ground


def shell(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    south, east, north, west = (Frame(p, q) for p, q in zip(RING, RING[1:] + RING[:1]))
    walls = (east, north, west, south)
    foot = foot_of(walls, grade)
    y = grade(*east.at(0, 1)) + .5
    for f in walls:
        long = f.length > 30
        n = 9 if long else 2
        bays = [(k + .5) / n * f.length - f.length / 2 for k in range(n)]
        side(m, f, foot, y, bays, f is east)
        m.solid(f.a, f.b, .3, foot, y + B)
    r = over(m, RING, y + C, ROOF, 20, .35, (), None, 'wood_planks__b98f5a')
    for f in (east, west):
        n = 9
        for k in range(n):
            gablet(m, f, (k + .5) / n * f.length - f.length / 2, y + C, r)
    h = east.length / 2
    for k in range(5):
        s = -h + 12 + 14 * k
        slotted(m, east.at(s, -6.5 - 2 * (k % 2)), east.d, 1.5, .35, y + C + 1.4, y + C + 4.4, WHITE, ROOF)
        c, top = east.at(s + 5.2, -2.4), y + C + 3.6
        m.box(WHITE, c, east.d, .38, .38, y + C + .5, top)
        for u in (-1, 1):
            slab(m, WHITE, [east.p(s + 4.75, top + .5, -2.4), east.p(s + 5.65, top + .5, -2.4),
                            east.p(s + 5.65, top, -2.4 + u * .45),
                            east.p(s + 4.75, top, -2.4 + u * .45)], WHITE, .05)


def side(m, f, foot, y, bays, street):
    h = f.length / 2
    skirt(m, f, 'stone_rubble__9f9685', foot, y)
    holes = lambda low, tall, back: [Arch(s + u * .95, y + low, 1.35, tall, 0, back, .3) for s in bays for u in (-1, 1)]
    row(m, f, OLD, -h, h, y, y + A, (), y, 1, 1, BEAM, 0, more=holes(.9, 2.0, HOLLOW))
    row(m, f, OLD, -h, h, y + A, y + B - .4, (), y, 1, 1, BEAM, 0, more=holes(A + .7, 2.0, HOLLOW))
    row(m, f, BRICK, -h, h, y + B - .4, y + C, (), y, 1, 1, BEAM, 0, more=holes(B + .6, 1.9, HOLLOW))
    f.block(m, LIME, -h, h, y + A - .16, y + A + .12, -.03, .14)
    for s in bays:
        for low in (.9 + 2.0, A + 2.7, B + 2.5):            # lintels over every pair
            f.block(m, BEAM, s - 1.85, s + 1.85, y + low, y + low + .22, -.03, .03)
        if street and m.full:                               # the plaster is off round the openings and in rags on top
            f.block(m, BRICK, s - .27, s + .27, y + .2, y + B - .4, -.03, .012)
            edge = [(s - 2.3, B - .42), (s - 2.0, B - 1.3), (s - 1.72, B - .9), (s + 1.72, B - .9), (s + 2.1, B - 1.6),
                    (s + 2.4, B - .42)]
            f.shape(m, BRICK, [(a, y + b) for a, b in edge], .014)
    step = f.length / len(bays)
    for k in range(len(bays) + 1):                          # white strips of the old front
        s = max(-h + .5, min(h - .5, -h + step * k))
        f.block(m, LIME, s - .5, s + .5, y + .1, y + B - 1.0 + .5 * (k % 3), -.03, .1)


def gablet(m, f, s, y, r):
    """A stepped brick front with a half-round opening split by a pier, a small roof running back."""
    low, half = y - .05, 2.9
    edge = [(-half, 0), (half, 0), (half - .1, .5), (1.7, 1.75), (1.35, 2.0), (-1.35, 2.0), (-1.7, 1.75), (.1 - half, .5)]
    f.shape(m, BRICK, [(s + a, low + b) for a, b in edge], .02, .35)
    for u in (-1, 1):
        turns = [k * math.pi / 12 for k in range(7)]
        arc = [(u * (.16 + 1.3 * math.cos(a)), .12 + 1.35 * math.sin(a)) for a in turns]
        outline = [(s + u * .16, low + .12), *((s + a, low + b) for a, b in arc)]
        f.shape(m, HOLLOW, outline if u > 0 else outline[::-1], .035)
    back = -2.0 / math.tan(math.radians(20))
    f.block(m, ROOF, s - 1.5, s + 1.5, low + 1.98, low + 2.08, back, .3)
    for u in (-1, 1):
        slab(m, ROOF, [f.p(s + u * 1.4, low + 2.05, .3), f.p(s + u * 3.1, low + .55, .3), f.p(s + u * 3.1, low + .55, back * .3),
                       f.p(s + u * 1.4, low + 2.05, back)])
