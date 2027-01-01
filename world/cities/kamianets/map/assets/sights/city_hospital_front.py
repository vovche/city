"""The street front of the old city hospital: a wall of pale yellow facing brick between flat strips, and the middle
that comes out in three faces. Measures from photograph a-push-31/01 (cylindrical panorama, fitted to the storeys of the
yard): bay of 4.2 + 7.1 + 4.2 m, 2.65 m deep; one arched window a storey and three square ones below in every division.
"""
from city_hospital_parts import BROWN, PVC, WHITE, arched, joints, square
from sight_kit import DOWN, UP, Hole, shade

YELLOW, SOLDIER, FRAME = 'brick_red__c4b896', 'brick_red__b3a183', 'brick_red__c2a98c'
PINK, CHECK, PALE = 'brick_red__cbb397', 'brick_red__b9784f', 'plain__d6c9ae'
PLINTH, CONCRETE = 'brick_red__63302a', 'plaster_worn__b3afa6'
CANOPY, POST, DOOR = 'roof_tin__7b2a30', 'metal_painted__8f8d88', 'metal_painted__4a2a28'
UPPER, LOWER = (4.82, 1.92), (1.14, 1.95)                   # sill and height of the openings
STRIP, PIER = 1.1, 1.2                                      # flat strips above, wider piers below
DIVISIONS = 7
TOP = 9.15
FRONT_CORNICE = [(0, 7.36, SOLDIER), (.06, 7.38, SOLDIER), (.06, 7.66, YELLOW), (.03, 7.68, YELLOW),
                 (.05, 7.9, SOLDIER), (.14, 7.93, SOLDIER), (.16, 8.2, SOLDIER), (.24, 8.22, SOLDIER),
                 (.26, 8.46, SOLDIER), (.1, 8.5, YELLOW), (.1, 8.86, SOLDIER), (.2, 8.9, SOLDIER),
                 (.2, TOP, SOLDIER)]
BAY_CORNICE = [(0, 7.31, SOLDIER), (.07, 7.33, SOLDIER), (.07, 7.68, CHECK), (.1, 7.69, CHECK), (.1, 8.0, SOLDIER),
               (.13, 8.02, SOLDIER), (.13, 8.32, SOLDIER), (.3, 8.37, SOLDIER), (.3, 8.56, SOLDIER),
               (.12, 8.6, CHECK), (.12, 8.95, SOLDIER), (.2, 8.97, SOLDIER), (.2, TOP, SOLDIER)]


def hood(m, f, h):
    """Bricks set on edge in a fan over an upper window, with gaps between them."""
    if not m.full:
        return
    inner, outer = h.top(.24, 9), h.top(.56, 9)
    for a, b, c, e in zip(inner, outer, outer[1:], inner[1:]):
        t = lambda p, q, k: (p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k)
        b, c, a, e = t(b, c, .08), t(b, c, .92), t(a, e, .1), t(a, e, .9)
        f.ribbon(m, FRAME, [a, e], [b, c], .055, .055)
        for p, q, other in ((a, b, c), (e, c, b)):
            side = (p[0] - other[0], p[1] - other[1])
            m.face(FRAME, [f.p(*p, .055), f.p(*q, .055), f.p(*q, 0), f.p(*p, 0)],
                   (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def pair(m, f, s, paints, sill):
    """The two windows of an axis."""
    holes = []
    for (y, high), paint in zip((UPPER, LOWER), paints):
        h = arched(m, f, s, y, high, paint, FRAME, 1.04, .3, sill)
        if (y, high) == UPPER:
            hood(m, f, h)
        holes.append(h)
    return holes


def division(m, f, s0, s1, k):
    """The ornaments of the wall between two strips: sill lines and courses of bricks on edge."""
    c = (s0 + s1) / 2
    for y in (4.62, .98):
        for a, b in ((s0, c - .78), (c + .78, s1)):
            f.block(m, SOLDIER, a, b, y - .1, y, .05)
    for y0, y1 in ((4.26, 4.46), (3.76, 3.97), (.34, .56), (0, .2)) if m.full else ((3.76, 4.46), (0, .5)):
        f.block(m, SOLDIER, s0, s1, y0, y1, .03, low=False)


def piers(m, f, foot, a, b):
    """The strip goes on down as a wider pier, over the plinth too."""
    f.block(m, YELLOW, a, b, -2.12, .01, .1, low=False)
    f.block(m, PLINTH, a, b, foot, -2.1, .13, low=False)


def wall(m, f, foot, bay_right):
    """One half of the front; `bay_right`: the bay stands at its right end."""
    count = DIVISIONS
    pitch = (f.length - STRIP) / count
    along = lambda s: f.length - s if bay_right else s      # metres from the bay
    centres = [along(STRIP + pitch * (k + .5) - STRIP / 2) for k in range(count)]
    up, low = [], []
    for k, c in enumerate(centres):
        a, b = pair(m, f, c, ((PVC, BROWN), (PVC, PVC), (BROWN, BROWN))[k % 3], False)
        up.append(a)
        low.append(b)
        half = (pitch - STRIP) / 2
        division(m, f, c - half, c + half, k)
    f.panel(m, YELLOW, 4.1, TOP - .02, up, edge=WHITE)
    f.panel(m, YELLOW, 0, 4.1, low, edge=WHITE)
    ground = [c + 2.12 * k for c in centres for k in (-1, 0, 1)]
    holes = [square(m, f, s, -2.75, 1.0, 1.48, BROWN if k % 4 == 3 else PVC, WHITE, .22) for k, s in enumerate(ground)]
    half = (pitch - PIER) / 2
    for c in centres:
        joints(m, f, shade(YELLOW, .6), (0, -.41, -.83, -1.25), 1.08, (c - half, c + half), .02, holes)
    f.panel(m, YELLOW, foot, 0, holes, edge=WHITE)
    edges = sorted([*(s + k * .65 for s in ground for k in (-1, 1)), *f.ends(.05)])
    for a, b in zip(edges[::2], edges[1::2]):
        f.block(m, PLINTH, a, b, -2.92, -2.1, .05, low=False)
    f.run(m, [(.05, foot, PLINTH), (.05, -2.92, PLINTH), (0, -2.9, PLINTH)])
    for k in range(count + 1):
        c = along(k * pitch + STRIP / 2)
        a, b = c - STRIP / 2, c + STRIP / 2
        if k == count:
            a, b = (-.07 * f.ka, b) if bay_right else (a, f.length + .07 * f.kb)
        f.block(m, shade(YELLOW, .97), a, b, -.02, 7.4, .07, low=False)
        left, right = c - PIER / 2, c + PIER / 2
        if k == count:
            left, right = (-.1 * f.ka, right) if bay_right else (left, f.length + .1 * f.kb)
        piers(m, f, foot, left, right)
        if m.full:
            for y in [.45 + .62 * j for j in range(12)]:
                f.flat(m, SOLDIER, [(a + .03, y), (b - .03, y), (b - .03, y + .04), (a + .03, y + .04)], .09)
        if m.full and k in (1, 4, 7):
            pipe(m, f, along(k * pitch + .12), foot + 1.4, o=.2)
    f.run(m, FRONT_CORNICE)


def pipe(m, f, s, low, top=8.4, o=.14, mat='metal_painted__4a3c36'):
    """A rain pipe on the wall."""
    m.beam(mat, f.p(s, low, o), f.p(s, top, o), .11)


def checks(m, f, y, o):
    """Two rows of pale bricks set in turn into a red band."""
    count = int(f.length / .5)
    for row in range(2):
        for k in range(count):
            s = (k + .25 + .5 * row) * f.length / count
            a, b, low = s - .11, s + .11, y + .13 * row
            f.flat(m, PALE, [(a, low), (b, low), (b, low + .09), (a, low + .09)], o)


def face(m, f, foot, axes, holes=()):
    """A face of the bay: pink brick over a plastered ground storey."""
    up, low = [], []
    for s in axes:
        a, b = pair(m, f, s, (PVC, PVC), True)
        up.append(a)
        low.append(b)
    f.panel(m, PINK, 4.1, TOP - .02, up, edge=WHITE)
    f.panel(m, PINK, .13, 4.1, low, edge=WHITE)
    f.panel(m, CONCRETE, foot, .13, holes, o=.03)
    f.run(m, [(.03, .13, CONCRETE), (0, .15, CONCRETE)])
    f.run(m, BAY_CORNICE)
    if m.full:
        checks(m, f, 7.74, .121)
        checks(m, f, 8.67, .141)


def entrance(m, f):
    """The brown steel door of the bay under a red sheet canopy on two thin posts, white piers beside it."""
    s0, s1 = 2.85, 4.4
    h = Hole(3.625, -3.28, s1 - s0, 2.98, back=DOOR, deep=.3)
    o = -.21
    if m.full:
        f.block(m, shade(DOOR, .7), 3.61, 3.64, -3.26, -.32, o, o - .06)
        for a, b in ((2.93, 3.55), (3.7, 4.32)):
            for y0, y1 in ((-3.05, -2.1), (-1.95, -.55)):
                f.block(m, shade(DOOR, 1.15), a, b, y0, y1, o, o - .06)
        f.block(m, POST, 3.7, 3.73, -2.35, -2.05, -.15, -.25)
    f.block(m, WHITE, 4.45, 5.55, -3.6, -.1, .2, .02)
    f.block(m, WHITE, 2.55, 2.78, -3.6, -.1, .2, .02)
    a, b, reach = 1.95, 5.95, 2.35
    high = lambda q: .46 - .36 * q
    corners = [f.p(a, high(.03), .03), f.p(b, high(.03), .03), f.p(b, high(reach), reach), f.p(a, high(reach), reach)]
    m.face(CANOPY, corners, UP)
    m.face(shade(CANOPY, .7), [(x, y - .06, z) for x, y, z in corners], DOWN)
    f.block(m, shade(CANOPY, .85), a, b, high(reach) - .14, high(reach) + .015, reach + .03, reach)
    for s in (a, b):
        sign = 1 if s == b else -1
        m.face(POST, [f.p(s, high(.03) - .06, .03), f.p(s, high(reach) - .06, reach), f.p(s, high(reach), reach),
                      f.p(s, high(.03), .03)], (f.d[0] * sign, 0, f.d[1] * sign))
    for s in (2.9, 5.65):
        m.beam(POST, f.p(s, -4.4, 2.1), f.p(s, high(2.1) - .06, 2.1), .08)
    if m.full:
        m.beam(POST, f.p(a, high(2.1) - .1, 2.1), f.p(b, high(2.1) - .1, 2.1), .07)
        for s in (a + .1, 2.9, 4.3, 5.65):
            m.beam(POST, f.p(s, -.42, .05), f.p(s, high(2.1) - .1, 2.1), .05)
        for k in range(1, 20):
            s = a + (b - a) * k / 20
            m.beam(CANOPY, f.p(s, high(.05) + .012, .05), f.p(s, high(reach) + .012, reach), .035)
    return h


def bay(m, faces, foot):
    left, middle, right = faces
    face(m, left, foot, (left.length / 2 + .05,), [square(m, left, 1.98, -2.9, 1.06, 1.6, PVC, None, .22)])
    face(m, middle, foot, (3.62,), [entrance(m, middle)])
    face(m, right, foot, (right.length / 2 - .05,),
         [square(m, right, right.length - 1.98, -2.9, 1.06, 1.6, PVC, None, .22)])


def fence(m, f, grade, s0, count):
    """The knee-high frames of iron tube round the lawn, one white among the rusty ones."""
    for k in range(count if m.full else 0):
        mat = 'metal_painted__bdbab2' if k == count - 3 else 'metal_painted__5f4238'
        a, b = f.at(s0 + 2.15 * k, 5.2), f.at(s0 + 2.15 * k + 2.0, 5.2)
        ya, yb = grade(*a), grade(*b)
        at = lambda t, y: (a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t + y, a[1] + (b[1] - a[1]) * t)
        for p, q in (((0, -.3), (0, .72)), ((1, -.3), (1, .72)), ((0, .7), (1, .7)), ((0, .22), (1, .22)),
                     ((0, .46), (.5, .7)), ((.5, .7), (1, .46)), ((0, .46), (.5, .22)), ((.5, .22), (1, .46))):
            m.beam(mat, at(*p), at(*q), .045)
    a, b = f.at(s0, 5.2), f.at(s0 + 2.15 * count - .15, 5.2)
    m.solid(a, b, .26, min(grade(*a), grade(*b)) - .4, max(grade(*a), grade(*b)) + .72)
