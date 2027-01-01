"""The cut corner of the house at Lesi Ukrainky street 34: street door, blank shop board, forged balcony, the brick attic."""
import math

from lesi_34_parts import (BLUE, BRICK, FOOT, GLASS, IRON, PAINT, PLINTH, PVC, RAISED, STONE, TILE, UPPER, WHITE, YELLOW,
                           ZINC, Wall, bars, diamond, fan, leaves, rim)
from sight_kit import Hole, shade

BOARD, GRILLE, STEP = 'plain__ddd3bd', 'plain__d3d6d6', 'stone_plinth__4e5153'
DOOR = (.71, -.45, 2.78)                                    # half width, threshold, top
BACK = -.35                                                 # the rear face of the attic


def corner(m, f, grade):
    """The face of the cut; `s` runs from its left end, the middle is the axis of everything."""
    c, (half, low, high) = f.length / 2, DOOR
    f.panel(m, PAINT, 0, f.length, FOOT, 4.0, [f.hole(c - half, c + half, low, high, GLASS, .3)])
    f.panel(m, BRICK, 0, f.length, 4.0, 8.9, [f.hole(c - .66, c + .66, 4.16, 7.0, GLASS, .28)] if m.full
            else [f.hole(c - .66, c + .66, 4.16, 7.0)])
    for a, b in ((-.025, c - half + .02), (c + half - .02, f.length + .025)):
        f.block(m, STONE, a, b, FOOT, -.07, -.05, .06)
        f.block(m, PLINTH, a, b, -.07, -.01, -.05, .075)
    street_door(m, f, c)
    board(m, f, c)
    fan(m, f, c, .66, 7.02, count=17)
    if m.full:
        leaves(m, f, c, .66, 4.16, 7.0, 6.34)
        for k in (-1, 1):
            for y in (7.62, 6.46, 6.06):
                diamond(m, f, c + 1.04 * k, y, .11, .005)
            f.block(m, RAISED, c + 1.04 * k - .08, c + 1.04 * k + .08, 6.2, 6.32, -.05, .02)
    balcony(m, f, c, 1.38, .78)
    foot = min(grade(*f.at(s, 1.0)) for s in (0, c, f.length)) - f.y - .5
    f.block(m, STEP, c - .95, c + .95, foot, -.45, -.05, .5)
    f.block(m, STEP, c - 1.25, c + 1.25, foot, -.55, -.05, .95)
    f.block(m, STEP, c - half, c + half, -.52, -.42, -.25, .02)
    street = grade(*f.at(c, 1.3)) + .02
    m.deck(.95, (*f.at(c, 1.3), street), (*f.at(c, .55), f.y - .45), (*f.at(c, .05), f.y - .45))


def street_door(m, f, c):
    """Two white leaves behind a grille of bars with half circles, a transom with a grille of its own."""
    half, low, high = DOOR
    if not m.full:
        f.block(m, GRILLE, c - half, c + half, low, 1.95, -.05, .05)
        return
    bars(m, f, PVC, rim(c - half, c + half, low, high, .08), -.28, -.1)
    bars(m, f, PVC, ((c - half + .08, c + half - .08, 1.93, 2.05),), -.28, -.09)
    a, b = half - .08, 1.93
    for x in (-.4, -.2, 0, .2, .4):
        f.block(m, PVC, c + x - .012, c + x + .012, 2.05, 2.7, -.2, -.17)
    ring = [(-.3, 2.23), (.3, 2.23), (.42, 2.31), (.42, 2.44), (.3, 2.52), (-.3, 2.52), (-.42, 2.44), (-.42, 2.31), (-.3, 2.23)]
    f.tube(m, PVC, [(c + s, y, -.185) for s, y in ring], .028)
    for k in (-1, 1):
        f.tube(m, PVC, [(c + k * (a - .17 * math.sin(math.pi * q / 6)), 2.375 + .15 * math.cos(math.pi * q / 6), -.185)
                        for q in range(7)], .026)
        inner, outer = c + k * .012, c + k * a
        s0, s1 = sorted((inner, outer))
        f.block(m, GRILLE, s0, s1, low + .08, b, -.28, -.2)
        bars(m, f, PVC, rim(s0, s1, low + .08, b, .05), -.21, -.15)
        for q in (1, 2, 3):
            s = s0 + (s1 - s0) * q / 4
            f.block(m, PVC, s - .011, s + .011, low + .13, b - .05, -.21, -.17)
        for y in (-.02, .12, .42, .56, 1.0, 1.14, 1.5, 1.64):
            f.block(m, PVC, s0 + .05, s1 - .05, y - .011, y + .011, -.21, -.165)
        for s, turn in ((s0 + .05, 1), (s1 - .05, -1)):
            f.tube(m, PVC, [(s + turn * .15 * math.sin(math.pi * q / 6), .78 + .15 * math.cos(math.pi * q / 6), -.165)
                            for q in range(7)], .026)
    f.block(m, IRON, c + .03, c + .06, .62, .86, -.16, -.1)


def board(m, f, c):
    """The boarded panel over the door, blank here, and the tiled box that carries the balcony."""
    f.block(m, BOARD, c - 1.41, c + 1.41, 2.82, 3.76, -.05, .14)
    f.block(m, PVC, c - 1.34, c + 1.34, 3.74, 3.96, .05, .74)
    if not m.full:
        return
    bars(m, f, PVC, rim(c - 1.42, c + 1.42, 2.8, 3.75, .06), .1, .165)
    for k in range(1, 18):
        s = c - 1.35 + 2.7 * k / 18
        f.block(m, shade(BOARD, .82), s - .006, s + .006, 2.86, 3.7, .13, .146)
        f.block(m, shade(PVC, .8), s - .005, s + .005, 3.75, 3.95, .73, .746)


# --- balcony ---
def balcony(m, f, c, half, out):
    """A thin dark slab and a forged railing: pot-bellied corner posts, scrolls, a half-round middle with rays."""
    f.block(m, 'stone_plinth__4a4845', c - half, c + half, 3.965, 4.14, -.05, out)
    o = out - .06
    if not m.full:
        for a, b in ((c - half, c - .5), (c + .5, c + half)):
            for y in (4.3, 4.9):
                f.tube(m, IRON, [(a, y, o), (b, y, o)], .07)
        f.tube(m, IRON, [(c - .5, 4.14, o), (c - .45, 4.8, o), (c, 5.06, o), (c + .45, 4.8, o), (c + .5, 4.14, o)], .07)
        return
    for k in (-1, 1):
        belly = [(half - .12, 4.14, 0), (half + .02, 4.36, .1), (half + .05, 4.55, .12), (half - .03, 4.76, .04),
                 (half - .11, 4.92, -.03), (half - .1, 5.08, 0)]
        f.tube(m, IRON, [(c + k * s, y, o + q) for s, y, q in belly], .045)
        f.tube(m, IRON, [(c + k * (half - .1), y, q) for y, q in ((4.92, o - .03), (4.92, 0))], .03)
        f.tube(m, IRON, [(c + k * (half - .1), y, q) for y, q in ((4.2, o - .03), (4.2, 0))], .03)
        for q in range(1, 5):
            side = (o - .03) * q / 5
            f.tube(m, IRON, [(c + k * (half - .1), 4.14, side), (c + k * (half + .04), 4.5, side),
                             (c + k * (half - .1), 4.92, side)], .02)
        panel(m, f, c, k, half, o)
    middle(m, f, c, o)


def closed_balcony(m, f, c, half, out):
    """guess: a plain railing backed by dark sheets; the photographs show no more than its closed mass."""
    f.block(m, 'stone_plinth__4a4845', c - half, c + half, 3.965, 4.14, -.05, out)
    a, b, o, sheet = c - half + .05, c + half - .05, out - .1, shade(IRON, .8)
    f.block(m, sheet, a, b, 4.13, 4.98, o - .03, o)
    for s in (a, b - .03):
        f.block(m, sheet, s, s + .03, 4.13, 4.98, -.03, o - .031)
    f.block(m, IRON, a - .03, b + .03, 4.97, 5.03, o - .06, o + .05)
    for s in (a - .03, b - .03):
        f.block(m, IRON, s, s + .06, 4.971, 5.029, -.03, o - .06)
    if not m.full:
        return
    count = 26
    for k in range(count + 1):
        s, wide = a + .015 + (b - a - .03) * k / count, .025 if k % 13 == 0 else .011
        f.block(m, IRON, s - wide, s + wide, 4.13, 4.98, o - .01, o + .03)
    f.block(m, IRON, a, b, 4.24, 4.28, o - .01, o + .022)
    for s, side in ((a, -1), (b, 1)):
        for k in range(6):
            q = .06 + (o - .12) * k / 6
            f.block(m, IRON, *sorted((s - side * .01, s + side * .02)), 4.13, 4.98, q, q + .022)


def circle_of(c, y, r, o, a0=0.0, a1=360.0, count=10, end=1.0):
    """Points of an arc or, with `end` below 1, of a scroll that narrows."""
    turn = [math.radians(a0 + (a1 - a0) * k / count) for k in range(count + 1)]
    return [(c + r * (1 + (end - 1) * k / count) * math.cos(a), y + r * (1 + (end - 1) * k / count) * math.sin(a), o)
            for k, a in enumerate(turn)]


def panel(m, f, c, k, half, o):
    """The scrollwork between the middle and a corner post."""
    a, b = .56, half - .1
    mid = c + k * (a + b) / 2
    for y in (4.2, 4.62):
        f.tube(m, IRON, [(c + k * a, y, o), (c + k * b, y, o)], .022)
    f.tube(m, IRON, [(c + k * a, 4.14, o), (c + k * a, 4.84, o)], .028)
    f.tube(m, IRON, circle_of(mid, 4.89, .1, o), .024)
    for q in range(3):
        d = math.radians(60 * q)
        x, y = .06 * math.cos(d), .06 * math.sin(d)
        f.tube(m, IRON, [(mid - x, 4.89 - y, o), (mid + x, 4.89 + y, o)], .025)
    f.tube(m, IRON, [(mid, 4.14, o), (mid, 4.79, o)], .025)
    for side in (-1, 1):
        for y, start, turn in ((4.72, 100, 430), (4.52, 260, -430), (4.3, 100, 430)):
            points = circle_of(0, y, .095, o, start, start + turn, 9, .3)
            f.tube(m, IRON, [(mid + side * (.12 + s), h, q) for s, h, q in points], .02)
        f.tube(m, IRON, [(mid, 4.6, o), (mid + side * .14, 4.8, o), (mid + side * (b - a) / 2, 4.84, o)], .022)


def middle(m, f, c, o):
    """The half-round middle: a broad arch, rays and a rosette."""
    arch = [(c + .47 * math.cos(math.pi * k / 10), 4.6 + .47 * math.sin(math.pi * k / 10)) for k in range(11)]
    f.tube(m, IRON, [(c + .5, 4.14, o), *((s, y, o) for s, y in arch), (c - .5, 4.14, o)], .05)
    f.tube(m, IRON, circle_of(c, 4.93, .08, o, count=8), .024)
    f.tube(m, IRON, [(c - .5, 4.2, o), (c + .5, 4.2, o)], .022)
    f.tube(m, IRON, [(c, 4.14, o), (c, 4.85, o)], .028)
    for k in (-1, 1):
        f.tube(m, IRON, [(c, 4.62, o), (c + k * .24, 4.6, o), (c + k * .47, 4.5, o)], .022)
        f.tube(m, IRON, [(c + k * .47, 4.14, o), (c + k * .27, 4.42, o), (c + k * .24, 4.6, o)], .022)
        f.tube(m, IRON, [(c + k * .11, 4.14, o), (c + k * .11, 4.61, o)], .02)
        f.tube(m, IRON, [(c + k * .24, 4.14, o), (c + k * .24, 4.4, o)], .02)
        f.tube(m, IRON, [(c, 4.7, o), (c + k * .3, 4.93, o)], .02)


# --- attic ---
def crown(f):
    """The rounded top over the cut: level shoulders, a hollow, a flat arch."""
    c = f.length / 2
    right = [(c, 10.86), (1.22, 10.86), (1.02, 10.92), (.78, 11.04), (.5, 11.14), (.25, 11.2)]
    return [(c + s, y) for s, y in right] + [(c, 11.215)] + [(c - s, y) for s, y in reversed(right)]


def niches(m, f, c):
    """Glazed tiles in sunk niches: a yellow field with a dark blue pattern in the middle, smaller ones beside it."""
    hole = lambda s, half, top, back, rise=0.0: Hole(s, f.y + 9.98, 2 * half, top - 9.98, arch=rise, back=back, deep=.09)
    field = shade(PAINT, 1.05) if m.full else YELLOW
    tiles = [hole(c, .24, 10.7, field, .24), hole(c - .73, .13, 10.55, shade(YELLOW, .72), .13),
             hole(c + .73, .13, 10.55, YELLOW, .13)]
    tiles += [hole(c + k * 1.04, .06, 10.46, YELLOW) for k in (-1, 1)]
    if not m.full:
        return tiles[:1]
    f.block(m, YELLOW, c - .206, c + .206, 9.985, 10.62, -.1, -.06)
    for a, b, y0, y1 in ((-.2, -.15, 10.04, 10.44), (.15, .2, 10.04, 10.44), (-.15, -.1, 10.33, 10.49), (.1, .15, 10.33, 10.49),
                         (-.1, -.05, 10.27, 10.38), (.05, .1, 10.27, 10.38), (-.05, .05, 10.22, 10.32)):
        f.block(m, BLUE, c + a, c + b, y0, y1, -.07, -.05)
    f.block(m, BLUE, c - .78, c - .68, 10.18, 10.5, -.1, -.07)
    for s, r, y in ((c, .24, 10.46), (c - .73, .13, 10.42), (c + .73, .13, 10.42)):
        ends = [(math.cos(math.pi * q / 8), math.sin(math.pi * q / 8)) for q in range(9)]
        for (a, b), (d, e) in zip(ends, ends[1:]):
            low, high = r + .01, r + .09
            f.shape(m, RAISED, [(s + low * a, y + low * b), (s + high * a, y + high * b), (s + high * d, y + high * e),
                                (s + low * d, y + low * e)], .035, .05)
    for s, wide in ((.41, .04), (1.3, .075)):
        for k in (-1, 1):
            for q in range(6):
                x, y = c + k * s, 9.98 + .085 * q
                f.block(m, YELLOW if q % 2 else TILE, x - wide, x + wide, y, y + .07, -.03, .02)
    return tiles


def attic(m, east, cut, north, wing_e, wing_n, mitre):
    """A brick parapet round the corner: level wings on both sides, a taller rounded piece with tiles over the cut."""
    front = Wall(cut.at(-.035, .08), cut.at(cut.length + .035, .08), cut.y)
    c = front.length / 2
    front.panel(m, RAISED, 0, front.length, 9.78, 10.75, niches(m, front, c))
    cut.panel(m, BRICK, 0, cut.length, 8.8, 9.8)
    shell(m, front)
    for f, s0, s1 in ((east, east.length - wing_e, east.length), (north, 0, wing_n)):
        f.block(m, BRICK, s0, s1, 8.8, 10.08, BACK, 0)
        f.block(m, WHITE, s0 - .03 * (s0 > 0), s1 + .03 * (s0 == 0), 10.045, 10.085, -.05, .14)
        f.block(m, ZINC, s0 - .16 * (s0 > 0), s1 + .16 * (s0 == 0), 10.08, 10.12, BACK, .2)
    for f, s0, s1, ends in ((east, east.length - wing_e, east.length, (0, mitre)), (cut, 0, cut.length, (mitre, mitre)),
                            (north, 0, wing_n, (mitre, 0))):
        f.moulding(m, RAISED, [(0, 8.8), (.06, 8.801), (.06, 9.08), (0, 9.14)], s0, s1, ends)
        rise = -.08 if f is cut else 0
        f.moulding(m, RAISED, [(0, 9.68), (.05, 9.681), (.05, 9.77), (.1, 9.771), (.1, 9.87 + rise), (0, 9.89 + rise)],
                   s0, s1, ends)
        if f is cut:                                        # single tiles between groups of three
            for d in (-1.24, -.85, -.605, -.36, 0, .36, .605, .85, 1.24):
                diamond(m, f, s1 / 2 + d, 9.42, .11, .005, TILE if d else shade(TILE, .85))
            continue
        count = round((s1 - s0) / .245)
        for k in range(count):
            if k % 4 != 3:
                diamond(m, f, s0 + (s1 - s0) * (k + .5) / count, 9.42, .11, .005, shade(TILE, .93))


def shell(m, f):
    """The rounded top, the ends and the back of the tall piece and its metal cap."""
    deep, points = -.43, crown(f)
    f.shape(m, RAISED, [(0, 10.75), (f.length, 10.75), *points], 0, -deep)
    f.block(m, shade(BRICK, .92), 0, f.length, 8.9, 10.74, deep, -.12)
    for s, sign in ((0, -1), (f.length, 1)):
        m.face(RAISED, [f.p(s, 9.78, 0), f.p(s, 9.78, -.12), f.p(s, 10.75, -.12), f.p(s, 10.75, 0)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    for p, q in zip(points, points[1:]):
        cap(m, f, p, q, deep)


def cap(m, f, p, q, deep):
    """One bent strip of the metal cap."""
    (a, y0), (b, y1) = p, q
    row = lambda o, up: (f.p(a, y0 + up, o), f.p(b, y1 + up, o))
    n = f.f.out
    faces = ((row(.06, .035), row(deep - .04, .035), (0, 1, 0)), (row(.06, -.01), row(deep - .04, -.01), (0, -1, 0)),
             (row(.06, -.01), row(.06, .035), n), (row(deep - .04, -.01), row(deep - .04, .035), tuple(-v for v in n)))
    for low, high, out in faces:
        m.face(ZINC, [low[0], low[1], high[1], high[0]], out)
