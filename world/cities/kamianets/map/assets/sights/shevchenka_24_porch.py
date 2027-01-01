"""The porch of the school: a concrete landing with steps to both sides along the wall, a tin canopy on two iron posts.

From photograph a-shev-24/00: posts 3.4 m apart and 2.4 m before the wall of the middle, eaves 3.35 m and ridge 4.3
m high, an iron valance along the edges, a railing between the posts, a low cheek block beside the northern steps.
guess: the northern steps have the depth of the landing, the southern ones mirror them; brackets at the wall.
"""
import math

from sight_kit import UP, flight, shade

from shevchenka_24_front import MIDDLE, SILL, SOUTH
from shevchenka_24_kit import IRON, TIN, ZINC

SLAB = 'stone_plinth__a29a8e'
HALF, OUT = 1.72, 2.42                                      # posts: metres from the axis, metres from the middle wall
EAVE, RIDGE, WIDE, EDGE = 3.36, 4.26, 2.2, 2.75             # the canopy: heights, half its width, its front edge
SOUTHERN, NORTHERN, DEEP = 2.55, 2.45, 2.75                 # ends of the landing from the axis, its depth
STEPS = 1.0


def porch(m, w, grade):
    """`w`: the middle wall of the front, counted from the south."""
    c, y = SOUTH - MIDDLE, w.y
    landing(m, w, c, grade)
    canopy(m, w, c)
    for s in (c - HALF, c + HALF):
        m.beam(IRON, w.p(s, SILL - .05, OUT), w.p(s, EAVE, OUT), .08)
        m.round_solid(w.at(s, OUT), .15, y - .5, y + 3)
    railing(m, w, c - HALF, c + HALF, OUT)
    m.solid(w.at(c - SOUTHERN, DEEP - .15), w.at(c + NORTHERN, DEEP - .15), .1, y - 1.4, y + .75)


def landing(m, w, c, grade):
    a, b, y = c - SOUTHERN, c + NORTHERN, w.y
    low = min(grade(*w.at(s, o)) for s in (a, b) for o in (0, DEEP)) - y - .5
    w.block(m, SLAB, a, b, low, SILL - .02, -.02, DEEP)
    m.deck(DEEP / 2, (*w.at(a, DEEP / 2), y + SILL), (*w.at(b, DEEP / 2), y + SILL))
    if m.full:
        w.block(m, shade(SLAB, 1.08), a - .02, b + .02, SILL - .1, SILL, .13, DEEP + .04)
    inner, outer = .16, DEEP - .55
    middle, half = (inner + outer) / 2, (outer - inner) / 2
    for s, sign in ((a, -1), (b, 1)):
        far = s + sign * STEPS
        foot = grade(*w.at(far, middle)) - .0
        flight(m, SLAB, w.at(far, middle), w.at(s, middle), half, foot, y + SILL - .02, .15, grade)
        top = (foot - y + SILL) / 2 + .12
        w.block(m, shade(SLAB, .94), *sorted((s + sign * .01, far + sign * .1)), low - .3, top, outer + .02, DEEP)


def canopy(m, w, c):
    """Two slopes with a ridge square to the wall, seen from both sides; the gable is filled with iron lace."""
    for sign in (-1, 1):
        far = c + sign * WIDE
        ring = [w.p(c, RIDGE, .1), w.p(far, EAVE, .1), w.p(far, EAVE, EDGE), w.p(c, RIDGE, EDGE)]
        m.face('roof_tin__d3d7d8', ring, UP)
        m.face(ZINC, [(x, h - .035, z) for x, h, z in ring], (0, -1, 0))
        m.beam(ZINC, w.p(c + sign * WIDE, EAVE, .1), w.p(c + sign * WIDE, EAVE, EDGE), .06)
        m.beam(ZINC, w.p(c + sign * WIDE, EAVE - .01, EDGE), w.p(c, RIDGE - .01, EDGE), .06)
    if not m.full:
        w.shape(m, IRON, [(c - WIDE + .1, EAVE), (c + WIDE - .1, EAVE), (c, RIDGE - .06)], EDGE - .05)
        return
    for o in (.3, OUT):
        m.beam(IRON, w.p(c - WIDE + .1, EAVE - .04, o), w.p(c + WIDE - .1, EAVE - .04, o), .05)
        for sign in (-1, 1):
            m.beam(IRON, w.p(c + sign * (WIDE - .1), EAVE - .03, o), w.p(c, RIDGE - .08, o), .04)
    lace(m, w, c)
    for sign in (-1, 1):
        s = c + sign * HALF
        m.beam(IRON, w.p(s, EAVE - .04, .1), w.p(s, EAVE - .04, OUT), .05)
        m.beam(IRON, w.p(s, EAVE - .32, .1), w.p(s, EAVE - .32, OUT), .025)
        m.beam(IRON, w.p(s, EAVE - .9, .02), w.p(s, EAVE - .06, .8), .04)
        for k in range(9):                                  # hoops of the valance along the slopes
            o = .22 + (OUT - .3) * k / 8
            m.beam(IRON, w.p(s, EAVE - .06, o - .1), w.p(s, EAVE - .32, o), .018)
            m.beam(IRON, w.p(s, EAVE - .06, o + .1), w.p(s, EAVE - .32, o), .018)
        teeth = 22                                          # the scalloped edge of the sheet over the gable
        for k in range(teeth):
            u0, u1 = k / teeth, (k + 1) / teeth
            at = lambda u, drop: (c + sign * WIDE * (1 - u), EAVE + (RIDGE - EAVE) * u - drop)
            for turn in (1, -1):
                m.face(ZINC, [w.p(*at(u0, .02), EDGE + .035), w.p(*at(u1, .02), EDGE + .035),
                              w.p(*at((u0 + u1) / 2, .14), EDGE + .035)], tuple(turn * k for k in w.f.out))


def lace(m, w, c):
    """A net of crossed bars in the gable, a row of hoops hanging between the posts."""
    high = lambda s: EAVE + (RIDGE - EAVE) * (1 - abs(s - c) / WIDE) - .08
    o, step = OUT + .02, .17
    count = int(2 * WIDE / step)
    for lean in (-1, 1):
        for k in range(-3, count + 4):
            s = c - WIDE + step * k
            points = [(s + lean * t * .05, EAVE - .02 + t * .05) for t in range(19)]
            inside = [p for p in points if abs(p[0] - c) < WIDE - .1 and p[1] < high(p[0])]
            if len(inside) > 1:
                m.beam(IRON, w.p(*inside[0], o), w.p(*inside[-1], o), .016)
    m.beam(IRON, w.p(c - HALF, EAVE - .32, OUT), w.p(c + HALF, EAVE - .32, OUT), .025)
    hoops = 13
    for k in range(hoops):
        s, r = c - HALF + 2 * HALF * (k + .5) / hoops, HALF / hoops
        pts = [(s + r * .8 * math.cos(q * math.pi / 3), EAVE - .19 + .11 * math.sin(q * math.pi / 3)) for q in range(7)]
        for p, q in zip(pts, pts[1:]):
            m.beam(IRON, w.p(*p, OUT), w.p(*q, OUT), .018)


def railing(m, w, a, b, o):
    """Iron bars with a scroll like a vase between every two of them."""
    top, low = SILL + 1.12, SILL + .1
    for y in (low, low + .34, top) if m.full else (low, top):
        m.beam(IRON, w.p(a, y, o), w.p(b, y, o), .035)
    count = 8 if m.full else 4
    for k in range(count + 1):
        s = a + (b - a) * k / count
        m.beam(IRON, w.p(s, SILL, o), w.p(s, top + .14, o), .022)
        if k == count or not m.full:
            continue
        s, r = s + (b - a) / count / 2, (b - a) / count * .36
        for sign in (-1, 1):
            curve = [(.35, .4), (1, .56), (.9, .76), (.3, .9), (.75, 1.0)]
            for p, q in zip(curve, curve[1:]):
                m.beam(IRON, w.p(s + sign * r * p[0], SILL + p[1], o), w.p(s + sign * r * q[0], SILL + q[1], o), .02)
        m.beam(IRON, w.p(s, low, o), w.p(s, low + .34, o), .02)
