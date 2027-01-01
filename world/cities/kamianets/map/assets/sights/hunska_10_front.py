"""The street front of Hunska street 10: end bays with great windows, the door, the balcony, the cornice.

`s` runs from the eastern corner (left, with the door) to the western one, 16.91 m.
"""
import math

from hunska_10_parts import (BRICK, FRAME, GLASS, JOINT, REVEAL, STONES, STRIP, WALL, WHITE, ZINC, bars, curve, grille,
                             mosaic, pilaster, plate, rhombs, rough, sill, skin, strips, window)
from hunska_10_railing import LACE, railing
from sight_kit import UP, shade

TOP = 8.34                                                  # where the cornice begins
PILASTERS = (0, .72), (3.56, 4.39), (12.44, 13.27), (16.09, 16.91)
AXES, HALF = (5.68, 8.46, 11.2), .66                        # windows of the middle
GREAT = (13.46, 15.9), (1.0, 3.44)                          # the windows in three parts
DOOR, SILL = (.76, 3.5), -.17
BALCONY = 7.08, 9.92, 1.62                                  # its ends and how far it reaches out
SLAB, RAIL = (4.03, 4.3), 5.37
CORNICE = [(0, 8.33), (.05, 8.35), (.05, 8.5), (.13, 8.56), (.13, 8.66), (.3, 8.73), (.32, 8.8), (.42, 8.86),
           (.45, 8.95), (0, 8.98)]
CREAM = 'metal_painted__d9d2b8'


def arch(s0, s1, y=8.11, rise=.13):
    """The arch over an end bay: level but for its shoulders."""
    return lambda s: y + rise * (1 - ((2 * s - s0 - s1) / (s1 - s0)) ** 6)


def great_window(m, f, s0, s1, y0, y1, low=0.0, turned=False, panes=4):
    """Two posts, a transom in the middle, bent bars in the side lights.
    `low`: how far the ends of the sill rise."""
    back, c = WALL - .29, (s0 + s1) / 2
    p, q, bar = c - .62, c + .62, y1 - (.72 if turned else .62)
    edge = [(s0, y0 + low), (p, y0), (q, y0), (s1, y0 + low)]
    sill(m, f, [(s0 - .05, y0 + low + .02 * bool(low)), *edge[1:3], (s1 + .05, y0 + low + .02 * bool(low))], back)
    if not m.full:
        for a in (p, q):
            f.block(m, FRAME, a - .06, a + .06, y0, y1, WALL - .02, WALL + .06)
        f.block(m, FRAME, p, q, bar - .05, bar + .05, WALL - .02, WALL + .07)
        return f.hole(s0, s1, y0, y1, GLASS)
    bars(m, f, back, .08, ((s0, s0 + .07, y0 + low, y1), (s1 - .07, s1, y0 + low, y1), (p, q, y0, y0 + .09)))
    bars(m, f, back, .1, ((p - .06, p + .06, y0, y1), (q - .06, q + .06, y0, y1), (p, q, bar - .05, bar + .05),
                          (c - .055, c + .055, y0 + .09, bar - .05)))
    bars(m, f, back, .05, [(a - .013, a + .013, bar + .05, y1 - .06)
                           for a in (p + (q - p) * k / panes for k in range(1, panes))])
    for a, b, k in ((s0 + .07, p - .06, 1), (q + .06, s1 - .07, -1)):
        side_light(m, f, a if k > 0 else b, k, b - a, y0, y1, low, bar if turned else None, back)
    if low:
        for a, b in (edge[:2], edge[2:]):
            f.tube(m, FRAME, [(*a, back + .04), (*b, back + .04)], .1)
            f.shape(m, BRICK, [a, b, (max(a, b, key=lambda e: e[1])[0], y0)], WALL, .3)
        f.block(m, FRAME, s0 + .07, s1 - .07, y1 - .07, y1, back - .01, back + .08)
    else:
        curve(m, f, [(c - (s1 - s0) / 2 * math.cos(math.pi * k / 6), y1 - .15 + .1 * math.sin(math.pi * k / 6))
                     for k in range(7)], back + .035, .09)
    hole = f.hole(s0, s1, y0, y1, GLASS, .3)
    hole.arch = 0 if low else .1
    return hole


def side_light(m, f, wall, k, wide, y0, y1, low, bar, back):
    """Upstairs two bars bend up from a cross bar to the outer frame, on the ground floor two hang down to the post."""
    o, at = back + .03, lambda u: wall + k * u * wide
    up = y0 + (.72 if not bar else .62 + low * .4)
    bars(m, f, back, .05, [(*sorted((at(0), at(1))), up - .025, up + .025)])
    if bar:
        bars(m, f, back, .06, [(*sorted((at(0), at(1))), bar - .05, bar + .05)])
        bars(m, f, back, .05, [(at(.5) - .015, at(.5) + .015, bar + .05, y1 - .07)])
        for u in (.42, .72):
            curve(m, f, [(at(u), bar - .05), (at(u + .02), up + .35), (at(u + .1), up),
                         (at(min(1, u + .3)), y0 + .2 + .1 * (u < .5))], o)
        return
    for u, rise in ((.45, .5), (.68, .62)):
        curve(m, f, [(at(u * math.sin(math.pi / 2 * t / 5)), up + rise * math.cos(math.pi / 2 * t / 5))
                     for t in range(6)], o)
        curve(m, f, [(at(u), up), (at(u), y0 + .05)], o)


def end_bay(m, f, s0, s1, great):
    """What lies between two pilasters over and under the great window of the upper floor."""
    curved, c = arch(s0, s1), sum(great) / 2
    rhombs(m, f, c - .53, c + .53, 3.58, 4.86)
    for a in (c - .8, c + .58):
        strips(m, f, a, a + .22, 3.53, 4.91)
        strips(m, f, a, a + .22, 7.56, curved(a if a < c else a + .22) - .02)
    f.block(m, STRIP, s0, s1, 4.95, 5.02, WALL - .02, WALL + .05)
    f.block(m, STRIP, s0, s1, 3.42, 3.49, WALL - .02, WALL + .03)
    n = 14 if m.full else 4                                 # closer at the shoulders
    edge = [s0 + (s1 - s0) * (1 - math.cos(math.pi * k / n)) / 2 for k in range(n + 1)]
    for a, b in zip(edge, edge[1:]):
        f.shape(m, JOINT if m.full else STONES[1], [(a, curved(a)), (b, curved(b)), (b, TOP + .1), (a, TOP + .1)], -.02)
        if m.full:
            plate(m, f, STRIP, [(a, curved(a)), (b, curved(b)), (b, curved(b) + .05), (a, curved(a) + .05)], 0)
        soffit = [f.p(s, curved(s), o) for s, o in ((a, 0), (b, 0), (b, WALL), (a, WALL))]
        m.face(shade(STRIP, .9), soffit, (0, -1, 0))
    mosaic(m, f, s0, s1, 8.1, TOP, 0, over=lambda s: curved(s) + .05)


def corbels(m, f, s0, s1):
    """Courses of tiles stepping out under the cornice."""
    f.block(m, BRICK, s0, s1, 8.2, TOP + .05, WALL - .02, -.02)
    f.block(m, BRICK, s0, s1, 8.02, 8.09, WALL - .02, -.07)
    if m.full:
        count = round((s1 - s0) / .24)
        for k in range(count):
            a = s0 + (s1 - s0) * (k + .25) / count
            f.block(m, BRICK, a, a + .12, 8.09, 8.2, WALL - .02, -.05)


def door(m, f):
    """A white glazed screen: two leaves, side lights over a slanting parapet, a transom."""
    s0, s1, back = *DOOR, WALL - .49
    a, b = 1.33, 2.97
    c = (a + b) / 2
    if not m.full:
        for s in (a, c, b):
            f.block(m, FRAME, s - .07, s + .07, SILL, 3.1, WALL - .02, WALL + .05)
        f.block(m, FRAME, s0, s1, 2.18, 2.3, WALL - .02, WALL + .06)
        return f.hole(s0, s1, SILL, 3.1)
    bars(m, f, back, .08, ((s0, s0 + .08, SILL, 3.1), (s1 - .08, s1, SILL, 3.1), (s0, s1, 3.02, 3.1)))
    bars(m, f, back, .1, ((s0, s1, 2.17, 2.31), (a - .1, a + .02, SILL, 3.02), (b - .02, b + .1, SILL, 3.02),
                          (c - .05, c + .05, 2.31, 3.02)))
    for k in (-1, 1):                                       # the leaves
        lo, hi = sorted((c + k * .012, c + k * .82))
        bars(m, f, back, .12, ((lo, lo + .13, SILL + .03, 2.15), (hi - .13, hi, SILL + .03, 2.15),
                               (lo, hi, SILL + .03, SILL + .2), (lo, hi, .76, .86), (lo, hi, 2.0, 2.15)))
        f.block(m, 'metal_painted__8a6a3c', c + k * .075 - .012, c + k * .075 + .012, .5, 1.25, back + .15, back + .18)
        for y in (.7, 1.15):
            f.block(m, 'metal_painted__8a6a3c', c + k * .075 - .01, c + k * .075 + .01, y, y + .02,
                    back + .1, back + .16)
        wall, post = (s0, a - .03) if k < 0 else (s1, b + .03)
        f.shape(m, REVEAL, [(wall, SILL - .4), (post, SILL - .4), (post, .92), (wall, 1.27)][::-k], -.2, .43)
        f.tube(m, FRAME, [(wall, 1.27, back + .04), (post, .92, back + .04)], .08)
    return f.hole(s0, s1, SILL, 3.1, GLASS, .5)


def balcony(m, f):
    s0, s1, out = BALCONY
    y0, y1 = SLAB
    f.block(m, 'plaster_worn__cfc9bb', s0, s1, y0, y1, WALL - .1, out)
    f.block(m, ZINC, s0 - .04, s1 + .04, y1, y1 + .03, WALL, out + .04)
    if not m.full:
        f.block(m, LACE, s0, s1, y1, y1 + .5, out - .06, out + .1)
        for a, b in ((s0 - .1, s0 + .06), (s1 - .06, s1 + .1)):
            f.block(m, LACE, a, b, y1, y1 + .5, WALL, out)
        return
    for s in (s0 + .13 * k for k in range(1, round((s1 - s0) / .13))):       # the ribbed facing of the slab
        f.block(m, CREAM, s - .045, s + .045, y0 + .01, y1 - .01, out - .02, out + .02)
    for k in range(1, 13):
        o = WALL + .134 * k
        for a, b in ((s0 - .02, s0 + .02), (s1 - .02, s1 + .02)):
            f.block(m, CREAM, a, b, y0 + .01, y1 - .01, o - .045, o + .045)
    railing(m, f, s0 + .03, s1 - .03, WALL, out - .03, y1 + .03)


def conditioner(m, f):
    """The outdoor unit under the balcony, plain."""
    s0, s1, y0, y1 = 5.42, 6.3, 3.68, 4.3
    f.block(m, 'metal_painted__d4d3cc', s0, s1, y0, y1, WALL + .1, WALL + .42)
    if m.full:
        fan = [(s0 + .34 + .25 * math.cos(a), y0 + .31 + .25 * math.sin(a))
               for a in (math.pi * k / 7 for k in range(14))]
        f.shape(m, 'plain__4a4b4a', fan, WALL + .44, .03)
        for s in (s0 + .12, s1 - .12):
            f.block(m, 'metal_painted__5b5650', s - .02, s + .02, y0 - .05, y0, WALL - .02, WALL + .42)


def street_front(m, f, foot):
    windows = [window(m, f, c - HALF, c + HALF, .84, 3.1, drop=.82) for c in AXES]
    windows += [window(m, f, c - HALF, c + HALF, 5.15, 7.4) for c in AXES[::2]]
    windows.append(window(m, f, AXES[1] - HALF, AXES[1] + HALF, 4.38, 7.4, foot=False, solid_foot=.5, post=.065))
    windows.append(great_window(m, f, *GREAT[0], .82, 3.06, .25, True))
    windows += [great_window(m, f, *g, 5.2, 7.48, panes=n) for g, n in zip(GREAT, (3, 4))]
    skin(m, f, BRICK, 0, f.length, foot, TOP + .1, WALL, [*windows, door(m, f)], REVEAL)
    for c in AXES:
        grille(m, f, c - HALF + .03, c + HALF - .03, .88, 3.06)
    s0, s1 = GREAT[0]
    low = lambda s: .87 + .25 * max(0, abs(s - (s0 + s1) / 2) - .62) / .6
    grille(m, f, s0 + .03, s1 - .03, .87, 3.02, low)
    for k, (a, b) in enumerate(PILASTERS):
        pilaster(m, f, a, b if k < 3 else f.length, TOP + .1)
    end_bay(m, f, PILASTERS[0][1], PILASTERS[1][0], GREAT[1])
    end_bay(m, f, PILASTERS[2][1], PILASTERS[3][0], GREAT[0])
    corbels(m, f, PILASTERS[1][1], PILASTERS[2][0])
    for c in AXES:
        rhombs(m, f, c - .64, c + .64, 3.56, 4.9 if c != AXES[1] else 4.0)
    rough(m, f, -.04, DOOR[0], foot, 0)
    rough(m, f, DOOR[1], f.length + .04, foot, 0)
    f.moulding(m, WHITE, CORNICE, 0, f.length, (1, 1))
    balcony(m, f)
    conditioner(m, f)
    m.face(REVEAL, [f.p(s, SILL, o) for s, o in ((DOOR[0], -.7), (DOOR[1], -.7), (DOOR[1], .02), (DOOR[0], .02))], UP)
    f.block(m, 'stone_plinth__6f4643', DOOR[0] - .5, DOOR[1] + 1.2, foot, SILL - .02, -.18, .75)
