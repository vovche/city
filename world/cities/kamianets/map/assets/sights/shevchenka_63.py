"""House of public offices at Shevchenka street 63, OpenStreetMap way 800119825. State of 2016.

Which way (most probable, not proven): two cameras fitted together to 31 points of photographs a-shev-63/00 (August
2016) and 01 (May 2016), 4 pixels of error, give the plan. Between its bays the front is as wide as the mapped side of
this way, 11.98 m, when a block of the foot is .19 m high and the leaf of the door 2.4 m; the northern side then ends
12.5 m behind the front, as mapped (12.48 m). The big stepped way 345899408 fits worse: its body is 45 m deep and its
parts beside the middle 8 to 10 m wide, here they are 1.6 m. Against this way: the fitted cameras stand on the far side
of the mapped street, 20 m from the front, while photograph 01 shows nothing but a garden before it. The bays stand on
the mapped front, and the wings, which the map leaves out, 1.6 m past the mapped outline.

From the photographs: two storeys of yellow-grey brick with a belt between them, a foot of blocks painted bright blue;
two bays with one axis of windows, strips of broken stone on their corners, a ledge, a dark course of bricks on edge
and an attic with a round gable over each; between them a recess, its left part with a dark door on three steps,
two brown boards over it (here blank) and a window under a round arch, its right part .4 m further
forward; narrow wings set back 3.5 m on the left and 1.3 m on the right;
on the left side three axes, the middle one blind below; downpipe, yellow gas pipe, chain-link gate, low rubble wall
with a concrete slab, asphalt drive, clipped bushes, day lilies. The birches and the linden before the front are left
out so that it is seen.
guess: the upper window over the door, the attic of the recess, the southern side, the back, the low hipped roof,
where exactly the bushes and the path stand. Left out: lettering, the flag, number plates, scribbles.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from shevchenka_63_parts import (BLUE, BRICK, CAP, CONCRETE, DOOR, GAS, SIGN, TIN, TOP, WHITE, Wall, attic,
                                 belt, brick,
                                 capital, cornice, eaves, fan_light, foot, mesh_gate, niche, pane, pipe, shade, strip)
from shevchenka_63_yard import yard
from sight_kit import UP, Sight, keep_clear, walls

WAY = 800119825
ZERO = 78.74                                                # the top of the blue foot
LONG, DEEP = 11.98, 12.48
BAY, BAY2, OUT = 4.4, 8.03, .45  # the left bay ends, the right bay begins and stands forward
# the recess: its deepest wall, the wall right of the step at STEP; the left and the right wing set back
SET, MID, STEP, WEST, EAST = 1.45, 1.03, 6.47, 3.5, 1.29
SIDE = 1.59                                                 # the wings past the bays
DOORWAY, SILL = (4.6, 6.15), -1.27


class Plan:
    """Walls by metres along the front from its northern corner and metres out of it."""

    def __init__(self):
        ring = walls(WAY)
        corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
        self.front = Wall(corner(467.3, 588.8), corner(467.1, 600.8), ZERO)

    def wall(self, a, b):
        return Wall(self.front.at(*a), self.front.at(*b), ZERO)


def left_bay(m, plan):
    f = plan.wall((0, 0), (BAY, 0))
    side, inner = plan.wall((0, -WEST), (0, 0)), plan.wall((BAY, 0), (BAY, -SET))
    brick(m, f, 0, BAY, [pane(m, f, 1.52, 2.86, .75, 2.45), pane(m, f, 1.5, 2.88, 5.17, 7.12)])
    for a, b in ((.08, .74), (BAY - .74, BAY - .08)):
        strip(m, f, a, b)
    foot(m, f, 0, BAY, (1, 1), True)
    belt(m, f, 0, BAY)
    for g, a, b in ((side, WEST - .92, WEST - .08), (inner, .08, .86)):
        brick(m, g, 0, g.length)
        strip(m, g, a, b)
        foot(m, g, 0, g.length, (0, 0), g is side)
        belt(m, g, 0, g.length)
        cornice(m, g, 0, g.length, (0, 0))
    capital(m, f, 0, .87)
    capital(m, f, BAY - .87, BAY)
    capital(m, side, WEST - .95, WEST)
    cornice(m, f, 0, BAY)
    attic(m, f, 0, BAY)
    pipe(m, side, WEST - 1.0, 8.9, -1.75)


def right_bay(m, plan):
    f = plan.wall((BAY2, OUT), (LONG, OUT))
    inner, side = plan.wall((BAY2, -MID), (BAY2, OUT)), plan.wall((LONG, OUT), (LONG, -EAST))
    brick(m, f, 0, f.length, [pane(m, f, 1.23, 2.59, .75, 2.45), pane(m, f, 1.21, 2.61, 5.17, 7.12)])
    foot(m, f, 0, f.length, (1, 1), True)
    belt(m, f, 0, f.length)
    for g in (inner, side):
        brick(m, g, 0, g.length)
        foot(m, g, 0, g.length, (0, 0), g is side)
        belt(m, g, 0, g.length)
        cornice(m, g, 0, g.length, (0, 0))
    capital(m, f, 0, .8)
    capital(m, f, f.length - .8, f.length)
    cornice(m, f, 0, f.length)
    attic(m, f, 0, f.length)


def recess(m, plan):
    """Between the bays: the door and the window under an arch in the deepest wall, right of them a wall one step
    forward with a strip of broken stone."""
    f, cheek = plan.wall((BAY, -SET), (STEP, -SET)), plan.wall((STEP, -SET), (STEP, -MID))
    g = plan.wall((STEP, -MID), (BAY2, -MID))
    a, b = (s - BAY for s in DOORWAY)
    c = (a + b) / 2
    openings = [f.hole(a, b, SILL, 2.36, back=DOOR, deep=.3) if m.full else None, fan_light(m, f, c, 0),
                pane(m, f, c - .6, c + .6, 5.17, 7.12)]
    brick(m, f, 0, f.length, openings, low=SILL - 1)
    foot(m, f, 0, a)
    foot(m, f, b, f.length)
    brick(m, cheek, 0, cheek.length)
    brick(m, g, 0, g.length)
    strip(m, g, .25, .72)
    foot(m, cheek, 0, cheek.length)
    foot(m, g, 0, g.length, (1, 0), True)
    for w, ends in ((f, (0, 0)), (cheek, (0, 0)), (g, (1, 0))):
        belt(m, w, 0, w.length)
        cornice(m, w, 0, w.length, ends)
    f.block(m, BRICK, 0, f.length + .2, 8.74, 9.3, -.4, 0)
    g.block(m, BRICK, 0, g.length, 8.74, 9.3, -.46, 0)
    f.block(m, CAP, 0, f.length + .2, 9.3, 9.35, -.46, .07)
    g.block(m, CAP, -.07, g.length, 9.3, 9.35, -.5, .07)
    door(m, f, a, b)
    steps(m, plan)


def door(m, f, a, b):
    """One steel leaf, two brown boards in pale frames over it, reveals of brick."""
    if not m.full:
        f.block(m, DOOR, a, b, SILL, 1.13, -.05, .06)
        f.block(m, SIGN, a, b, 1.13, 2.36, -.05, .06)
        return
    for s0, s1 in ((a, a + .015), (b - .015, b)):
        f.block(m, BRICK, s0, s1, 0, 2.345, -.28, -.004)
        f.block(m, BLUE, s0, s1, SILL, -.005, -.28, .048)
    f.block(m, BRICK, a, b, 2.345, 2.36, -.28, -.004)
    a, b = a + .015, b - .015
    f.block(m, DOOR, a, b, SILL, 1.13, -.29, -.2)
    for s0, s1 in ((a, a + .07), (b - .07, b)):
        f.block(m, shade(DOOR, 1.3), s0, s1, SILL, 1.13, -.2, -.15)
    for y0, y1 in ((-1.0, -.25), (-.1, .95)):
        f.block(m, shade(DOOR, 1.2), a + .2, b - .2, y0, y1, -.2, -.185)
    f.block(m, 'metal_painted__9a8a55', a + .68, a + .74, -.25, -.05, -.19, -.15)
    m.beam('metal_painted__9a8a55', f.p(a + .7, -.12, -.14), f.p(a + .84, -.12, -.14), .025)
    for y0, y1 in ((1.16, 1.58), (1.64, 2.34)):
        f.block(m, WHITE, a + .02, b - .02, y0, y1, -.29, -.1)
        f.block(m, SIGN, a + .06, b - .06, y0 + .04, y1 - .04, -.12, -.088)
    f.block(m, 'plaster_worn__a5a39c', c_mid(a, b) - .1, c_mid(a, b) + .1, 2.5, 2.64, -.02, .16)


def c_mid(a, b):
    return (a + b) / 2


def steps(m, plan):
    """Three concrete steps, their fronts whitewashed, the uppermost runs back to the door."""
    f = plan.front
    rows = ((-1.3, BAY + .06, 6.6, -.1), (-1.47, BAY + .06, 6.95, .28), (-1.64, BAY + .06, 7.3, .66))
    for y, a, b, out in rows:
        f.block(m, CONCRETE, a, b, -2.6, y, -SET + .02, out)
        if m.full:
            f.block(m, WHITE, a + .01, b - .01, y - .13, y - .04, out - .02, out + .012)
    middle = sum(DOORWAY) / 2
    m.deck(.75, (*f.at(middle, -SET), ZERO - 1.3), (*f.at(middle, -.1), ZERO - 1.3))
    m.deck(.75, (*f.at(middle, -.1), ZERO - 1.3), (*f.at(middle, .75), ZERO - 1.72))


def sides(m, plan):
    """The wings beside the bays and the three sides behind them; the left one as photographed, the others after it."""
    front_l = plan.wall((-SIDE, -WEST), (0, -WEST))
    north = plan.wall((-SIDE, -DEEP), (-SIDE, -WEST))
    front_r = plan.wall((LONG, -EAST), (LONG + SIDE, -EAST))
    south = plan.wall((LONG + SIDE, -EAST), (LONG + SIDE, -DEEP))
    back = plan.wall((LONG + SIDE, -DEEP), (-SIDE, -DEEP))
    for g, ends in ((front_l, (1, 0)), (front_r, (0, 1))):
        brick(m, g, 0, g.length)
        foot(m, g, 0, g.length, ends, True)
        belt(m, g, 0, g.length, teeth=True)
        eaves(m, g, 0, g.length, ends)
    strip(m, front_r, .5, 1.5, top=7.9)
    at = lambda o: DEEP - o
    low = [pane(m, north, at(5.65), at(4.76), .95, 3.38, leaves=1), niche(m, north, at(6.88), at(6.16), .95, 3.4),
           pane(m, north, at(8.32), at(7.45), .95, 3.4, leaves=1)]
    high = [pane(m, north, at(a), at(b), 5.4, 7.42, leaves=1) for a, b in ((5.47, 4.58), (6.84, 6.0), (8.2, 7.34))]
    brick(m, north, 0, north.length, low + high)
    rows = [(s, 1.0) for s in (2.6, 5.3, 8.0)]
    brick(m, south, 0, south.length, [pane(m, south, s - .45, s + .45, y, y + h, leaves=1) for s, _ in rows
                                      for y, h in ((.95, 2.45), (5.4, 2.02))])
    axes = (2.0, 5.4, 8.8, 12.9)
    brick(m, back, 0, back.length, [pane(m, back, s - .6, s + .6, y, y + 1.8) for s in axes for y in (.75, 5.2)])
    for g in (north, south, back):
        foot(m, g, 0, g.length)
        belt(m, g, 0, g.length)
        eaves(m, g, 0, g.length, (1, 1) if g is back else (0, 0))
    south.block(m, SIGN, 1.75, 2.9, -2, -.53, 0, .16)       # a brown hatch to the cellar, photograph 01
    if m.full:
        gas(m, front_l, north, plan)


def gas(m, wing, north, plan):
    """The yellow gas pipe: along the side, round both corners, down at the bay."""
    f = plan.front
    north.tube(m, GAS, [(4.0, -.2, .1), (4.0, .84, .1), (north.length + .1, .84, .1)], .04)
    f.tube(m, GAS, [(-SIDE - .1, .84, -WEST + .1), (-.1, .84, -WEST + .1), (-.1, .9, .1), (.72, .9, .1), (.8, .8, .1),
                    (.8, -1.75, .1)], .045)
    f.block(m, GAS, .73, .87, -1.95, -1.5, .055, .19)


def roofs(m, plan):
    """A low hipped roof over the body, an almost flat one behind the attics."""
    f = plan.front
    s0, s1, o0, o1, y = -SIDE - .17, LONG + SIDE + .17, -WEST + .16, -DEEP - .17, TOP + .01
    half = (o0 - o1) / 2
    rise = half * .25
    p = lambda s, o, h=0.0: f.p(s, y + h, o)
    a, b = p(s0 + half, o0 - half, rise), p(s1 - half, o0 - half, rise)
    for ring in ([p(s0, o0), p(s1, o0), b, a], [p(s1, o1), p(s0, o1), a, b], [p(s0, o1), p(s0, o0), a],
                 [p(s1, o0), p(s1, o1), b]):
        m.face(TIN, ring, UP)
    middle = (s1 - .15) / 2
    left = [(-.14, -6), (-.14, -.3), (BAY - .1, -.3), (BAY - .1, -SET - .3), (STEP + .1, -SET - .3),
            (STEP + .1, -MID - .3), (middle, -MID - .3), (middle, -6)]
    right = [(middle, -6), (middle, -MID - .3), (BAY2 + .1, -MID - .3), (BAY2 + .1, OUT - .3), (LONG + .1, OUT - .3),
             (LONG + .1, -EAST + .16), (s1, -EAST + .16), (s1, -6)]
    d, zero = f.f.d, f.at(0)
    along = lambda x, z: (x - zero[0]) * d[0] + (z - zero[1]) * d[1]
    m.lid(TIN, [f.at(*q) for q in left], lambda x, z: ZERO + y + .02 + .08 * (along(x, z) + .14))
    m.lid(TIN, [f.at(*q) for q in right], lambda x,
          z: ZERO + y + .02 + .08 * (s1 - along(x, z)) * (middle + .14) / (s1 - middle))
    side = plan.wall((0, -WEST), (0, 0))
    side.block(m, CAP, 0, WEST - .4, 8.74, 8.83, -.1, .15)
    plan.wall((LONG, OUT), (LONG, -EAST)).block(m, CAP, .36, OUT + EAST, 8.74, 8.93, -.1, .15)
    # the parapets of the inner cheeks run into the attics of the bays
    for a, b, deep, front in ((BAY - .2, BAY, SET + .4, -.36), (BAY2, BAY2 + .2, MID + .46, OUT - .36)):
        f.block(m, BRICK, a, b, 8.74, 9.3, -deep, front)
        f.block(m, CAP, a - .06, b + .06, 9.3, 9.35, -deep - .04, front)


def build(m, grade):
    plan = Plan()
    left_bay(m, plan)
    right_bay(m, plan)
    recess(m, plan)
    sides(m, plan)
    roofs(m, plan)
    yard(m, plan.front, grade)
    f = plan.front
    mesh_gate(m, f, LONG + .16, LONG + 2.3, -1.75, .1, .16)
    mesh_gate(m, f, LONG + 2.36, LONG + 4.4, -1.75, .1, .16)
    line = ((-SIDE, -DEEP), (-SIDE, -WEST), (0, -WEST), (0, 0), (BAY, 0), (BAY, -SET), (STEP, -SET), (STEP, -MID),
            (BAY2, -MID), (BAY2, OUT), (LONG, OUT),
            (LONG, -EAST), (LONG + SIDE, -EAST), (LONG + SIDE, -DEEP), (-SIDE, -DEEP))
    for a, b in zip(line, line[1:]):
        w = plan.wall(a, b)
        w.solid(m, 0, w.length, -3, 8)
    keep_clear(m, grade, [f.at(*q) for q in ((-10, .4), (14, .4), (14, 9.2), (-10, 9.2))])


SIGHTS = {'shevchenka-63': Sight('Будинок на вулиці Шевченка, 63', WAY, build, (WAY,), 30)}
