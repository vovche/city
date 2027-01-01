"""The corner houses at both ends of Piatnytska Street: the pale green one opposite the Dominican church, 2 at the
Armenian Market, the picture gallery at 11 and the worn house with the carved portal at Virmenskyi Rynok 7.

A guess: the yard sides, the street front of the first house beyond its balcony, the bays of 7 behind the trees.
"""
import math

from pink_parts import Arch, band, downpipe, wall
from piatnytska_east import gable_window
from piatnytska_kit import (FRAME, PLASTIC, bare_roof, belt, cap_wall, eaves, front, gouge, niche, pipe, pot, railing, roof,
                            row, steps, tent)
from town_kit import GLASS, IRON, PALE, WHITE, Frame
from rows_troitska import clear_wall
from zarvanska_upper import awning, courses, gaps, iron_basket

PISTACHIO, MUSTARD, RED_TILE = 'plaster_worn__cfe0c0', 'plaster_worn__dcae5c', 'roof_metal_tile__8e3b2e'
SUN, SUN_LOW, OLD_RED = 'plaster_worn__e6c585', 'plaster_worn__e0ac51', 'roof_tin__6b362d'
LIME, GRASS, STRIPE = 'plaster_worn__bad192', 'plaster_worn__95b05a', 'plaster_worn__a04c3c'
IVORY, DUN = 'plaster_worn__e6dfce', 'plaster_worn__e2cba6'
CLAY, STEEL, ASH = 'roof_clay_tile__b0683f', 'roof_seam__8f979b', 'stone_rubble__a39a86'
WHITE_PIPE = 'metal_painted__d9dcd8'


def corner(m, ring, foot, floor, eave, top, grade):
    """The house with a cut corner: a door and a balcony there, green to both sides, then a long mustard front."""
    north, west = [front(m, ring, d, floor, eave) for d in ((.16, -1), (-1, -.03))]
    cut = Frame(north.b, west.a)
    gouge(m, cut, eave)
    foot, second = foot - .08, floor + 3.45
    n, c, w, split = north.length / 2, cut.length / 2, west.length / 2, -5.2
    way = Arch(0, floor - .1, 1.7, 2.75, 0, 'metal_painted__2f3a40', .2)
    side = Arch(-6.3, floor - .1, .9, 2.5, 0, 'metal_painted__2f3a40', .2)
    doors = [Arch(s, floor - .1, 1.0, 2.6, .0, FRAME, .2) for s in (-.6, 2.0, 9.6)]
    parts = ((north, PISTACHIO, -n, n, (4.9, 1.2), (5.0, 1.6, -1.8), [], [], (0, .6)),
             (cut, PISTACHIO, -c, c, (), (), [way], [Arch(0, second + .12, 1.5, 2.35, 0, GLASS, .15)], (.6, .6)),
             (west, PISTACHIO, -w, split, (-14.0, -10.6), (-14.0, -10.6, -7.2), [side], [], (.6, 0)),
             (west, MUSTARD, split, w, (-3.2, 4.6, 7.2, 12.2, 14.4), (-3.2, 2.0, 4.6, 7.2, 9.8, 12.2, 14.4), doors,
              [Arch(-.6, second + .12, 1.0, 2.3, 0, GLASS, .15)], (0, 0)))
    for f, mat, l, r, low, high, more, over, ends in parts:
        wall(m, f, 'plaster_worn__c9c5b4' if mat == PISTACHIO else ASH, l, r, foot, floor - .1)
        a = row(m, f, mat, l, r, floor - .1, second, low, floor + .85, 1.05, 1.7, PLASTIC, .17, more=more)
        b = row(m, f, mat, l, r, second, eave, high, second + .85, 1.05, 1.55, PLASTIC, .17, more=over)
        if mat == PISTACHIO:
            courses(m, f, mat, l, r, floor + .1, second - .3, gaps([*a, *more], .2), .55)
        for x in over:
            niche(m, f, x.s, x.y - .1, x.w + .3, x.h + .25, .15)
        belt(m, f, l, r, second, ends)
        eaves(m, f, l, r, eave, ends)
    niche(m, north, -2.6, floor + .7, 1.3, 1.9, .14)
    iron_basket(m, cut, 0, second + .14, 1.35)
    iron_basket(m, west, -.6, second + .14, 1.3)
    steps(m, cut, -1.4, 1.4, grade(*cut.at(0, .8)), floor - .1, PALE, .35, .4)
    for x in (side, *doors):
        steps(m, west, x.s - .75, x.s + .75, grade(*west.at(x.s, .8)), floor - .1, PALE, .3, .5)
    for f, s in ((north, 6.9), (cut, 2.2), (west, split), (west, 6.0), (west, w - .2)):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, WHITE_PIPE)
    bare_roof(m, ring, eave, RED_TILE)
    long = [(5.3, 214.7), (-8.9, 212.4), (-13.7, 215.2), (-14.8, 246.7), (-4.5, 250.5), (1.5, 250.7), (2.1, 229.9)]
    back = [(-5, 228.3), (12.6, 232.3), (15.4, 241.6), (12.4, 251.3), (-5, 250.5)]
    for part in (long, back):
        roof(m, part, eave, RED_TILE, 34, .7)
    for x, z in ((-5.5, 222), (-6, 240), (5, 241)):
        pot(m, x, z, eave + 2, eave + 6.3)
    for f, s in ((north, 2.8), (north, -2.5), (west, -11), (west, -5.6), (west, -.6), (west, 4.2), (west, 9)):
        tent(m, f, s, eave + 1.0, .62, 1.3, .65, RED_TILE, 'wood_planks__8a4434', 1.5)


def quoined(m, f, s, low, high, half=.36):
    f.block(m, WHITE, s - half, s + half, low, high, -.03, .05)
    n = round((high - low) / .45)
    for k in range(n) if m.full else ():
        y, wide = low + (high - low) * k / n, half if k % 2 else half * .75
        f.block(m, WHITE, s - wide, s + wide, y + .02, y + (high - low) / n - .02, -.02, .085)


def two(m, ring, foot, floor, eave, top, grade):
    """Yellow, with a broad balcony to the market, white stones up the corners and three dormers to the street."""
    south, east = front(m, ring, (-.43, .9), floor, eave), front(m, ring, (.9, .43), floor, eave)
    foot, second = foot - .08, floor + 3.35
    k, h = south.length / 2, east.length / 2
    red = 'wood_planks__7a2f22'
    door = Arch(8.75, floor - .2, 1.05, 2.4, 0, red, .15)
    out = [Arch(-.1, second + .1, 3.7, 2.55, 0, SUN, .95)]             # an open recess behind the balcony
    for f, half, low, high, more, over, ends in (
            (south, k, (-3.45, -1.2, 1.05, 3.4), (-3.5, 3.4), [], out, (0, 1)),
            (east, h, (-7.7, -4.6, .3, 4.5), (-7.7, -4.6, .3, 4.5, 7.9), [door], [], (1, 0))):
        wall(m, f, ASH, -half, half, foot, floor - .2)
        row(m, f, SUN_LOW, -half, half, floor - .2, second, low, floor + .8, 1.15, 1.75, PLASTIC, .2, more=more)
        row(m, f, SUN, -half, half, second, eave, high, second + .8, 1.05, 1.65, red, .17, more=over)
        belt(m, f, -half, half, second, ends, 'plaster_worn__cdb98f')
        eaves(m, f, -half, half, eave, ends)
        for s in (-half + .36, half - .36):
            quoined(m, f, s, second + .1, eave - .5)
    for f, s in ((south, -k + .12), (east, -h + .2), (east, 6.3)):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    y = second + .06
    south.block(m, PALE, -2.4, 2.3, y - .2, y, -.05, 1.15)
    for l, r, low in ((-1.55, -.35, second + .85), (.35, 1.35, second + .12)):       # its window and its door
        south.block(m, red, l - .1, r + .1, low - .08, second + 2.4, -.97, -.89)
        for u, v in ((l, (l + r) / 2 - .04), ((l + r) / 2 + .04, r)):
            south.block(m, GLASS, u, v, low, second + 2.3, -.9, -.87)
    railing(m, [south.p(-2.32, y, .08), south.p(-2.32, y, 1.08), south.p(2.22, y, 1.08), south.p(2.22, y, .08)], .95, .11)
    awning(m, south, -2.6, 2.5, eave - .35, 1.3, 'metal_painted__7c4a3c', .3)
    for s in (-6.2, -.9, 4.4):
        tent(m, east, s, eave + .75, .7, 1.1, .6, OLD_RED, 'wood_planks__6b2f26', 1.5)
    x, z = east.at(-2.5, -4.6)
    pot(m, x, z, eave + 1.5, eave + 5.0, 'brick_old__a5715c', .7, .4, east.d)


def gallery(m, ring, foot, floor, eave, top, grade):
    """Green, two tall storeys under a broken tile roof; the balcony over the door is off the middle."""
    a, b, c = [min(ring, key=lambda p: math.dist(p, q)) for q in ((-30.5, 379.1), (-32.5, 384.7), (-42.1, 411.4))]
    f = Frame(a, c)
    for piece in (Frame(a, b), Frame(b, c)):
        clear_wall(m, piece, floor, eave)
    south, east = front(m, ring, (-.34, .94), floor, eave), front(m, ring, (.94, .34), floor, eave)
    foot, second = foot - .08, floor + 3.6
    h, k, e = f.length / 2, south.length / 2, east.length / 2
    way = Arch(-3.55, floor - .15, 1.8, 2.75, .35, 'wood_planks__5b3524', .3)
    out = Arch(-3.55, second + .1, 1.2, 2.6, 0, GLASS, .18)
    for g, half, low, high, more, over, ends in (
            (f, h, (-15.2, -10.5, -6.6, 3.5, 7.1, 10.4, 14.4), (-15.2, -10.5, -6.1, -.95, 3.5, 7.1, 10.4, 14.4), [way], [out],
                    (1, 1)),
            (south, k, (-3, .2, 3.3), (-3, .2, 3.3), [], [], (0, 0)),
            (east, e, (-10.5, -4.5, 1.5, 8.5), (-10.5, -4.5, 1.5, 8.5), [], [], (0, 0))):
        wall(m, g, ASH, -half, half, foot, floor - .15)
        low = row(m, g, GRASS, -half, half, floor - .15, second, low, floor + .75, 1.25, 1.9, PLASTIC, .17, more=more)
        high = row(m, g, LIME, -half, half, second, eave, high, second + .8, 1.25, 2.1, PLASTIC, .17, more=over)
        courses(m, g, GRASS, -half, half, floor + .05, second - .35, gaps([*low, *more], .2), .4)
        for x in (*low, *high) if m.full else ():            # small panes
            for u in (-.31, .31):
                g.block(m, PLASTIC, x.s + u - .02, x.s + u + .02, x.y, x.y + x.h, -.16, -.12)
            for t in (.25, .5, .75):
                g.block(m, PLASTIC, x.s - .62, x.s + .62, x.y + x.h * t - .02, x.y + x.h * t + .02, -.16, -.12)
        g.block(m, STRIPE, -half - ends[0] * .1, half + ends[1] * .1, second - .16, second + .04, -.03, .1)
        g.block(m, WHITE, -half - ends[0] * .14, half + ends[1] * .14, second + .04, second + .12, -.03, .14)
        eaves(m, g, -half, half, eave, ends)
    band(m, f, way, 0, .22, way.y, .08)
    niche(m, f, out.s, out.y - .1, 1.5, 2.85, .15)
    y = second + .14
    f.block(m, WHITE, out.s - 1.9, out.s + 1.9, y - .16, y, -.03, .95)
    railing(m, [f.p(out.s - 1.82, y, .06), f.p(out.s - 1.82, y, .88), f.p(out.s + 1.82, y, .88), f.p(out.s + 1.82, y, .06)],
            .95, .13)
    steps(m, f, way.s - 1.3, way.s + 1.3, grade(*f.at(way.s, .7)), floor - .15, PALE, .35, .3)
    for s in (-h + .15, -.1 - 8.2, 1.3, h - .15):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    for s in (-11.8, -2.1, 7.3):                             # on the steep part, up to its edge
        tent(m, f, s, eave + .75, .62, .3, .4, CLAY, 'wood_planks__5a3a2c', 1.1, 1.15)
    for s, tall, half in ((-10.4, .5, .3), (-5.0, 1.35, .38), (2.2, 1.3, .38), (8.6, .6, .3)):
        x, z = f.at(s, -5.3)
        pot(m, x, z, eave + 4.5, eave + 6.0 + tall, 'plaster_worn__c9c2b2', half, half, f.d)


def seven(m, ring, foot, floor, eave, top, grade):
    """Worn and pale; the last bay is a stone portal under two broken pediments, a gable looks up the street."""
    f, side = front(m, ring, (-.565, .825), floor, eave), front(m, ring, (.89, .45), floor, eave)
    foot, second = foot - .08, floor + 3.6
    h, k, mid = f.length / 2, side.length / 2, 9.95
    spots = (-10.4, -7.8, -5.2, -2.6, 0, 2.6, 5.2)
    cellar = [Arch(s, floor - .7, .9, .5, 0, 'plain__191613', .25) for s in spots[::2]]
    way, sunk = Arch(mid, floor, 1.55, 2.6, 0, 'wood_planks__a34d22', .25), Arch(mid, floor - .55, 1.55, .55, 0,
            'wood_planks__a34d22', .25)
    wall(m, f, 'plaster_worn__9d978a', -h, h, foot, floor, [*cellar, sunk])
    low = row(m, f, DUN, -h, 7.7, floor, second, spots, floor + .8, 1.15, 2.0, FRAME, .2, trim='plaster_worn__a9a296')
    row(m, f, DUN, -h, 7.7, second, eave, (-10.4, *spots[2:]), second + .8, 1.1, 1.8, FRAME, .17,
        more=[Arch(-7.8, second + .12, 1.1, 2.5, 0, GLASS, .18)])
    niche(m, f, -7.8, second + .05, 1.4, 2.7, .15)
    for x in low[::3] if m.full else ():                     # where the plaster came off under the windows
        f.block(m, 'plaster_worn__b7a892', x.s - .75, x.s + .75, floor + .1, floor + .52, -.03, .012)
    row(m, f, IVORY, 7.7, h, floor, second, (), 0, 1, 1, more=[way])
    row(m, f, IVORY, 7.7, h, second, eave, (), 0, 1, 1)
    belt(m, f, -h, 7.7, second, trim='plaster_worn__c9bfae')
    eaves(m, f, -h, h, eave, (0, 1), IVORY)
    iron_basket(m, f, -6.5, second + .1, 2.2)
    wall(m, side, 'plaster_worn__9d978a', -k, k, foot, floor)
    row(m, side, IVORY, -k, k, floor, second, (-1.5, 3.4), floor + .9, 1.0, 1.6, FRAME, .1)
    row(m, side, IVORY, -k, k, second, eave, (-3.0, .8, 4.2), second + .8, 1.0, 1.7, FRAME, .1)
    bare_roof(m, ring, eave, STEEL)
    r = roof(m, [(-83.8, 346.3), (-63.5, 360.2), (-56.6, 346.6), (-75.0, 336.5)], eave, STEEL, 27, .35, ((.89, .45),), IVORY)
    roof(m, [(-75.2, 336.7), (-65.8, 343), (-55.3, 325.8), (-61.3, 321.2)], eave, STEEL, 27, .35)
    portal(m, f, Arch(mid, floor - .55, 1.55, 3.15), floor, second, eave)
    for s in (-2.2, 1.6):
        gable_window(m, side, s, eave + .5, .7, 1.0, IVORY)
    for s in (-h + .12, 7.75):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    for s in (-6, 3):
        x, z = f.at(s, -6.2)
        pot(m, x, z, eave + 1.5, eave + r.top() + .9, 'brick_old__a5715c')
    yard_gate(m, f, -h, grade)


def portal(m, f, way, floor, second, eave):
    """Paired strips, a carved door with an arched light, a pediment over it and another above the cornice."""
    c = way.s
    for u in (-1, 1):
        for a, b, low, high, out in ((1.0, 1.75, floor - .5, second - .5, .16), (1.1, 1.6, floor + .1, second - .7, .22),
                                     (1.0, 1.75, second + .3, eave + .1, .16), (1.12, 1.6, second + .5, eave - .7, .22)):
            f.block(m, IVORY, *sorted((c + u * a, c + u * b)), low, high, -.03, out)
        f.block(m, IVORY, *sorted((c + u * .78, c + u * .95)), floor - .35, way.y + way.h + .15, -.03, .1)
    f.block(m, IVORY, c - .95, c + .95, way.y + way.h, way.y + way.h + .3, -.03, .14)
    for y, rise in ((second - .45, .85), (eave - .1, .95)):  # flat over the strips, pointed between them
        inner, edge = .9, 'plaster_worn__bdb4a2'
        f.shape(m, IVORY, [(c - inner, y), (c + inner, y), (c + inner, y + .25), (c, y + rise), (c - inner, y + .25)], .3, .5)
        for u in (-1, 1):
            f.block(m, IVORY, *sorted((c + u * inner, c + u * 1.95)), y, y + .24, -.2, .42)
            f.block(m, edge, *sorted((c + u * (inner - .05), c + u * 2.02)), y + .24, y + .34, -.2, .52)
            slope = [(c + u * inner, y + .24), (c, y + rise), (c, y + rise + .14), (c + u * (inner + .06), y + .36)]
            f.shape(m, edge, slope if u < 0 else slope[::-1], .52, .72)
    niche(m, f, c, second + .75, 1.5, 2.1, .16, IVORY)
    f.block(m, 'wood_planks__a34d22', c - .78, c + .78, way.y + 2.0, way.y + 2.12, -.22, -.1)
    if m.full:
        light = Arch(c, way.y + 2.15, 1.25, .85, .62)
        f.shape(m, GLASS, light.top(0, 10) + [(c - .62, way.y + 2.15), (c + .62, way.y + 2.15)], -.2)
        f.block(m, 'wood_planks__a34d22', c - .05, c + .05, way.y, way.y + 3.0, -.24, -.14)
        for u in (-.39, .39):
            for low, high in ((.15, .8), (.95, 1.85)):
                f.block(m, 'wood_planks__8a3d1a', c + u - .27, c + u + .27, way.y + low, way.y + high, -.24, -.19)


def yard_gate(m, f, s, grade):
    """The rough wall with an arched plank door between 7 and the court."""
    a, b = f.at(s - 3.1, -.6), f.at(s - .02, -.6)
    ground = grade(*f.at(s - 1.5, -.6))
    cap_wall(m, a, b, ground, 3.2, ASH, 'roof_clay_tile__a5482f', .3)
    door = Arch(s - 1.5, ground, 1.25, 2.4, .62)
    f.shape(m, 'wood_planks__6b2f2a', door.top(0, 8) + [(s - 1.5 - .62, ground - .2), (s - 1.5 + .62, ground - .2)], -.26)
    band(m, f, door, 0, .14, ground, -.24)
    if m.full:
        for t in range(1, 6):
            m.beam(IRON, f.p(s - 2.12 + t * .208, ground, -.25), f.p(s - 2.12 + t * .208, ground + 1.75, -.25), .02)
