"""Parts of the house at Shevchenka street 65: windows in white trims, gratings, the two doors, the cornice, the
curved attic.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the threshold of the street
door. Colours: photographs a-shev-65/00 (2015) and 01 (2016), both under a grey sky.
"""
import math

from lesi_38_parts import Wall
from lesi_55_parts import plane
from sight_kit import UP, shade

UPPER, LOWER, LEFT = 'plaster_worn__bebdb8', 'plaster_worn__a3a19b', 'plaster_worn__8d8a84'
PATCH, DARK = 'plaster_worn__8e9296', 'plaster_worn__73777b'
PALE, OCHRE, BRICK = 'plaster_worn__dbd5c8', 'plaster_worn__cda274', 'brick_old__c9b7a0'
TRIM, SASH = 'plaster_worn__e4e6e7', 'plain__d6d9da'
GLASS, CURTAIN = 'glass__39454c', 'glass__5b686c'
RED, SHADOW = 'wood_planks__70392f', 'wood_planks__4f211c'
STONE, STEP = 'stone_plinth__5f5d5a', 'stone_plinth__8b867c'
TIN, SHEET, ZINC = 'roof_tin__6e4538', 'roof_tin__4c2c30', 'metal_painted__a5adb1'
BROWN, GAS, IRON = 'metal_painted__5a2a2a', 'metal_painted__c9a23a', 'metal_painted__1e1f21'
LOW, TOP = -2.6, 8.9                                        # wall foot, the edge of the roof
CORNICE = [(0, 7.8), (.05, 7.81), (.05, 7.9), (.11, 7.94), (.11, 8.02), (.04, 8.05), (.05, 8.27), (.14, 8.31),
           (.14, 8.41),
           (.2, 8.44), (.32, 8.6), (.36, 8.62), (.36, 8.78), (0, 8.8)]
ATTIC = ((0, 9.44), (.8, 9.5), (.98, 9.56), (1.2, 9.72), (1.42, 9.84), (1.66, 9.9), (1.9, 9.87), (2.12, 9.77),
         (2.36, 9.62),
         (2.55, 9.54), (3.2, 9.44))


def wall(m, f, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
    plane(m, f, mat, s0, s1, y0, y1, o, [h for h in holes if h] if m.full else (), edge)


def dark(m, f, mat, s0, s1, y0, y1, o):
    """An opening of the light model: a flat pane."""
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.f.out)


def trim(m, f, s0, s1, y0, y1, o, mat=TRIM, wide=.14, over=.2, rise=.05):
    """A flat band round an opening."""
    for a, b, low, high in ((s0 - wide, s0, y0 - over, y1 + over), (s1, s1 + wide, y0 - over, y1 + over),
                            (s0, s1, y1, y1 + over), (s0, s1, y0 - over, y0 - .003)):
        f.block(m, mat, a, b, low, high, o - .03, o + rise)


def casement(m, f, s0, s1, y0, y1, o=0.0, small=0, deep=.22):
    """A wooden window: one broad light over two leaves; `small` 1 or 2: a little vent on top of that leaf."""
    if not m.full:
        dark(m, f, GLASS, s0, s1, y0, y1, o + .02)
        f.block(m, SASH, s0, s1, y0 + (y1 - y0) * .66 - .05, y0 + (y1 - y0) * .66 + .05, o - .05, o + .05)
        return None
    back = o - deep
    bar = lambda a, b, low, high, near: f.block(m, SASH, a, b, low, high, back + .012, back + near)
    rail, c = y0 + (y1 - y0) * .66, (s0 + s1) / 2
    for a, b, low, high in ((s0, s0 + .07, y0, y1), (s1 - .07, s1, y0, y1), (s0 + .07, s1 - .07, y0, y0 + .09),
                            (s0 + .07, s1 - .07, y1 - .08, y1)):
        bar(a, b, low, high, .1)
    bar(s0 + .07, s1 - .07, rail - .05, rail + .05, .13)
    bar(c - .055, c + .055, y0 + .09, rail - .05, .12)
    for k, (a, b) in enumerate(((s0 + .07, c - .055), (c + .055, s1 - .07))):
        for u, v, low, high in ((a, a + .05, y0 + .09, rail - .05), (b - .05, b, y0 + .09, rail - .05),
                                (a + .05, b - .05, y0 + .09, y0 + .15), (a + .05, b - .05, rail - .1, rail - .05)):
            bar(u, v, low, high, .07)
        if small == k + 1:
            bar(a + .05, b - .05, rail - .4, rail - .33, .08)
        f.block(m, CURTAIN, a + .05 + .12 * k, a + .22 + .12 * k, y0 + .15, rail - .1, back + .012, back + .022)
    f.block(m, SASH, s0 + .02, s1 - .02, y0 + .001, y0 + .03, back + .1, o + .02)
    return f.hole(s0, s1, y0, y1, back=GLASS, deep=deep)


def lattice(m, f, s0, s1, y0, y1, o):
    """The black grating of the windows under the canopy."""
    if not m.full:
        return
    for k in range(7):
        s = s0 + .04 + (s1 - s0 - .08) * k / 6
        m.beam(IRON, f.p(s, y0 + .02, o), f.p(s, y1 - .02, o), .014)
    for k in range(5):
        y = y0 + .08 + (y1 - y0 - .16) * k / 4
        m.beam(IRON, f.p(s0 + .01, y, o + .012), f.p(s1 - .01, y, o + .012), .014)


def grating(m, f, s0, s1, y0, y1, o):
    """The white grating of the right-hand windows: a long arch with a ladder inside, bars beside it."""
    if not m.full:
        return
    c, r = (s0 + s1) / 2, .17
    at = lambda s, y: f.p(s, y, o)
    bar = lambda *points: [m.beam(TRIM, at(*a), at(*b), .014) for a, b in zip(points, points[1:])]
    for big, spring, low in ((r, y1 - .34, y0 + .1), (r + .12, y1 - .32, y0 + .48)):
        turn = [(c + big * math.cos(math.pi * k / 6), spring + big * math.sin(math.pi * k / 6)) for k in range(7)]
        bar((c + big, low), *turn, (c - big, low))
    for side in (-1, 1):
        bar((c + side * r, y0 + .1), (c + side * .05, y0 + .02))
        for d in (.4, .49):
            bar((c + side * d, y0 + .02), (c + side * d, y1 - .02))
        bar((c + side * .29, y0 + 1.25), (c + side * .4, y0 + 1.25))
        bar((c + side * .4, y0 + .85), (c + side * .49, y0 + .85))
    for k in range(9):
        y = y0 + .5 + .155 * k
        bar((c - r, y), (c, y + .02), (c + r, y))


def panel(m, f, s0, s1, y0, y1, o):
    """A raised field of a door leaf in a sunk rim."""
    f.block(m, SHADOW, s0, s1, y0, y1, o - .02, o + .008)
    f.block(m, shade(RED, 1.12), s0 + .035, s1 - .035, y0 + .035, y1 - .035, o - .02, o + .028)


def street_door(m, f, a, b, top, o):
    """The carved double door in a broad frame, a light of three panes over it; returns its opening."""
    if not m.full:
        f.block(m, RED, a, b, 0, top, o - .05, o + .04)
        dark(m, f, GLASS, a + .3, b - .3, 2.62, 2.96, o + .06)
        return None
    deep, c = .2, (a + b) / 2
    back = o - deep
    for s0, s1, y0, y1 in ((a, a + .15, 0, top), (b - .15, b, 0, top), (a + .15, b - .15, top - .16, top)):
        f.block(m, RED, s0, s1, y0, y1, back + .012, o + .03)
    for s0, s1, y0, y1 in ((a, a + .05, 0, top), (b - .05, b, 0, top), (a + .05, b - .05, top - .05, top)):
        f.block(m, shade(RED, .85), s0, s1, y0, y1, o - .02, o + .06)
    f.block(m, RED, a + .15, b - .15, 2.46, 2.6, back + .012, o - .02)
    f.block(m, STEP, a + .15, b - .15, 2.49, 2.52, o - .04, o)
    light0, light1 = a + .32, b - .32
    for s0, s1, y0, y1 in ((a + .15, light0, 2.6, top - .16), (light1, b - .15, 2.6, top - .16),
                           (light0, light1, 2.6, 2.66),
                           (light0, light1, 2.98, top - .16)):
        f.block(m, RED, s0, s1, y0, y1, back + .012, back + .09)
    for t in (.3, .7):
        s = light0 + (light1 - light0) * t
        f.block(m, RED, s - .025, s + .025, 2.66, 2.98, back + .012, back + .08)
    for s0, s1 in ((a + .15, c - .025), (c + .025, b - .15)):
        f.block(m, RED, s0, s1, .01, 2.46, back + .012, back + .07)
        u, v = s0 + .09, s1 - .09
        for y0, y1 in ((1.5, 2.34), (1.0, 1.16), (.2, .74)):
            panel(m, f, u, v, y0, y1, back + .07)
        for y in (.82, 1.24):                               # carved drops between the panels
            line = [(u, y + .05), (c_of(u, v), y), (v, y + .05), (c_of(u, v), y + .1)]
            f.shape(m, shade(RED, 1.2), line, back + .11, .045)
    f.block(m, ZINC, c - .022, c + .022, .02, 2.45, back + .012, back + .085)
    m.beam(ZINC, f.p(c - .1, 1.0, back + .13), f.p(c - .03, 1.42, back + .13), .025)
    return f.hole(a, b, 0, top, back=GLASS, deep=deep)


def c_of(a, b):
    return (a + b) / 2


def door_window(m, f, a, b, y0, y1, o):
    """The door without a balcony over the entrance: glazed leaves, two lights over them; returns its opening."""
    if not m.full:
        dark(m, f, RED, a, b, y0, y1, o + .02)
        dark(m, f, GLASS, a + .15, b - .15, y0 + 1.2, y1 - .1, o + .04)
        return None
    deep, c, rail = .2, (a + b) / 2, y0 + 2.36
    back = o - deep
    bar = lambda s0, s1, low, high, near=.08: f.block(m, RED, s0, s1, low, high, back + .012, back + near)
    for s0, s1, low, high in ((a, a + .07, y0, y1), (b - .07, b, y0, y1), (a + .07, b - .07, y1 - .08, y1),
                              (a + .07, b - .07, rail - .05, rail + .06)):
        bar(s0, s1, low, high, .11)
    for s in (c - .07, c + .07):
        bar(s - .03, s + .03, rail + .06, y1 - .08)
    for s0, s1 in ((a + .07, c - .02), (c + .02, b - .07)):
        bar(s0, s0 + .09, y0, rail - .05)
        bar(s1 - .09, s1, y0, rail - .05)
        for low, high in ((y0, y0 + .12), (y0 + 1.02, y0 + 1.16), (y0 + 1.86, y0 + 1.93), (rail - .15, rail - .05)):
            bar(s0 + .09, s1 - .09, low, high)
        panel(m, f, s0 + .1, s1 - .1, y0 + .13, y0 + 1.01, back + .035)
    return f.hole(a, b, y0, y1, back=GLASS, deep=deep)


def cornice(m, f, s0, s1, mitre=(1, 1), step=0.0):
    f.moulding(m, TRIM if step else shade(TRIM, .95), CORNICE, s0, s1, mitre, step)


def attic(m, f, s0):
    """The white wall over the middle axis with a broad low curve, a tin cap along it."""
    rows = [(s0 + s, y) for s, y in (ATTIC if m.full else ATTIC[::2])]
    f.shape(m, TRIM, [(rows[0][0], TOP - .1), (rows[-1][0], TOP - .1), *reversed(rows)], .02, .32)
    d, n = f.f.d, f.f.out
    line = [(rows[0][0] - .09, rows[0][1] - .02), *rows[1:-1], (rows[-1][0] + .09, rows[-1][1] - .02)]
    for (a, y0), (b, y1) in zip(line, line[1:]):
        up = lambda s, y, o: f.p(s, y + .06, o)
        low = lambda s, y, o: f.p(s, y + .01, o)
        m.face(TIN, [up(a, y0, .12), up(b, y1, .12), up(b, y1, -.4), up(a, y0, -.4)], UP)
        m.face(TIN, [low(a, y0, .12), low(b, y1, .12), low(b, y1, -.4), low(a, y0, -.4)], (0, -1, 0))
        for o, sign in ((.12, 1), (-.4, -1)):
            m.face(SHEET, [low(a, y0, o), low(b, y1, o), up(b, y1, o), up(a, y0, o)], tuple(k * sign for k in n))
    for (s, y), sign in ((line[0], -1), (line[-1], 1)):     # the cap hangs down over both ends
        s0, s1 = sorted((s, s - sign * .05))
        f.block(m, SHEET, s0, s1, y - .28, y + .058, -.39, .11)
        m.face(TIN, [f.p(s, y + .01, .12), f.p(s, y + .06, .12), f.p(s, y + .06, -.4), f.p(s, y + .01, -.4)],
               (d[0] * sign, 0, d[1] * sign))


def pipe(m, f, s, mat, top, low, wall_o=.14):
    """A downpipe: a bright funnel under the edge of the roof, a slanting knee, clamps, a shoe."""
    if not m.full:
        return
    f.block(m, ZINC, s - .14, s + .14, top - .22, top - .02, .36, .62)
    f.tube(m, mat, [(s, top - .2, .49), (s, top - .45, .49), (s, top - 1.1, wall_o), (s, low + .25, wall_o),
                    (s, low + .1, wall_o + .18)], .13)
    for k in range(5):
        y = low + 1.2 + (top - low - 3) * k / 4
        f.block(m, IRON, s - .085, s + .085, y, y + .04, -.02, wall_o + .08)
