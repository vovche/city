"""Five houses of the north side of the Polish Market: the pink one at the corner of Starobulvarna, the yellow one with
the passage, two white ones and the grey one beside the scrolled gable.

Photographs: b_145, b_078, b_137, b_136, b_101 (west end), b_072, b_074, b_091, b_138, b_139, b_008. The two white
houses have the paint of 2019 to 2025, the grey one that of 2025. A guess: the roof of 800120106 (hidden from the square),
the wall between the grey house and the gable, all yard sides.
"""
import math

from north_gable import ROUGH, STONE, UMBER, gabled, lantern_dormer, scrolled, urns, vent
from pink_parts import Arch, balcony, eared, mould, sill, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, WHITE, wall_to
from zarvanska_upper import DARK, courses, gaps, surround

PINK, YELLOW, CORAL = 'plaster_worn__d58674', 'plaster_worn__e4c670', 'plaster_worn__d2825a'
GREY, SNOW, SLATE_BLUE, TILE = 'plaster_worn__85888a', 'plaster_worn__e4e4e1', 'plaster_worn__474c52', 'roof_metal_tile__8f3a2c'
WALNUT, BRICK, FRAME, GAS = 'wood_planks__60372b', 'brick_old__97604a', 'plaster_smooth__e4e2dc', 'metal_painted__c79a2c'
RED_PIPE, FLAG = 'metal_painted__8a2a24', 'stone_plinth__9b968a'
TERRACE = 3.2


def stack(m, f, s, o, y0, y1, w=.8, deep=.6, mat=BRICK):
    """A chimney with a wider head."""
    f.block(m, mat, s - w / 2, s + w / 2, y0, y1, o - deep / 2, o + deep / 2)
    f.block(m, mat, s - w / 2 - .08, s + w / 2 + .08, y1 - .32, y1 - .14, o - deep / 2 - .08, o + deep / 2 + .08)


def pipe(m, f, s, low, eave, mat):
    if m.full:
        m.beam(mat, f.p(s, low + .15, .15), f.p(s, eave - .9, .15), .11)
        m.beam(mat, f.p(s, eave - .95, .15), f.p(s, eave - .3, .42), .1)


def corner_house(m, ring, foot, floor, eave, top, grade):
    """82674988: pairs of windows on both sides of a balcony door."""
    f = wall_to(ring, (-.3, 1))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.8
    low = [Arch(s, floor + .85, 1.12, 1.8, 0, GLASS, .18) for s in (-4.55, -2.9, 2.9, 4.55)]
    high = [Arch(s, belt + .85, 1.12, 1.8, 0, GLASS, .18) for s in (-4.55, -2.9, 2.9, 4.55)]
    door = Arch(0, belt + .1, .92, 2.55, 0, GLASS, .18)
    wall(m, f, PINK, -h, h, foot, floor)
    wall(m, f, PINK, -h, h, floor, belt, low, WALNUT)
    wall(m, f, PINK, -h, h, belt, eave, [*high, door], FRAME)
    for x in (*low, *high):
        surround(m, f, x, .23, WHITE, .06)
        f.block(m, WHITE, x.s - .82, x.s + .82, x.y - .29, x.y - .23, -.03, .12)
    for l, r, y0, y1 in ((-.68, -.46, 0, 2.77), (.46, .68, 0, 2.77), (-.46, .46, 2.55, 2.77)):
        f.block(m, WHITE, l, r, door.y + y0, door.y + y1, -.03, .06)
    if m.full:
        f.block(m, FRAME, -.46, .46, door.y, door.y + .8, -.17, -.1)
    for u in (-1, 1):
        s = u * (h - .36)
        f.block(m, WHITE, s - .36, s + .36, foot, eave - .4, -.03, .07)
        courses(m, f, WHITE, s - .33, s + .33, belt + .3, eave - .5, [], .34)
    mould(m, f, -h, h, belt, [(-.16, -.04, .07), (-.05, .08, .14)], (.6, 0))
    mould(m, f, -h, h, eave, [(-.62, -.5, .1), (-.51, -.34, .2), (-.35, -.15, .34)], (.6, 0))
    balcony(m, f, 0, belt + .08, 1.45, .95, 2)
    for u in (-1, 0, 1) if m.full else ():                  # curls in the railing
        ends = [(math.cos(k * math.pi / 5) * .2, math.sin(k * math.pi / 5) * .24) for k in range(11)]
        for a, b in zip(ends, ends[1:]):
            m.beam(IRON, f.p(u * .85 + a[0], belt + .65 + a[1], .92), f.p(u * .85 + b[0], belt + .65 + b[1], .92), .03)
    if m.full:
        m.beam(GAS, f.p(-h + .1, belt - .32, .14), f.p(h - .1, belt - .32, .14), .055)
        m.beam(GAS, f.p(h - .3, belt - .32, .14), f.p(h - .3, floor - .2, .14), .055)
    for s, up in ((-.75, 3.55), (.05, 3.95)):               # one stack in two parts at the hip
        stack(m, f, s, -6.4, eave + 2.2, eave + up, .62, .6, 'plaster_old__b3ab9c')


def passage_house(m, ring, foot, floor, eave, top, grade):
    """274366873: three windows and the way to the yard; two lights in a wide attic."""
    f = wall_to(ring, (-.3, 1))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.6
    ground = min(grade(*f.at(s)) for s in (1.1, 4.1))
    a, b, crown = 1.05, 4.1, floor + 3.05
    low = [Arch(s, floor + .95, .98, 1.68, 0, GLASS, .18) for s in (-3.9, -1.88, .05)]
    high = [Arch(s, belt + .85, .95, 1.5, 0, GLASS, .18) for s in (-3.8, -1.9, 2.1, 4.05)]
    wall(m, f, CORAL, -h, a - .15, foot, belt, low, WALNUT)
    way = Arch((a + b) / 2 - (a - .15 + h) / 2, ground - .02, b - a, crown - ground, 0, DARK, 6.5)
    m.panel(CORAL, f.at(a - .15), f.at(h), foot, belt, [way], edge='plaster_worn__b9897f')
    wall(m, f, YELLOW, -h, h, belt, eave, high, WALNUT)
    for x in (*low, *high):
        surround(m, f, x, .17, WHITE, .06)
        f.block(m, WHITE, x.s - .72, x.s + .72, x.y - .26, x.y - .17, -.03, .12)
    blank = Arch(.1, belt + .85, .8, 1.5, 0, GLASS)
    surround(m, f, blank, .08, WHITE, .05)
    mould(m, f, -h, h, belt, [(-.12, -.02, .07), (-.03, .09, .15)])
    mould(m, f, -h, h, eave, [(-.42, -.3, .09), (-.31, -.14, .18), (-.15, .06, .32)])
    # The attic: a yellow wall with two windows under a red hipped lid.
    l, r, head = -3.7, 2.9, eave + 2.15
    wall(m, f, YELLOW, l, r, eave - .03, head, [Arch(s, eave + .55, .95, 1.15, 0, GLASS, .16) for s in (-1.9, 1.1)], WALNUT)
    for s in (-1.9, 1.1):
        surround(m, f, Arch(s, eave + .55, .95, 1.15), .13, WHITE, .05)
    for s, u in ((l, -1), (r, 1)):
        m.face(YELLOW, [f.p(s, y, o) for y, o in ((eave - .03, 0), (head, 0), (head, -1.2), (eave - .03, -1.2))],
               (f.d[0] * u, 0, f.d[1] * u))
        m.face(TILE, [f.p(s + u * .35, head - .05, .4), f.p(s + u * .35, head - .05, -1.6), f.p(s - u * 1.2, head + .95, -2.4)],
               (f.d[0] * u, 1, f.d[1] * u))
    m.face(TILE, [f.p(l - .35, head - .05, .4), f.p(r + .35, head - .05, .4), f.p(r - 1.2, head + .95, -2.4),
                  f.p(l + 1.2, head + .95, -2.4)],
           (f.n[0] * .4, 1, f.n[1] * .4))
    f.block(m, WHITE, l - .3, r + .3, head - .17, head - .07, 0, .37)
    stack(m, f, -4.75, -1.6, eave + .5, eave + 3.1, .8, .7)
    level = max(grade(*f.at(s, 1)) for s in (-5, 0, 2.8)) + .34
    f.block(m, STONE, -h + .1, 2.8, level - 1.2, level, .02, 2.1)
    f.block(m, FLAG, -h + .06, 2.84, level, level + .06, .03, 2.14)
    m.solid(f.at(-h + .1, 1.05), f.at(2.8, 1.05), 1.05, level - 1, level + .06)
    for s in (-2.8, -.9) if m.full else ():
        f.block(m, DARK, s - .5, s + .5, level - .32, level - .1, 2.06, 2.13)
    for s in (-h + .22, h - .25):
        pipe(m, f, s, grade(*f.at(s, .2)), eave, RED_PIPE)
    if m.full:
        m.beam(GAS, f.p(-h + .1, belt - .4, .13), f.p(a, belt - .4, .13), .055)


def four_bays(m, ring, foot, floor, eave, top, grade):
    """800120106: four narrow windows with eared frames over two doors and two windows on panels."""
    f = wall_to(ring, (-.3, 1))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.5
    bays = [-2.85, -.95, .95, 2.85]
    low = [Arch(s, floor + y, .92, t, 0, GLASS, .2) for s, (y, t) in zip(bays, ((.95, 1.65), (-.03, 2.63)) * 2)]
    high = [Arch(s, belt + .95, .88, 1.55, 0, GLASS, .18) for s in bays]
    wall(m, f, 'plaster_worn__d0d1d1', -h, h, foot, floor - .03)
    wall(m, f, 'plaster_worn__d6d7d7', -h, h, floor - .03, belt, low, UMBER)
    wall(m, f, 'plaster_worn__d3d4d4', -h, h, belt, eave, high, UMBER)
    courses(m, f, 'plaster_worn__d6d7d7', -h + .55, h - .1, floor + .1, belt - .3, gaps(low, .2), .4)
    for k, x in enumerate(low):
        for u in (-1, 1):
            f.block(m, WHITE, x.s + u * .57 - .11, x.s + u * .57 + .11, floor, x.y + x.h, -.03, .07)
        f.block(m, WHITE, x.s - .72, x.s + .72, x.y + x.h, x.y + x.h + .2, -.03, .1)
        if k % 2 == 0:
            f.block(m, WHITE, x.s - .46, x.s + .46, floor, x.y, -.03, .06)
            f.block(m, WHITE, x.s - .33, x.s + .33, floor + .18, x.y - .16, 0, .09)
        else:
            f.block(m, FLAG, x.s - .8, x.s + .8, foot, x.y - .02, 0, .5)
    for x in high:
        eared(m, f, x, .15)
        sill(m, f, x, True, .24)
    f.block(m, WHITE, -h, -h + .5, foot, eave - .4, -.03, .08)
    mould(m, f, -h, h, belt, [(-.2, -.06, .08), (-.07, .07, .2)])
    mould(m, f, -h, h, eave, [(-.6, -.47, .08), (-.48, -.33, .18), (-.34, -.2, .32)])
    pipe(m, f, h - .12, grade(*f.at(h, .2)), eave, 'metal_painted__4a2f2a')


def white_house(m, ring, foot, floor, eave, top, grade):
    """274366868: white over a dark ground floor of long blocks, a box-like ledge between them."""
    f = wall_to(ring, (-.3, 1))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.5
    bays = (-2.4, .1, 2.6)
    low = [Arch(s, floor + (.5 if k == 2 else -.04), 1.0, 2.0 if k == 2 else 2.54, 0, GLASS, .22) for k, s in enumerate(bays)]
    high = [Arch(s, belt + .75, 1.02, 1.55, 0, GLASS, .18) for s in bays]
    wall(m, f, STONE, -h, h, foot, floor - .04)
    wall(m, f, SLATE_BLUE, -h, h, floor - .04, belt, low, UMBER)
    wall(m, f, SNOW, -h, h, belt, eave, high, UMBER)
    courses(m, f, SLATE_BLUE, -h + .45, h - .45, floor, belt - .5, gaps(low, .2), .42)
    for x in low:
        for u in (-1, 1):
            f.block(m, WHITE, x.s + u * .6 - .1, x.s + u * .6 + .1, floor - .04, x.y + x.h + .2, -.03, .07)
        f.block(m, WHITE, x.s - .5, x.s + .5, x.y + x.h, x.y + x.h + .2, -.03, .07)
    for x in high:
        surround(m, f, x, .17, WHITE, .06)
        f.block(m, WHITE, x.s - .76, x.s + .76, x.y - .25, x.y - .17, -.03, .13)
    for u in (-1, 1):
        f.block(m, WHITE, u * (h - .22) - .22, u * (h - .22) + .22, foot, eave - .4, -.03, .1)
    mould(m, f, -h, h, belt, [(-.45, -.3, .1), (-.31, -.02, .16), (-.03, .1, .3)])
    for low_, high_, out in ((-.4, -.28, .45), (-.29, .02, .62), (.01, .1, .74)):
        f.block(m, WHITE, -1.9 - out * .3, 1.9 + out * .3, belt + low_ + .004, belt + high_ + .004, 0, out)
    mould(m, f, -h, h, eave, [(-.72, -.6, .09), (-.61, -.46, .14), (-.37, -.27, .34)])
    for k in range(28) if m.full else ():                   # dentils
        s = -h + .25 + (f.length - .5) * k / 27
        f.block(m, WHITE, s - .07, s + .07, eave - .47, eave - .36, 0, .26)
    for s in bays:
        gabled(m, f, s + .02, eave, .84)
    # A flagged platform level with the terrace of the red house; broad steps lead to it from the west.
    ground = min(grade(*f.at(s, o)) for s in (-h, 0, h) for o in (.3, TERRACE)) - .4
    west = -h + 1.75
    platform(m, f, west, h, ground, floor)
    n = 5
    for k in range(n):
        rise = floor - .1 - (floor - .1 - grade(*f.at(-h, 1.6))) * (k + 1) / (n + 1)
        f.block(m, FLAG, west - .34 * (k + 1), west - .34 * k, ground, rise, .02, TERRACE - .1)


def platform(m, f, l, r, low, floor):
    f.block(m, STONE, l, r, low, floor - .16, .02, TERRACE)
    f.block(m, FLAG, l, r, floor - .16, floor - .1, .02, TERRACE + .06)
    m.solid(f.at(l, TERRACE / 2), f.at(r, TERRACE / 2), TERRACE / 2, low, floor + .7)


def railing(m, f, points, base, high=.95):
    """Plain iron: [(s, o, height of the foot)]."""
    for (s0, o0, y0), (s1, o1, y1) in zip(points, points[1:]):
        at = lambda t, up: f.p(s0 + (s1 - s0) * t, base + y0 + (y1 - y0) * t + up, o0 + (o1 - o0) * t)
        m.beam(IRON, at(0, high), at(1, high), .05)
        m.beam(IRON, at(0, .12), at(1, .12), .035)
        n = max(1, round(math.hypot(s1 - s0, o1 - o0) / .17)) if m.full else 1
        for k in range(n + 1):
            m.beam(IRON, at(k / n, -.04), at(k / n, high), .045 if k in (0, n) else .024)


def gable_house(m, ring, foot, floor, eave, top, grade):
    """The house of north_gable.py on its terrace."""
    scrolled(m, ring, foot, floor, eave, top, grade)
    f = wall_to(ring, (-.3, 1))
    h, deck = f.length / 2, floor - .1
    f.block(m, GREY, 4.4, h - .02, eave, eave + 2.7, -.7, -.45)     # closes the gap to the taller neighbour
    ground = [grade(*f.at(s, TERRACE)) for s in (-h, 0, h)]
    platform(m, f, -h, h, min(ground) - .5, floor)
    urns(m, f.at(-h, TERRACE - .2), f.at(3.0, TERRACE - .2), deck)
    railing(m, f, [(3.1, TERRACE - .15, 0), (h, TERRACE - .15, 0)], deck)
    for s in (-2.2, -.4):
        vent(m, f, s, ground[1] + .02, TERRACE)


def grey_house(m, ring, foot, floor, eave, top, grade):
    """274366876: flat white pilasters, three windows a floor, two doors with lights over them and a third at the steps."""
    f = wall_to(ring, (-.3, 1))
    clear_wall(m, f, floor, eave)
    h, foot, belt, upper = f.length / 2, foot - .08, floor + 3.4, floor + 7.3
    deck, bays = floor - .1, (-3.0, .15, 3.25)
    window = Arch(-3.9, floor + .8, .95, 1.2, 0, GLASS, .24)
    doors = [Arch(s, floor - .02, w, t, 0, UMBER, .24) for s, w, t in ((-1.6, .98, 1.95), (.85, 1.02, 2.1), (3.3, 1.0, 1.95))]
    lights = [Arch(-1.6, floor + 2.35, .75, .5, 0, GLASS, .2), Arch(.85, floor + 2.5, .9, .42, 0, GLASS, .2)]
    wall(m, f, STONE, -h, h, foot, floor - .05)
    wall(m, f, 'plaster_old__9b978d', -h, h, floor - .05, belt, [window, *doors, *lights], UMBER)
    surround(m, f, window, .27, WHITE, .08)
    for x, head in zip(doors, (belt - .3, belt - .2, floor + 2.25)):
        for u in (-1, 1):
            c = x.s + u * (x.w / 2 + .13)
            f.block(m, WHITE, c - .13, c + .13, floor - .05, head, -.03, .08)
        light = next((q for q in lights if q.s == x.s), None)
        f.block(m, WHITE, x.s - x.w / 2, x.s + x.w / 2, x.y + x.h, light.y if light else head, -.03, .08)
        f.block(m, WHITE, x.s - .72, x.s + .72, x.y + x.h + .1, x.y + x.h + .2, -.03, .14)
        if light:
            f.block(m, WHITE, x.s - x.w / 2, x.s + x.w / 2, light.y + light.h, head, -.03, .08)
            for u in (-1, 1):
                a, b = sorted((x.s + u * light.w / 2, x.s + u * x.w / 2))
                f.block(m, WHITE, a, b, light.y, light.y + light.h, -.03, .08) if b - a > .02 else None
        f.block(m, WHITE, x.s - x.w / 2 - .34, x.s + x.w / 2 + .34, head, head + .1, -.03, .15)
    f.block(m, ROUGH, -.62, -.1, floor + 1.75, belt - .1, -.03, .1)
    first = [Arch(s, belt + .95, 1.1, 1.8, 0, GLASS, .18) for s in bays]
    second = [Arch(s, upper + .9, .95, 1.4, 0, GLASS, .18) for s in bays]
    wall(m, f, GREY, -h, h, belt, upper, first, UMBER)
    wall(m, f, GREY, -h, h, upper, eave, second, UMBER)
    for x in first:
        eared(m, f, x, .18)
        sill(m, f, x, True, .24)
    for x in second:
        eared(m, f, x, .17)
        sill(m, f, x, True, .22)
    for s in (-h + .5, -1.42, 1.7, h - .36):
        f.block(m, WHITE, s - .3, s + .3, belt + .12, upper - .3, -.03, .09)
        f.block(m, WHITE, s - .36, s + .36, belt + .12, belt + .45, -.03, .13)
        f.block(m, WHITE, s - .36, s + .36, upper - .5, upper - .3, -.03, .13)
    f.block(m, WHITE, -h, h, belt - .1, belt + .02, -.03, .1)
    m.face(TILE, [f.p(-h, belt + .02, .32), f.p(h, belt + .02, .32), f.p(h, belt + .16, .0), f.p(-h, belt + .16, .0)],
           (f.n[0] * .4, 1, f.n[1] * .4))
    f.block(m, TILE, -h, h, belt - .04, belt + .02, .1, .32)
    mould(m, f, -h, h, upper, [(-.3, -.16, .12), (-.17, -.04, .22), (-.05, .06, .32)])
    mould(m, f, -h, h, eave, [(-.62, -.48, .1), (-.49, -.32, .2), (-.33, -.14, .34)])
    lantern_dormer(m, f, -.9, eave, .445)
    stack(m, f, h - .75, -2.0, eave + .3, eave + 2.7, .95, .7)
    # The terrace goes on to the second door; past it a landing keeps to the wall beside the steps down.
    ground = [grade(*f.at(s, TERRACE)) for s in (-h, 0, h)]
    end = 2.05
    platform(m, f, -h, end, min(ground) - .5, floor)
    f.block(m, STONE, end, h, min(ground) - .5, floor - .16, .02, 1.3)
    f.block(m, FLAG, end, h, floor - .16, floor - .1, .02, 1.34)
    n, low = 5, grade(*f.at(end + 1, 2.2))
    for k in range(n):
        rise = deck - (deck - low) * (k + 1) / (n + 1)
        f.block(m, FLAG, end + .32 * k, end + .32 * (k + 1), min(ground) - .5, rise, 1.35, TERRACE)
    railing(m, f, [(-h, TERRACE - .15, 0), (end - .05, TERRACE - .15, 0), (end + 1.6, TERRACE - .1, (low - deck) * .83)], deck)
    vent(m, f, -3.8, ground[0] + .2, TERRACE)
    disc = [(-1.1 + .62 * math.cos(k * math.pi / 8), ground[1] - .1 + .78 * math.sin(k * math.pi / 8)) for k in range(9)]
    f.shape(m, FLAG, [(s * 1.35 + 1.1 * .35, (y - ground[1] + .1) * 1.25 + ground[1] - .1) for s, y in disc], TERRACE + .04)
    f.shape(m, DARK, disc, TERRACE + .08)
    pipe(m, f, h - .1, grade(*f.at(h, .2)), eave, 'metal_painted__3d2a26')
