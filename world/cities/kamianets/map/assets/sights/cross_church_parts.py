"""Timber parts of the church in Karvasary: axes of a building, lofted shingle roofs, boarded walls with battens,
corner brackets of log ends, gabled roofs with a pent at the foot of the gable, onion caps with a cross."""
import math

from sight_kit import DOWN, Frame, Hole, ball, triangulate
from sky import crucifix

UPPER, LOWER = 'wood_planks__8f6b49', 'wood_planks__69432c'
ROOF, EDGE = 'wood_shingle__8a847b', 'wood_shingle__5b554e'
LOG, BEAM, BARGE = 'wood_raw__94806a', 'wood_raw__5d4634', 'wood_raw__a08c74'
SASH, GOLD = 'wood_raw__7a6148', 'metal_painted__c79a3c'
PANES = ('glass__3a1f1a', 'glass__7a4a1c', 'glass__26343a')


class Axes:
    """Local metres of a building: `at(u, v)` is u along the direction d from the point c and v to its right (on the map)."""

    def __init__(self, c, d):
        self.c, self.d = c, d

    def at(self, u, v):
        (x, z), (dx, dz) = self.c, self.d
        return x + dx * u - dz * v, z + dz * u + dx * v

    def p(self, u, v, y):
        x, z = self.at(u, v)
        return x, y, z

    def way(self, u, v, y=0.0):
        """A direction, not a point."""
        return self.d[0] * u - self.d[1] * v, y, self.d[1] * u + self.d[0] * v


def normal(p, q):
    """Outward side of the edge p-q of a ring listed like the walls of sight_kit.walls."""
    n = math.dist(p, q)
    return ((p[1] - q[1]) / n, (q[0] - p[0]) / n) if n > 1e-6 else None


def corners(ring):
    """+1 for each corner that sticks out, -1 for a hollow one, 0 for a point on a straight side."""
    out = []
    for a, b, c in zip(ring[-1:] + ring[:-1], ring, ring[1:] + ring[:1]):
        turn = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        out.append(0 if abs(turn) < 1e-6 else (-1 if turn > 0 else 1))
    return out


def grown(ring, out, cut=0.0):
    """The ring moved `out` metres outwards; outer corners cut by `cut`. Every outer corner gives two points."""
    points = []
    for a, b, c, kind in zip(ring[-1:] + ring[:-1], ring, ring[1:] + ring[:1], corners(ring)):
        n, k = normal(a, b), normal(b, c)
        share = out / (1 + n[0] * k[0] + n[1] * k[1])
        p = (b[0] + (n[0] + k[0]) * share, b[1] + (n[1] + k[1]) * share)
        if kind > 0:
            points += [tuple(p[i] - (b[i] - a[i]) / math.dist(a, b) * cut for i in (0, 1)),
                       tuple(p[i] + (c[i] - b[i]) / math.dist(b, c) * cut for i in (0, 1))]
        else:
            points.append(p)
    return points


def loft(m, mat, rings, skip=(), under=False):
    """Faces between rings of (points, height); `skip` leaves out sides by number, `under` looks down."""
    down = 0.0
    for (low, y0), (high, y1) in zip(rings, rings[1:]):
        n, step = len(low), 0.0
        for k in range(n):
            j = (k + 1) % n
            out = normal(low[k], low[j]) or normal(high[k], high[j])
            if k in skip or not out:
                continue
            run = (low[k][0] - high[k][0]) * out[0] + (low[k][1] - high[k][1]) * out[1]
            rise = y1 - y0
            step = max(step, math.hypot(run, rise))
            slope = (out[0] * rise, run, out[1] * rise) if not under else (-out[0] * rise, -abs(run) - 1e-6, -out[1] * rise)
            along = (out[1], -out[0])
            u = lambda p: p[0] * along[0] + p[1] * along[1]
            pts = [(low[k], y0, 0), (low[j], y0, 0), (high[j], y1, 1), (high[k], y1, 1)]
            pts = [q for i, q in enumerate(pts) if math.dist(q[0], pts[i - 1][0]) > 1e-6 or q[1] != pts[i - 1][1]]
            far = math.hypot(run, rise)
            m.face(mat, [(p[0], y, p[1]) for p, y, _ in pts], slope, [(u(p), -(down + far * t)) for p, _, t in pts])
        down += step


def eave(m, ring, inner, y, back, skip=()):
    """The thick lower edge of a shingle roof and the boards under it, up to `back` at the wall."""
    loft(m, EDGE, [(ring, y - .09), (ring, y)], skip)
    loft(m, BEAM, [(ring, y - .09), (inner, back)], skip, under=True)


def battens(m, mat, f, s0, s1, y0, y1, holes=(), step=.27, top=None, o=0.0):
    """Narrow strips over the joints of the boards; `top(s)` gives the height under a slope."""
    if not m.full:
        return
    count = max(1, round((s1 - s0) / step))
    for k in range(count + 1):
        s = min(max(s0 + (s1 - s0) * k / count, s0 + .03), s1 - .03)
        spans = [(y0, min(y1, top(s)) if top else y1)]
        for h in holes:
            if abs(s - h.s) < h.w / 2 + .1:
                spans = [q for a, b in spans for q in ((a, min(b, h.y - .1)), (max(a, h.y + h.h + .14), b))]
        for a, b in spans:
            if b - a > .08:
                p = lambda t, y, q: f.p(s + t * .028, y, o + q)
                m.face(mat, [p(-1, a, .03), p(1, a, .03), p(1, b, .03), p(-1, b, .03)], f.out)
                for t in (-1, 1):
                    m.face(mat, [p(t, a, 0), p(t, a, .03), p(t, b, .03), p(t, b, 0)], (f.d[0] * t, 0, f.d[1] * t))


def window(s, y, w, h, back=PANES[0]):
    return Hole(s, y, w, h, back=back, deep=.12)


def sash(m, f, h, colours=()):
    """Frame, bars and the small sloping board over a window; `colours` = stained panes, two in a row."""
    if not m.full:
        return
    a, b, y0, y1 = h.s - h.w / 2, h.s + h.w / 2, h.y, h.y + h.h
    for s0, s1, q0, q1 in ((a - .07, a, y0 - .07, y1 + .07), (b, b + .07, y0 - .07, y1 + .07), (a, b, y0 - .07, y0), (a, b, y1,
                                                                                                                      y1 + .07)):
        f.block(m, SASH, s0, s1, q0, q1, 0, .05)
    f.block(m, BEAM, a - .13, b + .13, y1 + .09, y1 + .13, -.02, .16)
    across, rows = (2, 3) if h.w > .5 else (2, 2)
    for k in range(1, across):
        f.block(m, SASH, a + h.w * k / across - .015, a + h.w * k / across + .015, y0, y1, -.1, -.05)
    for k in range(1, rows):
        f.block(m, SASH, a, b, y0 + h.h * k / rows - .015, y0 + h.h * k / rows + .015, -.1, -.055)
    for k, mat in enumerate(colours):
        s, y = a + h.w * (k % 2) / 2, y0 + h.h * (k // 2) / rows
        f.wall(m, mat, s, s + h.w / 2, y, y + h.h / rows, -.085)


def boarded(m, mat, a, b, y0, y1, holes=(), colours=(), foot=0.0):
    """A wall of upright boards; its battens begin `foot` metres above the lower edge."""
    f = Frame(a, b)
    m.panel(mat, a, b, y0, y1, holes)
    battens(m, mat, f, -f.length / 2, f.length / 2, y0 + foot, y1, holes)
    for h in holes:
        sash(m, f, h, colours)
    return f


def prism(m, mat, p, d, half, figure):
    """A figure [(outwards, height), ...] in the upright plane through p along d, 2 * half thick; grain lies level."""
    n = (-d[1], d[0])
    at = lambda s, o, side: (p[0] + d[0] * o + n[0] * side * half, s, p[1] + d[1] * o + n[1] * side * half)
    for tri in triangulate(figure):
        for side in (-1, 1):
            m.face(mat, [at(y, o, side) for o, y in tri], (n[0] * side, 0, n[1] * side), [(y, o) for o, y in tri])
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(figure, figure[1:] + figure[:1])) > 0 else -1
    for (o0, y0), (o1, y1) in zip(figure, figure[1:] + figure[:1]):
        out = (d[0] * (y1 - y0) * turn, (o0 - o1) * turn, d[1] * (y1 - y0) * turn)
        m.face(mat, [at(y0, o0, -1), at(y1, o1, -1), at(y1, o1, 1), at(y0, o0, 1)], out,
               [(0, 0), (.02, 0), (.02, half * 2), (0, half * 2)])


def bracket(m, corner, d, y, reach=.66, high=1.42):
    """Ends of the wall logs beyond a corner: short ones below, the two upper ones carved to carry the skirt roof."""
    logs = 6
    prism(m, BEAM, corner, d, .05, [(-.1, y + .01), (.13, y + .01), (.13, y + high - .03), (-.1, y + high - .03)])
    for k in range(logs):
        a, b = y + high * k / logs + .012, y + high * (k + 1) / logs - .012
        out = (.2, .17, .2, .18)[k] if k < 4 else 0
        if k < 4:
            figure = [(-.12, a), (out - .02, a), (out, a + .05), (out, b - .05), (out - .02, b), (-.12, b)]
        elif k == 4:
            figure = [(-.12, a), (.2, a), (.25, a + .09), (.36, b - .08), (.42, b - .06), (.42, b), (-.12, b)]
        else:
            figure = [(-.12, a), (.4, a), (.48, a + .1), (reach - .12, b - .07), (reach, b - .05), (reach, b), (0, b + .32),
                      (-.12, b + .32)]
        prism(m, LOG, corner, d, .095, figure)


def gable_roof(m, x, half, end, start, y, top, over=.3, back=.2, comb=True):
    """Roof along +u of the axes x, from `start` (hidden) to the gable wall at `end`: a pent runs round the foot of the gable."""
    o, kick = half + over, half - back
    foot = y + (over + back) * .8
    tilt = (top - foot) / kick
    for s in (-1, 1):
        run = math.hypot(over + back, foot - y)
        far = math.hypot(kick, top - foot)
        m.face(ROOF, [x.p(start, s * o, y), x.p(end + over, s * o, y), x.p(end - back, s * kick, foot), x.p(start, s * kick,
                                                                                                            foot)],
               x.way(0, s * .8, 1), [(start, 0), (end + over, 0), (end - back, -run), (start, -run)])
        m.face(ROOF, [x.p(start, s * kick, foot), x.p(end, s * kick, foot), x.p(end, 0, top), x.p(start, 0, top)],
               x.way(0, s * tilt, 1), [(start, -run), (end, -run), (end, -run - far), (start, -run - far)])
        m.face(EDGE, [x.p(start, s * o, y - .09), x.p(end + over, s * o, y - .09), x.p(end + over, s * o, y), x.p(start, s * o,
                y)], x.way(0, s))
        m.face(BEAM, [x.p(start, s * o, y - .09), x.p(end + over, s * o, y - .09), x.p(end, s * half, y - .09), x.p(start,
                s * half, y - .09)], DOWN)
        if m.full:
            m.beam(BEAM, x.p(start, s * (half + .06), y - .17), x.p(end + .12, s * (half + .06), y - .17), .1, .17)
        m.face(BEAM, [x.p(end - back, s * kick, foot - .05), x.p(end, s * kick, foot - .05), x.p(end, 0, top - .05),
                      x.p(end - back, 0, top - .05)],
               x.way(0, -s * tilt, -1))
        m.beam(BARGE, x.p(end + .03, s * (kick + .06), foot - .1), x.p(end + .03, s * .02, top - .04), .06, .17)
    m.face(ROOF, [x.p(end + over, -o, y), x.p(end + over, o, y), x.p(end - back, kick, foot), x.p(end - back, -kick, foot)],
           x.way(.8, 0, 1), [(-o, 0), (o, 0), (kick, -.64), (-kick, -.64)])
    m.face(EDGE, [x.p(end + over, -o, y - .09), x.p(end + over, o, y - .09), x.p(end + over, o, y), x.p(end + over, -o, y)],
           x.way(1, 0))
    f = Frame(x.at(end - back, kick), x.at(end - back, -kick))
    f = f if f.out[0] * x.d[0] + f.out[2] * x.d[1] > 0 else Frame(f.b, f.a)
    m.face(UPPER, [f.p(-kick, foot - .02), f.p(kick, foot - .02), f.p(0, top)], f.out)
    m.face(BEAM, [x.p(end + over, -o, y - .09), x.p(end + over, o, y - .09), x.p(end, half, y - .09), x.p(end, -half, y - .09)],
           DOWN)
    if m.full:
        battens(m, UPPER, f, -kick + .15, kick - .15, foot, top, top=lambda s: foot + (kick - abs(s)) * tilt - .06)
        m.beam(BEAM, x.p(end + .06, -half - .1, y - .175), x.p(end + .06, half + .1, y - .175), .1, .16)
        if comb:
            m.beam(ROOF, x.p(start, 0, top + .02), x.p(end + .02, 0, top + .02), .07, .16)


def limb(m, mat, points, radii, sides=7):
    """A crooked trunk or branch through the points (x, y, z), upright more than level."""
    ring = lambda p, r, k: (p[0] + r * math.cos(2 * math.pi * k / sides), p[1], p[2] + r * math.sin(2 * math.pi * k / sides))
    for p, q, r0, r1 in zip(points, points[1:], radii, radii[1:]):
        for k in range(sides):
            a = 2 * math.pi * (k + .5) / sides
            out = (math.cos(a), 0, math.sin(a))
            m.face(mat, [ring(p, r0, k), ring(p, r0, k + 1), ring(q, r1, k + 1)], out)
            m.face(mat, [ring(p, r0, k), ring(q, r1, k + 1), ring(q, r1, k)], out)


def settle(m, c, y, along, length, mat):
    """A garden bench with a back on three pairs of thin legs, all of one colour (04, 05, 12, 14)."""
    if not m.full:
        m.box(mat, c, along, length / 2, .25, y + .36, y + .46, bottom=True)
        return
    x = Axes(c, along)
    for s in (-length / 2 + .2, 0, length / 2 - .2):
        m.beam(mat, x.p(s, .26, y - .15), x.p(s, .15, y + .41), .045)
        m.beam(mat, x.p(s, -.32, y - .15), x.p(s, -.2, y + .41), .045)
        m.beam(mat, x.p(s, -.21, y + .38), x.p(s, -.32, y + .92), .045)
        m.beam(mat, x.p(s, -.22, y + .385), x.p(s, .19, y + .385), .04)
    for o in (-.13, .02, .17):
        m.box(mat, x.at(0, o), along, length / 2, .065, y + .41, y + .445, bottom=True)
    for h, o in ((.64, -.235), (.83, -.275)):
        m.box(mat, x.at(0, o), along, length / 2, .015, y + h - .065, y + h + .065, bottom=True)


def octagon(x, flat, cut=None):
    """Eight points round the middle of the axes, `flat` metres to the sides; `cut` = corner cut of a square (0: a square)."""
    cut = flat * (2 - math.sqrt(2)) if cut is None else cut
    e, f = flat, flat - cut
    ring = [(-f, e), (f, e), (e, f), (e, -f), (f, -e), (-f, -e), (-e, -f), (-e, f)]
    return [x.at(u, v) for u, v in ring]


def cap(m, x, y, high, face, r=.4, neck=UPPER):
    """Neck, collar and shingled onion with a gilt cross in the plane along `face`; y = foot of the neck."""
    ring = lambda q: octagon(x, q)
    loft(m, neck, [(ring(r), y - .15), (ring(r), y + .68)])
    loft(m, EDGE, [(ring(r + .13), y + .6), (ring(r - .06), y + .76)])
    loft(m, BEAM, [(ring(r + .13), y + .6), (ring(r - .02), y + .62)], under=True)
    rows = ((.35, .74), (.43, .87), (.45, 1.0), (.41, 1.14), (.31, 1.29), (.18, 1.44), (.09, 1.56), (.03, 1.66))
    loft(m, ROOF, [(ring(q * r / .4), y + h) for q, h in (rows if m.full else rows[::3] + rows[-1:])])
    tip = y + 1.64
    c = x.c
    if m.full:
        ball(m, GOLD, (c[0], tip + .06, c[1]), .1)
    crucifix(m, GOLD, c, tip, face, high, [(high * .68, high * .3)], .08)
    if m.full:
        side = lambda s, h: (c[0] + face[0] * s, tip + high * h, c[1] + face[1] * s)
        m.beam(GOLD, side(-.13, .4), side(.13, .32), .05)
        for p in (side(-high * .3, .68), side(high * .3, .68), side(0, 1.0)):
            ball(m, GOLD, p, .085, 6)
