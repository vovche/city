"""Roofs of the house at Ohiienka street 88: hips of corrugated slate, brown sheets over the corners of the recess."""
import math

from ohiienka_88_parts import BOARD, SHEET, SOFFIT
from old_roofs import Roof, edges, outward
from sight_kit import DOWN

SLATE = ('roof_slate__8b8479', 'roof_slate__949085', 'roof_slate__827b70')
PALE_SLATE = ('roof_slate__9f9b94', 'roof_slate__a8a49c', 'roof_slate__96928a')


class Roofing:
    """A hipped roof of corrugated slate. `wall`: (front, side, where the high wall is, squeeze) of a wing leaning on
    the high part: brown sheets go on over the recess, and behind it the slates stop at the high wall. Its front slope
    is steeper than the flank: the hip is drawn at equal pitch, `squeeze` times too deep, and pressed together."""

    def __init__(self, ring, base, pitch, wall=None):
        self.base, self.wall = base, wall
        ring = [self.press(p, wall[3] if wall else 1) for p in ring]
        lean = ()
        if wall:
            f, side = wall[:2]
            self.front = f.n
            looks = [side * (f.d[0] * n[0] + f.d[1] * n[1]) for _, _, _, _, n in edges(outward(ring))]
            lean = (looks.index(min(looks)),)
        self.roof = Roof(ring, [(0, 0), (1, pitch)], .3, lean)

    def press(self, p, by):
        """A point moved along the depth of the house, `by` times as far from the front."""
        if not self.wall:
            return p
        f = self.wall[0]
        far = ((p[0] - f.c[0]) * f.n[0] + (p[1] - f.c[1]) * f.n[1]) * (by - 1)
        return p[0] + f.n[0] * far, p[1] + f.n[1] * far

    def true(self, p):
        return self.press(p, 1 / self.wall[3]) if self.wall else p

    def parts(self, ring):
        """The ring itself, or its pieces beside the high wall."""
        if not self.wall:
            return [ring]
        f, side, high, _ = self.wall
        s = lambda p: (p[0] - f.c[0]) * f.d[0] + (p[1] - f.c[1]) * f.d[1]
        t = lambda p: -(p[0] - f.c[0]) * f.n[0] - (p[1] - f.c[1]) * f.n[1]
        far = Roof.cut(ring, lambda p: t(p) - 6)
        behind = Roof.cut(far, lambda p: side * s(p) - high + .03) if len(far) > 2 else []
        return [Roof.cut(ring, lambda p: 6 - t(p)), behind]

    def draw(self, m, kind):
        mats = PALE_SLATE if kind == 'high' else SLATE
        for i, face in self.roof.faces():
            for k, ring in enumerate(self.parts([(x, z) for x, _, z in face])):
                if self.wall and k == 0 and len(ring) > 2:
                    f, side, wall = self.wall[:3]
                    over = lambda p: wall - side * ((p[0] - f.c[0]) * f.d[0] + (p[1] - f.c[1]) * f.d[1])
                    self.sheets(m, i, Roof.cut(ring, over))
                    ring = Roof.cut(ring, lambda p: -over(p))
                if len(ring) > 2:
                    self.slope(m, i, ring, mats)
        edge = self.base + self.roof.rise(-.3)
        for ring in self.parts(self.roof.outline()):
            m.lid(SOFFIT, [self.true(p) for p in ring], edge - .09, DOWN)
            c = [sum(p[k] for p in ring) / len(ring) for k in (0, 1)]
            for a, b in zip(ring, ring[1:] + ring[:1]):
                if math.dist(a, b) < .05:
                    continue
                n = (b[1] - a[1], a[0] - b[0])
                sign = 1 if n[0] * (a[0] - c[0]) + n[1] * (a[1] - c[1]) > 0 else -1
                ya, yb = (self.base + self.roof.height(p) - .004 for p in (a, b))
                a, b = self.true(a), self.true(b)
                m.face(BOARD, [(a[0], edge - .09, a[1]), (b[0], edge - .09, b[1]), (b[0], yb, b[1]), (a[0], ya, a[1])],
                       (n[0] * sign, 0, n[1] * sign))

    def sheets(self, m, i, ring):
        """Flat brown sheets beside the slates, over the corner of the recess."""
        if len(ring) > 2:
            high = lambda p: self.base + self.roof.rise(self.roof.inset(i, p)) + .012
            n = self.roof.sides[i][4]
            m.face(SHEET, [(x, high(p), z) for p in ring for x, z in [self.true(p)]], (n[0] * .5, 1, n[1] * .5))

    def slope(self, m, i, ring, mats):
        """Waves 0.18 m apart in rows of sheets; one plane from afar."""
        a, _, _, d, n = self.roof.sides[i]
        rise = self.roof.rise(1) - self.roof.rise(0)
        out = (n[0] * rise, 1, n[1] * rise)
        high = lambda p: self.base + self.roof.rise(self.roof.inset(i, p))
        if not m.full:
            m.face(mats[0], [(x, high(p), z) for p in ring for x, z in [self.true(p)]], out)
            return
        along = lambda p: (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]
        inset = lambda p: self.roof.inset(i, p)
        flank = self.wall and abs(n[0] * self.front[0] + n[1] * self.front[1]) < .5
        half, deep = .09 * (self.wall[3] if flank else 1), 1.72 if self.wall else 1.45
        lows, highs = [along(p) for p in ring], [inset(p) for p in ring]
        for row in range(math.floor((min(highs) + .3) / deep), math.ceil((max(highs) + .3) / deep)):
            band = Roof.cut(ring, lambda p: inset(p) + .3 - row * deep)
            band = Roof.cut(band, lambda p: (row + 1) * deep - inset(p) - .3)
            for k in range(math.floor(min(lows) / half), math.ceil(max(lows) / half)) if len(band) > 2 else ():
                strip = Roof.cut(band, lambda p: along(p) - k * half)
                strip = Roof.cut(strip, lambda p: (k + 1) * half - along(p)) if len(strip) > 2 else strip
                if len(strip) > 2:
                    wave = lambda p: .022 * (1 if k % 2 else -1) * (1 - 2 * (along(p) / half - k))
                    lift = lambda p: .02 * (1 - (inset(p) + .3 - row * deep) / deep)
                    sheet = [(x, high(p) + wave(p) + lift(p), z) for p in strip for x, z in [self.true(p)]]
                    m.face(mats[(k // 12 + row * 2) % 3], sheet, out)
