"""Virmenskyi Rynok 6, three rendered storeys beside the consistory: the end wall to it is blind, the yard wing ends in a
gable towards the old gun tower.

A guess: the square front beyond its three right-hand bays and the tall stair bay next to them (trees hide it), the
south-east end, the yard side of the main range.
"""
from pink_parts import Arch
from piatnytska_kit import bare_roof, bars, pipe, roof, row
from tatarska_kit import part, plain, side
from town_kit import GLASS, WHITE

WALL, SHADE, TIN = 'plaster_worn__d3d3bd', 'plaster_worn__c2c2ad', 'roof_tin__7a463c'
DARK, PVC, CANOPY = 'wood_planks__4d463c', 'wood_planks__e6e4de', 'metal_painted__8a2f2c'


def six(m, ring, foot, floor, eave, top, grade):
    f, blind, end, flank = [side(m, ring, p, eave) for p in
                            ((-163.9, 358.4), (-179.5, 357.8), (-173.4, 377.0), (-176.1, 371.4))]
    foot, h = foot - .08, f.length / 2
    second, third = floor + 3.9, floor + 7.9
    bays, rest = (8.7, 5.1), (-6.1, -9.2, -12.2)
    door = Arch(12.0, floor + .02, 1.3, 2.6, 0, 'wood_planks__4a3126', .25)
    plain(m, f, SHADE, foot, floor)
    row(m, f, WALL, -h, h, floor, second, (*bays, *rest), floor + .85, 1.9, 1.9, DARK, 0, more=[door], trim=SHADE)
    for y, up in ((second, third), (third, eave)):
        row(m, f, WALL, -h, h, y, up, (12.0, *bays, *rest), y + .9, 1.9, 1.95, DARK, 0, trim=SHADE)
    f.block(m, WALL, -4.2, 2.6, foot, eave + 1.0, -.3, .4)   # the stair bay with its parapet
    f.block(m, SHADE, -4.3, 2.7, eave + 1.0, eave + 1.15, -.4, .5)
    for s in (-2.6, 1.0):
        for y in (floor + 1.6, second + 1.7, third + 1.0):
            f.block(m, GLASS, s - .55, s + .55, y, y + 1.7, .38, .43)
            f.block(m, SHADE, s - .65, s + .65, y - .08, y, .38, .5)
            if m.full:
                f.block(m, DARK, s - .03, s + .03, y, y + 1.7, .4, .46)
    canopy(m, f, 12.0, floor + 3.15)
    f.block(m, SHADE, 11.0, 13.0, grade(*f.at(12, .8)) - .4, floor, .01, 1.1)
    for w in (blind, end, flank):
        plain(m, w, SHADE, foot, floor)
    plain(m, blind, WALL, floor, eave)
    k = end.length / 2
    low = row(m, end, WALL, -k, k, floor, second, (-2.7, .4, 3.4), floor + .85, 1.15, 1.9, PVC, 0, trim=SHADE)
    row(m, end, WALL, -k, k, second, eave, (-2.7, .4, 3.4), second + .9, 1.6, 1.9, PVC, 0, trim=SHADE)
    j = flank.length / 2
    low_flank = row(m, flank, WALL, -j, j, floor, second, (1.4,), floor + .85, 1.15, 1.9, PVC, 0, trim=SHADE)
    row(m, flank, WALL, -j, j, second, third, (), 0, 1, 1)
    row(m, flank, WALL, -j, j, third, eave, (1.4,), third + .9, 1.6, 1.9, PVC, 0, trim=SHADE)
    for w, holes in ((end, low), (flank, low_flank)):
        for x in holes:
            bars(m, w, x, .08, .16)
    for w, half in ((f, h), (blind, blind.length / 2), (end, k), (flank, j)):
        w.block(m, SHADE, -half, half, second - .1, second + .1, -.03, .07)
        w.block(m, WALL, -half, half, eave - .5, eave - .3, -.03, .1)
        w.block(m, WALL, -half, half, eave - .3, eave - .06, -.03, .22)
    for w, spots in ((end, (.35 - k, -1.15, 1.9, k - .35)), (flank, (j - .5,))):
        for s in spots:                                    # flat strips up the yard gable
            w.block(m, WALL, s - .2, s + .2, floor, second - .1, -.03, .07)
            w.block(m, WALL, s - .2, s + .2, second + .1, eave - .5, -.03, .07)
    for w, s in ((f, h - .15), (f, 2.9), (flank, .15 - j)):
        pipe(m, w, s, grade(*w.at(s, .4)), eave, 'metal_painted__9a9c9a')
    bare_roof(m, ring, eave, TIN)
    west, east = (blind.n[0], blind.n[1]), (-blind.n[0], -blind.n[1])
    roof(m, [(-182.7, 363.8), (-176.3, 351.8), (-151.5, 364.9), (-157.0, 375.3)], eave, TIN, 18, .35, (west, east), WALL)
    roof(m, part(end, -k, k, -16.5, 0), eave, TIN, 19, .35, ((end.n[0], end.n[1]),), WALL)
    eye = Arch(0, eave + .55, .55, .55, .27)
    end.shape(m, 'plain__1d1a18', eye.top(0, 6) + [(-.27, eye.y + .2), (0, eye.y), (.27, eye.y + .2)], .03)


def canopy(m, f, s, y):
    """A red tin roof over the entrance."""
    a, b = s - 1.7, s + 1.7
    m.face(CANOPY, [f.p(a, y, 1.35), f.p(b, y, 1.35), f.p(b, y + .75, .02), f.p(a, y + .75, .02)], (f.n[0], 1.5, f.n[1]))
    m.face(WHITE, [f.p(a, y - .05, 1.35), f.p(b, y - .05, 1.35), f.p(b, y + .7, .02), f.p(a, y + .7, .02)],
           (-f.n[0], -1.5, -f.n[1]))
    for u, c in ((-1, a), (1, b)):
        m.face(CANOPY, [f.p(c, y - .05, 1.35), f.p(c, y - .05, .02), f.p(c, y + .75, .02)], (f.d[0] * u, 0, f.d[1] * u))
        m.beam(DARK, f.p(c - u * .15, y - .85, .03), f.p(c - u * .15, y, 1.2), .07)
    f.block(m, CANOPY, a, b, y - .12, y + .02, 1.29, 1.37)
