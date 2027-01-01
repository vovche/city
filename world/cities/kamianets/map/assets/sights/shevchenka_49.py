"""The brick corner house at Shevchenka street 49, OpenStreetMap way 348004788. State of May 2015, photograph
a-shev-49/00.

The way: a plate of Shevchenka street hangs on the shaded wall, the sunlit one stands five metres from the kerb of
another street. The sun is 60 degrees high and shines along the shaded wall, so it was noon and that wall looks
west: the corner is the south-western one, and of the houses here only this way has Shevchenka street in the west
and a cross street in the south. A camera fitted to 35 points of the photograph gives a southern front 15.7 m long
(mapped: 15.77 m), if its windows are placed evenly; the scale agrees with bricks of 7.7 cm to a course.

Two storeys of pale yellow brick, mouldings of upright bricks under the windows, between the storeys, over the upper
windows and under the eaves, corners of rough plaster, white plastic windows with a crossbar (a triple one in each
front), rough fields with keystones over the lower ones, a grey plastered foot with cellar windows that grows as the
ground falls to the north, a forward staircase with a door at the northern end of the street front. The 30 m terrain
drops along the southern wall, in the photograph it does not: a pad. guess: northern and eastern walls (they repeat
the southern one), the staircase over its door, the slope of the roof. Left out: the street plate, scribbles, wires
and posts, the trees that hide the western wall. Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_38_parts import Wall
from lesi_55_parts import ears, plane
from shevchenka_49_parts import (BRICK, DARK, DOOR, FOOT, FOOT_TOP, GREEN, LOW, ROOF, RUST, SLAB, TOP, corner, opening,
                                 pipe, side)
from sight_kit import DOWN, UP, Sight, keep_clear, old_roofs, shade, walls

WAY = 348004788
# the sill course; the ground at the corner lies 2.15 m lower
Y = 72.15
SOUTH = ((1.96, 3.12), (5.24, 6.4), (8.26, 10.47), (12.6, 13.77))
WEST = ((2.1, 3.22), (4.65, 5.78), (7.1, 8.96), (10.55, 11.74))     # from the southern corner
STAIR, STEP = (12.05, 16.35), .3
CELLARS = ((7.5, 8.62, -2.8, -2.0), (10.5, 11.68, -3.1, -2.25))
OVER, PITCH = .58, .36


def turned(f, places):
    """Places counted from the right end of a wall."""
    return tuple((f.length - b, f.length - a, *rest) for a, b, *rest in places)


def staircase(m, f):
    """The forward part with the door, a panel over it, two old brown pipes, a slab with two steps and a green
    handrail."""
    (s0, s1), = turned(f, (STAIR,))
    (a, b), = turned(f, ((13.0, 14.5),))
    door, head = -3.4, -.62
    f_out = Wall(f.at(s0, STEP), f.at(s1, STEP), f.y)
    c = (a + b) / 2 - s0
    glass = opening(m, f_out, c - .6, c + .6, (4.27, 6.31, 5.53))
    plane(m, f_out, BRICK, 0, s1 - s0, FOOT_TOP, TOP, 0, [glass], shade(BRICK, .86))
    ears(m, f, BRICK, s0, s1, LOW, TOP, STEP)
    plane(m, f, FOOT, s0, a, LOW, FOOT_TOP, STEP + .06)
    plane(m, f, FOOT, b, s1, LOW, FOOT_TOP, STEP + .06)
    ears(m, f, FOOT, s0, s1, LOW, FOOT_TOP, STEP + .06)
    f.block(m, shade(FOOT, 1.08), s0 - .03, s1 + .03, FOOT_TOP - .02, FOOT_TOP + .025, -.02, STEP + .08)
    f.block(m, FOOT, a - .02, b + .02, LOW, door, STEP - .2, STEP + .04)
    f.block(m, DOOR, a, b, door, FOOT_TOP, STEP - .2, STEP - .02)
    if m.full:
        for u, v in ((a, a + .09), (b - .09, b), ((a + b) / 2 - .03, (a + b) / 2 + .03)):
            f.block(m, shade(DOOR, .8), u, v, door, head, STEP - .05, STEP + .05)
        f.block(m, shade(DOOR, .8), a, b, head - .32, head, STEP - .02, STEP + .09)
        f.block(m, shade(BRICK, .8), a + .1, b - .1, -.27, .55, STEP - .02, STEP + .16)
        f.block(m, shade(DOOR, 1.3), (a + b) / 2 + .1, (a + b) / 2 + .14, -2.4, -2.1, STEP, STEP + .1)
        for s, low in ((a - .55, -1.0), (b + .32, -1.0)):
            f.tube(m, RUST, [(s, 7.9, STEP + .62), (s, 7.2, STEP + .3), (s, low, STEP + .3)], .13)
            for y in (.6, 2.5, 4.8, 6.6):
                f.block(m, shade(RUST, .7), s - .09, s + .09, y, y + .04, STEP - .02, STEP + .37)
    return a, b, door


def slab(m, f, a, b, y):
    """The slab before the door, steps on its southern side, a handrail on the northern one."""
    f.block(m, SLAB, a - .35, b + .15, LOW, y, STEP, 1.95)
    for k in (1, 2):
        f.block(m, SLAB, b + .15 + .32 * (k - 1), b + .15 + .32 * k, LOW, y - .15 * k, STEP + .06, 1.95)
    m.deck(.8, (*f.at(a - .3, 1.15), f.y + y), (*f.at(b + .15, 1.15), f.y + y), (*f.at(b + 1.0, 1.15), f.y + y - .45))
    if m.full:
        for o in (.55, 1.85):
            f.tube(m, GREEN, [(a - .28, y - .02, o), (a - .28, y + .98, o)], .06)
        for h in (.5, .96):
            f.tube(m, GREEN, [(a - .28, y + h, .5), (a - .28, y + h, 1.9)], .045)


def roof(m, ring):
    r = old_roofs.Roof(ring, [(0, 0), (30, 30 * PITCH)], OVER)
    base = Y + TOP + .06 + OVER * PITCH
    for _, face in r.faces():
        m.face(ROOF, [(x, base + y, z) for x, y, z in face], UP)
    brim, low = r.outline(), Y + TOP + .06
    m.lid(shade(ROOF, .8), brim, low - .07, DOWN)
    for a, b in zip(brim, brim[1:] + brim[:1]):
        f = Wall(a, b, low)
        f.panel(m, DARK, 0, f.length, -.07, 0)
        if m.full:                                          # the raised seams of the sheets
            for k in range(1, round(f.length / .62)):
                s = f.length * k / round(f.length / .62)
                reach = min(s, f.length - s, min(f.length, 16.9) / 2) - .05
                m.beam(shade(ROOF, .9), f.p(s, .02, -.02), f.p(s, .02 + reach * PITCH, -reach), .035, .05)


def build(m, grade):
    ring = walls(WAY)
    spot = lambda i, j: min(ring, key=lambda p: i * p[0] + j * p[1])
    nw, sw, se, ne = spot(1, .1), spot(.1, -1), spot(-1, -.1), spot(-.1, 1)
    west, south, east, north = (Wall(a, b, Y) for a, b in ((nw, sw), (sw, se), (se, ne), (ne, nw)))
    side(m, south, SOUTH, True, cellars=((.42, .62, -2.12, -1.95),))
    side(m, west, turned(west, WEST), True, cellars=turned(west, CELLARS), gap=(*turned(west, (STAIR,))[0], STEP))
    side(m, north, turned(north, SOUTH), False)
    side(m, east, ((2.0, 3.15), (5.1, 6.25), (8.0, 9.15), (10.85, 12.0), (13.9, 15.05)), False)
    for f, wide in ((south, .65), (west, .85), (north, .65), (east, .65)):
        for left in (True, False):
            corner(m, f, wide, left)
    a, b, door = staircase(m, west)
    slab(m, west, a, b, door)
    roof(m, [nw, sw, se, ne])
    top = turned(west, (STAIR,))[0]
    west.block(m, ROOF, top[0] - .1, top[1] + .1, TOP - .01, TOP + .07, .3, STEP + .62)
    pipe(m, south, .33, 0)
    pipe(m, west, west.length - 9.8, grade(*west.at(west.length - 9.8, .3)) - Y)
    pipe(m, east, 15.9, grade(*east.at(15.9, .3)) - Y)
    keep_clear(m, grade, [south.at(-7, .1), south.at(-7, 6), south.at(17, 6), south.at(17, .1)])
    keep_clear(m, grade, [west.at(-2, .1), west.at(-2, 7), west.at(west.length, 7), west.at(west.length, .1)])


SIGHTS = {'shevchenka-49': Sight('Цегляний будинок на розі, вулиця Шевченка, 49', WAY, build, replaces=(WAY,),
                                 reach=35)}
