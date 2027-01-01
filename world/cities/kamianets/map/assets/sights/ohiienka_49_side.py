"""The other walls of Ohiienka street 49: the old ochre one over the yard and the two no photograph shows."""
import math

from ohiienka_49_front import CORNICE
from ohiienka_49_kit import (CREAM, GAS, GREY, IRON, OCHRE, OLD_WOOD, PALE, PEACH, PEACH_DARK, PLINTH, RUST, STEP,
                             ZINC, Segment, courses, keystone, plate, ribbon, run, shutter, slab, wall, window)

BLIND, LIVE, OLD = (12.48, 10.05), (7.8,), (5.4, 2.5)       # axes upstairs: two niches, a new window, two old ones
SHUTTERS = (12.15, 9.75, 7.7, 5.3)
STOOP = 2.55


def north(m, w):
    """Weathered ochre over cream courses. `s` runs from the back corner to the street."""
    holes = [niche(m, w, s) for s in BLIND] + [window(m, w, s, 5.48, 1.06, 2.2, sill=CREAM) for s in LIVE]
    holes += [window(m, w, s, 5.45, 1.0, 2.2, paint=OLD_WOOD, middle=True, sill=CREAM, bar=.7, deep=.26) for s in OLD]
    wall(m, w, OCHRE, 0, w.length, 4.2, 9.0, holes, edge=PALE)
    for a, b in ((0, .85), (13.6, 14.65)):
        plate(m, w, CREAM, a, b, 4.5, 8.4, 0, .05)
    for s in (*BLIND, OLD[1]):
        hood(m, w, s)
    if m.full:
        run(m, w, CREAM, .85, 13.6, [(0, 5.26), (.05, 5.3), (.05, 5.33), (.08, 5.35), (0, 5.38)])
        run(m, w, GREY, .85, 14.65, [(0, 4.84), (.03, 4.86), (0, 4.88)])
        breaks(m, w)
        wires(m, w)
        downpipe(m, w)
    weather(m, w)
    bricks(m, w)
    lower(m, w)


def niche(m, w, s, wide=1.04, y=5.48, high=2.2):
    """A blind window with a thin moulded rim."""
    hole = Segment(s, w.y + y, wide, high, arch=.15, back=PALE, deep=.1)
    if m.full:
        for grow, o in ((.05, .05), (.1, .025)):
            top = [(q, h - w.y) for q, h in hole.top(grow)]
            inner = [(q, h - w.y) for q, h in hole.top(grow - .05)]
            ribbon(m, w, CREAM, [(s + wide / 2 + grow - .05, y), *inner, (s - wide / 2 - grow + .05, y)],
                   [(s + wide / 2 + grow, y), *top, (s - wide / 2 - grow, y)], o, o)
    return hole


def hood(m, w, s, half=.72):
    """A little cornice bent like a brow over a window."""
    line = lambda y: [(s + half, y), (s + half * .72, y), (s + half * .4, y + .1), (s, y + .14), (s - half * .4, y + .1),
                      (s - half * .72, y),
                      (s - half, y)]
    for low, high, o in ((7.86, 7.94, .07), (7.94, 8.02, .13)) if m.full else ((7.86, 8.02, .08),):
        ribbon(m, w, CREAM, line(low), line(high), o, o, ends=True)


def torn(m, line, seed=0.0, size=.045):
    """A torn outline [(s, y, ragged), ...]: the piece from a point to the next one is `ragged` or straight."""
    out = []
    for (s0, y0, ragged), (s1, y1, _) in zip(line, line[1:] + line[:1]):
        out.append((s0, y0))
        long = math.dist((s0, y0), (s1, y1))
        count = max(1, round(long / .11)) if ragged and m.full else 1
        for k in range(1, count):
            off = size * (math.sin(.8 * k + 5 * s0 + seed) + .6 * math.sin(2.1 * k + 3 * y0 + seed))
            t = k / count
            out.append((s0 + (s1 - s0) * t - (y1 - y0) / long * off, y0 + (y1 - y0) * t + (s1 - s0) / long * off))
    return out


# Bare plaster (photograph 01) in one piece: beside the second niche, between the niches and right of the first one; the two
# strips under the niches join it. Then what is darker in it, the patch under the sills and the ochre left on it.
BARE = [(8.52, 5.42, 0), (13.52, 5.42, 1), (13.5, 7.25, 1), (13.36, 6.95, 1), (13.14, 6.9, 0), (13.14, 5.455, 0),
        (11.82, 5.455, 0), (11.82, 6.85, 1), (11.66, 7.1, 1), (11.68, 7.75, 1), (11.45, 8.2, 1), (10.98, 8.1, 1),
        (10.71, 7.7, 0), (10.71, 5.455, 0), (9.39, 5.455, 0), (9.39, 7.05, 1), (9.1, 7.5, 1), (8.66, 7.25, 1),
        (8.5, 6.3, 1)]
DARKER = ([(10.76, 5.6, 1), (11.45, 5.55, 1), (11.72, 6.0, 1), (11.66, 6.7, 1), (11.3, 7.35, 1), (10.98, 7.3, 1), (10.8, 6.6, 1)],
          [(8.75, 5.75, 1), (9.25, 5.6, 1), (9.3, 6.5, 1), (8.95, 6.75, 1)],
          [(13.2, 5.55, 1), (13.45, 5.7, 1), (13.42, 6.25, 1), (13.2, 6.3, 1)])
UNDER = [(9.6, 4.93, 1), (11.9, 4.93, 1), (12.15, 5.2, 0), (9.9, 5.2, 1)]
LEFT_ON = [(13.18, 6.42, 1), (13.44, 6.46, 1), (13.46, 6.72, 1), (13.18, 6.74, 1)]


def weather(m, w):
    """Where the ochre paint has gone and where it still holds on in the niches (01)."""
    w.shape(m, PALE, torn(m, BARE), .022)
    if not m.full:
        return
    for k, line in enumerate((*DARKER, UNDER)):
        w.shape(m, GREY, torn(m, line, k, .03), .045 if line is not UNDER else .022)
    w.shape(m, OCHRE, torn(m, LEFT_ON, 2, .02), .068)
    for s, line in zip(BLIND, ([(.515, 6.75, 1), (.2, 6.8, 1), (.1, 7.2, 1), (-.25, 7.3, 1), (-.515, 7.2, 0)],
                               [(.515, 7.2, 1), (.1, 6.85, 1), (-.2, 6.6, 1), (-.515, 6.5, 0)])):
        crown = [(q, h, 0) for q, h in Segment(0, 5.48, 1.03, 2.195, arch=.15).top()]
        edge = [(q, h, ragged) for q, h, ragged in line]
        w.shape(m, OCHRE, [(s + q, h) for q, h in torn(m, edge + crown[::-1], s, .025)], -.066)


def bricks(m, w, s=OLD[0]):
    """The plaster has fallen off round the old window (02): a band of bricks up its left side that closes in a tall arch."""
    inner = [(s + .52, 5.47, 0), *((q, h, 0) for q, h in Segment(s, 5.45, 1.04, 2.22, arch=.13).top()), (s - .52, 5.47, 0)]
    outer = [(s - .98, 5.47, 1), (s - .86, 6.2, 1), (s - .78, 7.3, 1), (s - .6, 7.8, 1), (s - .2, 8.16, 1), (s + .12, 8.2, 1),
             (s + .45, 7.95, 1), (s + .66, 7.5, 1), (s + .64, 6.4, 1), (s + .6, 5.47, 0)]
    w.shape(m, RUST, torn(m, inner + outer, 1, .03), .022)


def breaks(m, w):
    """The cornice steps forward over the bay of the two niches and once more over the corner pilaster (01)."""
    for a, b, more in ((9.2, 13.54, .1), (13.54, 14.71, .18)):
        run(m, w, CREAM, a, b, [(min(q + more, .425), y) for q, y in CORNICE[:-1]] + [(.425, 9.0)])


def wires(m, w):
    """The yellow gas pipe over the string and the bundle of cables at the street corner."""
    w.tube(m, GAS, [(.3, 4.56, .16), (14.8, 4.56, .16)], .05)
    w.tube(m, GAS, [(11.1, 4.56, .16), (11.1, 3.42, .16), (11.2, 3.3, .16), (11.2, 3.3, .02)], .035)
    w.tube(m, GAS, [(7.05, 4.56, .16), (7.05, 6.5, .12), (7.2, 6.6, .12)], .03)
    for k, (a, b, c) in enumerate(((0, 0, 0), (.16, -.35, .2), (-.12, -.5, -.3), (.05, -.1, .45))):
        w.tube(m, IRON, [(14.8, 7.2, .1), (14.62 + a, 6.8 + b * .4, .09), (14.4 + a * 1.5, 6.1 + b, .09),
                         (14.1 + a + c, 5.3 + b * .4, .09),
                         (13.5 + c, 4.95, .08), (11.6 - c, 4.9, .08), (9.5 - 3 * c, 4.92 - .02 * k, .07)], .014)
    w.block(m, IRON, 14.76, 14.88, 7.12, 7.28, .04, .12)


def downpipe(m, w):
    """The zinc pipe with its funnel at the back corner (02)."""
    w.block(m, ZINC, -.53, -.31, 8.72, 8.98, .2, .42)
    w.tube(m, ZINC, [(-.42, 8.75, .3), (-.42, 8.5, .3), (-.12, 8.1, .1), (-.12, 4.75, .1), (-.24, 4.45, .24), (-.24, 4.0, .24),
                     (-.12, 3.8, .12), (-.12, .12, .12)], .11)


def lower(m, w):
    """Cream courses, four shuttered windows under consoles, a brown door on a stoop."""
    doors = [(s, 1.0, 1.27, 3.32) for s in SHUTTERS]
    holes = [shutter(m, w, *d) for d in doors] + [shutter(m, w, STOOP, 1.05, .7, 3.35, wood=OLD_WOOD)]
    corner = SHUTTERS[0] + .55
    wall(m, w, PEACH, 0, corner, w.foot, 4.2, holes, edge=PEACH)
    wall(m, w, PEACH_DARK if m.full else PEACH, corner, w.length, w.foot, 4.2)
    courses(m, w, PEACH, corner, w.length, left=True)       # cut courses on the corner pier alone
    axes = sorted((*SHUTTERS, STOOP))
    for a, b in zip(axes, axes[1:]) if m.full else ():
        pier(m, w, a + .55, b - .55)
    for s in axes:
        if m.full:                                          # the shadow lines on both sides of a console
            slab(m, w, PEACH_DARK, [(s - .54, 3.52), (s + .54, 3.52), (s + .62, 3.93), (s - .62, 3.93)], 0, .022)
        keystone(m, w, CREAM, PEACH, s, .55, .01)
    for a, b in ((0, STOOP - .55), (STOOP + .55, w.length)):
        run(m, w, PLINTH, a, b, [(.07, w.foot), (.07, .4), (0, .43)])
        if m.full:
            plate(m, w, PEACH, a, b, .45, 1.13, 0, .03)
            run(m, w, CREAM, a, b, [(0, 1.14), (.07, 1.16), (.09, 1.22), (.07, 1.28), (0, 1.3)])
    if m.full:
        plate(m, w, PEACH, 0, w.length, 3.94, 4.14, 0, .035)
    for k in range(4):
        w.block(m, STEP, STOOP - .75 - .02 * k, STOOP + .75 + .02 * k, w.foot, .68 - .17 * k, 0, .9 + .3 * k)
    m.deck(.75, (*w.at(STOOP, 2.1), w.y), (*w.at(STOOP, .9), w.y + .68), (*w.at(STOOP, 0), w.y + .68))


def pier(m, w, s0, s1):
    """The wall between two openings: smooth, with one raised panel at the top, its sides lean away from the consoles."""
    for mat, grow, o in ((PEACH_DARK, .035, .022), (PEACH, 0, .045)):
        slab(m, w, mat, [(s0 + .06 - grow, 3.5 - grow), (s1 - .06 + grow, 3.5 - grow), (s1 - .15 + grow, 3.87 + grow),
                         (s0 + .15 - grow, 3.87 + grow)], 0, o)


def plain(m, w, axes, door=None):
    """A guess: the back and the southern side carry on the rhythm of windows without the ornament."""
    wall(m, w, PALE, 0, w.length, 4.2, 9.0, [window(m, w, s, 5.48, 1.06, 2.14, sill=CREAM) for s in axes])
    low = [window(m, w, s, 1.27, 1.06, 2.0, sill=CREAM) for s in axes if s != door]
    if door:
        low.append(shutter(m, w, door, 1.1, .12, 2.6, wood=OLD_WOOD))
    wall(m, w, PEACH, 0, w.length, w.foot, 4.2, low)
    for a, b in ((0, w.length),) if not door else ((0, door - .6), (door + .6, w.length)):
        run(m, w, PLINTH, a, b, [(.07, w.foot), (.07, .4), (0, .43)])
    if door:
        w.block(m, STEP, door - .8, door + .8, w.foot, .1, 0, .6)
