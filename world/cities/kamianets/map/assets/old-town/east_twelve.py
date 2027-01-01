"""Polskyi Rynok 12: a long corner house, pink on the left and green on the right (u_191, u_198, u_201, u_162).

A guess: the pink balconies, half hidden by a tree, and the wall towards the yard.
"""
from pink_parts import Arch, balcony, console, downpipe, mould, wall
from rows_east import GREEN, PINK
from rows_troitska import clear_wall
from town_kit import GLASS, PALE, WHITE, balustrade, wall_to
from zarvanska_upper import courses, gaps, surround

LOW_GREEN, LOW_PINK, GREY = 'plaster_worn__9fccb4', 'plaster_worn__cf8878', 'plaster_worn__9b9a98'
FRAME, BROWN, DOOR = 'wood_planks__e2ddd0', 'wood_planks__6d3a2a', 'wood_planks__7a2a26'
ZINC = 'metal_painted__8f9aa0'


def quoins(m, f, s, low, high, out=.05):
    """Long flat blocks up a corner."""
    f.block(m, WHITE, s - .32, s + .32, low, high, -.03, out - .03)
    n = round((high - low) / .42)
    for k in range(n) if m.full else ():
        y = low + (high - low) * k / n
        f.block(m, WHITE, s - .32, s + .32, y + .02, y + (high - low) / n - .02, -.02, out)


def stone_balcony(m, f, s, y, half=1.0, deep=.85):
    f.block(m, PALE, s - half, s + half, y - .16, y, -.05, deep)
    for u in (-half + .3, half - .3) if m.full else ():
        console(m, f, s + u, y - .15, deep - .2)
    a, b = s - half + .1, s + half - .1
    for p, q in (((a, .05), (a, deep - .1)), ((a, deep - .1), (b, deep - .1)), ((b, deep - .1), (b, .05))):
        balustrade(m, GREY, f.at(*p), f.at(*q), y, .95, 2.4)


def front(m, f, l, r, floor, foot, eave, bays, out, colours, turn=(0, 0)):
    """Three storeys of one colour. `out`: bays with balconies; `bays`: s, or (s, 'blind'), or (s, 'door')."""
    low, high = colours
    second, third = floor + 3.75, floor + 7.25
    spots = [(b, '') if isinstance(b, (int, float)) else b for b in bays]
    row0, row1, row2 = [], [], []
    for s, kind in spots:
        shut = kind == 'blind'
        row0.append(Arch(s, floor - .35, 1.1, 2.7, 0, DOOR, .22) if kind == 'door'
                    else Arch(s, floor + .75, 1.0, 1.75, 0, low if shut else GLASS, .08 if shut else .16))
        for row, y, tall in ((row1, second + .95, 1.75), (row2, third + .85, 1.65)):
            open_ = s in out
            row.append(Arch(s, y - (.8 if open_ else 0), 1.0, tall + (.8 if open_ else 0), 0, high if shut else GLASS,
                            .08 if shut else .16))
    base = floor - .35
    wall(m, f, GREY, l, r, foot, base)
    wall(m, f, low, l, r, base, second, row0, FRAME)
    wall(m, f, high, l, r, second, third, row1, FRAME)
    wall(m, f, high, l, r, third, eave, row2, BROWN)
    courses(m, f, low, l, r, floor + .05, second - .3, gaps(row0, .14), .55)
    for x in (*row0, *row1, *row2):
        surround(m, f, x, .13, WHITE, .05)
    for x in row1 if m.full else ():
        f.block(m, WHITE, x.s - .62, x.s + .62, x.y + x.h + .3, x.y + x.h + .36, -.03, .07)
        if x.s not in out:
            for a, b, c, d in ((-.55, .55, .12, .17), (-.55, .55, .66, .71), (-.55, -.5, .17, .66), (.5, .55, .17, .66)):
                f.block(m, WHITE, x.s + a, x.s + b, second + c, second + d, -.03, .035)
    for s in out:
        stone_balcony(m, f, s, second + .12)
        balcony(m, f, s, third + .02, .95, .85, 2, ZINC)
    mould(m, f, l, r, second, [(-.22, -.08, .07), (-.08, .06, .15)], turn)
    mould(m, f, l, r, eave, [(-.62, -.5, .06), (-.42, -.28, .14), (-.28, -.06, .3)], turn)


def twelve(m, ring, foot, floor, eave, top, grade):
    west, south = wall_to(ring, (-1, -.26)), wall_to(ring, (-.29, 1))
    for f in (west, south):
        clear_wall(m, f, floor, eave)
    foot, h = foot - .08, west.length / 2
    front(m, west, -h, 0, floor, foot, eave, (-7.75, -5.6, -3.4, -1.35), (-3.4,), (LOW_PINK, PINK))
    front(m, west, 0, h, floor, foot, eave, (1.85, 4.55, 7.25), (4.55,), (LOW_GREEN, GREEN), (0, 1))
    k = south.length / 2
    bays = (-k + 2.1, (-k + 5.0, 'blind'), -k + 7.7, (-k + 11.2, 'door'), -k + 14.2, -k + 17.0, -k + 20.6, -k + 23.7, -k + 26.8)
    front(m, south, -k, k, floor, foot, eave, bays, (-k + 11.2,), (LOW_GREEN, GREEN), (1, 0))
    second = floor + 3.75
    for f, s in ((west, 0), (west, h - .36), (south, -k + .36), (south, k - .36)):
        quoins(m, f, s, second + .1, eave - .65)
    for s in (-k + 6.35, -k + 9.4) if m.full else ():
        south.block(m, WHITE, s - .14, s + .14, second + .1, eave - .65, -.03, .05)
    for f, s in ((west, -h + .15), (west, .55), (west, h - .02), (south, -k + 9.75), (south, -k + 18.8), (south, k - .1)):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
