"""Zarvanska 5 put together, and its neighbours: the rust house 5A in the yard (t_076), 5B with the white gable (t_075, t_082).

A guess: the back and the side of 5A; the number of bays and the door of 5B, whose street front is seen only at the
corner (t_075), and its yard side.
"""
import math

from front_kit import downpipe, patch, shifted
from rows_troitska import clear_wall, frames, stain
from town_kit import GLASS, IRON, PALE, UP, WHITE, Frame, Hole
from zarvanska_five import (BELT, LIFT, OCHRE_PIPE, RUST, SILL, SLOPE, SOUTH, WEST, slanted, south_front, west_front, yard_wall)
from zarvanska_parts import BROWN, SOOT, TIN, UPVC, cooler, corner_roof, dish, glazed, gutter, jambs, ledge, roof_light, stack

CLAY, NICHE, STAIN = 'plaster_worn__b0694a', 'plaster_worn__9e5a42', 'plaster_worn__8a6450'
GABLE, CREAM, TAN = 'plaster_worn__e6e1da', 'plaster_worn__f0e2ba', 'plaster_worn__e6bd88'
VERGE = 'metal_painted__4a2c28'
KNEE, STEEP = 1.95, 3.6                                # where the slopes of 5B bend: metres in and up from the eaves


def golden_house(m, ring, foot, floor, eave, top, grade):
    """Zarvanska 5: walls, courses that run round its corners, the roof with its stacks."""
    walls = frames(ring)
    back, west, south, end, low, yard = walls[0], *walls[2:7]
    for f in (back, west, south, end, low, yard):
        clear_wall(m, f, floor, eave)
    west_front(m, west, foot, floor, eave, grade)
    south_front(m, south, foot, floor, eave, grade)
    slanted(m, end, foot, floor, eave, grade)
    yard_wall(m, yard, [(s, 1.3 if s < 7 else .95) for s in (-7.4, -4.4, -1.4, 1.6, 4.6, 7.6)], foot, floor, eave, grade)
    yard_wall(m, back, [(s, 1.3) for s in (-3.6, 0, 3.6)], foot, floor, eave, grade)
    low.wall(m, RUST, -low.length / 2, low.length / 2, foot, eave)
    door, stair = WEST[3][0], SOUTH[1][0]
    pieces = [[west.a, west.at(door - .92)], [west.at(door + .92), ring[3], south.at(stair - .92)],
              [south.at(stair + .92), ring[4], ring[5]]]
    street = [ring[k] for k in (2, 3, 4, 5)]
    for line, y in zip(pieces, (floor + LIFT, floor, floor)):
        ledge(m, WHITE, line, (y - .08, y + .02, .11), (y + .02, y + .07, .07))
        ledge(m, WHITE, line, (floor + .76, floor + .85, .09))
    for line in ([west.a, west.at(door - .95)], [west.at(door + .95), *street[1:]]):
        ledge(m, WHITE, line, (floor + SILL, floor + SILL + .06, .08), (floor + SILL + .06, floor + SILL + .11, .13))
    ledge(m, WHITE, street, (floor + BELT, floor + BELT + .16, .09), (floor + BELT + .16, floor + BELT + .23, .13))
    ledge(m, WHITE, street, (floor + 7.18, floor + 7.31, .06), (floor + 7.31, floor + 7.41, .11))
    around = [ring[k] for k in (2, 3, 4, 5, 6, 0, 1)]
    ledge(m, WHITE, around, (eave - .6, eave - .5, .08), (eave - .5, eave - .34, .18), (eave - .34, eave - .22, .27),
          (eave - .22, eave - .1, .4))
    golden_roof(m, ring, around, west, south, eave)
    h = south.length / 2
    for f, s, mat in ((west, -west.length / 2 + .25, 'metal_painted__c9c9c4'), (west, west.length / 2 - .2, TIN),
                      (south, SOUTH[3][0] + 1.5, OCHRE_PIPE), (south, SOUTH[7][0] + 1.5, OCHRE_PIPE), (south, h - .3, TIN)):
        downpipe(m, f, s, grade(*f.at(s, .2)), eave, mat)
    patch(m, west, 'plaster_worn__b9b0a2', west.length / 2 - .68, floor + 5.3, .52, .68)


def golden_roof(m, ring, around, west, south, eave):
    """Slate over both wings, louvred lights and whitewashed stacks where the photographs show them."""
    slate = 'roof_slate__8a867c'
    m.groups.pop(slate)
    k = 13.6 / south.length
    turn = (ring[3][0] + (ring[4][0] - ring[3][0]) * k, ring[3][1] + (ring[4][1] - ring[3][1]) * k)
    inner = west.at(west.length / 2 - 12.35)
    low = corner_roof(m, [ring[1], ring[2], ring[3], turn], [inner, *ring[3:7]], 4, eave, SLOPE, slate, flat=.783)
    edge, top = shifted(around, .45), eave + 6.15 * SLOPE
    h = west.length / 2 - .12
    m.beam(PALE, west.p(-h, eave + .1, 0), west.p(-h, eave + .1 + 6.7 * SLOPE, -6.7), .24, .16)
    for a, b in zip(edge, edge[1:]):
        gutter(m, a, b, low)
    for f, s, inset in ((west, -5.9, 1.9), (west, 3.95, 1.9), (south, SOUTH[2][0] - .2, .7)):
        roof_light(m, f, s, eave, inset, SLOPE)
    for s, half in ((-2.3, .34), (1.35, .3)):
        stack(m, west, s, 2.15, half, .62, eave + .5, eave + 2.15)
    stacks = ((west, -5.5, 5, .55, .34, .65),
              (south, SOUTH[2][0] + .22, 6.6, .4, .4, .75), (south, SOUTH[4][0], 5.2, .42, .36, .5),
              (south, SOUTH[5][0] + 1, 8.6, .8, .3, .6), (south, SOUTH[7][0] + 1, 5.6, 1.1, .32, .65),
              (south, SOUTH[8][0] + 1.4, 5.4, .55, .36, .65))
    for f, s, depth, half, thick, high in stacks:
        stack(m, f, s, depth, half, thick, eave + .8, top + high)
    dish(m, west.at(-4.85, -2.5), eave + 1.3, (-.3, .95), .5)
    dish(m, south.at(SOUTH[4][0] - .46, -5.2), top + .2, (-.3, .95), .36)


def close_foot(m, ring, whole, ends, foot, floor):
    """The generator's stone foot stands 6 cm out of every wall by itself: it is joined round the `whole`
    corners, and closed at `ends`, corners where only the wall before (-1) or after (1) them has a foot."""
    mat, n = 'stone_rubble__8f897c', len(ring)
    for k in whole:
        a, p, b = ring[k - 1], ring[k], ring[(k + 1) % n]
        tip, f, g = shifted([a, p, b], .06)[1], Frame(a, p), Frame(p, b)
        u, v = f.at(f.length / 2, .06), g.at(-g.length / 2, .06)
        m.panel(mat, u, tip, foot, floor)
        m.panel(mat, tip, v, foot, floor)
        m.face(mat, [(x, floor, z) for x, z in (p, u, tip, v)], UP)
    for k, side in ends:
        p, f = ring[k], Frame(ring[k - 1], ring[k]) if side < 0 else Frame(ring[k], ring[(k + 1) % n])
        q = f.at(-side * f.length / 2, .06)
        m.panel(mat, *((q, p) if side < 0 else (p, q)), foot, floor)


class LowArch(Hole):
    """An opening under a flat segment of a circle."""

    def top(self, grow=0.0, steps=14):
        half, rise = self.w / 2 + grow, self.arch + grow
        radius = (half ** 2 + rise ** 2) / (2 * rise)
        places = [half * (1 - 2 * k / steps) for k in range(steps + 1)]
        spring = self.y + self.h - self.arch
        return [(self.s + x, spring + rise - radius + math.sqrt(radius ** 2 - x ** 2)) for x in places]


def rust_house(m, ring, foot, floor, eave, top, grade):
    """5A: two blind arches with a door and a window, a gas pipe, three odd windows over it."""
    f = frames(ring)[3]
    clear_wall(m, f, floor, eave)
    close_foot(m, ring, (1, 2), ((3, -1), (0, 1)), foot, floor)
    h = f.length / 2
    arches = [LowArch(-1.9, floor - 1.3, 2.86, 4.35, .75, NICHE, .32), LowArch(3.13, floor - 1.3, 3.15, 4.35, .7, NICHE, .32)]
    m.panel(CLAY, f.at(-h), f.at(h), foot, floor + 3.3, arches)
    lit = [(-1.85, floor + 4.2, 1.06, 1.9, 0, BROWN, ()), (3.1, floor + 4.15, 1.16, 1.98, 0, UPVC, ())]
    glazed(m, f, CLAY, (-h, h), floor + 3.3, eave, lit, [(-5.8, floor + 4.2, .45, 1.95, 0, SOOT, .12)])
    ground = grade(*f.at(-1.9, .3))
    recess(m, f, floor, ground)
    m.beam(OCHRE_PIPE, f.p(-h, floor + 3.16, .12), f.p(h + .3, floor + 3.16, .12), .06)
    for k in range(6) if m.full else ():
        s = -h + .8 + k * (f.length - 1.6) / 5
        m.beam(IRON, f.p(s, floor + 3.0, .02), f.p(s, floor + 3.14, .12), .03)
    ledge(m, PALE, [ring[1], ring[2], ring[3], ring[0]], (eave - .52, eave - .4, .07), (eave - .4, eave - .24, .16),
          (eave - .24, eave - .1, .3))
    f.block(m, PALE, -3.4, -.4, foot, ground + .14, .02, 1.05)
    if m.full:
        weather(m, f, floor)
    stacks = ((-1.1, 5.0, .38, .34, .75, 'plaster_worn__8d8478'), (.4, 4.6, .52, .36, .8, 'plaster_worn__948b80'),
              (2.2, 3.4, .27, .3, .85, 'brick_old__8a5f4c'), (-4.5, 4.6, .5, .3, .15, 'plaster_worn__6f6a64'))
    for s, depth, half, thick, high, mat in stacks:
        stack(m, f, s, depth, half, thick, eave + .6, top + high, mat, 'stone_plinth__8d897d')
    m.beam(TIN, f.p(-3.75, eave + 1, -4.6), f.p(-3.75, top + 1.1, -4.6), .16)
    roof_light(m, f, -4.0, eave, 1.3, math.tan(math.radians(23)), .8, .5, .4)
    dish(m, f.at(1.9, -3.4), top + .35, (-.6, .8), .4)


def recess(m, f, floor, ground):
    """The door and the window at the back of the two arches."""
    o = -.31 if m.full else .05
    f.block(m, BROWN, -2.3, -1.32, ground + .1, floor + 1.86, o, o + .06)
    f.block(m, GLASS, 2.52, 3.74, floor + .3, floor + 1.95, o, o + .03)
    if not m.full:
        return
    f.block(m, 'wood_planks__7a4a2a', -1.85, -1.4, ground + .14, floor + 1.78, -.27, -.2)
    bars = ((2.5, 2.58, .3, 1.95), (3.68, 3.76, .3, 1.95), (3.08, 3.16, .3, 1.42),
            (2.5, 3.76, 1.38, 1.46), (2.5, 3.76, 1.89, 1.97), (2.5, 3.76, .28, .36))
    for l, r, y0, y1 in bars:
        f.block(m, UPVC, l, r, floor + y0, floor + y1, -.3, -.23)
    f.block(m, WHITE, 2.42, 3.84, floor + .2, floor + .28, -.31, -.12)


def weather(m, f, floor):
    """A grey damp foot with an uneven edge between the arches."""
    h = f.length / 2
    for l, r in ((-h + .02, -3.42), (-.4, 1.48), (4.78, h - .02)):
        n = max(3, round((r - l) / .16)) if m.full else 3
        places = [l + (r - l) * k / n for k in range(n + 1)]
        line = [(s, floor + .22 + .12 * math.sin(2.3 * s + l) + .05 * math.sin(7 * s)) for s in places]
        f.shape(m, STAIN, [(l, floor - 1.4), (r, floor - 1.4), *line[::-1]], .025)


def mansard_front(m, f, foot, floor, eave, grade):
    """The street side: nine bays and a dormer over each. t_075 shows the last of them, 1.3 m from the corner, with its
    surrounds, sills and short upper moulding; the count follows from the step of the dormers, the door is a guess."""
    clear_wall(m, f, foot - 1, eave)
    h, bays = f.length / 2, [f.length * ((k + .5) / 9 - .5) for k in range(9)]
    row = lambda y, skip=None: [(s, floor + y, 1.1, 1.75, 0, BROWN, (.34,)) for s in bays if s != skip]
    door = bays[4]
    glazed(m, f, 'plaster_worn__cd8f5e', (-h, h), floor, floor + 3.45, row(.77, door), [(door, floor, 1.15, 2.35, 0, SOOT, .25)])
    glazed(m, f, 'plaster_worn__ecdcb0', (-h, h), floor + 3.45, eave, row(4.19) + row(7.8))
    f.block(m, PALE, door - .8, door + .8, foot, floor - .03, -.02, .45)
    for s in bays:
        roof_light(m, f, s, eave, .32, STEEP / KNEE, .74, .95, .62, 'roof_metal_tile__5c3532', 'wood_planks__8a5030', True)
        for y in (4.19, 7.8) if m.full else ():
            jambs(m, f, s, floor + y, 1.1, 1.73, .17, .03, TAN)
    f.block(m, CREAM, h - .55, h - .01, floor + 3.5, eave - .4, -.03, .04)
    for y, end in ((4.08, h - .62), (7.69, h - .62), (10.4, h - .02)):
        f.block(m, TAN, -h + .02, end, floor + y, floor + y + .09, -.03, .08)


def mansard(m, ring, foot, floor, eave, top, grade):
    """5B: the white fire gable over number 5 with one small window; cream storeys to the street."""
    stain(m)
    close_foot(m, ring, (1, 2, 3), ((4, -1),), foot, floor)
    f = Frame(ring[4], ring[1])
    h, line = f.length / 2, [ring[k] for k in (1, 2, 3, 4)]
    steep = eave + STEEP
    f.shape(m, GABLE, [(-h, floor + 7.4), (h, floor + 7.4), (h, eave), (h - KNEE, steep),
                       (0, top + .02), (KNEE - h, steep), (-h, eave)], .06, .04)
    edge = [(-h - .12, eave - .15), (KNEE - h, steep + .08), (0, top + .12), (h - KNEE, steep + .08), (h + .12, eave - .15)]
    for a, b in zip(edge, edge[1:]):
        m.beam(VERGE, f.p(a[0], a[1], .1), f.p(b[0], b[1], .1), .26, .16)
    s, y = -4.2, eave + 2.2
    f.block(m, GLASS, s - .38, s + .38, y, y + 1.05, .05, .08)
    jambs(m, f, s, y, .7, 1.0, .07, .11, BROWN)
    if m.full:
        f.block(m, BROWN, s - .42, s + .42, y - .06, y, .03, .13)
        cooler(m, f, s + .1, y - .85)
        cooler(m, f, s + 1.3, y + .2)
    ledge(m, CREAM, line, (eave - .45, eave - .32, .08), (eave - .32, eave - .1, .16))
    for k in (3.45, 6.85):
        ledge(m, TAN, line, (floor + k - .16, floor + k - .06, .05), (floor + k - .06, floor + k + .06, .1))
    west = frames(ring)[3]
    mansard_front(m, west, foot, floor, eave, grade)
    downpipe(m, west, west.length / 2 - .3, grade(*west.at(west.length / 2 - .3, .2)), eave, IRON)
    for a, b in ((line[0], line[1]), (line[2], line[3])):
        g = Frame(a, b)
        m.beam(VERGE, g.p(-g.length / 2, eave - .2, .27), g.p(g.length / 2, eave - .2, .27), .14)

