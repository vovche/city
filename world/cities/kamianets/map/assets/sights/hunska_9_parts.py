"""Relief of the building on Hunska street 9: windows with their frames and grilles, fluted pilasters, slabs with openings.

A wall is a shevchenka_17_kit.Wall: `s` metres from its left end, heights over the common zero, `o` metres outwards.
"""
import math

from shevchenka_17_kit import arc, dome, leaf, rail, run, spiral, wire
from sight_kit import DOWN, UP

YELLOW, TERRA, WHITE = 'plaster_worn__dfae60', 'plaster_worn__c07d6b', 'plaster_worn__e6e5e2'
PLINTH, RED, TIN = 'stone_plinth__c8c3b0', 'plaster_worn__ad5f50', 'roof_tin__85898b'
GLASS, BLIND, PVC, IRON = 'glass__2c343a', 'glass__7f8b88', 'plain__eeeeec', 'metal_painted__1f2125'
CAP, LOW = .43, .8                                          # height of a capital; the strip of wall with the yellow panels


def slab(m, w, mat, s0, s1, y0, y1, o, deep, holes=(), edge=None, lid=True):
    """A plate whose front stands `o` metres out, its rims `deep` metres wide; openings go through the front."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, w.at(s0, o), w.at(s1, o), w.y + y0, w.y + y1, holes, edge=edge)
    d = w.f.d
    for s, k in ((s0, -1), (s1, 1)):
        m.face(mat, [w.p(s, y0, o - deep), w.p(s, y0, o), w.p(s, y1, o), w.p(s, y1, o - deep)], (d[0] * k, 0, d[1] * k))
    for y, out in ((y0, DOWN), (y1, UP)) if lid else ():
        m.face(mat, [w.p(s0, y, o - deep), w.p(s1, y, o - deep), w.p(s1, y, o), w.p(s0, y, o)], out)


def frame(m, w, s0, s1, y0, y1, o, closed=False):
    """The stepped white frame round an opening: a flat band and a lip along its outer edge."""
    if not m.full:
        for a, b, c, d in ((s0 - .15, s0, y0, y1 + .15), (s1, s1 + .15, y0, y1 + .15), (s0, s1, y1, y1 + .15)):
            m.face(WHITE, [w.p(a, c, o + .06), w.p(b, c, o + .06), w.p(b, d, o + .06), w.p(a, d, o + .06)], w.f.out)
        return
    for near, far, out in ((0, .1, .04), (.1, .15, .075)):
        foot = y0 - far if closed else y0
        rail(m, w, WHITE, s0 - far, s0 - near, foot, y1 + far, o, o + out)
        rail(m, w, WHITE, s1 + near, s1 + far, foot, y1 + far, o, o + out)
        rail(m, w, WHITE, s0 - near, s1 + near, y1 + near, y1 + far, o, o + out)
        if closed:
            rail(m, w, WHITE, s0 - near, s1 + near, y0 - far, y0 - near, o, o + out)


def sash(m, w, s0, s1, y0, y1, o, level=.74, deep=.3):
    """Plastic frame with a light over one leaf, sunk behind the plane of the wall."""
    if not m.full:
        y = y0 + (y1 - y0) * level
        m.face(PVC, [w.p(s0, y - .05, o + .07), w.p(s1, y - .05, o + .07), w.p(s1, y + .05, o + .07), w.p(s0, y + .05, o + .07)],
               w.f.out)
        return
    back, front = o - deep + .01, o - deep + .07
    for a, b, c, d in ((s0, s0 + .08, y0, y1), (s1 - .08, s1, y0, y1), (s0 + .08, s1 - .08, y0, y0 + .08),
                       (s0 + .08, s1 - .08, y1 - .08, y1)):
        rail(m, w, PVC, a, b, c, d, back, front)
    if level:
        y = y0 + (y1 - y0) * level
        rail(m, w, PVC, s0 + .08, s1 - .08, y - .06, y + .06, back, front + .015)
        rail(m, w, PVC, s1 - .15, s1 - .08, y0 + .08, y - .06, back, front + .015)


def sill(m, w, s0, s1, y, out, o):
    """A moulded shelf under a window."""
    if m.full:
        run(m, w, WHITE, s0, s1, [(0, y - out * .8), (out * .5, y - out * .6), (out * .6, y - out * .3), (out, y - out * .2),
                                  (out, y), (0, y + .012)], o)


def window(m, w, s, y0, y1, o=0.0, wide=1.12, grille=False, glass=GLASS, shelf=.2, level=.74, deep=.3):
    """A whole window; returns its opening. `shelf`: how far the sill stands out, 0 for a frame on all four sides;
    `deep`: how far the glass lies behind the wall."""
    s0, s1 = s - wide / 2, s + wide / 2
    frame(m, w, s0, s1, y0, y1, o, not shelf)
    sash(m, w, s0, s1, y0, y1, o, level, deep)
    if shelf:
        sill(m, w, s0 - .28, s1 + .28, y0, shelf, o)
    if grille and m.full:
        lattice(m, w, s0 + .03, s1 - .03, y0 + .05, y1 - .06, o - .06)
    return w.hole(s, y0, wide, y1 - y0, back=glass, deep=deep)


def lattice(m, w, s0, s1, y0, y1, o):
    """The wrought grille of the ground floor: five bars, points above and below, rings and half rings."""
    c, wide = (s0 + s1) / 2, s1 - s0
    line = lambda pts, t=.014: wire(m, w, IRON, pts, o, t, True)
    line([(s0, y0), (s1, y0), (s1, y1), (s0, y1), (s0, y0)], .022)
    for k in (-1, 1):
        mid = c + k * wide * .23
        line([(mid, y0), (mid, y1)])
        for turn in (-1, 1):
            a = mid + turn * wide * .13
            line([(mid, y0), (a, y0 + .16), (a, y1 - .16), (mid, y1)])
        line(arc(mid, y0 + (y1 - y0) * .5, .13, .13, 0, 360, 10))
        for t in (.22, .78):
            line(arc(s0 if k < 0 else s1, y0 + (y1 - y0) * t, .13, .15, 90 if k < 0 else -90, 180, 6))
    for t in (.24, .76):
        line(arc(c, y0 + (y1 - y0) * t, .055, .055, 0, 360, 8))


def pilaster(m, w, s0, s1, y0, y1, o=0.0, side=0):
    """A fluted pilaster with a leafy scrolled capital. `side`: -1 or 1 when it also covers that corner of the house."""
    a, b = s0 - .1 * (side < 0), s1 + .1 * (side > 0)
    back = o - .24 if side else o - .02
    if not m.full:
        w.block(m, WHITE, a, b, y0, y1, back, o + .1)
        return
    w.block(m, WHITE, a, b, y0, y1 - .02, back, o + .075)
    top, step = y1 - CAP, (b - a) / 13
    for k in range(7):
        rail(m, w, WHITE, a + step * 2 * k, a + step * (2 * k + 1), y0 + .001, top, o + .07, o + .105)
    w.block(m, WHITE, a - .04, b + .04, top - .05, top + .02, back - .02, o + .12)
    w.block(m, WHITE, a - .05, b + .05, y1 - .11, y1, back - .03, o + .15)
    carving(m, w, (a + b) / 2, (b - a) / 2 + .05, top + .02, y1 - .11, o + .08)


def carving(m, w, s, half, y0, y1, o):
    """Leaves under a row of beads between two big volutes."""
    r, count = min(.105, half * .5), max(2, round(half * 13))
    for row, (low, high) in enumerate(((0, .2), (.1, .17))):
        for k in range(count - row):
            leaf(m, w, s + (2 * (k + .5 + row / 2) / count - 1) * half * .9, y0 + low, 90, high, .1, o + .015 * row, WHITE, .05)
    for side in (-1, 1):
        c, y = s + side * (half - r * .55), y1 - r
        wire(m, w, WHITE, spiral(c, y, r, side, 90, 1.5, 12), o + .055, .035)
        dome(m, w, WHITE, c, y, r * .85, r * .85, o + .02, .03, 8)
        dome(m, w, WHITE, c, y, .03, .03, o + .05, .035, 6)
    for k in range(count - 2 if half > .2 else 0):
        dome(m, w, WHITE, s + (k - (count - 3) / 2) * .075, y1 - .06, .03, .045, o + .03, .035, 6)


def flank_capital(m, w, s, y1):
    """The narrow side of the capital on a corner of the house."""
    if m.full:
        carving(m, w, s, .17, y1 - CAP + .02, y1 - .11, .1)


def crest(m, w, line, o, deep, layers):
    """Covers the upper edge `line` [(s, y), ...] of an attic: `layers` of (material, thickness, how far it stands out)."""
    base = 0.0
    for mat, thick, out in layers:
        low, high = [(s, y + base) for s, y in line], [(s, y + base + thick) for s, y in line]
        low[0], high[0] = ((q[0][0] - out, q[0][1]) for q in (low, high))
        low[-1], high[-1] = ((q[-1][0] + out, q[-1][1]) for q in (low, high))
        front, back, n, d = o + out, o - deep - out, w.f.out, w.f.d
        for (p, q, r, t) in zip(low, low[1:], high[1:], high):
            m.face(mat, [w.p(*c, front) for c in (p, q, r, t)], n)
            m.face(mat, [w.p(*c, back) for c in (p, q, r, t)], tuple(-k for k in n))
            up = (d[0] * (p[1] - q[1]), q[0] - p[0], d[1] * (p[1] - q[1]))
            m.face(mat, [w.p(*t, front), w.p(*r, front), w.p(*r, back), w.p(*t, back)], up)
            m.face(mat, [w.p(*p, front), w.p(*q, front), w.p(*q, back), w.p(*p, back)], tuple(-k for k in up))
        for p, q, k in ((low[0], high[0], -1), (low[-1], high[-1], 1)):
            m.face(mat, [w.p(*p, front), w.p(*q, front), w.p(*q, back), w.p(*p, back)], (d[0] * k, 0, d[1] * k))
        base += thick


def ornament(m, w, s, y0, y1, o):
    """White scrolls on the red field of the middle attic: a stem with three pairs of curls and a trefoil at its foot."""
    k = y1 - y0
    line = lambda pts, t=.065: wire(m, w, WHITE, pts, o, t)
    curl = lambda x, y, r, side, start: [(x + side * r * (1 - .1 * i) * math.cos(math.radians(start - 45 * i)),
                                          y + r * (1 - .1 * i) * math.sin(math.radians(start - 45 * i))) for i in range(8)]
    line([(s, y0 - .1), (s, y1 - .12)])
    for side in (-1, 1):
        for y, r in ((.82, .13), (.48, .13), (.14, .11)):
            x, top = s + side * .2, y0 + k * y
            line([(s, top - .26), (s + side * .1, top - .14), *curl(x, top, r, side, 190)], .062)
            leaf(m, w, s + side * .05, top - .2, 90 - side * 62, .24, .09, o, WHITE, .05)
        line([(s, y0 + k * .66), (s + side * .1, y0 + k * .76), (s + side * .05, y0 + k * .84)], .045)
        line([(s, y0 - .02), (s + side * .1, y0 - .06), (s + side * .13, y0 + .03)], .05)
