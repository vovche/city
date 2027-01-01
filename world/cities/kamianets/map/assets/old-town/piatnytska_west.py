"""The west side of Piatnytska Street, from the north: 10, the inn at 8, the one-storey 6, the pink house 8.

A guess: the yard sides, the middle of the pink front, the attic windows of 6 beyond the first.
"""
from pink_parts import Arch, mould, wall
from piatnytska_kit import (DARK, FRAME, TILE, bare_roof, bars, belt, cap_wall, eaves, front, niche, pipe, pot, railing,
                            roof, row, steps, tent)
from piatnytska_east import gable_window
from town_kit import GLASS, IRON, PALE, WHITE, Frame

E, N, S = (1, .05), (.05, -1), (-.05, 1)
GREEN, OCHRE, GABLE = 'plaster_worn__8bb077', 'plaster_worn__cf9148', 'plaster_worn__e6d3a8'
OLIVE, PALE_OLIVE = 'plaster_worn__b9c08c', 'plaster_worn__dadcc2'
ORANGE, ROSE, BLUSH = 'plaster_worn__e39266', 'plaster_worn__e0b19e', 'plaster_worn__eed9d2'
ASHLAR, GATE, CAP = 'stone_rubble__a8946f', 'wood_planks__4a3226', 'roof_clay_tile__a0583c'


def ledge(m, f, l, r, y, ends=(0, 0)):
    """The narrow tiled canopy between the storeys of 10, on small brackets."""
    mould(m, f, l, r, y - .1, [(-.24, -.08, .08), (-.08, .06, .16)], ends, 'plaster_worn__e6dcc4')
    f.block(m, TILE, l - ends[0] * .42, r + ends[1] * .42, y - .02, y + .08, -.03, .42)
    for k in range(round((r - l) / 1.5) + 1) if m.full else ():
        s = l + .15 + (r - l - .3) * k / round((r - l) / 1.5)
        m.beam(DARK, f.p(s, y - .42, .04), f.p(s, y - .04, .36), .05)


def ten(m, ring, foot, floor, eave, top, grade):
    east, north, south = [front(m, ring, d, floor, eave) for d in (E, N, S)]
    foot, second = foot - .08, floor + 3.3
    h, k, q = east.length / 2, north.length / 2, south.length / 2
    for f, half in ((east, h), (north, k), (south, q)):
        wall(m, f, ASHLAR, -half, half, foot, floor)
    door = Arch(-.7, floor, 1.15, 2.55, 0, 'wood_planks__6a4630', .2)
    for mat, l, r, spots in ((OCHRE, -h, 0, (-1.7,)), (GREEN, 0, h, (1.8, 4.3))):
        row(m, east, mat, l, r, floor, second, spots, floor + .8, .95, 1.75, DARK)
        row(m, east, mat, l, r, second, eave, spots, second + .75, .95, 1.6, DARK)
    for y, tall in ((floor + .7, 2.0), (second + .65, 1.85)):
        niche(m, east, -4.1, y, 1.2, tall, .1)
    row(m, north, GREEN, -k, k, floor, second, (-3.7, 3.8), floor + .8, 1.05, 1.75, DARK, more=[door])
    row(m, north, GREEN, -k, k, second, eave, (-3.7, -1.1, 3.8), second + .75, 1.0, 1.6, DARK)
    row(m, south, GABLE, -q, q, floor, eave, (0,), second + .5, 1.0, 1.6, DARK)
    niche(m, north, door.s, door.y - .1, 1.45, 2.8, .15)
    for f, l, r, ends in ((east, -h, h, (0, 1)), (north, -k, k, (1, 0))):
        ledge(m, f, l, r, second, ends)
        eaves(m, f, l, r, eave, ends)
    for f, s in ((east, .02), (east, h - .2), (north, -k + .2)):
        f.block(m, WHITE, s - .2, s + .2, floor, eave - .5, -.03, .06)
    porch(m, north, door, floor, grade)
    for s in (-h + .12, .3, h - .3):
        pipe(m, east, s, grade(*east.at(s, .3)), eave)
    bare_roof(m, ring, eave, TILE)
    main = [(-27.75, 274.3), (-27.3, 262.42), (-19.3, 262.8), (-19.9, 274.7)]
    r = roof(m, main, eave, TILE, 47, .55, (S,), GABLE)
    roof(m, [(-32.2, 269.7), (-31.8, 262.2), (-24, 262.57), (-24.4, 269.9)], eave, TILE, 47, .55)
    gable_window(m, south, 0, eave + .75, .95, 1.6, WHITE, DARK)
    for u in (-1, 1):                                       # the eaves turn a little round the corners of the gable
        south.block(m, WHITE, *sorted((u * q, u * (q - .75))), eave - .45, eave - .05, -.03, .28)
    for f, s in ((north, -3.2), (north, 2.6), (east, 2.2)):
        tent(m, f, s, eave + 1.5, .62, 1.4, .6, TILE, 'wood_planks__7a3a2c', 1.5)
    pot(m, -23.6, 266.5, eave + 2.5, eave + r.top() + .9)
    shed(m, south, q, floor, grade)
    street_gate(m, grade)


def porch(m, f, door, floor, grade):
    """A tiled canopy on black wrought iron over the landing of 10."""
    l, r, y = -4.6, 5.2, floor + 2.95
    m.face(TILE, [f.p(l, y + .25, .1), f.p(r, y + .25, .1), f.p(r, y - .12, 1.7), f.p(l, y - .12, 1.7)], (f.n[0] * .3, 1,
            f.n[1] * .3))
    m.face(IRON, [f.p(l, y + .2, .1), f.p(r, y + .2, .1), f.p(r, y - .17, 1.7), f.p(l, y - .17, 1.7)], (0, -1, 0))
    ground = min(grade(*f.at(s, 1.4)) for s in (-2.4, 1.6))
    f.block(m, ASHLAR, -2.4, 1.6, ground - .4, floor - .1, .01, 1.45)
    f.block(m, PALE, -2.45, 1.65, floor - .1, floor - .02, .01, 1.5)
    steps(m, f, 1.65, 2.9, grade(*f.at(2.3, 1)), floor - .1, PALE, .3, .3)
    railing(m, [f.p(-2.35, floor, .1), f.p(-2.35, floor, 1.4), f.p(1.6, floor, 1.4)])
    for s in (l + .1, -2.35, 1.6, r - .1):
        m.beam(IRON, f.p(s, grade(*f.at(s, 1.4)) - .1, 1.45), f.p(s, y - .15, 1.45), .06)
        if m.full:
            m.beam(IRON, f.p(s, y - .9, 1.42), f.p(s, y - .2, .75), .035)
            m.beam(IRON, f.p(s, y - .9, 1.42), f.p(s + (.7 if s < 0 else -.7), y - .18, 1.42), .035)
    m.solid(f.at(-2.4, .7), f.at(1.6, .7), .7, ground - .4, floor)


def shed(m, f, q, floor, grade):
    """The tiled lean-to at the gable of 10, open below."""
    y0, y1 = floor + 2.35, floor + 3.5
    m.face(CAP, [f.p(-q, y1, .02), f.p(q + .3, y1, .02), f.p(q + .3, y0, 3.2), f.p(-q, y0, 3.2)], (f.n[0] * .4, 1, f.n[1] * .4))
    m.face(DARK, [f.p(-q, y1 - .1, .02), f.p(q + .3, y1 - .1, .02), f.p(q + .3, y0 - .1, 3.2), f.p(-q, y0 - .1, 3.2)], (0, -1, 0))
    f.block(m, DARK, -q, q + .3, y0 - .22, y0 - .04, 2.95, 3.1)
    for s in (-q + .15, -1.2, q - .1):
        f.block(m, DARK, s - .08, s + .08, grade(*f.at(s, 3)) - .2, y0 - .1, 2.94, 3.1)


def street_gate(m, grade):
    """Stone piers with tiled caps, a palisade and a two-leaved gate between 10 and the inn."""
    f = Frame((-17.1, 284.2), (-19.6, 275.0))
    h = f.length / 2
    for s in (-h + .35, -h + 1.9, h - 3.2, h - .3):
        g = grade(*f.at(s))
        cap_wall(m, f.at(s - .32), f.at(s + .32), g, 2.1, ASHLAR, CAP, .28)
    for a, b, tall, mat in ((-h + 2.25, h - 3.55, 2.35, GATE), (h - 2.85, h - .65, 1.9, 'wood_planks__5f5236'), (-h + .7,
            -h + 1.55, 1.9, GATE)):
        g = min(grade(*f.at(s)) for s in (a, b))
        f.block(m, mat, a, b, g - .2, g + tall, -.06, .04)
        for t in range(1, round((b - a) / .22)) if m.full else ():
            s = a + .22 * t
            f.block(m, mat, s - .085, s + .085, g + .1, g + tall + (.1 if t % 2 else .04), .03, .075)
        m.solid(f.at(a), f.at(b), .1, g - .2, g + tall)


def inn(m, ring, foot, floor, eave, top, grade):
    """The guest house at 8: olive below, paler above, white corners, flower rails."""
    east, north = front(m, ring, E, floor, eave), front(m, ring, N, floor, eave)
    foot, second = foot - .08, floor + 3.3
    h, k, bays = east.length / 2, north.length / 2, (-4.9, -2.5, 2.3, 4.7)
    for f, half, spots, ends in ((east, h, bays, (0, 1)), (north, k, (-2.2, 2.4), (1, 0))):
        wall(m, f, ASHLAR, -half, half, foot, floor)
        low = row(m, f, OLIVE, -half, half, floor, second, spots, floor + 1.0, 1.0, 1.65, DARK, .16)
        high = row(m, f, PALE_OLIVE, -half, half, second, eave, spots, second + .8, 1.0, 1.5, DARK, .16)
        for x in (*low, *high):
            f.block(m, WHITE, x.s - .78, x.s + .78, x.y + x.h + .16, x.y + x.h + .25, -.03, .14)
        for x in low:
            railing(m, [f.p(x.s - .6, x.y - .12, .16), f.p(x.s + .6, x.y - .12, .16)], .32, .12)
        for s in (-half + .3, half - .3):
            f.block(m, WHITE, s - .3, s + .3, floor - .02, eave - .5, -.03, .07)
        belt(m, f, -half, half, second, ends)
        eaves(m, f, -half, half, eave, ends)
    for y, tall in ((floor + .85, 1.95), (second + .65, 1.8)):   # the middle bay of the street is walled up
        niche(m, east, -.1, y, 1.3, tall, .15)
    for s in (-h + .75, h - .75):
        pipe(m, east, s, grade(*east.at(s, .3)), eave)
    for f, s in ((east, -2.6), (east, 2.6), (north, 0)):
        tent(m, f, s, eave + 1.35, .7, 1.4, .7, TILE, 'wood_planks__7a3a2c', 1.6)


def orange(m, ring, foot, floor, eave, top, grade):
    f, side = front(m, ring, E, floor, eave), front(m, ring, N, floor, eave)
    h, k, foot = f.length / 2, side.length / 2, foot - .08
    for g, half, spots in ((f, h, (-3.6, -.2, 3.3)), (side, k, (-3.5, 1.5))):
        wall(m, g, ASHLAR, -half, half, foot, floor)
        row(m, g, ORANGE, -half, half, floor, eave, spots, floor + .95, 1.15, 1.45, 'wood_planks__4a2420', .16)
        for s in spots:                                      # white strips run from the windows to the ground
            for u in (-1, 1):
                g.block(m, WHITE, s + u * .66 - .08, s + u * .66 + .08, floor, floor + .8, -.03, .045)
        eaves(m, g, -half, half, eave, (0, 1) if g is f else (1, 0), 'plaster_worn__ecdfae')
    for s in (-h + .1, h - .1):
        pipe(m, f, s, grade(*f.at(s, .3)), eave)
    attic(m, side, eave)
    pot(m, -24.5, 309.8, eave + 5, eave + 7.6)
    a, b = (-16.6, 303.6), (-17.6, 297.5)                      # the rough wall towards the inn
    cap_wall(m, a, b, grade(-17.1, 300.5), 2.6, ASHLAR, CAP)


def attic(m, f, eave):
    """The white upper storey on the north slope with three windows."""
    l, r, y0, y1, back = -3.9, 5.9, eave + 1.0, eave + 4.2, 1.0
    f.block(m, WHITE, l, r, y0 - .6, y1, -back - 3.6, -back)
    m.face(TILE, [f.p(l - .3, y1 - .05, -back + .45), f.p(r + .3, y1 - .05, -back + .45), f.p(r + .3, y1 + 1.7, -back - 3.9),
                  f.p(l - .3, y1 + 1.7, -back - 3.9)], (f.n[0] * .4, 1, f.n[1] * .4))
    for s in (l, r):
        m.face(WHITE, [f.p(s, y1, -back), f.p(s, y1, -back - 3.6), f.p(s, y1 + 1.5, -back - 3.6)], (f.d[0] * (s - 1), 0,
                f.d[1] * (s - 1)))
    for s in (l + 1.7, 1.0, r - 1.7):
        f.block(m, GLASS, s - .55, s + .55, y0 + 1.0, y0 + 2.4, -back - .05, -back + .03)
        niche(m, Frame(f.at(-1, -back), f.at(1, -back)), s, y0 + .9, 1.3, 1.6, .1, FRAME)


def pink(m, ring, foot, floor, eave, top, grade):
    """The long house by the bend: rose below, blush above, barred windows, a porch under a balcony at its south end."""
    east, south, north = [front(m, ring, d, floor, eave) for d in ((1, .3), (-.28, 1), (.15, -1))]
    foot, second, h = foot - .08, floor + 3.35, east.length / 2
    door = Arch(-9.0, floor, 1.2, 2.5, 0, FRAME, .2)
    for f, low_bays, high_bays, more, over in (
            (east, (-4.2, -1.0, 2.2, 5.4, 7.6, 9.8), (-4.2, -1.0, 2.2, 5.4, 7.6, 9.8), [door], [Arch(-9.0, second + .1, 1.2,
                    2.3, 0, GLASS, .15)]),
            (south, (-4.6, -1.6, 1.4, 4.4), (-4.6, -1.6, 1.4, 4.4), [], []), (north, (2.5,), (2.5,), [], [])):
        half = f.length / 2
        wall(m, f, 'stone_rubble__8f8879', -half, half, foot, floor)
        low = row(m, f, ROSE, -half, half, floor, second, low_bays, floor + .85, 1.0, 1.8, DARK, more=more)
        row(m, f, BLUSH, -half, half, second, eave, high_bays, second + .8, 1.0, 1.7, DARK, more=over)
        for x in low if f is east else ():
            bars(m, f, x)
        for s in (-half + .3, half - .3):
            f.block(m, WHITE, s - .3, s + .3, floor, eave - .1, -.03, .06)
        belt(m, f, -half, half, second, (1, 1) if f is east else (0, 0))
    ground = min(grade(*east.at(s, 1.5)) for s in (-h, -7))
    east.block(m, 'stone_rubble__8f8879', -h, -7.0, ground - .4, floor - .08, .01, 1.7)
    east.block(m, PALE, -h - .05, -6.95, floor - .08, floor, .01, 1.75)
    steps(m, east, -6.95, -5.7, grade(*east.at(-6.3, 1)), floor, PALE, .3, .4)
    east.block(m, BLUSH, -h, -7.0, second - .1, second + .1, -.03, 1.75)
    for s in (-h + .15, -7.15):
        east.block(m, ROSE, s - .15, s + .15, floor, second - .1, 1.4, 1.7)
        east.block(m, BLUSH, s - .1, s + .1, second + .1, eave + .25, 1.45, 1.65)
    for y in (floor, second + .1):
        railing(m, [east.p(-h + .1, y, .1), east.p(-h + .1, y, 1.62), east.p(-7.1, y, 1.62)] + ([east.p(-7.1, y,
                .1)] if y > floor else []), .95)
    east.block(m, TILE, -h - .2, -6.7, eave - .02, eave + .1, .3, 2.0)
    m.solid(east.at(-h, .8), east.at(-7, .8), .85, ground - .4, floor)
    for f, s in ((east, h - .75), (east, -6.4), (south, 5.9)):
        pipe(m, f, s, grade(*f.at(s, .3)), eave)
