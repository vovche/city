"""The two-storey house on Hunska street 10, OpenStreetMap way 348004716. State of May 2015.

One photograph, a-hun-10/00, taken from the north-west. A camera was fitted to the mapped 16.91 by 12.85 m: 80
points of the walls come out within three pixels, the far end of the cornice within nine. Storeys: sills .84 and
5.15 m, heads 3.1 and 7.4 m over the plinth, eaves 8.95 m.
Front to the north: pinkish beige glazed facing tiles like small bricks (not plaster), four flat pilasters of broken
tiles with dark joints, arches over the end bays, level but for their shoulders, rhombic tiles between the storeys,
a white cornice. In the
middle three axes, the middle one upstairs a door to the balcony with bellied iron; at both ends upstairs a window
in three parts, below it another one with a slanting sill in the west and a white glazed double door in the east.
White scale grilles downstairs.
The foot is of rough red-brown blocks, 1.15 m high at the western corner and .25 m at the eastern one. Western side:
the same tiles, a grey block foot, on both floors a blind panel, a window, a blind panel; grey pipes at the corners.
Before the front a narrow strip of paving, then a lawn in a red-brown kerb.
The ground is levelled along the western side and behind by a pad: there the photograph shows the foot .75 m high.
guess: the eastern side repeats the western one; the back is plain with five axes; the shape of the low hipped roof
(the photograph shows its red-brown edge alone); the eastern side light of the door; the ends of the lawn.
Left out: the blue board, the street number, wires, the paper on the door, the fences of the neighbours.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from hunska_10_front import CORNICE, TOP, street_front
from hunska_10_parts import (BRICK, GREY, JOINT, REVEAL, STONES, WHITE, ZINC, Wall, mosaic, skin, window)
from hunska_10_yard import yard
from sight_kit import DOWN, UP, Hole, Sight, shade, walls

WAY = 348004716
Y = 71.6                                                    # zero of all heights: the top of the plinth
FOOT = -2.2
SIDE = -.04                                                 # the tiles of the sides behind the mapped line
RETURN = .73                                                # broken tiles run round the corner of the front so far
BLIND, OPEN = (2.76, 3.97, 10.14, 11.3), (7.17, 8.29)       # on the sides, metres from the street corner
TIN = 'roof_tin__6e3f38'


def side(m, f, near):
    """A side wall; `near` turns metres from the street corner into places on it."""
    storeys = (.82, 3.1), (5.17, 7.4)
    fields = (0, 5.5, BLIND[:2]), (5.5, 9.2, None), (9.2, f.length, BLIND[2:])
    for a, b, blind in fields:
        c, d = sorted(map(near, blind or OPEN))
        if blind:
            holes = [Hole((c + d) / 2, f.y + y0, d - c, y1 - y0, back=shade(BRICK, .97), deep=.1)
                     for y0, y1 in storeys if m.full]
        else:
            holes = [window(m, f, c, d, *y, SIDE, .2, .8) for y in storeys]
        edge = shade(BRICK, .82) if blind else REVEAL
        skin(m, f, BRICK, *sorted((near(a), near(b))), FOOT, TOP + .1, SIDE, holes, edge)
    a, b = sorted((near(.02), near(RETURN)))
    f.block(m, JOINT if m.full else STONES[1], a, b, 0, TOP + .1, -.1, -.02)
    a, b = sorted((near(.08), near(RETURN)))
    mosaic(m, f, a, b, 0, TOP, 0)
    foot(m, f)


def foot(m, f):
    f.block(m, GREY, -.02, f.length + .02, FOOT, -.01, -.2, .02)


def back_wall(m, f):
    """guess: five plain axes."""
    holes = [window(m, f, c - .6, c + .6, y0, y1, SIDE, .2, .8)
             for c in (f.length * (k + .5) / 5 for k in range(5)) for y0, y1 in ((.84, 3.1), (5.15, 7.4))]
    skin(m, f, BRICK, 0, f.length, FOOT, TOP + .1, SIDE, holes, REVEAL)
    foot(m, f)


def roof(m, f, deep):
    """A low hipped roof of painted tin with a thin edge."""
    e, y, rise = .52, 8.97, 1.1
    a, b, c, d = ((-e, e), (f.length + e, e), (f.length + e, -deep - e), (-e, -deep - e))
    half = deep / 2 + e
    r0, r1 = (-e + half, -deep / 2), (f.length + e - half, -deep / 2)
    eaves = [f.p(s, y, o) for s, o in (a, b, c, d)]
    r0, r1 = (f.p(s, y + rise, o) for s, o in (r0, r1))
    for pts in ([eaves[0], eaves[1], r1, r0], [eaves[1], eaves[2], r1], [eaves[2], eaves[3], r0, r1],
                [eaves[3], eaves[0], r0]):
        m.face(TIN, pts, UP)
    low = [(x, h - .05, z) for x, h, z in eaves]
    m.face(TIN, low, DOWN)
    mid = [sum(p[k] for p in eaves) / 4 for k in (0, 2)]
    for i in range(4):
        p, q = eaves[i], eaves[(i + 1) % 4]
        m.face(TIN, [low[i], low[(i + 1) % 4], q, p], ((p[0] + q[0]) / 2 - mid[0], 0, (p[2] + q[2]) / 2 - mid[1]))
    if m.full:
        m.beam(TIN, r0, r1, .09)
        for i, r in enumerate((r0, r1, r1, r0)):
            m.beam(TIN, eaves[i], r, .07)


def pipe(m, f, s, low, o=.13):
    """A rainwater pipe with a funnel under the eaves and a spout."""
    f.tube(m, ZINC, [(s, 8.85, .56), (s, 8.55, .56), (s, 8.15, o), (s, low + .12, o), (s, low, o + .16)], .11)
    f.block(m, ZINC, s - .11, s + .11, 8.72, 8.93, .46, .68)
    for y in (max(1.6, low + .3), 3.7, 5.8, 7.7):
        f.block(m, ZINC, s - .08, s + .08, y, y + .03, SIDE, o + .07)


def build(m, grade):
    ring = walls(WAY)
    k = ring.index(min(ring, key=lambda p: math.dist(p, (635.09, 204.68))))
    ne, nw, sw, se = ring[k:] + ring[:k]
    front, west, back, east = (Wall(a, b, Y) for a, b in ((ne, nw), (nw, sw), (sw, se), (se, ne)))
    street_front(m, front, FOOT)
    side(m, west, lambda d: d)
    side(m, east, lambda d: east.length - d)
    back_wall(m, back)
    for f in (west, back, east):
        f.moulding(m, WHITE, CORNICE, 0, f.length, (1, 1))
    roof(m, front, west.length)
    if m.full:
        pipe(m, west, .5, .95)
        pipe(m, west, west.length - .14, 1.7)
        pipe(m, east, east.length - .5, .95)
        pipe(m, east, .14, 1.7)
    yard(m, front, grade)
    for f in (front, west, back, east):
        f.solid(m, 0, f.length, FOOT, 9)


SIGHTS = {'hunska-10': Sight('Будинок на вулиці Гунській, 10', WAY, build, (WAY,), reach=40)}
