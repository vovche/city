"""Parts of the manor Dovha street 11: its own grid, rubble with standing stones, windows, strips of shingles.

Grid: u metres from the southern corner along the yard side, v metres from it along the street side (negative v lies
in the yard, negative u in the street). Heights count from the ground at that corner. Colours from sunlit parts of
a-dov-12/01.
"""
import math

from dovha_17_parts import Wall, chance, shade, sheet
from sight_kit import outline

W, _, E, S = outline(274565432)
LONG, SHORT = math.dist(W, S), math.dist(E, S)
DU, DV = [(p - q) / LONG for p, q in zip(W, S)], [(p - q) / SHORT for p, q in zip(E, S)]
Y = 36.12
# Top of the rubble, end of the gallery, set-back of the upper floor, distance of the wall behind the gallery.
TOP, LINE, BACK, GAP = 4.6, 8.0, .4, 1.8
FACE, QUOIN, TRIM = 'limestone_slab__bbb29d', 'limestone_slab__cdc6b3', 'stone_plinth__b9ae97'
WHITE = 'plaster_worn__dcdad4'
SHINGLE, TIMBER, SOFFIT = 'wood_shingle__5c554e', 'wood_raw__4a382c', 'wood_planks__5e3b28'
FRAME, GLASS = 'wood_planks__5a3a26', 'glass__39424a'


def at(u, v):
    return S[0] + DU[0] * u + DV[0] * v, S[1] + DU[1] * u + DV[1] * v


def p(u, v, y):
    x, z = at(u, v)
    return x, Y + y, z


def wall(u0, v0, u1, v1):
    """A wall seen from outside, its left end first."""
    return Wall(at(u0, v0), at(u1, v1), Y)


def plaster(m, f, y0, y1, holes=()):
    f.panel(m, WHITE, 0, f.length, y0, y1, holes)


def casement(m, f, c, y0, y1, wide=.9):
    """A window of the upper floor: a dark wooden frame nearly flush with the plaster, two sashes."""
    a, b = c - wide / 2, c + wide / 2
    if not m.full:
        f.block(m, FRAME, c - .05, c + .05, y0, y1, -.05, .06)
        return f.hole(a, b, y0, y1, GLASS)
    for s0, s1, h0, h1 in ((a, a + .07, y0, y1), (b - .07, b, y0, y1), (a, b, y1 - .07, y1), (a, b, y0, y0 + .07)):
        f.block(m, FRAME, s0, s1, h0, h1, -.09, .025)
    f.block(m, shade(FRAME, 1.2), c - .045, c + .045, y0 + .08, y1 - .08, -.09, -.02)
    for s0, s1 in ((a + .08, c - .045), (c + .045, b - .08)):
        for h0, h1 in ((y0 + .08, y0 + .13), (y1 - .13, y1 - .08), (y1 - .37, y1 - .34)):
            f.block(m, shade(FRAME, 1.2), s0, s1, h0, h1, -.09, -.05)
    return f.hole(a, b, y0, y1, GLASS, .1)


def stone_window(m, f, c, y0, y1, wide=.82):
    """A deep opening between four dressed stones with a dark sash far behind them."""
    a, b, t = c - wide / 2, c + wide / 2, .19
    for s0, s1, h0, h1 in ((a - t, a, y0 - .16, y1 + .2), (b, b + t, y0 - .16, y1 + .2), (a, b, y1, y1 + .2),
                           (a, b, y0 - .16, y0)):
        f.block(m, TRIM, s0, s1, h0, h1, -.05, .035)
    if m.full:
        for s0, s1, h0, h1 in ((a, a + .07, y0, y1), (b - .07, b, y0, y1), (c - .04, c + .04, y0, y1),
                               (a, b, y1 - .07, y1),
                               (a, b, y0, y0 + .07), (a, b, y0 + .62, y0 + .66)):
            f.block(m, shade(FRAME, .7), s0, s1, h0, h1, -.38, -.3)
        relieving_arch(m, f, c, y1 + .225, wide / 2 + .13)
    return f.hole(a, b, y0, y1, GLASS, .4)


def relieving_arch(m, f, c, y, half):
    """Uneven slabs on edge, tightly joined, that lean outwards to both ends; hardly paler than the rubble."""
    marks = [0.0]
    for k in range(13):
        marks.append(marks[-1] + .7 + .6 * chance(k, c, 1))
    marks = [2 * q / marks[-1] - 1 for q in marks]
    for k, (a, b) in enumerate(zip(marks, marks[1:])):
        top = min(y + .24 + .12 * chance(k, c, 2) + .06 * (1 - (a + b) ** 2 / 4), TOP - .06)
        lean = 1 + (top - y) * .75
        ring = [(c + half * a, y), (c + half * b, y), (c + half * b * lean, top), (c + half * a * lean, top)]
        f.shape(m, shade(FACE, (1, .9, 1, .95)[k % 4]), ring, .02 + .004 * (k % 3), .03)


def rough(m, f, long, low, count, key, free=()):
    """Single slabs that stand out of the courses; `free` = (s, y, half, half) places to keep."""
    if not m.full:
        return
    for k in range(count):
        s, y = .5 + (long - 1) * chance(k, key, 1), low + (TOP - .3 - low) * chance(k, key, 2)
        a, h = .1 + .16 * chance(k, key, 3), .05 + .07 * chance(k, key, 4)
        if any(abs(s - c) < u + a and abs(y - d) < v for c, d, u, v in free):
            continue
        tone = (QUOIN, FACE, 'limestone_slab__bfb394', shade(FACE, .8))[k % 4]
        f.block(m, tone, s - a, s + a, y, y + h, -.04, .02 + .035 * chance(k, key, 5))


def quoins(m):
    """Pale slabs laid crosswise at the corners."""
    if not m.full:
        return
    for q, (u, v, a, b) in enumerate(((0, 0, 1, 1), (0, SHORT, 1, -1), (LONG, SHORT, -1, -1))):
        y, k = -.7, 0
        while y < TOP - .12:
            h = min(.13 + .12 * chance(k, q, 1), TOP - .04 - y)
            long, short = .5 + .35 * chance(k, q, 2), .26 + .12 * chance(k, q, 3)
            du, dv = (long, short) if k % 2 else (short, long)
            o = .02 + .03 * chance(k, q, 4)
            c = at(u + a * (du - o) / 2, v + b * (dv - o) / 2)
            m.box(shade(QUOIN, .85 + .25 * chance(k, q, 5)), c, tuple(DU), (du + o) / 2, (dv + o) / 2, Y + y,
                  Y + y + h - .015,
                  bottom=True)
            y, k = y + h, k + 1


def pent(m, f, s0, s1, corner):
    """The strip of shingles over the rubble, on short brackets; `corner` 1: it runs round that end."""
    out = .26
    a, b = s0 - out * corner[0], s1 + out * corner[1]
    c, d = s0 + BACK * corner[0], s1 - BACK * corner[1]
    pts = [f.p(a, TOP + .02, out), f.p(b, TOP + .02, out), f.p(d, TOP + .36, -BACK), f.p(c, TOP + .36, -BACK)]
    sheet(m, SHINGLE, pts, .07)
    if not m.full:
        return
    f.block(m, TIMBER, a + .02, b - .02, TOP - .1, TOP - .03, out - .13, out - .05)
    for k in range(round((s1 - s0) / 1.1)):
        s = s0 + .4 + k * 1.1
        f.block(m, TIMBER, s - .05, s + .05, TOP - .12, TOP - .02, -.05, out - .06)
    tabs(m, pts[0], pts[1], key=s1)


def tabs(m, a, b, key=0, step=.13):
    """The ragged lower edge of a shingle roof."""
    long = math.dist(a, b)
    for k in range(round(long / step) if m.full else 0):
        if chance(k, key) > .9:
            continue
        t0, t1 = k * step / long, min(1, (k + .85) * step / long)
        lift = .008 + .014 * chance(k, key, 2)
        g, h = ([u + (w - u) * t for u, w in zip(a, b)] for t in (t0, t1))
        m.beam(shade(SHINGLE, .8 + .4 * chance(k, key, 3)), (g[0], g[1] + lift, g[2]), (h[0], h[1] + lift, h[2]),
               .1 + .12 * chance(k, key, 4), .022)
