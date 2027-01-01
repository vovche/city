"""Polskyi Rynok 6 (red under pale yellow, a tall red roof with wooden dormers) and the hotel at 8.

A guess: everything but the fronts and the roof of 6. Signs, flags and the arms on the terrace are left out.
"""
import math

from pink_parts import Arch, band, downpipe, grille, mould, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, PALE, WHITE, wall_to
from zarvanska_upper import surround

RED, LEMON, WOOD = 'plaster_worn__995155', 'plaster_worn__e8e0b8', 'wood_planks__7d3322'
TILE, CREAM, RUBBLE = 'roof_metal_tile__a3231c', 'plaster_worn__ece3cf', 'stone_rubble__a89c82'
PEACH, FRAME, DORMER = 'plaster_worn__e6c9b1', 'metal_painted__2b2726', 'wood_planks__a5682f'
BLACK, SHEET = 'stone_rubble__3a3a3c', 'roof_metal_tile__6b2a2a'


def capped(m, f, h, wide=.17, top=.42):
    """A white surround under a moulded ledge."""
    surround(m, f, h, wide, WHITE, .06)
    y = h.y + h.h + wide
    mould(m, f, h.s - h.w / 2 - wide, h.s + h.w / 2 + wide, y, [(0, top - .2, .08), (top - .2, top - .08, .15), (top - .08, top,
            .24)],
          (1, 1))
    f.block(m, WHITE, h.s - h.w / 2 - wide - .08, h.s + h.w / 2 + wide + .08, h.y - wide - .1, h.y - wide, -.03, .16)


def six(m, ring, foot, floor, eave, top, grade):
    f = wall_to(ring, (-1, -.26))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 4.55
    low = [Arch(s, floor + 1.7, 1.05, 1.45, 0, GLASS, .25) for s in (-3.05, 3.4)]
    door, light = Arch(.15, floor, 1.3, 2.35, 0, 'wood_planks__241d1b', .35), Arch(.15, floor + 3.05, .7, .55, 0, GLASS, .2)
    high = [Arch(s, belt + 1.0, .95, 1.65, 0, GLASS, .2) for s in (-3.1, .15, 3.45)]
    cellar = [Arch(s, floor + .1, .6, .32, 0, 'plain__191613', .25) for s in (-2.75, 4.4)]
    wall(m, f, RUBBLE, -h, h, foot, floor + .55, [*cellar, Arch(door.s, floor, door.w, .55, 0, door.back, .35)])
    wall(m, f, RED, -h, h, floor + .55, belt, [*low, light, Arch(door.s, floor + .55, door.w, 1.8, 0, door.back, .35)], WOOD)
    wall(m, f, LEMON, -h, h, belt, eave, high, WOOD)
    for x in low:
        capped(m, f, x, .2)
        grille(m, f, x)
    for x in high:
        capped(m, f, x, .14, .2)
    for a, b in ((door.s - .97, door.s - .65), (door.s + .65, door.s + .97)):
        f.block(m, WHITE, a, b, floor, floor + 2.65, -.03, .09)
    f.block(m, WHITE, door.s - .97, door.s + .97, floor + 2.35, floor + 2.68, -.03, .09)
    mould(m, f, door.s - 1.05, door.s + 1.05, floor + 2.68, [(0, .12, .16), (.12, .22, .27)], (1, 1))
    for a, b in ((light.s - .95, light.s - .35), (light.s + .35, light.s + .95)):
        f.block(m, CREAM, a, b, floor + 2.95, floor + 3.6, -.03, .1)
    mould(m, f, light.s - .6, light.s + .6, floor + 3.6, [(0, .14, .1), (.14, .26, .2)], (1, 1))
    mould(m, f, -h, h, belt, [(0, .16, .07), (.16, .45, .12), (.45, .58, .2)], mat=CREAM)
    f.block(m, TILE, -h, h, belt + .58, belt + .7, -.03, .3)
    mould(m, f, -h, h, eave, [(-.72, -.55, .08), (-.55, -.3, .16), (-.3, -.1, .28)], mat=CREAM)
    f.block(m, PALE, door.s - .9, door.s + .9, foot, floor - .02, .01, .45)
    for s in (-h + .18, h - .18):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    for s in (-1.35, 1.75) if m.full else ():
        f.block(m, IRON, s - .1, s + .1, belt - .75, belt - .4, .05, .25)
    for s in (-3.1, .15, 3.45):
        wooden_dormer(m, f, s, eave)
    slope = math.tan(math.radians(43))
    for s in (-2.6, 2.4):
        stack(m, f, s, eave + 7.6 * slope, 7.9)
    north_kerb(m, f, h, eave, slope)


def wooden_dormer(m, f, s, eave):
    """A plank box with a steep hood, a quarter of the way up the slope."""
    slope, w, back = math.tan(math.radians(43)), .62, 1.9
    y, front = eave + back * slope, -back
    f.block(m, DORMER, s - w, s + w, y - .2, y + 1.15, front - 1.35, front)
    f.block(m, GLASS, s - .3, s + .3, y + .2, y + 1.0, front - .05, front + .02)
    if m.full:
        for a, b, c, d in ((-.03, .03, .2, 1.0), (-.3, .3, .57, .62), (-.36, -.29, .14, 1.06), (.29, .36, .14, 1.06)):
            f.block(m, 'wood_planks__d8c39a', s + a, s + b, y + c, y + d, front - .02, front + .05)
    ridge, reach = y + 1.95, (1.95 / slope)
    f.shape(m, DORMER, [(s - w, y + 1.15), (s + w, y + 1.15), (s, ridge)], front)
    for u in (-1, 1):
        a, b = s + u * (w + .28), y + .95
        m.face(DORMER, [f.p(s, ridge + .08, front + .3), f.p(a, b, front + .3), f.p(a, b, front - 1.05), f.p(s, ridge + .08,
                front - reach)],
               (f.d[0] * u, 1, f.d[1] * u))
        m.face(DORMER, [f.p(s, ridge - .02, front + .3), f.p(a, b - .1, front + .3), f.p(a, b - .1, front - 1.0), f.p(s,
                ridge - .02, front - 1.6)],
               (-f.d[0] * u, -1, -f.d[1] * u))
        m.face(DORMER, [f.p(s, ridge + .08, front + .3), f.p(a, b, front + .3), f.p(a, b - .1, front + .3), f.p(s, ridge - .02,
                front + .3)], f.out)


def stack(m, f, s, y, back):
    """A big plastered chimney: ledges, a row of small arches, a red lid."""
    box = lambda mat, w, d, low, high: f.block(m, mat, s - w, s + w, y + low, y + high, -back - d, -back + d)
    box('plaster_old__b9b09a', .68, .5, -1.4, 1.15)
    box(CREAM, .6, .43, 1.15, 1.95)
    box(CREAM, .7, .53, 1.95, 2.05)
    box(CREAM, .6, .43, 2.05, 2.45)
    box(CREAM, .72, .55, 2.45, 2.6)
    box(TILE, .74, .57, 2.6, 2.95)
    for k in range(4) if m.full else ():
        u = s + (k - 1.5) * .27
        f.block(m, 'plain__191613', u - .06, u + .06, y + 2.12, y + 2.38, -back + .4, -back + .45)


def north_kerb(m, f, h, eave, slope):
    """The gable wall on the left rises over the roof in long steps with zinc on top."""
    for k in range(4):
        low, high = .1 + 2.45 * k, .1 + 2.45 * (k + 1)
        y0, y1 = eave + low * slope + .3, eave + high * slope + .3
        a, b = -h - .02, -h + .36
        for s, side in ((a, -1), (b, 1)):
            m.face(CREAM, [f.p(s, y0 - .9, -low), f.p(s, y1 - .9, -high), f.p(s, y1, -high), f.p(s, y0, -low)],
                   (f.d[0] * side, 0, f.d[1] * side))
        m.face('roof_tin__8d9496', [f.p(a - .06, y0, -low), f.p(b + .06, y0, -low), f.p(b + .06, y1, -high), f.p(a - .06, y1,
                -high)],
               (f.n[0] * .7, 1, f.n[1] * .7))
        f.block(m, CREAM, a - .05, b + .05, y0 - .7, y0 + .22, -low - .4, -low)


def hotel(m, ring, foot, floor, eave, top, grade):
    f = wall_to(ring, (-1, -.26))
    clear_wall(m, f, floor, eave)
    h, foot, belt, third = f.length / 2, foot - .08, floor + 4.25, floor + 7.75
    bays = (-2.35, .2, 2.7)
    pane = Arch(-2.4, floor + .75, 1.45, 2.0, 0, GLASS, .2)
    door = Arch(.55, floor, 1.5, 2.85, 0, 'wood_planks__a8622e', .25)
    gate = Arch(3.8, floor - .2, 1.3, 2.75, .65, 'wood_planks__24262c', .25)
    second = [Arch(s, belt + .55, 1.4, 1.95, 0, GLASS, .16) for s in bays]
    top_row = [Arch(s, third + .45, 1.4, 2.05, 0, GLASS, .16) for s in bays]
    wall(m, f, PEACH, -h, h, foot, belt, [pane, door, gate], FRAME)
    wall(m, f, PEACH, -h, h, belt, third, second, FRAME)
    wall(m, f, PEACH, -h, h, third, eave, top_row, FRAME)
    band(m, f, gate, 0, .3, gate.y, .08)
    for x in second:
        arch = Arch(x.s, x.y, x.w + .1, x.h + .75, .72)
        band(m, f, arch, .02, .2, x.y + x.h + .02, .1)
        surround(m, f, x, .1, CREAM, .05)
    for x in top_row:
        surround(m, f, x, .12, CREAM, .05)
        for u in (-1, 1) if m.full else ():
            c = x.s + u * (x.w / 2 + .17)
            f.block(m, CREAM, c - .08, c + .08, x.y + x.h - .35, x.y + x.h + .12, -.03, .07)
    for s in (-h + .5, h - .55):                         # pilasters at both ends, blocks below the canopy
        f.block(m, CREAM, s - .28, s + .28, belt + .25, eave - 1.35, -.03, .09)
        f.block(m, CREAM, s - .36, s + .36, eave - 1.35, eave - 1.15, -.03, .15)
        for k in range(5):
            f.block(m, CREAM, s - .3, s + .3, floor + .1 + .8 * k, floor + .84 + .8 * k, -.03, .09)
    mould(m, f, -h, h, eave, [(-1.15, -1.0, .1), (-1.0, -.85, .18), (-.4, -.25, .12), (-.25, -.05, .3)], mat=CREAM)
    a, b = [f.p(s, belt + .28, .05) for s in (-h, h)], [f.p(s, belt + .02, .85) for s in (h, -h)]
    m.face(SHEET, a + b, (f.n[0] * .4, 1, f.n[1] * .4))
    m.face(SHEET, [(x, y - .05, z) for x, y, z in (a + b)[::-1]], (0, -1, 0))
    for k in range(4) if m.full else ():
        s = -h + .6 + (f.length - 1.2) * k / 3
        m.beam(IRON, f.p(s, belt - .5, .03), f.p(s, belt + .02, .75), .045)
    for s in (-h + .12, h - .12):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    ground = min(grade(*f.at(s, 2.2)) for s in (-h, 0, h)) - .3
    f.block(m, BLACK, -h, .1, ground, floor - .03, .01, 2.4)   # the terrace of dark stone
    f.block(m, PALE, .1, h, ground, floor - .06, .01, 1.7)
    if m.full:
        for s0, s1 in ((-h, .1),):
            m.beam(IRON, f.p(s0, floor + .8, 2.3), f.p(s1, floor + .8, 2.3), .05)
            for k in range(13):
                s = s0 + (s1 - s0) * k / 12
                m.beam(IRON, f.p(s, floor - .05, 2.3), f.p(s, floor + .8, 2.3), .03)
