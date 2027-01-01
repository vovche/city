"""Roofs, wide eaves on brackets, dormers and chimneys of the mansion on Lesi Ukrainky street 60."""
import math

from lesi_60_gallery import LOW
from lesi_60_kit import EAVES, GLASS, OVER, SMALL, TIN, WHITE, WINE, Side, Z, at, coffer, console
from sight_kit import DOWN, UP

GUTTER = 'metal_painted__74797c'
PITCH, LOW_PITCH = .4, .23                                  # slopes of both roofs
# Eaves of the two storeys (e, s); the corner is cut away under the turret, which stands on it.
RIM = [(-OVER, -OVER), (-OVER, 16.2), (2.75, 19.75 + OVER), (7.85 + OVER, 19.75 + OVER), (7.85 + OVER, 8.5 + OVER),
       (15.6 + OVER, 8.5 + OVER), (15.6 + OVER, -1.55 - OVER), (10.66 - OVER, -1.55 - OVER), (10.66 - OVER, -OVER)]


def clip(ring, a, b, c):
    """The part of a polygon where a * e + b * s <= c."""
    out = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        u, v = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if u <= 0:
            out.append(p)
        if u * v < 0:
            out.append(tuple(i + (j - i) * u / (u - v) for i, j in zip(p, q)))
    return out


def hipped(m, e0, e1, s0, s1, y, pitch, cuts=()):
    """A hipped roof over a rectangle of eaves, cut by upright planes."""
    h = min(e1 - e0, s1 - s0) / 2
    a, b = ((e0 + h, s0 + h), (e1 - h, s1 - h)) if e1 - e0 > s1 - s0 else ((e0 + h, s0 + h), (e0 + h, s1 - h))
    long = e1 - e0 > s1 - s0
    faces = {(0, 1): [(e0, s0), (e1, s0), (b[0], a[1]) if long else a, a], (0, -1): [(e1, s1), (e0, s1), a if long else b, b],
             (1, 0): [(e0, s1), (e0, s0), a, b if not long else a], (-1, 0): [(e1, s0), (e1, s1), b, (b[0], a[1]) if long else a]}
    for (u, v), ring in faces.items():
        ring = [p for k, p in enumerate(ring) if math.dist(p, ring[k - 1]) > 1e-6]
        for cut in cuts:
            ring = clip(ring, *cut)
        if len(ring) < 3:
            continue
        rise = lambda e, s: y + pitch * ((e - e0) * (u > 0) + (e1 - e) * (u < 0) + (s - s0) * (v > 0) + (s1 - s) * (v < 0))
        m.face(TIN, [(at(*p)[0], Z + rise(*p), at(*p)[1]) for p in ring], UP)
    return a, b, y + pitch * h


def joined(m, boxes, y, pitch, cut):
    """One roof over several rectangles (e0, e1, s0, s1) of equal eaves: of two slopes the upper one is kept."""
    planes = [((pitch, 0, -pitch * e0), (-pitch, 0, pitch * e1), (0, pitch, -pitch * s0), (0, -pitch, pitch * s1))
              for e0, e1, s0, s1 in boxes]
    less = lambda p, q: (p[0] - q[0], p[1] - q[1], q[2] - p[2])      # p <= q as a cut of `clip`
    for k, own in enumerate(planes):
        e0, e1, s0, s1 = boxes[k]
        for p in own:
            parts = [clip([(e0, s0), (e1, s0), (e1, s1), (e0, s1)], *cut)]
            for q in own:
                parts = [clip(r, *less(p, q)) for r in parts] if q != p else parts
            for j, other in enumerate(planes):
                parts = [r for part in parts for r in above(part, p, other, j < k)] if j != k else parts
            for r in parts:
                if len(r) > 2:
                    m.face(TIN, [(at(*c)[0], Z + y + p[0] * c[0] + p[1] * c[1] + p[2], at(*c)[1]) for c in r], UP)


def above(part, p, other, tie):
    """What of a polygon in the slope `p` is not hidden under the hipped roof `other` (at equal height: hidden if `tie`)."""
    out = []
    for q in other:
        a, b, c = q[0] - p[0], q[1] - p[1], p[2] - q[2]
        if abs(a) + abs(b) < 1e-9 and abs(c) < 1e-9:
            if tie:
                continue
            return out + [part]
        out.append(clip(part, a, b, c))
        part = clip(part, -a, -b, -c)
        if len(part) < 3:
            break
    return [r for r in out if len(r) > 2]


def rim(m, points, y0, y1):
    """Soffit, white edge and gutter along the eaves."""
    m.lid(WHITE, [at(*p) for p in points], Z + y0, DOWN)
    for p, q in zip(points, points[1:] + points[:1]):
        f = Side(at(*p), at(*q))
        f.wall(m, WHITE, 0, f.length, y0, y1 - .1)
        f.wall(m, GUTTER, 0, f.length, y1 - .1, y1, .0)
        if m.full:
            f.block(m, GUTTER, 0, f.length, y1 - .09, y1 + .03, .02, .13)


def eave_brackets(m, f, s0, s1, y, reach, tall, width=.2, step=1.35, fields=True):
    """White consoles under the eaves with framed flowers between them."""
    count = max(1, round((s1 - s0) / step))
    out = f.n
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        if m.full or k % 2 == 0:
            console(m, f.at(s, .06), out, y, reach, width, tall, SMALL, flower=False)
        if fields and m.full and k < count:
            coffer(m, f.at(s + (s1 - s0) / count / 2, OVER * .52), f.d, y, (s1 - s0) / count / 2 - .2, OVER * .36)


def corner_brackets(m):
    """The long consoles that carry the corners of the eaves."""
    for e, s, u, v in ((0, 0, -1, -1), (10.66, -1.55, -1, -1), (15.6, -1.55, 1, -1), (15.6, 8.5, 1, 1), (7.85, 19.75, 1, 1),
                       (10.66, 0, -1, -1)):                 # the last one in the inner corner by the staircase
        c, tip = at(e, s), at(e + u, s + v)
        d = math.dist(c, tip)
        console(m, c, ((tip[0] - c[0]) / d, (tip[1] - c[1]) / d), EAVES, OVER * 1.3, .28, 1.4, SMALL, flower=False)


def upper(m, sides, turn):
    """The roof over two storeys; `sides` = [(Side, from, to[, first bracket])] of its walls, `turn` the short one."""
    y = EAVES + .32
    a, b = RIM[1], RIM[2]
    n = (-(b[1] - a[1]), b[0] - a[0])                       # keep the house side of the cut corner
    c = n[0] * a[0] + n[1] * a[1]
    cut = (n[0], n[1], c) if n[0] * 5 + n[1] * 5 < c else (-n[0], -n[1], -c)
    joined(m, [(-OVER, 7.85 + OVER, -OVER, 19.75 + OVER), (-OVER, 15.6 + OVER, -OVER, 8.5 + OVER),
               (10.66 - OVER, 15.6 + OVER, -1.55 - OVER, 8.5 + OVER)], y, PITCH, cut)
    rim(m, RIM, EAVES, y)
    corner_brackets(m)
    for k, (f, s0, s1, *first) in enumerate([*sides, (turn, 0, turn.length)]):
        ends = .05 if k == len(sides) - 1 else 0            # the front of the staircase closes its two corners
        f.block(m, WHITE, s0 - ends, s1 + ends, EAVES - .42, EAVES + .02, -.05, .05)
        if m.full:
            f.block(m, WHITE, s0 - ends * 2, s1 + ends * 2, EAVES - .5, EAVES - .42, -.05, .1)
        if f is not turn:
            eave_brackets(m, f, s0 + (first or [.7])[0], s1 - .7, EAVES, OVER - .15, 1.0, fields=k not in (3, 4))
        elif m.full:
            coffer(m, f.at(.08, OVER * .52), f.d, EAVES, .56, OVER * .36)


def wing(m):
    """The roof of the one-storey wing with two dormers and two chimneys."""
    s1, e1 = 19.75 + .95, 28.8 + .95
    hipped(m, 2.0, e1, .9 - .95, s1, LOW + .22, LOW_PITCH, [(-1, 0, -7.87)])
    points = [(7.87, s1), (e1, s1), (e1, -.05), (15.62, -.05), (15.62, 8.45), (7.87, 8.45)]
    m.lid(WHITE, [at(*p) for p in points], Z + LOW, DOWN)
    lean = [(19.7, LOW), (s1, LOW), (s1, LOW + .22), (19.7, LOW + .22 + LOW_PITCH)]     # the end of the eaves by the turret
    end = Side(at(7.87, 0), at(7.87, 5))
    m.face(WHITE, [end.p(s, y) for s, y in lean], (at(0, 0)[0] - at(5, 0)[0], 0, at(0, 0)[1] - at(5, 0)[1]))
    for k in (0, 1, 2):
        f = Side(at(*points[k]), at(*points[k + 1]))
        f.wall(m, WHITE, 0, f.length, LOW, LOW + .13)
        f.wall(m, GUTTER, 0, f.length, LOW + .13, LOW + .22)
        if m.full:
            f.block(m, GUTTER, 0, f.length, LOW + .14, LOW + .25, .02, .12)
    for e in (12.4, 15.4):
        dormer(m, e, 14.6)
    for e, s in ((18.5, 11.5), (22.6, 9.6)):
        chimney(m, e, s)


def dormer(m, e, s):
    """A red window in the slope towards the crossing street, under its own small roof."""
    base = LOW + .22 + LOW_PITCH * (19.75 + .95 - s)
    f = Side(at(e - .75, s), at(e + .75, s), -.75)
    m.box('plaster_worn__d8b1a2', at(e, s - 1.6), f.d, .72, 1.58, Z + base - .3, Z + base + 1.55)
    if not m.full:
        f.block(m, WINE, -.55, .55, base + .12, base + 1.4, 0, .02)
    else:
        for s0, s1, y0, y1 in ((-.78, -.5, .02, 1.5), (.5, .78, .02, 1.5), (-.78, .78, 1.32, 1.56), (-.6, .6, .02, .18),
                               (-.04, .04, .15, 1.35), (-.5, .5, .95, 1.03)):
            f.block(m, 'metal_painted__94443a', s0, s1, base + y0, base + y1, -.02, .07)
        for x in (-1, 1):
            f.block(m, 'metal_painted__94443a', x * .86 - .08, x * .86 + .08, base + .35, base + .8, -.02, .06)
        f.wall(m, GLASS, -.5, .5, base + .18, base + 1.32, .015)
    y = base + 1.56
    pt = lambda u, o, h: f.p(u, y + h, o)
    for k in (-1, 1):
        m.face(TIN, [pt(k * .95, .22, 0), pt(0, .22, .38), pt(0, -3.4, .38), pt(k * .95, -3.4, 0)],
               (f.d[0] * k * .4, 1, f.d[1] * k * .4))
        m.face(WHITE, [pt(k * .95, .22, -.015), pt(0, .22, .365), pt(0, -3.4, .365), pt(k * .95, -3.4, -.015)],
               (-f.d[0] * k * .4, -1, -f.d[1] * k * .4))
        for a, b, out in (((k * .95, .22, 0), (0, .22, .38), f.out), ((k * .95, .22, 0), (k * .95, -3.4, 0),
                                                                      (f.d[0] * k, 0, f.d[1] * k))):
            m.face(TIN, [pt(*a), pt(*b), pt(*b[:2], b[2] - .015), pt(*a[:2], a[2] - .015)], out)
    m.face('metal_painted__94443a', [pt(-.9, .1, 0), pt(.9, .1, 0), pt(0, .1, .36)], f.out)


def chimney(m, e, s):
    """A plastered stack with a brick head."""
    y = Z + LOW + LOW_PITCH * min(s + .05, 20.7 - s, 29.75 - e)
    along = Side(at(0, 0), at(5, 0)).d
    m.box(WHITE, at(e, s), along, .5, .32, y - .5, y + 1.3)
    m.box('brick_old__8d6a58', at(e, s), along, .58, .4, y + 1.3, y + 1.5, bottom=True)
    m.box('brick_old__8d6a58', at(e, s), along, .48, .3, y + 1.5, y + 1.8)
