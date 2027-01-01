"""Sculpture of the alley by Swan Lake: the two cherubs who kiss, a bird in flight, the wrought scrolls of the rail.

The cherubs are measured off alley/07 (100 pixels there = .113 m): in `Figure` f runs towards the partner, h up from the
top of the capital and s to the figure's right, all in hundreds of those pixels.
"""
import math

from alley_angels_stone import SNOW, curve, drape, rock, wing
from castle_kit import cross, unit
from swan_lake_parts import noise

RUST = 'metal_painted__6b4836'
UNIT = .113


def blend(a, u, x, v, y):
    return tuple(a[i] + u[i] * x + v[i] * y for i in range(3))


def limb(m, mat, rows, side, sides=10, soft=True):
    """A rounded limb through rows of ((x, y, z), half width along `side`, half depth); the ends are domes when `soft`."""
    sides = sides if m.full else 5
    if soft and m.full:
        (p, a, b), (q, c, d) = rows[0], rows[1]
        back = unit(tuple(v - w for v, w in zip(p, q)))
        r = min(a, b)
        head = [(blend(p, back, r * .75, back, 0), a * .4, b * .4), (blend(p, back, r * .45, back, 0), a * .8, b * .8)]
        (p, a, b), (q, c, d) = rows[-1], rows[-2]
        on = unit(tuple(v - w for v, w in zip(p, q)))
        r = min(a, b)
        rows = head + list(rows) + [(blend(p, on, r * .45, on, 0), a * .8, b * .8),
                                    (blend(p, on, r * .75, on, 0), a * .4, b * .4)]
    loops, u = [], side
    for k, (p, a, b) in enumerate(rows):
        d = unit(tuple(v - w for v, w in zip(rows[min(k + 1, len(rows) - 1)][0], rows[max(k - 1, 0)][0])))
        along = sum(v * w for v, w in zip(u, d))
        if abs(along) > .97:
            u, along = (0.0, 1.0, 0.0), d[1]
        u = unit(tuple(v - along * w for v, w in zip(u, d)))
        v = cross(d, u)
        loop = []
        for j in range(sides):
            c, s = math.cos(2 * math.pi * j / sides), math.sin(2 * math.pi * j / sides)
            loop.append((blend(p, u, c * a, v, s * b), unit(blend((0, 0, 0), u, c * b, v, s * a))))
        loops.append((loop, d))
    for (low, _), (high, _) in zip(loops, loops[1:]):
        for j in range(sides):
            four = (low[j], low[(j + 1) % sides], high[(j + 1) % sides], high[j])
            m.face(mat, [q[0] for q in four], tuple(sum(q[1][i] for q in four) for i in range(3)),
                   normals=[q[1] for q in four] if m.full else None)
    for (loop, d), sign in ((loops[0], -1), (loops[-1], 1)):
        m.face(mat, [q[0] for q in loop], tuple(sign * v for v in d))


class Figure:
    """Places a figure at (x, z) `c` over the height y; `look` is where it faces, `k` metres to a unit."""

    def __init__(self, m, mat, c, y, look, k):
        self.m, self.mat, self.c, self.y, self.look, self.k = m, mat, c, y, look, k
        self.side = (-look[1], 0.0, look[0])

    def p(self, f, h, s=0.0):
        (dx, dz), k = self.look, self.k
        return self.c[0] + (dx * f - dz * s) * k, self.y + h * k, self.c[1] + (dz * f + dx * s) * k

    def limb(self, rows, sides=10, soft=True, mat=None):
        """Rows of (f, h, s, half width to the sides[, half depth])."""
        limb(self.m, mat or self.mat, [(self.p(*r[:3]), r[3] * self.k, r[-1] * self.k) for r in rows], self.side, sides, soft)

    def lump(self, f, h, s, r, sides=6, tall=None, wide=None, soft=True):
        """An egg, smooth or hewn: half sizes `r` ahead, `tall` up and `wide` to the sides."""
        sides = sides if self.m.full else 5
        tiers, (dx, dz) = max(3, sides // 2 + 1), self.look
        size = r, tall or r, wide or r

        def at(i, j):
            a, b = 2 * math.pi * j / sides, math.pi * (i / tiers - .5)
            v = math.cos(b) * math.cos(a), math.sin(b), math.cos(b) * math.sin(a)
            n = [q / w for q, w in zip(v, size)]
            return (self.p(f + v[0] * size[0], h + v[1] * size[1], s + v[2] * size[2]),
                    unit((dx * n[0] - dz * n[2], n[1], dz * n[0] + dx * n[2])))
        for i in range(tiers):
            for j in range(sides):
                four = at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)
                four = four[:3] if i + 1 == tiers else four[1:] if not i else four
                self.m.face(self.mat, [q[0] for q in four], tuple(sum(q[1][k] for q in four) for k in range(3)),
                            normals=[q[1] for q in four] if self.m.full and soft else None)

    def hand(self, f, h, s, up=.12):
        """An open palm that points ahead, four fingers and a thumb."""
        self.limb([(f - .16, h - .03, s, .13, .1), (f + .1, h + up * .4, s, .17, .1)], 8)
        for k in range(4) if self.m.full else ():
            w = s - .13 + .087 * k
            self.limb([(f + .16, h + up * .5, w, .055), (f + .3, h + up * 1.3, w, .048)], 5)
        if self.m.full:
            self.limb([(f - .02, h + .08, s, .06), (f + .06, h + .24, s, .05)], 5)


def body(g, spine):
    """Trunk, legs and the cloth round the hips; `spine` holds (f, h, half width, half depth) from the shoulders down."""
    g.limb(curve([(f, h, 0, w, d) for f, h, w, d in spine[:5]][::-1], 2), 14)
    (f0, h0, w0, d0), knee, foot = spine[4:]
    for s in (-1, 1):                                     # plump legs, the feet in the stone
        g.limb([(f0, h0 + .1, .29 * s, .34, d0 * .92), (knee[0], knee[1], .31 * s, .31, knee[3]),
                (foot[0], foot[1], .33 * s, .24, foot[3])], 9)
    drape(g, spine[3], spine[4])


def head(g, f, h, lip):
    """Round head with full cheeks and pursed lips; (f, h) its middle, `lip` the tip of the mouth."""
    g.lump(f - .04, h + .05, 0, .78, 18, .75, .72)
    if not g.m.full:
        return
    for s in (-1, 1):
        g.lump(f + .27, h - .24, .24 * s, .43, 11, .37, .38)  # cheeks
        g.lump(f + .59, h + .03, .27 * s, .1, 7)        # closed eyes under the brow
        g.limb([(f + .66, h + .17, .1 * s, .05), (f + .62, h + .21, .28 * s, .05), (f + .5, h + .17, .45 * s, .035)], 5)
        g.limb([(f - .06, h - .1, .67 * s, .07, .12), (f - .02, h + .04, .71 * s, .06, .11)], 6)
    g.lump(lip[0] - .3, lip[1] - .2, 0, .2, 9, .17, .24)    # chin
    g.limb([(f + .6, h + .1, 0, .08), (lip[0] - .15, lip[1] + .24, 0, .09)], 7)                             # nose
    g.limb([(f + .45, lip[1] + .02, 0, .3, .24), (lip[0] - .2, lip[1], 0, .17, .15)], 9)                      # the pout
    for d in (.05, -.05):
        g.limb([(f + .45, lip[1] + d, 0, .16, .09), (lip[0] - .07, lip[1] + d, 0, .1, .06)], 8)


def scarf_cherub(m, c, y, look):
    """The curly one: one arm back with a rose and the scarf that flies from its neck, the other hand held out."""
    g = Figure(m, SNOW, c, y, look, UNIT)
    rock(g)
    body(g, [(-1.05, 4.2, .56, .4), (-1.14, 3.75, .7, .6), (-1.36, 3.08, .7, .76), (-1.7, 2.5, .66, .66), (-1.95, 1.95, .56, .5),
             (-1.95, 1.25, .3, .42), (-1.85, .72, .24, .3)])
    g.limb([(-1.05, 4.2, 0, .44, .4), (-.92, 4.62, 0, .36, .36)], 9)
    head(g, -.82, 5.12, (-.02, 4.84))
    g.limb([(-.98, 4.08, .56, .33), (-1.55, 3.56, .82, .31), (-2.16, 2.98, .95, .27)], 9)              # near arm, bent back
    g.limb([(-2.18, 2.98, .95, .27), (-2.32, 3.16, .97, .23), (-2.12, 3.36, .96, .19)], 8)
    g.limb([(-1.02, 4.08, -.56, .32), (-1.16, 3.35, -.86, .27), (-.95, 2.8, -.8, .22), (-.62, 2.66, -.62, .15)], 9)
    g.hand(-.48, 2.68, -.6)
    g.limb([(-1.0, 4.86, .5, .1, .14), (-1.5, 5.0, .62, .1, .2), (-2.02, 4.84, .7, .1, .28), (-2.2, 4.42, .76, .1, .27),
            (-2.12, 3.95, .84, .1, .22), (-2.0, 3.5, .93, .1, .16)], 9)                             # the scarf
    if not m.full:
        return
    g.limb([(-1.0, 4.6, .3, .1, .2), (-1.55, 4.7, .36, .09, .3), (-1.86, 4.3, .44, .09, .34), (-1.9, 3.85, .6, .09, .26)], 8)
    for d in (-.2, 0, .2):                                # folds of the scarf
        g.limb([(-1.45, 5.0 + d * .7, .72, .04), (-2.0 - d * .6, 4.86 + d, .81, .05), (-2.2 - d * 1.1, 4.42 + d * .2, .87, .055),
                (-2.13 - d * .8, 3.95, .94, .05), (-2.0 - d * .5, 3.55, 1.02, .04)], 5)
    g.limb(curve([(-2.05, 2.1, .62, .05, .09), (-2.2, 1.6, .74, .05, .1), (-2.0, 1.1, .8, .05, .1), (-2.1, .72, .92, .05, .1),
                  (-1.75, .56, .95, .05, .09)], 2), 6)                                  # its end falls over the stone
    for k in range(50):                                   # curls
        up, a = 1 - 1.25 * (k + .5) / 50, 2.4 * k
        r = math.sqrt(max(0, 1 - up * up))
        f, s = r * math.cos(a), r * math.sin(a)
        if f < .55 - .5 * (up < .45):
            g.lump(-.86 + .62 * f, 5.17 + .65 * up, .62 * s, .22 + .06 * noise(k, 7), 6, .2 + .07 * noise(k, 8))
    g.lump(-2.2, 3.2, 1.2, .14, 7)                        # the rose
    for k in range(8):
        a, r = 2 * math.pi * k / 5 + .3 * (k > 4), (.17, .1)[k > 4]
        g.limb([(-2.2 + r * math.cos(a), 3.2 + r * math.sin(a), 1.19 + .06 * (k > 4), .09, .05),
                (-2.2 + r * 1.3 * math.cos(a + .7), 3.2 + r * 1.3 * math.sin(a + .7), 1.21 + .06 * (k > 4), .07, .04)], 6)


def winged_cherub(m, c, y, look):
    """The one with wings of a butterfly, its hair combed back into a knot."""
    g = Figure(m, SNOW, c, y, look, UNIT)
    rock(g)
    body(g, [(-1.34, 4.2, .56, .4), (-1.4, 3.75, .7, .6), (-1.54, 3.08, .7, .76), (-1.82, 2.55, .66, .66), (-1.98, 1.95, .56, .5),
             (-1.92, 1.25, .3, .42), (-1.78, .72, .24, .3)])
    g.limb([(-1.32, 4.2, 0, .44, .4), (-1.18, 4.62, 0, .36, .36)], 9)
    head(g, -1.1, 5.12, (-.26, 4.84))
    g.limb([(-1.33, 4.08, -.56, .33), (-1.76, 3.62, -.8, .31), (-1.96, 3.22, -.88, .27), (-2.05, 2.68, -.86, .2),
            (-2.1, 2.4, -.8, .13, .17)], 9)                                                       # its hand on the thigh
    for k in range(4) if m.full else ():
        g.limb([(-2.23 + .09 * k, 2.34, -.82, .055), (-2.22 + .1 * k, 2.06 - .02 * (k % 3), -.8, .045)], 5)
    g.limb([(-1.33, 4.08, .56, .32), (-1.46, 3.35, .86, .27), (-1.2, 2.74, .8, .22), (-.85, 2.45, .6, .15)], 9)
    g.hand(-.68, 2.44, .6)
    for s in (-1, 1):
        wing(g, s)
    if not m.full:
        return
    g.lump(-1.86, 5.38, 0, .2, 8)                         # the knot of hair and the strands that run to it
    g.lump(-2.0, 5.2, .1, .15, 7)
    for k in range(13):
        s = -.6 + 1.2 * k / 12
        top = math.sqrt(1 - (s / .72) ** 2) * .66
        g.limb([(-.72 - .5 * abs(s), 5.16 + top * .9, s * .95, .08), (-1.12, 5.2 + top, s, .1),
                (-1.52, 5.18 + top * .8, s * .85, .1), (-1.84, 5.36, s * .2, .07)], 6)


def bird(m, c, y, look, k=1.0):
    """A swan in flight, neck stretched and wings raised, cut and beaten out of sheet metal."""
    g = Figure(m, RUST, c, y, look, k)
    g.limb([(-.3, .03, 0, .05, .03), (-.16, 0, 0, .1, .08), (.04, -.01, 0, .115, .1), (.2, .03, 0, .07, .065),
            (.42, .06, 0, .032), (.6, .07, 0, .028), (.66, .07, 0, .038), (.76, .05, 0, .012)], 8, soft=False)
    for s in (-1, 1):
        back = -.035 - .235 * s                              # one wing sweeps ahead, the other one back
        g.limb(curve([(.1, .05, .05 * s, .03, .13), (.03 - back * .4, .15, .2 * s, .024, .125),
                      (-.07 - back * 1.1, .27, .33 * s, .018, .09),
                      (-.16 - back * 1.7, .36, .39 * s, .008, .035)], 2), 6, soft=False)


def scroll(m, mat, at, c, r, turn, way, thick=.014):
    """A spiral of iron in the plane `at(s, y)`: from its heart `c` outwards for a turn and a half, ending at angle `turn`."""
    points = []
    for k in range(11):
        t = k / 10
        a = turn - way * 3 * math.pi * (1 - t)
        q = r * (.18 + .82 * t)
        points.append((c[0] + q * math.cos(a), c[1] + q * math.sin(a)))
    wire(m, mat, at, points, thick)
    return points[-1]


def wire(m, mat, at, points, thick=.014):
    out = unit(cross(tuple(q - p for p, q in zip(at(0, 0), at(1, 0))), (0.0, 1.0, 0.0)))
    limb(m, mat, [(at(*p), thick * .6, thick * .6) for p in points], out, 4, soft=False)
