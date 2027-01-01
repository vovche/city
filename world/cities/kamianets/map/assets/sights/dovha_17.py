"""The house Dovha street 17 with the stone gateway to number 19, OpenStreetMap way 274565435.

Photographs: a-dov-17/00 (2007), 01 (2009), 02 (2023), 03 (2016), a-dov-19/00, 01. Two storeys of pale ochre plaster, white fluted
pilasters, broken gables over the upper windows, half shells over the lower ones, a carved double door, a small iron balcony, a
mansard of old tin with a carved cornice and tiles. Colours are those of 2023 (02). Three cameras were fitted together on the
mapped front of 11.38 m; zero is the pavement at the southern corner, the ground climbs 1.0 m to the northern one.
The southern wall has one window near the street (17/01, 19/01) and the string course of the front.
guess: the rest of the southern wall, the wall to the yard, the northern wall behind the neighbour.
Left out: the plaque, signs, wires, the camera, the lamp post.
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_17_front import CORNICE, STRING, front
from dovha_17_gate import gateway, paving, yard_gate
from dovha_17_parts import BASE, GUTTER, IRON, OCHRE, WHITE, Wall, gutter, ivy, sash, scroll, shade, strip
from dovha_17_roof import mansard
from sight_kit import Sight, leaves, outline

WAY = 274565435
Y = 43.86
SW, NW, NE, SE = outline(WAY)
CORNER_19 = outline(274565493)[0]
YARD_19 = outline(274565493)[5]


def side_trim(m, f, a, b, y0, y1):
    for s0, s1 in ((a - .14, a), (b, b + .14)):
        f.block(m, WHITE, s0, s1, y0, y1, -.002, .05)
    f.block(m, WHITE, a - .14, b + .14, y1, y1 + .14, -.002, .05)
    f.block(m, WHITE, (a + b) / 2 - .1, (a + b) / 2 + .1, y1 + .01, y1 + .27, -.05, .09)
    f.block(m, WHITE, a - .2, b + .2, y0 - .1, y0 - .004, -.002, .1)


def plain_wall(m, f, upper, lower, door=None, last=1):
    """A side without carving: the string course, the cornice, framed windows. `last`: the mouldings run round its right end."""
    boxes = [(c - .62, c + .62, 4.6, 6.6) for c in upper]
    small = [(c - .5, c + .5, 1.5, 3.0) for c in lower]
    holes = [sash(m, f, box, 2, 0, 5.95) for box in boxes] + [sash(m, f, box, 1, 0, 2.5) for box in small]
    if door:
        holes.append(sash(m, f, (door - .55, door + .55, -.35, 2.2), 3, 0, 1.7))
    f.panel(m, OCHRE, 0, f.length, -4.5, 8.1, holes, WHITE)
    for a, b, y0, y1 in boxes:
        side_trim(m, f, a, b, y0, y1)
    f.moulding(m, WHITE, STRING, 0, f.length, (1, last))
    f.moulding(m, WHITE, [(0, 7.62), (.05, 7.63), (.05, 7.72), (.1, 7.76), (.1, 7.82), (0, 7.85)], 0, f.length, (1, last))
    f.moulding(m, WHITE, CORNICE, 0, f.length, (1, last))


def pipes(m, f, grade):
    """The green rainwater pipe of 2007-2016 with its big funnel, at the northern end of the front."""
    s, green = -.12, 'metal_painted__2f5a34'
    x, z = f.at(s, .25)
    low = grade(x, z) - f.y
    f.tube(m, green, [(s, low + .25, .3), (s, 5.9, .3), (s - .15, 6.5, .75)], .13)
    f.tube(m, green, [(s, low + .28, .3), (s, low + .1, .5)], .13)
    f.block(m, green, s - .32, s + .02, 6.45, 6.85, .6, .95)
    gutter(m, f, -.1, f.length + .68, 8.26, .7)


def build(m, grade):
    west, south, east, north = (Wall(a, b, Y) for a, b in ((NW, SW), (SW, SE), (SE, NE), (NE, NW)))
    front(m, west)
    plain_wall(m, south, (2.09, 6.3, 10.6, 14.9), (6.3, 10.6), 14.9)
    plain_wall(m, east, (2.0, 5.7, 9.4), (2.0, 5.7, 9.4), last=0)
    north.panel(m, 'plaster_worn__a8a196', 0, north.length, -4.5, 8.1)
    south.block(m, BASE, -.05, south.length + .04, -4.5, .55, -.05, .05)
    mansard(m, west, south.length)
    gate = Wall(SW, CORNER_19, Y)
    gateway(m, gate, grade)
    yard_gate(m, YARD_19, SE, grade)
    paving(m, gate, grade, 14.5)
    for f in (west, south, east, north):
        f.solid(m, 0, f.length, -4.5, 8)
    if not m.full:
        return
    pipes(m, west, grade)
    for k in (-1, 1):                                       # a forged scroll on the southern wall (17/00, 01)
        for q in (-1, 1):
            scroll(m, south, .5 + .07 * k, 3.45 + .2 * q, .065, -k * q, 1.57 - 1.57 * k * q, .06, .02)
    strip(m, south, [(.5, 3.25), (.5, 3.65)], .025, .06)
    ivy(m, west, -.35, .35, .7, 4.0, .12, 620, 3, .13)              # the creeper round the pipe in 2016
    for s, r in ((5.2, .3), (-.2, .35)):
        x, z = west.at(s, .25)
        leaves(m, (x, z), grade(x, z) - .04, r, r * 1.7, 'plain__55752f')


SIGHTS = {'dovha-17': Sight('Будинок і кам\'яна брама на Довгій, 17', WAY, build, replaces=(WAY,), reach=45)}
