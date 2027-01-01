"""The unfinished red-brick block at the west end of the communications house: six rows of empty windows, a tall niche in the
street front under a stepped parapet with a round medallion, a pale turret under a steel spire. In the metres of the house.

Photograph: Commons "Ялина колюча 01", from the south-east. guess: the inside of the niche, the west side and the back.
"""
import math

from boys_gymnasium_kit import guard, quad
from commercial_bank_parts import Side, slab
from communications_house_parts import FELT, RUST, lattice
from sight_kit import DOWN, Hole

BRICK, BARE, LINTEL = 'brick_red__b0714f', 'brick_red__95583f', 'plaster_worn__b7ab98'
WEST, EAST, SOUTH, NORTH = -17.8, 0.0, 8.2, -17.0
FOOT, TOP, STOREY = -2.0, 20.5, 3.3
PILLAR, NICHE, LINE = 1.5, 1.7, 18.3                     # the piers beside the niche, its depth, its upper edge
SLAB, ROOF = -12.0, 16.15                                # the back and the roof of the house beside the block
TURRET = (-11.0, -1.5)


def wall(m, a, b, axes, y1=TOP, hidden=False, mat=BRICK):
    """A brick wall from `a` to `b` with empty windows at `axes`; `hidden` where the house stands before the wall."""
    f = Side(a, b)
    holes = []
    for floor in range(6 if y1 == TOP else 5):
        y = .8 + STOREY * floor
        for s in axes:
            if not (hidden and SOUTH - s < .8 and SOUTH - s > SLAB - .8 and y < ROOF):
                holes.append(Hole(s, y, 1.15, 1.5 if floor < 5 else 1.25, deep=.4))
    for hole in holes if m.full else ():                 # before the panel, which moves the holes to its own middle
        slab(m, f, LINTEL, hole.s - .85, hole.s + .85, hole.y + hole.h, hole.y + hole.h + .2, .02)
    f.panel(m, mat, 0, f.length, FOOT, y1, holes, edge=mat)


def street_front(m):
    """Two piers, the beam over the niche, the wall at its back, the steps of the parapet."""
    f = Side((WEST, SOUTH), (EAST, SOUTH))
    back = SOUTH - NICHE
    for s0, s1 in ((0, PILLAR), (f.length - PILLAR, f.length)):
        f.panel(m, BRICK, s0, s1, FOOT, LINE, [], edge=BRICK)
    f.panel(m, BRICK, 0, f.length, LINE, TOP, [], edge=BRICK)
    x0, x1 = WEST + PILLAR, EAST - PILLAR
    m.panel(BARE, (x0, SOUTH), (x0, back), FOOT, LINE)
    m.panel(BARE, (x1, back), (x1, SOUTH), FOOT, LINE)
    m.lid(LINTEL, [(x0, SOUTH), (x1, SOUTH), (x1, back), (x0, back)], LINE, DOWN)
    wide = x1 - x0
    wall(m, (x0, back), (x1, back), [wide * (k + .5) / 4 for k in range(4)], LINE, mat=BARE)
    c = (WEST + EAST) / 2
    for half, y in ((4.2, .7), (2.6, 1.4)):
        m.box(BRICK, (c, SOUTH - .3), (1, 0), half, .3, TOP - .1, TOP + y)
    if m.full:
        for radius, mat, o in ((1.05, BARE, .05), (.8, BRICK, .08)):
            f.shape(m, mat, [(f.length / 2 + radius * math.cos(k * math.pi / 8), TOP - .3 + radius * math.sin(k * math.pi / 8))
                             for k in range(16)], o)


def brick_block(m):
    street_front(m)
    depth = SOUTH - NORTH
    wall(m, (EAST, SOUTH), (EAST, NORTH), [4.2, 7.0, 10.2, 14.2, 18.0, 22.0], hidden=True)
    wall(m, (EAST, NORTH), (WEST, NORTH), [2.4, 6.7, 11.1, 15.4])
    wall(m, (WEST, NORTH), (WEST, SOUTH), [3.2, 7.2, 11.2, 15.2, depth - 7.0, depth - 4.2])
    ring = [(WEST, SOUTH), (EAST, SOUTH), (EAST, NORTH), (WEST, NORTH)]
    m.lid(FELT, ring, TOP - .4 if m.full else TOP)
    if m.full:
        for a, b in zip(ring, ring[1:] + ring[:1]):
            long = math.dist(a, b)
            m.box(BARE, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((b[0] - a[0]) / long, (b[1] - a[1]) / long), long / 2, .2,
                  TOP - .4, TOP + .04, bottom=True)
    x, z = TURRET
    m.box('plaster_worn__d3cbbb', TURRET, (1, 0), 2.3, 2.3, TOP - .4, TOP + 2.8, FELT)
    if m.full:
        for a, b in (((x - 2.3, z + 2.3), (x + 2.3, z + 2.3)), ((x + 2.3, z + 2.3), (x + 2.3, z - 2.3))):
            quad(m, Side(a, b), 'plain__2a2520', 1.95, 2.65, TOP + 1.5, TOP + 2.1, .02)
        m.box(RUST, TURRET, (1, 0), 2.8, 2.8, TOP + 2.8, TOP + 2.92, bottom=True)
    lattice(m, RUST, TURRET, TOP + 2.9, TOP + 10, 3.6, .15, 5, 4, .13)
    m.beam(RUST, (x, TOP + 9.8, z), (x, TOP + 13, z), .09)
    guard(m, ring, FOOT, TOP)
