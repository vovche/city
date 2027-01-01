"""Corner house at Shevchenka street 25 (OpenStreetMap way 348335208), three storeys, first half of the 20th century.

Photograph a-shev-25/00 (September 2017) is the only one: it looks along the street front from its northern corner. A
camera fitted to 45 of its points (openings, corners, edges of the four coats, most within 3 pixels) gives a street
front of the mapped 27.7 m and these facts: peach plaster with pale and greenish worn places, a corner strip, paired
windows, two medallions between the storeys, thin string lines under a stepped cornice; a rough orange ground floor to
5.2 m with a dark door, a narrow window and a wrought iron canopy, a porch whose rail is drawn like a bow; a yellow
shop front with joints, half-drawn shutters, five steps and a red rail to 11.9 m; grey plaster with four tall windows
and cellar openings to 21.4 m; worn plaster with a pair of windows to the end; a closed white balcony on the second
floor under an ornate iron one with a board roof, blind arches, iron balconies at 17 to 20 m. The northern side is
blank for 6 m, orange below, with a pipe and a low skirt.
guess: the third storey south of 11 m (behind a tree; the axes of the second), the northern side beyond 7 m, the
southern side, both sides to the yard, the hipped slate roof, the chimneys. The lane north of the house lies higher in
the photograph than in the terrain model. Left out: signs, plates, numbers. Outline © OpenStreetMap contributors, ODbL.
"""
import math

from shevchenka_18_parts import (BROWN, LEDGE, WHITE, Wall, brackets, closed_balcony, door, hips, iron_balcony,
                                 moulding, pipe, window)
from shevchenka_18_worn import noise, patch
from shevchenka_25_parts import arch, board_roof, medallion, ornate_balcony, shutter
from shevchenka_25_porch import canopy, door_porch, shop_steps
from sight_kit import Sight, keep_clear, shade, walls

WAY = 348335208
PEACH, SIDE, YARD = 'plaster_worn__e0bea4', 'plaster_worn__cfae92', 'plaster_worn__cbb097'
ORANGE, RIM, YELLOW = 'plaster_worn__bd7d59', 'plaster_worn__c2703f', 'plaster_worn__dccb9c'
GREY, WORN, STONE = 'plaster_worn__a0a09d', 'plaster_worn__c6ac96', 'plaster_worn__85807a'
PALE, MOSS, RED = 'plaster_worn__efe2d6', 'plaster_worn__b1b2a0', 'plaster_worn__d29c80'
CORNICE_MAT, SLATE, DARKDOOR = 'plaster_worn__d3bfab', 'roof_slate__7b7974', 'wood_planks__47221d'
BASE, FIRST, SECOND, TOP = 75.4, 82.42, 86.45, 90.1
TIN, LIP = 'metal_painted__4a3633', (0, .025, .045)        # the thin tin edge of every sill
LOW2, HIGH2, LOW3, HIGH3 = 83.39, 85.63, 87.54, 89.63
CORNICE = [(0, 90.05), (.08, 90.08), (.08, 90.22), (.14, 90.26), (.14, 90.34), (.28, 90.46), (.28, 90.56), (.34, 90.6),
           (.34, 90.7), (.56, 90.82), (.62, 90.84), (.62, 90.96)]
LONG, DEEP, WING, REACH = 27.67, 14.81, 8.1, 23.74          # street front, main depth, wing depth, northern side
OVER, PITCH = .62, .42
PAIRS = (1.94, .465), (3.3, .475), (6.19, .58)              # middles and half widths of the windows at the corner
AXES = (13.2, .55), (15.35, .55), (20.1, .6), (23.7, .5), (25.25, .52)


class Plan:
    """Metres east and south of the mapped north-western corner."""

    def __init__(self):
        ring = walls(WAY)
        self.c = min(ring, key=lambda p: p[0] + p[1] * .3)
        south = min((p for p in ring if p != self.c), key=lambda p: p[0])
        long = math.dist(south, self.c)
        self.s = tuple((south[k] - self.c[k]) / long for k in (0, 1))
        self.e = (self.s[1], -self.s[0])

    def __call__(self, u, v):
        return tuple(self.c[k] + self.e[k] * u + self.s[k] * v for k in (0, 1))

    def wall(self, a, b):
        return Wall(self(*a), self(*b))


def crown(m, w, turn=(1, 1), fine=True):
    """The cornice and, on the street, the double string lines."""
    moulding(m, w, CORNICE_MAT, CORNICE, 0, w.length, turn)
    if fine and m.full:
        for y in (89.8, 89.93):
            w.block(m, CORNICE_MAT, 0, w.length, y, y + .045, -.02, .035)


def upper_front(m, w):
    """The two upper storeys of the street front."""
    red = 'wood_planks__5a2a28'
    second = [window(m, w, s, h, LOW2, HIGH2, red if s == 6.19 else WHITE, bar=.64, sill=TIN, lip=LIP)
              for s, h in (*PAIRS, *AXES)]
    second += [door(m, w, 8.75, .5, 82.6, 85.3, WHITE, light=1.6), door(m, w, 18.0, .62, 82.74, 85.6, BROWN, light=.7)]
    third = [window(m, w, s, h, LOW3, HIGH3, red if s < 4 else WHITE, bar=.66, sill=TIN, lip=LIP)
             for s, h in (*PAIRS, *AXES)]
    third += [door(m, w, 8.35, .5, 86.8, 89.35, WHITE, light=.7), door(m, w, 18.0, .55, 86.8, 89.35, BROWN, light=.7)]
    w.face(m, PEACH, 0, w.length, FIRST, SECOND, second)
    w.face(m, PEACH, 0, w.length, SECOND, TOP, third)
    crown(m, w)
    for s0, s1 in ((-.045, .5), (4.4, 4.95), (21.2, 21.7), (27.17, LONG + .045)):
        w.block(m, shade(PEACH, .97), s0, s1, FIRST + .1, 89.8, -.02, .045)
    for s in (2.62, 6.15, 14.3, 24.5):
        medallion(m, w, s, 86.62)
    for s in (13.2, 18.0):
        arch(m, w, s, 1.0, 85.5)
    if m.full:
        w.block(m, 'brick_old__a0563f', 17.1, 17.37, 82.74, 85.5, -.02, .012)
    worn = ((PALE, .55, 1.4, 86.0, 88.4), (PALE, 1.0, 2.3, 86.1, 87.4), (PALE, 3.1, 4.4, 85.9, 87.2),
            (MOSS, 2.0, 4.6, 82.5, 83.25),
            (PALE, .05, 1.2, 82.6, 83.6), (MOSS, 4.95, 5.9, 86.9, 88.2), (MOSS, 6.8, 7.4, 85.7, 87.4),
            (WORN, 10.6, 12.3, 83.2, 86.0), (PALE, 11.0, 12.4, 87.2, 89.6),
            (WORN, 15.95, 16.9, 83.0, 86.2),
            (RED, 21.75, 23.0, 83.0, 85.4), (PALE, 21.8, 23.0, 86.8, 89.2), (MOSS, 26.0, 27.1, 83.0, 86.2),
            (WORN, 18.8, 19.4, 87.3, 89.4))
    for k, row in enumerate(worn):
        patch(m, w, *row, k * .83)


def front_balconies(m, w):
    """The closed white balcony, the ornate one over it, two of plain iron farther south."""
    closed_balcony(m, w, 7.42, 10.2, 82.58, 85.95, 'metal_painted__d9d6cf', WHITE, out=1.1, roof=False)
    w.block(m, 'plain__d6d3cb', 7.36, 10.26, 85.93, 86.18, -.02, 1.16)       # the white board that ends it
    w.block(m, 'metal_painted__6a2f2b', 7.33, 10.29, 86.18, 86.21, -.02, 1.2)
    ornate_balcony(m, w, 7.42, 10.2, 86.76, 1.05)
    w.block(m, 'plaster_worn__8a5546', 7.5, 10.12, 86.57, 86.602, 0, .97)    # its underside
    board_roof(m, w, 7.1, 10.4, 90.02, 1.35)
    for floor in (82.72, 86.76):
        brackets(m, w, 16.85, 20.0, floor - .16, LEDGE, .8)
        iron_balcony(m, w, 16.85, 19.45, floor, paint='metal_painted__54372f')


def ground_front(m, w, grade):
    """Four coats of the ground floor, one after another."""
    tall = [(1.36, 2.4, 78.45, 81.44, 'glass__2b3236', .3), (2.82, 3.72, 79.2, 81.4, 'glass__39434a', .3)]
    w.face(m, ORANGE, 0, 5.23, BASE, FIRST, tall, edge=ORANGE)
    heavy_door(m, w)
    shop = [(5.58, 6.66, 79.26, 81.3, 'glass__39434a', .24), (10.35, 11.4, 79.24, 81.26, 'glass__39434a', .24)]
    w.face(m, YELLOW, 5.23, 11.88, BASE, FIRST, [*shop, door(m, w, 8.5, .5, 78.52, 81.0, WHITE, light=.45)])
    for row, low in zip(shop, (80.38, 80.72)):
        shutter(m, w, row, low)
    if m.full:                                              # sunk joints of the yellow plaster
        for k in range(8):
            y = 78.98 + .44 * k
            for a, b in ((5.27, 5.5), (6.74, 7.94), (9.06, 10.27), (11.48, 11.84)):
                w.block(m, shade(YELLOW, .72), a, b, y, y + .02, -.02, .015)
    greys = [window(m, w, s, .52, 79.2, 81.42, WHITE, bar=.68) for s in (13.2, 15.58, 17.8, 20.13)]
    dark = 'plain__1b1a18'
    cellar = [(a, a + 1.0, 77.12, 77.7, dark, .3) for a in (15.1, 17.55, 19.85)]
    w.face(m, GREY, 11.88, 21.42, BASE, FIRST, greys + cellar, edge=shade(GREY, .95))
    pair = [window(m, w, s, .46, 79.2, 81.48, BROWN, bar=.68) for s in (23.75, 25.25)]
    low = [(a, a + .9, 77.1, 77.7, dark, .3) for a in (23.3, 24.8)]
    w.face(m, WORN, 21.42, w.length, BASE, FIRST, pair + low, edge=WORN)
    if m.full:
        for s in (13.2, 15.58, 17.8, 20.13):
            w.block(m, shade(GREY, .86), s - .5, s + .5, 78.62, 79.06, -.02, .012)
        w.block(m, shade(WORN, .75), 21.5, LONG - .1, 81.9, 81.92, -.02, .015)
    w.block(m, STONE, 2.6, 5.2, BASE, 78.4, -.02, .05)
    w.block(m, STONE, 5.2, 11.88, BASE, 78.42, -.02, .06)
    edge = 11.88
    for a, b, *_ in (*cellar, *low):                        # the plinth runs round the cellar openings
        w.block(m, STONE, edge, a - .06, BASE, 78.45, -.02, .04)
        w.block(m, STONE, a - .06, b + .06, 77.72, 78.45, -.02, .04)
        w.block(m, STONE, a - .06, b + .06, BASE, 77.08, -.02, .04)
        edge = b + .06
    w.block(m, STONE, edge, LONG + .04, BASE, 78.45, -.02, .04)
    for k, row in enumerate(((GREY, 21.6, 23.0, 79.0, 81.8), (RED, 25.9, 27.4, 79.2, 82.0),
                             (MOSS, 12.0, 14.8, 78.5, 79.0))):
        patch(m, w, *row, k + .4)
    rim(m, w, 0, 5.23, (1, 0))
    moulding(m, w, shade(YELLOW, 1.04), [(0, 82.12), (.05, 82.2), (.12, 82.34), (.12, 82.5), (0, 82.54)], 5.23, 11.88,
             (0, 0))
    moulding(m, w, CORNICE_MAT, [(0, 82.48), (.09, 82.52), (.09, 82.64), (0, 82.68)], 11.88, LONG, (0, 1))


def rim(m, w, s0, s1, turn):
    """The orange ledge with a strip of tin on it."""
    moulding(m, w, RIM, [(0, 82.22), (.12, 82.24), (.12, 82.5)], s0, s1, turn)
    moulding(m, w, 'metal_painted__5d5a57', [(.12, 82.5), (.15, 82.5), (.15, 82.53), (0, 82.6)], s0, s1, turn)


def heavy_door(m, w):
    """A dark red metal door with an arched panel under a dark pane; the narrow window beside it."""
    a, b, low, top, leaf = 1.36, 2.4, 78.45, 81.44, 80.45
    w.block(m, DARKDOOR, a, b, low, leaf, -.28, -.16 if m.full else .03)
    if not m.full:
        return
    for u, v, y, z in ((a, a + .07, leaf, top), (b - .07, b, leaf, top), (a, b, top - .1, top),
                       (a, b, leaf, leaf + .06)):
        w.block(m, shade(DARKDOOR, .7), u, v, y, z, -.26, -.14)
    bright = shade(DARKDOOR, 1.35)
    middle = (a + b) / 2
    for y, z, rise in ((79.35, 80.0, .12), (78.62, 79.2, 0)):
        ring = [(middle - .27, y), (middle + .27, y), (middle + .27, z), (middle, z + rise + .001), (middle - .27, z)]
        w.shape(m, bright, ring, -.135, .02)
        inner = [(middle + (s - middle) * .8, y + .05 + (h - y) * .88) for s, h in ring]
        w.shape(m, DARKDOOR, inner, -.12, .012)
    w.block(m, 'metal_painted__8b8578', a + .09, a + .13, 79.25, 79.55, -.15, -.09)
    for u, v, y, z in ((2.82, 2.9, 79.2, 81.4), (3.64, 3.72, 79.2, 81.4), (2.9, 3.64, 79.2, 79.28),
                       (2.9, 3.64, 81.32, 81.4),
                       (2.9, 3.64, 80.68, 80.76)):
        w.block(m, WHITE, u, v, y, z, -.28, -.19)
    w.block(m, WHITE, 2.76, 3.78, 79.12, 79.225, -.2, .05)


def north(m, w, grade):
    """The side to the lane: blank at the corner, orange below, windows from 7 m on (guess)."""
    at = lambda u: REACH - u
    axes = [at(u) for u in (21.4, 17.8, 14.2, 10.6, 7.0)]
    for lo, hi, y0, y1 in ((LOW2, HIGH2, FIRST, SECOND), (LOW3, HIGH3, SECOND, TOP)):
        w.face(m, SIDE, 0, w.length, y0, y1, [window(m, w, s, .55, lo, hi, BROWN if noise(lo, s) > 0 else WHITE,
                                                     bar=.66, sill=TIN, lip=LIP)
                                             for s in axes])
    crown(m, w, fine=False)
    w.face(m, ORANGE, at(9.0), w.length, BASE, FIRST)
    w.face(m, YARD, 0, at(9.0), BASE, FIRST, [window(m, w, s, .55, 79.2, 81.3, WHITE, bar=.66, sill=TIN, lip=LIP)
                                                for s in axes[:4]])
    rim(m, w, at(9.0), w.length, (0, 1))
    w.block(m, ORANGE, at(9.0), at(.12), BASE, 79.22, -.02, .05)
    w.block(m, 'metal_painted__5a3a36', at(9.0), at(.1), 79.22, 79.27, -.02, .12)
    w.block(m, WHITE, at(9.0), at(.1), 79.19, 79.22, .05, .125)
    w.line(m, shade(ORANGE, .9), [(at(2.45), 82.2, .04), (at(2.45), 79.27, .04)], .05)
    for k, row in enumerate(((PALE, at(6), at(4.2), 77.9, 79.1), (PALE, at(3.6), at(.6), 77.9, 79.15))):
        patch(m, w, *row, k + .3, .07)
    for k, row in enumerate(((shade(SIDE, .94), at(5.6), at(.4), 82.8, 86.2), (PEACH, at(4.5), at(.8), 86.9, 89.6))):
        patch(m, w, *row, k + 2.3, cell=.4)


def plain_side(m, w, axes, grade, turn, doors=()):
    """A side to the yard or to the neighbour (guess): plain windows, a door of the stairs."""
    for k, (lo, hi, y0, y1) in enumerate(((79.2, 81.3, BASE, FIRST), (LOW2, HIGH2, FIRST, SECOND),
                                          (LOW3, HIGH3, SECOND, TOP))):
        holes = []
        for s in axes:
            if s in doors and not k:
                low = grade(*w.at(s, .6)) + .15
                holes.append(door(m, w, s, .55, low, low + 2.4, light=.35))
                w.block(m, LEDGE, s - .9, s + .9, BASE, low - .01, 0, 1.0)
                w.block(m, 'roof_tin__6d7274', s - .95, s + .95, low + 2.62, low + 2.69, -.02, 1.05)
            else:
                holes.append(window(m, w, s, .55, lo, hi, BROWN if noise(k + 1, s) > 0 else WHITE, bar=.66,
                                    sill=TIN, lip=LIP))
        w.face(m, YARD, 0, w.length, y0, y1, holes)
    crown(m, w, turn, False)


def roof(m, plan):
    """Two hipped roofs of one pitch, plastered chimneys (guess)."""
    e = OVER
    hips(m, SLATE, plan, [(-e, DEEP + e, -e, LONG + e), (-e, REACH + e, -e, WING + e)], 90.96, PITCH)
    for u, v, wide in ((4.4, 6.0, .9), (5.0, 15.5, 1.3), (9.8, 21.0, .9), (17.5, 5.4, .9)):
        c, foot = plan(u, v), 91.5
        m.box('brick_old__9a6a55', c, plan.s, wide / 2, .3, foot, 94.3)
        m.box('plaster_worn__a39a8c', c, plan.s, wide / 2 + .07, .37, 94.3, 94.45, bottom=True)


def build(m, grade):
    plan = Plan()
    front = plan.wall((0, 0), (0, LONG))
    upper_front(m, front)
    ground_front(m, front, grade)
    front_balconies(m, front)
    canopy(m, front)
    door_porch(m, front, grade)
    shop_steps(m, front, grade)
    north(m, plan.wall((REACH, 0), (0, 0)), grade)
    plain_side(m, plan.wall((0, LONG), (DEEP, LONG)), (2.4, 6.0, 9.6, 12.8), grade, (1, 1))
    plain_side(m, plan.wall((DEEP, LONG), (DEEP, WING)), (2.0, 5.2, 8.4, 11.6, 14.8, 17.6), grade, (1, -1), (8.4,))
    plain_side(m, plan.wall((DEEP, WING), (REACH, WING)), (2.4, 6.2), grade, (-1, 1), (2.4,))
    plain_side(m, plan.wall((REACH, WING), (REACH, 0)), (4.05,), grade, (1, 1))
    roof(m, plan)
    pipe(m, front, .12, 90.9, grade(*front.at(.12, .3)), .62)
    pipe(m, front, 27.4, 90.9, grade(*front.at(27.4, .3)), .62, 'metal_painted__6b342e')
    ring = ((0, 0), (0, LONG), (DEEP, LONG), (DEEP, WING), (REACH, WING), (REACH, 0))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        plan.wall(a, b).solid(m, BASE, TOP)
    for u0, u1, v0, v1 in ((-5, -.3, -4, LONG + 1), (0, 10, -3.5, -.3)):
        keep_clear(m, grade, [plan(u0, v0), plan(u1, v0), plan(u1, v1), plan(u0, v1)])


SIGHTS = {'shevchenka-25': Sight('Житловий будинок на вулиці Шевченка, 25', WAY, build, replaces=(WAY,), reach=30)}
