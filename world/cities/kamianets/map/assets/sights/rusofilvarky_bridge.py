"""Green metal footbridge over the Smotrych at the foot of the Ruski Filvarky stairs (way 121822288).

Photographs c12-rf-stairs: 01 the whole bridge from the stairs, 04, 05 and 06 its north-east end (2016, 2017).
01: two riveted arched trusses, each of nine posts of paired angles with diagonals that fall to the middle one; struts,
crosses and two portals with curved knees over the heads; rusty bars for a railing; boards across on a deck a hand over
the lower chord; a mint pipe along the downstream side, inside the truss; two stone piers, the far one on the meadow.
04, 05: the end railing with a flat top and two bars, posts of coarse concrete with cast-iron feet of lamps, a blue
graffito.
Measured by the perspective of 01: panels of 2.3 m, height 3.6 m over the lower chord, rails at
0.3, 0.72 and 1.14 m, the pipe at 0.32 m. The map draws the bare deck.
The steel looks level on 01; the banks of the map differ by 1.5 m, so the deck climbs to the north-east.
Guesses: height of the lamp columns (their heads are on no photograph), the walls under both ends, the bends
of the pipe, the railing across the south half of the end by the stairs (bushes hide it on 01).

`s` runs along the bridge from the stairs, `w` across it, downstream (south-east) positive.
"""
import math
import random

from block_letters import bars
from rusofilvarky_bridge_parts import (ALONG, BEAM, BLUE, BOARDS, CHORD, CROWN, GAP, GREEN, INK, LONG, LOW, NODES, PALE,
                                       RISE, RUST, SHADE, SIDE, at, lamp_post, p, pipe, plants, road, stonework, turned)
from sight_kit import DOWN, UP, Sight, keep_clear


# --- trusses ---
def post(m, mat, s, w, y0, y1, half=.05, across=.05):
    m.box(mat, at(s, w), ALONG, half, across, road(s) + y0, road(s) + y1, bottom=True)


def twin(m, mat, a, b, u):
    """A diagonal of two angles with a slit between them, from (s, y) a to b in the plane of the truss."""
    long = math.dist(a, b)
    ds, dy = (b[0] - a[0]) / long, (b[1] - a[1]) / long
    for o in (-.042, .042):
        m.beam(mat, p(a[0] - dy * o, u * SIDE, a[1] + ds * o), p(b[0] - dy * o, u * SIDE, b[1] + ds * o), .1, .05)


def truss(m, u):
    w = u * SIDE
    top = [CHORD + r for r in RISE]
    m.beam(LOW, p(NODES[0] - .35, w, CHORD - .1), p(NODES[-1] + .35, w, CHORD - .1), .1, .2)
    for y in (CHORD - .185, CHORD):
        m.beam(LOW, p(NODES[0] - .36, w, y), p(NODES[-1] + .36, w, y), .21, .03)
    for k in range(10):
        a, b = NODES[k], NODES[k + 1]
        m.beam(PALE, p(a, w, top[k] - .05), p(b, w, top[k + 1] - .05), .15, .12)
        m.beam(CROWN, p(a, w, top[k] + .025), p(b, w, top[k + 1] + .025), .25, .028)
    for k in range(1, 10):
        s = NODES[k]
        for o in (-.05, .05):
            post(m, GREEN, s + o, w, CHORD, top[k] - .05, .032, .065)
        post(m, SHADE, s, w, CHORD, top[k] - .05, .03, .012)
        post(m, GREEN, s, w, CHORD, CHORD + .2, .2, .035)                       # plates that hold the members
        if 1 < k < 9:
            post(m, GREEN, s, w, top[k] - .32, top[k] - .08, .17, .03)
    for k in range(1, 5):                                                       # they fall towards the middle
        twin(m, GREEN, (NODES[k] + .1, top[k] - .2), (NODES[k + 1] - .1, CHORD + .1), u)
        twin(m, PALE, (NODES[10 - k] - .1, top[10 - k] - .2), (NODES[9 - k] + .1, CHORD + .1), u)


def knee(m, k, u):
    """The curved plate of a portal between a post and the strut over the way."""
    s, top = NODES[k], CHORD + RISE[k] - .06
    for o in (-.015, .015):
        rim = [p(s + o, u * a, top - b) for a, b in ((1.11, 0), (1.11, .82), (1.0, .5), (.84, .28), (.62, .13),
                                                     (.34, .04), (.34, 0))]
        m.face(SHADE, rim, turned(1 if o > 0 else -1, 0))


def bracing(m):
    for k in range(3, 8):
        s, y = NODES[k], CHORD + RISE[k] - .06
        m.beam(GREEN, p(s, -SIDE, y), p(s, SIDE, y), .1, .1)
        if k < 7:
            high = CHORD + RISE[k + 1] - .06
            m.beam(GREEN, p(s, -SIDE, y), p(NODES[k + 1], SIDE, high), .06, .06)
            m.beam(GREEN, p(s, SIDE, y - .03), p(NODES[k + 1], -SIDE, high - .03), .06, .06)
    for k in (3, 7):
        for u in (-1, 1):
            knee(m, k, u)


# --- way ---
OPEN = .1                                                  # the landing of the stairs ends here, across the bridge


def boards(m):
    """Boards laid across over the plain deck of the map, each a little askew."""
    r, count = random.Random(4), 126
    step = LONG / count
    under = [p(s, w, .013) for s, w in ((0, -1), (LONG, -1), (LONG, 1), (0, 1))]
    m.face(GAP, under, UP)
    for k in range(count):
        s0, s1 = step * k + .006 + r.random() * .008, step * (k + 1) - .006
        left, right, lift = -1.03 - r.random() * .05, 1.03 + r.random() * .05, .026 + r.random() * .012
        mat = BOARDS[r.randrange(3)]
        ring = [(s0, left), (s1, left), (s1, right), (s0, right)]
        m.face('floor_' + mat, [p(*q, lift) for q in ring], UP)
        for (a, b), out in zip(zip(ring, ring[1:] + ring[:1]), ((0, -1), (1, 0), (0, 1), (-1, 0))):
            m.face(mat, [p(*a, -.04), p(*b, -.04), p(*b, lift), p(*a, lift)], turned(*out))
    for u in (-1, 1):
        m.face(mat, [p(0, u, -.04), p(LONG, u, -.04), p(LONG, u * 1.03, -.04), p(0, u * 1.03, -.04)], DOWN)


def girders(m):
    """What carries the boards: beams of wood on cross-beams of steel, and plain girders over the piers."""
    for w in (-.8, 0, .8):
        m.beam(BEAM, p(.1, w, -.2), p(LONG - .1, w, -.2), .15, .15)
    for s in (*NODES[1:-1], *((a + b) / 2 for a, b in zip(NODES[1:-1], NODES[2:-1]))):
        m.beam(RUST, p(s, -SIDE, -.36), p(s, SIDE, -.36), .1, .15)
    for a, b in ((.1, NODES[0] - .4), (NODES[-1] + .4, LONG - .1)):
        for w in (-.98, .98):
            m.beam(RUST, p(a, w, -.36), p(b, w, -.36), .12, .26)


def rod(m, mat, s0, s1, w, y, thick=.028):
    m.beam(mat, p(s0, w, y), p(s1, w, y), thick)


def railings(m):
    for y in (1.14, .72, .3):
        for u in (-1, 1):
            first = 1.35 if u < 0 else .1
            if y < 1 or u < 0:
                rod(m, RUST, first, 24.85, u * 1.1, y)
            else:                                                               # the flat bar ends on the truss
                rod(m, GREEN, 4.5, 24.85, u * 1.1, 1.1)
    post(m, GREEN, 2.17, -1.16, -.48, 1.16, .075, .012)                         # an angle by the stairs, upstream
    post(m, SHADE, 2.107, -1.1, -.48, 1.16, .012, .05)
    for s in (.15, 1.15, 2.15):
        post(m, GREEN, s, 1.14, -.4, 1.03, .045, .03)
    m.beam(PALE, p(.05, 1.1, 1.07), p(4.85, 1.1, 1.07), .045, .09)
    post(m, GREEN, .05, OPEN, -.4, 1.03, .045, .03)                              # across the half that no landing meets
    m.beam(PALE, p(.05, OPEN - .03, 1.07), p(.05, 1.12, 1.07), .045, .09)
    for y in (.3, .72):
        m.beam(RUST, p(.05, OPEN, y), p(.05, 1.1, y), .028)
    for u in (-1, 1):                                                           # the far end of 04
        for s in (24.95, 26.1, 27.12):
            post(m, GREEN, s, u * 1.1, -.4, 1.01, .035, .05)
        for s0, s1 in ((24.2, 25.9), (25.9, 27.4)):
            m.beam(PALE, p(s0, u * 1.1, 1.035), p(s1, u * 1.1, 1.035), .075, .07)
        for y in (.37, .71):
            rod(m, PALE, 24.8, 27.3, u * 1.1, y, .03)


# --- paint ---
def date(m):
    """28.06.09 on the top rail by the stairs (01); the names of private people before it are left out."""
    for bar in bars('28.06.09', 0, 0, .044, .062, .068, .011):
        m.face(INK, [p(2.27 - a, 1.1 - .0225 - .008, 1.041 + b) for a, b in bar], turned(0, -1))


def graffito(m):
    """Blue strokes on the inner face of the upstream post (04)."""
    face = lambda s, h: p(27.2 + s, -1.37 + .27 + .012, h)
    for mat, wide, line in ((BLUE, .06, ((.06, .32), (.1, .44), (.22, .56), (.24, .5))),
                            (BLUE, .07, ((.2, .48), (.43, .52))),
                            ('plain__7db9d6', .035, ((.13, .4), (.15, .24))),
                            ('plain__6fa9a0', .014, ((.29, .15), (.26, .0), (.2, -.06)))):
        for (a, b), (c, d) in zip(line, line[1:]):
            n = math.hypot(c - a, d - b) * 2 / wide
            x, y = -(d - b) / n, (c - a) / n
            m.face(mat, [face(a + x, b + y), face(c + x, d + y), face(c - x, d - y), face(a - x, b - y)], turned(0, 1))


# --- from afar ---
def far_truss(m, u):
    """Ribbons between shared corners: one piece, so that the game keeps the thin bars."""
    node = lambda s, y: [p(s + a, u * SIDE, y + b) for a, b in ((-.1, 0), (0, .1), (.1, 0), (0, -.1))]
    high, low = [node(s, CHORD + r) for s, r in zip(NODES, RISE)], [node(s, CHORD - .1) for s in NODES]
    high[0], high[-1] = low[0], low[-1]

    def strip(mat, a, b, k):
        for sign in (-1, 1):
            m.face(mat, [a[k], a[k + 2], b[k + 2], b[k]], turned(0, sign))
    for k in range(11):
        for sign in (-1, 1):
            m.face(GREEN, high[k], turned(0, sign))
            m.face(LOW, low[k], turned(0, sign))
        if k < 10:
            strip(PALE, high[k], high[k + 1], 1)
            strip(LOW, low[k], low[k + 1], 1)
        if 0 < k < 10:
            strip(GREEN, high[k], low[k], 0)
            if k != 5:
                strip(GREEN, high[k], low[k + (1 if k < 5 else -1)], 0)
    return high


def far_bridge(m):
    a, b = (far_truss(m, u) for u in (-1, 1))
    for k in range(3, 8):
        for side in (UP, DOWN):
            m.face(GREEN, [a[k][0], a[k][2], b[k][2], b[k][0]], side)
    for u in (-1, 1):
        for s0, s1 in ((1.4 if u < 0 else .1, 4.5), (24.2, 27.3)):
            m.beam(PALE, p(s0, u * 1.1, 1.03), p(s1, u * 1.1, 1.03), .1, .14)
        edge = [p(s, u * 1.05, y) for s, y in ((0, -.12), (LONG, -.12), (LONG, .03), (0, .03))]
        m.face(BOARDS[0], edge, turned(0, u))
    m.face('floor_' + BOARDS[0], [p(s, w, .03) for s, w in ((0, -1.05), (LONG, -1.05), (LONG, 1.05), (0, 1.05))], UP)


def guards(m):
    """Nobody falls through the trusses; downstream the pipe keeps walkers a little farther in."""
    for w, first in ((-1.28, 1.35), (1.03, 0.0)):
        for k in range(7):
            a, b = (first + (LONG - first) * (k + j) / 7 for j in (0, 1))
            m.solid(at(a, w), at(b, w), .27, road(a) - .5, road(b) + 1.05)
    m.solid(at(.05, OPEN), at(.05, 1.1), .27, road(0) - .5, road(0) + 1.05)


def bridge(m, grade):
    stonework(m, grade)
    for u in (-1, 1):
        lamp_post(m, grade, u)
    pipe(m)
    plants(m, grade)
    if not m.full:
        far_bridge(m)
        return
    for u in (-1, 1):
        truss(m, u)
    for part in (bracing, boards, girders, railings, date, graffito, guards):
        part(m)
    keep_clear(m, grade, [at(s, w) for s, w in ((4.5, -10), (23.5, -10), (23.5, 5), (4.5, 5))])


SIGHTS = {'rusofilvarky-bridge': Sight('Місток до Русько-фільварецьких сходів', 121822288, bridge, reach=45)}
