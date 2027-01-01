"""Ornaments and balconies of Shevchenka street 25: medallions, blind arches, shutters, the ornate iron balcony."""
import math

from shevchenka_18_parts import WHITE, sides, slab
from sight_kit import shade

CAST, RUST = 'plaster_worn__e6dccd', 'metal_painted__5b2f2b'


def disc(s, y, r, count=20, turn=0.0):
    return [(s + r * math.cos(turn + 2 * math.pi * k / count), y + r * math.sin(turn + 2 * math.pi * k / count))
            for k in range(count)]


def medallion(m, w, s, y, r=.4):
    """A round plate: two rims, a wreath of twelve buds, a flower in the middle."""
    if not m.full:
        w.shape(m, CAST, disc(s, y, r, 8), .06)
        return
    w.shape(m, shade(CAST, .84), disc(s, y, r), .035, .05)
    for r0, r1, o in ((.84 * r, r, .075), (.7 * r, .77 * r, .06)):
        inner, outer = disc(s, y, r0), disc(s, y, r1)
        for k in range(len(inner)):
            j = (k + 1) % len(inner)
            w.shape(m, CAST, [inner[k], outer[k], outer[j], inner[j]], o)
            for ring, sign in ((outer, 1), (inner, -1)):
                p, q = ring[k], ring[j]
                c = ((p[0] + q[0]) / 2 - s) * sign, ((p[1] + q[1]) / 2 - y) * sign
                m.face(CAST, [w.p(*p, .035), w.p(*q, .035), w.p(*q, o), w.p(*p, o)],
                       (w.d[0] * c[0], c[1], w.d[1] * c[0]))
    for k in range(12):
        a = 2 * math.pi * k / 12
        w.shape(m, CAST, disc(s + .55 * r * math.cos(a), y + .55 * r * math.sin(a), .08 * r + .012, 5, a), .06, .03)
    for k in range(6):
        a = 2 * math.pi * k / 6
        tip = (s + .36 * r * math.cos(a), y + .36 * r * math.sin(a))
        side = (-.1 * r * math.sin(a), .1 * r * math.cos(a))
        mid = (s + .22 * r * math.cos(a), y + .22 * r * math.sin(a))
        w.shape(m, CAST, [(s, y), (mid[0] - side[0], mid[1] - side[1]), tip, (mid[0] + side[0], mid[1] + side[1])],
                .06, .03)


def arch(m, w, s, half, spring):
    """Two thin raised lines round an opening: uprights and a half circle."""
    for grow in (0, .14) if m.full else ():
        r = half + grow
        line = [(s + r, 82.75, .015), *((s + r * math.cos(math.pi * k / 12), spring + r * math.sin(math.pi * k / 12),
                                         .015)
                                       for k in range(13)), (s - r, 82.75, .015)]
        w.line(m, CAST, line, .055)


def shutter(m, w, opening, low):
    """A rolled shutter let half down, its box over the opening, a white frame under it."""
    a, b, y0, y1, *_ = opening
    w.block(m, 'metal_painted__d3d1cb', a, b, low, y1, -.14, -.08 if m.full else .03)
    if not m.full:
        return
    w.block(m, 'metal_painted__dedcd6', a - .08, b + .08, y1 - .02, y1 + .2, -.02, .16)
    for k in range(int((y1 - low) / .075)):
        w.block(m, 'metal_painted__b4b2ac', a + .03, b - .03, low + .06 + .075 * k, low + .072 + .075 * k, -.09, -.072)
    for u, v, y, z in ((a, a + .08, y0, low), (b - .08, b, y0, low), (a + .08, b - .08, y0, y0 + .09)):
        w.block(m, WHITE, u, v, y, z, -.22, -.14)
    w.block(m, WHITE, a - .06, b + .06, y0 - .07, y0 - .005, 0, .1)


def curve(points, count=8):
    """A smooth line through three or more points (s, y, o)."""
    out = []
    for k in range(len(points) - 1):
        p = [points[max(0, min(len(points) - 1, k + q))] for q in (-1, 0, 1, 2)]
        for j in range(count):
            t = j / count
            out.append(tuple(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t
                                   + (3 * b - a - 3 * c + d) * t ** 3) for a, b, c, d in zip(*p)))
    return out + [points[-1]]


def ornate_balcony(m, w, s0, s1, floor, out):
    """Red-brown iron: rails, upright bars at the ends of each panel, a ring with curved stems between them."""
    slab(m, w, s0, s1, floor, out)
    i, e, far = s0 + .06, s1 - .06, out - .06
    for (a, p), (b, q) in sides(i, e, far):
        long = math.dist((a, p), (b, q))
        at = lambda t, h: (a + (b - a) * t / long, floor + h, p + (q - p) * t / long)
        for h, wide in ((.08, .035), (.8, .025), (1.0, .055)) if m.full else ((1.0, .06),):
            w.line(m, RUST, [at(0, h), at(long, h)], wide)
        panels = max(1, round(long / 1.0))
        for k in range(panels) if m.full else ():
            t0, t1 = long * k / panels, long * (k + 1) / panels
            c = (t0 + t1) / 2
            for t in (t0 + .02, t0 + .12, t1 - .12, t1 - .02):
                w.line(m, RUST, [at(t, 0), at(t, 1.0)], .022)
            w.line(m, RUST, [at(c + .24 * math.cos(math.pi * j / 7), .47 + .24 * math.sin(math.pi * j / 7))
                             for j in range(15)], .025)
            for sign in (-1, 1):
                stem = [(c + sign * u, h, 0) for u, h in ((.02, .08), (.05, .4), (.17, .62), (.3, .55), (.33, .8))]
                w.line(m, RUST, [at(t, h) for t, h, _ in curve(stem, 4)], .02)
                w.line(m, RUST, [at(t, h) for t, h, _ in curve([(c + sign * .34, .08, 0), (c + sign * .22, .25, 0),
                                                              (c + sign * .34, .42, 0)], 4)], .02)
        if panels > 1 and m.full:                           # washing over the rail
            w.shape(m, 'plain__cfc3cb', [(b - 1.1, floor + .2), (b - .15, floor + .2), (b - .15, floor + 1.03),
                                         (b - 1.1, floor + 1.03)], q + .05, .02)
    m.solid(w.at(s0, out - .08), w.at(s1, out - .08), .08, floor, floor + 1)


def board_roof(m, w, s0, s1, y, out):
    """A little roof of white boards on two rods."""
    ring = [(s0, y + .22, -.02), (s1, y + .22, -.02), (s1, y - .1, out), (s0, y - .1, out)]
    top, low = [w.p(*q) for q in ring], [w.p(s, h - .07, o) for s, h, o in ring]
    m.face('roof_tin__5b5450', top, (0, 1, 0))
    m.face('plain__d6d3cb', low, (0, -1, 0))
    for a, b, out_dir in ((0, 3, (-w.d[0], 0, -w.d[1])), (1, 2, (w.d[0], 0, w.d[1])), (2, 3, w.out)):
        m.face('plain__d6d3cb', [top[a], top[b], low[b], low[a]], out_dir)
    if m.full:
        for k in range(1, 9):
            o = out * k / 9
            h = y + .22 - .32 * (o + .02) / (out + .02) - .074
            w.line(m, 'plain__aeaba4', [(s0 + .02, h, o), (s1 - .02, h, o)], .012)
        for s in (s0 + .42, s1 - .42):
            w.line(m, RUST, [(s, 86.8, .98), (s, y - .06, .98)], .03)
