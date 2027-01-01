"""Zarvanska 7/1, a new house: a brick front, a pale one beyond it, one eave and a row of tall dormers over both.

Seen aslant in w_208. A guess: the roof behind the dormers (a mansard), the other sides, the lower openings of the pale part.
"""
from pink_parts import Arch
from piatnytska_kit import DARK, bare_roof, mould, pipe, railing, roof, row, tent
from side_kit import shade, skirt
from tatarska_kit import side
from town_kit import PALE

BRICK, CREAM, TILE = 'brick_old__b98d70', 'plaster_worn__d3cec6', 'roof_metal_tile__8d6350'
LINTEL, FOOT, DOOR = 'plaster_worn__b9bdb2', 'stone_plinth__97918a', 'wood_planks__2f2522'
DORMERS = (-8.0, -4.2, -.3, 3.7, 7.6)


def brick(m, ring, foot, floor, eave, top, grade):
    f = side(m, ring, (53.9, -73.2), eave)
    foot, second, h, cut = foot - .08, floor + 3.7, f.length / 2, -2.1
    skirt(m, f, FOOT, foot, floor)
    doors = [Arch(s, floor + .02, 1.05, 2.6, 0, DOOR, .22) for s in (-.3, 7.4)]
    row(m, f, BRICK, cut, h, floor, second, (3.6,), floor + .7, 1.0, 1.9, DARK, 0, more=doors)
    row(m, f, BRICK, cut, h, second, eave, (-.3, 7.4), second + .35, .95, 2.45, DARK, 0)
    porch = Arch(-4.0, floor + .02, 2.3, 2.7, 0, 'wood_planks__4d3a30', 1.0)
    row(m, f, CREAM, -h, cut, floor, second, (-8.0,), floor + .7, 1.0, 1.9, DARK, 0, more=[porch])
    row(m, f, CREAM, -h, cut, second, eave, (-8.0, -4.2), second + .9, .9, 1.6, DARK, 0)
    for s, y in ((-.3, second + 2.8), (7.4, second + 2.8), (3.6, floor + 2.6)):
        f.block(m, LINTEL, s - .62, s + .62, y, y + .24, -.03, .03)
    mould(m, f, -h, cut, eave - .3, [(-.95, -.8, .06), (-.55, -.38, .12), (-.38, -.2, .2)], (0, 0), CREAM)
    for s, half in ((-.3, .95), (7.4, 1.0), (-4.0, 1.5)):
        shade(m, f, s - half, s + half, floor + 3.05, 1.0, .12, 'metal_painted__3a3634')
    f.block(m, 'metal_painted__c59a62', cut, h - .5, floor + 3.2, floor + 3.25, 0, .09)
    for s in (h - .2, -5.7, .3 - h):
        pipe(m, f, s, grade(*f.at(s, .3)), eave - .45, 'metal_painted__8d9496')
    low = grade(*f.at(-4.0, 1.4))                          # steps up to the porch
    n = max(1, round((floor - low) / .17))
    for k in range(n):
        f.block(m, PALE, -5.1, -2.9, low - .4, floor - (floor - low) * k / n, .01, .5 + .28 * k)
    line = [f.p(-2.95, floor, .15), f.p(-2.95, low + .1, .4 + .28 * n)]
    railing(m, line, .95, .4, 'metal_painted__b98a55')
    for s in (-.3, 7.4):
        f.block(m, PALE, s - .8, s + .8, foot, floor - .02, .01, .55)
    bare_roof(m, ring, eave, TILE)
    roof(m, ring, eave, TILE, 30, .4, (), CREAM, [(0, 0), (2.3, 3.1), (12, 5.6)])
    for s in DORMERS:
        tent(m, f, s, eave + .35, .95, .3, 1.05, TILE, BRICK if s > cut else CREAM, 2.6, 2.05)
        f.block(m, LINTEL, s - .95, s + .95, eave + 2.3, eave + 2.52, -.35, -.26)
