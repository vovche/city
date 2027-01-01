"""Parts of the cottage Dovha street 12: windows and their broken trims, the boarded gable, slates, chimneys, a heap of
stones.

`f` is the street gable, metres from its southern corner; heights over the grey foot. Colours: sunlit walls of
a-dov-12/00.
"""
import math

from dovha_15_parts import blot
from dovha_17_parts import chance, opening, shade, sheet

OCHRE, WHITE, FOOT = 'plaster_worn__d8c3a2', 'plaster_worn__dedcd8', 'plaster_worn__c9c0b6'
BOARD, SLATE, FRESH = 'wood_planks__5f5048', 'roof_slate__96918a', 'wood_planks__9a6436'
STONE, BRICK, BARE = 'stone_rubble__b3ab9c', 'brick_old__a86a4c', 'plaster_worn__c2b9a8'
IRON = 'metal_painted__2a2a2c'
LOW, APEX, MID = -3.0, 5.34, 4.0
SOUTH_EAVE, EAVE = 2.68, 2.86                                 # lower edges of the slopes, at -.4 and 8.3 m
RIGHT = 8.3
HEAP = (-1.15, -.3)                                          # the stones, clear of the street


def height(s):
    """The top of the slates over the gable line."""
    if s < MID:
        return APEX - (MID - s) * (APEX - SOUTH_EAVE) / (MID + .4)
    return APEX - (s - MID) * (APEX - EAVE) / (RIGHT - MID)


def frame(m, f, box, paint, glass):
    """A single sash far back in its opening."""
    a, b, y0, y1 = box
    if not m.full:
        return opening(f, *box, back=glass)
    for s0, s1, h0, h1 in ((a, a + .08, y0, y1), (b - .08, b, y0, y1), (a, b, y1 - .08, y1), (a, b, y0, y0 + .08)):
        f.block(m, paint, s0, s1, h0, h1, -.24, -.14)
    if b - a > .7:
        f.block(m, 'plain__aeb4b2', a + .08, a + .3, y0 + .08, y1 - .08, -.24, -.222)      # a curtain
    f.block(m, shade(paint, .8), a, b, y0 - .005, y0 + .02, -.24, -.04)
    return opening(f, *box, back=glass, deep=.24)


def trim(m, f, box, sides):
    a, b, y0, y1 = box
    w, low = .19, y0 - (.17 if 'b' in sides else .1)
    top = y1 + (w if 't' in sides else 0)
    for key, s0, s1, h0, h1 in (('l', a - w, a, low, top), ('r', b, b + w, low, top), ('t', a, b, y1, top),
                                ('b', a, b, low, y0)):
        if key in sides:
            f.block(m, WHITE, s0, s1, h0, h1, -.05, .045)


def cornice(m, f, s0, s1):
    f.moulding(m, 'plaster_worn__cfc9bd', [(0, 2.6), (.06, 2.61), (.06, 2.7), (.13, 2.76), (.15, 2.86), (.24, 2.9),
                                           (.24, 2.95),
                                           (0, 2.98)], s0 - .05, s1 + .05)


def boarded_gable(m, f):
    """Old upright boards of many greys and browns with open joints."""
    under = lambda s: height(s) - .1
    end = f.length
    line = [(.02, 2.9), (end - .02, 2.9), (end - .02, under(end)), (MID, under(MID)), (.02, under(0))]
    f.shape(m, shade(BOARD, .6) if m.full else BOARD, line, .0)
    for k in range(round(end / .13) if m.full else 0):
        a, b = .02 + .13 * k, min(.13 * k + .135, end)
        y = min(under(a), under(b)) - .01
        f.block(m, shade(BOARD, .8 + .5 * chance(k, 4)), a, b, 2.97, y, .001, .02 + .014 * chance(k, 6))


def scars(m, f):
    """Bare bricks and stones where the plaster fell."""
    if not m.full:
        return
    for mat, s, y, w, h, o in ((BARE, 4.45, .35, 1.0, .95, .012), (STONE, 4.5, .42, .55, .7, .02),
                               (BARE, 7.25, .32, .95, .9, .012),
                               (BARE, 6.75, .1, 1.3, .3, .017), (BARE, 1.6, .7, .8, .25,
                                                                 .012), (BARE, 5.3, 2.42, 1.2, .3, .012),
                               (BARE, 3.1, 2.48, .9, .22, .014), (BARE, 7.2, 1.7, .3, 1.7,
                                                                  .01), (BARE, 1.0, 2.5, .5, .18, .012)):
        f.shape(m, mat, blot(s, y, w / 2, h / 2, 26), o)
    for k in range(17):                                      # the jambs without their trims
        y = .87 + .078 * k
        for s, out in ((7.0, .1), (4.58, .07)):
            if y < 2.12:
                f.block(m, shade((BRICK, STONE)[k % 3 == 1], .9 + .3 * chance(k, s)), s,
                        s + out + .06 * chance(k, s, 2), y,
                        y + .066, -.05, .018)
    for k in range(6):
        f.block(m, shade(BRICK, .9 + .3 * chance(k)), 3.76 + .13 * k, 3.88 + .13 * k, .77, .855, -.05, .03)
    for s, y, w, h in ((3.0, -.62, .8, .5), (.9, -.15, .6, .22), (6.4, -.4, 1.4, .3), (5.2, -.7, .7, .3)):
        f.shape(m, shade(FOOT, .8 if s < 2 else .9), blot(s, y, w / 2, h / 2, 22), .075)


def cables(m, f):
    """A cable to each of the two grey meter boxes."""
    for row, box in (([(2.2, 2.9), (2.28, 1.9), (2.42, 1.3), (2.42, .3)], (2.34, 2.56, .02, .32)),
                     ([(7.05, 2.9), (7.14, 2.4), (7.1, 1.6), (7.16, 1.15)], (7.05, 7.34, .85, 1.18))):
        f.tube(m, IRON, [(s, y, .05) for s, y in row], .022)
        a, b, y0, y1 = box
        f.block(m, 'metal_painted__9aa2a4', a, b, y0, y1, .0, .13)
        f.block(m, 'glass__5a6468', a + .04, b - .12, y1 - .14, y1 - .04, .1, .138)
        f.block(m, 'metal_painted__7d8586', a - .015, b + .015, y0 + .1, y0 + .115, .1, .137)


def roof(m, f, deep):
    """Corrugated slates on battens, fresh boards along the southern edge, a tin ridge; two chimneys and two pipes."""
    o0, o1 = .42, -deep - .35
    for s0, s1, sign in ((-.4, MID, 1), (RIGHT, MID, -1)):
        q = [f.p(s0, height(s0), o0), f.p(s0, height(s0), o1), f.p(MID, APEX, o1), f.p(MID, APEX, o0)]
        sheet(m, SLATE, q, .05)
        if not m.full:
            continue
        for k in range(round((o0 - o1) / .3)):
            o = o0 - .1 - .3 * k
            tone = shade(SLATE, .85 + .3 * chance(k // 3, s0))
            m.beam(tone, f.p(s0 - .03 * sign, height(s0) + .012, o), f.p(MID, APEX + .012, o), .13, .05)
        for t in (.33, .66):                                 # the overlaps of the rows
            s = s0 + (MID - s0) * t
            m.beam(shade(SLATE, .7), f.p(s, height(s) + .02, o0), f.p(s, height(s) + .02, o1), .05, .05)
        for k in range(9):                                   # battens seen under the overhang
            s = s0 + (MID - s0) * (k + .3) / 9
            m.beam(FRESH, f.p(s, height(s) - .09, o0 - .02), f.p(s, height(s) - .09, 0), .07, .05)
        mat = FRESH if sign > 0 else 'wood_planks__857b72'
        for o, w in ((o0, .15), (.1, .13)):
            m.beam(mat, f.p(s0, height(s0) - .12, o), f.p(MID, APEX - .12, o), .035, w)
    m.beam('roof_tin__8fa3b0', f.p(MID, APEX + .05, o0 + .02), f.p(MID, APEX + .05, o1), .3, .05)
    chimneys(m, f)


def chimneys(m, f):
    for o, wide, top, mat in ((-6.3, .34, 6.3, 'brick_old__b49a82'), (-10.0, .4, 6.05, 'plaster_worn__b3a998')):
        f.block(m, mat, MID - .3, MID + .3, 4.9, top, o - wide, o + wide)
        f.block(m, shade(mat, .9), MID - .36, MID + .36, top - .25, top - .1, o - wide - .05, o + wide + .05)
        f.block(m, 'plain__1b1918', MID - .18, MID + .18, top - .05, top + .012, o - wide + .12, o + wide - .12)
    if m.full:                                               # a rusty plate over an old opening
        a, b = MID + .9, MID + 1.45
        sheet(m, 'roof_tin__5a3226', [f.p(a, height(a) + .32, -2.2), f.p(b, height(b) + .1, -2.2),
                                      f.p(b, height(b) + .1, -2.8),
                                      f.p(a, height(a) + .32, -2.8)], .03)


def stones(m, f, grade):
    """Slabs piled up round the southern corner."""
    for k in range(46 if m.full else 5):
        t = k / 46 if m.full else k / 5
        a, r = 6.3 * chance(k, 2), .55 * (1 - .75 * t) * chance(k, 8) ** .5
        x, z = f.at(HEAP[0] + r * math.cos(a), HEAP[1] + r * math.sin(a))
        turn = 3.1 * chance(k, 9)
        size = .13 + .14 * chance(k, 4) if m.full else .4
        y = grade(x, z) - .1 + .62 * t
        m.box(shade(STONE, .75 + .4 * chance(k, 5)), (x, z), (math.cos(turn), math.sin(turn)), size, size * .65, y,
              y + .08 + .08 * chance(k, 7), bottom=True)
    x, z = f.at(*HEAP)
    m.round_solid((x, z), .55, grade(x, z) - .5, grade(x, z) + .6)
