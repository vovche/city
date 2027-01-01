"""Parts of the apartment house at Ohiienka street 57: brick storeys, windows, quoins, cornices, gables, iron rails.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house. The
heights come from photograph a-ohi-57/00 (2017); see ohiienka_57.py.
"""
import math

from lesi_38_parts import Wall, disc  # noqa: F401
from lesi_52_parts import pipe, plane, quad, slat  # noqa: F401
from sight_kit import Hole, shade

BRICK, QUOIN, TRIM = 'brick_old__bfb9ae', 'plaster_worn__bdafa4', 'stone_plinth__9f978a'
CORNICE, RIB, TIN = 'stone_plinth__aca18f', 'stone_plinth__beb39f', 'roof_tin__3b3634'
WHITE, BROWN, GLASS, DARK = 'metal_painted__e4e6e6', 'wood_planks__4b2c22', 'glass__3d4d5c', 'plain__1c1b1a'
IRON, LEDGE, CURTAIN = 'metal_painted__25282c', 'stone_plinth__857d70', 'plain__b4b8ba'
FOOT, BAND, EAVES, TOP = -1.3, 4.5, 11.75, 15.15           # wall foot, over the shops, tops of the brick
ROWS = ((5.35, 6.85), (8.5, 10.0))                          # windows of the storeys 2 and 3
HIGH = (11.9, 13.4)                                        # storey 4, in the tower only
HALF, CORNER = .6, .95                                      # half a window, width of a quoin
LOW, UP = 10.75, 14.27                                      # feet of the cornice of three storeys and of the tower's
MAIN = ((CORNICE, [(0, 0), (.07, .01), (.07, .14), (.1, .15), (.1, .42), (.48, .43), (.48, .62)]),
        (shade(CORNICE, .82), [(.48, .62), (.56, .7), (.72, .92)]),
        (TIN, [(.72, .92), (.8, .92), (.8, .97), (0, 1.02)]))
CROWN = ((CORNICE, [(0, 0), (.08, .01), (.08, .12), (.16, .2), (.2, .3), (.48, .42), (.5, .5), (.5, .66), (.58, .72)]),
         (TIN, [(.58, .72), (.68, .72), (.68, .77), (0, .9)]))
GABLE = ((2.0, 11.6), (2.0, 12.32), (1.48, 12.36), (1.4, 12.62), (1.27, 12.84), (1.08, 12.99),
         (.8, 13.08), (.44, 13.12), (.42, 13.28), (.2, 13.32), (.18, 13.44))
EYE, GAP = 12.2, .85                                        # height of a round eye, half the break in the cornice


def bars(m, f, s0, s1, y0, y1, o, mat, door=False):
    """A frame, a transom at two thirds, a post under it and over it; a door has a panel at its foot."""
    if not m.full:
        return
    c, t, back = (s0 + s1) / 2, y0 + (y1 - y0) * (.74 if door else .64), o + .012
    for a, b, u, v in ((s0, s0 + .07, y0, y1), (s1 - .07, s1, y0, y1), (s0 + .07, s1 - .07, y0, y0 + .08),
                       (s0 + .07, s1 - .07, y1 - .07, y1), (s0 + .07, s1 - .07, t - .05, t + .05),
                       (c - .05, c + .05, y0 + .08, t - .05)):
        slat(m, f, mat, a, b, u, v, back, o + .09)
    if mat == BROWN:
        slat(m, f, mat, c - .03, c + .03, t + .05, y1 - .07, back, o + .07)
        slat(m, f, mat, s0 + .07, c - .05, t - .3, t - .26, back, o + .06)
    if door:
        for a, b in ((s0 + .07, c - .05), (c + .05, s1 - .07)):
            slat(m, f, mat, a, b, y0 + .08, y0 + .75, back, o + .05)
    else:
        quad(m, f, CURTAIN, s0 + .09, s0 + .28, y0 + .1, t - .07, back + .012)


def window(m, f, c, y0, y1, brown=False, door=False, trim=True):
    """A sunk window in a flat stone surround, a sill under it; white or old brown frames. Returns its opening."""
    mat = BROWN if brown else WHITE
    if not m.full:
        if trim:
            quad(m, f, TRIM, c - HALF - .17, c + HALF + .17, y0, y1 + .17, .03)
        quad(m, f, GLASS, c - HALF, c + HALF, y0, y1, .06)
        return None
    bars(m, f, c - HALF, c + HALF, y0, y1, -.22, mat, door)
    if not door:
        f.block(m, LEDGE, c - HALF - .24, c + HALF + .24, y0 - .11, y0 - .005, -.03, .13)
    return Hole(c, f.y + y0, 2 * HALF, y1 - y0, back=GLASS, deep=.23, trim=TRIM if trim else None)


def storeys(m, f, axes, top, doors=(), frames=('wwb', 'wbw'), trim=True, rows=ROWS, low=BAND):
    """The brick over the ground storey with its windows; `doors`: axes that open on balconies.

    `frames`: white or brown window frames, a word for each storey, repeated along the wall."""
    holes = []
    for n, c in enumerate(axes):
        for k, (y0, y1) in enumerate(rows):
            door = c in doors and k < 2
            brown = frames[k][n % len(frames[k])] == 'b'
            holes.append(window(m, f, c, y0 - (.62 if door else 0), y1, brown, door, trim))
    plane(m, f, BRICK, 0, f.length, low, top, 0, holes if m.full else ())


def quoin(m, f, s0, s1, low, high, joints=True):
    """The corner strip of pinkish tiles, in blocks of two widths."""
    if not m.full:
        quad(m, f, QUOIN, s0, s1, low, high, .04)
        return
    count = round((high - low) / .62) if joints else 1
    step, left = (high - low) / count, s0 < f.length / 2
    for k in range(count):
        cut = .1 * (k % 2)
        a, b = (s0 - .045, s1 - cut) if left else (s0 + cut, s1 + .045)     # past the corner, to close it
        y = low + step * k
        f.block(m, shade(QUOIN, 1 - .05 * (k % 2)), a, b, y + .012, y + step - .012, -.05, .05)


def cornice(m, f, foot, s0, s1, mitre, rows=MAIN):
    """Consoles under a slab, a fluted cove and a dark tin edge; the crown of the tower is a plain cove."""
    full, m.full = m.full, True                             # the profile is kept for the distance too
    for mat, profile in rows:
        if not full and len(profile) > 4:
            profile = [profile[0], profile[-3], profile[-2], profile[-1]]
        f.moulding(m, mat, [(o, foot + y) for o, y in profile], s0, s1, mitre)
    m.full = full
    if not full or rows is not MAIN:
        return
    a, b = s0 + (.6 if mitre[0] < 0 else .16), s1 - (.6 if mitre[1] < 0 else .16)
    count = max(1, round((b - a) / .6))
    for k in range(count + 1 if b - a > .4 else 0):
        s = a + (b - a) * k / count
        f.block(m, RIB, s - .11, s + .11, foot + .2, foot + .425, .08, .4)
        f.block(m, RIB, s - .09, s + .09, foot + .08, foot + .2, .06, .25)
    a, b = s0 - .5 * mitre[0], s1 + .5 * mitre[1]
    count = max(1, round((b - a) / .21))
    for k in range(count):
        flute(m, f, a + (b - a) * (k + .5) / count, foot)


def flute(m, f, s, foot):
    """One rounded rib of the cove."""
    low, high = ((.5, .64), (.71, .905))
    for u, v, turn in ((-.075, 0, -1), (0, .075, 1)):
        lift = lambda q: .05 if q == 0 else -.01
        ring = [f.p(s + q, foot + h, o + lift(q)) for q, (o, h) in ((u, low), (v, low), (v, high), (u, high))]
        d = f.f.d
        m.face(RIB, ring, (f.f.out[0] + d[0] * turn * .5, -.4, f.f.out[2] + d[1] * turn * .5))


def gable(m, f, c):
    """A curved gable of brick over the break in the cornice, a round eye in a stone ring."""
    half = GABLE if m.full else GABLE[:3] + GABLE[5:6] + GABLE[-1:]
    f.shape(m, shade(BRICK, .98), [(c - s, y) for s, y in half] + [(c + s, y) for s, y in reversed(half)], .025, .445)
    sides = 16 if m.full else 6
    disc(m, f, TRIM, c, EYE, .47, .07, .08, sides)
    disc(m, f, DARK, c, EYE, .3, .085, .02, sides)
    if not m.full:
        return
    for (s0, y0), (s1, y1) in zip(GABLE[1:], GABLE[2:]):    # a thin cap along the curve
        for k in (-1, 1):
            m.beam(LEDGE, f.p(c + k * s0, y0 + .02, -.2), f.p(c + k * s1, y1 + .02, -.2), .5, .06)
    m.beam(LEDGE, f.p(c - .2, 13.46, -.2), f.p(c + .2, 13.46, -.2), .5, .06)


def fence(m, f, s0, s1, low, high, o=.3):
    """The iron rail on the eaves: thin rods seen from both sides."""
    if not m.full or s1 - s0 < .5:
        return
    for y in (low + .12, high):
        m.beam(IRON, f.p(s0, y, o), f.p(s1, y, o), .035)
    count = round((s1 - s0) / .16)
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        if k % 14 == 0:
            m.beam(IRON, f.p(s, low - .08, o), f.p(s, high + .12, o), .04)
            continue
        ring = [f.p(s + a, y, o) for a, y in ((-.012, low + .1), (.012, low + .1), (.012, high), (-.012, high))]
        for sign in (1, -1):
            m.face(IRON, ring, tuple(sign * q for q in f.f.out))


def pier(m, f, s0, s1, low, high, o0=-.5, o1=.12):
    """A tiled brick post on the eaves under a worn cap."""
    f.block(m, QUOIN, s0, s1, low, high, o0, o1)
    if m.full:
        f.block(m, shade(LEDGE, 1.1), s0 - .05, s1 + .05, high, high + .09, o0 - .05, o1 + .05)


def arc(centre, r, a0, a1, count):
    return [(centre[0] + r * math.cos(math.radians(a0 + (a1 - a0) * k / count)),
             centre[1] + r * math.sin(math.radians(a0 + (a1 - a0) * k / count))) for k in range(count + 1)]
