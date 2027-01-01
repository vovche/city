"""The public building on Hunska street 9, OpenStreetMap way 346914978. State of May 2016.

Photographs a-hun-9/00 (2015) and 01 (2016) were fitted together with a camera each on the mapped 29 m of the front and 19.4 m
of the side: 191 points come out within two pixels. Two storeys, terracotta below, yellow above, white pilasters, frames and
strings, pale painted stone plinth. Front: two end bays 6.5 m wide with two axes, .85 m before the middle; two axes on either
side of a shallow projection with the door, whose own windows lie between the storeys; yellow sunk panels under the lower
windows, wrought grilles; tin eaves 7.9 m over the plinth. Bays carry an attic with a gable of a stepped pointed arch, the middle
a white attic with a red panel of scrolls and red slots. Porch: two marbled columns, a slab, two pedestals with pyramid lids,
two lanterns. Western side: six axes on both floors, two white pipes. The street rises half a metre along the front.
The porch stands .2 m east of the middle of the pilasters; its slab reaches .3 m beyond the beams.
The sign, the plaque, the flag, the street number and the air conditioners are left out.
guess: the eastern side repeats the western, the back with its court is plain with the same rhythm; the low hipped roof, the
back of the attics, the leaves of the door (black in both photographs).
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from boys_gymnasium_kit import band, guard
from hunska_9_parts import (BLIND, GLASS, LOW, PLINTH, TERRA, TIN, WHITE, YELLOW, flank_capital, pilaster, window)
from hunska_9_porch import DOOR, pavement, porch
from hunska_9_top import attics
from old_roofs import Roof
from shevchenka_17_kit import Wall
from sight_kit import UP, Sight, walls

WAY = 346914978
Y = 74.8                                                    # zero of all heights: the top of the plinth
BAY, STEP, SHALLOW = 6.46, .85, .66                         # width of an end bay; how far the middle and its projection lie back
RISE0, RISE1 = 12.36, 16.68                                 # the projection in the middle
AXES, INNER = (1.96, 4.54), (8.27, 10.61)                   # windows of a bay and between bay and projection, from the west
SIDE = (2.49, 5.3, 8.15, 11.71, 14.32, 17.12)               # windows of the sides, from the street
WINDOW = (13.96, 15.08)                                     # the opening of the two windows over the door
FLOOR, TOP = 4.05, 7.9
BELT = [(0, 3.86), (.04, 3.88), (.06, 3.95), (.14, 3.99), (.16, 4.05), (.24, 4.08), (.24, 4.14)]
STRING = [(0, 0), (.05, .02), (.07, .08), (.13, .12), (.13, .17), (0, .19)]
CORNICE = [(0, 7.4), (.04, 7.42), (.06, 7.49), (.14, 7.53), (.16, 7.6), (.22, 7.66), (.24, 7.73), (.3, 7.78), (.3, 7.83)]


def corner(x, z):
    """The mapped corner next to a point."""
    return min(walls(WAY), key=lambda p: math.dist(p, (x, z)))


def outline(f, gap):
    """The outer wall as a ring from the south-western corner; the 6th side is `gap`, a piece of the middle."""
    end = f.length
    front = [(0, 0), (BAY, 0), (BAY, -STEP), (RISE0, -STEP), (RISE0, -SHALLOW), (gap[0], -SHALLOW), (gap[1], -SHALLOW),
             (RISE1, -SHALLOW), (RISE1, -STEP), (end - BAY, -STEP), (end - BAY, 0)]
    back = [(801.69, 177.31), (794.18, 176.84), (793.93, 180.97), (780.02, 180.11), (780.29, 175.76), (772.72, 175.29)]
    return [f.at(*p) for p in front] + [corner(800.51, 196.42)] + [corner(*p) for p in back]


def bands(m, f):
    """Plinth, strings, belt and cornice all round the house."""
    up = lambda rows, by=0.0: [(o, Y + y + by) for o, y in rows]
    thin = (lambda rows: rows) if m.full else (lambda rows: [rows[0], rows[-1]])
    over = (WINDOW[0] - .15, WINDOW[1] + .15)
    band(m, PLINTH, outline(f, (DOOR[0] - .1, DOOR[1] + .1)), up([(0, f.foot), (.12, f.foot + .01), (.12, -.02), (0, 0)]), (5,))
    band(m, WHITE, outline(f, over), up(thin(BELT) + [(0, 4.16)]), (5,))
    band(m, TIN, outline(f, (over[0] - .02, over[1] + .02)), up([(0, 4.13), (.27, 4.141), (.27, 4.165), (0, 4.22)]), (5,))
    if m.full:
        band(m, WHITE, outline(f, over), up(STRING, 3.36))
        band(m, WHITE, outline(f, over), up(STRING, 7.11), (5,))
    ring = outline(f, over)
    band(m, WHITE, ring, up(thin(CORNICE)))
    band(m, TIN, ring, up([(.3, 7.83), (.34, 7.835), (.34, 7.88), (-.12, 7.97)]))


def storeys(m, w, lower=(), upper=(), panels=(), grille=True, o=0.0, span=None, deep=.3):
    """One face of the house with the windows of both floors; `panels`: axes of the yellow panels under them."""
    s0, s1 = span or (0, w.length)
    low = [window(m, w, s, 1.05, 3.03, o, grille=grille, deep=deep) for s in lower]
    high = [window(m, w, s, 4.87, 6.84, o, shelf=.15, deep=deep, glass=BLIND if (k + round(w.length)) % 4 == 3 else GLASS)
            for k, s in enumerate(upper)]
    sunk = [w.hole(s, .3, 1.1, .32, back=YELLOW, deep=.07) for s in panels]
    for mat, y0, y1, holes, edge in ((TERRA, -.1, LOW, sunk, None), (TERRA, LOW, FLOOR, low, WHITE),
                                     (YELLOW, FLOOR, TOP, high, WHITE)):
        face(m, w, mat, s0, s1, y0, y1, holes, o, edge)


def face(m, w, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=None):
    """A plastered piece of a wall."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, w.at(s0, o), w.at(s1, o), Y + y0, Y + y1, holes, edge=edge)


def projection(m, f):
    """The middle with the door and its two windows between the storeys."""
    o, c = -SHALLOW, sum(WINDOW) / 2
    door = [f.hole(sum(DOOR) / 2, -.38, DOOR[1] - DOOR[0], 2.6, back='wood_planks__33211b', deep=.16)]
    face(m, f, TERRA, RISE0, RISE1, f.foot, 3.65, door, o)
    lower = window(m, f, c, 3.71, 5.13, o, shelf=0, level=0)
    face(m, f, TERRA, RISE0, WINDOW[0] - .05, 3.65, FLOOR, (), o)
    face(m, f, TERRA, WINDOW[1] + .05, RISE1, 3.65, FLOOR, (), o)
    face(m, f, YELLOW, RISE0, WINDOW[0] - .05, FLOOR, 5.5, (), o)
    face(m, f, YELLOW, WINDOW[1] + .05, RISE1, FLOOR, 5.5, (), o)
    face(m, f, YELLOW, WINDOW[0] - .05, WINDOW[1] + .05, 3.65, 5.5, [lower], o, WHITE)
    upper = window(m, f, c, 6.1, 7.26, o, shelf=0, level=0)
    face(m, f, YELLOW, RISE0, RISE1, 5.5, TOP, [upper], o, WHITE)


def front(m, f):
    """Hunska street: the bays, the walls between, the projection, all pilasters."""
    end = f.length
    for k, (s0, s1) in enumerate(((0, BAY), (end - BAY, end))):
        axes = AXES if k == 0 else tuple(end - s for s in reversed(AXES))
        storeys(m, f, axes, axes, axes, span=(s0, s1))
        side = Wall(f.at(BAY, 0), f.at(BAY, -STEP), Y, f.foot) if k == 0 else Wall(f.at(s0, -STEP), f.at(s0, 0), Y, f.foot)
        storeys(m, side)
    for s0, s1, axes in ((BAY, RISE0, INNER), (RISE1, end - BAY, tuple(end - s for s in reversed(INNER)))):
        storeys(m, f, axes, axes, axes, o=-STEP, span=(s0, s1))
    for a, b in (((RISE0, -STEP), (RISE0, -SHALLOW)), ((RISE1, -SHALLOW), (RISE1, -STEP))):
        storeys(m, Wall(f.at(*a), f.at(*b), Y, f.foot))
    projection(m, f)
    for y0, y1 in ((0, 3.38), (4.17, 7.13)):
        pilaster(m, f, 0, .5, y0, y1, 0, -1)
        pilaster(m, f, BAY - .54, BAY - .02, y0, y1)
        pilaster(m, f, end - BAY + .02, end - BAY + .54, y0, y1)
        pilaster(m, f, end - .5, end, y0, y1, 0, 1)
        pilaster(m, f, RISE0 + .02, RISE0 + .54, y0, y1, -SHALLOW)
        pilaster(m, f, RISE1 - .54, RISE1 - .02, y0, y1, -SHALLOW)


def sides(m, f):
    """The western side as photographed, the eastern one like it, the court behind plainer."""
    ring = [Wall(a, b, Y, f.foot) for a, b in zip(outline(f, DOOR)[11:], outline(f, DOOR)[12:] + [f.at(0)])]
    east, west = ring[0], ring[-1]
    storeys(m, east, SIDE, SIDE, deep=.17)
    axes = tuple(west.length - s for s in reversed(SIDE))
    storeys(m, west, axes, axes, deep=.17)
    for w, axes in zip(ring[1:-1], ((2.2, 5.4), (2.1,), (1.6, 4.3, 6.97, 9.64, 12.3), (2.1,), (2.2, 5.4))):
        storeys(m, w, axes, axes, grille=False, deep=.17)
    for y in (3.38, 7.13):
        flank_capital(m, west, west.length - .12, y)
        flank_capital(m, east, .12, y)
    for w, places in ((west, (.75, west.length - 1.2)), (east, (1.2, east.length - .75))):
        for s in places:
            downpipe(m, w, s)
    for s in (BAY + .3, f.length - BAY - .3):
        downpipe(m, f, s, -STEP)


def downpipe(m, w, s, o=0.0):
    """A white rain pipe with a hopper at the eaves, bent round the belt."""
    if not m.full:
        return
    points = [(7.72, .5), (7.4, .42), (6.95, .13), (4.55, .13), (4.3, .34), (4.0, .34), (3.72, .2), (-.05, .2), (-.35, .2),
              (w.foot + .95, .2)]
    for (y0, o0), (y1, o1) in zip(points, points[1:]):
        m.beam(WHITE, w.p(s, y0, o + o0), w.p(s, y1, o + o1), .11)
    w.block(m, WHITE, s - .13, s + .13, 7.66, 7.86, o + .4, o + .62)


def roof(m, f):
    """guess: low tin slopes behind the eaves, never seen from the street."""
    ring = outline(f, DOOR)
    m.lid(TIN, ring, Y + 7.95)
    pitch = [(0, 0), (30, 6.6)]
    deep = f.length - 2 * STEP
    main = Roof([f.at(STEP, -1.4), f.at(STEP + deep, -1.4), f.at(STEP + deep, -14.5), f.at(STEP, -14.5)], pitch)
    west = Roof([f.at(STEP + .1, -8), f.at(6.8, -8), f.at(6.8, -18.6), f.at(STEP + .1, -18.6)], pitch)
    east = Roof([f.at(f.length - 6.8, -8), f.at(f.length - STEP - .1, -8), f.at(f.length - STEP - .1, -18.6),
                 f.at(f.length - 6.8, -18.6)], pitch)
    for part in (main, west, east):
        for _, points in part.faces():
            m.face(TIN, [(x, Y + 7.99 + h, z) for x, h, z in points], UP)


def build(m, grade):
    f = Wall(corner(771.52, 194.65), corner(800.51, 196.42), Y, 0)
    f.foot = min(grade(*p) for p in walls(WAY)) - .9 - Y
    front(m, f)
    sides(m, f)
    bands(m, f)
    roof(m, f)
    attics(m, f, BAY, SHALLOW)
    porch(m, f, -SHALLOW)
    pavement(m, f, grade)
    guard(m, [p for k, p in enumerate(outline(f, DOOR)) if k not in (5, 6)], Y + f.foot, Y + 9)


SIGHTS = {'hunska-9': Sight('Будинок на вулиці Гунській, 9', WAY, build, replaces=(WAY,), reach=40)}
