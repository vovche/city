"""The red brick house at the corner of Zamkova and Trynitarska and the grey cottage at Trynitarska 4 behind it.

One outline on the map, two houses in life. The brick one after y_010 (2021, from the west), z9_016 (its corner with the red
awning) and z9_012 (the south gable): an upper storey of brick on a rendered ground floor, two glazed loggias, a slate roof
with a hip to the street and a gable to the yard. The cottage after z9_012 (IMG 9167): three windows, a grey slate hip,
a turquoise board under the eave, vine at its right end. The place of the camera was solved from the corners of both houses.
A guess: the east front of the brick house beyond its height and canopy, the west one past the second loggia, three sides
of the cottage. Its cellar window lies under the ground of the game.
"""
import math

from bastion_kit import fresh, lines, low_ground
from piatnytska_kit import pot, roof
from pink_parts import Arch, wall
from tatarska_north import ivy
from town_kit import GLASS
from zarvanska_upper import awning

NW, SW, SE, NE = (-358.8, 351.1), (-348.2, 372.5), (-338.4, 368.1), (-347.6, 349.4)
YARD = [(-352.1, 381.9), (-343.0, 388.2), (-333.2, 378.7), (-338.4, 368.1), (-344.0, 371.2)]
BRICK, RENDER, SLATE = 'brick_old__a35c42', 'plaster_worn__a59c8c', 'roof_slate__7d7b76'
RED, RUST, SASH, STONE = 'roof_seam__a03a33', 'roof_seam__5a4a40', 'wood_planks__e2e0da', 'stone_rubble__a89f8b'
GREY, TEAL, PALE, IRON = 'plaster_worn__8f897c', 'wood_planks__3f7f84', 'plaster_worn__d9d8d0', 'metal_painted__8f9698'
SECOND, EAVE = 43.7, 47.35


def brick(m, grade):
    west, south, east, north = walls = lines([NW, SW, SE, NE])
    w, s, e, n = (f.length / 2 for f in walls)
    tall = lambda *spots: [Arch(x, SECOND + .75, 1.05, 2.15, .12, GLASS, .16) for x in spots]
    upper = {west: tall(-w + 3.9, -w + 6.4, w - 5.6, w - 2.4), south: [], north: tall(-3.7, 1.1),
             east: tall(-8.4, -4.7, -1.0, 2.7, 6.4)}
    ground = {east: [Arch(-6.6, 40.9, 1.0, 1.5, .1, GLASS, .18), Arch(3.4, 40.1, 1.15, 2.3, .1, 'wood_planks__4a3428', .2),
                     Arch(7.6, 40.9, 1.2, 1.5, .1, GLASS, .18)],
              north: [Arch(-3.6, 40.0, 1.2, 2.35, 0, 'wood_planks__3a2d26', .2), Arch(-.6, 40.8, 1.5, 1.5, 0, GLASS, .15),
                      Arch(3.0, 40.0, 1.1, 2.35, 0, 'wood_planks__3a2d26', .2)]}
    for f in walls:
        h, low = f.length / 2, low_ground(f, grade, 0) - .8
        wall(m, f, STONE if f in (south, east) else RENDER, -h, h, low, SECOND, ground.get(f, ()), SASH)
        wall(m, f, BRICK, -h, h, SECOND, EAVE, upper[f], SASH)
        m.solid(f.at(-h), f.at(h), .25, low, EAVE)
        for x in upper[f]:
            f.block(m, 'stone_plinth__b7b0a2', x.s - .65, x.s + .65, x.y - .12, x.y, -.05, .1)
        if f is south:
            continue
        f.block(m, BRICK, -h - .05, h + .05, SECOND - .12, SECOND + .06, -.05, .07)
        for y0, y1, o in ((-.62, -.5, .06), (-.3, -.16, .12), (-.16, 0, .2)):
            f.block(m, BRICK, -h - o, h + o, EAVE + y0, EAVE + y1, -.05, o)
        for k in range(round(f.length / .42)) if m.full else ():    # brick teeth under the cornice
            f.block(m, BRICK, -h + .1 + .42 * k, -h + .3 + .42 * k, EAVE - .5, EAVE - .3, -.02, .12)
    if m.full:                                                      # a walled-up window by the corner
        for a, b, c, d in ((2.55, 2.67, .7, 2.95), (3.75, 3.87, .7, 2.95), (2.55, 3.87, 2.95, 3.07), (2.55, 3.87, .58, .7)):
            north.block(m, BRICK, a, b, SECOND + c, SECOND + d, -.03, .05)
    for a, b in ((-w + 7.9, -w + 10.4), (-w + 11.3, -w + 15.6)):
        loggia(m, west, a, b)
    red_awning(m, north, west, east)
    awning(m, east, -1.5, 4.8, SECOND - .5, 1.7, RUST, .45)
    roof(m, [NW, SW, SE, NE], EAVE, SLATE, 24, .4, gables=[south.n], face=BRICK)
    south.block(m, BRICK, -1.6, .3, SECOND + 1.0, EAVE + 2.55, -.05, .16)    # the flue on the gable and its attic holes
    for a, y in ((-2.7, EAVE - .1), (.75, EAVE + .75)):
        south.block(m, 'plain__191613', a, a + .6, y, y + .75, -.02, .02)
    for f, a, back, high in ((west, -w + 4.6, 3.6, 2.75), (west, -w + 11.5, 4.2, 2.9), (west, -w + 16.6, 3.4, 2.8),
                             (east, 1.0, 3.6, 2.7)):
        x, z = f.at(a, -back)
        pot(m, x, z, EAVE + .6, EAVE + high, 'brick_old__a98a68', .5, .36, f.d)


def red_awning(m, north, west, east, out=1.5, drop=.95):
    """One red sheet round the street front and both of its corners, hipped at each, with a lath under the edge."""
    n, w, e, top = north.length / 2, west.length / 2, east.length / 2, SECOND - .05
    inner = [west.at(-w + 4.6, .03), north.at(n, .03), north.at(-n, .03), east.at(e - 3.6, .03)]
    corner = lambda p, u, v: tuple(p[k] + (u.n[k] + v.n[k]) * out / (1 + u.n[0] * v.n[0] + u.n[1] * v.n[1]) for k in (0, 1))
    outer = [west.at(-w + 4.6, out), corner(inner[1], north, west), corner(inner[2], north, east), east.at(e - 3.6, out)]
    for k, f in enumerate((west, north, east)):
        spots = (inner[k], top), (inner[k + 1], top), (outer[k + 1], top - drop), (outer[k], top - drop)
        ring = [(x, y, z) for (x, z), y in spots]
        m.face(RED, ring, (f.n[0], 1.5, f.n[1]))
        m.face(RED, [(x, y - .04, z) for x, y, z in ring], (0, -1, 0))
        m.beam('wood_planks__4a3428', ring[3], ring[2], .07, .1)
        n_waves = round(math.dist(ring[2], ring[3]) / .24)
        for j in range(1, n_waves) if m.full else ():            # the waves of the sheet
            t = j / n_waves
            p, q = (tuple(a + (b - a) * t for a, b in zip(ring[i], ring[j_])) for i, j_ in ((0, 1), (3, 2)))
            m.beam(RED, (p[0], p[1] + .015, p[2]), (q[0], q[1] + .015, q[2]), .07, .05)


def loggia(m, f, a, b):
    """A glazed white box before the brick, on timber brackets."""
    y0, y1, out = SECOND + .1, SECOND + 3.0, .85
    f.block(m, SASH, a, b, y0, y0 + .95, -.05, out)
    f.block(m, SASH, a - .05, b + .05, y1 - .2, y1, -.05, out + .05)
    f.block(m, GLASS, a + .06, b - .06, y0 + .95, y1 - .2, -.05, out - .06)
    f.block(m, RUST, a - .15, b + .15, y1, y1 + .06, -.05, out + .2)
    n = max(2, round((b - a) / .62))
    for k in range(n + 1):
        s = a + .05 + (b - a - .1) * k / n
        f.block(m, SASH, s - .045, s + .045, y0 + .95, y1 - .2, out - .09, out)
    f.block(m, SASH, a, b, y0 + 1.75, y0 + 1.82, out - .09, out - .005)
    for s in (a, b) if m.full else ():
        f.block(m, SASH, s - .04, s + .04, y0 + .95, y1 - .2, -.05, out)
        m.beam('wood_planks__4a3428', f.p(s, y0 - .7, .02), f.p(s, y0, out - .1), .1)


def cottage(m, grade):
    top = 43.4
    walls = lines(YARD)
    west, front, east, *back = walls
    spots = {front: (-4.3, .7, 4.55), east: (-2.6, 2.4), west: (-2.4, 2.4)}
    for f in walls:
        h, low = f.length / 2, low_ground(f, grade, 0) - .8
        holes = [Arch(s, top - 2.3, 1.15, 1.35, 0, GLASS, .12) for s in spots.get(f, ())]
        wall(m, f, GREY, -h, h, low, top, holes, SASH)
        m.solid(f.at(-h), f.at(h), .2, low, top)
        for s in spots.get(f, ()) if m.full else ():
            for a, b, c, d in ((-.78, -.74, -2.5, -.7), (.74, .78, -2.5, -.7), (-.78, .78, -.74, -.7)):
                f.block(m, PALE, s + a, s + b, top + c, top + d, -.02, .015)
            f.block(m, PALE, s - .66, s + .66, top - 2.38, top - 2.3, -.02, .1)
        f.block(m, TEAL, -h - .3, h + .3, top - .16, top + .02, .1, .32)
    front.block(m, PALE, front.length / 2 - .32, front.length / 2, 39.0, top - .16, -.03, .03)
    roof(m, YARD, top, SLATE, 27, .45)
    x, z = front.at(-2.6, -4.6)
    pot(m, x, z, top + 1.6, top + 3.5, 'brick_old__a5715c', .5, .42, front.d)
    x, z = front.at(1.6, -4.8)
    m.beam(IRON, (x, top + 1.8, z), (x, top + 3.7, z), .12)
    x, z = front.at(6.2, -1.0)
    m.beam(IRON, (x, top - .2, z), (x, top + 3.4, z), .16)          # the steel flue between the two houses
    ivy(m, front, 2.2, 6.9, 1.9, grade, 1.0)
    ivy(m, front, -6.9, -5.7, 2.6, grade, .3)
    ivy(m, east, -5.7, -1.0, 2.7, grade, .5)


def houses(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    brick(m, grade)
    cottage(m, grade)
