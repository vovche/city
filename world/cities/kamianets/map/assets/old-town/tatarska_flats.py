"""Three blocks along Tatarska seen past their neighbours.

8, the yellow gable end over the ivy beside number 6 (w_199). 12, the peeling north end behind number 10 (w_105, w_194).
17, two storeys of flats above the ruins of the church, whole in s_124; its north end is in x_054.
A guess: on 8 the lower storey and the street side beyond its first window, on 12 the two far bays, all yard sides.
"""
from front_kit import patch
from pink_parts import Arch
from piatnytska_kit import DARK, FRAME, PLASTIC, bare_roof, bars, eaves, pipe, pot, railing, roof, row
from side_kit import skirt, slab
from tatarska_kit import side
from town_kit import GLASS, IRON, PALE, WHITE

YELLOW, BAND, GREY = 'plaster_worn__dcbf90', 'plaster_worn__d9d4ca', 'plaster_worn__aaa39f'
PEEL, SALMON, PLINTH = 'plaster_worn__bca488', 'plaster_worn__bf9474', 'plaster_worn__77766f'
APRICOT, BLOCKS, SHEETS = 'plaster_worn__dbb99e', 'stone_rubble__918d88', 'roof_slate__918f8d'


def eight(m, ring, foot, floor, eave, top, grade):
    end, street = side(m, ring, (-75.3, -291.7), eave), side(m, ring, (-74.4, -277.8), eave)
    foot, h, k = foot - .08, end.length / 2, street.length / 2
    levels = (floor, floor + 2.9, eave)
    out = Arch(-1.8, levels[1] + .1, .85, 2.1, 0, WHITE, .12)
    bays = [k - 2.3 - 4.2 * i for i in range(6)]
    for f in (end, street):
        skirt(m, f, 'plaster_worn__a49a8b', foot, floor)
    for y0, y1 in zip(levels, levels[1:]):
        row(m, end, YELLOW, -h, h, y0, y1, (), 0, 1, 1, more=[out] if y0 == levels[1] else [])
        row(m, street, YELLOW, -k, k, y0, y1, bays, y0 + .9, 1.15, 1.5, PLASTIC, 0)
    for f, half in ((end, h), (street, k)):
        f.block(m, BAND, -half, half, eave - .55, eave - .05, -.03, .03)
        for s in (-1, 1):
            f.block(m, BAND, *sorted((s * half, s * (half - .4))), floor, eave - .55, -.03, .035)
    y = levels[1] + .1
    railing(m, [end.p(-2.45, y, .05), end.p(-2.45, y, .3), end.p(-1.15, y, .3), end.p(-1.15, y, .05)], 1.0, .13)
    end.block(m, PALE, -2.5, -1.1, y - .1, y, -.03, .34)
    pipe(m, street, k - .2, grade(*street.at(k - .2, .3)), eave, 'metal_painted__5a4a44')
    bare_roof(m, ring, eave, 'roof_metal_tile__4d423f')
    ways = [(end.n[0], end.n[1]), (-end.n[0], -end.n[1])]
    roof(m, ring, eave, 'roof_metal_tile__4d423f', 32, .45, ways, YELLOW)
    end.block(m, WHITE, -.8, -.2, eave + .55, eave + 2.45, -.02, .04)   # the narrow light of the attic
    end.block(m, GLASS, -.7, -.3, eave + 2.05, eave + 2.36, 0, .07)
    x, z = end.at(2.2, -1.6)
    pot(m, x, z, eave + 1.2, eave + 4.7, 'metal_painted__54484a', .4, .4, end.d)


def twelve(m, ring, foot, floor, eave, top, grade):
    f = side(m, ring, (-92.8, -221.7), eave)
    foot, h, second, bays = foot - .08, f.length / 2, floor + 3.05, (-4.7, 0, 4.7)
    skirt(m, f, PLINTH, foot, floor, .05)
    row(m, f, PEEL, -h, h, floor, second, bays, floor + .85, 1.15, 1.4, PLASTIC, .17)
    row(m, f, PEEL, -h, h, second, eave, bays, second + .8, 1.15, 1.45, FRAME, .17)
    f.block(m, SALMON, -h, h, floor, floor + .45, -.03, .015)
    f.block(m, 'plaster_worn__c9c2b2', -h, h, floor + .45, floor + .56, -.03, .07)
    f.block(m, 'plaster_worn__c9c2b2', -h, h, second - .1, second + .04, -.03, .09)
    eaves(m, f, -h, h, eave - .15, (0, 0), 'plaster_worn__c8baa2')
    f.block(m, 'plaster_worn__c8baa2', -h, h, eave - .72, eave - .62, -.03, .05)
    if m.full:                                             # the plaster is gone, stone shows
        for s, y, a, b in ((-2.3, eave - 1.2, 1.1, .3), (2.2, second + 1.6, .7, .5), (-6.0, second + 1.2, .5, .7)):
            patch(m, f, 'stone_rubble__b5a78c', s, y, a, b)
        for s, y, a, b in ((-2.2, second + .45, .9, .3), (2.4, floor + 1.4, .8, .6), (-6.1, floor + 1.9, .4, .5)):
            patch(m, f, 'plaster_worn__d2b79c', s, y, a, b)
    bare_roof(m, ring, eave, 'roof_slate__a3a29b')
    roof(m, ring, eave, 'roof_slate__a3a29b', 25, .4)
    for s, back, tall in ((-.6, 6.3, 4.3), (.6, 5.4, 4.0)):
        x, z = f.at(s, -back)
        pot(m, x, z, eave + 2.2, eave + tall, 'plaster_worn__a6917f', .42, .42, f.d)


def seventeen(m, ring, foot, floor, eave, top, grade):
    f, end = side(m, ring, (-86.2, -172.1), eave), side(m, ring, (-75.9, -180.3), eave)
    foot, second, h, k = foot - .08, floor + 3.5, f.length / 2, end.length / 2
    wide, slim = (-6.7, 6.6), (-3.3, -.2, 2.85)
    for w in (f, end):
        skirt(m, w, 'plaster_worn__8d8883', foot, floor)
    low, high = floor + .85, second + .9
    door = Arch(3.0, floor + .02, 1.45, 2.4, 0, 'wood_planks__3a2320', .22)
    dark = Arch(-.2, low + .05, 1.05, 1.55, 0, GLASS, .18)
    pvc = lambda bays, w, y: [Arch(s, y, w, 1.6, 0, GLASS, .16) for s in bays]
    row(m, f, APRICOT, -h, -1.55, floor, second, (-6.7,), low, 1.9, 1.65, PLASTIC, 0, more=pvc((-3.3,), 1.05, low))
    row(m, f, BLOCKS, -1.55, 4.9, floor, second, (), 0, 1, 1, more=[dark, door])
    row(m, f, APRICOT, 4.9, h, floor, second, (6.6,), low, 1.9, 1.65, PLASTIC, 0)
    row(m, f, GREY, -h, h, second, eave, wide, high, 1.9, 1.6, PLASTIC, 0, more=pvc(slim, 1.1, high))
    bars(m, f, dark, .05, .2)
    for a, b in ((-h, -1.55), (4.9, h)):
        f.block(m, APRICOT, a, b, second - .26, second - .02, -.03, .05)
    row(m, end, GREY, -k, k, floor, second, (), 0, 1, 1)
    row(m, end, GREY, -k, k, second, eave, (-1.8,), high, 1.15, 1.5, PLASTIC, 0)
    f.block(m, 'metal_painted__d5d8d8', -2.05, -1.2, eave - 2.35, eave - 1.8, .02, .34)   # an air conditioner
    entrance(m, f, 3.0, floor, grade)
    for w, s in ((f, .12 - h), (f, h - .12)):
        pipe(m, w, s, grade(*w.at(s, .3)), eave, 'metal_painted__c9ccca')
    line = [f.p(s, grade(*f.at(s, 2.4)), 2.4) for s in (-h - 1, -5.3, 0, 5.3, h + 3)]
    railing(m, line, 1.1, .25)
    for a, b in zip(line, line[1:]):
        m.solid((a[0], a[2]), (b[0], b[2]), .06, a[1] - .3, a[1] + 1.1)
    bare_roof(m, ring, eave, SHEETS)
    roof(m, ring, eave, SHEETS, 21.5, .4)
    for s, back, low, tall, w in ((-4.3, 5.0, 1.7, 3.6, .24), (-1.55, 4.4, 1.5, 3.8, .3), (4.45, 4.4, 1.5, 3.8, .24),
                                  (-5.3, 10.6, 1.4, 3.3, .75), (7.4, 10.2, .8, 2.9, .75)):
        x, z = f.at(s, -back)
        pot(m, x, z, eave + low, eave + tall, 'plaster_worn__a39c95', w, .36, f.d)


def entrance(m, f, s, floor, grade):
    """A gabled hood on two brackets over the door, a step with a railing."""
    y, e, deep = floor + 2.75, 1.3, 1.15
    for u in (-1, 1):
        slab(m, 'metal_painted__4c4440', [f.p(s, y + .55, .02), f.p(s, y + .55, deep), f.p(s + u * e, y, deep),
                                         f.p(s + u * e, y, .02)], thick=.06)
        m.beam(DARK, f.p(s + u * 1.1, y - .7, .02), f.p(s + u * 1.1, y - .05, deep - .1), .07)
    f.shape(m, 'wood_planks__5b4a42', [(s - e + .1, y), (s + e - .1, y), (s, y + .48)], deep - .06)
    ground = grade(*f.at(s, .8))
    f.block(m, PALE, s - 1.3, s + 1.1, ground - .4, floor - .02, .01, 1.2)
    f.block(m, PALE, s - 1.65, s - 1.3, ground - .4, (floor + ground) / 2, .01, 1.2)
    railing(m, [f.p(s + 1.05, floor, .1), f.p(s + 1.05, floor, 1.15), f.p(s - .1, floor, 1.15)], .9, .2, IRON)
