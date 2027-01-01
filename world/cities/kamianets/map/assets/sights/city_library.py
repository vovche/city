"""The city library, Kniaziv Koriatovychiv street 3: once the house of the bank's staff, OpenStreetMap way 103475063.

Three storeys, five axes to the street, three on the yard side; rusticated golden ground floor, pale yellow blocks above,
white stucco: gables over the first floor, hoods over the second. Green balcony door in the middle, the entrance in the
fifth axis, a blind window above it. Photographs a-kor-3/00 (2015), 01 (2013), 02 (2014), a-kor-1/01 (night, 2013) and 06
(2016) were fitted together (about 200 points, mean error 2-3 pixels; roof corners and chimneys meet within 12 cm). State
of 2015-2016. The mapped depth of 16.44 m gave the scale; the house is then 19.6 m long, not 25.2 as mapped, and the gap to
the bank in 01 and 06 puts it at the east end of the outline. The mapped rest is the yard with its four gate piers (06).
guess: the east and north walls (the same rustic work, a blind niche only where the bank of earth leaves room), the lower part
of the sheet-metal gate behind the parked cars, the back slope of the roof. Left out: the board, the street sign, the aerial.
Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

from boys_gymnasium_kit import band, guard, offset, quad
from city_library_parts import (BASE, FIRST, GOLD, GROUND, HALF, JOINT, ORANGE, SECOND, UPPER, WHITE, balcony_door, blind,
                                blocks, dressed, front_door, rustic, window)
from city_library_yard import balcony, canopy, fence, hut, lamps, plinth, rain_pipe
from commercial_bank_parts import Side, place, slab
from sight_kit import UP, Frame, Sight, walls

WAY = 103475063
Y = 49.45                                             # sills of the first floor over the zero of the map
LONG, DEEP = 19.57, 16.44
RING = [(0, 0), (LONG, 0), (LONG, -DEEP), (0, -DEEP)]
AXES = (2.12, 5.95, 9.87, 13.75, 17.52)
YARD = (4.31, 8.18, 12.0)                             # blind, narrow and real windows from the back corner
DOOR, DOOR_FOOT = 17.6, -5.1
TIN, EDGE, SLIT = 'roof_tin__a3968b', 'metal_painted__5d6b68', 'wood_planks__7a5a45'
BROKEN = 'plaster_worn__5c4636'                        # bare laths and brick where the cornice has fallen off
CHIMNEY, CAP = 'plaster_worn__cfc4b4', 'stone_plinth__a89c8c'
EAVES, RIDGE, OUT = 8.56, 11.95, .52


def walls_of(m, f, low, lower, upper):
    """The two zones of a wall: golden under the belt, pale over it."""
    if not m.full:                                        # from afar the foot has no sides: the wall itself is stone there
        f.panel(m, BASE, 0, f.length, low, -4.2)
    f.panel(m, GOLD, 0, f.length, low if m.full else -4.2, -1.05, lower)
    f.panel(m, JOINT if m.full else UPPER, 0, f.length, -1.05, 8.3, upper)
    quad(m, f, UPPER, 0, f.length, -.84, -.22, .02)
    quad(m, f, UPPER, 0, f.length, 7.7, 8.1, .02)


def street_front(m, low):
    f = Side(RING[0], RING[1])
    lower = [window(m, f, s, GROUND) for s in AXES[:4]] + [front_door(m, f, DOOR, DOOR_FOOT, -1.79)]
    upper, covered = [], []
    for k, s in enumerate(AXES):
        upper.append(window(m, f, s, SECOND))
        covered += dressed(m, f, s)
        if k == 2:
            upper.append(balcony_door(m, f, s, -.8))
        else:
            upper.append(blind(s, FIRST, UPPER) if k == 4 else window(m, f, s, FIRST))
    walls_of(m, f, low, lower, upper)
    blocks(m, f, AXES, covered, 0, 7.42)
    taken = [(s - HALF, s + HALF) for s in AXES[:4]] + [(DOOR - .6, DOOR + .6)]
    rustic(m, f, taken)
    plinth(m, f, low, taken[4:], 'plaster_worn__d6d2c6', (.1, .1))
    f.block(m, BASE, DOOR - .75, DOOR + .75, low, DOOR_FOOT - .02, -.15, .42)
    for k in (-1, 1):                                     # the white jambs of the balcony door cross the sill belt
        a, b = sorted((AXES[2] + k * HALF, AXES[2] + k * .92))
        slab(m, f, WHITE, a, b, -.8, .02, .16)
    balcony(m, f)
    canopy(m, f, DOOR)
    lamps(m, f, (.55, 4.05, 7.9, 11.8, 15.6, 18.9))


def yard_side(m, low):
    """The west wall: a blind axis, a narrow one of the stairs without stucco, a real one."""
    f = Side(RING[3], RING[0])
    dead, slit, live = YARD
    lower = [blind(dead, GROUND, GOLD), window(m, f, slit, GROUND, .54, SLIT), window(m, f, live, GROUND)]
    upper = [blind(dead, FIRST, UPPER), blind(dead, SECOND, UPPER)]
    for floor in (FIRST, SECOND):
        upper += [window(m, f, slit, floor, .54, SLIT), window(m, f, live, floor)]
    walls_of(m, f, low, lower, upper)
    covered = [*dressed(m, f, dead), *dressed(m, f, live), *((slit - .27, slit + .27, *floor) for floor in (FIRST, SECOND))]
    blocks(m, f, YARD, covered, 0, 7.42)
    rustic(m, f, [(dead - HALF, dead + HALF), (slit - .27, slit + .27), (live - HALF, live + HALF)])
    plinth(m, f, low, (), ORANGE)
    lamps(m, f, (1.0, 6.2, 14.2))


def hidden_side(m, a, b, low, axes, ground):
    """guess: the same rhythm; on the ground floor blind niches where the slope leaves room for them."""
    f = Side(a, b)
    free = [s for s in axes if max(ground(*f.at(s + k, .3)) for k in (-.6, .6)) < GROUND[0] + 1.1]
    lower = [blind(s, GROUND, GOLD) for s in free]
    upper = [window(m, f, s, floor) for s in axes for floor in (FIRST, SECOND)]
    walls_of(m, f, low, lower, upper)
    covered = [place for s in axes for place in dressed(m, f, s)]
    blocks(m, f, axes, covered, 0, 7.42)
    rustic(m, f, [(s - HALF, s + HALF) for s in free], [(s - HALF, s + HALF) for s in axes if s not in free])
    plinth(m, f, low, (), None, (.1, .1) if a[1] == b[1] else (0, 0))


def mouldings(m):
    """The belt over the ground floor, the one under the sills, the band under the frieze and the cornice."""
    full = m.full
    band(m, WHITE, RING, [(0, -1.34), (.06, -1.32), (.07, -1.24), (.13, -1.2), (.15, -1.08), (.24, -1.0), (.27, -.9), (0, -.84)]
         if full else [(0, -1.34), (.27, -.95), (.28, -.9)])
    band(m, EDGE, RING, [(.27, -.9), (.3, -.9), (.3, -.875), (.02, -.8)] if full else [(.28, -.9), (0, -.8)])
    band(m, WHITE, RING, [(0, -.26), (.05, -.24), (.07, -.17), (.12, -.13), (.14, -.03), (0, .0)]
         if full else [(0, -.26), (.14, -.03), (0, 0)])
    band(m, WHITE, RING, [(0, 7.4), (.06, 7.42), (.08, 7.5), (.14, 7.55), (.2, 7.66), (0, 7.71)]
         if full else [(0, 7.4), (.2, 7.66), (0, 7.7)])
    band(m, WHITE, RING, [(0, 8.02), (.05, 8.04), (.07, 8.12), (.2, 8.2), (.36, 8.24)] if full else [(0, 8.02), (.36, 8.24)])
    crown(m, [(.36, 8.24), (.37, 8.34), (.43, 8.4), (OUT - .03, 8.5)] if full else [(.36, 8.24), (OUT - .03, 8.5)])
    band(m, EDGE, RING, [(OUT - .03, 8.5), (OUT + .03, 8.5), (OUT + .03, EAVES + .03), (OUT - .06, EAVES + .035)])


def crown(m, profile, s0=9.79, s1=11.32, back=.27):
    """The top of the cornice; on the yard side a piece has fallen off under the big chimney (01, 02, 06)."""
    foot, top = profile[0], profile[-1]
    f = Side(RING[3], RING[0])
    for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
        low, high = offset(RING, o0), offset(RING, o1)
        for i in range(4):
            j = (i + 1) % 4
            n = Frame(RING[i], RING[j]).n
            a, b, c, d = ((low[i][0], y0, low[i][1]), (low[j][0], y0, low[j][1]), (high[j][0], y1, high[j][1]),
                          (high[i][0], y1, high[i][1]))
            left, right = [a, f.p(s0, y0, o0), f.p(s0, y1, o1), d], [f.p(s1, y0, o0), b, c, f.p(s1, y1, o1)]
            for pts in ([a, b, c, d],) if i < 3 else (left, right):
                m.face(WHITE, pts, (n[0] * (y1 - y0), o0 - o1, n[1] * (y1 - y0)))
    quad(m, f, BROKEN, s0, s1, foot[1], top[1], back)
    for y, o, up in ((*foot[::-1], 1), (*top[::-1], -1)):
        m.face(BROKEN, [f.p(s0, y, back), f.p(s1, y, back), f.p(s1, y, o), f.p(s0, y, o)], (0, up, 0))
    for s, k in ((s0, 1), (s1, -1)):
        m.face(BROKEN, [f.p(s, y, o) for o, y in ((back, foot[1]), *profile, (back, top[1]))], (k * f.d[0], 0, k * f.d[1]))


def roof(m):
    """A hipped roof of old sheet metal with a short ridge."""
    a, b, c, d = offset(RING, OUT)
    run = DEEP / 2 + OUT
    left, right = (a[0] + run, -DEEP / 2), (b[0] - run, -DEEP / 2)
    up = lambda p, y: (p[0], y, p[1])
    slope = (RIDGE - EAVES) / run
    for pts in ((a, b, right, left), (b, c, right), (c, d, left, right), (d, a, left)):
        m.face(TIN, [up(p, EAVES + .03 if p not in (left, right) else RIDGE) for p in pts], UP)
    if not m.full:
        return
    lift = .025
    for p, q in ((a, left), (d, left), (b, right), (c, right)):
        m.beam('roof_tin__b4aba1', up(p, EAVES + .05), up(q, RIDGE + lift), .13, .05)
    m.beam('roof_tin__b4aba1', up(left, RIDGE + lift), up(right, RIDGE + lift), .14, .06)
    high = lambda x, z: EAVES + .03 + lift * .6 + slope * min(x - a[0], b[0] - x, a[1] - z, z - c[1])
    for k in range(1, 15):                                # standing seams up all four slopes
        x = a[0] + (b[0] - a[0]) * k / 15
        reach = min(run, x - a[0], b[0] - x)
        for z0, z1 in ((a[1] - .05, a[1] - reach), (c[1] + .05, c[1] + reach)):
            m.beam(TIN, (x, high(x, z0), z0), (x, high(x, z1), z1), .03)
    for k in range(1, 13):
        z = c[1] + (a[1] - c[1]) * k / 13
        reach = min(run, z - c[1], a[1] - z)
        for x0, x1 in ((a[0] + .05, a[0] + reach), (b[0] - .05, b[0] - reach)):
            m.beam(TIN, (x0, high(x0, z), z), (x1, high(x1, z), z), .03)


def on_the_roof(m):
    """Plastered chimneys, placed by three photographs, and the red-brown hatch over the yard side."""
    for x0, x1, z0, z1, y0, y1 in ((.2, .9, -6.65, -5.35, 8.6, 10.02), (4.85, 5.4, -9.35, -8.8, 10, 11.84),
                                   (3.5, 4.1, -13.4, -12.8, 9.3, 11.1), (14.8, 16.0, -6.9, -6.2, 9.8, 11.6),
                                   (7.5, 8.8, -9.15, -8.6, 11.2, 12.35)):
        c, half, across = ((x0 + x1) / 2, (z0 + z1) / 2), (x1 - x0) / 2, (z1 - z0) / 2
        m.box(CHIMNEY, c, (1, 0), half, across, y0, y1)
        m.box(CAP, c, (1, 0), half + .06, across + .06, y1 - .02, y1 + .08, bottom=m.full)
    f = Frame((.6, -8.7), (.6, -7.4))                     # the hatch looks west
    red, w, foot, top = 'wood_planks__7b4532', .6, 8.9, 9.75
    f.wall(m, red, -w, w, foot, top)
    f.shape(m, red, [(-w, top), (w, top), (0, top + .42)], 0)
    for k in (-1, 1):
        side = [f.p(k * w, foot, 0), f.p(k * w, top, 0), f.p(k * w, top, -2.2), f.p(k * w, foot, -2.2)]
        m.face(red, side, (f.d[0] * k, 0, f.d[1] * k))
        for sign, h in ((1, .05), (-1, 0)):
            m.face(TIN, [f.p(k * (w + .1), top - .07 + h, .12), f.p(0, top + .42 + h, .12), f.p(0, top + .42 + h, -2.9),
                         f.p(k * (w + .1), top - .07 + h, -2.2)], (f.d[0] * k * .55 * sign, sign, f.d[1] * k * .55 * sign))
    if m.full:
        quad(m, f, 'plain__15130f', -.3, .3, foot + .32, top - .02, .02)
        for s in (-.3, 0, .3):
            quad(m, f, red, s - .03, s + .03, foot + .32, top - .02, .04)


def build(m, grade):
    near = [min(walls(WAY), key=lambda p: math.dist(p, q)) for q in ((392.8, -157.8), (418, -156.5))]
    whole = Frame(*near)
    street = Frame(whole.at(whole.length / 2 - LONG), whole.at(whole.length / 2))
    ground = lambda x, z: grade(*street.at(x - LONG / 2, z)) - Y
    own = type(m)(m.full)
    low = min(ground(x, z) for x, z in offset(RING, .3)) - .9
    street_front(own, low)
    yard_side(own, low)
    hidden_side(own, RING[1], RING[2], low, (3.7, 8.2, 12.7), ground)
    hidden_side(own, RING[2], RING[3], low, AXES, ground)
    mouldings(own)
    roof(own)
    on_the_roof(own)
    west, east = Side(RING[3], RING[0]), Side(RING[1], RING[2])
    for f, s, side in ((west, DEEP - .1, -1), (west, .25, -1), (east, .07, 1), (east, DEEP - .25, 1)):
        rain_pipe(own, f, s, ground(*f.at(s, .3)), side)
    guard(own, RING, low, 8.5)
    front = Side((0, 0), (LONG, 0))
    fence(own, front, ground)
    hut(own, front, ground)
    place(m, own, street, Y)


SIGHTS = {'city-library': Sight('Центральна міська бібліотека, колишній будинок службовців банку', WAY, build,
                                replaces=(WAY,), reach=40)}
