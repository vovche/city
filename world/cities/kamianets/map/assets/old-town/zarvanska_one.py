"""Zarvanska 1, a low white house under corrugated sheets; its far half towards the Polish Gate is painted mint.

Seen from the street in x_023, x_003 and w_191, from the gate tower in x_012 (a gable to the north, a hip to the south).
A guess: the east side, the north wing in the yard and its roof, the window of the white half on the street.
"""
from piatnytska_kit import PLASTIC, bare_roof, eaves, pipe, pot, roof, row
from side_kit import skirt
from tatarska_kit import side
from town_kit import GLASS

WHITEWASH, MINT, FOOT = 'plaster_worn__dcd5cd', 'plaster_worn__bfd3c9', 'plaster_worn__a8a39c'
SHEETS, ZINC, PIPE = 'roof_slate__8b8983', 'roof_seam__7f8b93', 'metal_painted__6c7074'


def one(m, ring, foot, floor, eave, top, grade):
    south, street = side(m, ring, (45.7, -348.5), eave), side(m, ring, (36.5, -356.7), eave)
    foot, h, k = foot - .08, south.length / 2, street.length / 2
    for f in (south, street):
        skirt(m, f, FOOT, foot, floor)
    row(m, south, WHITEWASH, -h, h, floor, eave, (1.9 - h, 6.1 - h), floor + 1.05, 1.05, 1.3, PLASTIC, 0)
    row(m, street, MINT, -k, .8, floor, eave, (-5.7, -3.5, -1.2), floor + .95, .95, 1.45, PLASTIC, 0)
    row(m, street, WHITEWASH, .8, k, floor, eave, (2.7, 5.3), floor + .95, .95, 1.45, PLASTIC, 0)
    for f, half, ends in ((south, h, (1, 0)), (street, k, (0, 1))):
        eaves(m, f, -half, half, eave - .15, ends, WHITEWASH)
    rust = 'metal_painted__9c7a68'                          # gas pipes on the south wall
    line = [(.4 - h, floor + 1.2), (.4 - h, eave - .95), (4.4 - h, eave - .95), (4.4 - h, eave - .75), (h - 1, eave - .75)]
    for (a, b), (c, d) in zip(line, line[1:]) if m.full else ():
        m.beam(rust, south.p(a, b, .09), south.p(c, d, .09), .04)
    for f, s in ((south, .15 - h), (street, .8)):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, PIPE)
    bare_roof(m, ring, eave, SHEETS)
    main = [(37.62, -349.63), (53.87, -347.3), (51.54, -361.49), (35.3, -363.8)]
    wing = [(51.8, -359.9), (50.07, -370.46), (40.25, -368.86), (41.6, -360.6)]
    roof(m, main, eave, SHEETS, 25, .4, ((-.16, -.99),), WHITEWASH)
    roof(m, wing, eave, ZINC, 19, .3)
    gable = side(m, [main[3], main[2], main[1], main[0]], (43.4, -362.6), 0)
    if m.full:
        gable.block(m, GLASS, -2.0, -1.4, eave + .8, eave + 1.5, -.02, .03)
    for x, z, tall in ((44.9, -357.3, 5.2), (45.8, -357.6, 5.0), (46.6, -354.6, 4.5)):
        pot(m, x, z, eave + 2.2, eave + tall, 'plaster_worn__c9c3b8', .3, .3)
