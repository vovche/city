"""Parts shared by the old houses Dovha street 15, 17 and 19: glazed sashes, tiled copings, ivy, planks, forged scrolls.

`f` is a lesi_38_parts.Wall: metres from its left end, heights over the zero of the house. Colours: a-dov-17/02 (2023) for
house 17, a-dov-19/00, 02 (2016, 2017) for house 19, a-dov-15/02, 03 (2010) for the ruin, all from sunlit walls.
"""
import math

from lesi_38_parts import Wall, coil, disc, leaf, sheet  # noqa: F401
from sight_kit import UP
from sight_kit import shade as exact_shade
from zarvanska_9_parts import Flat

OCHRE, WHITE, BASE = 'plaster_worn__dfc8a2', 'plaster_worn__d9d3c8', 'plaster_worn__b3b1aa'
RED, DOOR = 'wood_planks__8a4229', 'wood_planks__85402b'
GLASS, IRON, GUTTER = 'glass__39444b', 'metal_painted__1f2022', 'metal_painted__5b5f60'
RUBBLE, RUBBLE_PALE = 'stone_rubble__a39d88', 'stone_rubble__c6bea2'
TILE, SLATE = 'roof_clay_tile__9c4e3a', 'roof_slate__7b797a'
TIMBER = 'wood_planks__3f3a35'
IVY = ('plain__4d7030', 'plain__5f8438', 'plain__3f5f2a')


def shade(mat, by):
    """A darker or lighter colour in steps of a tenth: every colour is a material, so there must be few."""
    by = round(by, 1)
    return mat if by == 1 else exact_shade(mat, by)


def chance(*key):
    """A steady number from 0 to 1 for the given key."""
    v = 0.0
    for k in key:
        v = math.sin(v * 91.7 + k * 12.9898 + 4.1) * 43758.5453
        v -= math.floor(v)
    return v


def opening(f, s0, s1, y0, y1, rise=0.0, back=GLASS, deep=.26):
    """An opening whose top is flat or a flat arch; y1 is the height of its middle."""
    return Flat((s0 + s1) / 2, f.y + y0, s1 - s0, y1 - y0, rise, back, deep)


def sash(m, f, box, rows, rise=0.0, rail=None, paint=RED, deep=.26, cols=2):
    """The wooden frame in an opening (s0, s1, y0, y1): `rows` of panes under the `rail`, one row over it."""
    s0, s1, y0, y1 = box
    hole = opening(f, s0, s1, y0, y1, rise, deep=deep)
    t, back = .07, -deep + .015
    if not m.full:
        for k in range(1, cols):
            s = s0 + (s1 - s0) * k / cols
            f.block(m, paint, s - .05, s + .05, y0, y1 - rise, -.05, .06)
        return hole
    bar = lambda a, b, c, d, o: f.block(m, paint, a, b, c, d, back, back + o)
    low = y1 - rise
    for a, b, c, d in ((s0, s0 + t, y0, low), (s1 - t, s1, y0, low), (s0 + t, s1 - t, y0, y0 + .09)):
        bar(a, b, c, d, .09)
    curve = [(p[0] - 0, p[1] - f.y) for p in Flat((s0 + s1) / 2, f.y + y0, s1 - s0, y1 - y0, rise).top()]
    for (a, c), (b, d) in zip(curve, curve[1:]):
        f.shape(m, paint, [(b, d - .1), (a, c - .1), (a, c), (b, d)], back + .08, .075)
    if rail:
        bar(s0 + t, s1 - t, rail - .05, rail + .05, .11)
    top = rail or low
    for k in range(1, cols):
        s = s0 + (s1 - s0) * k / cols
        bar(s - .038, s + .038, y0 + .09, low - .02, .1)
    for k in range(1, rows):
        y = y0 + (top - y0) * k / rows
        bar(s0 + t, s1 - t, y - .016, y + .016, .05)
    return hole


def tiles(m, a, b, c, d, mat=TILE):
    """A slope of clay tiles over the corners: a, b along the eaves, c, d along the top (over b and a), with its ribs."""
    sheet(m, mat, [a, b, c] if c == d else [a, b, c, d], .05)
    if not m.full:
        return
    mix = lambda p, q, t: tuple(u + (v - u) * t for u, v in zip(p, q))
    long = math.dist(a, b)
    e = [(v - u) / long for u, v in zip(a, b)]
    along = lambda p: sum((v - u) * w for u, v, w in zip(a, p, e))
    left, right = along(d), along(c)
    rise = [v - u - w * left for u, v, w in zip(a, d, e)]
    n = max(2, round(long / .23))
    for k in range(n):                                         # ribs straight up the slope as far as the hips
        s = long * (k + .5) / n
        t = min(1, s / max(left, .001), (long - s) / max(long - right, .001)) * .97
        p = tuple(u + w * s for u, w in zip(a, e))
        if t > .06:
            m.beam(shade(mat, .88 + .24 * chance(k, a[0])), p, tuple(u + w * t for u, w in zip(p, rise)), .09, .05)
    for k in range(1, max(2, round(math.dist(a, d) / .33))):   # the lower edges of the rows
        t = k * .33 / math.dist(a, d)
        if t < .95:
            p, q = mix(a, d, t), mix(b, c, t)
            m.beam(shade(mat, .75), (p[0], p[1] + .015, p[2]), (q[0], q[1] + .015, q[2]), .035)


def planks(m, f, mat, s0, s1, y0, y1, o, wide=.12, deep=.03):
    """Upright boards with a gap between them."""
    if not m.full:
        f.block(m, mat, s0, s1, y0, y1, o - deep, o)
        return
    n = max(1, round((s1 - s0) / wide))
    f.block(m, shade(mat, .6), s0, s1, y0, y1, o - deep, o - .022)
    for k in range(n):
        a, b = (s0 + (s1 - s0) * q / n for q in (k, k + 1))
        f.block(m, shade(mat, .93 + .12 * chance(k, s0)), a + .006, b - .006, y0 + .004, y1 - .004, o - .028, o)


def diamond(m, f, mat, s0, s1, y0, y1, o, rings=4):
    """Battens nailed in diamonds on a door panel."""
    s, y, a, b = (s0 + s1) / 2, (y0 + y1) / 2, (s1 - s0) / 2, (y1 - y0) / 2
    f.block(m, shade(mat, .72), s0, s1, y0, y1, o - .03, o)
    if not m.full:
        return
    for k in range(rings):
        t = (k + .75) / rings
        u, v, w = a * t * 1.5, b * t * 1.5, .035
        for p, q in (((-u, 0), (0, v)), ((0, v), (u, 0)), ((u, 0), (0, -v)), ((0, -v), (-u, 0))):
            ends = clip(p, q, a - .01, b - .01)
            if ends:
                (c, d), (e, g) = ends
                m.beam(mat, f.p(s + c, y + d, o + .012), f.p(s + e, y + g, o + .012), w, .03)


def clip(p, q, a, b):
    """The part of p-q inside the box of half sizes a and b."""
    low, high = 0.0, 1.0
    for k, lim in ((0, a), (1, b)):
        d = q[k] - p[k]
        for sign in (1, -1):
            u, v = d * sign, lim - p[k] * sign
            if abs(u) < 1e-9:
                if v < 0:
                    return None
            elif u > 0:
                high = min(high, v / u)
            else:
                low = max(low, v / u)
    at = lambda t: (p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
    return (at(low), at(high)) if high - low > .05 else None


def scroll(m, f, s, y, r, turn, start, o, wide=.02, sweep=5.2, steps=9, mat=IRON):
    """A forged spiral, seen from both sides; `turn` 1 or -1, `start` its first angle in radians."""
    pts = [(s + r * (1 - .7 * k / steps) * math.cos(start + turn * sweep * k / steps),
            y + r * (1 - .7 * k / steps) * math.sin(start + turn * sweep * k / steps)) for k in range(steps + 1)]
    strip(m, f, pts, wide, o, mat)


def strip(m, f, pts, wide, o, mat=IRON):
    for (a, b), (c, d) in zip(pts, pts[1:]):
        k = wide / 2 / (math.hypot(c - a, d - b) or 1)
        u, v = (b - d) * k, (c - a) * k
        row = [f.p(*q, o) for q in ((a - u, b - v), (c - u, d - v), (c + u, d + v), (a + u, b + v))]
        for sign in (1, -1):
            m.face(mat, row, tuple(sign * n for n in f.f.out))


def anchor(m, f, s, y, o=.04):
    """A wall anchor of the gateway: a short bar, nearly level, with a scroll up and a scroll down at each end."""
    if m.full:
        strip(m, f, [(s - .11, y - .035), (s + .11, y + .035)], .035, o)
        for k in (-1, 1):
            for q in (-1, 1):
                scroll(m, f, s + .11 * k, y + .035 * k + .065 * q, .065, k * q, -q * math.pi / 2, o, .026)


def ivy(m, f, s0, s1, y0, y1, o, count, key=1, size=.17):
    """Leaves of a creeper on a wall, thicker below, each one a little turned."""
    if not m.full:
        count, size = max(3, count // 14), size * 2.6
    for k in range(count):
        s = s0 + (s1 - s0) * chance(k, key, 1)
        y = y0 + (y1 - y0) * chance(k, key, 2) ** 1.15
        r, a = size * (.65 + .6 * chance(k, key, 3)), 6.3 * chance(k, key, 4)
        out = o + .03 + .16 * chance(k, key, 5)
        lean = .07 * (chance(k, key, 6) - .3)
        c, d = math.cos(a), math.sin(a)
        pts = [f.p(s + u * c - v * d, y + u * d + v * c, out + w) for u, v, w in
               ((-r * .55, 0, -lean), (0, -r * .42, 0), (r * .6, 0, lean), (0, r * .42, 0))]
        for sign in (1, -1):
            m.face(IVY[k % 3], pts, tuple(q * sign for q in (f.f.out[0], .5, f.f.out[2])))


def prism(m, f, mat, points, o, deep):
    """A flat figure standing out of the wall; the far model keeps its front alone."""
    f.shape(m, mat, points, o, deep if m.full else 0)


def band(points, thick):
    """A strip `thick` high under the line of points, as an outline."""
    return [*points, *((s, y - thick) for s, y in reversed(points))]


def gutter(m, f, s0, s1, y, o):
    f.tube(m, GUTTER, [(s0, y, o), (s1, y, o)], .13)


def lid(m, mat, f, ring, y):
    m.lid(mat, [f.at(*q) for q in ring], f.y + y, UP)
