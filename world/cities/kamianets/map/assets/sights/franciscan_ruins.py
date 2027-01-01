"""The ruined pieces of the Franciscan monastery.

Photograph 14: the end of the north arm by the west wing, a ragged hole through its wall, crumbled masonry under
a roof whose edge has lost its sheets, and two stubs of rubble walls in the court. View 11 of the nunnery and
photograph 15: a pale wall of two storeys south of the west wing, a narrow round-headed window over a lower one, a
cornice, a cap of red tile and a baroque scroll.
Guess: the pale wall is not on the map, so its place, 4.6 m by 1.7 m beside the corner of the wing, and its depth;
the exact places of the stubs. u runs south, v west (franciscan.GRID).
"""
import math

from dominican_kit import arc, disc
from franciscan_kit import DARK, SLATE, STONE, TILE, WOOD, bare, band
from sight_kit import DOWN

PALE, EDGE = 'plaster_old__beb9ab', 'plaster_old__cfc9ba'
# Metres from the west wing and height: the hole, and the crumbled top of the wall under the eave.
HOLE = ((1.15, 51.0), (1.0, 53.2), (1.12, 55.2), (1.5, 55.45), (1.62, 56.3), (2.35, 56.45), (2.6, 55.8), (3.05, 55.5),
        (3.3, 54.7), (3.85, 54.2), (4.1, 53.3), (4.35, 51.0))
TOP = ((0, 58.75), (.35, 58.7), (.55, 58.95), (1.0, 58.6), (1.35, 58.68), (1.6, 59.02), (2.3, 59.05), (2.55, 59.32), (3.2, 59.3),
       (3.4, 59.55), (4.3, 59.6), (4.4, 59.8), (5.0, 59.8))
SHEETS = ((0, 3.3), (.5, 2.9), (.6, 3.4), (1.1, 2.5), (1.5, 2.6), (1.6, 1.8), (2.2, 2.1), (2.35, 1.2), (3.0, 1.45), (3.15, .7),
          (3.8, .85), (3.95, .1), (4.4, .2), (4.5, -.3), (5.0, -.3))       # how far in from the wall the slate begins
THICK = .8


def broken_arm(m, grid, arm, cut, eave, pitch, low):
    """The last `cut` metres of the north arm. Behind the hole and the crumbled top all is dark and closed."""
    f = grid.frame((arm, 0), (arm, -cut))
    m.solid(f.a, f.b, .4, low, eave)
    s = lambda t: t - cut / 2
    if not m.full:
        f.wall(m, STONE, -cut / 2, cut / 2, low, eave - .04)
        f.shape(m, DARK, [(s(t), h) for t, h in HOLE[::3] + HOLE[-1:]], .04)
    else:
        ragged_wall(m, f, s, low)
        dark = eave + pitch * THICK - .1                  # where the darkness meets the slope of the roof
        f.wall(m, DARK, -cut / 2, cut / 2, low, dark, -THICK)
        for t, turn in ((0, 1), (cut, -1)):               # cheeks of the gap
            foot = TOP[0][1] if t == 0 else eave
            m.face(STONE, [f.p(s(t), foot), f.p(s(t), dark), f.p(s(t), dark, -THICK), f.p(s(t), foot, -THICK)],
                   (f.d[0] * turn, 0, f.d[1] * turn))
    ragged_roof(m, grid, arm, cut, eave, pitch)


def ragged_wall(m, f, s, low):
    """The wall round the hole in two pieces, the sides of the hole and the top of the masonry."""
    crown, last = HOLE[4], TOP[5]                         # the pieces meet over the hole
    left = [(0, low), (HOLE[0][0], low), *HOLE[:5], last, *TOP[:5][::-1]]
    right = [(HOLE[-1][0], low), (5.0, low), *TOP[:5:-1], last, crown, *HOLE[5:]]
    for ring in (left, right):
        f.shape(m, STONE, [(s(t), h) for t, h in ring], 0)
    for row, turn in ((HOLE, 1), (TOP, -1)):
        for (t0, h0), (t1, h1) in zip(row, row[1:]):
            side = ((h1 - h0) * turn, (t0 - t1) * turn)
            m.face(STONE, [f.p(s(t0), h0), f.p(s(t1), h1), f.p(s(t1), h1, -THICK), f.p(s(t0), h0, -THICK)],
                   (f.d[0] * side[0], side[1], f.d[1] * side[0]))


def ragged_roof(m, grid, arm, cut, eave, pitch):
    """Slate on both slopes; the sheets of the southern one break off along an uneven line, laths show below."""
    mid, over = arm / 2, .3
    ridge = eave + pitch * mid
    point = lambda u, v, drop=0.0: (*grid.at(u, v)[:1], eave + pitch * min(u, arm - u) - drop, grid.at(u, v)[1])
    south, north = (grid.d[0] * pitch, 1, grid.d[1] * pitch), (-grid.d[0] * pitch, 1, -grid.d[1] * pitch)
    m.face(SLATE, [point(-over, 0), point(-over, -cut), point(mid, -cut), point(mid, 0)], north)
    edge, floor = -over * pitch, eave - over * pitch - .1
    a, b = grid.at(-over, 0), grid.at(-over, -cut)
    m.panel(SLATE, b, a, floor, eave + edge)
    m.lid(WOOD, grid.ring(-over, -cut, 0, 0), floor, DOWN)
    # closes the open end over the roof of the west wing
    m.face(SLATE, [point(-over, 0), point(mid, 0), point(arm - THICK, 0)], (grid.n[0], 0, grid.n[1]))
    if not m.full:
        m.face(SLATE, [point(arm + over, 0), point(arm + over, -cut), point(mid, -cut), point(mid, 0)], south)
        m.panel(SLATE, grid.at(arm + over, 0), grid.at(arm + over, -cut), floor, eave + edge)
        return
    m.face(DARK, [point(arm - THICK, 0, .1), point(arm - THICK, -cut, .1), point(mid, -cut, .1), point(mid, 0, .1)], south)
    for (t0, d0), (t1, d1) in zip(SHEETS, SHEETS[1:]):
        m.face(SLATE, [point(arm - d0, -t0), point(arm - d1, -t1), point(mid, -t1), point(mid, -t0)], south)
        m.face(WOOD, [point(arm - d0, -t0, .04), point(arm - d1, -t1, .04), point(mid, -t1, .04), point(mid, -t0, .04)],
               tuple(-k for k in south))
        m.face(WOOD, [point(arm - d0, -t0), point(arm - d1, -t1), point(arm - d1, -t1, .04), point(arm - d0, -t0, .04)],
               (grid.d[0], -.2, grid.d[1]))
    # the whole roof ends here: its open end under the slope
    a, b = grid.at(arm - THICK, -cut), grid.at(arm + over, -cut)
    m.face(WOOD, [point(arm - THICK, -cut), point(arm + over, -cut), (b[0], floor, b[1]), (a[0], floor, a[1])],
           (grid.n[0], 0, grid.n[1]))
    for v, reach in ((.45, -.05), (1.25, .2), (2.0, .1), (2.85, .3), (3.65, .25)):
        m.beam(WOOD, point(arm - 3.6, -v, .13), point(arm + reach, -v, .13), .1, .12)
    for d in (.5, 1.3, 2.1):
        m.beam(WOOD, point(arm - d, -.1, .05), point(arm - d, -min(cut, 1.4 + 1.6 * (2.4 - d)), .05), .07, .04)


def west_ruin(m, grid, grade):
    """The pale wall beside the south end of the west wing (guess, see above); one can walk behind it."""
    u0, u1, v0, v1, top = 71.13, 75.7, 11.5, 13.2, 60.7
    walls = grid.sides(u0, v0, u1, v1)                    # to the wing, to the canyon, to the south, to the court
    low = min(grade(*f.at(s)) for f in walls for s in (-1, 1)) - 1.2
    for k, f in enumerate(walls):
        rows = [(.35, 56.7, .8, 2.3, .4, None, EDGE), (.35, 53.0, .8, 1.9, 0, None, EDGE)] if k == 1 else []
        bare(m, f, PALE if k in (1, 2) else STONE, low, top, rows)
        for h0, h1, o in ((-.62, -.42, .1), (-.42, -.2, .24), (-.2, 0, .38)) if m.full else ((-.6, 0, .3),):
            f.block(m, EDGE, -f.length / 2 - o + .01, f.length / 2 + o - .01, top + h0, top + h1 - .005 * k, -.05, o)
        if k == 1:
            band(m, f, EDGE, 55.7, 55.86, .08, -.03)
            for e in (-1, 1) if m.full else ():
                f.block(m, EDGE, *sorted((e * (f.length / 2 - .03), e * (f.length / 2 - .6))), low, top - .62, -.05, .09)
    m.lid(EDGE, grid.ring(u0, v0, u1, v1), top)
    attic(m, walls[1], top - .02)
    # a small lean-to of tile between the scroll and the court
    rise = lambda u, v, h: (grid.at(u, v)[0], top + h, grid.at(u, v)[1])
    line = [rise(u0 + .1, v0 - .35, .06), rise(u1 - .1, v0 - .35, .06), rise(u1 - .1, v1 - .75, .9), rise(u0 + .1, v1 - .75, .9)]
    m.face(TILE, line, (-grid.n[0] * .5, 1, -grid.n[1] * .5))
    for k, e in ((0, -1), (1, 1)):
        p, q = line[k], line[3 - k]
        m.face(TILE, [p, q, (q[0], top - .01, q[2]), (p[0], top - .01, p[2])], (grid.d[0] * e, 0, grid.d[1] * e))
    p, q = line[2], line[3]
    m.face(TILE, [p, q, (q[0], top - .01, q[2]), (p[0], top - .01, p[2])], (grid.n[0], 0, grid.n[1]))
    m.panel(TILE, (line[1][0], line[1][2]), (line[0][0], line[0][2]), top - .01, top + .06)
    m.lid(WOOD, [(p[0], p[2]) for p in line], top - .01, DOWN)


def attic(m, f, y):
    """A rounded hump and a scroll on the cornice, seen from the canyon and from the court."""
    half = f.length / 2
    steps = 8 if m.full else 3
    hump = [(-half + .1, y), (.45, y), (.45, y + .95)] + [(-.7 + 1.0 * math.cos(math.pi * k / steps), y + 1.15 + .55 * math.sin(
        math.pi * k / steps)) for k in range(steps + 1)] + [(-half + .1, y + .75)]
    f.shape(m, PALE, hump, -.05, .6)
    neck = [(.55, y), (half - .1, y), (half - .1, y + .3), (half - .45, y + .65), (half - .5, y + 1.0), (.55, y + 1.3)]
    f.shape(m, PALE, neck, -.12, .5)
    turns = 14 if m.full else 6
    x, h = half - .75, y + 1.72
    f.shape(m, EDGE, disc(x, h, .82, turns), .04, .82)
    if m.full:
        coil = lambda r: [(x + (r - .035 * k) * math.cos(.55 * k - .6), h + (r - .035 * k) * math.sin(.55 * k - .6))
                          for k in range(15)]
        outer, inner = coil(.72), coil(.6)
        for k in range(14):
            f.shape(m, 'plaster_old__9a9487', [outer[k], outer[k + 1], inner[k + 1], inner[k]], .06)
        f.shape(m, PALE, arc(-.7, y + .55, .62, .55, 8), .02, .12)


def court_stubs(m, grid, grade):
    """Two stubs of rubble walls in the court before the west wing (photograph 14)."""
    for u, v0, v1, tall in ((40.3, -.9, -3.9, 1.75), (45.0, -1.2, -4.6, 2.05)):
        f = grid.frame((u, v0), (u, v1))
        half, low = f.length / 2, min(grade(*f.a), grade(*f.b)) - .9
        ground = grade(*f.at(0))
        line = ((half, .75), (half - .35, .95), (half - .5, 1.0), (half - .9, .9), (.35, .97), (.1, .8), (-.5, .86), (-.7, .62),
                (-half + .4, .66), (-half + .3, .4), (-half, .36)) if m.full else ((half, .9), (-half, .5))
        f.shape(m, STONE, [(-half, low), (half, low)] + [(s, ground + tall * k) for s, k in line], .4, .8)
        m.solid(f.a, f.b, .4, low, ground + tall)
