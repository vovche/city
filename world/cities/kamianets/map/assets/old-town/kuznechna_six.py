"""The brick house at Kuznechna 6, beside the yard of the Franciscan friary.

Photo: w_202, its right edge. A guess: everything but the upper storey and the roof of the east side.
"""
from piatnytska_kit import PLASTIC, pipe, row
from tatarska_kit import plain, side
from town_kit import GLASS

HOUSE, BROWN = 'brick_old__c98563', 'metal_painted__43302c'


def brick_house(m, ring, foot, floor, eave, top, grade):
    """Red brick, white windows, corbelled belts; a brown steep roof with skylights."""
    f = side(m, ring, (-242.7, 35.3), eave)
    foot, h, second = foot - .08, f.length / 2, floor + 3.6
    spots = (-3.1, .5, 4.1, 7.0)
    plain(m, f, 'stone_rubble__9a9282', foot, floor)
    row(m, f, HOUSE, -h, h, floor, second, spots, floor + .9, 1.15, 1.9, PLASTIC, 0)
    row(m, f, HOUSE, -h, h, second, eave, spots, second + .95, 1.15, 1.95, PLASTIC, 0)
    trim = 'brick_old__b8704e'
    for y, tall, out in ((second + .3, .22, .06), (second + .52, .1, .12), (eave - .42, .16, .08), (eave - .26, .2, .2)):
        f.block(m, trim, -h, h, y, y + tall, -.03, out)
    for i in range(round(h * 2 / .42)) if m.full else ():
        s = -h + .21 + i * .42
        f.block(m, trim, s - .11, s + .11, eave - .72, eave - .4, -.03, .07)
    for s in spots:
        for y in (floor + .9, second + .95):
            f.block(m, trim, s - .8, s + .8, y + 1.95, y + 2.15, -.03, .06)
    for s in (.2 - h, h - .2):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, BROWN)
    for s in (-4.6, .2, 4.8):                              # skylights lying on the steep slope
        at = lambda u, t: f.p(s + u, eave + .16 + t * 2.7, .16 - t * 1.25)
        for mat, u0, u1, t0, t1, lift in ((BROWN, -.48, .48, .3, .88, 0), (GLASS, -.36, .36, .37, .81, .04)):
            quad = [at(u0, t0), at(u1, t0), at(u1, t1), at(u0, t1)]
            m.face(mat, [(x + f.n[0] * lift, y + lift * .5, z + f.n[1] * lift) for x, y, z in quad], (f.n[0], .5, f.n[1]))
