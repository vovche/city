"""The former commercial bank, now the college of culture and arts, Zarvanska street 3 (OpenStreetMap way 274533217).

Two storeys, a round corner with a zinc dome to the crossing with Mykhailivskyi lane, a middle part of six tall windows
over a wide door and two shop windows, a southern part with a balcony that stands 3.1 m forward. Places and heights were
found by least squares from photographs bank/05, 09, 10, 11 and 13 together (about 150 points, mean error 2-3 pixels); the
mapped front, 26.8 m long, gave the scale: floor of the hall to cornice 9.9 m, tip of the dome 14.8 m. State of
2025-2026 (06, 07, 08): no aerial on the southern roof, plaster fallen from the attic there and from the cornice beside
the dome. The lane side is pale yellow, white upstairs; behind it a plainer yellow wing 0.7 m back (05, 13).
guess: the south wall past its corner (01 shows one arched window, a pipe and plain orange plaster), the east side, the
low roof over the middle, the last 3 m of the mapped depth, which no view shows beyond the end of the wing.
Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

from boys_gymnasium_kit import band, guard, offset, quad, tube
from commercial_bank_parts import (COURSES, CREAM, EDGE, FRAME, GLASS, ORANGE, PIPE, TIN, WHITE, YELLOW, Side, courses, dentils,
                                   frieze, hoods, pilaster, place, slab)
from commercial_bank_top import attics, pyramid, roofs
from commercial_bank_tower import tower
from commercial_bank_wear import beside_dome, mouldings
from commercial_bank_windows import Basket, bars, bay_window, capped_window, surround, tall_window
from commercial_bank_yard import balcony, garden
from sight_kit import Frame, Hole, Mesh, Sight, walls

WAY, FLOOR = 274533217, 44.75
SETBACK = 3.14                                       # the wall of the middle part behind the mapped front
NORTH, INNER, SOUTH = 1.62, 20.43, 26.82             # lane wall, inner corner, south wall along the front
REAR, WING, WING_END, END = -14.57, 2.36, -21.05, -24.29
MAIN = [(NORTH, 0), (INNER, 0), (INNER, SETBACK), (SOUTH, SETBACK), (SOUTH, REAR), (NORTH, REAR)]
BACK = [(WING, WING_END), (WING, REAR), (SOUTH, REAR), (SOUTH, END), (4.9, END), (4.9, WING_END)]
STRING = [(0, 3.32), (.12, 3.38), (.15, 3.52), (.32, 3.64), (.35, 3.76), (0, 3.86)]
LEDGE = [(0, 4.4), (.09, 4.45), (.11, 4.53), (0, 4.58)]


def front(m, low):
    """The middle part: six tall windows in three bays over the door and two wide windows."""
    f, end = Side(MAIN[0], MAIN[1]), INNER - NORTH
    at = lambda *places: [s - NORTH for s in places]
    left, door, right = at(7.68, 12.27, 16.83)
    holes, taken = [], []
    for s, y, w, h in ((left, .85, 2.19, 1.9), (door, 0, 2.5, 2.75), (right, .85, 2.19, 1.9)):
        taken.append(surround(m, f, s, y, w, h))
        holes.append(Hole(s, y, w, h, back=GLASS, deep=.25))
    for s in (left, right):
        bars(m, f, s, .85, 2.19, 1.9, [(-.45, 0, 1.4), (.45, 0, 1.4)], [1.38], o=-.2)
    entrance(m, f, door)
    f.panel(m, ORANGE, 0, end, low, 3.6, holes)
    f.panel(m, WHITE, 0, end, 3.6, 8.5, [bay_window(m, f, s) for s in at(6.7, 8.73, 11.27, 13.29, 15.79, 17.83)])
    f.panel(m, ORANGE, 0, end, 8.5, 9.9)
    piers = at(4.57, 5.24, 10.02, 14.61, 19.09, 19.8)
    for s in piers:
        pilaster(m, f, s, .42 if s in piers[2:4] else .48, bare=s in piers[:2])
    wide = [(piers[0] - .3, piers[1] + .3), (piers[2] - .42, piers[2] + .42), (piers[3] - .42, piers[3] + .42),
            (piers[4] - .3, piers[5] + .3)]
    courses(m, f, 2.4, end, COURSES[:5], [*taken, *wide])
    courses(m, f, 2.4, end, COURSES[5:], [(a + .15, b - .15) for a, b in taken] + wide)
    for a, b in wide:
        slab(m, f, ORANGE, a, b, .62, 3.34, .05)
        courses(m, f, a - .03, b + .03, COURSES, o=.1)
    for a, b in ((2.4, door - 1.6), (door + 1.6, end)):
        slab(m, f, CREAM, a, b, low, .57, .06)
    if m.full:
        beside_dome(m, f, lambda s: s - NORTH, at(7.8, 10.05, 12.33, 14.61, 16.87, 19.09))
    else:
        frieze(m, f, 2.4, end, ())


def entrance(m, f, s):
    """Brown doors of two pale panes, side lights and a wide pane above."""
    if not m.full:
        return
    o = -.2
    bars(m, f, s, 0, 2.5, 2.75, [(-.75, 0, 2.7), (.75, 0, 2.7), (0, 0, 2.05)], [2.05], .1, o)
    for u, w in ((-1.0, .42), (1.0, .42), (-.375, .66), (.375, .66)):
        quad(m, f, FRAME, s + u - w / 2, s + u + w / 2, .02, .72, o + .005)
        if w > .5:
            quad(m, f, 'glass__a9b3b4', s + u - .24, s + u + .24, .8, 1.98, o + .005)
            for a, b in ((-.33, -.24), (.24, .33)):
                quad(m, f, FRAME, s + u + a, s + u + b, .72, 2.05, o + .015)


def lane_side(m, low):
    """Four windows in two pairs on each floor between paired pilasters."""
    f = Side(MAIN[5], MAIN[0])
    end = f.length
    at = lambda *depths: [end - d for d in depths]
    holes, taken = [], []
    for s in at(12.33, 10.46, 7.23, 5.32):
        taken.append(surround(m, f, s, .75, .7, 1.95, .24, .07, .3))
        bars(m, f, s, .75, .7, 1.95, [(0, 0, 1.4)], [1.38])
        holes.append(Hole(s, .75, .7, 1.95, back=GLASS, deep=.1))
    f.panel(m, YELLOW, 0, end, low, 3.6, holes)
    upper = [bay_window(m, f, s, YELLOW, 1.05, False) for s in at(12.26, 10.36, 7.18, 5.3)]
    f.panel(m, WHITE, 0, end, 3.6, 8.5, upper, edge=YELLOW)
    f.panel(m, YELLOW, 0, end, 8.5, 9.9)
    for s in at(14.2, 13.42, 9.04, 8.28, 4.05, 3.45):
        pilaster(m, f, s, .42, inset=WHITE)
    courses(m, f, 0, end - 1.5, COURSES[:5], taken)
    hoods(m, f, 0, end - 1.5, taken)
    slab(m, f, CREAM, 0, end - 1.5, -.35, .64, .06)
    slab(m, f, 'stone_rubble__a39c8c', 0, end - 1.5, low, -.35, .1)
    for s in at(13.8, 12.33, 11.4, 10.46, 8.7, 7.23, 6.3, 5.32, 3.9) if m.full else ():
        quad(m, f, WHITE, s - .4, s + .4, .1, .56, .08)
        quad(m, f, CREAM, s - .31, s + .31, .17, .47, .1)
    frieze(m, f, 0, end - 1.5, at(14.2, 13.42, 11.35, 9.04, 8.28, 6.2, 4.05))


def southern_part(m, low):
    """The part with the balcony: a wide arched door upstairs, two narrow windows below."""
    f = Side(MAIN[2], MAIN[3])
    end, holes, taken = f.length, [], []
    for s in (2.34, 4.12):
        taken.append(surround(m, f, s, .75, .72, 2.0, .28, .08, .3))
        bars(m, f, s, .75, .72, 2.0, [(0, 0, 1.4)], [1.38])
        slab(m, f, 'metal_painted__7b7f82', s - .75, s + .75, .62, .67, .16)
        holes.append(Hole(s, .75, .72, 2.0, back=GLASS, deep=.1))
    f.panel(m, ORANGE, 0, end, low, 3.6, holes)
    mid, w, h = 3.2, 2.6, 3.2
    bars(m, f, mid, 3.9, w, h - .85, [(-.68, 0, 3.15), (.68, 0, 3.15), (0, 0, 1.75)], [1.72, 2.25], .1, -.15)
    if m.full:
        for k in (-1, 1):                                 # the side lights stand on a parapet
            quad(m, f, WHITE, mid + k * .99 - .28, mid + k * .99 + .28, 3.93, 4.4, -.1)
        quad(m, f, FRAME, mid - .62, mid + .62, 3.93, 4.35, -.1)
    door = Basket(mid, 3.9, w, h, .85, back=GLASS, deep=.2)
    for grow, more, o in ((0, .36, .08), (.1, .25, .12)) if m.full else ((0, .36, .08),):
        door.border(m, f, grow, more, o)
    f.panel(m, ORANGE, 0, end, 3.6, 9.9, [door])
    if m.full:
        hood(m, f, mid)
    slab(m, f, WHITE, mid - .1, mid + .1, 7.12, 7.75, .16)
    for y in (4.9, 5.72):
        courses(m, f, -.05, end + .05, [y], [(mid - 1.6, mid + 1.6)], .05)
    courses(m, f, -.05, end + .05, COURSES[:5], taken, .05)
    hoods(m, f, -.05, end + .05, taken, o=.05)
    slab(m, f, CREAM, -.06, end + .06, low, .0, .1)
    slab(m, f, WHITE, -.04, end + .04, .0, .62, .05)
    for a, b in ((.3, 1.4), (1.85, 2.85), (3.63, 4.63), (5.0, 6.1)) if m.full else ():
        quad(m, f, CREAM, a, b, .14, .5, .07)
    for a, b in ((.25, 1.05), (5.6, 6.15)) if m.full else ():
        quad(m, f, WHITE, a, b, 3.98, 4.32, .02)
        quad(m, f, ORANGE, a + .07, b - .07, 4.05, 4.25, .04)
    frieze(m, f, 0, end, (.35, 1.72, 4.7, 6.04))
    balcony(m, f)
    inner = Side(MAIN[1], MAIN[2])
    wide = inner.length
    inner.panel(m, ORANGE, 0, wide, low, 9.9)
    courses(m, inner, 0, wide + .05, COURSES, o=.05)
    courses(m, inner, 0, wide + .05, (4.9, 5.72), o=.05)
    slab(m, inner, CREAM, 0, wide + .1, low, .6, .06)
    frieze(m, inner, 0, wide, (wide - .35,))


def hood(m, f, s):
    """The moulding over the balcony door that rises round a garland."""
    rise = [(-1.72, 7.86), (-.95, 7.86), (-.6, 8.06), (0, 8.2), (.6, 8.06), (.95, 7.86), (1.72, 7.86)]
    top = [(s + x, y + .24) for x, y in rise]
    f.shape(m, WHITE, [(s + x, y) for x, y in rise] + top[::-1], .36, .36)
    f.shape(m, CREAM, [(s - .8, 7.72), (s + .8, 7.72), (s + .6, 8.0), (s, 8.14), (s - .6, 8.0)], .1, .1)
    for k in range(-2, 3):
        x, y = s + k * .24, 7.9 - abs(k) * .05
        f.shape(m, WHITE, [(x - .12, y), (x, y - .09), (x + .12, y), (x, y + .1)], .15, .05)


def south_side(m, low):
    """Plain orange plaster with white corner blocks: 01; the windows past the first are a guess."""
    f = Side(MAIN[3], MAIN[4])
    upper = [tall_window(m, f, s, 4.62, .85, 2.35) for s in (8.0, 11.2, 14.6)]
    lower = [tall_window(m, f, s, .8, .8, 1.95) for s in (8.0, 11.2, 14.6)]
    f.panel(m, ORANGE, 0, f.length, low, 3.6, lower)
    f.panel(m, ORANGE, 0, f.length, 3.6, 9.9, upper)
    courses(m, f, -.05, .75, COURSES, o=.05)
    courses(m, f, -.05, .75, (4.9, 5.72), o=.05)
    slab(m, f, CREAM, -.1, f.length, low, .4, .08)
    frieze(m, f, 0, f.length, (.35,))


def plain_wall(m, a, b, low, mat, places):
    """A wall of the rear wing: arched windows on both floors, two bands, a stone foot."""
    f = Side(a, b)
    f.panel(m, mat, 0, f.length, low, 3.4, [capped_window(m, f, s) for s in places])
    f.panel(m, mat, 0, f.length, 3.4, 9.0, [tall_window(m, f, s, 4.2, .95, 2.2) for s in places])
    slab(m, f, 'stone_rubble__a39c8c', -.1, f.length + .1, low, .1, .1)
    if places and mat == YELLOW:
        dentils(m, f, 0, f.length, 8.27)
        slab(m, f, WHITE, 0, f.length, 4.06, 4.18, .09)
    for s in places if m.full else ():
        slab(m, f, 'plain__1b1a18', s - .35, s + .35, -1.35, -.75, .12)


def rear_wing(m, low):
    a, b, c, d, e, g = BACK
    plain_wall(m, a, b, low, YELLOW, (1.41, 5.51))
    plain_wall(m, c, d, low, ORANGE, (2.4, 6.6))
    plain_wall(m, d, e, low, YELLOW, [2.4 + 3.45 * k for k in range(6)])
    plain_wall(m, e, g, low, YELLOW, ())
    plain_wall(m, g, a, low, YELLOW, ())
    band(m, WHITE, BACK, [(0, 3.2), (.1, 3.24), (.12, 3.4), (0, 3.45)], gaps=(1,))
    band(m, WHITE, BACK, [(0, 7.62), (.08, 7.66), (.12, 7.85), (.24, 7.95), (0, 8.0)], gaps=(1,))
    band(m, WHITE, BACK, [(0, 8.5), (.12, 8.55), (.4, 8.62), (.45, 8.8), (.58, 8.95), (0, 9.0)], gaps=(1,))
    band(m, EDGE, BACK, [(0, 8.95), (.62, 8.96), (.62, 9.02), (.54, 9.03)], gaps=(1,))
    band(m, TIN, BACK, [(.54, 9.03), (-.1, 9.1)], gaps=(1,))


def pipes(m, ground):
    """Zinc rain pipes: straight in front of the string course on short brackets, then out round the cornice."""
    for x, z, u, v, top, side in ((4.44, .55, 5.0, .75, 9.6, (0, -1)), (INNER - .43, .43, INNER - .75, .75, 9.6, (0, -1)),
                                  (NORTH - .43, REAR + .15, NORTH - .75, REAR + .1, 9.6, (1, 0)),
                                  (NORTH - .43, -3.1, NORTH - .75, -3.64, 9.6, (1, 0)),
                                  (WING - .21, WING_END + .2, WING - .72, WING_END + .1, 8.7, (1, 0)),
                                  (SOUTH + .43, -1.2, SOUTH + .75, -1.2, 9.6, (-1, 0))):
        tube(m, PIPE, [(x, ground(x, z) + .1, z), (x, top - 1.25, z), (u, top - .4, v), (u, top + .3, v)])
        for y in (1.7, 4.8, 7.4) if m.full else ():
            m.beam(PIPE, (x, y, z), (x + side[0] * .5, y, z + side[1] * .5), .03)


def build(m, grade):
    near = [min(walls(WAY), key=lambda p: math.dist(p, q)) for q in ((44.35, -329.38), (50.15, -303.19))]
    line = Frame(*near)                                  # the mapped front, from the lane to the south
    street = Frame(line.at(-line.length / 2, -SETBACK), line.at(line.length / 2, -SETBACK))
    ground = lambda x, z: grade(*street.at(x - street.length / 2, z)) - FLOOR
    own = Mesh(m.full)
    low = min(ground(*p) for p in MAIN + BACK) - .9
    front(own, low)
    lane_side(own, low)
    southern_part(own, low)
    south_side(own, low)
    rear_wing(own, low)
    band(own, WHITE, MAIN, STRING)
    mouldings(own, MAIN, lambda k: Side(MAIN[k], MAIN[(k + 1) % 6]))
    for k in (0, 1, 2, 3, 5):
        ledge(own, k)
    rear = Side(MAIN[4], MAIN[5])
    rear.panel(own, YELLOW, 0, SOUTH - WING, 8.5, 9.9)
    rear.panel(own, YELLOW, SOUTH - WING, SOUTH - NORTH, low, 9.9)
    roofs(own, MAIN, BACK, offset)
    attics(own)
    pyramid(own)
    tower(own, low)
    pipes(own, ground)
    guard(own, MAIN, low, 9.8)
    guard(own, BACK, low, 9.0)
    garden(own, ground)
    place(m, own, street, FLOOR)


def ledge(m, k):
    """The thin moulding under the sills upstairs."""
    f = Side(MAIN[k], MAIN[(k + 1) % 6])
    for s0, s1 in ((0, 1.5), (4.9, f.length)) if k == 2 else ((0, f.length),):
        slab(m, f, WHITE, s0, s1, 4.42, 4.56, .1)


SIGHTS = {'commercial-bank': Sight('Будинок комерційного банку, коледж культури і мистецтв', WAY, build,
                                  replaces=(WAY,), reach=45)}
