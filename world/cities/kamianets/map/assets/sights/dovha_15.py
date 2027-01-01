"""The ruin Dovha street 15 (15-15a), OpenStreetMap way 274565448, with its yard, gate and the wing 15a beside number 17.

Photographs: a-dov-15/02 and 03 (2010) show the street front with four windows, the southern side with a portico of two columns, a
makeshift roof of corrugated slates on beams, the rusty gate; 00 (2014) and 01 (2016) the rooms: bare rubble, a wall with a jagged
gap, beams, slates on rafters. The camera of 02 was fitted to the mapped sides of 11.85 and 18.65 m. The state is that of 2010.
The roof falls to the south: at the northern end of the front the gap under it is twice as high and closed with grey sheets (02).
guess: the northern and the eastern wall, the plan of the inner walls, the floor, the steps of the portico.
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_15_parts import (BEAM, BRICK, CONCRETE, ORANGE, PALE, PLASTER, SLAB, THICK, bars, column, frame, lean_roof, scar,
                            slabs, thick_wall)
from dovha_15_yard import eastern_walls, return_wall, street_wall, weeds, wing
from dovha_17_parts import RUBBLE, RUBBLE_PALE, Wall, chance, opening, shade
from sight_kit import Sight, flight, outline

WAY = 274565448
Y = 45.2
NW, NE, SE, SW = outline(WAY)
HOUSE_17 = Wall(*(outline(274565435)[k] for k in (1, 0)), 43.86)
WINDOWS = (2.25, 4.7, 7.3, 9.75)
LOW, FLOOR, TOP = -3.0, .85, 5.35
PORTICO = (7.2, 13.4)


def street(m, f):
    """Four windows with bars, the third filled; scraps of three coats of plaster over rubble."""
    boxes = [(c - .5, c + .5, 2.05, 4.05) for c in WINDOWS]
    thick_wall(m, f, PLASTER, 0, f.length, LOW, TOP, boxes)
    a, b, y0, y1 = boxes[2]
    f.block(m, ORANGE, a, b, y0, y1, -.4, -.14)
    for k, box in enumerate(boxes):
        frame(m, f, *box)
        if k != 2:
            bars(m, f, *box)
    f.block(m, shade(PLASTER, .84), -.03, f.length - 1.9, LOW, 1.6, -.05, .06)
    f.block(m, RUBBLE, f.length - 1.9, f.length + .02, LOW, 1.62, -.05, .05)
    for mat, s, y, w, h in ((ORANGE, .7, 3.4, .5, 2.6), (ORANGE, 11.3, 3.4, .5, 3.0), (PALE, 10.8, 4.2, .6, 1.2),
                            (PALE, 3.45, 4.6, 1.3, .9),
                            (ORANGE, 8.6, 3.0, .45, 2.0), (ORANGE, 5.75, 2.8, .4, 1.6), (BRICK, 9.8, 1.86, 1.1, .3),
                            (PALE, 6.0, 3.0, .8, 1.5), (ORANGE, 6.1, 4.75, 1.8, .5),
                            (BRICK, 9.6, 4.75, 1.5, .55), (RUBBLE, 11.2, 1.95, 1.2, .7), (PALE, 1.0, 4.7, 1.0, .6)):
        scar(m, f, mat, s, y, w, h)
    if m.full:
        for mat, s, y, w, h in (('plaster_worn__7d7668', 5.6, .95, 1.6, 1.0), ('plaster_worn__7d7668', 8.7, .9, 1.9, 1.1),
                                (RUBBLE, 2.6, .9, 2.0, .7)):
            scar(m, f, mat, s, y, w, h, .072)
        f.block(m, 'metal_painted__8a4a34', .35, .85, .95, 1.75, .06, .3)


def south(m, f, grade):
    """Bare stones, a scrap of plaster at the corner; the portico; a doorway; a last pier."""
    a, b = PORTICO
    thick_wall(m, f, RUBBLE_PALE, 0, a, LOW, TOP, ends=(False, True))
    thick_wall(m, f, RUBBLE_PALE, b, f.length, LOW, TOP, [(15.2, 16.2, FLOOR, 3.6)], ends=(True, False))
    f.block(m, CONCRETE, a, b, 4.66, TOP, -.62, .02)
    f.block(m, shade(SLAB, .9), a, b, LOW, FLOOR - .005, -THICK, .02)
    for s in (9.15, 11.5):
        column(m, f, s, FLOOR, 4.66)
    for mat, s, y, w, h in ((PALE, .85, 4.2, 1.5, 1.7), (ORANGE, 1.6, 3.35, 1.5, .8), (PALE, .5, 3.0, .8, .9),
                            (ORANGE, .35, 4.4, .35, 1.6),
                            (PALE, 2.3, 4.7, .8, .6), (BRICK, 5.2, 4.9, 2.4, .5),
                            (BRICK, 6.95, 4.75, .45, .8), (PALE, 3.8, 2.6, 1.6, 1.4), (PALE, 14.4, 2.8, 1.0, 2.4),
                            (PALE, 17.3, 3.0, 1.5, 2.2), (BRICK, 16.8, 2.2, .5, 1.6)):
        scar(m, f, mat, s, y, w, h)
    x, z = f.at((a + 9.0) / 2, 1.4)
    flight(m, SLAB, (x, z), f.at((a + 9.0) / 2, .02), .75, grade(x, z) + .02, f.y + FLOOR, grade=grade)
    f.solid(m, 0, a, LOW, 6, -.35, .35)
    f.solid(m, b, f.length, LOW, 6, -.35, .35)
    for s in (9.15, 11.5):
        m.solid(f.at(s - .27, -.38), f.at(s + .27, -.38), .27, f.y, f.y + 5)


def rooms(m, f, deep):
    """Inside: a level floor, a long wall with a jagged gap, cross walls with doorways."""
    a, b, back = THICK, f.length - THICK, -deep + THICK
    m.lid('floor_stone_rubble__9c927e', [f.at(*q) for q in ((a, -THICK), (b, -THICK), (b, back), (a, back))], f.y + FLOOR)
    for o in (-1.9, -3.9, -7.0, -9.3):
        m.deck(1.2, (*f.at(a, o), f.y + FLOOR), (*f.at(b, o), f.y + FLOOR))
    m.deck(1.2, (*f.at(a, -5.5), f.y + FLOOR), (*f.at(b, -5.5), f.y + FLOOR))
    m.deck(.75, (*f.at(8.1, .02), f.y + FLOOR), (*f.at(8.1, -1.5), f.y + FLOOR))
    if not m.full:
        return
    middle = Wall(f.at(a, -5.4), f.at(b, -5.4), f.y)
    doors = ((2.0, 3.1), (8.0, 9.4), (13.3, 14.4))
    thick_wall(m, middle, RUBBLE_PALE, 0, b - a, .2, TOP + .3, [(c, d, FLOOR - .03, 3.5) for c, d in doors])
    for s in (6.6, 13.7):
        g = Wall(f.at(s, -THICK), f.at(s, -5.4), f.y)
        thick_wall(m, g, RUBBLE_PALE, 0, g.length, .2, TOP - .3, [(1.5, 3.0, FLOOR - .03, 3.7)])
        g.solid(m, 0, 1.5, 0, 5, -.35, .35)
        g.solid(m, 3.0, g.length, 0, 5, -.35, .35)
        for y in (3.68, 4.55):
            g.block(m, shade(BEAM, .75), .9, 3.6, y, y + .22, -.12, .05)
    edges = [0, *(q for d in doors for q in d), b - a]
    for c, d in zip(edges[::2], edges[1::2]):
        middle.solid(m, c, d, 0, 5, -.35, .35)
    for k in range(26):                                        # rubble that fell from the walls
        s, o = 1.4 + 15.5 * chance(k, 11), -1.0 - .5 * chance(k, 12) if k % 2 else -4.9 - .3 * chance(k, 12)
        r = .1 + .16 * chance(k, 13)
        m.box(shade(RUBBLE_PALE, .8 + .3 * chance(k, 14)), f.at(s, o), f.f.d if k % 3 else f.f.n, r, r * .7, f.y + FLOOR - .05,
              f.y + FLOOR + r)


def roof(m, front, f, east, deep):
    """Slates over beams; grey sheets close the gap over the street front."""
    height = lambda o: 6.13 - .072 * (o - .75)
    lean_roof(m, f, (-.34, f.length + .75, .75, -deep - .1), height, 1.05)
    sheets = 'roof_tin__5a6268'
    top = lambda s: height(s - front.length) - .27
    for g, points in ((front, [(0, TOP + .27), (front.length, TOP + .27), (front.length, top(front.length)), (0, top(0))]),
                      (east, [(0, TOP + .2), (deep, TOP + .2), (deep, top(0)), (0, top(deep))])):
        g.shape(m, sheets, points, -.12, .04)
    if m.full:
        for k in range(1, 9):
            s = front.length * k / 9
            front.block(m, shade(sheets, .8), s - .02, s + .02, TOP + .3, top(s), -.14, -.1)
        for o in (-.35, -5.75, -deep + .35):                   # wall plates and props
            y = height(o) - .26
            m.beam(shade(BEAM, .85), f.p(.05, y - .09, o), f.p(f.length - .05, y - .09, o), .16, .18)
            for k in range(8 if o > -9 else 0):
                s = .4 + (f.length - .8) * k / 7
                f.block(m, BEAM, s - .06, s + .06, TOP - .02, y - .18, o - .06, o + .06)


def build(m, grade):
    front, side, east, north = (Wall(a, b, Y) for a, b in ((NW, SW), (SW, SE), (SE, NE), (NE, NW)))
    street(m, front)
    south(m, side, grade)
    thick_wall(m, east, RUBBLE_PALE, 0, east.length, -5.5, TOP, [(3.0, 4.0, 1.9, 3.9), (7.6, 8.6, 1.9, 3.9)])
    thick_wall(m, north, RUBBLE, 0, north.length, -5.5, TOP + 1.2)
    slabs(m, north, 0, north.length, TOP + 1.2, 2, 6, .04, .07)
    slabs(m, front, 0, front.length + .1, TOP, 5, 1)
    slabs(m, side, -.1, side.length, TOP + .014, 5, 2)
    slabs(m, east, 0, east.length, TOP + .028, 3, 3)
    rooms(m, side, front.length)
    roof(m, front, side, east, front.length)
    street_wall(m, front, grade)
    eastern_walls(m, side)
    corner, end = HOUSE_17.at(-14.4), HOUSE_17.at(-.1)
    wing(m, corner, end, grade)
    return_wall(m, front.at(front.length + 7.56, -.4), corner, grade)
    weeds(m, side, grade)
    for f in (front, east, north):
        f.solid(m, 0, f.length, -5, 6, -.35, .35)


SIGHTS = {'dovha-15': Sight('Руїна садиби на Довгій, 15', WAY, build, replaces=(WAY,), reach=45)}
