"""Tatarska 13, the corner of Petropavlivska: red below, bare grey plaster above, a cut corner of pale brick.

A guess: the yard sides, the door at the far left end of the Petropavlivska front (dark in both photographs).
"""
from pink_parts import Arch, wall
from piatnytska_kit import DARK, FRAME, PLASTIC, bare_roof, eaves, pipe, railing, roof, row, tent
from tatarska_kit import plain, side
from town_kit import GLASS, PALE, WHITE

RED, BARE_GREY, TILE = 'plaster_worn__c26a55', 'plaster_worn__918c78', 'roof_metal_tile__332f2e'
BRICK, FOOT = 'stone_plinth__c4bdac', 'stone_rubble__a8a18e'
MAROON, BLACK = 'metal_painted__47242a', 'metal_painted__2a2625'


def thirteen(m, ring, foot, floor, eave, top, grade):
    north, cut, west = [side(m, ring, p, eave) for p in ((-57.9, -233.9), (-69.1, -235.5), (-72.8, -227.7))]
    foot, second = foot - .08, floor + 4.0
    n, c, w = north.length / 2, cut.length / 2, west.length / 2
    low, high = floor + .75, second + 1.0
    door = lambda s, wide, tall, mat: Arch(s, floor + .02, wide, tall, 0, mat, .22)
    for f in (north, cut, west):
        plain(m, f, FOOT, foot, floor)
    row(m, north, RED, -n, n, floor, second, (-5.0, -3.1, .7, 3.7, 8.1), low, 1.05, 1.95, PLASTIC, .1,
        more=[door(-8.7, .95, 2.4, BLACK)])
    row(m, north, RED, -n, 5.5, second, eave, (-7.9, -3.4, .7, 3.7), high, 1.0, 1.85, PLASTIC, .1)
    row(m, north, BARE_GREY, 5.5, n, second, eave, (8.1,), high, 1.1, 1.95, FRAME, 0)
    row(m, west, RED, -w, w, floor, second, (.5,), low, 1.05, 1.95, PLASTIC, .1,
        more=[Arch(-3.6, low, 1.7, 1.95, 0, GLASS, .18), door(4.5, 1.1, 2.7, 'wood_planks__5b2a26')])
    row(m, west, BARE_GREY, -w, w, second, eave, (.3,), high, 1.05, 1.95, FRAME, 0,
        more=[Arch(-3.7, high, 1.5, 1.95, 0, GLASS, .18), Arch(4.1, second + .15, 1.0, 2.75, 0, GLASS, .18)])
    west.block(m, WHITE, 3.75, 3.95, floor, floor + 2.72, -.03, .06)
    west.block(m, WHITE, 5.05, 5.25, floor, floor + 2.72, -.03, .06)
    west.block(m, WHITE, 3.75, 5.25, floor + 2.72, floor + 2.95, -.03, .08)
    for s in (5.5, -1.2, -7.1):
        north.block(m, WHITE, s - .2, s + .2, floor, eave - .5, -.03, .09)
    for f, half, ends in ((north, n, (0, 0)), (west, w, (0, 1))):
        f.block(m, WHITE, -half, half + ends[1] * .06, second - .14, second + .16, -.03, .06)
        f.block(m, 'plaster_worn__c9c6b8', -half, half + ends[1] * .12, floor - .12, floor + .16, -.03, .12)
        eaves(m, f, -half, half, eave, ends)
        joints(m, f, -half, half, floor, grade)
    corner(m, cut, c, floor, second, eave, grade)
    balcony(m, west, 4.1, second + .12, .85)
    canopy(m, west, 4.1, second + 3.35, .95)
    for f, s in ((north, n - .15), (north, 1.9), (north, -n + .3), (west, .15 - w), (west, -1.2), (west, w - .2)):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, BLACK)
    bare_roof(m, ring, eave, TILE)
    over = [(-70.8, -234.5), (-67.4, -236.5)]
    roof(m, [*over, (-48.3, -231.2), (-50.4, -223.3), (-72.4, -229.05)], eave, TILE, 41, .4)
    roof(m, [(-74.8, -220.9), *over, (-61.0, -234.7), (-65.9, -217.8)], eave, TILE, 41, .4)
    for f, s in ((north, 6.4), (north, 1.2), (north, -2.4), (west, -2.4), (west, 1.9)):
        tent(m, f, s, eave + .75, .72, .75, .38, TILE, BLACK, 1.9, 1.35)
    turret(m, cut, c, eave)


def joints(m, f, l, r, floor, grade):
    """Rough courses of the stone foot."""
    low = min(grade(*f.at(s)) for s in (l, r))
    n = int((floor - .14 - low) / .36) + 1
    for k in range(n) if m.full else ():
        y = floor - .14 - .36 * k
        f.block(m, FOOT, l, r, y - .32, y, -.02, .05)


def balcony(m, f, s, y, half):
    f.block(m, PALE, s - half, s + half, y - .16, y, -.05, .85)
    line = [f.p(s + a, y, o) for a, o in ((.04 - half, .06), (.04 - half, .8), (half - .04, .8), (half - .04, .06))]
    railing(m, line, 1.05, .12)


def canopy(m, f, s, y, half):
    """A black sheet on two brackets."""
    for mat, drop, up in ((TILE, 0, 1), (BLACK, .05, -1)):
        quad = [(s - half, y, .03), (s + half, y, .03), (s + half, y - .28, .85), (s - half, y - .28, .85)]
        m.face(mat, [f.p(a, b - drop, o) for a, b, o in quad], (f.n[0] * up, 2 * up, f.n[1] * up))
    f.block(m, BLACK, s - half, s + half, y - .42, y - .26, .8, .86)
    for u in (-1, 1):
        m.beam(BLACK, f.p(s + u * (half - .1), y - .75, .02), f.p(s + u * (half - .1), y - .32, .8), .05)


def corner(m, f, c, floor, second, eave, grade):
    """Pale brick with a door on a stone terrace and a shuttered balcony door over it."""
    way, out = Arch(0, floor + .02, 1.75, 3.0, .12, MAROON, .3), Arch(0, second + .2, 1.65, 3.1, 0, 'metal_painted__3b2a28', .2)
    wall(m, f, BRICK, -c, c, floor, second, [way])
    wall(m, f, BRICK, -c, c, second, eave, [out])
    if m.full:                                             # a flat arch of upright stones
        for k in range(9):
            s = (k - 4) * .27
            f.block(m, PALE, s - .12, s + .12, floor + 3.22 - abs(s) * .1, floor + 3.85 - abs(s) * .1, -.03, .07)
        for y in (floor + 1.2, floor + 2.45, eave - .35):
            for u in (-1, 1):
                f.block(m, BRICK, *sorted((u * 1.05, u * c)), y, y + .16, -.03, .1)
        for k in range(1, 15):
            f.block(m, BLACK, -.8, .8, second + .2 + k * .2, second + .22 + k * .2, -.2, -.16)
        f.block(m, BLACK, -.02, .02, floor + .05, floor + 2.9, -.3, -.26)
    balcony(m, f, 0, second + .14, 1.3)
    canopy(m, f, 0, second + 3.75, 1.35)
    ground = min(grade(*f.at(s, 1.4)) for s in (-3, 0, 3))
    f.block(m, FOOT, -c - .9, c + .9, ground - .5, floor - .1, .02, 1.75)
    f.block(m, PALE, -c - .95, c + .95, floor - .1, floor, .02, 1.8)
    railing(m, [f.p(-c - .8, floor, .1), f.p(-c - .8, floor, 1.68), f.p(c + .8, floor, 1.68)], .95, 1.6, BLACK)
    m.solid(f.at(-c - .9, .9), f.at(c + .9, .9), .85, ground - .5, floor)


def turret(m, f, c, eave):
    """The white box with a gable over the cut corner."""
    c, a, b, rise, white = c - .02, eave + .95, eave + 2.5, .95, 'plaster_worn__dcdccb'
    f.block(m, BRICK, -c, c, eave - .02, a, -3.2, .01)
    f.block(m, BRICK, -.75, .75, eave + .05, a - .06, 0, .07)
    f.block(m, white, -c + .02, c - .02, a, b, -3.6, .0)
    f.shape(m, white, [(-c + .02, b), (c - .02, b), (0, b + rise)], .0)
    f.block(m, FRAME, -.48, .48, a + .1, a + 1.3, -.02, .05)
    for u in (-1, 1):
        for y in (.18, .76):
            f.block(m, GLASS, *sorted((u * .05, u * .4)), a + y, a + y + .46, .03, .08)
        e, low = c + .3, b - .3 * rise / c
        quad = [(0, b + rise + .06, .35), (u * e, low + .06, .35), (u * e, low + .06, -4.4), (0, b + rise + .06, -5.6)]
        m.face(TILE, [f.p(*p) for p in quad], (f.d[0] * u, 2, f.d[1] * u))
        m.face(DARK, [f.p(s, y - .09, o) for s, y, o in quad], (-f.d[0] * u, -2, -f.d[1] * u))
        m.beam('wood_planks__5a2f28', f.p(0, b + rise, .34), f.p(u * e, low, .34), .08, .18)
