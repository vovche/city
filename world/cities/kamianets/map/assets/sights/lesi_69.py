"""The mansion at Lesi Ukrainky street 69, OpenStreetMap way 347994173.

Both photographs show the same street front: a-lesi-69/00 (2014) from the south-west, pale mint with rustic
work, and 01 (2017) from the other side of the street, plain yellow with white pilasters. The state of 2017 is
built. Cameras were fitted to both together on the mapped length of 19.93 m; the openings come out within a few
pixels.
Street front from the north: the blank end wall of the wing under a roof that falls to the north, a white
pilaster, an arched window, the middle part that stands half a metre forward with three arched windows between
pilasters and an attic under sheet metal, then a wide square window (in 2014 a walled up door under it) and the
pilaster of the corner. Sills .75 and arches 2.75 m over the red-brown foot, eaves at 4 m, falling to
the north by some 3 cm a metre. The wing is as wide
as the step in the outline of the map, 5.93 m. South of the corner a low annex with a slit of a window stands
.65 m behind the front (both photographs); it is not on the map.
2017: a cement wall with brown rails beside the house. The brown gate with black frames is that of 2014, moved
south of it.
guess: all sides to the yard, the northern side, the depth of the annex, the shape of the roofs behind the
front, the gate's place.
Left out: the house number, wires, the two street trees.
Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_38_parts import Wall
from lesi_55_parts import ears
from lesi_69_parts import (CREAM, GAS, PROFILE, WHITE, YELLOW, arched, foot, square, sweep, tilt, under, wall)
from lesi_69_top import attic, roofs, small_things
from lesi_69_yard import annex, fence, green, pavement
from sight_kit import Sight, keep_clear, walls

WAY = 347994173
Y = 91.42                                                   # zero of the heights below: the top of the foot
LOW = -2.2
WING, BAY0, BAY1, OUT = 5.93, 8.95, 16.0, .5  # the wing, the middle part, how far that stands out
DEEP, LONG = 10.68, 17.9                                    # depths of the body and of the wing


def wing_front(m, f):
    """The blank wall and its pilasters; the gable over the sheet-metal strip lies a little deeper."""
    wall(m, f, YELLOW, 0, WING + .2, LOW, 2.22)
    f.shape(m, YELLOW, [(0, 2.2), (WING + .2, 2.2), (WING + .2, 3.69), (0, 2.24)], -.03)
    foot(m, f, 0, WING + .1, 0, -.08)
    f.block(m, WHITE, -.03, .42, -.08, 2.14, -.1, .05)
    f.block(m, WHITE, 6.04, 6.36, LOW, 2.43, -.05, .09)
    f.block(m, WHITE, 6.1, 6.5, 2.43, under(6.5), -.05, .08)


def street_front(m, f):
    wing_front(m, f)
    wall(m, f, YELLOW, WING + .2, BAY0, LOW, 3.6, 0, [arched(m, f, 7.69, 1.12, .86, 2.7, 0, trim=0)])
    rows = [arched(m, f, c, wide, .77, top, OUT, split, fan, trim) for c, wide, top, split, fan, trim in (
        (10.5, .88, 2.74, .46, False, .05), (12.39, .84, 2.75, .5, True, .11), (14.37, .87, 2.78, .44, True, .12))]
    wall(m, f, YELLOW, BAY0, BAY1, LOW, 3.74, OUT, rows)
    ears(m, f, YELLOW, BAY0, BAY1, LOW, 3.74, OUT)
    wall(m, f, YELLOW, BAY1, f.length, LOW, 4.0, 0, [square(m, f, 16.97, 18.48, .77, 2.24)])
    for a, b in ((BAY0, 9.52), (15.36, BAY1 + .02)):
        f.block(m, WHITE, a - .02, b, .87, under(b), OUT - .2, OUT + .06)
        f.block(m, WHITE, a - .02, b, 0, .87, OUT - .2, OUT + .075)
    f.block(m, WHITE, BAY1 + .03, 16.24, .87, under(16.24), -.05, .06)
    f.block(m, WHITE, 19.33, f.length + .05, .46, under(f.length), -.6, .08)
    foot(m, f, 6.36, BAY0, 0)
    foot(m, f, BAY0 - .03, BAY1 + .03, OUT)
    foot(m, f, BAY1, f.length + .04, 0)
    for a, b, s0, s1 in (((BAY0, 0), (BAY0, OUT), .06, OUT - .1), ((BAY1, OUT), (BAY1, 0), .1, OUT - .06)):
        foot(m, Wall(f.at(*a), f.at(*b), Y), s0, s1, -.012)
    end = f.length
    sweep(m, f, WHITE, [(6.04, 0), (BAY0, 0)], PROFILE, lambda s: tilt(s) - .02)
    sweep(m, f, WHITE, [(BAY0, -.3), (BAY0, OUT), (BAY1, OUT), (BAY1, 0), (end, 0), (end, -.65)], PROFILE)
    if m.full:                                              # white filler beside the northern window
        f.shape(m, WHITE, [(8.27, .84), (8.32, .72), (8.42, .62), (8.44, .42), (8.51, .42), (8.51, .62),
                          (8.44, .74), (8.36, .8)], .006, .006)


def gas_pipe(m, f):
    """The yellow gas pipe that climbs from the wing to the cornice, turns the southern corner and goes down
    in the angle of the annex (photograph 00)."""
    if not m.full:
        return
    end = f.length + .11
    for points in ([(.45, 2.3, .06), (6.2, 2.3, .14), (6.52, 2.5, .14), (6.55, 3.0, .12), (6.65, 3.09, .06),
                    (8.88, 3.17, .06)],
                   [(8.88, 3.17, .06), (8.88, 3.22, OUT + .1), (16.05, 3.44, OUT + .1), (16.12, 3.4, .14),
                    (16.3, 3.05, .12), (end, 3.05, .12), (end, 3.03, -.57), (end, -1.1, -.57)]):
        f.tube(m, GAS, points, .045)


def yard_sides(m, f):
    """guess: cream walls with square white windows, a door to the yard."""
    end = f.length
    at = f.at
    north = Wall(at(0, -LONG), at(0), Y)
    gable = Wall(at(WING, -LONG), at(0, -LONG), Y)
    inner = Wall(at(WING, -DEEP), at(WING, -LONG), Y)
    back = Wall(at(end, -DEEP), at(WING, -DEEP), Y)
    south = Wall(at(end), at(end, -DEEP), Y)
    wall(m, north, CREAM, 0, LONG, LOW, 2.24, 0, [square(m, north, s, s + .9, .75, 1.85) for s in (3.2, 7.4, 11.6)])
    wall(m, gable, CREAM, 0, WING, LOW, 2.24, 0, [square(m, gable, 2.2, 3.4, .65, 1.95)])
    gable.shape(m, CREAM, [(0, 2.24), (WING, 2.24), (0, 3.67)], 0)
    wall(m, inner, CREAM, 0, inner.length, LOW, 3.67, 0, [square(m, inner, 4.1, 5.2, .75, 2.1), door(m, inner, 1.7)])
    wall(m, back, CREAM, 0, back.length, LOW, 3.35, 0,
         [square(m, back, s, s + 1.15, .75, 2.3) for s in (1.6, 4.7, 7.8, 11.0)])
    back.shape(m, CREAM, [(0, 3.35), (back.length, 3.35), (back.length, 4 + tilt(WING)), (0, 4 + tilt(end))], 0)
    wall(m, south, CREAM, 0, DEEP, LOW, 4.0, 0, [square(m, south, 7.6, 8.7, .75, 2.3)])
    sweep(m, south, CREAM, [(.65, 0), (DEEP, 0)], PROFILE, lambda s: tilt(end))
    sweep(m, back, CREAM, [(0, 0), (back.length, 0)], PROFILE, lambda s: tilt(end - s))
    for g in (north, gable, inner, back, south):
        g.block(m, 'plaster_worn__74382e', 0, g.length, LOW, -.02, -.1, .05)
        g.solid(m, 0, g.length, LOW, 4.0 if g in (back, south) else 2.6)
    return north, inner


def door(m, f, s):
    """A plain brown door with a step; its sill lies a little over the foot."""
    f.block(m, 'stone_plinth__8f8a7e', s - .8, s + .8, LOW, -.16, -.1, .75)
    f.block(m, 'stone_plinth__9a9588', s - .6, s + .6, LOW, .0, -.1, .4)
    if m.full:
        for a, b, low, high in ((s - .5, s - .42, .04, 2.1), (s + .42, s + .5, .04, 2.1), (s - .42, s + .42, 2.02,
                2.1),
                                (s - .3, s + .3, .3, .95), (s - .3, s + .3, 1.15, 1.85)):
            f.block(m, 'wood_planks__5d3b2a', a, b, low, high, -.19, -.13)
        f.block(m, 'metal_painted__8b8f90', s + .3, s + .38, 1.03, 1.06, -.19, -.08)
    return f.hole(s - .5, s + .5, .04, 2.1, back='wood_planks__6b4531', deep=.2)


def build(m, grade):
    nw = min(walls(WAY), key=lambda p: p[1])
    sw = max((p for p in walls(WAY)), key=lambda p: p[1] - p[0])
    f = Wall(nw, sw, Y)
    street_front(m, f)
    yard_sides(m, f)
    gas_pipe(m, f)
    roofs(m, f, WING, DEEP, LONG)
    attic(m, f, BAY0 + .06, BAY1 - .06, OUT)
    small_things(m, f)
    annex(m, f)
    fence(m, f, grade)
    pavement(m, f, grade)
    green(m, f, grade)
    f.solid(m, 0, BAY0, LOW, 4)
    f.solid(m, BAY0, BAY1, LOW, 5, OUT - .3)
    f.solid(m, BAY1, f.length, LOW, 4)
    keep_clear(m, grade, [f.at(s, o) for s, o in ((-1, .3), (21, .3), (21, 6), (-1, 6))])
    keep_clear(m, grade, [f.at(s, o) for s, o in ((20, -8), (26, -8), (26, 3), (20, 3))])


SIGHTS = {'lesi-69': Sight('Особняк на вулиці Лесі Українки, 69', WAY, build, replaces=(WAY,), reach=30)}
