"""The stage of the summer cinema: OpenStreetMap way 800123376, c12-cinema/01 (May 2015) and the view through the hall
in 02.

Seen: a white gabled front towards the projection house, an opening some 10 m wide between two broad piers, three
rows of grey corrugated sheets hung over it up to the gable, a white back wall with fallen plaster, creeper over the
eastern half and over a low wing with a black doorway at the western side. Rows of 1.65 m and the width come from 02
(sheets 10.4 m wide); in 02 the sheets begin 2.9 m over the floor of the projection house, in 01 the pier shows 4.9 m
below them: the stage stands some two metres lower than the house.
guess: the foot (weeds hide it), side and back walls, the bits of roof, the earthen floor.
"""
import math

from sight_kit import shade, sprout
from summer_cinema_kit import (BLOCKS, INSIDE, TAN, TAR, WHITE, Side, box_gap, chance, fallen, mantle, masonry,
                               strands, thicket, wall)

ZERO, LOW = 86.0, -1.95                              # the ground about the stage lies at -1.0: pads.json
HALF, DEPTH = 8.22, 9.48
OPEN, SHEET = 5.1, 3.85
EAVE, APEX = 6.35, 8.85
SHEETS, SEAM = 'plaster_worn__a5a9a9', 'plain__55585a'
MATS = (WHITE, INSIDE, TAR, INSIDE)
gable = lambda s: APEX - (APEX - EAVE) * abs(s) / HALF


def sheets(m, f):
    """Corrugated asbestos: three overlapping rows, a few corners broken off."""
    rows = [(SHEET, SHEET + 1.72, .1), (SHEET + 1.66, SHEET + 3.4, .135), (SHEET + 3.34, 99, .17)]
    n = 4 * 60 if m.full else 2
    for r, (y0, y1, o) in enumerate(rows):
        for back in (0, 1):
            for k in range(n):
                s0, s1 = (-OPEN - .1 + (2 * OPEN + .2) * q / n for q in (k, k + 1))
                w0, w1 = ((.025 * math.sin(q * math.pi / 2 + .785) if m.full else 0) for q in (k, k + 1))
                chip = .22 * max(0, chance(r, k // 6) - .82) * 5 if m.full and r == 0 and k % 6 < 4 else 0
                tops = [min(y1, gable(s)) for s in (s0, s1)]
                cut = [min(y0 + chip, t) for t in tops]
                if max(tops) - y0 < .02:
                    continue
                sign, d = (-1, -.012) if back else (1, 0)
                ring = [f.p(s0, cut[0], o + w0 + d), f.p(s1, cut[1], o + w1 + d),
                        f.p(s1, tops[1], o + w1 + d), f.p(s0, tops[0], o + w0 + d)]
                m.face(shade(SHEETS, (.94, 1.03, .98, 1.03)[int(4 * chance(r, k // 8, 3))]) if m.full else SHEETS,
                       ring, tuple(q * sign for q in f.out))
    if m.full:
        for y in (SHEET + .25, SHEET + 1.7, SHEET + 3.35):
            half = min(OPEN, (APEX - y - .1) * HALF / (APEX - EAVE))
            f.block(m, 'wood_raw__5b5148', -half, half, y - .07, y + .07, -.08, .02)
        for y, o in ((SHEET + 1.655, .13), (SHEET + 3.335, .165)):       # the shadow under the lap of a row
            half = min(OPEN, (APEX - y - .1) * HALF / (APEX - EAVE))
            f.block(m, SEAM, -half, half, y - .02, y + .012, o - .05, o)


def front(m, f):
    for a, b in ((-HALF, -OPEN), (OPEN, HALF)):
        wall(m, f, MATS, LOW, [(a, gable(a)), (b, gable(b))], deep=.5)
        f.solid(m, a, b, LOW, EAVE)
    if m.full:
        f.block(m, 'wood_raw__4c443c', -OPEN - .2, OPEN + .2, SHEET + .02, SHEET + .2, -.4, -.12)
    crack = [(-7.6, 5.9), (-7.3, 5.0), (-6.7, 4.55), (-6.0, 4.3), (-5.5, 4.0), (-5.15, 3.6)]
    for (a, ya), (b, yb) in zip(crack, crack[1:]) if m.full else ():
        f.shape(m, 'plain__55524c', [(a, ya), (a, ya - .035), (b, yb - .035), (b, yb)], .022)
    fallen(m, f, TAN, [(7.0, -.1), (7.5, .2), (7.95, -.1), (7.95, -1.2), (7.0, -1.2)])
    for sign in (-1, 1):
        roof_edge(m, f, sign)


def roof_edge(m, f, sign):
    """The dark last strip of the roof over the front, with torn rafters behind it."""
    slope = [(0, APEX), (sign * (HALF + .15), gable(HALF + .15))]
    slope = slope if sign > 0 else slope[::-1]
    ring = slope + [(s, y + .09) for s, y in slope[::-1]]
    f.shape(m, TAR, ring, .24, 2.0)
    for k, o in enumerate((-.9, -2.6, -4.3, -7.2)) if m.full else ():
        end = HALF if (k + (sign > 0)) % 3 else HALF * .55
        start = 0 if end == HALF else 2.4
        a, b = (f.p(sign * s, gable(s) - .12, o) for s in (HALF - .2, HALF - end + start * .2))
        m.beam('wood_raw__4c443c', a, b, .1, .18)


def shell(m, f, grade):
    """Side walls and the back wall; inside, brick shows where the plaster fell."""
    a, b, c, d = (f.at(s, o) for s, o in ((-HALF, 0), (HALF, 0), (HALF, -DEPTH), (-HALF, -DEPTH)))
    west, east, back = Side(d, a, ZERO), Side(b, c, ZERO), Side(c, d, ZERO)
    h = DEPTH / 2
    wall(m, west, MATS, LOW - .4, [(-h + .45, 5.9), (-2.2, 6.3), (h - .5, 6.3)], [box_gap(-2.4, -1.3, 2.2, 3.7)])
    wall(m, east, MATS, LOW, [(-h + .5, 6.3), (1.0, 6.3), (1.6, 5.6), (h - .45, 5.8)], [box_gap(1.2, 2.3, 2.2, 3.7)])
    line = [(-HALF, 5.6), (-5.5, 6.6), (-4.4, 6.2), (-1.5, 7.6), (.4, 8.4), (3.2, 7.3), (5.4, 6.7), (6.3, 5.9),
            (HALF, 5.6)]
    wall(m, back, MATS, LOW - .4, line, [box_gap(-3.6, -2.5, .5, 2.6)])
    west.solid(m, -h, h, LOW, 6)
    east.solid(m, -h, h, LOW, 6)
    back.solid(m, -HALF, HALF, LOW, 6)
    inner = Side(back.at(HALF, -.45), back.at(-HALF, -.45), ZERO)
    bare = [(-.2, 3.35), (.9, 3.1), (2.0, 3.45), (3.2, 3.2), (4.6, 3.45), (5.6, 3.3), (5.9, 3.9), (4.4, 4.2), (2.2,
                                                                                                               4.0),
                                                                                                               (.3,
                                                                                                                4.2)]
    fallen(m, inner, TAN, bare, edge=INSIDE)
    masonry(m, inner, bare, 21, tones=('brick_old__a07a66', BLOCKS[1], BLOCKS[0]), high=.16)
    fallen(m, inner, TAN, [(-6.6, 1.2), (-4.9, .9), (-4.4, 2.3), (-5.3, 3.4), (-6.9, 2.7)], edge=INSIDE)
    mantle(m, inner, -4.5, 1.6, lambda s: 3.4 + .5 * math.sin(s * 2), lambda s: 6.6 + .1 * math.sin(s), 23, thick=.35,
           leaves=20, over=.3)
    for s0, s1, side, top, key in ((-h + .3, h - .5, west, 6.25, 25), (-h + .2, h - .2, east, 6.25, 26)):
        mantle(m, side, s0, s1, LOW + 1.2, lambda s, t=top: t, key, thick=.4, leaves=9, size=.24)
    mantle(m, back, -7.6, 2.0, LOW, lambda s: 5.4 + .6 * math.sin(s), 27, thick=.35, leaves=10, over=0, size=.27)
    strands(m, back, 1.8, 3.4, -.5, 5.0, .02, 90, 28)
    fallen(m, back, TAN, [(4.0, 3.4), (5.6, 3.9), (7.2, 3.1), (7.0, 1.6), (5.8, 1.9), (4.9, 1.2), (3.9, 2.2)])


def wing(m, f):
    """The low wall with a doorway beside the western pier, all under creeper."""
    o, end = -.65, -HALF - 3.4
    top = [(end, 3.7), (-HALF - 1.6, 4.4), (-HALF, 5.2)]
    wall(m, f, MATS, LOW - .4, top, [box_gap(-HALF - 1.25, -HALF - .3, LOW + .9, 1.9)], o=o, deep=.35)
    f.block(m, 'plain__24221e', -HALF - 1.3, -HALF - .25, LOW, 1.95, o - .33, o - .25)      # black in 01
    f.solid(m, end, -HALF, LOW, 4, o=o - .2)
    mantle(m, f, end - .1, -HALF - 1.2, LOW + .6, lambda s: 3.9 + .5 * (s - end), 31, o=o, thick=.4, leaves=26, size=.2)
    mantle(m, f, -HALF - 1.3, -HALF + .1, 2.2, 5.3, 32, o=o, thick=.45, leaves=26, size=.2)


def stage(m, a, b, grade):
    f = Side(a, b, ZERO)
    front(m, f)
    sheets(m, f)
    shell(m, f, grade)
    wing(m, f)
    mantle(m, f, 6.1, HALF + .5, lambda s: 6.2 - 2.9 * (s - 6.1), lambda s: gable(s) + .1, 33, thick=.4, leaves=34,
           size=.2)
    mantle(m, f, OPEN - .2, 6.3, lambda s: gable(s) - .6, lambda s: gable(s) + .15, 34, thick=.22, leaves=45)
    mantle(m, f, -7.9, -4.6, lambda s: gable(s) - .35, lambda s: gable(s) + .18, 35, thick=.2, leaves=45)
    strands(m, f, -5.4, -4.7, 5.4, 7.0, .12, 40, 36)
    strands(m, f, -8.2, -7.7, 1.2, 5.6, .02, 60, 37)
    for k, (s, o, r, h) in enumerate(((-4.2, -1.6, 1.0, 1.7), (3.6, -1.8, 1.2, 1.9), (1.9, -5.4, 1.1, 1.5), (-2.4,
                                                                                                             -6.0, .9,
                                                                                                             1.3),
                                      (6.0, .8, .75, .62), (7.6, 1.0, .9, 1.4), (-4.7, .7, .45, .7))):
        c = f.at(s, o)
        thicket(m, c, grade(*c) - .08, r, h, k + 20)
    for k in range(26) if m.full else ():
        c = f.at(-7.5 + 15 * chance(k, 71), -8.6 + 12 * chance(k, 72))
        if abs(f.at(0, -.25)[0] - c[0]) + abs(f.at(0, -.25)[1] - c[1]) > 1:
            sprout(m, 'plain__587a37', c, grade(*c) - .03, .3, .35 + .3 * chance(k, 73), 5, k)
    return f
