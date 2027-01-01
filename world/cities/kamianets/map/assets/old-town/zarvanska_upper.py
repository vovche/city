"""Zarvanska 16 and 14: the rusticated corner house and the long one with two balconies (s_086, s_087, s_088, s_090).

The shop front of 16 is red as in 2014, blue four years before. A guess: the doors of 14 under its awnings (two are
in the shade), the far end of the passage, everything towards the yards.
"""
from front_kit import downpipe, patch
from pink_parts import Arch, grille, mould, wall
from rows_troitska import clear_wall
from rows_upper import OCHRE, ORANGE
from town_kit import GLASS, IRON, PALE, WHITE, wall_to

SHOP, DOOR, FRAME = 'plaster_worn__a94a35', 'wood_planks__4b3026', 'wood_planks__5a2f26'
FLAG, STONE, GREY = 'stone_rubble__a89c82', 'plaster_worn__d2cabb', 'plaster_worn__a89c94'
SHUT, DARK, ZINC = 'metal_painted__6d625c', 'plain__191613', 'roof_seam__7e8486'


def courses(m, f, mat, l, r, y0, y1, gaps, step=.36, brick=0.0):
    """Raised stones between joints; they stop at the frames of openings [(left, right, bottom, top)]."""
    n = round((y1 - y0) / step)
    step = (y1 - y0) / n
    for k in range(n) if m.full else ():
        low, high, s = y0 + step * k + .014, y0 + step * (k + 1) - .014, l
        for a, b, bottom, top in sorted(g for g in gaps if g[2] < high and g[3] > low) + [(r, r, 0, 0)]:
            count = max(1, round((a - s) / brick)) if brick else 1
            for j in range(count) if a - s > .1 else ():
                u, v = s + (a - s) * j / count, s + (a - s) * (j + 1) / count
                f.block(m, mat, u + (.014 if j else 0), v, low, high, -.02, .028)
            s = max(s, b)


def surround(m, f, h, wide=.2, mat=WHITE, out=.05):
    a, b, top = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h
    for l, r, low, high in ((a - wide, a, h.y - wide, top + wide), (b, b + wide, h.y - wide, top + wide),
                            (a, b, top, top + wide), (a, b, h.y - wide, h.y)):
        f.block(m, mat, l, r, low, high, -.03, out)


def gaps(holes, wide=.2):
    return [(h.s - h.w / 2 - wide, h.s + h.w / 2 + wide, h.y - wide, h.y + h.h + wide) for h in holes]


def quoins(m, f, s, low, high):
    """A column of square stones, each with a round boss."""
    f.block(m, STONE, s - .22, s + .22, low, high, -.03, .05)
    n = round((high - low) / .42)
    for k in range(n) if m.full else ():
        y = low + (high - low) * (k + .5) / n
        f.block(m, STONE, s - .18, s + .18, y - .17, y + .17, 0, .1)
        f.block(m, PALE, s - .085, s + .085, y - .085, y + .085, 0, .17)


def crown(m, f, l, r, eave, turn):
    """The deep cornice of 16: a course, consoles with bosses between them, the board under the gutter."""
    mould(m, f, l, r, eave, [(-1.0, -.88, .09), (-.89, -.8, .16)], turn, STONE)
    f.block(m, STONE, l, r, eave - .8, eave - .1, -.03, .06)
    mould(m, f, l, r, eave, [(-.2, -.06, .46)], turn, STONE)
    n = round((r - l) / .72)
    for k in range(n) if m.full else ():
        s = l + (r - l) * (k + .5) / n
        f.block(m, STONE, s - .1, s + .1, eave - .42, eave - .19, 0, .42)
        f.block(m, STONE, s - .1, s + .1, eave - .62, eave - .41, 0, .24)
        f.block(m, PALE, s + .27, s + .45, eave - .56, eave - .38, 0, .13)


def iron_basket(m, f, s, y, half, deep=.95):
    """A plank floor on brackets and a railing whose bars swell out."""
    f.block(m, 'wood_planks__4d3a30', s - half, s + half, y - .16, y, -.03, deep)
    for u in (-half + .2, 0, half - .2) if m.full else ():
        m.beam(IRON, f.p(s + u, y - .7, .02), f.p(s + u, y - .16, deep - .1), .045)
        m.beam(IRON, f.p(s + u, y - .7, .02), f.p(s + u, y - .16, .02), .04)
    line = [(-half + .04, 0), (-half + .04, deep), (half - .04, deep), (half - .04, 0)]
    for (s0, o0), (s1, o1) in zip(line, line[1:]):
        at = lambda t, h, o=0.0: f.p(s + s0 + (s1 - s0) * t, y + h, o0 + (o1 - o0) * t + (o if o0 == o1 else 0))
        for h, t in ((1.0, .05), (.06, .04)):
            m.beam(IRON, at(0, h), at(1, h), t)
        count = max(2, round(max(abs(s1 - s0), abs(o1 - o0)) / .17)) if m.full else 0
        for k in range(count):
            t = (k + .5) / count
            for (h0, a), (h1, b) in (((.06, 0), (.36, .2)), ((.36, .2), (.7, .05)), ((.7, .05), (1.0, 0))):
                m.beam(IRON, at(t, h0, a), at(t, h1, b), .022)


def awning(m, f, l, r, y, deep, mat, drop=.45):
    """A sloping sheet on two iron arms."""
    a, b = [f.p(s, y, .03) for s in (l, r)], [f.p(s, y - drop, deep) for s in (r, l)]
    m.face(mat, a + b, (f.n[0] * .4, 1, f.n[1] * .4))
    m.face(mat, [(x, h - .03, z) for x, h, z in (a + b)[::-1]], (0, -1, 0))
    for s in (l + .1, r - .1) if m.full else ():
        m.beam(IRON, f.p(s, y - drop - .5, .02), f.p(s, y - drop - .02, deep - .08), .035)


def shop_front(m, f, foot, floor):
    """Three barred windows and the open door of the shop, on a foot of flagstones."""
    h, top = f.length / 2, floor + 3.05
    windows = [Arch(s, floor + .3, 1.75, 2.35, 0, GLASS, .22) for s in (-5.45, -1.75, 5.55)]
    door = Arch(2.55, floor - .35, 1.7, 3.0, 0, DARK, .35)
    wall(m, f, FLAG, -h, h, foot, floor + .1, [Arch(door.s, floor - .35, door.w, .45, 0, DARK, .35)])
    wall(m, f, SHOP, -h, h, floor + .1, top + .2, [*windows, Arch(door.s, floor + .1, door.w, 2.55, 0, DARK, .35)], WHITE)
    holes = [*windows, door]
    courses(m, f, SHOP, -h + .75, h - .5, floor + .15, top, gaps(holes, .26), .4)
    f.block(m, SHOP, -h, -h + .7, foot, top + .1, -.02, .06)
    for x in windows:
        surround(m, f, x, .26, 'plaster_worn__bb5b3f', .07)
        grille(m, f, x)
    surround(m, f, Arch(door.s, floor + .1, door.w, 2.55, 0), .2, 'plaster_worn__bb5b3f', .07)
    for l, r, o0, o1 in ((door.s - .85, door.s - .78, .0, .8), (door.s + .02, door.s + .85, -.3, -.22)):
        f.block(m, DOOR, l, r, floor - .3, floor + 2.0, o0, o1)
    f.block(m, PALE, door.s - 1.1, door.s + 1.1, foot, floor - .36, 0, .75)
    awning(m, f, door.s - 1.2, door.s + 1.2, floor + 3.0, .9, ZINC, .25)


def lane_side(m, f, foot, floor, eave, belt):
    """The side to the lane: seven bays, a strip of quoins after the second, a gas pipe along the string course."""
    h = f.length / 2
    bays = [h - k for k in (2.9, 6.6, 9.6, 12.0, 14.4, 16.8, 19.2)]
    low = [Arch(s, floor + .35, 1.05, 2.05, 0, GLASS, .2) for s in bays[:6]]
    high = [Arch(s, belt + .75, 1.1, 1.85, 0, GLASS, .2) for s in bays]
    door = Arch(bays[6], floor - .2, 1.15, 2.5, 0, 'wood_planks__cfcac0', .2)
    wall(m, f, 'plaster_worn__97897b', -h, h, foot, floor + .2, [Arch(door.s, floor - .2, door.w, .4, 0,
                                                                      'wood_planks__cfcac0', .2)])
    wall(m, f, ORANGE, -h, h, floor + .2, belt, [*low, Arch(door.s, floor + .2, door.w, 2.1, 0, 'wood_planks__cfcac0',
                                                            .2)], FRAME)
    wall(m, f, ORANGE, -h, h, belt, eave, high, FRAME)
    courses(m, f, ORANGE, -h, h - .75, floor + .25, belt - .2, gaps([*low, door], .06), .4, .85)
    courses(m, f, ORANGE, -h + .5, h - .95, belt + .25, eave - 1.02, [*gaps(high), (bays[1] - 1.75, bays[1] - 1.2, belt,
                                                                                    eave)], .33, .8)
    f.block(m, WHITE, h - .72, h, foot, belt - .1, -.02, .05)
    for x in low:
        grille(m, f, x)
    for x in high:
        surround(m, f, x, .17, STONE)
    for s in (h - .27, h - .74, bays[1] - 1.47, -h + .25):
        quoins(m, f, s, belt + .15, eave - 1.0)
    awning(m, f, door.s - .9, door.s + 1.5, floor + 3.0, 1.3, ZINC)
    if m.full:
        m.beam('metal_painted__c79a2c', f.p(-h + .6, belt - .28, .13), f.p(h - .8, belt - .28, .13), .06)
        m.beam('metal_painted__c79a2c', f.p(h - .8, belt - .28, .13), f.p(h - .8, floor - .5, .13), .06)
        patch(m, f, 'plaster_worn__a89a8a', h - 4.6, floor + .1, 1.1, .3)


def sixteen(m, ring, foot, floor, eave, top, grade):
    front, lane = wall_to(ring, (1, .26)), wall_to(ring, (-.25, 1))
    for f in (front, lane):
        clear_wall(m, f, floor, eave)
    belt, h, foot = floor + 3.25, front.length / 2, foot - .08
    shop_front(m, front, foot, floor)
    high = [Arch(s, belt + .75, 1.45, 1.9, 0, GLASS, .2) for s in (-5.5, -2.6, .3, 3.2, 6.1)]
    wall(m, front, ORANGE, -h, h, belt, eave, high, FRAME)
    courses(m, front, ORANGE, -h + 1.0, h - .5, belt + .25, eave - 1.02, gaps(high, .24), .33, .8)
    for x in high:
        surround(m, front, x, .24, STONE)
    for s in (-h + .27, -h + .74, h - .25):
        quoins(m, front, s, belt + .15, eave - 1.0)
    lane_side(m, lane, foot, floor, eave, belt)
    for f, turn in ((front, (1, 0)), (lane, (0, 1))):
        mould(m, f, -f.length / 2, f.length / 2, belt, [(-.16, -.02, .08), (-.03, .08, .17)], turn)
        crown(m, f, -f.length / 2, f.length / 2, eave, turn)


def fourteen(m, ring, foot, floor, eave, top, grade):
    """Twelve windows over three shop fronts; the passage to the yard is under the second balcony."""
    f = wall_to(ring, (1, .23))
    clear_wall(m, f, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.45
    a, b = 1.35, 5.05                                   # the passage
    bays = [-h + k for k in (1.2, 2.95, 4.95, 6.7, 10.35, 12.4)]
    doors = [-h + 8.45, 2.35, 4.05]
    right = [6.55, 8.75, 11.1]
    high = [Arch(s, belt + .8, 1.0, 1.8, 0, GLASS, .2) for s in bays] + [Arch(s, belt + .85, 1.15, 1.8, 0, GLASS,
                                                                              .2) for s in right]
    tall = [Arch(s, belt + .1, 1.0, 2.5, 0, GLASS, .2) for s in doors]
    wall(m, f, OCHRE, -h, a - .1, belt, eave, [x for x in high + tall if x.s < a], FRAME)
    wall(m, f, 'plaster_worn__cfc8b6', a - .1, b + .1, belt, eave, [x for x in tall if x.s > a], WHITE)
    wall(m, f, OCHRE, b + .1, h, belt, eave, [x for x in high if x.s > b], FRAME)
    for x in high[len(bays):]:
        surround(m, f, x, .2)
    # The shops under the first awning, the brown front, the passage, the terracotta front.
    pieces = (-h, -h + 8.0, GREY), (-h + 8.0, a, 'plaster_worn__a07f70'), (b, h, 'plaster_worn__bd7350')
    openings = ([(-h + 1.2, .3, 1.1, 2.4, 'd'), (-h + 3.0, .8, 1.2, 1.9, 'w'), (-h + 5.0, .1, 1.15, 2.6, 'd'), (-h + 6.9,
                                                                                                                .6, 1.2,
                                                                                                                2.1, 'w')],
                [(-h + 8.75, .1, .95, 2.6, 'o'), (-h + 10.6, .5, 1.15, 2.3, 'w'), (-h + 12.6, .5, 1.15, 2.3, 'w')],
                [(6.35, .45, 1.3, 2.35, 'w'), (8.65, .2, 1.6, 2.6, 's'), (11.15, .45, 1.65, 2.35, 'w')])
    back = {'d': DOOR, 'w': GLASS, 'o': 'wood_planks__9a5a2c', 's': SHUT}
    wall(m, f, FLAG, -h, a, foot, floor + .1)
    wall(m, f, FLAG, b, h, foot, floor + .1)
    for (l, r, mat), items in zip(pieces, openings):
        holes = [Arch(s, floor + y, w, t, 0, back[kind], .24) for s, y, w, t, kind in items]
        wall(m, f, mat, l, r, floor + .1, belt, holes, IRON)
        courses(m, f, mat, l + .05, r - .05, floor + .3, belt - .3, gaps(holes, .16), .38, .7)
        for x, (*_, kind) in zip(holes, items):
            surround(m, f, x, .15, WHITE if mat != GREY else STONE, .05)
            if kind == 'w':
                grille(m, f, x)
            else:
                steps = ((0, .3), (.18, .6)) if kind == 's' else ((0, .5),)
                for down, deep in steps:
                    f.block(m, 'brick_red__9c5a4c' if kind == 's' else PALE, x.s - x.w * .7, x.s + x.w * .7, foot,
                            x.y - .02 - down, 0, deep)
    middle, crown_y = (a + b) / 2, floor + 2.75
    f.wall(m, 'plaster_worn__8f7a6c', a, b, crown_y, belt)
    ground = min(grade(*f.at(s)) for s in (a, middle, b)) - .3
    for s, side in ((a, 1), (b, -1)):
        m.face('plaster_worn__8f7a6c', [f.p(s, ground, 0), f.p(s, ground, -2.5), f.p(s, crown_y, -2.5), f.p(s, crown_y, 0)],
               (f.d[0] * side, 0, f.d[1] * side))
    m.face('plaster_worn__8f7a6c', [f.p(s, crown_y, o) for s, o in ((a, 0), (b, 0), (b, -2.5), (a, -2.5))], (0, -1, 0))
    m.face('stone_plinth__8d857c', [f.p(s, ground + .32, o) for s, o in ((a, 0), (b, 0), (b, -2.5), (a, -2.5))], (0, 1, 0))
    f.shape(m, DARK, [(a, ground), (b, ground), (b, crown_y), (a, crown_y)], -2.48)
    for k in range(12) if m.full else ():
        s = a + .12 + 1.7 * k / 11
        m.beam(IRON, f.p(s, ground + .35, -.5), f.p(s, floor + 1.9 + .2 * (k % 2), -.5), .03)
    for y in (ground + .5, floor + 1.7) if m.full else ():
        m.beam(IRON, f.p(a + .1, y, -.5), f.p(a + 1.85, y, -.5), .045)
    iron_basket(m, f, -h + 7.6, belt + .1, 1.75)
    iron_basket(m, f, middle, belt + .1, 2.0)
    awning(m, f, a - .1, b + .1, eave - .35, 1.25, 'roof_seam__4a6f98', .3)
    awning(m, f, -h + .2, -h + 7.7, floor + 3.25, 1.2, 'roof_seam__55695f')
    awning(m, f, -h + 9.8, a - .1, floor + 3.2, .8, 'roof_seam__7b4436', .35)
    mould(m, f, b, h, belt, [(-.2, -.06, .1), (-.07, .06, .18)], mat='plaster_worn__b9b2a6')
    mould(m, f, -h, a, belt, [(-.1, .04, .07)], mat=OCHRE)
    mould(m, f, -h, h, eave, [(-.5, -.34, .12), (-.35, -.12, .26)], mat='plaster_worn__c4b99f')
    for s, y, w, t in ((9.9, belt + .45, .7, .25), (-h + 4.0, belt + .5, .6, .3), (11.6, floor + .3, .6,
                                                                                   .16)) if m.full else ():
        patch(m, f, 'plaster_old__bfb6a6', s, y, w, t)
    downpipe(m, f, h - .3, grade(*f.at(h - .3, .3)), eave)
