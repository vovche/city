"""What stands before Shevchenka street 25: the wrought iron canopy, the porch with a bow rail, the shop steps."""
import math

from shevchenka_18_parts import IRON, rim
from shevchenka_25_parts import curve
from sight_kit import flight, shade

TILES, STEP, RAIL = 'stone_plinth__8c7a70', 'stone_plinth__9b9488', 'metal_painted__6e3a36'
FLOOR, SHOP = 78.43, 78.5


def canopy(m, w):
    """A ribbed dark sheet on two side frames with stems and leaves of bent iron, a bracket in the middle."""
    s0, s1, wall_y, tip_y, out = .4, 3.98, 82.2, 81.93, 1.05
    sheet = [w.p(s, y, o) for s, y, o in ((s0, wall_y, .0), (s1, wall_y, .0), (s1, tip_y, out), (s0, tip_y, out))]
    m.face('roof_tin__3a3634', sheet, (0, 1, 0))
    m.face('roof_tin__3a3634', [(x, y - .025, z) for x, y, z in sheet], (0, -1, 0))
    rim(m, 'roof_tin__3a3634', sheet, .025)
    if not m.full:
        return
    for k in range(25):
        s = s0 + .02 + (s1 - s0 - .04) * k / 24
        w.line(m, 'roof_tin__2f2b2a', [(s, wall_y + .01, .02), (s, tip_y + .01, out)], .035)
    for y in (81.68, 81.76, 81.84):                         # the bent front bars
        w.line(m, IRON, curve([(s0 + .05, y - .1, .1), (s0 + .12, y - .04, .75), (1.3, y + .03, .98),
                               (2.2, y + .05, 1.0),
                              (3.1, y + .03, .98), (s1 - .12, y - .04, .75), (s1 - .05, y - .1, .1)], 5), .022)
    for s, turn in ((s0 + .06, 1), (s1 - .06, -1)):
        for o in (.05, .15, .27):
            w.line(m, IRON, [(s, 80.4, o), (s, 82.1 - o * .2, o)], .024)
        w.line(m, IRON, [(s, 80.4, .04), (s, 80.4, .28)], .024)
        w.line(m, IRON, curve([(s, 80.52, .3), (s, 80.42, .38), (s, 80.62, .4), (s, 80.95, .3), (s, 81.15, .52),
                              (s, 81.5, .55), (s, 81.75, .85)], 5), .026)
        w.line(m, IRON, curve([(s, 81.0, .3), (s, 81.3, .28), (s, 81.75, .4), (s, 81.9, .34), (s, 81.6, .28)], 5), .022)
        w.line(m, IRON, curve([(s, 81.15, .42), (s, 81.45, .6), (s, 81.4, .85), (s, 81.28, .72), (s, 81.36, .55)], 5),
               .022)
        w.line(m, IRON, curve([(s, 80.95, .36), (s, 81.02, .55), (s, 81.12, .6)], 4), .022)
    w.line(m, IRON, [(2.24, 81.6, .03), (2.24, 82.12, .03)], .035)
    for low, far in ((81.62, .95), (81.8, .7)):
        w.line(m, IRON, curve([(2.24, low, .03), (2.24, low + .2, far * .45), (2.24, 81.94, far)], 5), .022)
    w.block(m, 'metal_painted__9a9c9b', 1.02, 1.1, 81.55, 81.65, -.02, .14)
    w.block(m, 'plain__e8e3d2', 1.0, 1.12, 81.65, 81.82, .06, .18)


def door_porch(m, w, grade):
    """A tiled landing before the heavy door, four steps to the south, the bow rail along the street."""
    s0, s1, out = .3, 3.05, 1.35
    low = min(grade(*w.at(s, o)) for s in (s0, s1) for o in (0, out))
    w.block(m, shade(TILES, .85), s0, s1, low - .8, FLOOR - .05, 0, out - .03)
    w.block(m, TILES, s0 - .02, s1 + .02, FLOOR - .05, FLOOR, .01, out)
    foot = grade(*w.at(4.1, .7))
    count = max(2, round((FLOOR - foot) / .165))
    end = s1 + .3 * count
    flight(m, TILES, w.at(end, .68), w.at(s1, .68), .66, foot, FLOOR, .165, grade)
    m.deck(.62, (*w.at(s1, .68), FLOOR), (*w.at(s0 + .1, .68), FLOOR))
    bow_rail(m, w, s0 + .05, s1 - .3, out - .1)
    m.solid(w.at(s0, out + .08), w.at(s1 - .25, out + .08), .08, low - .5, FLOOR + 1)
    m.solid(w.at(s0 - .1, 0), w.at(s0 - .1, out), .08, low - .5, FLOOR + 1)


def bow_rail(m, w, a, b, o):
    """A green hand-rail bent like a bow; under it a ring with a lily, hanging arcs, curls at both ends."""
    mid, half = (a + b) / 2, (b - a) / 2
    top = lambda s: FLOOR + 1.02 - .2 * ((s - mid) / half) ** 2
    count = 12 if m.full else 3
    hand = [(a - .1 + (b - a + .2) * k / count, top(a - .1 + (b - a + .2) * k / count), o) for k in range(count + 1)]
    w.line(m, 'metal_painted__48705c', hand, .055)
    if not m.full:
        return
    w.line(m, IRON, [(a, FLOOR + .1, o), (b, FLOOR + .1, o)], .03)
    for s in (a, a + .12, mid - .62, mid, mid + .55, mid + .75, b - .12, b):
        w.line(m, IRON, [(s, FLOOR, o), (s, top(s) - .02, o)], .026)
    c = FLOOR + .66
    w.line(m, IRON, [(mid + .22 * math.cos(math.pi * k / 9), c + .29 * math.sin(math.pi * k / 9), o)
                     for k in range(19)], .026)
    for sign in (-1, 1):
        leaf = curve([(mid + sign * .02, c - .16, o), (mid + sign * .06, c + .04, o), (mid + sign * .15, c + .03, o),
                      (mid + sign * .14, c - .06, o)], 5)
        w.line(m, IRON, leaf, .024)
        edge = a if sign < 0 else b
        w.line(m, IRON, curve([(edge, top(edge) - .05, o), (edge + sign * .26, FLOOR + .5, o),
                               (edge + sign * .3, FLOOR + .15, o),
                              (edge + sign * .16, FLOOR + .1, o), (edge + sign * .14, FLOOR + .3, o)], 5), .026)
        w.line(m, IRON, curve([(edge - sign * .1, FLOOR + .3, o), (edge - sign * .25, top(edge) - .1, o),
                              (edge - sign * .45, top(edge) - .16, o), (edge - sign * .4, FLOOR + .58, o)], 5), .024)
    for k in range(4):
        y = FLOOR + .16 + .075 * k
        w.line(m, IRON, curve([(mid - .62, y + .3, o), (mid - .3, y + .08, o), (mid, y, o), (mid + .3, y + .08, o),
                              (mid + .55, y + .3, o)], 4), .02)
    w.block(m, IRON, mid - .025, mid + .025, c + .02, c + .16, o - .025, o + .025)


def shop_steps(m, w, grade):
    """Worn steps from the north to the door of the shop, a block-built landing, a red rail with bellied bars."""
    s0, s1, out = 6.2, 9.25, 1.72
    foot = grade(*w.at(5.0, .9))
    count = max(3, round((SHOP - foot) / .16))
    start = s0 - .29 * count
    low = min(grade(*w.at(s, out)) for s in (s0, s1)) - .8
    w.block(m, 'stone_plinth__87837c', s0, s1, low, SHOP - .07, 0, out - .04)
    w.block(m, 'stone_plinth__8f6a5c', s0, s1 + .02, SHOP - .07, SHOP, .01, out)
    if m.full:
        for k in range(4):
            y = SHOP - .3 - .2 * k
            w.block(m, 'stone_plinth__68645e', s0 + .02, s1 - .02, y, y + .015, out - .06, out - .02)
    flight(m, STEP, w.at(start, .86), w.at(s0, .86), .84, foot, SHOP, .16, grade)
    m.deck(.8, (*w.at(s0, .86), SHOP), (*w.at(s1 - .1, .86), SHOP))
    o = out - .08
    path = [(start + .15, foot + .2, o), (s0, SHOP, o), (s1 - .06, SHOP, o), (s1 - .06, SHOP, .1)]
    for p, q in zip(path, path[1:]):
        rise = lambda r, h: (r[0], r[1] + h, r[2])
        w.line(m, RAIL, [rise(p, .92), rise(q, .92)], .055)
        if not m.full:
            continue
        w.line(m, RAIL, [rise(p, .06), rise(q, .06)], .03)
        long = math.dist(p, q)
        n = (0, 1) if abs(p[2] - q[2]) < .01 else (1, 0)
        bars = max(2, round(long / .17))
        for k in range(bars + 1):
            c = tuple(a + (b - a) * k / bars for a, b in zip(p, q))
            w.line(m, RAIL, [(c[0] + n[0] * t, c[1] + h, c[2] + n[1] * t)
                             for h, t in ((.0, 0), (.1, .06), (.28, .11), (.5, .02), (.92, 0))], .02)
    m.solid(w.at(start + .1, out + .05), w.at(s1, out + .05), .08, low, SHOP + .95)
    m.solid(w.at(s1 + .02, 0), w.at(s1 + .02, out), .08, low, SHOP + .95)
