"""Shell of the supermarket: the waving yellow cornice, the round canopy under a dome, the blue annex, the yellow neighbour.

In the metres of the house (see furshet.py): x along the street from the south corner, z out to the street, y from the terrace.
"""
import math

from boys_gymnasium_kit import guard, quad
from commercial_bank_parts import Side, slab, turned
from sight_kit import DOWN, UP, walls

YELLOW, UNDER = 'metal_profiled__e3bd36', 'metal_profiled__c9a32c'
GREY, INNER = 'metal_profiled__8c8d8b', 'metal_profiled__77797a'
STONE, WHITE = 'stone_plinth__8d8472', 'metal_painted__eceeea'
GLASS, DARK, BLUE = 'glass__39454c', 'metal_painted__3b3f43', 'plaster_worn__2f56a5'
STEEL, FELT, OCHRE = 'metal_painted__8f8a84', 'roof_felt__5d5a55', 'plaster_worn__e0b863'
DOME, SHEET = 'metal_painted__6b5b50', 'metal_painted__cfcac0'
LOW, HIGH = 6.4, 7.65                                    # edges of the cornice
POSTS = (9.5, 14.9, 20.6, 26.3, 33.0, 39.0, 44.5)       # it waves from post to post
HUB, RING = (3.95, .8), 5.0                             # the canopy round its column


def fascia(m, points, inner=None):
    """A steel band through [(x, z), ...] that is seen from the outer side; `inner` its back."""
    for a, b in zip(points, points[1:]):
        f = Side(a, b)
        quad(m, f, YELLOW, 0, f.length, LOW, HIGH, 0)
        if inner and m.full:
            quad(m, Side(b, a), inner, 0, f.length, LOW, HIGH, .06)


def wave(m):
    """The cornice of the street front: a bow from post to post, a lid over it and a soffit under it."""
    steps = 8 if m.full else 3
    points = []
    for a, b in zip(POSTS, POSTS[1:]):
        points += [(a + (b - a) * k / steps, .75 + .95 * math.sin(math.pi * k / steps)) for k in range(steps)]
    points.append((POSTS[-1], .75))
    fascia(m, points)
    for (x0, z0), (x1, z1) in zip(points, points[1:]):
        m.lid(FELT, [(x0, z0), (x1, z1), (x1, -.3), (x0, -.3)], HIGH)
        m.lid(UNDER, [(x0, z0), (x1, z1), (x1, 0), (x0, 0)], LOW, DOWN)
    end = Side((POSTS[-1], .75), (POSTS[-1], -2.6))
    quad(m, end, YELLOW, 0, end.length, LOW, HIGH, 0)
    fascia(m, [(HUB[0] + RING - .04, HUB[1] - .1), points[0]])           # runs on into the ring of the canopy
    m.solid((POSTS[0], .6), (POSTS[-1], .6), .6, LOW, HIGH)


def canopy(m):
    """A ring of the same band round a column that opens like an umbrella, a dark dome over it."""
    count = 40 if m.full else 14
    at = lambda r, k: (HUB[0] + r * math.sin(2 * math.pi * k / count), HUB[1] + r * math.cos(2 * math.pi * k / count))
    fascia(m, [at(RING, k) for k in range(count + 1)], INNER)
    for k in range(count):                               # the pale skin under the dome
        a, b, c, d = at(RING - .05, k), at(RING - .05, k + 1), at(.5, k + 1), at(.5, k)
        m.face(SHEET, [(a[0], HIGH - .2, a[1]), (b[0], HIGH - .2, b[1]), (c[0], 6.95, c[1]), (d[0], 6.95, d[1])], DOWN)
        m.face(YELLOW, [(*at(RING, k)[:1], HIGH, at(RING, k)[1]), (*at(RING, k + 1)[:1], HIGH, at(RING, k + 1)[1]),
                        (*at(RING - .4, k + 1)[:1], HIGH, at(RING - .4, k + 1)[1]), (*at(RING - .4, k)[:1], HIGH, at(RING - .4, k)[1])], UP)
    rows = [((RING - .35) * math.cos(a), HIGH - .05 + 2.6 * math.sin(a)) for a in (math.pi / 2 * k / 7 for k in range(8))]
    turned(m, DOME, HUB, rows, 32, smooth=True)
    turned(m, STEEL, HUB, [(.27, -.6), (.24, 5.9), (.42, 6.4), (.5, 7.0)], 14, smooth=True)
    for k in range(16) if m.full else ():
        a = 2 * math.pi * (k + .5) / 16
        u, v = math.sin(a), math.cos(a)
        p = lambda r, y: (HUB[0] + r * u, y, HUB[1] + r * v)
        m.beam(DARK, p(.3, 6.1), p(RING - .1, HIGH - .3), .1)
        m.beam(DARK, p(2.7, 6.75), p(2.7, 7.25), .06)
        if k % 2 == 0:
            m.beam(DOME, p(RING - .4, HIGH), p(RING - .4, HIGH + .25), .1)
    m.round_solid(HUB, .3, -.6, 6.9)


def annex(m, ground):
    """The low blue house between the supermarket and its neighbour, behind the last board."""
    low, top = -.9, 5.55
    a, b, c, d = (39.0, -3.0), (58.2, -1.0), (58.2, -14), (39.0, -14)
    f = Side(a, b)
    panes = [(6.9, .3), (8.2, .3), (15.2, .3), (16.7, .3), (11.5, 2.85), (14.7, 2.85), (16.2, 2.85)]
    quad(m, f, BLUE, 0, f.length, low, top, 0)
    for s, y in panes:
        slab(m, f, WHITE, s - .48, s + .48, y, y + 1.35, .07)
        quad(m, f, GLASS, s - .36, s + .36, y + .12, y + 1.23, .08)
    slab(m, f, 'metal_painted__9a9c9c', 3.7, 4.9, -.05, 2.05, .07)
    quad(m, f, DARK, 3.8, 4.8, 0, 1.97, .08)
    slab(m, f, WHITE, 0, f.length, top - .02, top + .1, .15)
    for p, q in ((b, c), (c, d)):
        quad(m, Side(p, q), BLUE, 0, math.dist(p, q), low, top, 0)
    m.lid(FELT, [a, b, c, d], top + .1)
    guard(m, [a, b, c, d], low, top)


def neighbour(m, way, floor):
    """The yellow shops round the brick tower: windows high up on the sides to the streets, long blank boards under them.

    guess: every side but the south-east corner."""
    ring = walls(way)
    low, top = floor - 1.6, floor + 6.7
    for a, b in zip(ring, ring[1:] + ring[:1]):
        f = Side(a, b)
        long = f.length
        quad(m, f, OCHRE, 0, long, low, top, 0)
        if long < 9:
            continue
        quad(m, f, STONE, 0, long, low, floor + .45, .05 if m.full else 0)
        count = max(1, int((long - 1) / 5.2))
        for k in range(count):
            s = long * (k + .5) / count
            slab(m, f, WHITE, s - 2.1, s + 2.1, floor + 4.55, floor + 6.05, .05)
            for n in range(5):
                quad(m, f, GLASS, s - 2.02 + .82 * n, s - 1.28 + .82 * n, floor + 4.63, floor + 5.97, .06)
            if m.full:
                m.beam(WHITE, f.p(s + long / count / 2 - .12, floor, .1), f.p(s + long / count / 2 - .12, top, .1), .11)
        slab(m, f, WHITE, 0, long, top - .1, top + .1, .3)
    m.lid(FELT, ring, top + .1)
    guard(m, ring, low, top)
