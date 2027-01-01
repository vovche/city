"""Tatarska 11: a long peeling house beside the church and the green head of the same block, a step nearer to the street.

w_178 (2019) and w_211 (2015) show the street side, w_272 the grey north end with its boarded gable.
A guess: the last peach window, which the green corner hides, the second green window, the south end and the yard.
"""
from front_kit import patch
from piatnytska_kit import FRAME, PLASTIC, bare_roof, eaves, pipe, roof, row
from side_kit import bare_walls, skirt
from town_kit import WHITE

PEACH, FOOT, SMOOTH = 'plaster_worn__cdb29d', 'plaster_worn__aea599', 'plaster_worn__97938e'
GREEN, SHEETS, STEEL = 'plaster_worn__95a05a', 'roof_slate__8f8d89', 'roof_seam__b4b7b8'
BOARDS, GAS, BRICK = 'wood_planks__5a3530', 'metal_painted__cf9f3a', 'brick_old__bb9477'


def eleven(m, ring, foot, floor, eave, top, grade):
    west, notch, head, south, east_head, step, east, north = bare_walls(m, ring, eave)
    foot, h = foot - .08, west.length / 2
    bays = [1.6 - h + 2.65 * k for k in range(6)]
    for f in (west, east, north):
        skirt(m, f, FOOT if f is not north else SMOOTH, foot, floor, .03 if f is west else 0)
    row(m, west, PEACH, -h, h, floor, eave, bays, floor + .95, 1.05, 1.75, PLASTIC, 0)
    k, n = east.length / 2, north.length / 2
    row(m, east, PEACH, -k, k, floor, eave, (-6, -2, 2, 6), floor + .95, 1.05, 1.75, PLASTIC, 0)
    row(m, north, SMOOTH, -n, n, floor, eave, (), 0, 1, 1)
    for f, half, ends in ((west, h, (.6, 0)), (north, n, (.6, .6))):
        eaves(m, f, -half, half, eave - .16, ends, 'plaster_worn__c9c0b4')
        f.block(m, 'plaster_worn__c9c0b4', -half, half, eave - .84, eave - .76, -.03, .04)
    if m.full:                                             # plaster fallen off between the windows
        for s, y, a, b in ((bays[0] + 1.33, floor + 1.75, .48, .5), (bays[1] + 1.33, floor + 1.7, .42, .55),
                           (bays[4] + 1.4, floor + .55, .5, .4)):
            patch(m, west, BRICK, s, y, a, b)
        for s, y, a, b in ((bays[2] + 1.3, floor + .5, 1.2, .35), (bays[4] + 1.2, floor + 2.2, .5, .9)):
            patch(m, west, 'plaster_worn__bfa994', s, y, a, b)
        patch(m, west, 'stone_rubble__b5ab98', bays[1] - .6, floor - .8, .45, .4, .06)
        line = [(.35 - h, foot + 1.0), (.35 - h, eave - 1.0), (h - 3, eave - 1.0)]
        for (a, b), (c, d) in zip(line, line[1:]):
            m.beam(GAS, west.p(a, b, .12), west.p(c, d, .12), .05)
    green_head(m, (notch, head, south, east_head, step), foot, floor, eave, grade)
    bare_roof(m, ring, eave, SHEETS)
    way = (north.n[0], north.n[1])
    body = [west.a, west.at(h + 4.0), east.at(-k - 4.0), north.a]
    roof(m, body, eave, SHEETS, 27, .45, (way,), BOARDS)
    roof(m, [head.a, head.b, south.b, east_head.b], eave + .12, STEEL, 38, .45)
    x, z = west.at(h - 4.5, -2.0)
    m.beam('metal_painted__a9adae', (x, eave + .6, z), (x, eave + 2.1, z), .22)


def green_head(m, walls, foot, floor, eave, grade):
    notch, head, south, east, step = walls
    for f in walls:
        half = f.length / 2
        skirt(m, f, 'plaster_worn__a7a49a', foot, floor)
        spots = {head: (-2.5, 1.9), south: (-5, 0, 5)}.get(f, ())
        holes = row(m, f, GREEN, -half, half, floor, eave, spots, floor + .9, .8, 1.85, FRAME, .2, sill=True)
        for x in holes:                                     # a pointed white head over every window
            top = x.y + x.h
            f.shape(m, WHITE, [(x.s - .62, top + .16), (x.s + .62, top + .16), (x.s + .62, top + .26), (x.s, top + .52),
                               (x.s - .62, top + .26)], .06, .06 if m.full else 0)
        f.block(m, WHITE, -half, half, eave - .42, eave - .02, -.03, .06)
        if half > 2:
            for u in (-1, 1):
                f.block(m, WHITE, *sorted((u * half, u * (half - .32))), floor, eave - .42, -.03, .05)
    head.block(m, 'metal_painted__c3c7c9', -head.length / 2 - .4, head.length / 2 + .4, eave - .06, eave + .12, .38, .56)
    pipe(m, head, head.length / 2 - .5, grade(*head.at(3, .3)), eave, 'metal_painted__c3c7c9')
    s = .75 - head.length / 2
    m.beam('metal_painted__a9873f', head.p(s, foot + .9, .1), head.p(s, floor + 2.5, .1), .06)
