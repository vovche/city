"""Zarvanska 4: two fronts in one outline, a pink one with a gateway and dormers, and a taller peach one beyond it.

The street side is in x_024, the pink gable end and both roofs in x_012. A guess: the yard and the south end, the depth of
the peach half, the slope of its roof. The sheets hung on the balconies are plain, the colours are lifted from a dull day.
"""
from front_kit import downpipe
from pink_parts import Arch, mould, wall
from piatnytska_kit import DARK, FRAME, PLASTIC, bare_roof, bars, belt, pot, railing, roof, row, tent
from side_kit import bare_walls, slab
from tatarska_kit import plain
from town_kit import IRON, WHITE, Frame

PINK, LILAC, END = 'plaster_worn__cf9a88', 'plaster_worn__d8d1d3', 'plaster_worn__d6b09b'
PEACH, WARM, STONE = 'plaster_worn__dcc3ae', 'plaster_worn__d5b18d', 'stone_rubble__95908a'
TIN, SLATE, CHEEK = 'roof_tin__6c7479', 'roof_tin__57534f', 'metal_painted__4a5358'
FOOT, BROWN, SHEET = 'stone_rubble__9b937f', 'wood_planks__4a3029', 'metal_painted__2a2a2c'


def four(m, ring, foot, floor, eave, top, grade):
    yard, back, south, tall, front, end = bare_walls(m, ring, eave)
    bare_roof(m, ring, eave, TIN)
    foot, second, third, high = foot - .08, floor + 3.6, floor + 7.1, floor + 10.5
    pink_front(m, front, foot, floor, second, eave, grade)
    peach_front(m, tall, foot, floor, second, third, high)
    party = Frame(front.a, back.a)                          # from the street to the yard between the two halves
    n, up = end.length / 2, 1.7
    plain(m, end, FOOT, foot, floor)
    plain(m, end, END, floor, eave)
    plain(m, yard, FOOT, foot, floor)
    k = yard.length / 2
    row(m, yard, END, -k, k, floor, second, (-4, 0, 4), floor + 1.75, 1.05, 1.2, PLASTIC, 0)
    row(m, yard, END, -k, k, second, eave + up, (-4, 0, 4), second + .9, 1.05, 1.6, PLASTIC, 0)
    for f in (back, south):
        half = f.length / 2
        plain(m, f, FOOT, foot, floor)
        for y0, y1 in ((floor, second), (second, third), (third, high)):
            row(m, f, PEACH, -half, half, y0, y1, (-3.4, 0, 3.4) if f is back else (),
                y0 + (1.75 if y0 == floor else .95), 1.05, 1.2 if y0 == floor else 1.6, PLASTIC, 0)
    pink_roof(m, end, party, eave, up)
    party.wall(m, STONE, -party.length / 2, party.length / 2, second, high)
    outer = Frame(party.b, party.a)
    outer.wall(m, STONE, -party.length / 2, party.length / 2, second, high)
    quad = [back.a, south.a, tall.a, front.a]
    roof(m, quad, high, SLATE, 24, .5, ((-.42, -.91), (.42, .91)), STONE)
    x, z = tall.at(4.6, -1.6)
    pot(m, x, z, high + .2, high + 2.2, 'brick_old__7d6452', .75, .45, tall.d)
    gas = 'metal_painted__a9743a'
    line = [(.5 - n, grade(*end.at(.5 - n, .3)) + .3), (.5 - n, second - .3), (n - .6, second - .3)]
    for (a, b), (c, d) in zip(line, line[1:]) if m.full else ():
        m.beam(gas, end.p(a, b, .12), end.p(c, d, .12), .07)


def pink_front(m, f, foot, floor, second, eave, grade):
    h = f.length / 2
    way = Arch(-4.5, floor - .5, 2.3, 3.2, 1.15, 'plaster_worn__8d8784', 1.5)
    door = Arch(-1.75, floor - .05, 1.0, 2.75, 0, 'wood_planks__5a3127', .2)
    low, high = (.75, 2.95, 5.2), (-5.7, -3.75, .75, 2.95, 5.2)
    wall(m, f, FOOT, -h, h, foot, floor - .5)
    grilles = row(m, f, LILAC, -h, h, floor - .5, second, low, floor + .55, 1.1, 1.95, FRAME, .2, more=[way, door])
    out = Arch(-1.8, second + .1, 1.0, 2.6, 0, 'glass__20282e', .16)
    row(m, f, PINK, -h, h, second, eave, high, second + .85, 1.0, 1.75, PLASTIC, .2, more=[out])
    f.block(m, WHITE, h - .5, h, floor - .5, second - .24, -.03, .04)
    for x in grilles:
        bars(m, f, x, .05, .2)
    for a, b, y0, y1 in ((-2.45, -2.27, floor - .05, floor + 2.7), (-1.23, -1.05, floor - .05, floor + 2.7),
                         (-2.45, -1.05, floor + 2.7, floor + 2.9)):
        f.block(m, WHITE, a, b, y0, y1, -.03, .05)
    belt(m, f, -h, h, second, (0, .6))
    mould(m, f, -h, h, eave - .28, [(-.62, -.52, .05), (-.3, -.16, .12), (-.16, 0, .26)], (0, .6), 'plaster_worn__d9d2c8')
    if m.full:                                             # bare plaster under the second window from the end
        f.block(m, 'plaster_worn__8c7566', 2.0, 3.9, second + .12, second + .55, -.03, .012)
    balcony(m, f, -6.35, -.95, second + .05, 1.05, .45)
    lid = [f.p(-6.4, eave - .15, .03), f.p(-.9, eave - .15, .03), f.p(-.9, eave - .55, 1.25), f.p(-6.4, eave - .55, 1.25)]
    slab(m, 'metal_painted__7a8082', lid, thick=.04)
    for s in (-6.3, -3.6, -1.0):
        m.beam(IRON, f.p(s, second + 1.0, 1.0), f.p(s, eave - .5, 1.0), .035)
    for s in (h - .15, .1 - h):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave if s > 0 else eave + 3.4)
    for s in (-5.6, -3.2, -.8, 1.7, 5.0):
        tent(m, f, s, eave + .75, .58, .7, .5, TIN, CHEEK, 2.2, 1.35)
    x, z = f.at(3.4, -2.9)                                  # a broad stack that runs up the slope to the ridge
    pot(m, x, z, eave + .4, eave + 5.1, 'plaster_worn__b9b4ab', .33, 2.1, f.d)


def balcony(m, f, a, b, y, deep, hung):
    """A slab with bars; the last part of it, `hung` of the length, stands behind black sheets."""
    f.block(m, BROWN, a, b, y - .32, y, -.03, deep)
    line = [f.p(a + .04, y, .05), f.p(a + .04, y, deep - .04), f.p(b - .04, y, deep - .04), f.p(b - .04, y, .05)]
    railing(m, line, 1.0, .15)
    f.block(m, SHEET, b - (b - a) * hung, b, y + .1, y + .95, deep - .02, deep + .02)
    f.block(m, SHEET, b - .02, b + .02, y + .1, y + .95, .03, deep)
    for s in (a + .6, b - .6) if m.full else ():
        m.beam(IRON, f.p(s, y - .95, .03), f.p(s, y - .34, deep - .2), .05)
        m.beam(IRON, f.p(s, y - .9, .03), f.p(s, y - .6, deep * .35), .035)


def peach_front(m, f, foot, floor, second, third, high):
    h, bays = f.length / 2, (-4.35, -1.65, 1.15, 4.1)
    wall(m, f, FOOT, -h, h, foot, floor - .5)
    grilles = row(m, f, WARM, -h, h, floor - .5, second, bays, floor + .55, 1.05, 2.0, FRAME, .16)
    out = Arch(1.15, second + .1, 1.05, 2.75, 0, 'glass__20282e', .16)
    row(m, f, PEACH, -h, h, second, third, (-4.35, -1.65, 4.1), second + .95, 1.05, 1.9, FRAME, .16, more=[out])
    row(m, f, PEACH, -h, h, third, high, bays, third + .85, 1.05, 1.75, PLASTIC, 0)
    for x in grilles:
        bars(m, f, x, .05, .2)
    joints = 'plaster_worn__b8956f'
    for k in range(9) if m.full else ():
        y, last = floor - .3 + .42 * k, -h
        for s in (*bays, h + .75):
            if s - .75 > last:
                f.block(m, joints, last, min(h, s - .75), y - .012, y + .012, -.02, .012)
            last = s + .75
    belt(m, f, -h, h, second, (.6, 0))
    belt(m, f, -h, h, third, (.6, 0), 'plaster_worn__d9d2c8')
    f.block(m, 'plaster_worn__d9d2c8', -h, h, third + .3, third + .4, -.03, .06)
    mould(m, f, -h, h, high - .2, [(-.75, -.62, .06), (-.45, -.28, .14), (-.28, -.12, .26), (-.12, .02, .4)], (.6, 0))
    f.block(m, WHITE, h - .55, h + .02, high - 1.0, high, -.5, .1)
    balcony(m, f, -5.2, 1.85, second + .05, .95, .3)


def pink_roof(m, end, party, eave, up):
    """A steep slope with dormers to the street, a long low one to the yard."""
    ridge, over = 4.75, .45
    near, far = end.length / 2, party.length / 2
    at = lambda f, half, t, y, o=0.0: f.p(-half + t * 2 * half, y, o)
    cut = .383                                              # where the ridge crosses the depth of the house
    slope = ridge / (cut * end.length)
    for t0, y0, t1, y1 in ((-over / end.length, eave - over * slope, cut, eave + ridge),
                           (cut, eave + ridge, 1 + over / end.length, eave + up - .2)):
        # the party line starts on the street too, so equal shares of both give parallel edges
        slab(m, TIN, [at(end, near, t0, y0 + .05, .2), at(end, near, t1, y1 + .05, .2),
                      at(party, far, t1, y1 + .05), at(party, far, t0, y0 + .05)])
    end.shape(m, END, [(-near, eave), (near, eave), (near, eave + up), (-near + cut * 2 * near, eave + ridge)], 0)
    for (a, y0), (b, y1) in (((0, eave), (cut, eave + ridge)), ((cut, eave + ridge), (1, eave + up))):
        m.beam(DARK, at(end, near, a, y0, .2), at(end, near, b, y1, .2), .07, .14)
