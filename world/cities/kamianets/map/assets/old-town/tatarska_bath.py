"""Tatarska 15, the city bath house: one tall storey of rough grey blocks with white hoods, behind whitewashed fence posts.

The street side is in s_124, w_106 and w_195. A guess: the last wall in the shade of Tatarska 13, the openings under the red
awning, the yard sides, the length of the wire fence.
"""
from piatnytska_kit import PLASTIC, bare_roof, mould, pipe, railing, roof, row
from pink_parts import Arch
from side_kit import bare_walls, pillar, shade, skirt
from tatarska_kit import leaf_gate
from town_kit import IRON, WHITE, Frame

BLOCKS, CREAM, SHEETS = 'stone_rubble__a09b95', 'plaster_worn__ddd2b2', 'roof_slate__8a8883'
YARD, PIPE, RED = 'plaster_worn__bdb5a8', 'metal_painted__5e2c2a', 'metal_painted__8e3f38'
FOOT = 'stone_rubble__9a958e'


def bath(m, ring, foot, floor, eave, top, grade):
    walls = bare_walls(m, ring, eave)
    foot, high = foot - .08, floor + .85
    end, front, low = walls[6], walls[8], walls[10]
    for i, f in enumerate(walls):
        h = f.length / 2
        skirt(m, f, FOOT if i in (6, 7, 8, 9, 10) else YARD, foot, floor)
        if i in (6, 8):
            n = 9 if i == 8 else 3
            bays = [-h + 1.7 + (f.length - 3.4) * k / (n - 1) for k in range(n)]
            for x in row(m, f, BLOCKS, -h, h, floor, eave, bays, high, .95, 1.85, PLASTIC, 0, sill=False):
                hooded(m, f, x)
            for a, b in zip(bays, bays[1:]) if m.full else ():     # small red plates of the wall ties
                f.block(m, RED, (a + b) / 2 - .09, (a + b) / 2 + .09, eave - 1.02, eave - .8, -.02, .05)
        elif i == 10:
            door = Arch(-.6, floor + .02, 1.3, 2.4, 0, 'wood_planks__3c2a26', .3)
            row(m, f, YARD, -h, h, floor, eave, (-2.8, 1.6), high, .95, 1.75, PLASTIC, .12, more=[door])
        else:
            count = int(f.length / 3.6) if f.length > 6 else 0
            bays = [f.length * ((k + .5) / count - .5) for k in range(count)]
            row(m, f, BLOCKS if h < 1 else YARD, -h, h, floor, eave, bays, high + .3, 1.1, 1.5, PLASTIC, 0)
        if i in (6, 8, 10):
            mould(m, f, -h, h, eave - .15, [(-.62, -.3, .05), (-.3, -.17, .14), (-.17, -.03, .28)], (0, 0), CREAM)
    h, k = front.length / 2, low.length / 2
    for f, s in ((front, h), (low, k), (front, -h)):        # pale corner strips
        f.block(m, CREAM, *sorted((s, s - .5 * (1 if s > 0 else -1))), floor, eave - .3, -.03, .06)
    shade(m, low, -k - .2, k - 1.2, eave - .55, 1.5, .55, RED)
    for f, s in ((front, h - .1), (front, 2.75), (front, -3.9), (front, .3 - h), (low, k - .15), (low, .35 - k)):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, PIPE)
    bare_roof(m, ring, eave, SHEETS)
    ne, nw, sw, se = walls[4].b, walls[6].a, low.b, walls[0].a
    east = Frame(walls[4].b, walls[0].b)                    # the yard side of the main range, in line
    roof(m, [front.a, front.b, east.at(east.length / 2), east.at(-east.length / 2 + 6.8)], eave, SHEETS, 24.5, .4)
    roof(m, [ne, nw, front.at(1), east.at(4)], eave, SHEETS, 22, .4)
    roof(m, [front.at(3, -1.4), sw, se, east.at(3)], eave, SHEETS, 23, .4)
    wing = walls[2]
    roof(m, [walls[1].b, wing.b, wing.at(wing.length / 2, -14), wing.at(-wing.length / 2, -14)], eave - .1, SHEETS, 22, .35)
    street_fence(m, grade)


def hooded(m, f, x):
    """A white surround, wider at the head, with a small key on top."""
    a, b, top = x.s - x.w / 2, x.s + x.w / 2, x.y + x.h
    for l, r, low, high, out in ((a - .22, a, x.y, top, .06), (b, b + .22, x.y, top, .06), (a - .22, b + .22, top, top + .3, .06),
                                 (a - .36, a - .22, top - .42, top + .3, .08), (b + .22, b + .36, top - .42, top + .3, .08),
                                 (x.s - .13, x.s + .13, top + .3, top + .43, .08), (a - .24, b + .24, x.y - .1, x.y, .13)):
        f.block(m, WHITE, l, r, low, high, -.03, out)


def street_fence(m, grade):
    """The gate beside Tatarska 13, three posts of a wicket, then posts with railings between them."""
    f = Frame((-75.5, -219.0), (-83.6, -189.0))
    h = f.length / 2
    leaf_gate(m, f, -h + .1, 3.5 - h, 1.9, 'metal_painted__262525', grade, 0, IRON, False)
    spots = [3.9 - h, 5.0 - h, 6.1 - h]
    while spots[-1] + 3.3 < h:
        spots.append(spots[-1] + 3.3)
    for s in spots:
        x, z = f.at(s)
        pillar(m, x, z, grade(x, z), 1.9, f.d)
    for a, b in zip(spots, spots[1:]):
        g = [grade(*f.at(s)) for s in (a, b)]
        f.block(m, 'plaster_worn__e4e1da', a + .2, b - .2, min(g) - .4, max(g) + (1.2 if b < 6.5 - h else .4), -.17, .17)
        if b > 6.5 - h:
            railing(m, [f.p(a + .27, max(g) + .4, 0), f.p(b - .27, max(g) + .4, 0)], 1.05, .2)
        m.solid(f.at(a), f.at(b), .2, min(g) - .4, max(g) + 1.4)
