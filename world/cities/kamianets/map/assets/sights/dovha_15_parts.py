"""Masonry of the ruin Dovha street 15: thick walls with empty windows, courses of loose slabs, scars, the makeshift roof."""
import math

from dovha_17_parts import RUBBLE_PALE, SLATE, Wall, chance, opening, shade, sheet
from sight_kit import UP, lathe

PLASTER, ORANGE, PALE = 'plaster_worn__b3a683', 'plaster_worn__c49a62', 'plaster_worn__d6cfba'
BRICK, SLAB, TRIM = 'brick_old__a4664c', 'limestone_slab__b5ad97', 'plaster_worn__cfc8b4'
LAYER = {ORANGE: .008, PALE: .016, BRICK: .024}             # coats that cross each other lie at different depths
BEAM, CONCRETE, RUST = 'wood_raw__7a6a58', 'plaster_worn__a69c88', 'metal_painted__8a4526'
IRON = 'metal_painted__3a2d26'
THICK, SHADOW = .7, shade(RUBBLE_PALE, .62)              # the rooms lie in the dark of the roof


def thick_wall(m, f, mat, s0, s1, y0, y1, gaps=(), inner=SHADOW, ends=(False, False)):
    """A wall with both faces; `gaps`: empty openings (s0, s1, y0, y1)."""
    f.panel(m, mat, s0, s1, y0, y1, [opening(f, *g, back='open', deep=THICK - .01) for g in gaps],
            shade(TRIM, .72) if m.full else None)
    back = Wall(f.at(s1, -THICK), f.at(s0, -THICK), f.y)
    if m.full:
        holes = [opening(back, s1 - b, s1 - a, c, d, back='open', deep=.01) for a, b, c, d in gaps]
        back.panel(m, inner, 0, s1 - s0, y0, y1, holes)
    m.lid(shade(SLAB, .9), [f.at(*q) for q in ((s0, 0), (s1, 0), (s1, -THICK), (s0, -THICK))], f.y + y1, UP)
    for end, s, sign in zip(ends, (s0, s1), (-1, 1)):
        if end:
            a, b = f.at(s, -THICK), f.at(s, 0)
            m.panel(mat, *((a, b) if sign < 0 else (b, a)), f.y + y0, f.y + y1)


def slabs(m, f, s0, s1, y, rows, key, out=.08, step=.1):
    """Courses of broken slabs that stand out more and more: what is left of a cornice."""
    if not m.full:
        f.block(m, SLAB, s0, s1, y, y + rows * step, -THICK * .7, out + .03 * rows)
        return
    for r in range(rows):
        s, k = s0, 0
        while s < s1 - .02:
            e = min(s1, s + .3 + .75 * chance(r, k, key))
            e = s1 if s1 - e < .2 else e
            if not (r == rows - 1 and chance(k, key, 5) > .72):
                f.block(m, shade(SLAB, .8 + .35 * chance(k, r, key, 2)), s + .006, e - .006, y + step * r, y + step * (r + .86),
                        -THICK * .7, out + .035 * r + .09 * chance(k, key, r, 3))
            s, k = e, k + 1


def crest(m, f, s0, s1, y, key):
    """The broken top of a wall without a roof."""
    s, k = s0, 0
    while m.full and s < s1 - .05:
        e = min(s1, s + .35 + .6 * chance(k, key))
        f.block(m, shade(RUBBLE_PALE, .85 + .25 * chance(k, key, 4)), s, e, y - .05, y + .06 + .3 * chance(k, key, 7),
                -THICK + .08, -.06)
        s, k = e, k + 1


def scar(m, f, mat, s, y, w, h, o=.02):
    """A patch of another skin with a broken edge: old paint, bricks or bare stones."""
    if not m.full and w * h < 1.2:
        return
    o += LAYER.get(mat, 0)
    f.shape(m, mat, blot(s, y, w / 2, h / 2, 26 if m.full else 6), o if m.full else .03)
    for k in range(5 if m.full else 0):                        # crumbs round it
        a = 6.3 * chance(k, s, y)
        c, d = s + w * .62 * math.cos(a), y + h * .6 * math.sin(a)
        r = .05 + .1 * chance(k, y, 2)
        f.shape(m, mat, blot(c, d, r * 1.3, r, 7), o)


def blot(s, y, a, b, n):
    """A broken outline: slow waves and a jitter on an oval."""
    key = s * 3.1 + y * 7.7
    out = []
    for k in range(n):
        t = 2 * math.pi * k / n
        r = .82 + .16 * math.sin(2 * t + key) + .13 * math.sin(3 * t + 2.3 * key) + .3 * (chance(k, key) - .5)
        square = 1 / max(abs(math.cos(t)), abs(math.sin(t))) ** .6
        out.append((s + a * r * square * math.cos(t), y + b * r * square * math.sin(t)))
    return out


def frame(m, f, a, b, y0, y1, cap=False):
    """The pale frame of an empty window with a thick sill."""
    for s0, s1 in ((a - .19, a), (b, b + .19)):
        f.block(m, TRIM, s0, s1, y0, y1, -.002, .06)
    f.block(m, TRIM, a - .19, b + .19, y1, y1 + .19, -.002, .06)
    f.block(m, TRIM, a - .27, b + .27, y0 - .17, y0 - .004, -.002, .13)
    if cap:
        f.block(m, TRIM, a - .22, b + .22, y1 + .19, y1 + .34, -.1, .08)
        f.block(m, TRIM, a - .3, b + .3, y1 + .34, y1 + .42, -.1, .17)


def bars(m, f, a, b, y0, y1, o=-.2):
    """An iron grille: flat bars across, thin ones upright."""
    if not m.full:
        return
    for k in range(1, 4):
        s = a + (b - a) * k / 4
        f.block(m, IRON, s - .011, s + .011, y0, y1, o - .011, o + .011)
    n = round((y1 - y0) / .22)
    for k in range(1, n):
        y = y0 + (y1 - y0) * k / n
        f.block(m, IRON, a, b, y - .011, y + .011, o + .008, o + .026)


def column(m, f, s, foot, top, o=-.38):
    """A plastered round column, a broad square capital in two steps."""
    c = f.at(s, o)
    lathe(m, PALE, c, f.y + foot, [(.34, 0), (.34, .16), (.27, .24), (.25, 1.6), (.22, top - foot - .42), (.27, top - foot - .4),
                                   (.27, top - foot - .3)], 12)
    f.block(m, shade(PALE, .9), s - .33, s + .33, top - .3, top - .15, o - .33, o + .33)
    f.block(m, shade(PALE, .8), s - .42, s + .42, top - .15, top, o - .4, o + .4)


def lean_roof(m, f, box, height, rafters, ribs=.3):
    """Corrugated slates on rafters; `box` = (s0, s1, o0, o1), `height(o)` the top of the slates; the rafters run along o."""
    s0, s1, o0, o1 = box
    p = lambda s, o, dy=0.0: f.p(s, height(o) + dy, o)
    sheet(m, SLATE, [p(s0, o0), p(s1, o0), p(s1, o1), p(s0, o1)], .04)
    if not m.full:
        return
    for k in range(round((s1 - s0) / ribs)):
        s = s0 + ribs * (k + .5)
        m.beam(shade(SLATE, .92 + .14 * chance(k, 3)), p(s, o0 + .02, .012), p(s, o1 - .02, .012), .09, .045)
    for k in range(1, 7):                                      # the edges of the rows of sheets
        o = o0 + (o1 - o0) * k / 7
        m.beam(shade(SLATE, .8), p(s0, o, .03), p(s1, o, .03), .04, .03)
    n = round((s1 - s0) / rafters)
    for k in range(n + 1):
        s = s0 + .25 + (s1 - s0 - .5) * k / n
        m.beam(BEAM, p(s, o0 - .14, -.17), p(s, o1 + .14, -.17), .09, .17)
    for k in range(8):
        o = o0 + .3 + (o1 - o0 - .6) * k / 7
        m.beam(shade(BEAM, 1.15), p(s0 + .04, o, -.063), p(s1 - .04, o, -.063), .1, .04)
