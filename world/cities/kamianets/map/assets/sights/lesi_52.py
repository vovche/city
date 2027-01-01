"""Apartment house of the 1950s at the corner of Lesi Ukrainky street 52 and Drai-Khmary street (OpenStreetMap way
262477047).

Photograph a-lesi-52/00 (May 2015) is the only one: it looks at the corner from the crossing. A camera fitted to 60
of its points (openings, corners, cornices, all within 5 pixels) agrees with the mapped outline: the front along
Drai-Khmary street is 25.6 m. From the photograph: the corner tower of five storeys, three axes on each street,
stands 1.5 m back between two wings of four storeys; every storey is 3.7 to 3.9 m high, the ground storey 4.9 m;
grey brick piers, red brick in sunk bays, a dark plastered ground storey with pale joints and a white band, a red
frieze between fluted courses under a heavy brick slab, brick posts with an iron rail on the eaves. On Drai-Khmary
street: a grey projection with one axis and a brick attic, then three axes 0.35 m farther back, cellar windows where
the street falls. On Lesi Ukrainky street: three axes, a downpipe, then a projection of 0.45 m with a doorway. In
the tower: a shutter, a door in a white portal and a dark doorway to the east, blind shop windows to the north.
guess: everything behind the trees on Lesi Ukrainky street 28 m and more from the corner (eight axes of the same
rhythm), the lower storeys of the projections, the sides to the yard and to the south, the low slate roofs, the
chimneys, the storefront doors' leaves. Left out: signs, wires. Outline © OpenStreetMap contributors, ODbL.
"""
import math

from lesi_52_parts import (BLIND, BROWN, DARK, FOOT, GREY, GROUND, IRON, LEDGE, OUT, ROWS, STONE, STRING, TOP_ROW,
                           WHITE, Wall, belts, brick, cornice, ground, leaves, pipe, post, rod, shade)
from sight_kit import Sight, keep_clear, walls

WAY = 262477047
ZERO = 81.62                                                # heights are counted from the threshold of the shop
LONG, DEEP, SPAN, WIDE = 25.61, 11.42, 52.41, 14.29         # the mapped L: north front, depth, east front, depth
TU, TV, TU1, TV1 = 1.53, 1.43, 11.97, 11.6                  # the tower: metres west and south of the mapped corner
PU, PU1, SET = 11.36, 15.77, .35                            # the grey projection to the north, the wing behind it
AV, BV, CV, STEP = 11.15, 22.3, 28.1, .45                   # to the east: the wing, the projection, the rest
TOWER, WING = 20.14, 16.4                                   # feet of the two cornices
AXES_N, AXES_E = (3.93, 6.68, 9.43), (3.77, 6.65, 9.4)
AXES_W, AXES_A = (17.4, 20.15, 22.9), (14.2, 17.12, 20.04)
AXES_C = tuple(29.95 + 2.8 * k for k in range(8))
PITCH, SLATE = .3, 'roof_slate__7f7d79'


class Plan:
    """Walls by metres (west, south) of the mapped north-eastern corner."""

    def __init__(self):
        ring = walls(WAY)
        c = max(ring, key=lambda p: p[0] - p[1])
        w = min(ring, key=lambda p: math.dist(p, (635.72, 382.31)))
        s = max(ring, key=lambda p: p[0] * .05 + p[1])
        unit = lambda p: tuple((p[k] - c[k]) / math.dist(p, c) for k in (0, 1))
        self.c, self.w, self.s = c, unit(w), unit(s)

    def __call__(self, u, v):
        return tuple(self.c[k] + self.w[k] * u + self.s[k] * v for k in (0, 1))

    def wall(self, a, b):
        return Wall(self(*a), self(*b), ZERO)


def shop(m, f):
    """The ground storey of the tower to the east: a rolled shutter, a door in a white portal, a dark doorway."""
    at = lambda v: TV1 - v
    ground(m, f, (), (0, 1), lines=False, others=(
        (at(4.97), at(3.07), -.05, 2.88, IRON, .22), (at(7.85), at(6.05), -.05, 2.12, DARK, .42),
        (at(10.54), at(8.77), -.05, 2.88, DARK, .4)), edge=GROUND)
    for a, b in ((at(8.23), at(7.83)), (at(6.07), at(5.66))):               # the portal lines its opening
        f.block(m, WHITE, a, b, -.4, 2.39, OUT - .27, OUT + .1)
    f.block(m, WHITE, at(7.84), at(6.06), 2.1, 2.39, OUT - .27, OUT + .1)
    for v, deep in ((5.14, .2), (10.75, .25)):                              # white on the left jambs only
        f.block(m, WHITE, at(v), at(v) + .19 + (.04 if v > 9 else 0), -.4, 2.87, OUT - deep, OUT + .065)
    if not m.full:
        return
    for k in range(20):
        f.block(m, shade(IRON, 1.25), at(4.94), at(3.09), .0 + .144 * k, .1 + .144 * k, OUT - .24, OUT - .15)
    f.block(m, WHITE, at(8.29), at(5.6), 2.39, 2.45, 0, OUT + .16)
    leaves(m, f, at(7.85), at(6.05), -.05, 2.12, OUT - .42, DARK)
    leaves(m, f, at(10.54), at(8.77), -.05, 2.88, OUT - .4, DARK)
    for top, far in ((-.04, .55), (-.2, .95)):
        f.block(m, STONE, at(10.7), at(2.9), -1.2, top, 0, OUT + far)
    m.deck(.4, (*f.at(at(10.7), .35), ZERO - .04), (*f.at(at(2.9), .35), ZERO - .04))


def tower(m, plan):
    """Five storeys on the corner; over the roofs of the wings its two plain sides."""
    north, east = plan.wall((TU, TV), (TU1, TV)), plan.wall((TU, TV1), (TU, TV))
    rows, high = (*ROWS, TOP_ROW), TOWER + 1.36
    brick(m, north, [c - TU for c in AXES_N], high, rows=rows)
    brick(m, east, [TV1 - c for c in AXES_E], high, rows=rows)
    shut = [(c - TU - .98, c - TU + .98, -.2, 2.92, BLIND, .16) for c in AXES_N]
    ground(m, north, (), (1, 0), others=shut, edge=GROUND)
    shop(m, east)
    belts(m, north, 0, PU - TU, (1, -1))
    belts(m, east, TV1 - AV, east.length, (-1, 1))
    south, west = plan.wall((TU1, TV1), (TU, TV1)), plan.wall((TU1, TV), (TU1, TV1))
    for f in (south, west):
        f.panel(m, GREY, 0, f.length, 15.5, high)
    if m.full:
        for f in (north, east):
            f.moulding(m, shade(GREY, .8), STRING, 0, f.length, (1, 1))
    for f in (north, east, south, west):
        cornice(m, f, TOWER, 0, f.length, (1, 1))
        third = f.length / 2
        for s in (third - 1.4, third + 1.4):
            post(m, f, s - .47, s + .47, TOWER + 1.3, TOWER + 2.7)
        rod(m, f, .6, f.length - .6, TOWER + 2.35)
    for f in (north, south):
        for s in (.1, f.length - 1.42):
            post(m, f, s, s + 1.32, TOWER + 1.3, TOWER + 2.72)
    y, e = ZERO + TOWER + 1.42, .5
    hip(m, plan, (TU - e, TV - e, TU1 + e, TV1 + e), y)


def hip(m, plan, box, y):
    """A low roof with four slopes over a box (west, south, west, south)."""
    u0, v0, u1, v1 = box
    half = min(u1 - u0, v1 - v0) / 2
    p = lambda u, v, h=0.0: (plan(u, v)[0], y + h, plan(u, v)[1])
    a, b = (p(u0 + half, v0 + half, half * PITCH), p(u1 - half, v1 - half, half * PITCH))
    nw, ne, sw, se = p(u1, v0), p(u0, v0), p(u1, v1), p(u0, v1)
    if u1 - u0 > v1 - v0:
        rows = [ne, nw, b, a], [se, sw, b, a], [ne, se, a], [nw, sw, b]
    else:
        rows = [ne, se, b, a], [nw, sw, b, a], [ne, nw, a], [se, sw, b]
    for ring in rows:
        m.face(SLATE, ring, (0, 1, 0))


def attic(m, f, s0, s1, high=WING + 3.0):
    """The brick wall over the cornice of a projection, with a ledge under its cap."""
    post(m, f, s0, s1, WING + 1.3, high, -1.3, -.12)


def wing_north(m, plan, grade):
    """Drai-Khmary street: the grey projection of one axis with its attic, three axes, the western end."""
    side, front = plan.wall((PU, TV), (PU, 0)), plan.wall((PU, 0), (PU1, 0))
    step, f = plan.wall((PU1, 0), (PU1, SET)), plan.wall((PU1, SET), (LONG, SET))
    west = plan.wall((LONG, SET), (LONG, DEEP))
    top = WING + 1.36
    for g, axes, mitre in ((side, (), (-1, 1)), (front, (13.57 - PU,), (1, 1)), (step, (), (1, -1))):
        brick(m, g, axes, top, red=False)
        ground(m, g, axes, mitre, lines=bool(axes), edge=WHITE)
        belts(m, g, 0, g.length, mitre)
        cornice(m, g, WING, 0, g.length, (0 if g is side else mitre[0], mitre[1]))
    axes = [c - PU1 for c in AXES_W]
    brick(m, f, axes, top)
    ground(m, f, axes, (-1, 1), cellars=axes, edge=WHITE)
    belts(m, f, 0, f.length, (-1, 1))
    cornice(m, f, WING, 0, f.length, (-1, 1))
    axes = (2.1, 5.55, 9.0)
    brick(m, west, axes, top, red=False)
    ground(m, west, axes, (1, 1), cellars=axes, edge=WHITE)
    belts(m, west, 0, west.length, (1, 1))
    cornice(m, west, WING, 0, west.length, (1, 1))
    attic(m, front, .12, 4.4)
    for a, b in ((18.42, 19.14), (21.14, 21.86), (23.8, 25.5)):
        post(m, f, a - PU1, b - PU1, WING + 1.3, WING + 2.53)
    rod(m, f, -.1, 8.3, WING + 2.2)
    pipe(m, f, .33, WING + 1.35, grade(*f.at(.4, .4)) - ZERO)


def wing_east(m, plan, grade):
    """Lesi Ukrainky street: three axes, the projection with the way in, eight more axes, the southern end."""
    side, a = plan.wall((0, AV), (TU, AV)), plan.wall((0, BV), (0, AV))
    b0, b, b1 = plan.wall((-STEP, BV), (0, BV)), plan.wall((-STEP, CV), (-STEP, BV)), plan.wall((0, CV), (-STEP, CV))
    c, south = plan.wall((0, SPAN), (0, CV)), plan.wall((WIDE, SPAN), (0, SPAN))
    top = WING + 1.36
    for f, axes, mitre in ((a, [BV - v for v in AXES_A], (-1, 1)), (c, [SPAN - v for v in AXES_C], (1, -1))):
        brick(m, f, axes, top)
        ground(m, f, axes, mitre)
        between = [(s + t) / 2 for s, t in zip(sorted(axes), sorted(axes)[1:])]
        for s in between:
            post(m, f, s - .36, s + .36, WING + 1.3, WING + 2.53)
        belts(m, f, 0, f.length, mitre)
        cornice(m, f, WING, 0, f.length, mitre)
        rod(m, f, 1.6 if f is c else between[0], between[-1], WING + 2.2)
    for f, mitre in ((side, (1, -1)), (b0, (1, -1)), (b1, (-1, 1))):
        brick(m, f, (), top)
        ground(m, f, (), mitre, lines=False, band=f is side)
        belts(m, f, 0, f.length, mitre)
        cornice(m, f, WING, 0, f.length, (1, 0) if f is side else mitre)
    axes = (1.5, 4.3)
    brick(m, b, axes, top, red=False)
    entrance(m, b)
    belts(m, b, 0, b.length, (1, 1))
    cornice(m, b, WING, 0, b.length, (1, 1))
    attic(m, b, .2, b.length - .2)
    axes = (2.0, 5.4, 8.8, 12.2)
    brick(m, south, axes, top, red=False)
    ground(m, south, axes, (1, 1))
    belts(m, south, 0, south.length, (1, 1))
    cornice(m, south, WING, 0, south.length, (1, 1))
    for g, s in ((c, .1), (south, .1)):
        post(m, g, s, s + 1.6, WING + 1.3, WING + 2.53)
    pipe(m, a, .3, WING + 1.35, grade(*a.at(.3, .4)) - ZERO)
    pipe(m, c, c.length - .3, WING + 1.35, grade(*c.at(c.length - .3, .4)) - ZERO)


def entrance(m, f):
    """The plain dark doorway of the projection, no white round it, no band beside it."""
    s0, s1, low, high = 1.75, 4.05, .32, 2.6
    ground(m, f, (), (1, 1), others=((s0, s1, low, high, DARK, .5),), band=False, edge=GROUND)
    if not m.full:
        return
    leaves(m, f, s0, s1, low, high, OUT - .5, DARK)
    f.block(m, STONE, s0 - .3, s1 + .3, -1, low + .01, 0, .6)


def yard_sides(m, plan, grade):
    """The two sides to the yard: the same storeys in plain grey brick, doors of the stairs."""
    back, west = plan.wall((LONG, DEEP), (WIDE, DEEP)), plan.wall((WIDE, DEEP), (WIDE, SPAN))
    top = WING + 1.36
    doors = (8.35, 24.9)
    many = [2.6 + 3.3 * k + .1 * (k % 2) for k in range(12)]
    for f, axes, mitre in ((back, (1.9, 5.0, 8.1), (1, -1)), (west, many, (-1, 1))):
        stairs = [s for s in axes if f is west and min(abs(s - d) for d in doors) < 1.7]
        plain = [s for s in axes if s not in stairs]
        brick(m, f, axes, top, red=False, rich=False)
        others = []
        for s in stairs:
            low = grade(*f.at(s, .6)) - ZERO + .12
            others.append((s - .65, s + .65, low, low + 2.3, BROWN, .3))
        low = [s for s in plain if grade(*f.at(s, .6)) < ZERO - 1.0]            # room for a cellar window
        ground(m, f, plain, mitre, cellars=low, others=others, lines=False, band=False, rich=False, edge=GROUND)
        belts(m, f, 0, f.length, mitre)
        cornice(m, f, WING, 0, f.length, mitre)
        for a, b, low, high, *_ in others if m.full else ():
            leaves(m, f, a, b, low, high, OUT - .3)
            f.block(m, LEDGE, a - .4, b + .4, high + .25, high + .37, 0, 1.1)
            f.block(m, STONE, a - .3, b + .3, low - 1, low - .01, 0, 1.0)
    pipe(m, west, .4, WING + 1.35, grade(*west.at(.4, .4)) - ZERO)
    pipe(m, west, west.length - .5, WING + 1.35, grade(*west.at(west.length - .5, .4)) - ZERO)


def roofs(m, plan):
    """Low slate roofs of the two wings, a valley over the inner corner, a gable of brick beside the tower, chimneys."""
    e, y = .5, WING + 1.42
    p = lambda u, v, h=0.0: (plan(u, v)[0], ZERO + y + h, plan(u, v)[1])
    u0, u1, v1 = -e, WIDE + e, SPAN + e
    half = (u1 - u0) / 2
    ridge, rise = u0 + half, half * PITCH
    n0, n1, w1 = SET - e, DEEP + e, LONG + e
    deep = (n1 - n0) / 2
    comb, lift = n0 + deep, deep * PITCH
    turn = n1 - (u1 - TU1)                                  # the valley meets the tower here
    near = (TU - u0) * PITCH                                # height of the slope where it meets the tower
    m.face(SLATE, [p(u0, AV - e), p(TU, AV - e, near), p(TU, TV1, near), p(u0, TV1)], (0, 1, 0))
    m.face(SLATE, [p(u0, TV1), p(ridge, TV1, rise), p(ridge, v1 - half, rise), p(u0, v1)], (0, 1, 0))
    m.face(SLATE, [p(u0, v1), p(u1, v1), p(ridge, v1 - half, rise)], (0, 1, 0))
    m.lid(SLATE, [plan(*q) for q in ((ridge, TV1), (TU1, TV1), (TU1, turn), (u1, n1), (u1, v1), (ridge, v1 - half))],
          lambda x, z: ZERO + y + (u1 - ((x - plan.c[0]) * plan.w[0] + (z - plan.c[1]) * plan.w[1])) * PITCH)
    m.face(SLATE, [p(TU1, n0), p(w1, n0), p(w1 - deep, comb, lift), p(TU1, comb, lift)], (0, 1, 0))
    valley = p(TU1, turn, (n1 - turn) * PITCH)
    m.face(SLATE, [p(TU1, comb, lift), p(w1 - deep, comb, lift), p(w1, n1), p(u1, n1), valley], (0, 1, 0))
    m.face(SLATE, [p(w1, n0), p(w1, n1), p(w1 - deep, comb, lift)], (0, 1, 0))
    n = (-plan.s[0], 0, -plan.s[1])
    m.face(GREY, [p(u0, AV - .46, -.08), p(TU, AV - .46, -.08), p(TU, AV - .46, near - .01)], n)
    for u, v in ((9.2, 18.5), (9.2, 30.5), (9.2, 42.0), (20.4, 7.4)):
        low = min(half - abs(u - ridge), 99) if v > 12 else deep - abs(v - comb)
        c, base = plan(u, v), ZERO + y + low * PITCH
        m.box(GREY, c, plan.s, .75, .32, base - .6, base + 1.3)
        if m.full:
            m.box(shade(GREY, .85), c, plan.s, .81, .38, base + 1.3, base + 1.42, bottom=True)


def outer_line(plan):
    """What nobody walks through."""
    pts = ((TU, TV), (PU, TV), (PU, 0), (PU1, 0), (PU1, SET), (LONG, SET), (LONG, DEEP), (WIDE, DEEP), (WIDE, SPAN),
           (0, SPAN), (0, CV), (-STEP, CV), (-STEP, BV), (0, BV), (0, AV), (TU, AV))
    return [plan.wall(a, b) for a, b in zip(pts, pts[1:] + pts[:1])]


def build(m, grade):
    plan = Plan()
    tower(m, plan)
    wing_north(m, plan, grade)
    wing_east(m, plan, grade)
    yard_sides(m, plan, grade)
    roofs(m, plan)
    for f in outer_line(plan):
        f.solid(m, 0, f.length, FOOT, 17)
    keep_clear(m, grade, [plan(*q) for q in ((-6, -5), (LONG, -5), (LONG, -.2), (-6, -.2))])
    keep_clear(m, grade, [plan(*q) for q in ((-6, 0), (-.6, 0), (-.6, SPAN), (-6, SPAN))])


SIGHTS = {'lesi-52': Sight('Житловий будинок на вулиці Лесі Українки, 52', WAY, build, replaces=(WAY,), reach=30)}
