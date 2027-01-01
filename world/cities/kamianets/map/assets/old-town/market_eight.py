"""Armenian Market 8: three pale blue storeys, a gate to the yard and two doors (s_047).

The tree of the photograph hides the upper windows of the three bays at the left end: they repeat their
neighbours. A guess: the sides and the yard. The sign of the shop is not copied.
"""
from front_kit import downpipe
from pink_parts import Arch, mould, wall
from rows_troitska import clear_wall
from rows_upper import BLUE
from town_kit import GLASS, WHITE, wall_to
from zarvanska_upper import DARK, ZINC, awning, courses, gaps

RED, DOOR, LOW = 'wood_planks__7d3a2a', 'wood_planks__9b5f3c', 'plaster_worn__aecdd6'
BAYS, GATE, DOORS = 14, (6, 7), (3, 11)


def market_eight(m, ring, foot, floor, eave, top, grade):
    f = wall_to(ring, (.5, -1))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.7
    step = (f.length - 2.0) / BAYS
    place = lambda k: -h + 1.0 + step * (k + .5)
    gate = Arch((place(GATE[0]) + place(GATE[1])) / 2, floor - .6, 3.1, 3.35, 0, DARK, 1.6)
    low = [Arch(place(k), floor + .75, 1.15, 1.95, 0, GLASS, .18) for k in range(BAYS) if k not in (*GATE, *DOORS)]
    doors = [Arch(place(k), floor - .1, 1.2, 2.8, 0, DOOR, .2) for k in DOORS]
    base = floor - .1
    wall(m, f, 'plaster_worn__8d9296', -h, h, foot, base, [Arch(gate.s, gate.y, gate.w, base - gate.y, 0, DARK, 1.6)])
    wall(m, f, LOW, -h, h, base, belt, [*low, *doors, Arch(gate.s, base, gate.w, gate.y + gate.h - base, 0, DARK, 1.6)], RED)
    courses(m, f, LOW, -h, h, floor + .1, belt - .25, gaps([*low, *doors, gate], .05), .45)
    f.block(m, 'plaster_worn__8d9296', -h, gate.s - gate.w / 2, foot, floor - .12, -.02, .07)
    f.block(m, 'plaster_worn__8d9296', gate.s + gate.w / 2, h, foot, floor - .12, -.02, .07)
    for y0, y1, y, t in ((belt, belt + 3.75, 1.05, 2.05), (belt + 3.75, eave, .95, 1.6)):
        row = [Arch(place(k), y0 + y, 1.12, t, 0, GLASS, .16) for k in range(BAYS)]
        wall(m, f, BLUE, -h, h, y0, y1, row, RED)
        for x in row:
            f.block(m, ZINC, x.s - .66, x.s + .66, x.y - .07, x.y - .02, -.05, .09)
    for x in low:
        f.block(m, ZINC, x.s - .66, x.s + .66, x.y - .07, x.y - .02, -.05, .09)
    mould(m, f, -h, h, belt, [(-.18, -.05, .06), (-.06, .06, .13)], (.6, .6), 'plaster_worn__d3e2e6')
    mould(m, f, -h, h, eave, [(-.75, -.62, .07), (-.42, -.28, .16), (-.29, -.1, .34)], (.6, .6), 'plaster_worn__dbe7ea')
    if m.full:
        f.block(m, 'metal_painted__8a9ba1', gate.s - 1.5, gate.s - .5, floor - .5, floor + 2.6, -1.2, -1.12)
    awning(m, f, place(11) - 1.9, place(11) + 1.9, floor + 3.15, 1.1, 'roof_seam__3f474a', .2)
    for x in doors:
        f.block(m, 'stone_plinth__8d857c', x.s - 1, x.s + 1, foot, x.y - .02, 0, .7)
    for k in (4, 8):
        downpipe(m, f, place(k) + step / 2, grade(*f.at(place(k), .3)), eave, WHITE)
    downpipe(m, f, h - .35, grade(*f.at(h - .35, .3)), eave, WHITE)
