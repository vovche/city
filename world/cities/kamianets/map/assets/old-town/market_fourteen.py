"""Polskyi Rynok 14 and 16, one long yellow front (s_019, s_020, s_039, s_040, s_041, s_042, s_048, s_093).

From the south: the pavilion of 16 with a pediment, twelve plain bays with iron balconies and three carved arches,
then 14: paired windows on both sides of a centre with two stone balconies over the door and a stepped attic.
A guess: the bays of the south side beyond the third one, what stands in the arches (the photographs show dark
passages), the first-floor windows behind the hoardings (they repeat their neighbours). Hoardings are not copied.
"""
import math

from front_kit import downpipe
from market_parts import (LEDGE, OCHRE, PINK, WOOD, YELLOW, Round, carved, crown, ground_floor, key, ledge, lintel, pane,
                          part, pilaster)
from pink_parts import Arch, balcony, band, console, framed, mould, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, PALE, WHITE, balustrade, wall_to

DOOR, DARK, ROOF = 'wood_planks__7a3a34', 'plain__191613', 'roof_tin__5c6266'
ATTIC, HIGH = 'plaster_worn__cfc6ae', 5.25     # sill of the second floor above the string course


def pavilion(m, f, foot, floor, belt, eave, street):
    """The south end: four giant pilasters, the door under a balcony, triple windows, a pediment."""
    h, door = f.length / 2, Round(0, street + .05, 1.7, 3.3 + floor - street - .45, .85, DOOR, .3)
    low = [pane(-3.4, floor + .6, 1.3, 1.95, .12), pane(3.4, floor + .6, 1.3, 1.95, .12)]
    ground_floor(m, f, foot, floor, belt, [*low, door], [.02, .02, .3])
    carved(m, f, door, .3)
    for x in low:
        ledge(m, f, x.s - .85, x.s + .85, x.y)
    f.shape(m, WHITE, [(s, y) for s, y in door.top(-.02, 8)], -.2)
    if m.full:
        f.block(m, DOOR, -.03, .03, door.y, door.y + door.h - .85, -.29, -.24)
        f.block(m, WHITE, -.85, .85, door.y + door.h - .9, door.y + door.h - .78, -.29, -.16)
    f.block(m, LEDGE, -1.1, 1.1, foot, door.y - .02, 0, .35)
    first = [pane(-3.4, belt + 1.1, 1.3, 1.95), pane(3.4, belt + 1.1, 1.3, 1.95), pane(0, belt + .12, 1.15, 2.93)]
    first += [pane(s, belt + 1.1, .34, 1.95) for s in (-1.12, 1.12)]
    second = [pane(s, belt + HIGH, w, 1.8) for s, w in ((-3.4, 1.3), (3.4, 1.3), (0, 1.2), (-1.12, .34), (1.12, .34))]
    wall(m, f, YELLOW, -h, h, belt, belt + 4.7, first, WOOD)
    wall(m, f, YELLOW, -h, h, belt + 4.7, eave, second, WOOD)
    for s in (-3.4, 3.4):
        ledge(m, f, s - .85, s + .85, belt + 1.1)
        ledge(m, f, s - .85, s + .85, belt + HIGH)
        lintel(m, f, s - .95, s + .95, belt + HIGH + 2.05)
    ledge(m, f, -1.45, 1.45, belt + HIGH)
    lintel(m, f, -1.5, 1.5, belt + HIGH + 2.05)
    lintel(m, f, -1.5, 1.5, belt + 3.3)
    f.block(m, WHITE, -1.5, 1.5, belt + 3.4, belt + 3.8, -.03, .07)
    f.block(m, WHITE, -1.6, 1.6, belt + 3.8, belt + 3.92, -.03, .2)
    f.shape(m, YELLOW, [(-1.4, belt + 3.92), (1.4, belt + 3.92), (0, belt + 4.42)], .08, .08)
    for u in (-1, 1):
        m.beam(WHITE, f.p(u * 1.6, belt + 3.95, .08), f.p(0, belt + 4.52, .08), .22, .1)
    for s, half in ((-h + .42, .4), (-2.05, .36), (2.05, .36), (h - .42, .4)):
        pilaster(m, f, s, half, belt, eave)
    balcony(m, f, 0, belt + .1, 1.75, .95, 2)
    crown(m, f, eave, (1, 0))
    pediment(m, f, eave)


def pediment(m, f, eave, rise=2.6):
    w = f.length / 2 + .05
    f.shape(m, YELLOW, [(-w, eave), (w, eave), (0, eave + rise)], .15, .5)
    f.block(m, WHITE, -w - .3, w + .3, eave - .1, eave + .2, -.5, .5)
    for u in (-1, 1):
        m.beam(WHITE, f.p(u * (w + .3), eave + .2, 0), f.p(0, eave + rise + .22, 0), 1.1, .3)
        m.face(ROOF, [f.p(u * (w + .5), eave + .27, .6), f.p(0, eave + rise + .46, .6), f.p(0, eave + rise + .46, -9.4),
                      f.p(u * (w + .5), eave + .27, -9.4)], (f.d[0] * u, 2, f.d[1] * u))
    m.face(ROOF, [f.p(-w - .5, eave + .27, -9.4), f.p(w + .5, eave + .27, -9.4), f.p(0, eave + rise + .46, -9.4)],
           (-f.n[0], 0, -f.n[1]))
    eye = Round(0, eave + .5, 2.7, 1.2, 1.2)
    f.shape(m, GLASS, [(1.35, eave + .5), *eye.top(0, 8), (-1.35, eave + .5)], .18)
    band(m, f, eye, 0, .3, eave + .5, .24)
    key(m, f, 0, eave + 1.68, .42, .14, .3)
    for k in range(-2, 3) if m.full else ():
        s = k * .45
        f.block(m, WOOD, s - .025, s + .025, eave + .5, eave + .5 + 1.17 * math.sqrt(1 - (s / 1.35) ** 2), .16, .2)
    if m.full:
        f.block(m, WOOD, -1.33, 1.33, eave + .5, eave + .57, .16, .21)
        f.block(m, WOOD, -1.1, 1.1, eave + 1.05, eave + 1.1, .16, .2)


def plain_bays(m, f, belt, eave, bays, low_doors, high_doors):
    """Two upper floors of windows; the bays with doors get an iron balcony each."""
    h = f.length / 2
    for y0, y1, sill, door, doors in ((belt, belt + 4.0, 1.1, .12, low_doors), (belt + 4.0, eave, HIGH, 4.5, high_doors)):
        row = [pane(s, belt + door, 1.1, sill + 1.9 - door) if k in doors else pane(s, belt + sill, 1.15, 1.9)
               for k, s in enumerate(bays)]
        wall(m, f, YELLOW, -h, h, y0, y1, row, WOOD)
        for k, s in enumerate(bays):
            if k in doors:
                balcony(m, f, s, belt + door - .02, 1.12, .9, 2)
            else:
                ledge(m, f, s - .75, s + .75, belt + sill)


def middle(m, f, foot, floor, belt, eave, grade):
    h, step = f.length / 2, 3.33
    bays = [-h + 1.45 + step * k for k in range(12)]
    cut = (bays[8] + bays[9]) / 2 - .15
    west, east = part(f, -h, cut), part(f, cut, h)
    move, turn = (h + cut) / 2 - h, cut + (h - cut) / 2
    ground_floor(m, west, foot, floor, belt, [pane(s - move, floor + .6, 1.1, 1.95, .12) for s in bays[:9]], [.02] * 9)
    street = grade(*east.at(0, .3))
    arches = [Round(s - turn, street + .06, 1.95, belt - .55 - street, .975, DARK, 1.5) for s in bays[9:]]
    ground_floor(m, east, foot, floor, belt, arches, [.34] * 3, 'plaster_worn__c9ccc9')
    for x in arches:
        carved(m, east, x)
        east.block(m, LEDGE, x.s - 1.3, x.s + 1.3, foot, x.y - .02, 0, .4)
    for s in bays[:9]:
        ledge(m, f, s - .75, s + .75, floor + .6)
    plain_bays(m, f, belt, eave, bays, (0, 2, 4, 6, 8, 10), (0, 2, 4, 6, 8))
    s, y = bays[10], belt + 3.35                        # the small pediment over the arches
    f.block(m, WHITE, s - .95, s + .95, y, y + .3, -.03, .09)
    f.shape(m, WHITE, [(s - 1.1, y + .3), (s + 1.1, y + .3), (s, y + .85)], .16, .18)
    crown(m, f, eave)
    for s in (-h + .12, bays[2] + step / 2, bays[5] + step / 2, cut, h - .15):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    n = round(f.length / 2)
    for y in (.35, .75) if m.full else ():
        m.beam(IRON, f.p(-h, eave + y, .05), f.p(h, eave + y, .05), .035)
    for k in range(4 * n + 1) if m.full else ():
        s = -h + f.length * k / (4 * n)
        m.beam(IRON, f.p(s, eave - .02, .05), f.p(s, eave + .75, .05), .02 if k % 4 else .04)


def stone_balcony(m, f, y, half, deep, brackets):
    """Heavy slab on carved consoles with a balustrade."""
    f.block(m, PALE, -half, half, y - .16, y, -.05, deep)
    f.block(m, PALE, -half + .1, half - .1, y - .34, y - .15, -.05, deep - .12)
    for k in range(brackets):
        console(m, f, (2 * k / (brackets - 1) - 1) * (half - .35), y - .33, deep - .2, .17)
    o = deep - .17
    balustrade(m, PALE, f.at(-half + .17, o), f.at(half - .17, o), y, .95, 1.35)
    for s in (-half + .17, half - .17):
        balustrade(m, PALE, f.at(s, .02), f.at(s, o - .17), y, .95, 1.4, False)


def wing(m, f, foot, floor, belt, eave, outer):
    """Two pairs of windows; `outer`: the side (-1 or 1) of the broad pilaster at the end."""
    h, pairs = f.length / 2, (-1.86, 1.86)
    sides = [s + u for s in pairs for u in (-.68, .68)]
    ground_floor(m, f, foot, floor, belt, [pane(s, floor + .55, .95, 1.95, .12) for s in sides], [.02] * 4)
    first = [pane(s, belt + 1.15, .95, 2.0, .1) for s in sides]
    second = [pane(s, belt + HIGH, .98, 1.9) for s in sides]
    wall(m, f, YELLOW, -h, h, belt, belt + 4.2, first, WOOD)
    wall(m, f, YELLOW, -h, h, belt + 4.2, eave, second, WOOD)
    f.block(m, WHITE, -h, h, belt + .05, belt + 1.03, -.03, .05)
    ledge(m, f, -h, h, belt + 1.15, .15)
    for s in pairs:
        ledge(m, f, s - 1.45, s + 1.45, floor + .55)
        ledge(m, f, s - 1.5, s + 1.5, belt + HIGH, .16)
        for a, b in ((-1.4, -1.16), (-.2, .2), (1.16, 1.4)):
            f.block(m, WHITE, s + a, s + b, belt + 1.15, belt + 3.32, -.03, .07)
        for a, b in ((-1.38, -1.17), (-.18, .18), (1.17, 1.38)):
            f.block(m, WHITE, s + a, s + b, belt + HIGH, belt + HIGH + 1.9, -.03, .06)
        f.block(m, WHITE, s - 1.38, s + 1.38, belt + HIGH + 1.9, belt + HIGH + 2.1, -.03, .06)
        mould(m, f, s - 1.45, s + 1.45, belt + 3.3, [(0, .14, .1), (.14, .3, .16), (.3, .42, .28)])
        for u in (-.68, .68):
            framed(m, f, s + u - .5, s + u + .5, belt + .28, belt + .85, .06, .085)
    pilaster(m, f, 0, .3, belt, eave, 1.12)
    pilaster(m, f, outer * (h - .4), .38, belt, eave, 1.12)
    crown(m, f, eave, (.0, .0) if outer < 0 else (0, .5))


def centre(m, f, foot, floor, belt, eave, street):
    """Three bays: the door, arched windows, two balconies one over the other, the attic."""
    h, bays = f.length / 2, (-1.8, 0, 1.8)
    door = Arch(0, street + .06, 1.15, floor + 2.5 - street, 0, DOOR, .25)
    low = [pane(s, floor + .55, .98, 1.95, .12) for s in (-1.85, 1.85)]
    ground_floor(m, f, foot, floor, belt, [*low, door], [.02, .02, .24])
    top = door.y + door.h
    for x in low:
        ledge(m, f, x.s - .7, x.s + .7, x.y)
    for a, b, y0, y1 in ((-.82, -.57, foot, top), (.57, .82, foot, top), (-.82, .82, top, top + .28)):
        f.block(m, WHITE, a, b, y0, y1, -.03, .1)
    key(m, f, 0, top + .1, .42, .12, .16)
    f.block(m, GLASS, -.57, .57, top - .52, top - .06, -.24, -.2)
    for u in (-.29, .29) if m.full else ():
        for y0, y1 in ((.15, .75), (.85, 1.35), (1.45, 2.05)):
            f.block(m, 'wood_planks__6a302b', u - .2, u + .2, door.y + y0, door.y + y1, -.24, -.2)
    f.block(m, LEDGE, -.8, .8, foot, door.y - .02, 0, .4)
    first = [pane(s, belt + (.12 if s == 0 else .62), .98, 3.2 - (.12 if s == 0 else .62), .49) for s in bays]
    second = [pane(s, belt + (HIGH if s else 4.55), .98, 1.9 if s else HIGH + 1.9 - 4.55) for s in bays]
    wall(m, f, YELLOW, -h, h, belt, belt + 3.9, first, WOOD)
    wall(m, f, YELLOW, -h, h, belt + 3.9, eave, second, WOOD)
    f.block(m, WHITE, -h, -.55, belt + .05, belt + .5, -.03, .05)
    f.block(m, WHITE, .55, h, belt + .05, belt + .5, -.03, .05)
    for x in first:
        band(m, f, x, 0, .2, belt + .62, .07)
        if m.full:
            band(m, f, x, .17, .27, x.y + x.h - .49, .13)
        key(m, f, x.s, x.y + x.h + .02, .4, .11, .17)
    for s in (-2.68, -.9, .9, 2.68):
        f.block(m, WHITE, s - .27, s + .27, belt + 2.55, belt + 2.7, -.03, .15)
    for s in bays:
        for a, b, y0, y1 in ((-.67, -.48, HIGH, HIGH + 1.9), (.48, .67, HIGH, HIGH + 1.9), (-.67, .67, HIGH + 1.9, HIGH + 2.08)):
            f.block(m, WHITE, s + a, s + b, belt + y0, belt + y1, -.03, .06)
        if s:
            ledge(m, f, s - .8, s + .8, belt + HIGH, .14)
    for u in (-1, 1):
        pilaster(m, f, u * (h - .42), .4, belt, eave, 1.12)
    stone_balcony(m, f, belt + .1, 2.55, 1.15, 4)
    stone_balcony(m, f, belt + 4.5, 1.25, 1.0, 2)
    crown(m, f, eave, (.4, .4))
    for half, y0, y1, o in ((3.0, 0, .75, .2), (2.55, .75, 1.35, .14)):
        f.block(m, ATTIC, -half, half, eave + y0 - .1, eave + y1, -.75, o)
        f.block(m, ATTIC, -half - .12, half + .12, eave + y1 - .02, eave + y1 + .14, -.85, o + .14)
    if m.full:
        f.block(m, ATTIC, -2.5, 2.5, eave + .28, eave + .36, 0, .27)


def south_side(m, f, foot, floor, belt, eave, grade):
    """The end towards the south: a blank strip between two pilasters, then plain bays."""
    h = f.length / 2
    bays = [h - 6.7 - 3.35 * k for k in range(6)][::-1]
    ground_floor(m, f, foot, floor, belt, [pane(s, floor + .6, 1.1, 1.95, .12) for s in bays], [.02] * 6)
    for s in bays:
        ledge(m, f, s - .75, s + .75, floor + .6)
    plain_bays(m, f, belt, eave, bays, (2, 4, 5), ())
    for s in (h - .42, h - 4.6):
        pilaster(m, f, s, .4, belt, eave)
    crown(m, f, eave, (0, 1))
    downpipe(m, f, h - 5.15, grade(*f.at(h - 5.15, .3)), eave)


def market_fourteen(m, ring, foot, floor, eave, top, grade):
    f, side = wall_to(ring, (1, .3)), wall_to(ring, (-.3, 1))
    for wall_line in (f, side):
        clear_wall(m, wall_line, floor, eave)
    h, foot, belt = f.length / 2, foot - .08, floor + 3.75
    a, b, c = -h + 11.1, h - 22.3, h - 11.15                # the pavilion, where 14 begins, its middle
    street = lambda s: grade(*f.at(s, .3))
    pavilion(m, part(f, -h, a, .12), foot, floor, belt, eave, street(-h + 5.5))
    middle(m, part(f, a, b), foot, floor, belt, eave, grade)
    wing(m, part(f, b, c - 3.45), foot, floor, belt, eave, -1)
    centre(m, part(f, c - 3.45, c + 3.45, .15), foot, floor, belt, eave, street(c))
    wing(m, part(f, c + 3.45, h), foot, floor, belt, eave, 1)
    for s, o in ((-h, .12), (a, .12), (c - 3.45, .15), (c + 3.45, .15)):   # the sides of the parts that stand forward
        for y0, y1, mat in ((foot, floor + .1, PINK), (floor + .1, belt, OCHRE), (belt, eave, WHITE)):
            p, q = f.at(s, 0), f.at(s, o)
            m.panel(mat, *((p, q) if s in (-h, c - 3.45) else (q, p)), y0, y1)
    south_side(m, side, foot, floor, belt, eave, grade)
    for s in (c - 3.6, h - .15):
        downpipe(m, f, s, street(s), eave)
    for s in (c - 9.6, c - 5.6, c + 5.6, c + 9.6):
        f.block(m, WHITE, s - .45, s + .45, eave - .1, eave + 1.25, -1.5, -.85)
        f.block(m, LEDGE, s - .54, s + .54, eave + 1.25, eave + 1.36, -1.6, -.75)
