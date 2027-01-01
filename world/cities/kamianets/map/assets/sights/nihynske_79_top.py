"""The big roof of Nihynske shose 79 and its blank wing at the north end."""
import math

from nihynske_79_parts import (ANNEX, BASE, BELT, EAVE, FASCIA, GAS, HIGH, RIDGE, TRIM, WALL, ZINC, Wall, downpipe,
                               glaze, pipe, sill, slope, sweep)
from sight_kit import DOWN, UP, outline
from skoro_kit import Win

WING = 3.2                                         # metres of the wing beyond the north wall


def main_roof(m, ring, main):
    """Corrugated slate, hipped. guess: 20 degrees, for even from the far side of the yard only its edge shows."""
    big, y = [], BASE + EAVE + .03
    n = len(ring)
    for k in range(n):
        p, a, b = (Wall(ring[j % n], ring[(j + 1) % n], BASE) for j in (k - 1, k, k + 1))
        big.append(tuple(a.a[j] + (p.n[j] + a.n[j]) * .6 for j in (0, 1)))
    sides = [Wall(big[k], big[(k + 1) % n], BASE) for k in range(n)]
    half = min(f.length for f in sides) / 2
    for f in sides:
        slope(m, f, y, lambda s, f=f: min(s, f.length - s, half))
    f, rise = sides[0], half * .364
    ridge = [(*f.at(s, -half), y + rise + .05) for s in (half, f.length - half)]
    hips = [(0, 0, 0), (f.length, 0, 1), (0, -2 * half, 0), (f.length, -2 * half, 1)]
    for s, o, k in hips if m.full else ():
        x, z = f.at(s, o)
        m.beam(RIDGE, (x, y + .05, z), (ridge[k][0], ridge[k][2], ridge[k][1]), .24, .08)
    if m.full:
        m.beam(RIDGE, *((x, h, z) for x, z, h in ridge), .26, .08)
        for s, high, arms in ((4.5, 11.4, 2), (8.2, 10.9, 1), (10.1, 12.3, 3)):       # aerials of photograph 02
            m.beam(ZINC, main.p(s, 9.3, -4), main.p(s, high, -4), .04)
            for k in range(arms):
                m.beam(ZINC, main.p(s - .45, high - .2 - .3 * k, -4), main.p(s + .45, high - .2 - .3 * k, -4), .025)
    eave = [(o, h + BASE) for o, h in ((0, 7.66), (.52, 7.67), (.52, 7.8), (0, 7.81))]
    sweep(m, FASCIA, ring, eave if m.full else eave[:3], True)
    if m.full:
        sweep(m, ZINC, ring, [(o, h + BASE) for o, h in (
            (.53, 7.72), (.62, 7.68), (.68, 7.78), (.66, 7.78), (.53, 7.74))], True)


def annex(m, grade):
    """The blank wing at the north end, a step lower; its roof falls a little to the north.

    The fit of photograph 02 meets the map in the 2.7 m it stands back, but its west wall is 3.2 m long with the
    shaded north wall behind the corner; the map draws it to 6.3 m. guess: all but its west wall."""
    nw, ne, se, sw = outline(ANNEX)
    part = WING / math.dist(nw, sw)
    nw, ne = (tuple(q[j] + (p[j] - q[j]) * part for j in (0, 1)) for p, q in ((nw, sw), (ne, se)))
    lows = [7.3, 7.02]
    for a, b in ((nw, sw), (ne, nw), (se, ne)):
        f = Wall(a, b, BASE)
        foot = min(grade(*f.at(s)) for s in (0, f.length)) - .9 - BASE
        wins = [Win(f.length / 2, HIGH, 1.0, 1.4, .1)] if a == ne else []
        f.sheet(m, WALL, 0, f.length, foot, lows[1], wins, deep=.24)
        for w in wins:
            glaze(m, f, w)
            sill(m, f, w)
        m.solid(f.at(0, -.3), f.at(f.length, -.3), .3, BASE + foot, BASE + lows[1])
        if a != ne:
            tall = f.length if a == nw else 0
            m.face(WALL, [f.p(0, lows[1]), f.p(f.length, lows[1]), f.p(tall, lows[0])], f.out)
        else:
            downpipe(m, f, f.length - .25, lows[1] + .1, grade(*f.at(f.length, .3)) - BASE)
        if a == nw and m.full:
            west_wall(m, f, grade)
    west, deep = Wall(nw, sw, BASE), math.dist(nw, ne) + .35
    rim = [west.p(s, lows[k], o) for s, k, o in (
        (-.6, 1, .35), (west.length, 0, .35), (west.length, 0, -deep), (-.6, 1, -deep))]
    lid = [(x, h + .16, z) for x, h, z in rim]
    m.face(RIDGE, lid, UP)
    m.face(FASCIA, rim, DOWN)
    for k, n in enumerate((west.n, west.d, [-v for v in west.n], [-v for v in west.d])):
        q = (k + 1) % 4
        m.face(FASCIA, [rim[k], rim[q], lid[q], lid[k]], (n[0], 0, n[1]))
    belt = [(o, y + BASE + .2) for o, y in BELT]
    sweep(m, TRIM, [se, ne, nw, sw], belt if m.full else belt[::3])


def west_wall(m, f, grade):
    """Bare stones where the plaster fell, the iron box and the gas pipe of the wing; photograph 02."""
    g = grade(*f.at(1.2, .2)) - BASE
    f.shape(m, 'limestone_slab__8f8a80', [(.04, g - .1), (1.1, g - .1), (1.14, .5), (1.0, .54), (.96, .76),
                                          (.8, .74), (.78, .46), (.04, .42)], .015)
    f.block(m, 'metal_painted__3b3a31', 1.15, 2.55, BASE + g - .3, BASE + .45, .1, .8)
    f.block(m, 'metal_painted__46443a', 1.1, 2.6, BASE + .45, BASE + .51, .06, .86)
    pipe(m, f, GAS, [(0, 3.3, .1), (f.length, 3.3, .1)], .045)
