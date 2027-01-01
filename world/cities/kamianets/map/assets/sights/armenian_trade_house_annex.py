"""The rubble annex at the eastern end of the Armenian trade house, which the map leaves out, and the way down to its cellar.

Photographs 01, 03 and 11: 7 m along the street, 13 m deep, narrower at its southern end, walls 4.4 m high, a stone window with a
mullion over the lean-to. The tiled roof is steep above and flattens to the eave; its ridge falls a metre to the south, with a
tin point at each end; a chimney stands low by the south-eastern corner. guess: the southern side.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, ring
from armenian_trade_house_kit import BELT, DARK_TILE, DARK_WOOD, IRON, OCHRE, PLINTH, QUOIN, RUBBLE, TILE, WHITE, lattice
from armenian_trade_house_roof import CHIMNEY, TIN

FRAME, STONES = 'stone_plinth__cbc3b0', 'stone_rubble__a49b86'


def annex(m, f, y, grade):
    """East of the house. Its northern wall stands .3 m behind the street front; `at` counts from the western corner."""
    at = lambda s: f.length / 2 - s
    w, e, n, deep = 22.45, 29.7, -.3, -13.4
    ring_ = [f.at(at(e), n), f.at(at(w), n), f.at(at(w - .45), deep), f.at(at(e - 1.25), deep)]
    foot, wall = min(grade(*p) for p in ring_) - 1.0, y + 4.45
    north, east, south = Frame(ring_[0], ring_[1]), Frame(ring_[3], ring_[0]), Frame(ring_[2], ring_[3])
    lights = [Hole(north.length / 2 - (26.03 - w) + k * .39, y + 2.05, .62, 1.35, back='glass__20282e', deep=.22)
              for k in (-1, 1)]
    north.wall(m, RUBBLE, -north.length / 2, north.length / 2, foot, wall, 0, lights)
    panes = [Hole(east.length / 2 - s, y + 1.2, 1.0, 1.75, .18, back='glass__20282e', deep=.35) for s in (4.0, 8.8)]
    east.wall(m, RUBBLE, -east.length / 2, east.length / 2, foot, wall, 0, panes)
    south.wall(m, RUBBLE, -south.length / 2, south.length / 2, foot, wall)
    for g in (north, east, south):
        m.solid(g.at(-g.length / 2, -.2), g.at(g.length / 2, -.2), .25, foot, wall)
    annex_roof(m, ring_, wall)
    # the street wall of the house runs on for half a metre in front of the annex
    f.block(m, OCHRE, at(23.2), at(22.5), foot, y + 3.8, n - .1, -.01)
    f.block(m, PLINTH, at(23.2) - .03, at(22.5), foot, y + .5, n - .1, .05)
    f.block(m, WHITE, at(23.2) - .06, at(22.5), y + 3.8, y + BELT, n - .1, .14)
    if m.full:
        for h, long in ((1.0, .3), (1.6, .5), (2.4, .3), (3.0, .45)):
            f.block(m, QUOIN, at(23.2) - .012, at(23.2) + long, y + h, y + h + .28, n - .1, .012)
        c = north.length / 2 - (26.03 - w)                     # stone window
        for s0, s1, h0, h1 in ((-.92, .92, 1.87, 2.05), (-.86, .86, 3.4, 3.58), (-.86, -.7, 2.05, 3.4), (.7, .86, 2.05, 3.4),
                               (-.08, .08, 2.05, 3.4)):
            north.block(m, FRAME, c + s0, c + s1, y + h0, y + h1, -.12, .07)
        for h in lights:
            lattice(m, north, h.s, h.y, h.w, h.h, -.08, 'metal_painted__5d3a30', .22, 1.2, .022)
        for h in panes:
            lattice(m, east, h.s, h.y, h.w, h.h, -.12, IRON, .3, 1.3, .02, lambda q: h.y + h.h - .14)
    cellar(m, north, north.length / 2 - (25.6 - w), y, grade)


def meet(f, d, g, e):
    """The point `d` metres behind the wall line f and `e` metres behind g."""
    turn = f.d[0] * g.d[1] - f.d[1] * g.d[0]
    (x0, z0), (x1, z1) = f.at(0, -d), g.at(0, -e)
    t = ((x1 - x0) * g.d[1] - (z1 - z0) * g.d[0]) / turn
    return x0 + f.d[0] * t, z0 + f.d[1] * t


def annex_roof(m, ring_, wall):
    """Slopes to the north, east and south, each broken once; in the west the roof dies on the wall of the house."""
    north, west, south, east = (Frame(ring_[k], ring_[(k + 1) % 4]) for k in range(4))
    y0 = wall - .22
    rows = []                                                  # north-east, north-west, south-west, south-east
    for d, e, h, g in ((-.42, -.42, y0, y0), (1.0, .9, y0 + .66, y0 + .6), (3.2, 1.9, y0 + 2.5, y0 + 1.5)):
        points = meet(east, d, north, d), meet(west, 0, north, d), meet(west, 0, south, e), meet(east, d, south, e)
        rows.append([(x, high, z) for (x, z), high in zip(points, (h, h, g, g))])
    for low, top in zip(rows, rows[1:]):
        for a, b, g in ((0, 1, north), (3, 0, east), (2, 3, south)):
            up = (g.n[0], 1, g.n[1])
            m.face(TILE, [low[a], low[b], top[b]], up)
            m.face(TILE, [low[a], top[b], top[a]], up)
    a, b, c, d = rows[0]
    drop = lambda p: (p[0], p[1] - .09, p[2])
    for p, q, g in ((a, b, north), (d, a, east), (c, d, south)):
        m.face(TILE, [drop(p), drop(q), q, p], g.out)
    m.lid(DARK_WOOD, [(p[0], p[2]) for p in rows[0]], y0 - .09, DOWN)
    p, q, r, s = rows[2]
    lift = lambda e: (e[0], e[1] + .15, e[2])
    m.face(TILE, [p, lift(q), s], UP)
    m.face(TILE, [s, lift(q), lift(r)], UP)
    if not m.full:
        return
    over = lambda e: (e[0], e[1] + .04, e[2])
    for k in (0, 3):
        for low, top in zip(rows, rows[1:]):
            m.beam(DARK_TILE, over(low[k]), over(top[k]), .2, .13)
    for one, two in ((q, p), (p, s), (s, r)):
        m.beam(DARK_TILE, over(one), over(two), .2, .13)
    for e in (p, s):                                           # tin points at both ends of the ridge
        ring(m, IRON, (e[0], e[2]), [(.1, e[1]), (.05, e[1] + .35), (.01, e[1] + .75)], 6)
    small_dormer(m, east, east.length / 2 - 4.0, y0 + .42 * .465, .465)
    stack(m, east, -east.length / 2 + 1.15, y0)


def stack(m, f, s, y0, half=.7, top=1.45):
    """The low chimney by the south-eastern corner under a gable of tin."""
    o = -1.2
    m.box(CHIMNEY, f.at(s, o), f.d, half, .36, y0 - .3, y0 + top)
    for side in (-1, 1):
        for sign in (-1, 1):                                   # both faces of the sheet
            m.face(TIN, [f.p(s - half - .12, y0 + top, o + side * .48),
                         f.p(s + half + .12, y0 + top, o + side * .48),
                         f.p(s + half + .12, y0 + top + .38, o), f.p(s - half - .12, y0 + top + .38, o)],
                   (f.n[0] * side * sign, sign, f.n[1] * side * sign))
    for e, sign in ((s - half, -1), (s + half, 1)):            # the ends under the sheet
        m.face('plain__231d19', [f.p(e, y0 + top, o - .36), f.p(e, y0 + top, o + .36), f.p(e, y0 + top + .1, o + .36),
                                 f.p(e, y0 + top + .36, o), f.p(e, y0 + top + .1, o - .36)], (f.d[0] * sign, 0, f.d[1] * sign))


def small_dormer(m, f, s, y0, pitch, half=.85, high=.6):
    """A blind half-round under a sheet of tin on the eastern slope."""
    o, steps = -.05, 6
    base = y0 + .05 * pitch - .08
    curve = [(half * math.cos(math.pi * k / steps), high * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    for (a, h0), (b, h1) in zip(curve, curve[1:]):
        m.face(TIN, [f.p(s + a, base + h0, o + .1), f.p(s + b, base + h1, o + .1), f.p(s + b, base + h1, o - h1 / pitch - .04),
                     f.p(s + a, base + h0, o - h0 / pitch - .04)], (f.d[0] * (a + b), 1, f.d[1] * (a + b)))
        m.face(WHITE, [f.p(s, base, o), f.p(s + a, base + h0, o), f.p(s + b, base + h1, o)], f.out)
        m.face(DARK_TILE, [f.p(s + a, base + h0, o + .1), f.p(s + b, base + h1, o + .1), f.p(s + b, base + h1, o),
                           f.p(s + a, base + h0, o)],
               (-f.d[0] * (a + b), -1, -f.d[1] * (a + b)))


def cellar(m, f, s, y, grade):
    """The way down to a cellar: a stone curb closed with boards under a tiled lean-to on two posts (photograph 01)."""
    half, out = 1.45, 1.5
    low = min(grade(*f.at(s + q, o)) for q in (-half, half) for o in (0, out))
    high = lambda q, h, o: f.p(s + q, y + h, o)
    m.face(TILE, [high(-half, 1.1, out), high(half, 1.1, out), high(half, 1.8, .01), high(-half, 1.8, .01)], (f.n[0], 1, f.n[1]))
    m.face(DARK_WOOD, [high(-half, 1.03, out), high(half, 1.03, out), high(half, 1.73, .01), high(-half, 1.73, .01)], DOWN)
    m.face(TILE, [high(-half, 1.03, out), high(half, 1.03, out), high(half, 1.1, out), high(-half, 1.1, out)], f.out)
    for k in (-1, 1):
        m.face(DARK_WOOD, [high(k * half, 1.03, out), high(k * half, 1.1, out), high(k * half, 1.8, .01),
                           high(k * half, 1.73, .01)],
               (f.d[0] * k, 0, f.d[1] * k))
    m.solid(f.at(s - half + .1, .65), f.at(s + half - .1, .65), .65, low - .5, y + 1.7)
    if not m.full:
        return
    top = max(grade(*f.at(s + q, o)) for q in (-half, half) for o in (0, out))
    for s0, s1, o0, o1 in ((-half + .15, half - .15, 1.1, 1.35), (-half + .15, -half + .4, .01, 1.1),
                           (half - .4, half - .15, .01, 1.1)):
        f.block(m, STONES, s + s0, s + s1, low - .8, top + .2, o0, o1)
    f.block(m, 'wood_planks__6b5a48', s - half + .4, s + half - .4, top - .1, top + .08, .01, 1.1)
    for q in (-half + .2, half - .2):
        f.block(m, DARK_WOOD, s + q - .05, s + q + .05, top + .1, y + 1.14, out - .28, out - .18)
    f.block(m, DARK_WOOD, s - half + .02, s + half - .02, y + 1.04, y + 1.14, out - .3, out - .17)
