"""The attic and the pediments over the middle of the front, the roof with its round dormers, the chimneys.

From photograph a-shev-24/00: a low pediment over each side bay, 6.8 m wide and 1.35 m high; behind them a plastered
attic whose middle stands .4 m higher than its sides; half-round dormers just over the gutter. The roof itself
cannot be seen from the street, so it is lower than 20 degrees; guess: grey sheets, hips, five chimneys.
"""
import math

from shapely.geometry import Polygon

from sight_kit import shade

from shevchenka_24_front import AXES, NORTH, SOUTH, STEP
from shevchenka_24_kit import FRONT, TIN, TOP

ROOF, BRICK, RUIN = 'roof_slate__8b8a86', 'brick_old__93674f', 'stone_rubble__6a5f58'
PITCH, EAVES = .32, .6
CAP = [(0, 0), (.05, .02), (.05, .1), (.14, .17), (.24, .22), (.24, .36), (0, .38)]
LID = [(.24, .36), (.29, .36), (.29, .41), (0, .45)]


def attic(m, w):
    """`w`: the middle wall of the front. The attic stands .15 m behind its face."""
    o, back, ends = -.15, -.6, (.5, w.length - .5)
    c0, c1 = SOUTH - 24.2, SOUTH - 16.4
    for s0, s1, high, out in ((ends[0], c0, 12.3, o), (c0, c1, 12.72, o + .12), (c1, ends[1], 12.3, o)):
        w.block(m, FRONT.wall, s0, s1, TOP - .1, high + .36, back, out)
        at = lambda profile: [(q + out, high + y) for q, y in profile]
        w.moulding(m, FRONT.trim, at(CAP), s0 - .2 * (s0 == ends[0]), s1 + .2 * (s1 == ends[1]))
        w.moulding(m, TIN, at(LID), s0 - .24, s1 + .24)
        w.block(m, TIN, s0 - .24, s1 + .24, high + .37, high + .43, back - .1, out)
        for s in (s0, s1 - .3) if m.full else ():
            w.slab(m, FRONT.trim, s, s + .3, TOP, high, out + .06, out)
    m.face(TIN, [w.p(-.5, TOP + .03, .56), w.p(w.length + .5, TOP + .03, .56), w.p(w.length + .5, TOP + .42, o),
                 w.p(-.5, TOP + .42, o)], (0, 1, 0))
    for s, sign in ((-.5, -1), (w.length + .5, 1)):
        end = (TOP + .03, .56), (TOP + .03, -1.1), (TOP + .42, -1.1), (TOP + .42, o)
        m.face(FRONT.trim, [w.p(s, *q) for q in end],
               (w.f.d[0] * sign, 0, w.f.d[1] * sign))
    for t in (AXES[0], AXES[-1]):
        pediment(m, w, SOUTH - t)


def pediment(m, w, c, half=3.45, high=1.4):
    """Raking mouldings in two steps round a sunk field, under a tin edge."""
    y, trim, slope = TOP + .02, FRONT.trim, high / half
    w.shape(m, FRONT.wall, [(c - half + .7, y), (c + half - .7, y), (c, y + high - .3)], .14)
    for sign in (-1, 1):
        def bar(mat, up, low, out, back):
            """A strip under the slope, `up` to `low` metres below its edge."""
            foot = lambda drop: half - drop / slope
            side = [(c + sign * foot(up), y), (c, y + high - up), (c, y + high - low), (c + sign * foot(low), y)]
            w.shape(m, mat, side, out, back)
        bar(trim, .0, .2, .6, .8)
        bar(trim, .2, .33, .4, .4)
        bar(trim, .33, .43, .27, .2)
        edge = [(c + sign * (half + .12), y), (c, y + high + .05), (c, y + high), (c + sign * half, y)]
        w.shape(m, TIN, edge, .64, .84)


def clip(ring, value):
    """The part of a convex ring where `value` is not negative."""
    out = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        a, b = value(p), value(q)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            t = a / (a - b)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def planes(ring, grow):
    """Distance inwards from every side of a convex ring that is `grow` metres larger."""
    middle, out = [sum(p[k] for p in ring) / len(ring) for k in (0, 1)], []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        long = ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** .5
        n = (-(b[1] - a[1]) / long, (b[0] - a[0]) / long)
        k = 1 if n[0] * (middle[0] - a[0]) + n[1] * (middle[1] - a[1]) > 0 else -1
        out.append((n[0] * k, n[1] * k, grow - k * (n[0] * a[0] + n[1] * a[1])))
    return out


def roof(m, parts, y):
    """Hipped roofs over convex `parts` that run into each other: at every place the highest of them is drawn."""
    field = [(-5000, -5000), (5000, -5000), (5000, 5000), (-5000, 5000)]
    value = lambda q: lambda p: q[0] * p[0] + q[1] * p[1] + q[2]
    minus = lambda q, r: tuple(i - j for i, j in zip(q, r))
    every = [planes(ring, EAVES) for ring in parts]
    for n, own in enumerate(every):
        for side in own:
            ring = field
            for q in own:
                ring = clip(ring, value(q))
            for q in own:
                ring = clip(ring, value(minus(q, side))) if q is not side else ring
            shape = Polygon(ring)
            for k, other in enumerate(every):
                if k == n:
                    continue
                over = ring
                for q in other:                             # an earlier part wins where both slopes are one
                    u, v, d = minus(q, side)
                    over = clip(over, value((u, v, d + (1e-3 if k < n else -1e-3)))) if over else []
                if len(over) > 2:
                    shape = shape.difference(Polygon(over).buffer(1e-6))
            for piece in getattr(shape, 'geoms', [shape]):
                if piece.area > .02:
                    slope = lambda x, z: y + PITCH * max(0, value(side)((x, z)))
                    m.lid(ROOF, list(piece.simplify(.002).exterior.coords)[:-1], slope)


def dormer(m, w, s, y):
    """A half-round window under a bent sheet, on the slope just behind the gutter. `w` counts from the eaves."""
    r, o = .55, -1.1
    arc = [(s + r * math.cos(math.pi * k / 8), y + .1 + r * math.sin(math.pi * k / 8)) for k in range(9)]
    w.shape(m, 'plain__241d1a', arc, o)
    reach = 2.4
    for (a, b), (c, d) in zip(arc, arc[1:]):
        out = (w.f.d[0] * ((a + c) / 2 - s), (b + d) / 2 - y, w.f.d[1] * ((a + c) / 2 - s))
        m.face(TIN, [w.p(a, b, o + .12), w.p(c, d, o + .12), w.p(c, d, o - reach), w.p(a, b, o - reach)], out)
        if m.full:
            p, q = ((s + (u - s) * .86, y + .1 + (v - y - .1) * .86) for u, v in ((a, b), (c, d)))
            m.face(shade(TIN, .75), [w.p(*e, o + .12) for e in ((a, b), (c, d), q, p)], w.f.out)


def chimney(m, c, along, low, high, half=.6):
    m.box(BRICK, c, along, half, .32, low, high)
    if m.full:
        m.box(shade(BRICK, .85), c, along, half + .08, .4, high, high + .14, bottom=True)


def ruined_stack(m, x, y):
    """The broken masonry stack 2.6 m wide over the inner corner of the yard, its top falling in steps to the north.
    `y`: the eaves. From photograph s8/03 (2015)."""
    steps = ((-268.5, -268.05, 1.35), (-268.05, -266.95, 1.72), (-266.95, -266.35, 2.25), (-266.35, -265.9, 2.4))
    for k, (z0, z1, high) in enumerate(steps):
        m.box(RUIN, (x, (z0 + z1) / 2), (0, 1), (z1 - z0) / 2, .5 - .03 * (k % 2), y + .1, y + high)
    if m.full:
        m.box(RUIN, (x, -267.5), (0, 1), .5, .53, y + 1.72, y + 1.8, bottom=True)
        for dx, z, high in ((-.2, -266.6, 2.37), (.15, -266.1, 2.52), (-.25, -266.15, 2.47)):   # loose stones
            m.box(RUIN, (x + dx, z), (.8, .6), .17, .12, y + high - .14, y + high)
