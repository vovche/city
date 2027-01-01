"""The mansion at Lesi Ukrainky street 38, now a library for children, OpenStreetMap way 262477042.

Photographs: a-lesi-38/00 (2020) is the state built here, 04, 05 (2016) and 01 (2017) show the same walls, 02 (2017) the
street door, 03 (2014) the veranda. Cameras were fitted to 00, 01, 04 and 05 together on the mapped length of 20.19 m; the
openings come out within a few pixels. One storey, sills .9 and heads 3.1 m over the dark plinth, eaves at 4.95 m.
Street front from the south: a pair of rustic Ionic pilasters, a window in three parts, a pair, three narrow windows with
carved trim, a pair, the entrance in a deep recess, a pair. A panelled attic stands over the big window, another over the
entrance with a raised middle under a half-round tin hood. The street front is sky blue, the other sides a pale green.
North side: three trimmed windows, a side door under a forged canopy, one more window. South side: two trimmed windows,
then the veranda in front of a door and a window.
guess: the side to the yard, the western third of the south side, the leaves and the steps of the side door, the northern
half of the entrance attic (a mirror of the southern one, trees hide it), the exact ends of the ridge,
how far behind the fence the little ramp with its green handrail lies.
Left out: signs, plaques, wires, the lamp post by the kerb.
Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_38_door import portal, portal_hole
from lesi_38_parts import (BELT, BLUE, CORNICE, FRAME, IRON, ORNAMENT, PALE, PLINTH, WHITE, ZINC, Wall, bracketed, consoles, disc,
                           leaf, ledge, pair, window)
from lesi_38_top import attics, canopy, dormer, main_roof
from lesi_38_veranda import veranda
from lesi_38_yard import yard
from sight_kit import Sight, shade, walls

WAY = 262477042
Y = 71.22                                                   # zero of the heights below: the top of the plinth in the street
FOOT = -2.6
NARROW = (7.525, 9.605, 11.675)                             # middles of the narrow windows of the front
NORTH, SOUTH = (2.27, 6.0, 9.3), (1.95, 3.8)                # metres from the street corner
DOOR_N = 12.3


def big_window(m, f):
    """The window in three parts: a broad moulded band, a frieze with a garland, a sill on consoles."""
    s0, s1, c = 1.95, 4.63, 3.29
    for a, b in ((1.62, s0), (s1, 4.96)):
        f.block(m, WHITE, a, b, .88, 3.12, -.05, .05)
    f.block(m, WHITE, 1.62, 4.96, 3.1, 3.7, -.05, .05)
    ledge(m, f, 1.48, 5.1)
    consoles(m, f, (1.78, 4.8))
    if not m.full:
        return
    for a, b in ((1.6, 1.68), (4.9, 4.98), (s0 - .09, s0 - .02), (s1 + .02, s1 + .09)):
        f.block(m, WHITE, a, b, .88, 3.2 if a in (1.6, 4.9) else 3.12, -.05, .08)
    f.block(m, WHITE, s0 - .09, s1 + .09, 3.12, 3.19, -.05, .08)
    f.block(m, WHITE, 1.56, 5.02, 3.2, 3.27, -.05, .1)
    f.block(m, WHITE, 1.58, 5.0, 3.68, 3.74, -.05, .1)
    disc(m, f, WHITE, c, 3.48, .13, .08, .04, 10)
    disc(m, f, shade(WHITE, .85), c, 3.47, .07, .11, .04, 8)
    for k in (-1, 1):
        for j in range(8):
            x, up = c + k * (.25 + .175 * j), .04 * (1 if j % 2 else -1)
            leaf(m, f, ORNAMENT, x, 3.47 + up, k * (50 if j % 2 else -50), .21, .07, .05, .035)
            leaf(m, f, WHITE, x + k * .07, 3.47 - up, k * 8, .17, .06, .05, .03)


def street_front(m, f):
    holes = [window(m, f, 1.95, 4.63, .88, 3.1, 2.41, (2.52, 4.06), (3.29,))]
    holes += [window(m, f, c - .5, c + .5, .92, 3.1, 2.52, (), (c,)) for c in NARROW]
    f.panel(m, BLUE, 0, f.length, FOOT, 4.9, [*holes, portal_hole(f)], WHITE)
    big_window(m, f)
    for k, c in enumerate(NARROW):
        bracketed(m, f, c, .5, WHITE if k == 1 else BLUE, sill=False)
        consoles(m, f, (c - .79, c + .79))
    ledge(m, f, 6.7, 12.68)
    portal(m, f)
    end = f.length
    f.moulding(m, WHITE, CORNICE, 0, end, (1, 1))
    for a, b in ((1.4, 5.25), (14.2, 18.8)):
        f.moulding(m, WHITE, BELT, a, b)
    for a, b, mitre in ((0, 1.42, (1, 0)), (5.22, 6.66, (0, 0)), (12.75, 14.23, (0, 0)), (18.75, end, (0, 1))):
        pair(m, f, a, b, mitre)
    f.block(m, WHITE, 1.4, 14.3, -.02, .29, -.05, .06)
    for a, b in ((.32, 14.32), (18.28, end - .3)):
        f.block(m, PLINTH, a, b, FOOT, 0, -.05, .1)
    for a, b in ((5.16, 6.72), (12.69, 14.3)):              # the plinth steps out under the pilasters
        f.block(m, PLINTH, a, b, FOOT, -.012, -.05, .16)
    for a, b in ((-.1, .32), (end - .3, end + .1)):         # bare white blocks at the corners
        f.block(m, WHITE, a, b, FOOT, .02, -.05, .1)


def plain_belt(m, f, s0, s1):
    f.moulding(m, WHITE, [(0, 3.82), (.05, 3.83), (.05, 3.93), (.09, 3.97), (.09, 4.03), (0, 4.05)], s0, s1)


def north_side(m, f):
    holes = [window(m, f, c - .5, c + .5, .92, 3.1, 2.52, (), (c,)) for c in (*NORTH, 15.3)]
    door = f.hole(DOOR_N - .6, DOOR_N + .6, -1.0, 2.35, back=FRAME)
    f.panel(m, PALE, 0, f.length, FOOT, 4.9, [*holes, door], WHITE)
    for c in NORTH:
        bracketed(m, f, c, .5, WHITE, carved=False)
    simple_trim(m, f, 15.3)
    f.moulding(m, WHITE, CORNICE, 0, f.length, (1, 1))
    pair(m, f, 0, 1.36, (1, 0))
    edges = [1.36, *(q for c in NORTH for q in (c - 1.0, c + 1.0)), f.length]
    for a, b in zip(edges[::2], edges[1::2]):
        if b - a > .2:
            plain_belt(m, f, a, b)
    base(m, f, ((.35, DOOR_N - .75), (DOOR_N + .75, f.length + .05)))
    f.block(m, WHITE, -.09, .35, FOOT, .02, -.05, .09)
    canopy(m, f, DOOR_N)


def base(m, f, stretches):
    """The dark plinth and the white course over it on the plain sides."""
    for a, b in stretches:
        f.block(m, shade(PLINTH, .95), a, b, FOOT, -.01, -.05, .08)
        f.block(m, WHITE, a, b, -.01, .2, -.05, .05)


def simple_trim(m, f, c, half=.5, low=.92):
    """Flat strips up to the belt and a small framed panel over the window: the plain windows round the veranda."""
    for k in (-1, 1):
        a, b = sorted((c + k * (half + .06), c + k * (half + .28)))
        f.block(m, WHITE, a, b, low - .1, 3.84, -.05, .05)
        if m.full:
            f.block(m, WHITE, a + .05, b - .05, low, 3.75, -.05, .07)
    f.block(m, WHITE, c - half + .06, c + half - .06, 3.28, 3.62, -.05, .02)
    if m.full:
        f.block(m, shade(WHITE, .95), c - half + .11, c + half - .11, 3.33, 3.57, -.05, .035)
    if low > .5:
        f.block(m, WHITE, c - half - .32, c + half + .32, low - .12, low - .02, -.05, .13)


def south_side(m, f):
    """Its right end is the street corner; `d` below are metres from that corner."""
    s = lambda d: f.length - d
    trimmed = [window(m, f, s(d) - .45, s(d) + .45, .92, 3.05, 2.45, (), (s(d),)) for d in SOUTH]
    plain = [window(m, f, s(d) - .48, s(d) + .48, .92, 3.05, 2.4, (), (s(d),)) for d in (8.35, 10.5, 12.8, 15.3)]
    door = window(m, f, s(6.0) - .52, s(6.0) + .52, .14, 3.05, 2.4, (), (s(6.0),))
    f.panel(m, PALE, 0, f.length, FOOT, 4.9, [*trimmed, *plain, door], WHITE)
    for d in SOUTH:
        bracketed(m, f, s(d), .45, WHITE, carved=False)
    for d, low in ((6.0, .14), (8.35, .92), (10.5, .92), (12.8, .92), (15.3, .92)):
        simple_trim(m, f, s(d), .5, low)
    if m.full:                                              # the lower panels of the glazed door
        f.block(m, FRAME, s(6.0) - .45, s(6.0) + .45, .22, .85, -.22, -.13)
        for k in (-1, 1):
            f.block(m, shade(FRAME, 1.15), s(6.0) + k * .23 - .13, s(6.0) + k * .23 + .13, .32, .76, -.14, -.115)
    f.moulding(m, WHITE, CORNICE, 0, s(9.05), (1, 0))
    f.moulding(m, WHITE, CORNICE, s(4.8), f.length, (0, 1))
    plain_belt(m, f, 0, s(4.78))
    pair(m, f, s(1.2), f.length, (0, 1))
    base(m, f, ((-.05, s(9.12)), (s(4.68), s(.35))))
    f.block(m, WHITE, s(.35), s(-.09), FOOT, .02, -.05, .09)


def yard_side(m, f):
    """guess: a row of the same plain windows."""
    places = [1.9 + 3.28 * k for k in range(6)]
    f.panel(m, PALE, 0, f.length, FOOT, 4.9, [window(m, f, c - .5, c + .5, .92, 3.05, 2.4, (), (c,)) for c in places], WHITE)
    for c in places:
        simple_trim(m, f, c)
    f.moulding(m, WHITE, CORNICE, 0, f.length, (1, 1))
    plain_belt(m, f, 0, f.length)
    base(m, f, ((-.05, f.length + .05),))


def pipes(m, front, north, grade):
    """Grey rainwater pipes with funnels, two between the narrow windows, one at each street corner, one in the north."""
    for f, s, o in ((front, 8.565, .3), (front, 10.64, .3), (front, -.1, .22), (front, front.length - .02, .24),
                    (north, 7.7, .16)):
        low = grade(*f.at(s, o)) - Y + .12
        f.tube(m, ZINC, [(s, low + .1, o), (s, 4.05, o), (s, 4.5, .62), (s, 4.75, .62)], .11)
        f.tube(m, ZINC, [(s, low + .12, o), (s, low, o + .12)], .11)
        f.block(m, ZINC, s - .12, s + .12, 4.72, 4.9, .5, .74)
        for y in (.6, 2.3):
            f.block(m, IRON, s - .07, s + .07, y, y + .03, .05, o + .07)
    front.tube(m, ZINC, [(6.75, 4.92, .6), (12.8, 4.92, .6)], .11)
    north.tube(m, ZINC, [(.3, 4.92, .6), (north.length + .5, 4.92, .6)], .11)


def build(m, grade):
    sw, se, ne, nw = walls(WAY)
    front, north, west, south = (Wall(a, b, Y) for a, b in ((se, ne), (ne, nw), (nw, sw), (sw, se)))
    street_front(m, front)
    north_side(m, north)
    south_side(m, south)
    yard_side(m, west)
    main_roof(m, front)
    attics(m, front)
    dormer(m, front)
    if m.full:
        pipes(m, front, north, grade)
    veranda(m, front, grade)
    yard(m, front, north, grade, DOOR_N)
    for f in (front, north, west, south):
        f.solid(m, 0, f.length, FOOT, 7)


SIGHTS = {'lesi-38': Sight('Особняк на вулиці Лесі Українки, 38', WAY, build, replaces=(WAY,), reach=40)}
