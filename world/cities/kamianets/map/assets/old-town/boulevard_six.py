"""The hotel with a narrow front on Starobulvarna Street; the plate on its corner says 6 (the map has 4, 170317511).

Photographs on Commons: house 6 (2017) for the front, Starobulvarna Street 01 (2018) for the north side, house 4 (2016) for
the south side. The name and the pictures on the walls are left out. A guess: the west end and the far half of the south side.
"""
from bastion_kit import fresh
from boulevard_kit import dormers, over
from court_front import pipe
from front_kit import course
from market_back_kit import foot_of
from piatnytska_kit import DARK, bars, row
from side_kit import pillar, skirt, slab
from town_kit import GLASS, IRON, Frame

PEACH, BROWN, WHITE = 'plaster_worn__e2b78e', 'plaster_worn__9a6a44', 'plaster_worn__efece4'
TILE, STRIP, WOOD = 'roof_metal_tile__9c4a38', 'roof_clay_tile__c2623c', 'wood_planks__6a5143'
STONE, BRICK, GUTTER, SASH = 'stone_rubble__a99d86', 'brick_old__b4643f', 'metal_painted__4a3029', 'wood_planks__8a4f28'
NW, SW, SE, NE = (-221.99, 187.72), (-225.95, 196.73), (-189.06, 212.7), (-185.11, 203.68)
UP, HIGH, HEAD = 3.75, 3.7, 7.2                             # the two storeys; length of the part on the street


def narrow(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    street, north, south, west = Frame(SE, NE), Frame(NE, NW), Frame(SW, SE), Frame(NW, SW)
    foot = foot_of((street, north, south, west), grade)
    y = grade(*street.at(0, .5)) + .35
    front(m, street, foot, y)
    side(m, south, foot, y)
    back = north_side(m, north, foot, y)
    for f in (west,):
        skirt(m, f, STONE, foot, y)
        row(m, f, BROWN, -f.length / 2, f.length / 2, y, y + UP, (), y, 1, 1, SASH, 0)
        row(m, f, PEACH, -f.length / 2, f.length / 2, y + UP, y + UP + HIGH, (-2.4, 2.4), y + UP + .8, 1.1, 1.5, SASH, .15,
            trim=WHITE)
    cover(m, street, south, north, y)
    fences(m, street, grade)
    for f in (street, north, south, west, back):
        m.solid(f.a, f.b, .3, foot, y + UP + HIGH)


def ledge(m, f, l, r, y):
    """A strip of round tiles over a white moulding."""
    slab(m, STRIP, [f.p(l, y - .02, .5), f.p(r, y - .02, .5), f.p(r, y + .34, .01), f.p(l, y + .34, .01)], WHITE, .07)
    n = round((r - l) / .2) if m.full else 0
    for k in range(n):
        s = l + (r - l) * (k + .5) / n
        m.beam(STRIP, f.p(s, y + .03, .5), f.p(s, y + .37, .03), .14, .07)


def front(m, f, foot, y):
    h = f.length / 2
    skirt(m, f, STONE, foot, y, .07)
    low = row(m, f, BROWN, -h, h, y, y + UP, (-2.25, 2.15), y + .95, 1.25, 1.75, SASH, .2, trim=WHITE)
    high = row(m, f, PEACH, -h, h, y + UP, y + UP + HIGH, (-2.25, 2.0), y + UP + .8, 1.25, 1.5, SASH, .2, trim=WHITE)
    for x in low:
        bars(m, f, x, .1, .2)
        f.block(m, WHITE, x.s - .95, x.s + .95, x.y - .36, x.y - .24, -.03, .17)
    for x in high:
        f.block(m, WHITE, x.s - .84, x.s + .84, x.y + x.h + .2, x.y + x.h + .45, -.03, .06)
        f.block(m, WHITE, x.s - .95, x.s + .95, x.y + x.h + .45, x.y + x.h + .58, -.03, .2)
    for s in (-h + .24, h - .24):
        f.block(m, WHITE, s - .24, s + .24, y - .2, y + UP - .4, -.03, .07)
        f.block(m, WHITE, s - .24, s + .24, y + UP + .3, y + UP + HIGH - .3, -.03, .07)
    f.block(m, IRON, -.09, .09, y + UP + 1.1, y + UP + 1.5, .1, .28)
    pipe(m, f, h - .1, y - .3, y + UP + HIGH, GUTTER, reach=.4)


def side(m, f, foot, y):
    """The long side to the yard of house 4; `s` = right end is the street."""
    h = f.length / 2
    bays = [h - 2.6 - 3.9 * k for k in range(9)]
    skirt(m, f, STONE, foot, y)
    row(m, f, BROWN, -h, h, y, y + UP, bays[::2], y + .9, 1.1, 1.5, SASH, .15, trim=WHITE)
    row(m, f, PEACH, -h, h, y + UP, y + UP + HIGH, bays, y + UP + .8, 1.1, 1.5, SASH, .2, trim=WHITE)
    for s in bays[:4]:
        f.block(m, WHITE, s - .95, s + .95, y + UP + 2.75, y + UP + 2.87, -.03, .2)
    for s in (bays[2] + 1.9, bays[4] + 1.9):
        f.block(m, WHITE, s - .22, s + .22, y + UP + .3, y + UP + HIGH - .3, -.03, .07)
    for s in (bays[1] + 1.4, bays[2] - 1.3, bays[3] - 1.3) if m.full else ():     # boxes of the air conditioners
        f.block(m, 'metal_painted__d5d6d2', s - .42, s + .42, y + UP + 1.0, y + UP + 1.6, .05, .4)


def north_side(m, f, foot, y):
    """The short head on the street and the long back part that stands a metre further out."""
    h = f.length / 2
    skirt(m, f, STONE, foot, y)
    part = -h + HEAD
    row(m, f, BROWN, -h, part, y, y + UP, (), y, 1, 1, SASH, 0)
    row(m, f, PEACH, -h, part, y + UP, y + UP + HIGH, (), y, 1, 1, SASH, 0)
    f.block(m, WHITE, -h, -h + .45, y - .2, y + UP - .4, -.03, .07)
    f.block(m, WHITE, -h, -h + .45, y + UP + .3, y + UP + HIGH - .3, -.03, .07)
    back = Frame(f.at(part, 1.0), f.at(h, 1.0))
    k, high = back.length / 2, y + UP + HIGH
    skirt(m, back, STONE, foot, y)
    row(m, back, BROWN, -k, k, y, y + 3.1, (), y, 1, 1, SASH, 0)
    slits = [-k + 3.0 + 4.3 * n for n in range(7)]
    row(m, back, PEACH, -k, k, y + 3.1, high, slits, y + 4.3, .42, 2.0, SASH, 0, sill=False)
    for s in slits[2:]:
        back.block(m, GLASS, s - .16, s + .16, y + 1.2, y + 2.6, -.05, .02)
    end = Frame(f.at(part, 0), f.at(part, 1.0))
    end = end if end.n[0] * f.d[0] + end.n[1] * f.d[1] < 0 else Frame(end.b, end.a)
    end.wall(m, PEACH, -.5, .5, foot, high + .5)
    for s in (slits[0] - 1.5, slits[1] + 1.2) if m.full else ():
        for q in (.4, 1.25):
            back.block(m, 'metal_painted__d5d6d2', s - .42, s + .42, high - 1.9 + q, high - 1.3 + q, .05, .4)
    pipe(m, back, -k + .2, y - .3, high, GUTTER, reach=.4)
    return back


def cover(m, street, south, north, y):
    high, h = y + UP + HIGH, north.length / 2
    course(m, WHITE, [SW, SE, NE, north.at(-h + HEAD)], (high - .5, high - .32, .08), (high - .32, high - .08, .22))
    for f, a, b in ((street, -street.length / 2 - .1, street.length / 2 + .1), (north, -h - .1, -h + HEAD),
                    (south, -south.length / 2, south.length / 2)):
        ledge(m, f, a, b, y + UP)
    head = over(m, [SE, NE, north.at(-h + 13), south.at(south.length / 2 - 13)], high, TILE, 36, .5, (), PEACH, GUTTER)
    for s in (-2.3, 2.0):                                   # timber dormers on the street
        street.block(m, WOOD, s - .75, s + .75, high + .55, high + 2.0, -3.0, -.85)
        street.block(m, SASH, s - .52, s + .52, high + .68, high + 1.8, -.9, -.8)
        street.block(m, 'glass__c9ccc4', s - .42, s + .42, high + .78, high + 1.7, -.9, -.78)
        for u in (-1, 1):
            slab(m, TILE, [street.p(s, high + 2.75, -.55), street.p(s + u * 1.05, high + 1.9, -.55),
                           street.p(s + u * 1.05, high + 1.9, -3.4), street.p(s, high + 2.75, -3.8)])
        street.shape(m, WOOD, [(s - .75, high + 2.0), (s + .75, high + 2.0), (s, high + 2.65)], -.85)
    long = over(m, [north.at(-h + HEAD, 1.0), north.at(h, 1.0), SW, south.at(south.length / 2 - HEAD)], high + .25, TILE, 36, .45,
                [i for i in (1, 3)], PEACH, GUTTER)
    dormers(m, long, south, [south.length / 2 - 10.5 - 4.6 * k for k in range(5)], high + .25, WOOD, TILE, .75, 1.3, .7)
    top = high + 3.6
    for f, s, o in ((north, -h + 4.2, -2.6), (north, -h + 12.5, -4.0), (north, -h + 17.5, -4.0), (north, -h + 19, -4.0)):
        m.box(BRICK, f.at(s, o), f.d, .5, .38, high + 1, top + .9)
        m.box(DARK, f.at(s, o), f.d, .4, .4, top + .45, top + .7)
        for u in (-1, 1):
            slab(m, TILE, [f.p(s - .65, top + 1.3, o), f.p(s + .65, top + 1.3, o), f.p(s + .65, top + .88, o + u * .52),
                           f.p(s - .65, top + .88, o + u * .52)])
    return head


def fences(m, f, grade):
    """Rubble piers with leaning tile caps on both sides of the front, iron wickets between them."""
    h = f.length / 2
    for spots in ((h + .5, h + 2.3, h + 3.4), (-h - .5, -h - 2.6, -h - 4.6)):
        for s in spots:
            g = grade(*f.at(s, -.3))
            pillar(m, *f.at(s, -.3), g, 1.9, f.d, .36, STONE, STRIP)
            m.solid(f.at(s - .36, -.3), f.at(s + .36, -.3), .36, g - .3, g + 1.9)
        for a, b in zip(spots, spots[1:]):
            a, b = sorted((a, b))
            g = grade(*f.at((a + b) / 2, -.3))
            for k in range(round((b - a - .7) / .16) + 1) if m.full else ():
                s = a + .36 + .16 * k
                m.beam(IRON, f.p(s, g + .1, -.3), f.p(s, g + 1.6, -.3), .025)
            for v in (.2, 1.5):
                m.beam(IRON, f.p(a + .36, g + v, -.3), f.p(b - .36, g + v, -.3), .04)
            m.solid(f.at(a, -.3), f.at(b, -.3), .1, g - .3, g + 1.7)
