"""Fence of stone posts and wrought iron round the mansion on Lesi Ukrainky street 60, and its hedge."""
import math

from lesi_60_kit import Side, at, curl, ribbon
from sight_kit import keep_clear, leaves

POST, WALL, BLACK = 'stone_plinth__6f7272', 'stone_plinth__8b8a84', 'metal_painted__1c1e20'
STREET = -2.2                                               # the line of the fence before the front
EAST = (-14.2, -8.8, -3.8, -.45, 2.55, 8.0, 11.2, 16.2)   # posts along the street; the gate stands between 8 and 11.2
NORTH, LANE = 21.2, (3.0, 8.4, 13.9, 19.4, 24.9, 30.2)      # posts along the crossing street


def post(m, c, along, top, foot):
    """A fluted stone post with a cap of upright rolls."""
    m.box(POST, c, along, .25, .25, foot, top - .22)
    m.box(POST, c, along, .3, .3, top - .3, top, bottom=True)
    if not m.full:
        return
    side = (-along[1], along[0])
    m.box(POST, c, along, .29, .29, top - .52, top - .42, bottom=True)
    for k in (-.15, .15):
        for sign in (-1, 1):
            for d, n in ((along, side), (side, along)):
                p = (c[0] + d[0] * k + n[0] * .3 * sign, c[1] + d[1] * k + n[1] * .3 * sign)
                m.box(POST, p, d, .12, .035, top - .27, top + .03, bottom=True)


def pikes(m, f, s0, s1, y, high, step=.25):
    """Upright bars with points, two rails and small hearts under the upper one."""
    for h in (high - .22, .16):
        m.beam(BLACK, lift(f, s0, y(s0) + h), lift(f, s1, y(s1) + h), .035)
    if not m.full:
        a, b = f.at(s0), f.at(s1)
        for sign in (1, -1):
            m.face(BLACK, [(*a[:1], y(s0) + .3, a[1]), (*b[:1], y(s1) + .3, b[1]), (*b[:1], y(s1) + .5, b[1]),
                           (*a[:1], y(s0) + .5, a[1])], (f.out[0] * sign, 0, f.out[2] * sign))
        return
    count = max(1, round((s1 - s0) / step))
    for k in range(1, count):
        s = s0 + (s1 - s0) * k / count
        top = y(s) + high - (.12 if k % 2 else 0)
        bar(m, f, s, y(s), top)
        if k % 2:
            for t in (-1, 1):
                pts = [(s + t * u, v) for u, v in ((.0, -.42), (.08, -.33), (.045, -.25), (.02, -.31))]
                strip(m, f, [(a, y(s) + high + b) for a, b in pts])


def lift(f, s, y):
    x, z = f.at(s)
    return x, y, z


def bar(m, f, s, y0, y1, r=.011):
    """A thin three-sided bar with a point."""
    ring = [(f.at(s - r, -r)), (f.at(s + r, -r)), (f.at(s, r * 1.2))]
    c = f.at(s)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        out = ((a[0] + b[0]) / 2 - c[0], 0, (a[1] + b[1]) / 2 - c[1])
        m.face(BLACK, [(a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1 - .1, b[1]), (a[0], y1 - .1, a[1])], out)
    w = .026
    for sign in (1, -1):
        m.face(BLACK, [lift(f, s - w, y1 - .1), lift(f, s, y1 - .14), lift(f, s + w, y1 - .1), lift(f, s, y1)],
               (f.out[0] * sign, 0, f.out[2] * sign))


def strip(m, f, pts, width=.018):
    for (s0, y0), (s1, y1) in zip(pts, pts[1:]):
        n = math.hypot(s1 - s0, y1 - y0)
        u, v = -(y1 - y0) / n * width / 2, (s1 - s0) / n * width / 2
        for sign in (1, -1):
            m.face(BLACK, [lift(f, s0 - u, y0 - v), lift(f, s1 - u, y1 - v), lift(f, s1 + u, y1 + v), lift(f, s0 + u, y0 + v)],
                   (f.out[0] * sign, 0, f.out[2] * sign))


def span(m, grade, a, b, wall=.45, high=1.15, solid=True):
    """A stretch between two posts: a low stone wall with a slab that follows the ground, iron above."""
    f = Side(a, b)
    parts = max(1, round(f.length / 2.8))
    ground = [max(grade(*f.at(f.length * k / parts, o)) for o in (-.3, 0, .3)) for k in range(parts + 1)]
    for k in range(parts):
        s0, s1 = f.length * k / parts, f.length * (k + 1) / parts
        low = min(grade(*f.at(s, o)) for s in (s0, s1) for o in (-.3, 0, .3)) - .8
        top = max(ground[k], ground[k + 1]) + wall
        c = f.at((s0 + s1) / 2)
        m.box(WALL, c, f.d, (s1 - s0) / 2, .2, low, top - .1)
        m.box(POST, c, f.d, (s1 - s0) / 2, .25, top - .1, top, bottom=True)
        pikes(m, f, s0, s1, lambda s, y=top: y, high)
    if solid:
        m.solid(a, b, .22, min(ground) - .5, max(ground) + wall + high)


def gate(m, grade, a, b):
    """Two iron leaves with hanging arcs; the right one stands open to the yard."""
    f = Side(a, b)
    y = max(grade(*f.at(s)) for s in (0, f.length / 2, f.length)) + .06
    middle = f.length / 2
    leaves_ = (Side(f.at(.27), f.at(middle)), Side(f.at(f.length - .27, -middle + .27), f.at(f.length - .27)))
    for leaf in leaves_:
        n = leaf.length
        for s in (.03, n - .03):
            m.beam(BLACK, lift(leaf, s, y), lift(leaf, s, y + 1.72), .045)
        for h in (.05, .62, 1.5, 1.7):
            m.beam(BLACK, lift(leaf, 0, y + h), lift(leaf, n, y + h), .035)
        if m.full:
            for k in range(1, 9):
                bar(m, leaf, n * k / 9, y, y + 1.72)
            for r in (.36, .5):
                strip(m, leaf, curl(n / 2, y + 1.16, r, 180, 360, 8), .022)
    m.solid(leaves_[0].a, leaves_[0].b, .06, y - .3, y + 1.8)
    m.solid(leaves_[1].a, leaves_[1].b, .06, y - .3, y + 1.8)


def fence(m, grade):
    """Along both streets, up to the turret on its corner."""
    along = Side(at(STREET, 0), at(STREET, 5)).d
    for s in EAST:
        c = at(STREET, s)
        g = grade(*c)
        post(m, c, along, g + 2.25, g - .9)
    for s0, s1 in zip(EAST, EAST[1:]):
        a, b = at(STREET, s0 + .25), at(STREET, s1 - .25)
        if s0 == 8.0:
            gate(m, grade, at(STREET, s0), at(STREET, s1))
        else:
            span(m, grade, a, b)
    span(m, grade, at(STREET + .25, 16.25), at(-1.12, 16.75))
    along = Side(at(0, NORTH), at(5, NORTH)).d
    for e in LANE:
        c = at(e, NORTH)
        g = grade(*c)
        post(m, c, along, g + 1.8, g - .9)
    for e0, e1 in zip(LANE, LANE[1:]):
        span(m, grade, at(e1 - .25, NORTH), at(e0 + .25, NORTH), .3, 1.0)


def garden(m, grade):
    """The clipped hedge behind the fence on the south side."""
    for k in range(10):
        c = at(-1.0 + k * 1.28, -4.1 - .1 * (k % 2))
        leaves(m, c, grade(*c) - .05, .78, 1.0, 'plain__3f5f30')
    # The photographs (00, 01, 03, 07) show the front, the south side and the corner with the turret free of bushes.
    for e0, e1, s0, s1 in ((-2.6, 9.0, -7.0, 20.0), (-4.6, 9.0, 20.0, 27.0)):
        keep_clear(m, grade, [at(e, s) for e, s in ((e0, s0), (e1, s0), (e1, s1), (e0, s1))])
