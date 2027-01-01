"""The roof of the brick house at Lesi Ukrainky street 4: two slopes of grey wavy asbestos sheets between two gables
of old boards, four chimneys on the ridge, three zinc flues, two dishes, two masts (photographs c12-lesi-4/01, 02
and 03).
"""
import math

from lesi_4_parts import BOARD, IRON, ZINC, dish
from sight_kit import lathe, shade
from trynitarska_6_parts import slate

SHEETS = 'roof_slate__8d8a84', 'roof_slate__817e78', 'roof_slate__97948d'
RIDGE, RISE, EAVE, VERGE = 5.17, .5, .36, .34               # height, slope, overhang at the eaves and at the gables
PLASTER = 'plaster_worn__a59c8c'
# Along the ridge: from, to, height over the ridge, half its depth, tone.
STACKS = ((.13, .5, .56, .19, .92), (7.2, 7.68, .5, .23, .9), (10.31, 11.17, .46, .23, 1.02),
          (14.78, 15.7, .64, .23, .97))
FLUES = ((1.14, -1.42, 5.23, .085), (1.13, -.97, 5.08, .1), (3.2, -1.93, 5.07, .09))


def height(deep, o):
    """Top of the roof `o` metres before the street front of a house `deep` metres deep."""
    return RIDGE - abs(o + deep / 2) * RISE


def slopes(m, f, deep):
    ridge = -deep / 2
    low = height(deep, EAVE)
    for o in (EAVE, -deep - EAVE):
        slate(m, f.p(-VERGE, RIDGE, ridge), f.p(f.length + VERGE, RIDGE, ridge), f.p(-VERGE, low, o), SHEETS)
    for sign in (1, -1):                                    # the bent sheet over the ridge, rusty at the southern end
        for s0, s1, mat in ((-VERGE - .02, 1.6, 'roof_tin__7c5a4c'),
                            (1.6, f.length + VERGE + .02, SHEETS[1])):
            m.face(mat, [f.p(s0, RIDGE + .06, ridge), f.p(s1, RIDGE + .06, ridge),
                         f.p(s1, RIDGE - .035, ridge + sign * .17), f.p(s0, RIDGE - .035, ridge + sign * .17)],
                   (0, 1, 0))


def gable(m, g, deep, foot, brick=False):
    """Upright boards over a wall, a ledge under them, a board under the edge of the roof; `brick`: the bare flue in the
    middle of the southern one."""
    top = lambda s: RIDGE - .045 - abs(s - deep / 2) * RISE
    ends = [0.0] + ([4.0, 4.5] if brick else []) + [deep / 2, deep]
    if not m.full:
        g.shape(m, BOARD, [(0, foot), (deep, foot), (deep, top(deep)), (deep / 2, top(deep / 2)), (0, top(0))], 0)
    for a, b in zip(sorted(ends), sorted(ends)[1:]) if m.full else ():
        flue = brick and 4.0 <= a < 4.5
        count = 1 if flue else max(1, round((b - a) / .17))
        for k in range(count):
            s0, s1 = (a + (b - a) * q / count for q in (k, k + 1))
            mat = 'brick_old__a9785f' if flue else shade(BOARD, (1, .86, 1.12, .94, 1.05)[k % 5])
            g.shape(m, mat, [(s0, foot), (s1, foot), (s1, top(s1)), (s0, top(s0))],
                    .02 if flue else (.0, .014)[k % 2], .03)
    g.block(m, 'roof_tin__8f8a80', -.02, deep + .02, foot - .05, foot + .02, -.05, .14)
    for a, b in ((-.3, deep / 2), (deep + .3, deep / 2)):
        g.tube(m, shade(BOARD, .85), [(a, top(a) - .07, VERGE - .05), (b, top(b) - .07, VERGE - .05)], .09)


def stacks(m, f, deep):
    """Plastered chimneys, their tops worn down to ragged bricks."""
    for s0, s1, high, half, tone in STACKS:
        o, top = -deep / 2, RIDGE + high
        f.block(m, shade(PLASTER, tone), s0, s1, RIDGE - .5, top - (.13 if m.full else 0), o - half, o + half)
        count = max(2, round((s1 - s0) / .19))
        for row in range(2) if m.full else ():              # two courses, bricks worn off or fallen here and there
            for k in range(count):
                for q, side in enumerate((-1, 1)):
                    pick = k * 5 + q * 3 + row * 2 + count
                    if row and pick % 4 == 0:
                        continue
                    a, b = (s0 + (s1 - s0) * r / count for r in (k, k + 1))
                    mat = ('brick_old__8f6a5a', shade(PLASTER, tone * .94), 'brick_old__a67a66')[pick % 3]
                    out = half - (.0, .02, .035)[(pick + row) % 3] - .012 * row
                    low, wear = top - .13 + .065 * row, .004 + .007 * (pick % 5)
                    across = sorted((o + side * .001, o + side * out))
                    f.block(m, mat, a + .003 + .02 * row * (k == 0), b - .003, low - .01, low + .065 - wear, *across)


def flue(m, f, deep, s, o, top, r):
    """A zinc pipe through the slope with a cone on three wires, cement round its foot."""
    c, y = f.at(s, o), f.y + height(deep, o)
    long = f.y + top - y
    lathe(m, ZINC, c, y - .15, [(r, 0), (r, long + .15), (r * .8, long + .15)], 12)
    if not m.full:
        return
    lathe(m, PLASTER, c, y - .1, [(r + .13, 0), (r + .09, .13), (r, .2)], 10)
    for h in (.5, 1.0):
        lathe(m, shade(ZINC, .9), c, y + h, [(r, 0), (r + .012, .01), (r + .012, .04), (r, .05)], 12)
    lathe(m, shade(ZINC, .55), c, y + long + .09, [(.01, .0), (r + .09, .01), (.01, .15)], 12)
    for k in range(3):
        a = 2 * math.pi * k / 3
        d = (math.cos(a) * r * .9, math.sin(a) * r * .9)
        m.beam(IRON, (c[0] + d[0], y + long - .06, c[1] + d[1]), (c[0] + d[0], y + long + .11, c[1] + d[1]), .015)


def aerials(m, f, deep):
    """The dish on a rod at the eaves looks to the south-east, the other one behind the flues to the south-west."""
    way = lambda along, out, up: (f.f.d[0] * along + f.f.n[0] * out, up, f.f.d[1] * along + f.f.n[1] * out)
    for (s, y, o), n, r, foot in (((15.75, 4.2, .3), way(-.45, .85, .35), .56, (15.8, 2.75, .2)),
                                  ((2.95, 5.13, -2.1), way(-.8, -.45, .35), .46, (3.0, 4.0, -2.0))):
        back = dish(m, f.p(s, y, o), n, r)
        m.beam(IRON, back, f.p(*foot), .045)
    if not m.full:
        return
    o = -deep / 2 + .1
    rod = lambda a, b, wide=.022, mat=IRON: m.beam(mat, f.p(*a, o), f.p(*b, o), wide)
    rod((6.9, RIDGE - .3), (6.9, 8.4), .035)                # the southern mast: a bar that slants, a rod on its end
    rod((6.58, 8.62), (7.42, 8.18), .02, ZINC)
    rod((6.58, 8.35), (6.58, 8.92), .024, ZINC)
    rod((6.9, 7.02), (7.0, 7.1), .02)                       # a narrow aerial half-way up
    rod((7.0, 6.9), (7.0, 7.55), .024, ZINC)
    for k in range(4):
        rod((6.86, 6.98 + .15 * k), (7.14, 7.0 + .15 * k), .014)
    rod((7.75, RIDGE + .03), (9.25, RIDGE + .62), .024, ZINC)   # upright in 2016, fallen over in 2017
    rod((13.45, RIDGE - .3), (13.45, 6.95), .035)           # the northern mast: a short bar with two insulators
    rod((13.17, 6.95), (13.73, 6.95), .035)
    for s in (13.2, 13.7):
        lathe(m, 'plain__eeefec', f.at(s, o), f.y + 6.96, [(.02, 0), (.05, .03), (.05, .12), (.01, .16)], 8)


def roof(m, f, south, north, deep):
    slopes(m, f, deep)
    gable(m, south, deep, 2.72, brick=True)
    gable(m, north, deep, 2.72)
    stacks(m, f, deep)
    for row in FLUES:
        flue(m, f, deep, *row)
    aerials(m, f, deep)
