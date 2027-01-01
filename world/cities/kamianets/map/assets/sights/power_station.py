"""The old hydroelectric station below the Castle bridge, Karvasary street 4, OpenStreetMap way 170317506.

Three storeys of grey-white blocks, flat roofs. Heights over the door and widths of the front were found by least squares
from five photographs together (power/00, 01, 02, 04, 06; the outline of the map gave the scale): eaves 11.1 m, tower with
the stairs 13.2 m, windows 2.8 m apart in the northern part and 2.4 m in the southern. State of 2015-2024: white windows,
no letters on the smooth band. Behind the northern part stands the machine hall: a low gable roof behind a stepped
parapet over a lean-to tin roof, with a white coping along its far end (00, 04). Its edges and the three ventilators were
fitted into 00, 01, 02, 04 together with the cameras: a level ridge, the northern eaves running away from it to the west.
A fourth ventilator stands on the tower. The south wall of the hall has tall rust-red steel windows, square downpipes and
three old turbine wheels at its foot (05, 07).
guess: the west and north walls, the west wall of the southern part, the height of the tall windows and the blank wall
over them, the low strip north of the hall, the annex 796438240 at the cliff, most of the south wall (a small round window
in it: 02).
"""
from power_station_parts import (DOOR, FRAME, FRONT, GREEN, HALL, PLASTER, SLAB, SOOT, TIN, WHITE, Wall,  # noqa: E402,I001
                                 drum, guide_ring, parapet, runner, sheet, ventilator)
from sight_kit import DOWN, UP, Frame, Sight, lathe

SOUTH, NORTH = (-624.44, 378.12), (-634.17, 346.68)       # ends of the front
WEST, HALL_SW = (-672.07, 358.25), (-667.01, 374.61)
NOTCH, REAR = (-641.4, 366.79), (-636.73, 381.88)
LOW, EAVES, TOWER = 11.3, 11.1, 13.2                       # tops of the three parts of the front
T0, T1, PROUD = 10.5, 15.3, .6                             # the tower along the front
BACK, WING = 3.9, 12.85                                    # depth of the lean-to and of the front building
H0, RIDGE, FAR = 15.8, 13.6, -39.9                       # south wall of the hall along the front, its ridge, its far end
PEAK, NORTHERN = (21.8, 23.9), (29.3, 32.3)                # the ridge and the northern eaves along the front: near, far
HALL_EAVES, LEAN_TOP, STRIP = 10.62, 12.25, 9.6


def northern_front(m, front):
    """Six bays: stone piers, between them plaster with a window in every storey."""
    middles = [16.78 + 2.79 * k for k in range(6)]
    rows = [(s, *r) for k, s in enumerate(middles) for r in (
        (1.12, 1.28, 1.67, 'boards' if k > 2 else 'cross'), (4.13, 1.28, 2.33, 'six'), (8.03, 1.28, 1.7, 'cross'))]
    end = front.length
    front.panel(m, PLASTER, T1, end, front.foot, EAVES, rows, -.14)
    edges = [T1 - .1, *(s + side * .78 for s in middles for side in (-1, 1)), end]
    for s0, s1 in zip(edges[::2], edges[1::2]):
        front.block(m, FRONT, s0, s1, front.foot, EAVES - .02, -.3, 0)
    for s in middles:
        front.block(m, FRONT, s - .78, s + .78, front.foot, .95, -.3, -.02)
        front.block(m, FRONT, s - .78, s + .78, 10.45, EAVES - .02, -.3, -.02)
        if m.full:
            for y in (1.12, 4.13, 8.03):
                front.block(m, SLAB, s - .7, s + .7, y - .09, y + .02, -.2, -.05)
    front.pipe(m, end - .25, EAVES)
    front.pipe(m, T1 + .13, EAVES, mat=SOOT)


def southern_front(m, front):
    """Four bays of wide windows in plaster bands, and two heavy balconies at the corner."""
    middles = [9.0 - 2.37 * k for k in range(4)]
    bands = [(.8, 2.55, 'three', .99, 1.3), (3.95, 6.5, 'tee', 4.09, 2.16), (7.9, 9.55, 'three', 7.99, 1.34)]
    y = front.foot
    for y0, y1, kind, sill, high in bands:
        front.panel(m, FRONT, 0, T0, y, y0)
        front.panel(m, PLASTER, 0, T0, y0, y1, [(s, sill, 1.8, high, kind) for s in middles], -.03)
        y = y1
    front.panel(m, FRONT, 0, T0, y, 9.95)
    front.panel(m, PLASTER, 0, T0, 9.95, 10.65, (), -.02)
    front.panel(m, FRONT, 0, T0, 10.65, LOW)
    for y in (.8, 2.55, 3.95, 6.5, 7.9, 9.55, 9.95, 10.65):        # concrete strings where stone meets plaster
        front.block(m, SLAB, -.03, T0, y - .06, y + .05, -.1, .03)
    for y0, y1, s1 in ((2.75, 3.85, 3.2), (6.85, 7.95, 3.0)):
        front.block(m, SLAB, -.4, s1, y0, y1, -.1, .85)
    front.pipe(m, T0 - .25, LOW - .3)


def tower(m, front):
    """The stairs: a proud block with one dark strip of slats over a flat canopy and the white door."""
    front.panel(m, FRONT, T0, T1, front.foot, TOWER, [
        (12.8, .02, 2.2, 2.02, 'door'), (12.8, 3.19, 2.2, 8.45, 'slats')], PROUD, .3)
    front.block(m, SLAB, 11.3, 14.5, 2.6, 3.0, PROUD - .1, PROUD + 1.0)
    front.block(m, SLAB, 11.4, 14.4, front.foot, 0, PROUD - .1, PROUD + .5)
    front.block(m, PLASTER, 11.55, 14.05, 11.68, 11.95, PROUD - .1, PROUD + .05)
    for s, wall in ((T0, Frame(front.at(T0, -WING), front.at(T0, PROUD))), (T1, Frame(front.at(T1, PROUD), front.at(T1, -WING)))):
        m.panel(FRONT, wall.a, wall.b, front.foot + DOOR, TOWER + DOOR)
    corners = [front.at(T0, PROUD), front.at(T1, PROUD), front.at(T1, -WING), front.at(T0, -WING)]
    parapet(m, corners, TOWER - .5, TOWER, FRONT)
    ventilator(m, front, 14.0, -11.3, TOWER - .55, 14.0)
    if not m.full:                                         # the white door is the brightest spot of the front
        for s0, s1, y1 in ((11.7, 13.9, .82), (11.7, 11.8, 2.04), (12.38, 12.5, 2.04), (13.1, 13.22, 2.04), (13.8, 13.9, 2.04)):
            front.block(m, FRAME, s0, s1, .02, y1, PROUD - .1, PROUD + .08 + (s1 - s0) / 50)
    front.block(m, HALL, T1 - .05, H0 + .02, front.foot, HALL_EAVES - .2, -WING + .02, -BACK)


def lean_to(m, front, north):
    """Tin roof over the northern part, from the eaves up to the gable of the hall."""
    s0, s1, over = T1, front.length + .3, .4
    y0, y1 = EAVES - .02, LEAN_TOP
    slope = lambda s, o, lift: front.p(s, y0 + (y1 - y0) * (over - o) / (over + BACK) + lift, o)
    top = [slope(s0, over, .12), slope(s1, over, .12), slope(s1, -BACK, .12), slope(s0, -BACK, .12)]
    low = [slope(s0, over, 0), slope(s1, over, 0), slope(s1, -BACK, 0), slope(s0, -BACK, 0)]
    m.face(TIN, top, UP)
    m.face(TIN, low, DOWN)
    out = front.f.out
    m.face(SOOT, [low[0], low[1], top[1], top[0]], out)
    m.face(SOOT, [low[1], low[2], top[2], top[1]], north.f.out)
    front.block(m, HALL, T1, front.length - .02, STRIP - .3, LEAN_TOP + .15, -BACK - .3, -BACK)
    north.shape(m, FRONT, [(0, EAVES - .1), (BACK + .3, EAVES - .1), (BACK + .3, LEAN_TOP), (BACK, LEAN_TOP), (0, EAVES)], 0)


def hall_roof(m, front):
    """The gable roof, green to the south, its ventilators and white coping, the stepped parapet over the lean-to."""
    east, eaves = -BACK - .1, HALL_EAVES - .04
    for (s0, s1), mat in (((H0 - .3, H0 - .3), GREEN), (NORTHERN, 'roof_tin__54605a')):
        sheet(m, front, mat, ((s0, eaves, east), (s1, eaves, FAR)), ((PEAK[0], RIDGE, east), (PEAK[1], RIDGE, FAR)), .14)
    s0, mid, s1 = H0 - .4, PEAK[1], NORTHERN[1] + .1
    front.shape(m, WHITE, [(s0, eaves - .25), (mid, RIDGE - .25), (s1, eaves - .25), (s1, eaves + .24), (mid, RIDGE + .3),
                           (s0, eaves + .24)], FAR + .1, .32)
    for s0, s1, y0, y1 in ((17.7, 27.4, EAVES, 13.0), (20.4, 24.5, 12.95, 13.65)):
        front.block(m, HALL, s0, s1, y0, y1, -BACK - .35, -BACK + .05)
        front.block(m, PLASTER, s0 - .05, s1 + .05, y1, y1 + .08, -BACK - .4, -BACK + .1)
    for s, o in ((22.1, -20.0), (24.05, -26.5), (22.95, -34.4)):
        ventilator(m, front, s, o, RIDGE - .6, RIDGE + .6)
    c = front.at(32.2, -37)
    lathe(m, SOOT, c, DOOR + STRIP - .1, [(.27, 0), (.27, 17.2 - STRIP), (.02, 17.25 - STRIP)], 10)


def hall_walls(m, south, west, north, front):
    """South wall with six tall windows, the west gable, the north wall on the canyon side."""
    middles = [2.6 + 4.32 * k for k in range(6)]
    south.panel(m, HALL, 0, south.length, south.foot, HALL_EAVES, [(s, 1.9, 2.7, 5.0, 'tall') for s in middles], 0, .3)
    first = middles[0]
    for s0, s1, y0, y1 in ((first - 1.55, first - 1.33, 1.75, 7.05), (first + 1.33, first + 1.55, 1.75, 7.05),
                           (first - 1.34, first + 1.34, 6.88, 7.04), (first - 1.34, first + 1.34, 1.76, 1.92)):
        south.block(m, WHITE, s0, s1, y0, y1, -.05, .06)          # the reveal painted white
    south.block(m, SLAB, -.03, south.length - .02, 7.45, 7.65, -.05, .06)
    for s in middles[1:] if m.full else ():
        south.block(m, SLAB, s - 1.55, s + 1.55, 6.92, 7.2, -.05, .02)
    for k in (0, 2, 4):
        south.pipe(m, (middles[k] + middles[k + 1]) / 2, HALL_EAVES - .1, wide=.12)
    side, mid = NORTHERN[1] - H0, west.length - (PEAK[1] - H0)
    west.panel(m, HALL, 0, west.length - side, west.foot, STRIP)
    west.panel(m, HALL, west.length - side, west.length, west.foot, HALL_EAVES - .1,
               [(west.length - 3.6, 1.9, 2.7, 5.0, 'tall')], 0, .3)
    west.shape(m, HALL, [(west.length - side, HALL_EAVES - .1), (west.length, HALL_EAVES - .1),
                         (west.length, HALL_EAVES), (mid, RIDGE - .1)], 0)
    north.panel(m, FRONT, 0, BACK + .3, north.foot, EAVES - .1, [(2, 8.03, 1.0, 1.7, 'cross')])
    north.panel(m, HALL, BACK + .3, north.length, north.foot, STRIP,
                [(7 + 5.2 * k, 7.4, 1.6, 1.6, 'cross') for k in range(6)])
    near, far = front.at(NORTHERN[0] - .15, -BACK - .2), front.at(NORTHERN[1] - .15, -39.55)
    strip = [near, front.at(front.length + .15, -BACK - .3), front.at(front.length + .15, -39.75),
             front.at(NORTHERN[1] - .15, -39.75)]
    m.lid(TIN, strip, DOOR + STRIP + .02)
    m.lid(TIN, strip, DOOR + STRIP - .1, DOWN)
    for a, b in ((strip[0], strip[1]), (strip[1], strip[2]), (strip[2], strip[3])):
        m.panel(TIN, a, b, DOOR + STRIP - .1, DOOR + STRIP + .02)
    m.panel(HALL, near, far, DOOR + STRIP - .2, DOOR + HALL_EAVES)


def wing_walls(m, side, rear, front):
    """South and west walls of the southern part, its flat roof."""
    east = side.length
    side.panel(m, FRONT, 0, east, side.foot, LOW, [
        *((s, 1.0, 1.0, 1.4, 'cross') for s in (east - 3.9, east - 2.4)),
        *((s, y, 1.8, h, k) for s in (2.4, 5.6)
          for y, h, k in ((.99, 1.3, 'three'), (4.09, 2.16, 'tee'), (7.99, 1.34, 'three')))])
    side.porthole(m, east - 3.2, 6.3, .42)
    for y0, y1 in ((2.75, 3.85), (6.85, 7.95)):
        side.block(m, SLAB, east - 1.6, east + .1, y0, y1, -.1, .4)
    cut = rear.length - T0
    rear.panel(m, FRONT, 0, rear.length - T1, rear.foot, HALL_EAVES - .2)
    rear.panel(m, FRONT, rear.length - T1, cut, rear.foot, TOWER, [(cut / 2 + .2, y, 1.0, 1.7, 'cross') for y in (4.4, 8.03)])
    rear.panel(m, FRONT, cut, rear.length, rear.foot, LOW, [
        (cut + 1.7 + 2.37 * k, y, 1.8, h, kind) for k in range(4)
        for y, h, kind in ((.99, 1.3, 'three'), (4.09, 2.16, 'tee'), (7.99, 1.34, 'three'))])
    rear.pipe(m, cut + .3, LOW - .3)
    parapet(m, [front.at(0), front.at(T0), rear.at(cut), rear.at(rear.length)], LOW - .4, LOW, FRONT)


def annex(m, front, grade):
    """A low house between the hall and the cliff under a pent roof that falls to the yard: guess."""
    s0, s1, o0, o1 = 24.72, 33.0, -39.4, -50.42
    low, high = grade(*front.at(s0, o1)) - DOOR + 2.6, grade(*front.at(s1, o1)) - DOOR + 2.2
    yard, back = Wall(front.at(s0, o1), front.at(s0, o0), grade), Wall(front.at(s1, o0), front.at(s1, o1), grade)
    cliff = Wall(front.at(s1, o1), front.at(s0, o1), grade)
    yard.panel(m, HALL, 0, yard.length, yard.foot, low, [(s, low - 1.8, 1.2, 1.2, 'cross') for s in (4.6, 8.0)])
    back.panel(m, HALL, 0, back.length, back.foot, high)
    cliff.panel(m, HALL, 0, cliff.length, cliff.foot, low)
    cliff.shape(m, HALL, [(0, low), (cliff.length, low), (0, high)], 0)
    rise = (high - low) / (s1 - s0) * .35
    sheet(m, front, TIN, ((s0 - .35, low - rise + .12, o0), (s0 - .35, low - rise + .12, o1 - .35)),
          ((s1 + .35, high + rise + .12, o0), (s1 + .35, high + rise + .12, o1 - .35)), .16)
    for wall, top in ((yard, low), (back, high), (cliff, high)):
        wall.solid(m, 0, wall.length, top)


def wheels(m, south, grade):
    """Rusty turbine wheels lying at the south wall of the hall (photograph 07), three of different kinds."""
    for s, o, make, wide, height in (
            (12.1, 1.5, drum, 1.2, .85), (15.4, 1.45, guide_ring, 1.15, .75), (17.45, .95, runner, .52, 1.05)):
        c = south.at(s, o)
        make(m, c, grade(*c) - .04)
        m.solid((c[0] - wide * .8, c[1]), (c[0] + wide * .8, c[1]), wide * .8, grade(*c) - .5, grade(*c) + height)


def build(m, grade):
    front, north = Wall(SOUTH, NORTH, grade), Wall(NORTH, WEST, grade)
    west, south = Wall(WEST, HALL_SW, grade), Wall(HALL_SW, NOTCH, grade)
    rear, side = Wall(NOTCH, REAR, grade), Wall(REAR, SOUTH, grade)
    northern_front(m, front)
    southern_front(m, front)
    tower(m, front)
    lean_to(m, front, north)
    hall_walls(m, south, west, north, front)
    hall_roof(m, front)
    wing_walls(m, side, rear, front)
    annex(m, front, grade)
    if m.full:
        wheels(m, south, grade)
    for wall, top in ((front, LOW), (north, STRIP), (west, STRIP), (south, HALL_EAVES), (rear, LOW), (side, LOW)):
        wall.solid(m, 0, wall.length, top)
    m.solid(front.at(T0, PROUD / 2 - .05), front.at(T1, PROUD / 2 - .05), PROUD / 2, front.foot + DOOR, TOWER + DOOR)


SIGHTS = {'power-station': Sight("Стара гідроелектростанція біля Замкового мосту", 170317506, build,
                                 replaces=(170317506, 796438240), reach=45)}
