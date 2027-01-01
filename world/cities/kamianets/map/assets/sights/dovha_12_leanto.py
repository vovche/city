"""The lean-to of the cottage Dovha street 12: grey boards on a stone foot, a broken window, a red-brown door, rusty
sheets.
"""
from dovha_12_parts import FOOT, LOW, STONE, WHITE
from dovha_15_parts import blot
from dovha_17_parts import Wall, chance, planks, shade, sheet
from sight_kit import flight, sprout

WOOD, DARK, ORANGE = 'wood_planks__9a8b78', 'wood_planks__857763', 'wood_planks__b0703c'
RUST, DOOR = 'roof_tin__75402f', 'wood_planks__6e3029'
S0, S1, LONG = 8.0, 9.58, 11.2
DOORWAY = (2.3, 3.5)
SMALL = (7.75, 9.9, .8, 1.45)


def slope(s):
    """The top of the rusty sheets."""
    return 2.91 - .54 * (s - S0)


def leanto(m, f, grade):
    side, end = Wall(f.at(S1), f.at(S1, -LONG), f.y), Wall(f.at(S1, -LONG), f.at(S0, -LONG), f.y)
    for g, long in ((Wall(f.at(S0), f.at(S1), f.y), S1 - S0), (side, LONG), (end, S1 - S0)):
        g.panel(m, STONE if g is side else FOOT, 0, long, LOW, -.1)
        g.block(m, STONE if g is side else FOOT, .0, long + .05, LOW, -.09, -.05, .05)
    face(m, f)
    long_side(m, side)
    f.shape(m, shade(DARK, .8), [(S0, -.1), (S1, -.1), (S1, slope(S1) - .08), (S0, slope(S0) - .08)], -.03)
    end.shape(m, DARK, [(0, -.1), (S1 - S0, -.1), (S1 - S0, slope(S0) - .08), (0, slope(S1) - .08)], 0)
    roof(m, f)
    step(m, side, grade)
    side.solid(m, 0, LONG, LOW, 3)
    f.solid(m, S0, S1, LOW, 3)


def face(m, f):
    """The end towards the street: boards in two tiers round a window of six panes, a scrap of white plaster."""
    a, b, y0, y1 = 8.27, 9.2, .82, 1.68
    if not m.full:
        f.shape(m, WOOD, [(S0, -.1), (S1, -.1), (S1, slope(S1) - .06), (S0, slope(S0) - .06)], .02)
        f.block(m, 'glass__3a4448', a, b, y0, y1, -.05, .04)
        return
    n = 10
    for k in range(n):
        s, e = S0 + (S1 - S0) * k / n, S0 + (S1 - S0) * (k + 1) / n - .008
        tone = lambda q: shade(WOOD, .85 + .35 * chance(k, q))
        f.block(m, tone(1), s, e, -.12, y0 - .07, -.02, .025 + .012 * chance(k, 5))
        if e < a + .02 or s > b:
            f.block(m, tone(2), s, e, y0 - .06, y1 + .1, -.02, .02)
        f.block(m, tone(3), s, e, y1 + .1, min(slope(e) - .07, 2.12 + .02 * (k % 3)), -.02, .022)
        if slope(e) > 2.25:
            f.block(m, tone(4), s, e, 2.13, slope(e) - .07, -.02, .03)
    f.shape(m, WHITE, [(b + .02, .82), (S1 - .03, .72), (S1 - .01, slope(S1) - .1), (8.95, 2.1), (8.85, 1.9),
                       (8.92, 1.75), (b + .02, 1.74)],
            .056, .03)
    f.shape(m, WHITE, [(8.3, 2.3), (8.42, 2.28), (8.43, 2.52), (8.29, 2.58)], .045, .015)
    f.block(m, 'glass__56646a', a, b, y0, y1, -.06, -.025)
    for s0, s1, h0, h1 in ((a - .04, a + .02, y0 - .05, y1 + .05), (b - .02, b + .04, y0 - .05, y1 + .05),
                           (a, b, y0 - .05, y0 + .01),
                           (a, b, y1, y1 + .06), (a, b, 1.235, 1.275)):
        f.block(m, ORANGE if h1 < y1 + .06 else WHITE, s0, s1, h0, h1, -.03, .045)
    third = (b - a) / 3
    for k in (1, 2):
        f.block(m, ORANGE, a + third * k - .018, a + third * k + .018, y0, y1, -.03, .035)
        f.block(m, 'plain__17120f', a + third * k + .02, a + third * (k + 1) - .02, y0 + .01, 1.235, -.03, -.018)
    f.block(m, 'plain__17120f', a + third * .55, a + third - .02, 1.28, y1, -.03, -.018)


def long_side(m, g):
    """Level boards with a door, a stretch of upright ones, the last bay with a small white window."""
    top = slope(S1) - .06
    g.panel(m, shade(DARK, .6) if m.full else DARK, 0, LONG, -.1, top)
    a, b = DOORWAY
    if m.full:
        for k in range(10):
            y = -.12 + (top + .12) * k / 10
            for q, (s0, s1) in enumerate(((0, a - .05), (b + .05, 4.4))):
                g.block(m, shade(DARK, .85 + .4 * chance(k, q)), s0, s1, y + .008, y + (top + .12) / 10, -.02,
                        .02 + .02 * chance(k, q, 3))
        g.shape(m, 'plaster_worn__a9a59b', blot(1.75, .0, .42, .32, 18), .068)
    planks(m, g, WOOD, 4.42, 6.5, -.12, top, .04, .17)
    planks(m, g, shade(DARK, .9), 6.52, SMALL[0], -.12, top, .035, .2)
    planks(m, g, shade(DARK, .9), SMALL[1], LONG, -.12, top, .035, .2)
    planks(m, g, shade(DARK, .9), SMALL[0], SMALL[1], -.12, SMALL[2], .035, .2)
    planks(m, g, shade(DARK, .9), SMALL[0], SMALL[1], SMALL[3], top, .035, .2)
    door(m, g, a, b)
    c, d, y0, y1 = SMALL
    g.block(m, 'glass__4a565c', c, d, y0, y1, -.02, .012)
    if m.full:
        for s0, s1, h0, h1 in ((c, c + .05, y0, y1), (d - .05, d, y0, y1), (c, d, y1 - .05, y1), (c, d, y0, y0 + .05),
                               (c + 1.1, c + 1.16, y0, y1)):
            g.block(m, 'plain__d9d9d4', s0, s1, h0, h1, -.02, .05)
        g.block(m, WOOD, c - .06, d + .06, y0 - .06, y0, -.02, .1)


def door(m, g, a, b):
    top, mid = 1.8, (a + b) / 2
    for s0, s1, h0, h1 in ((a - .06, a, -.1, top + .06), (b, b + .06, -.1, top + .06), (a, b, top, top + .06)):
        g.block(m, WOOD, s0, s1, h0, h1, -.02, .06)
    g.block(m, DOOR, a, b, -.1, top, -.02, .03)
    if not m.full:
        return
    g.block(m, 'plain__cfc9c0', mid - .025, mid + .03, -.02, top - .02, .02, .055)
    for s0, s1 in ((a + .08, mid - .08), (mid + .09, b - .08)):
        for h0, h1 in ((.02, .5), (.6, .98), (1.08, 1.7)):
            g.block(m, shade(DOOR, .8), s0, s1, h0, h1, .02, .038)
            g.block(m, shade(DOOR, 1.1), s0 + .05, s1 - .05, h0 + .05, h1 - .05, .02, .048)
    g.block(m, 'wood_planks__b5a084', a + .14, mid - .06, .58, .86, .04, .056)
    g.block(m, 'metal_painted__3a3a3c', mid - .07, mid - .035, .85, .95, .03, .09)


def roof(m, f):
    """Overlapping rusty sheets with torn lower edges, a grey one at the corner."""
    o0, o1 = .22, -LONG - .15
    if not m.full:
        sheet(m, RUST, [f.p(7.98, slope(7.98), o0), f.p(S1 + .3, slope(S1 + .3), o0),
                        f.p(S1 + .3, slope(S1 + .3), o1),
                        f.p(7.98, slope(7.98), o1)], .05)
        return
    n = 14
    for k in range(n):
        a, b = o0 + (o1 - o0) * k / n + .05, o0 + (o1 - o0) * (k + 1) / n
        end = S1 + .22 + .16 * chance(k, 3)
        dip = .03 + .07 * chance(k, 8)
        up = .012 * (k % 2)
        mat = shade(RUST, .8 + .5 * chance(k, 5))
        rows = [(7.98, up), (8.8, up + .015), (end, up - dip)]
        for (s, u), (t, v) in zip(rows, rows[1:]):
            sheet(m, mat, [f.p(s, slope(s) + u, a), f.p(t, slope(t) + v, a), f.p(t, slope(t) + v + .02 * (k % 3), b),
                           f.p(s, slope(s) + u, b)], .025)
        m.beam(shade(RUST, .8), f.p(8.0, slope(8.0) + .03, a - .03), f.p(end, slope(end) - .02, a - .03), .05, .05)
    f.block(m, 'metal_painted__8f9498', S1 + .02, S1 + .34, slope(S1 + .3) - .1, slope(S1 + .3) - .06, -2.0, .2)
    m.beam(shade(WOOD, 1.1), f.p(8.0, slope(8.0) - .07, .19), f.p(S1 + .25, slope(S1 + .25) - .07, .19), .04, .12)
    for k in range(8):                                       # shoots of the creeper on the sheets
        s, o = 8.3 + 1.3 * chance(k, 21), -.2 - (1.0 if k < 5 else 8) * chance(k, 22)
        x, z = f.at(s, o)
        sprout(m, 'plain__5f8438', (x, z), f.y + slope(s) - .02, .2, .22, 8, k)


def step(m, g, grade):
    """A slab before the door and one step up to it, spare slates against the boards."""
    a, b = DOORWAY
    x, z = g.at((a + b) / 2, 1.15)
    if grade(x, z) < g.y - .2:
        flight(m, STONE, (x, z), g.at((a + b) / 2, .06), .45, grade(x, z), g.y - .1, grade=grade)
    g.block(m, shade(STONE, .8), a - .3, b + 1.3, LOW, -.11, .05, .62)
    if not m.full:
        return
    for k in range(3):
        s = 5.3 + .75 * k
        low = grade(*g.at(s, .5)) - g.y + .02
        sheet(m, 'roof_slate__9a9ea0', [g.p(s, low, .85), g.p(s + 1.1, low + .03, .75), g.p(s + 1.05, low + .5, .12),
                                        g.p(s + .02, low + .48, .16)], .03)
        for q in range(6):
            m.beam('roof_slate__85898b', g.p(s + .1 + .17 * q, low + .02, .82),
                   g.p(s + .1 + .165 * q, low + .5, .16), .07, .03)
