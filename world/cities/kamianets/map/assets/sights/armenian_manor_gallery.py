"""The open gallery round the southern corner of the manor: posts with brackets, rails, a boarded ceiling, a white wall
behind.
"""
from armenian_manor_parts import (BACK, FRAME, GAP, GLASS, LINE, SOFFIT, TIMBER, TOP, WHITE, p, wall)
from dovha_17_parts import planks, shade, sheet

FLOOR, HEAD, RAIL = TOP + .1, 6.45, 5.72
POSTS = (.52, 2.1, 3.9, 5.7, 7.45)
RED = 'wood_planks__7a4a30'


def gallery(m):
    long = wall(LINE, BACK, BACK, BACK)
    short = wall(BACK, BACK, BACK, GAP)
    rooms(m)
    for f in (long, short):
        f.panel(m, WHITE, 0, f.length, HEAD, 7.08)
        f.block(m, TIMBER, 0, f.length, HEAD - .16, HEAD - .005, -.2, -.02)
        f.block(m, TIMBER, 0, f.length, FLOOR + .1, FLOOR + .28, -.18, -.02)
        if m.full:                                           # the toothed lath under the plaster
            for k in range(round(f.length / .16)):
                f.block(m, shade(TIMBER, 1.3), .16 * k, min(.16 * k + .09, f.length), HEAD - .06, HEAD + .03, -.03,
                        .02)
    for u in POSTS:
        post(m, long, LINE - u)
    post(m, short, GAP - BACK - .1)
    edges = sorted(LINE - u for u in POSTS)
    for a, b in zip(edges, edges[1:]):
        rail(m, long, a + .08, b - .08)
    rail(m, short, .2, GAP - BACK - .18)


def rooms(m):
    """Floor, ceiling and the inner walls with a door and two windows."""
    ring = [(LINE, BACK - .02), (BACK - .02, BACK - .02), (BACK - .02, GAP), (LINE, GAP)]
    sheet(m, shade(SOFFIT, .8), [p(u, v, FLOOR + .12) for u, v in ring], .1)
    sheet(m, SOFFIT, [p(u, v, HEAD + .12) for u, v in ring], .1)
    inner = wall(LINE, GAP, BACK, GAP)
    holes = [inner.hole(a, b, c, 6.2, back, .12) for a, b, c, back in ((1.0, 1.9, FLOOR + .13, RED),
                                                                       (3.1, 4.1, 5.3, GLASS),
                                                                      (5.5, 6.5, 5.3, GLASS))]
    inner.panel(m, WHITE, 0, inner.length, FLOOR + .1, HEAD + .1, holes)
    side = wall(LINE, BACK, LINE, GAP)                       # the wall at its western end looks along it
    side.panel(m, WHITE, 0, side.length, FLOOR + .1, 7.05)
    if not m.full:
        return
    for a, b, c in ((1.0, 1.9, FLOOR + .13), (3.1, 4.1, 5.3), (5.5, 6.5, 5.3)):
        for s0, s1, y0, y1 in ((a, a + .08, c, 6.2), (b - .08, b, c, 6.2), (a, b, 6.12, 6.2),
                               ((a + b) / 2 - .04, (a + b) / 2 + .04,
                                                                                         c, 6.2)):
            inner.block(m, FRAME, s0, s1, y0, y1, -.1, .03)
    for k in range(8):
        inner.block(m, shade(SOFFIT, 1.2), .3 + k, .4 + k, HEAD - .07, HEAD + .02, .01, GAP - BACK - .1)


def post(m, f, s):
    f.block(m, TIMBER, s - .085, s + .085, FLOOR + .1, HEAD - .1, -.19, -.015)
    for k in (-1, 1) if m.full else ():
        if .5 < s + k * .5 < f.length - .3 or f.length > 3 and 0 < s + k * .5 < f.length:
            m.beam(TIMBER, f.p(s + k * .06, HEAD - .55, -.1), f.p(s + k * .5, HEAD - .15, -.1), .11, .12)


def rail(m, f, a, b):
    """A hand rail over wide uprights, boards behind them."""
    f.block(m, shade(TIMBER, 1.1), a - .05, b + .05, RAIL - .08, RAIL, -.17, -.02)
    f.block(m, RED, a, b, FLOOR + .28, FLOOR + .36, -.15, -.04)
    if not m.full:
        f.block(m, shade(TIMBER, 1.1), a, b, 5.0, 5.35, -.13, -.09)
        return
    n = max(1, round((b - a) / .42))
    for k in range(1, n):
        s = a + (b - a) * k / n
        f.block(m, shade(RED, .8), s - .05, s + .05, FLOOR + .3, RAIL - .06, -.13, -.05)
    planks(m, f, RED, a + (b - a) * .1, a + (b - a) * .7, FLOOR + .3, FLOOR + .58, -.14, .14)
