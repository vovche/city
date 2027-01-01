"""The east side of Piatnytska Street: 1 with its unfinished brick half, 5 and 7.

A guess: the yard sides, the gable of the brick half, the inside of the low yellow yard house beside 7.
"""
from pink_parts import Arch, balcony, band, downpipe, framed, grille, mould, plinth, wall
from piatnytska_kit import DARK, FRAME, PLASTIC, bare_roof, belt, eaves, front, niche, pipe, pot, railing, roof, row, steps
from town_kit import GLASS, IRON, PALE, WHITE, Frame
from zarvanska_upper import courses, gaps

W = (-1, -.08)
OCHRE, CREAM, BRICK = 'plaster_worn__dba552', 'plaster_worn__edd9a4', 'brick_old__bd8560'
PEEL, PEEL_LOW, RED_DOOR = 'plaster_worn__d6b283', 'plaster_worn__cfae86', 'wood_planks__8a3220'
LEAF, MINT, ROUGH = 'plaster_worn__8ab27d', 'plaster_worn__b5ccb1', 'stone_rubble__a39a86'
SLATE, TIN = 'roof_slate__8a867f', 'roof_metal_tile__3f6a55'


def one(m, ring, foot, floor, eave, top, grade):
    f = front(m, ring, W, floor, eave)
    h, foot, second = f.length / 2, foot - .08, floor + 3.5
    door = Arch(1.75, floor, 1.25, 2.5, 0, 'wood_planks__3a2a28', .3)
    lattice = Arch(-1.3, floor, 1.2, 2.5, 0, 'wood_planks__d9d6cc', .2)
    wall(m, f, ROUGH, -h, h, foot, floor)
    low = row(m, f, OCHRE, 0, h, floor, second, (5.5, 8.15, 9.35), floor + .95, .95, 1.65, more=[door])
    high = row(m, f, CREAM, 0, h, second, eave, (5.3, 7.35, 9.35), second + .95, .9, 1.65,
               more=[Arch(1.9, second + .95, 1.25, 1.65, 0, GLASS, .18)])
    wide = Arch(1.9, second + .95, 1.25, 1.65, 0, GLASS, .18)
    for x in (*high, wide):
        a = x.w / 2
        mould(m, f, x.s - a - .24, x.s + a + .24, x.y + x.h + .15, [(0, .14, .08), (.14, .26, .2)], (1, 1))
        framed(m, f, x.s - a - .1, x.s + a + .1, second + .15, second + .68)
    niche(m, f, wide.s, wide.y - .13, 1.51, 1.91, .13)
    band(m, f, door, 0, .22, door.y, .07)
    mould(m, f, door.s - .95, door.s + .95, door.y + door.h + .22, [(0, .15, .1), (.15, .28, .24)], (1, 1))
    belt(m, f, 0, h, second)
    eaves(m, f, 0, h, eave)
    row(m, f, BRICK, -h, 0, floor, second, (-8.6, -6.2, -3.8), floor + .8, 1.0, 1.7, 'wood_planks__4a3550', 0, more=[lattice],
            sill=False)
    row(m, f, BRICK, -h, 0, second, eave, (-8.6, -5.4, -2.2), second + .8, 1.0, 1.7, 'wood_planks__4a3550', 0, sill=False)
    for s in (-8.6, -6.2, -3.8) if m.full else ():
        f.block(m, 'plaster_worn__a9a59b', s - .62, s + .62, floor + .45, floor + .78, -.02, .02)
    ground = min(grade(*f.at(s, 1.6)) for s in (-2.2, .5, 3.4))
    f.block(m, ROUGH, -2.2, 3.3, ground - .4, floor - .12, .01, 1.5)
    f.block(m, PALE, -2.25, 3.35, floor - .12, floor - .02, .01, 1.55)
    steps(m, f, -3.3, -2.25, grade(*f.at(-2.8, 1)), floor - .15, PALE, .3, .3)
    railing(m, [f.p(-2.15, floor, 1.45), f.p(3.25, floor, 1.45), f.p(3.25, floor, .08)])
    a, b = f.at(-2.2, .75), f.at(3.3, .75)
    m.solid(a, b, .75, ground - .4, floor)
    for s in (.12, h - .15):
        pipe(m, f, s, grade(*f.at(s, .3)), eave)
    halves = [(-12.4, 260.4), (9.0, 261.9), (8.2, 272.6), (-12.65, 271.15)], [(-12.65, 271.15), (8.2, 272.6), (7.4, 283.4),
            (-12.9, 281.9)]
    bare_roof(m, ring, eave, SLATE)
    for quad, face, sheet in zip(halves, (BRICK, CREAM), ('roof_slate__7d7a75', 'roof_seam__8d9294')):
        r = roof(m, quad, eave, sheet, 50, .35, (W, (1, 0)), face)
        cx, cz = [sum(p[k] for p in quad) / 4 for k in (0, 1)]
        pot(m, cx + 2, cz + 1.2, eave + 3, eave + r.top() + .8)
    middle = h / 2
    for s, y, w, tall in ((middle - 1.6, eave + .9, .95, 1.5), (middle + 1.6, eave + .9, .95, 1.5), (middle, eave + 3.7, .8,
            1.25)):
        gable_window(m, f, s, y, w, tall, WHITE)
        gable_window(m, f, s - h, y, w, tall, BRICK)


def gable_window(m, f, s, y, w, h, trim, wood=FRAME):
    """A window laid on a gable, whose wall is one face of the roof."""
    f.block(m, GLASS, s - w / 2, s + w / 2, y, y + h, -.05, .02)
    if m.full:
        f.block(m, wood, s - .035, s + .035, y, y + h, .01, .045)
        f.block(m, wood, s - w / 2, s + w / 2, y + h * .62, y + h * .62 + .06, .01, .045)
        niche(m, f, s, y - .13, w + .26, h + .26, .13, trim)
        f.block(m, trim, s - w / 2 - .2, s + w / 2 + .2, y - .2, y - .12, -.03, .14)


def five(m, ring, foot, floor, eave, top, grade):
    f, side = front(m, ring, (-1, .1), floor, eave), front(m, ring, (0, -1), floor, eave)
    h, k, foot, second = f.length / 2, side.length / 2, foot - .08, floor + 3.2
    doors = [Arch(-4.15, floor - .2, 1.15, 2.6, 0, RED_DOOR, .12), Arch(-2.7, floor - .2, 1.0, 2.5, 0, RED_DOOR, .12)]
    wall(m, f, 'plaster_worn__a79a86', -h, h, foot, floor - .2)
    row(m, f, PEEL_LOW, -h, h, floor - .2, second, (1.95, 4.05), floor + .55, 1.2, 1.75, PLASTIC, 0,
        more=[*doors, Arch(-1.2, floor + .65, 1.0, 1.65, 0, GLASS, .14)], deep=.12)
    row(m, f, PEEL, -h, h, second, eave, (2.3, 4.05), second + .75, 1.05, 1.95, PLASTIC, 0,
        more=[Arch(-3.35, second + .9, .8, 1.5, 0, GLASS, .14), Arch(-.3, second + .15, 1.5, 2.3, 0, GLASS, .14)], deep=.14)
    for d in doors if m.full else ():
        for y in (.12, .75, 1.38):
            for u in (-1, 1):
                c = d.s + u * d.w / 4
                f.block(m, 'wood_planks__6f2617', c - d.w * .18, c + d.w * .18, d.y + y + .05, d.y + y + .52, -.12, -.07)
        f.block(m, GLASS, d.s - d.w * .42, d.s + d.w * .42, d.y + 2.05, d.y + 2.4, -.12, -.08)
    glazed_balcony(m, f, -.15, second + .12)
    eaves(m, f, -h, h, eave, (1, 0), 'plaster_worn__c5a57c')
    wall(m, side, 'plaster_worn__c9ab82', -k, k, foot, floor + .9)
    row(m, side, PEEL, -k, k, floor + .9, eave, (-3.6, .9), second + .7, .8, 1.45, PLASTIC, 0)
    eaves(m, side, -k, k, eave, (0, 1), 'plaster_worn__c5a57c')
    side.block(m, 'metal_painted__5d8fb0', -k, k - 1.2, second - .28, second - .18, -.02, .24)
    for s in (-h + .1, h - .15):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    x, z = f.at(-.4, -3.2)
    pot(m, x, z, eave + .4, eave + 2.9, 'brick_old__a08c7c', w=.75, d=.4, along=f.d)
    for u in (-.4, .3):
        m.beam('metal_painted__8d9296', (x, eave + 3, z + u), (x, eave + 3.7, z + u), .16)


def glazed_balcony(m, f, s, y, half=1.55, deep=1.1):
    """A concrete slab, an old railing with flower boxes, and glass in thin frames under a tin sheet."""
    f.block(m, 'stone_plinth__8f887c', s - half, s + half, y - .2, y, -.05, deep)
    for u in (-half + .4, half - .4):
        f.block(m, 'stone_plinth__8f887c', s + u - .12, s + u + .12, y - .5, y - .18, -.05, deep * .6)
    a, b, o = s - half + .05, s + half - .05, deep - .05
    railing(m, [f.p(a, y, .05), f.p(a, y, o), f.p(b, y, o), f.p(b, y, .05)], iron='metal_painted__b9b2a6')
    f.block(m, GLASS, a + .04, b - .04, y + 1.0, y + 2.2, .05, o - .08)
    f.block(m, 'metal_painted__8d8a84', a - .15, b + .15, y + 2.2, y + 2.28, -.02, o + .2)
    f.block(m, 'plain__3f7a45', a + .1, b - .3, y + .85, y + 1.02, o + .02, o + .22)
    for k in range(6) if m.full else ():
        c = a + (b - a) * k / 5
        m.beam('metal_painted__d5d2ca', f.p(c, y + 1.0, o - .06), f.p(c, y + 2.2, o - .06), .045)
        if k < 5:
            f.block(m, 'plain__8a5f7a' if k % 2 else 'plain__5d7f3c', c + .1, c + .45, y + 1.0, y + 1.14, o + .03, o + .24)


def seven(m, ring, foot, floor, eave, top, grade):
    f, side = front(m, ring, (-1, -.35), floor, eave), front(m, ring, (-.35, 1), floor, eave)
    h, k, foot, second = f.length / 2, side.length / 2, foot - .08, floor + 4.0
    bays = (-5.85, -2.95, 2.95, 5.85)
    door = Arch(0, floor - .1, 1.25, 3.0, .12, RED_DOOR, .3)
    cellar = [Arch(s, floor - .75, .8, .45, 0, 'plain__191613', .25) for s in bays]
    plinth(m, f, ROUGH, -h, h, foot, floor - .1, cellar, grade)
    low = row(m, f, LEAF, -h, h, floor - .1, second, bays, floor + 1.0, 1.1, 2.0, RED_DOOR, .2, more=[door])
    high = row(m, f, MINT, -h, h, second, eave, (*bays, 0), second + .85, 1.1, 2.25, RED_DOOR, .2, .55)
    courses(m, f, LEAF, -h, h, floor + .75, second - .3, gaps([*low, door], .22), .42)
    courses(m, f, MINT, -h, h, second + .2, eave - .6, gaps(high, .3), .42)
    f.block(m, WHITE, -h, door.s - .85, floor + .5, floor + .72, -.03, .1)
    f.block(m, WHITE, door.s + .85, h, floor + .5, floor + .72, -.03, .1)
    for x in low:
        mould(m, f, x.s - .85, x.s + .85, x.y + x.h + .2, [(0, .14, .08), (.14, .27, .2)], (1, 1))
    for x in high if m.full else ():
        niche(m, f, x.s, x.y - .1, 1.95, 2.95, .07)
    for x in cellar:
        grille(m, f, x)
    band(m, f, door, 0, .2, door.y, .08)
    for s in (-h + .35, -4.4, 4.4, h - .35):
        f.block(m, WHITE, s - .3, s + .3, second + .1, eave - .5, -.03, .1)
        f.block(m, WHITE, s - .38, s + .38, eave - 1.0, eave - .5, -.03, .16)
    belt(m, f, -h, h, second, (0, 1))
    f.block(m, 'metal_painted__6f7f78', -h, h, second + .06, second + .1, -.02, .22)
    eaves(m, f, -h, h, eave, (0, 1))
    balcony(m, f, 0, second + .14, 1.65, .95, 2)
    for s in (-1.35, -.45, .45, 1.35) if m.full else ():
        f.block(m, 'plain__5d7f3c', s - .38, s + .38, second + 1.0, second + 1.22, .82, 1.06)
        f.block(m, 'plain__c9b6c0', s - .28, s + .28, second + 1.2, second + 1.3, .86, 1.02)
    wall(m, side, MINT, -k, k, foot, floor)
    row(m, side, MINT, -k, k, floor, eave, (-2.6, 1.4), second + .9, .95, 1.7, FRAME, .12)
    for s in (-h + .75, -1.75, 1.75, h - .05):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    for s in (-3, 3):
        x, z = f.at(s, -5.4)
        pot(m, x, z, eave + 1, eave + 3.4, WHITE)
    forge(m, grade)


def forge(m, grade):
    """The low yellow yard house between 7 and the old magistrate: a wrought hood over its barred window."""
    f = Frame((-18.15, 353.3), (-20.85, 360.1))
    h, yellow = f.length / 2, 'plaster_worn__dba63a'
    ground = min(grade(*f.at(s, .3)) for s in (-h, h))
    floor, top = max(grade(*f.at(s, .3)) for s in (-h, h)) + .1, ground + 3.9
    pane, door = Arch(-1.0, floor + 1.0, 1.5, 1.5, .25, 'wood_planks__a08a6a', .15), Arch(2.4, floor, 1.0, 2.2, 0, DARK, .15)
    wall(m, f, ROUGH, -h, h, ground - .6, floor)
    wall(m, f, yellow, -h, h, floor, top, [pane, door])
    f.block(m, yellow, -h, h, floor, top - .02, -4.2, -.3)
    f.block(m, 'roof_seam__6d7274', -h - .1, h + .1, top, top + .08, -4.3, .25)
    for x in (pane, door):
        niche(m, f, x.s, x.y - .1, x.w + .2, x.h + .2, .1, 'plaster_worn__c98f2e')
        a, b, y = x.s - x.w / 2 - .3, x.s + x.w / 2 + .3, x.y + x.h
        for k in range(4):                                   # the rounded tin hood
            u0, u1 = k / 4, (k + 1) / 4
            up, out = (lambda u: y + .55 - .55 * u * u), (lambda u: .02 + .75 * u)
            quad = [f.p(a, up(u0), out(u0)), f.p(b, up(u0), out(u0)), f.p(b, up(u1), out(u1)), f.p(a, up(u1), out(u1))]
            m.face('metal_painted__2b2422', quad, (f.n[0], 1.2, f.n[1]))
            m.face('metal_painted__2b2422', [(p, q - .02, r) for p, q, r in quad], (-f.n[0], -1.2, -f.n[1]))
        for s in (a, b) if m.full else ():
            m.beam(IRON, f.p(s, y - .35, .03), f.p(s, y + .02, .72), .035)
    f.block(m, WHITE, 1.45, 1.75, ground - .3, floor + 2.7, -.02, .15)
    m.solid(f.at(-h, -2), f.at(h, -2), 2.0, ground - .6, top)
