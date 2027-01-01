"""South of the blank wall: a low arcade with a room behind it, then the bay of the entrance (a-shev-41/00).

Seen between the spruces: white piers under thin imposts, a wide arch and three narrow ones, a tall dark window behind
the first arch, twin pilasters on low brown pedestals, a pale rainwater pipe before them, a dark door in a wine red
recess. The bay stands .15 m before the arcade.
guess: the tops of the arches, the wall over the door with its window, the rest of the room.
"""
from lesi_38_parts import Wall
from shevchenka_41_parts import (FOOT, FRAME, LOW, WHITE, WINE, YELLOW, arch, band, imposts, shade, tall_window, wall)
from sight_kit import DOWN

FLOOR, CEILING, SPRING, DEPTH = -1.12, 2.3, .98, 1.6
ARCHES = (17.0, .85), (19.34, .49), (21.06, .49), (22.79, .49)      # middle, half the width
BAY, STEP, OUT = 23.85, 29.9, .15                           # the bay of the entrance: from, to, before the arcade
EAVE = 7.1
FRIEZE = [(0, 6.3), (.05, 6.31), (.06, 6.62), (.12, 6.66), (.2, 6.84), (.34, 6.92), (.38, 7.08), (0, 7.1)]
RECESS, DOOR, HEAD, PEDESTAL = (1.55, 4.4), (2.65, 4.15), 1.3, -.75
PAIR = .5, .28                                              # a shaft and the strip of wall between two
STONE, PIPE = 'stone_plinth__96938b', 'metal_painted__c9c5ba'


def arcade(m, f, s0, s1):
    """Four open arches; the wall over them reaches the eaves."""
    wall(m, f, YELLOW, s0, s1, LOW, 5.12, [arch(f, c, half, FLOOR - .06, SPRING, 'open', .42) for c, half in ARCHES])
    if m.full:
        room(m, f, s0, s1)
    edges = [s0, *(v for c, half in ARCHES for v in (c - half, c + half)), s1]
    for k, (a, b) in enumerate(zip(edges[::2], edges[1::2])):       # white piers with a thin impost
        u, v = a if a == s0 else a + .02, b if b == s1 else b - .02
        f.block(m, WHITE, u, v, LOW, SPRING - .1, -.05, .06)
        if m.full:
            left, right = .2 if k == 1 else .06, .2 if k == 0 else .06
            f.block(m, WHITE, max(a - left, s0), min(b + right, s1), SPRING - .1, SPRING, -.46, .1)
        f.solid(m, a, b, LOW, 5, -.21, .21)
    f.solid(m, s0, s1, LOW, 5, -DEPTH - .2, .2)
    m.deck(.8, (*f.at(s0 + .1, -.8), f.y + FLOOR), (*f.at(s1 - .1, -.8), f.y + FLOOR))


def room(m, f, s0, s1):
    """The space behind the arches with the window of the first one."""
    back = Wall(f.at(s1, -.42), f.at(s0, -.42), f.y)
    mirror = [arch(f, s1 - c, half, FLOOR - .06, SPRING, 'open', .01) for c, half in ARCHES]
    wall(m, back, YELLOW, 0, back.length, FLOOR - .1, CEILING, mirror)
    f.block(m, FOOT, s0 + .01, s1 - .01, LOW, FLOOR - .03, -DEPTH, .035)
    ring = [(s0, -DEPTH), (s0, -.42)]
    ring += [p for c, half in ARCHES for p in ((c - half, -.42), (c - half, .035), (c + half, .035), (c + half, -.42))]
    m.lid('floor_stone_plinth__8f8c86', [f.at(*p) for p in [*ring, (s1, -.42), (s1, -DEPTH)]], f.y + FLOOR)
    m.lid(WHITE, [f.at(s, o) for s, o in ((s0, -.42), (s1, -.42), (s1, -DEPTH), (s0, -DEPTH))], f.y + CEILING, DOWN)
    inner = Wall(f.at(s0, -DEPTH), f.at(s1, -DEPTH), f.y)
    wall(m, inner, YELLOW, 0, inner.length, FLOOR - .1, CEILING, [tall_window(m, inner, 18.3 - s0, .39, -.07, 1.4)])
    for s, sign in ((s0, 1), (s1 - .01, -1)):
        m.face(YELLOW, [f.p(s, FLOOR - .1, -.4), f.p(s, FLOOR - .1, -DEPTH), f.p(s, CEILING, -DEPTH),
                        f.p(s, CEILING, -.4)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def twins(m, g, t):
    """Two pilasters on one brown pedestal, 1.28 m wide together."""
    wide, gap = PAIR
    end = t + 2 * wide + gap
    g.block(m, FOOT, t - .09, end + .09, LOW, PEDESTAL, -.05, .24)
    if m.full:
        g.block(m, shade(FOOT, 1.08), t - .12, end + .12, PEDESTAL - .07, PEDESTAL + .025, -.05, .27)
    for a in (t, t + wide + gap):
        g.block(m, WHITE, a, a + wide, PEDESTAL - .02, 6.3, -.05, .14)
        if m.full:
            g.block(m, WHITE, a - .04, a + wide + .04, PEDESTAL - .02, PEDESTAL + .14, -.05, .19)
            g.block(m, WHITE, a - .04, a + wide + .04, 6.02, 6.29, -.05, .2)


def entrance(m, g):
    """`g`: the front of the bay. Twin pilasters, the recess with its door, a small cornice, an arched window."""
    (a, b), sill, middle = RECESS, FLOOR + .02, sum(RECESS) / 2
    wall(m, g, YELLOW, 0, g.length, LOW, 1.45, [g.hole(a, b, sill, HEAD, back=WINE, deep=.45)], edge=WINE)
    wall(m, g, YELLOW, 0, g.length, 1.45, EAVE, [tall_window(m, g, middle, .6, 2.6, 4.2)])
    band(m, g, middle, 4.2, .6, .76, -.02, .06)
    for t in (.12, 4.55):
        twins(m, g, t)
    g.moulding(m, WHITE, [(0, 1.5), (.08, 1.52), (.12, 1.7), (.26, 1.76), (.28, 1.86), (0, 1.92)], a - .06, b + .06)
    c, d = DOOR
    if not m.full:
        g.block(m, FRAME, c, d, sill, 1.12, -.05, .06)
        return
    g.block(m, STONE, a + .01, b - .01, LOW, sill + .04, -.46, .3)
    g.block(m, FRAME, c, d, sill, 1.12, -.5, -.4)
    half = (c + d) / 2
    for s, t in ((c - .02, c + .07), (d - .07, d + .02), (half - .03, half + .03)):
        g.block(m, shade(FRAME, .75), s, t, sill, 1.12, -.5, -.36)
    g.block(m, shade(FRAME, .75), c - .02, d + .02, 1.05, 1.14, -.5, -.355)
    for y0, y1 in ((-.9, -.25), (-.12, .92)):
        for s, t in ((c + .15, half - .11), (half + .11, d - .15)):
            g.block(m, shade(FRAME, .85), s, t, y0, y1, -.5, -.38)
    g.block(m, 'metal_painted__a9a49a', half + .05, half + .09, -.15, .1, -.41, -.34)
    pipe(m, g, .12 + PAIR[0] + PAIR[1] / 2)


def pipe(m, g, s):
    """The pale rainwater pipe before the northern pair and its pedestal."""
    g.tube(m, PIPE, [(s, EAVE - .1, .5), (s, EAVE - .35, .5), (s, EAVE - 1, .36), (s, FLOOR + .1, .36),
                     (s, FLOOR, .48)], .11)
    for y in (-.4, 1.2, 2.8, 4.4):
        g.block(m, shade(PIPE, .8), s - .07, s + .07, y, y + .03, -.02, .43)


def bay(m, g, t0, t1, mat):
    """guess: a tall arched window that repeats the arches of the niches."""
    c = (t0 + t1) / 2
    wall(m, g, mat, t0, t1, LOW, EAVE, [tall_window(m, g, c, .72, .55, 3.6)])
    band(m, g, c, 3.6, .72, .89, -.02, .07)
    imposts(m, g, c, .72, 3.6, .26)
