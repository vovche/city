"""Observation wheel of the amusement park over the canyon (OSM node 8717094200, attraction=big_wheel, at 395.5, 86.6).

One photograph shows it (2016, camera at 402, 98). A camera fitted to the corners of both rims gives sixteen spokes on
either side (4 px of error; 15 or 17 miss by far), rims 2.2 m apart for a radius of 7.8 m, horns a tenth longer, sixteen
open cabins 2.3 m wide with foot plates yellow and dark green by turns. The scale is a guess from the foot plates
(half a metre) and the benches (1.15 m, for two): the wheel is some 20 m high.
The middle stands 3.7 m south-east of the mapped node, so that the towers keep off the mapped footpath. A guess: the
platform, its steps and fence, the boarding stage (a rail of it shows between the towers) and the ticket booth.
"""
import math

from park_wheel_parts import FLOOR, R_TIP, TEAL, YELLOW, rod, wheel
from park_wheel_tower import tower
from sight_kit import Frame, Hole, Sight, flight, keep_clear

WAY = 337929612
MIDDLE, ALONG = (397.2, 89.9), (.84, -.5426)
WEST, EAST, DEEP = -3.8, 3.9, 3.3                # edges of the platform in the frame of the wheel
GATE, STAGE, RISE = .9, 1.5, .85                 # half the entrance; half the stage and its height
SIDE, TOP = 'stone_plinth__a5a197', 'stone_plinth__b3afa4'
WALL, TRIM = 'plaster_worn__d9d3c0', 'metal_painted__2f5d58'


def platform(m, f, grade, y):
    """A concrete slab on a stone foot: on the canyon side the ground falls two metres under it."""
    ring = [f.at(*p) for p in ((WEST, DEEP), (EAST, DEEP), (EAST, -DEEP), (WEST, -DEEP))]
    low = min(grade(*p) for p in ring) - .9
    c, half = f.at((WEST + EAST) / 2, 0), (EAST - WEST) / 2
    m.box(SIDE, c, f.d, half - .06, DEEP - .06, low, y - .16)
    m.box(TOP, c, f.d, half, DEEP, y - .18, y, bottom=True)
    for s0, s1 in ((WEST, -2.7), (2.7, EAST)):
        m.deck(DEEP - .1, (*f.at(s0, 0), y), (*f.at(s1, 0), y))
    ground = grade(*f.at(EAST + .7, 0))
    flight(m, TOP, f.at(EAST + .7, 0), f.at(EAST, 0), GATE, ground, y, grade=grade)
    return low


def stage(m, f, y):
    """The boarding stage under the lowest cabin with steps at both ends."""
    f.block(m, SIDE, -STAGE, STAGE, y - .05, y + RISE, -1.1, 1.1)
    m.deck(1.1, (*f.at(-STAGE, 0), y + RISE), (*f.at(STAGE, 0), y + RISE))
    for sign in (-1, 1):
        flight(m, SIDE, f.at(sign * 2.7, 0), f.at(sign * STAGE, 0), 1.0, y, y + RISE)
        if m.full:
            rail(m, f, (-STAGE + .06, sign * 1.04), (STAGE - .06, sign * 1.04), y + RISE)


def rail(m, f, a, b, y, height=.95, gap=.0):
    """Posts with a hand rail and a middle bar; `gap` between thin uprights fills it to a fence."""
    long = math.dist(a, b)
    at = lambda t, h: f.p(a[0] + (b[0] - a[0]) * t, y + h, a[1] + (b[1] - a[1]) * t)
    posts = max(1, round(long / 1.6))
    for k in range(posts + 1):
        rod(m, YELLOW, at(k / posts, -.04), at(k / posts, height + .03), .06, 4)
    for h in (.12, height) if gap or not m.full else (height / 2, height):
        rod(m, YELLOW, at(0, h), at(1, h), .045, 4)
    count = round(long / gap) if gap and m.full else 0
    for k in range(count):
        if (k + .5) / count * posts % 1 > .04:
            rod(m, TEAL, at((k + .5) / count, .12), at((k + .5) / count, height), .02)


def fence(m, f, low, y):
    """Round the platform on its edge, open at the steps on the side of the alley."""
    s0, s1, n = WEST + .1, EAST - .1, DEEP - .1
    line = ((s1, -GATE), (s1, -n), (s0, -n), (s0, n), (s1, n), (s1, GATE))
    for a, b in zip(line, line[1:]):
        rail(m, f, a, b, y, 1.05, .16)
        m.solid(f.at(*a), f.at(*b), .1, low, y + 1.05)


def booth(m, f, grade):
    """The ticket booth beside the way in: a small plain house with a counter window (a guess)."""
    c, half = f.at(4.6, 6.3), .85
    corners = [(c[0] + f.d[0] * u * half + f.n[0] * v * half, c[1] + f.d[1] * u * half + f.n[1] * v * half)
               for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    heights = [grade(*p) for p in corners]
    y, low = max(heights) + .12, min(heights) - .8
    m.box(SIDE, c, f.d, half + .06, half + .06, low, y)
    glass, door = 'glass__26323a', 'metal_painted__4d5a55'
    holes = ([], [Hole(0, y + .04, .8, 1.95, back=door, deep=.08)], [Hole(0, y + 1.0, 1.0, .85, back=glass, deep=.1)],
             [Hole(0, y + .95, 1.0, .9, back=glass, deep=.1)])
    for a, b, hole in zip(corners, corners[1:] + corners[:1], holes):
        m.panel(WALL, a, b, y, y + 2.25, hole)
        m.solid(a, b, .15, low, y + 2.4)
        if m.full and hole and hole[0].back == glass:
            side = Frame(a, b)
            foot = hole[0].y
            for s in (-.5, 0, .5):
                side.block(m, TRIM, s - .025, s + .025, foot, foot + hole[0].h, -.09, .02)
            for h in (0, hole[0].h):
                side.block(m, TRIM, -.53, .53, foot + h - .03, foot + h + .03, -.085, .025)
            side.block(m, TRIM, -.65, .65, foot - .09, foot - .04, -.04, .24)
    m.box(TRIM, c, f.d, half + .22, half + .22, y + 2.24, y + 2.36, bottom=True)


def build(m, grade):
    """The hub hangs so high that the lowest cabin clears the stage by a step."""
    f = Frame(*((MIDDLE[0] + ALONG[0] * k, MIDDLE[1] + ALONG[1] * k) for k in (-1, 1)))
    grid = [f.at(WEST + (EAST - WEST) * i / 4, DEEP * (j / 2 - 1)) for i in range(5) for j in range(5)]
    y = round(max(grade(*p) for p in grid) + .14, 2)
    hub = y + RISE + .3 + FLOOR + R_TIP
    low = platform(m, f, grade, y)
    stage(m, f, y)
    fence(m, f, low, y)
    wheel(m, f, hub)
    for side in (-1, 1):
        tower(m, f, hub, y, side)
    booth(m, f, grade)
    keep_clear(m, grade, [f.at(*p) for p in ((-7.4, -3.4), (10.2, -3.4), (10.2, 5), (4, 12), (-4, 12), (-7.4, 5))])


SIGHTS = {'park-wheel': Sight('Колесо огляду в парку атракціонів', WAY, build, reach=15)}
