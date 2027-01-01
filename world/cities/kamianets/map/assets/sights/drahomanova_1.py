"""The corner house on Drahomanova street 1 and Shevchenka street, OpenStreetMap way 348317990. State of 2017.

Photographs a-drah-1/00 (2015), 01 (2016) and 03 (2017) were fitted together with a camera each on the mapped 35.8 m of the
southern front; 02 (2014) only confirms them. One tall storey: from the window sills up 6.3 m to the cornice, 7.5 m to the
parapet, 9.25 m to the top step of the attic; the foot of the wall lies .8 to 1.4 m under the sills.
Both fronts have groups of bays 3 m wide under a common ledge: a shop window, a half-round light over it, a plaster urn
over each pilaster. South, from the corner: three bays, a plain bay with a window, two bays, the door under a forged
canopy, three bays (01, 03). Shevchenka street: three bays, the door under a canopy with red tiles, three bays (00, 03).
The corner is cut 3.2 m wide: the door, a balcony before three small arches, a pierced attic with three steps (03).
Paint: peach on the corner and to the west, pinker to the south; the foot red-brown tiles, to the south grey (03).
The eastern end is blind, its roof falls to the yard at 22 degrees (01).
guess: the northern end and the walls to the yard, the roof beyond the first 4 m, the glass where 00 shows posters,
the fence between the two lawns, the width of the lawn.
Fence and hedge: read off the ground with the fitted cameras. The lawn is fenced only across its ends (00, 01, 03), the
hedge alone parts it from the pavement (01); the fences stop short of the mapped footway.
Left out: signs, crosses, street plates, stickers, wires.
Outlines © OpenStreetMap contributors, ODbL.
"""
from drahomanova_1_corner import attic, corner, steps
from drahomanova_1_parts import (CORNICE, FOOT, GLASS, GREY, IRON, LEDGE, OLIVE, PEACH, PVC, SALMON, SHEET, STRING, TIN, WHITE,
                                 YARD, Wall, bars, blocks, face, leaf_door, ledges, light, lunette, panel, pilaster, run, slab,
                                 sweep, transom, urn, vase, window)
from drahomanova_1_yard import threshold, yard
from sight_kit import Sight, walls

WAY = 348317990
Y = 84.8                                                    # zero of all heights: the sills of the shop windows
CUT = 2.25                                                  # how much the cut corner takes from either front
PARAPET, PITCH, HIGH = 7.5, .41, 7.35                       # top of the parapets, slope of the roof, its height at the street
SOUTH = (3.9, 6.95, 10.0, 13.05, 16.05, 18.98, 22.0, 25.2, 28.6, 31.95, 35.4)          # pilasters from the corner
WEST = (3.6, 6.65, 9.7, 12.7, 15.5, 18.3, 21.05, 23.7)


def bay(m, w, a, b, wall, frame, arched=True):
    """The openings between two pilasters."""
    s = (a + b) / 2
    shares, level = ((.31, .67), .83) if frame == PVC else ((.333, .667), .78)
    hole = window(m, w, s, wall, frame, min(1.95, b - a - .95), shares, level)
    return [hole] + ([lunette(m, w, s, frame)] if arched else [])


def southern_front(m, w):
    end, holes = w.length, []
    for k, (a, b) in enumerate(zip(SOUTH, SOUTH[1:])):
        if k != 6:
            holes += bay(m, w, a, b, SALMON, PVC, k != 3)
    door = leaf_door(m, w, 23.6, -1.12, 1.75, 2.9, 2.3)
    transom(m, w, 23.6, 1.78, 3.1, 1.75)
    door.h = 3.1 + 1.12
    face(m, w, SALMON, CUT, end, [*holes, door])
    for a, b in ((CUT, 22.7), (24.5, end + .1)):
        run(m, w, GREY, a, b, [(.09, w.foot), (.09, -.07), (0, -.06)])
        run(m, w, WHITE, a + .06, b, [(0, -.07), (.13, -.06), (.13, -.01), (0, .008)])
    for s in SOUTH:
        pilaster(m, w, s, True)
        vase(m, w, s)
    for k0, k1 in ((0, 3), (4, 6), (7, 10)):
        ledges(m, w, SOUTH[k0:k1 + 1], SOUTH[k0] - .36, SOUTH[k1] + .36 if k1 < 10 else end)
    for s in (SOUTH[0] + SOUTH[1]) / 2, (SOUTH[9] + SOUTH[10]) / 2:            # cases of shutters
        w.block(m, PVC, s - .97, s + .97, 2.95, 3.17, -.05, .05)
    blocks(m, w, SALMON, CUT, 1)


def western_front(m, w):
    """Counted from the northern end; WEST counts from the corner."""
    end, holes = w.length, []
    at = [end - s for s in WEST]
    for k, (a, b) in enumerate(zip(at, at[1:])):
        if k != 3:
            holes += bay(m, w, b, a, PEACH, OLIVE if k < 3 else PVC)
    door = leaf_door(m, w, end - 14.05, -.78, 1.7, 2.86, 2.26)
    face(m, w, PEACH, 0, end - CUT, [*holes, door])
    for a, b in ((-.05, end - 14.95), (end - 13.15, end - CUT)):
        run(m, w, FOOT, a, b, [(.06, w.foot), (.06, -.07), (0, -.06)])
        run(m, w, WHITE, a, b - .06, [(0, -.07), (.11, -.06), (.11, -.01), (0, .008)])
    for s in at:
        pilaster(m, w, s, False)
        urn(m, w, s)
    for group in (at[:4], at[4:]):
        ledges(m, w, group, group[-1] - .36, group[0] + .36)
    blocks(m, w, PEACH, end - CUT, -1)
    for s, y in ((end - 6.9, 1.88), (end - 17.05, 3.0)) if m.full else ():      # outdoor units of coolers
        w.block(m, PVC, s - .4, s + .4, y, y + .56, .16, .46)
        w.block(m, 'plain__8b8f90', s - .32, s + .12, y + .06, y + .5, .455, .47)
        for k in (-.3, .3):
            w.block(m, IRON, s + k - .02, s + k + .02, y - .04, y, .0, .46)


def end_wall(m, w, mat, first):
    """A blind end: the parapet's end, then the slope of the roof. `first`: the street lies at its left end."""
    long = w.length
    place = (lambda d: d) if first else (lambda d: long - d)
    w.shape(m, mat, [(place(d), y) for d, y in ((0, w.foot), (long, w.foot), (long, roof(long) - .06), (.6, roof(.6) - .06),
                                                (.6, 6.45), (0, 6.45))], 0)
    a, b = sorted((place(.82), place(long + .05)))
    run(m, w, GREY, a, b, [(.05, w.foot), (.05, -.18), (0, -.16)])
    a, b = sorted((place(-.09), place(.82)))
    run(m, w, GREY, a, b, [(.09, w.foot), (.09, -.07), (0, -.06)])
    if first and m.full:                                    # the thickened foot of the corner (01)
        w.block(m, mat, .0, .8, -.06, 1.42, -.05, .1)
        run(m, w, WHITE, 0, .8, [(.1, 1.42), (.0, 1.55)])


def roof(d):
    return HIGH - PITCH * d


def parapets(m, south, west):
    """Low walls over the cornice from the wings of the attic to the ends, under sheet."""
    for w, a, b, mat in ((south, CUT + 2.11, south.length, SALMON), (west, 0, west.length - CUT - 2.11, PEACH)):
        w.block(m, mat, a, b, 6.45, PARAPET, -.6, 0)
        lo, hi = (a, b + .08) if w is south else (a - .08, b)
        w.block(m, SHEET, lo, hi, PARAPET, PARAPET + .035, -.7, .1)


def roofs(m, sw, u_way, v_way):
    """Two slopes that fall from the streets to the yard and meet in a valley; u, v: metres from the west and south walls."""
    p = lambda u, v: (sw[0] + u_way[0] * u + v_way[0] * v, Y + roof(min(u, v)), sw[1] + u_way[1] * u + v_way[1] * v)
    e, n, wide, deep = 35.9, 26.93, 12.49, 11.31
    east, north = (u_way[0], 0, u_way[1]), (v_way[0], 0, v_way[1])
    slab(m, TIN, [p(.45, 2.2), p(1.32, 1.32), p(wide, wide), p(wide, n), p(.45, n)], .1, ((2, east), (3, north)))
    slab(m, TIN, [p(2.2, .45), p(e, .45), p(e, deep), p(deep, deep), p(1.32, 1.32)], .1, ((1, east), (2, north)))
    slab(m, TIN, [p(deep, deep), p(wide, deep), p(wide, wide)], .1, ((1, east),))


def yard_walls(m, long, short):
    """guess: plain plaster, small windows, a door."""
    long_top, short_top = roof(10.96) - .08, roof(12.14) - .08
    for w, top, places, door in ((long, long_top, (3.2, 7.2, 15.2, 19.2), 11.2), (short, short_top, (3.4, 7.4, 11.4), None)):
        holes = [w.hole(s, .25, 1.2, 1.5, back=GLASS, deep=.18) for s in places]
        for s in places:
            bars(m, w, PVC, s, .25, 1.2, 1.5, (.5,), (.72,), -.1)
            if m.full:
                w.block(m, WHITE, s - .7, s + .7, .18, .26, -.05, .07)
        if door:
            holes.append(leaf_door(m, w, door, -.75, 1.2, 2.5, 2.0))
        panel(m, w, YARD, 0, w.length, w.foot, top, holes)
        gap = [(0, w.length)] if not door else [(0, door - .75), (door + .75, w.length)]
        for a, b in gap:
            run(m, w, GREY, a, b, [(.05, w.foot), (.05, -.3), (0, -.28)])
    # beside the valley the shorter wall rises to the roof
    short.shape(m, YARD, [(0, short_top), (1.18, short_top), (0, long_top)], 0)


def solids(m, ring):
    for w in ring:
        w.solid(m, 0, w.length, 7)


def build(m, grade):
    nw, sw, se, ne, inner, back = walls(WAY)
    foot = min(grade(*p) for p in walls(WAY)) - 1.0 - Y
    west, south, east = Wall(nw, sw, Y, foot), Wall(sw, se, Y, foot), Wall(se, ne, Y, foot)
    long, short, north = Wall(ne, inner, Y, foot), Wall(inner, back, Y, foot), Wall(back, nw, Y, foot)
    cw, cs = west.at(west.length - CUT), south.at(CUT)
    cut = Wall(cw, cs, Y, foot)
    southern_front(m, south)
    western_front(m, west)
    corner(m, cut)
    end_wall(m, east, SALMON, True)
    end_wall(m, north, PEACH, False)
    yard_walls(m, long, short)
    line = [north.at(north.length - .88), nw, cw, cs, se, east.at(.88)]
    sweep(m, WHITE, line, light(CORNICE, m), Y)
    sweep(m, SHEET, line, [(.3, 6.675), (.35, 6.675), (.37, 6.7), (0, 6.79)], Y)
    if m.full:
        for profile in (LEDGE, STRING):
            sweep(m, WHITE, [south.at(35.3), se, east.at(.74)], [*profile, (0, profile[-1][1] + .01)], Y)
    parapets(m, south, west)
    attic(m, cut, west, south, CUT, CUT)
    roofs(m, sw, south.f.d, tuple(-k for k in west.f.d))
    steps(m, cut, grade)
    threshold(m, south, 22.7, 24.5, -1.098, .07)
    threshold(m, west, west.length - 14.95, west.length - 13.15, -.758, .04)
    yard(m, west, south, east, grade)
    solids(m, [Wall(nw, cw, Y, foot), cut, Wall(cs, se, Y, foot), east, long, short, north])


SIGHTS = {'drahomanova-1': Sight('Торговий дім на розі вулиць Драгоманова і Шевченка', WAY, build,
                                  replaces=(WAY,), reach=40)}
