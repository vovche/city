"""The middle of the front of Shevchenka street 17, set back between the pavilions: five axes, balusters under the upper
windows, arched hoods, and the porch: two piers with leafy capitals under a curved gable with a cartouche."""
import math

from shevchenka_17_kit import (CREAM, GLASS, PIPE, PLINTH, RELIEF, SHADE, TIN, WHITE, WOOD, Wall, baluster, bars, bracket,
                               capital, dome, foliage, leaf, panel, rail, ribbon, run, spiral, stem, wire)
from shevchenka_17_top import STEP, WIDE

AXES = (8.33, 11.05, 14.25, 17.45, 20.17)
DOOR, HALF, SILL = 14.25, .8, .35                           # the middle axis of the porch, half of the door, its threshold
LANDING = .13                                               # the asphalt before the door, two steps over the path
O = -STEP
HOOD = 48.0                                                 # half of the angle of the arched hoods
EAVES = [(0, 10.5), (.05, 10.53), (.05, 10.6), (.02, 10.63), (.03, 10.8), (.3, 10.86), (.34, 10.93), (.45, 11.0), (.48, 11.05)]
STRING = [(0, 5.6), (.06, 5.64), (.06, 5.72), (.1, 5.76), (.1, 5.84), (.18, 5.9), (.18, 5.96), (0, 6.0)]
GABLE = [(1.82, 6.1), (1.5, 6.43), (1.2, 6.65), (.85, 6.85), (.58, 6.95), (.46, 7.05), (.35, 7.17), (.2, 7.26), (0, 7.3)]


def middle(m, f, end):
    """Everything between the pavilions; `end`: where the southern one begins."""
    holes = [f.hole(s, 6.99, 1.28, 2.43, back=GLASS, deep=.2) for s in AXES]
    panel(m, f, WHITE, WIDE, end, 5.8, 10.9, holes, O)
    holes = [f.hole(s, 2.36, 1.23, 2.28, back=GLASS, deep=.2) for s in AXES if s != DOOR]
    holes.append(f.hole(DOOR, SILL, 2 * HALF, 4.25, back=WOOD, deep=.3))
    panel(m, f, WHITE, WIDE, end, f.foot, 5.8, holes, O)
    for s in AXES:
        upper(m, f, s)
        if s != DOOR:
            lower(m, f, s)
    run(m, f, WHITE, WIDE, end, EAVES if m.full else [(0, 10.6), (.03, 10.8), (.48, 11.0), (.48, 11.05)], O)
    run(m, f, TIN, WIDE, end, [(.4, 11.05), (.53, 11.07), (.53, 11.18), (.5, 11.2)], O)
    for a, b in ((WIDE, DOOR - 1.7), (DOOR + 1.7, end)):
        run(m, f, WHITE, a, b, STRING if m.full else [(0, 5.6), (.15, 5.8), (.15, 5.96), (0, 6.0)], O)
        run(m, f, WHITE, a, b, [(0, 6.86), (.07, 6.89), (.07, 6.96), (0, 6.985)], O)
    for a, b in ((WIDE, DOOR - 1.6), (DOOR + 1.6, end)):
        run(m, f, WHITE, a, b, [(0, 2.16), (.05, 2.18), (.05, 2.25), (.1, 2.28), (.1, 2.33), (0, 2.35)], O)
    if m.full:
        for s in (7.35, 9.17, 10.16, 11.96, 13.3, 15.17, 16.66, 18.35, 19.37, 21.1):
            bracket(m, Shifted(f, O), s, .2, 10.58, 10.88, .28)
        for s, low in ((9.69, 2.6), (18.87, .4)):
            pipe(m, f, s, low)
    porch(m, f)


class Shifted:
    """The same wall counted from a line `by` metres before it."""

    def __init__(self, f, by):
        self.wall, self.by, self.f, self.y = f, by, f.f, f.y

    def p(self, s, y, o=0.0):
        return self.wall.p(s, y, o + self.by)

    def at(self, s, o=0.0):
        return self.wall.at(s, o + self.by)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        self.wall.block(m, mat, s0, s1, y0, y1, o0 + self.by, o1 + self.by, o0 == -.05)

    def shape(self, m, mat, outline, o, deep=0.0):
        self.wall.shape(m, mat, outline, o + self.by, deep)


def upper(m, f, s):
    """An upper window: flat pilasters, a hood in a shallow arch, balusters in a sunk panel below."""
    w = Shifted(f, O)
    low, head = 6.99, 9.42
    bars(m, w, WOOD, s, low, 1.28, head - low, (.5,), (.67,), -.07)
    if m.full:
        for k in (-1, 1):
            a, b = sorted((s + k * .04, s + k * .57))
            rail(m, w, WOOD, a, b, low + 1.335, low + 1.375, -.15, -.09)
        w.block(m, WHITE, s - .7, s + .7, low - .02, low + .03, -.1, .1)
    for k in (-1, 1):
        a, b = sorted((s + k * .64, s + k * .8))
        w.block(m, WHITE, a, b, low, head + .18, -.05, .05)
        a, b = sorted((s + k * .83, s + k * 1.07))
        w.block(m, WHITE, a, b, low, 9.74, -.05, .08)
        if m.full:
            w.block(m, WHITE, a - .02, b + .02, 9.6, 9.74, -.05, .12)
            w.block(m, RELIEF, a + .05, b - .05, 9.18, 9.52, -.05, .1)
            dome(m, w, RELIEF, (a + b) / 2, 9.67, .07, .05, .115, .02, 6)
    w.block(m, WHITE, s - .8, s + .8, head + .02, head + .18, -.05, .055)
    w.block(m, WHITE, s - 1.12, s + 1.12, 9.74, 9.84, -.05, .13)
    w.block(m, WHITE, s - 1.2, s + 1.2, 9.84, 9.92, -.05, .2)
    steps = 12 if m.full else 5
    flat = lambda r: [(s + r * math.sin(math.radians(t)), 9.92 - r * math.cos(math.radians(HOOD)) + r * math.cos(math.radians(t)))
                      for t in (HOOD - 2 * HOOD * k / steps for k in range(steps + 1))]
    ribbon(m, w, WHITE, flat(1.36), flat(1.62), .16, .2, True)
    if m.full:
        ribbon(m, w, WHITE, flat(1.53), flat(1.66), .22, .25, True)
        ribbon(m, w, WHITE, flat(1.05), flat(1.14), .06, .1)
    if m.full and s != DOOR:
        w.block(m, SHADE, s - .74, s + .74, 6.1, 6.76, -.05, .012)
        for a, b, y0, y1 in ((s - .86, s - .7, 6.02, 6.86), (s + .7, s + .86, 6.02, 6.86), (s - .7, s + .7, 6.02, 6.12),
                             (s - .7, s + .7, 6.74, 6.86)):
            w.block(m, WHITE, a, b, y0, y1, -.05, .09)
        for k in range(6):
            baluster(m, w, s - .58 + .232 * k, .02, 6.12, 6.741, .105, True)


def lower(m, f, s):
    """A ground-floor window: a two-step frame, a keystone, iron bars, a raised panel under the sill."""
    w = Shifted(f, O)
    low, head = 2.36, 4.64
    bars(m, w, WOOD, s, low, 1.23, head - low, (.5,), (.72,), -.07)
    for k in (-1, 1):
        a, b = sorted((s + k * .63, s + k * .95))
        w.block(m, WHITE, a, b, 2.35, head + .3, -.05, .04)
    w.block(m, WHITE, s - .63, s + .63, head + .02, head + .3, -.05, .04)
    w.shape(m, WHITE, [(s - .13, 4.68), (s + .13, 4.68), (s + .2, 5.2), (s - .2, 5.2)], .12, .15)
    if not m.full:
        return
    for a, b, y0, y1 in ((s - .97, s - .86, 2.35, head + .34), (s + .86, s + .97, 2.35, head + .34),
                         (s - .86, s + .86, head + .24, head + .34)):
        w.block(m, WHITE, a, b, y0, y1, -.05, .075)
    for a, b, y0, y1 in ((s - .56, s + .56, 1.74, 1.78), (s - .56, s + .56, 2.02, 2.06), (s - .56, s - .52, 1.78, 2.02),
                         (s + .52, s + .56, 1.78, 2.02)):
        w.block(m, WHITE, a, b, y0, y1, -.05, .03)
    if s < DOOR:
        for k in range(8):
            wire(m, w, WHITE, [(s - .5 + k / 7, low + .06), (s - .5 + k / 7, head - .06)], -.17, .02, 'front')
        return
    for k in range(9):                                     # slanting bars in the southern windows
        for a, b in ((-.54, -.04), (.04, .54)):
            y = low + .12 + .24 * k
            wire(m, w, WHITE, [(s + a, y), (s + b, min(y + .36, head - .05))], -.17, .018, 'front')


def pipe(m, f, s, low):
    """A brown rainwater pipe with its funnel under the eaves."""
    points = [(s, low, O + .16), (s, 10.2, O + .16), (s, 10.75, O + .5), (s, 11.0, O + .55)]
    for a, b in zip(points, points[1:]):
        m.beam(PIPE, f.p(*a), f.p(*b), .11)
    f.block(m, PIPE, s - .11, s + .11, 10.94, 11.15, O + .43, O + .66)
    for y in (3.2, 5.1, 7.2, 9.2):
        f.block(m, PIPE, s - .08, s + .08, y, y + .05, O, O + .23)


def porch(m, f):
    """Two piers 1.15 m before the wall, an architrave, the gable; the carved door behind them over two low steps."""
    out = O + 1.15
    for k in (-1, 1):
        s = DOOR + k * 1.3
        f.block(m, PLINTH, s - .4, s + .4, f.foot, 1.5, O - .05, out + .05)
        f.block(m, WHITE, s - .4, s + .4, 1.5, 1.62, O - .05, out + .04)
        f.block(m, WHITE, s - .35, s + .35, 1.62, 4.1, O - .05, out)
        if m.full:
            for a, b, y0, y1 in ((-.27, -.22, 1.9, 3.3), (.22, .27, 1.9, 3.3), (-.22, .22, 1.9, 1.95), (-.22, .22, 3.25, 3.3)):
                f.block(m, WHITE, s + a, s + b, y0, y1, out - .05, out + .03)
        capital(m, f, s, O - .05, out + .04, 4.12, 4.74, .86)
        if m.full:                                         # its four faces: the front, both sides
            foliage(m, f, s, .43, 4.14, 4.66, out)
            for side, a, b in ((1, out, O), (-1, O, out)):
                w = Wall(f.at(s + side * .335, a), f.at(s + side * .335, b), f.y, f.foot)
                foliage(m, w, w.length - .43 if side < 0 else .43, .4, 4.14, 4.66, 0, True)
        # The grey plinth goes on between the pier and the frame of the door.
        f.block(m, PLINTH, *sorted((DOOR + k * .77, DOOR + k * .92)), f.foot, 1.5, O - .17, O + .06)
    f.block(m, WHITE, DOOR - 1.7, DOOR + 1.7, 4.74, 5.2, O - .05, out + .02)
    f.block(m, WHITE, DOOR - 1.72, DOOR + 1.72, 5.2, 5.28, O - .05, out + .06)
    f.block(m, WHITE, DOOR - 1.7, DOOR + 1.7, 5.28, 5.7, O - .05, out + .02)
    for y0, y1, half, o in ((5.7, 5.8, 1.76, .1), (5.8, 5.93, 1.82, .2), (5.93, 6.08, 1.9, .3)):
        f.block(m, WHITE, DOOR - half, DOOR + half, y0, y1, O - .05, out + o)
    gable(m, f, out)
    door(m, f)
    for o, y in ((out + .1, SILL), (out + .45, SILL - .11)):
        f.block(m, PLINTH, DOOR - .89, DOOR + .89, f.foot, y + .005, O - .28 if y == SILL else out + .1, o)
    m.deck(.85, (*f.at(DOOR, out + .75), f.y + LANDING), (*f.at(DOOR, out + .1), f.y + SILL), (*f.at(DOOR, O + .1), f.y + SILL))


def gable(m, f, out):
    """The curved gable: a tin skin, a moulded rim, a cartouche between palm leaves."""
    full = [(DOOR + s, y) for s, y in GABLE] + [(DOOR - s, y) for s, y in GABLE[-2::-1]]
    d, n = f.f.d, f.f.out
    inner = [(DOOR + (s - DOOR) * .84, 6.08 + (y - 6.08) * .78) for s, y in full]
    f.shape(m, SHADE, [(DOOR - 1.7, 6.08), (DOOR + 1.7, 6.08)] + full[1:-1], out - .02, STEP - .27)
    ribbon(m, f, WHITE, inner, full, out + .2, .24)
    if m.full:
        near = [(DOOR + (s - DOOR) * .93, 6.08 + (y - 6.08) * .9) for s, y in full]
        ribbon(m, f, WHITE, near, full, out + .28, .1)
    top = [(s + (s - DOOR) * .012, y + .03) for s, y in full]
    for (a, y0), (b, y1) in zip(top, top[1:]):
        m.face(TIN, [f.p(a, y0, out + .32), f.p(b, y1, out + .32), f.p(b, y1, O), f.p(a, y0, O)], (0, 1, 0))
    for (a, y0), (b, y1), (e, y2), (g, y3) in zip(top, top[1:], full, full[1:]):   # its front edge and the drip under it
        m.face(TIN, [f.p(a, y0, out + .32), f.p(b, y1, out + .32), f.p(g, y3, out + .32), f.p(e, y2, out + .32)], n)
        m.face(TIN, [f.p(e, y2, out + .32), f.p(g, y3, out + .32), f.p(g, y3, out + .2), f.p(e, y2, out + .2)], (0, -1, 0))
    for (a, y0), (e, y2) in ((top[0], full[0]), (top[-1], full[-1])):
        side = 1 if a > DOOR else -1
        m.face(TIN, [f.p(a, y0, out + .32), f.p(a, y0, O), f.p(e, y2, O), f.p(e, y2, out + .32)], (d[0] * side, -.3, d[1] * side))
    dome(m, f, WHITE, DOOR, 6.5, .15, .22, out + .04, .13, 12 if m.full else 6)
    if not m.full:
        return
    dome(m, f, RELIEF, DOOR, 6.5, .24, .34, out - .03, .1, 12)
    for k in (-1, 1):
        for y, r, start in ((6.8, .1, 200), (6.55, .13, 100), (6.26, .11, 60)):
            stem(m, f, spiral(DOOR + k * .27, y, r, k, start), out + .03, .05)
        for angle, long, s in ((6, 1.05, .28), (17, .85, .28), (30, .62, .3), (8, .5, .9)):
            leaf(m, f, DOOR + k * s, 6.17, 90 - k * (90 - angle), long, .15, out - .01, rise=.1)
    for angle in (55, 90, 125):
        leaf(m, f, DOOR, 6.78, angle, .26, .14, out, rise=.1)


def door(m, f):
    """Two carved leaves with small panes under a tall light."""
    o = O - .3
    if not m.full:
        f.block(m, GLASS, DOOR - .7, DOOR + .7, 3.7, 4.5, O - .1, O + .05)
        return
    b = lambda mat, s0, s1, y0, y1, d: f.block(m, mat, DOOR + s0, DOOR + s1, y0, y1, o - .03, o + d)
    b(GLASS, -.7, .7, 3.75, 4.5, .04)
    for s0, s1, y0, y1, d in ((-.8, -.7, SILL, 4.6, .12), (.7, .8, SILL, 4.6, .12),
                              (-.7, .7, 4.5, 4.6, .12), (-.7, .7, 3.5, 3.62, .16),
                              (-.7, .7, 3.62, 3.75, .22), (-.05, .05, SILL + .02, 3.5, .14), (-.035, .035, 3.75, 4.5, .08),
                              (-.7, -.05, 3.2, 3.5, .06), (.05, .7, 3.2, 3.5, .06)):
        b(WOOD, s0, s1, y0, y1, d)
    for k in range(12):
        b(WOOD, -.66 + .115 * k, -.6 + .115 * k, 3.44, 3.5, .15)
    for k in (-1, 1):
        a = .375 * k
        b(GLASS, a - .25, a + .25, 1.95, 3.1, .02)
        for s0, s1, y0, y1 in ((a - .3, a - .24, 1.9, 3.15), (a + .24, a + .3, 1.9, 3.15), (a - .24, a + .24, 1.9, 1.96),
                               (a - .24, a + .24, 3.09, 3.15), (a - .09, a - .07, 1.96, 3.09), (a + .07, a + .09, 1.96, 3.09),
                               (a - .24, a + .24, 2.66, 2.69), (a - .24, a + .24, 2.3, 2.33)):
            b(WOOD, s0, s1, y0, y1, .07)
        b(WOOD, a - .24, a + .24, .55, 1.65, .05)
        b(WOOD, a - .17, a + .17, .65, 1.55, .08)
        leaf(m, f, DOOR + a, 3.35, 0, .28, .12, o + .06, WOOD)
        leaf(m, f, DOOR + a, 3.35, 180, .28, .12, o + .06, WOOD)
    m.beam(CREAM, f.p(DOOR + .1, 1.75, o + .16), f.p(DOOR + .1, 1.95, o + .16), .03)
