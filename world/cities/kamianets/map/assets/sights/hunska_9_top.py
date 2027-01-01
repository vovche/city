"""The attics of Hunska street 9: a gable with a pointed arch over each end bay, the white middle one with red fields."""
from hunska_9_parts import RED, TIN, WHITE, YELLOW, crest, ornament, slab
from shevchenka_17_kit import rail, ribbon
from sight_kit import shade

BASE = 7.92                                                 # the tin over the cornice
MIDDLE = 14.52
# Half of the stepped arch: (foot, top, inner half width, outer half width).
STEPS = ((9.19, 9.4, .15, .31), (9.4, 9.49, .11, .26), (9.49, 9.58, .06, .21), (9.58, 9.67, .02, .16), (9.67, 9.77, 0, .11),
         (9.77, 9.97, 0, .05))
FACE = -.16                                                 # the end blocks stand a little behind the wall of the bay


def attics(m, f, bay, shallow):
    for c in (bay / 2, f.length - bay / 2):
        bay_attic(m, f, c, bay / 2)
    middle_attic(m, f, MIDDLE, -shallow - .24)


def bay_attic(m, f, c, half):
    """Two solid blocks at the ends, a lower wall that swings up to the gable between them."""
    cover = [(TIN, .035, .04)]
    for k in (-1, 1):
        a, b = sorted((c + k * (half - .04), c + k * (half - 1.45)))
        f.block(m, YELLOW, a, b, BASE - .1, 8.9, FACE - .94, FACE)
        crest(m, f, [(a, 8.9), (b, 8.9)], FACE, .94, cover)
        swing = [(half - 1.44, 8.8), (1.15, 8.8), (1.0, 8.87), (.84, 9.03), (.71, 9.2)]
        line = sorted((c + k * s, y) for s, y in swing)
        f.shape(m, YELLOW, [(line[0][0], BASE - .1), (line[-1][0], BASE - .1), *reversed(line)], FACE - .17, .27)
        crest(m, f, line, FACE - .17, .27, cover)
    gable(m, f, c)


def gable(m, f, c):
    """Yellow posts, a cross bar and a stepped pointed arch before a red field, under a small tin saddle roof."""
    eave, apex, half = 9.52, 10.07, .72
    house = [(c - half, BASE - .1), (c + half, BASE - .1), (c + half, eave), (c, apex), (c - half, eave)]
    f.shape(m, YELLOW, house, -.24, .29)
    crest(m, f, [(c - half - .02, eave + .02), (c, apex + .04), (c + half + .02, eave + .02)], -.08, .45, [(TIN, .035, .05)])
    bar = lambda a, b, y0, y1, o=-.1: f.block(m, YELLOW, c + a, c + b, y0, y1, -.24, o)
    if not m.full:
        f.shape(m, RED, [(c - .51, 8.2), (c + .51, 8.2), (c + .51, 9.5), (c, 9.89), (c - .51, 9.5)], -.21)
        f.shape(m, YELLOW, [(c - .35, 8.13), (c + .35, 8.13), (c + .35, 9.2), (c, 9.8), (c - .35, 9.2)], -.18)
        f.shape(m, RED, [(c - .15, 9.2), (c + .15, 9.2), (c, 9.62)], -.15)
        return
    f.shape(m, RED, house, -.22)
    for k in (-1, 1):
        side = lambda a, b, y0, y1, o=-.1: bar(*sorted((k * a, k * b)), y0, y1, o)
        side(.54, .725, BASE - .1, 9.5)
        side(.52, .75, 9.34, 9.45, -.06)
        side(.18, .35, 8.13, 8.99)
        for y0, y1, inner, outer in STEPS:
            side(inner, outer, y0, y1)
        rail(m, f, shade(YELLOW, .62), *sorted((c + k * .075, c + k * .18)), 8.13, 8.99, -.23, -.21)
        ribbon(m, f, YELLOW, [(c + k * .72, eave - .12), (c, apex - .12)], [(c + k * .72, eave), (c, apex)], -.11, .1, True)
    bar(-.075, .075, 8.13, 8.99)
    bar(-.37, .37, 8.99, 9.19, -.07)
    bar(-.54, .54, BASE - .1, 8.13)


def middle_attic(m, f, c, o):
    """Yellow wings with a white cornice that swings up to a slim white tower of two steps; `o` is the front of the wings."""
    mould = [(WHITE, .1, .04), (WHITE, .06, .07), (WHITE, .07, .1)] if m.full else [(WHITE, .23, .08)]
    mould.append((TIN, .03, .12))
    for k in (-1, 1):
        swing = [(2.14, 8.49), (1.69, 8.49), (1.5, 8.57), (1.32, 8.71), (1.13, 8.93)]
        line = sorted((c + k * s, y) for s, y in swing)
        f.shape(m, YELLOW, [(line[0][0], BASE - .1), (line[-1][0], BASE - .1), *reversed(line)], o, .32)
        f.block(m, YELLOW, *sorted((c + k * .84, c + k * 1.135)), BASE - .1, 8.47, o - .32, o)
        crest(m, f, line, o, .32, mould)
    low = [(s, 8.02, .19, .4) for s in (-.57, -.19, .19, .57)]
    plate(m, f, c, .88, BASE - .1, 8.46, o + .12, low)
    plate(m, f, c, 1.15, 8.43, 9.93, o + .14, [(s, 9.16, .25, .48) for s in (-.795, .795)])
    field = [f.hole(c, 9.02, .74, .93, back=RED, deep=.06)]
    slab(m, f, WHITE, c - .66, c + .66, 8.67, 10.3, o + .22, .1, field)
    f.block(m, WHITE, c - .66, c + .66, 9.91, 10.3, o - .4, o + .14)
    if m.full:
        ornament(m, f, c, 9.02, 9.95, o + .21)
    for k in (-1, 1):
        crest(m, f, sorted([(c + k * .7, 9.91), (c + k * 1.15, 9.91)]), o + .12, .51, mould)
    crest(m, f, [(c - .66, 10.28), (c + .66, 10.28)], o + .22, .62, mould)


def plate(m, f, c, half, y0, y1, o, openings):
    """A step of the tower, half a metre thick, with sunk red openings [(from the axis, foot, width, height), ...]."""
    holes = [f.hole(c + s, y, w, h, back=RED, deep=.09) for s, y, w, h in openings] if m.full else []
    slab(m, f, WHITE, c - half, c + half, y0, y1, o, .12, holes)
    f.block(m, WHITE, c - half, c + half, y0, y1, -1.32, o - .11)
    for s, y, w, h in () if m.full else openings:
        f.shape(m, RED, [(c + s - w / 2, y), (c + s + w / 2, y), (c + s + w / 2, y + h), (c + s - w / 2, y + h)], o + .02)
