"""The four wreaths of the common grave as photograph a-shev-26/03 (2017) shows them, no two alike.

Left: a loose, almost black net of twigs, big red roses in the middle, pink ones low at the right. Middle: a ring of
fir with red flowers on the rim over a dark net. Right: a pointed oval 1.05 m high on wire legs, large orange lilies
round the edge, white ones inside, yellow-green in the middle, a violet band. Rear left: white and blue flowers.
Left out: the ribbons in colours of flags.
"""
import math
import random

from sight_kit import shade

FIR, NET, WIRE = 'plain__23402c', 'plain__20282a', 'metal_painted__3a3d3a'
RED, PINK, ORANGE, WHITE = 'plain__c03a42', 'plain__c8347a', 'plain__e08a45', 'plain__dfe0e6'
YELLOW, GREEN, BLUE, BAND = 'plain__d2a02c', 'plain__6f9a3a', 'plain__5e84c0', 'plain__6b4668'


class Wreath:
    """A wreath that leans back on a stone: `at(x, y, out)`, x and y from -1 to 1 inside its pointed oval."""

    def __init__(self, m, f, s, o, y, half, foot, lean=.2, tip=.3):
        self.m, self.f, self.s, self.o, self.y = m, f, s, o, y
        self.half, self.foot, self.lean, self.tip = half, foot, lean, tip
        self.dice = random.Random(round(s * 100))

    def at(self, x, y, out=0.0):
        rs, ry = self.half
        return self.f.p(self.s + rs * x * (1 - self.tip * max(0.0, y)), self.y + self.foot + ry * (1 + y),
                        self.o - self.lean * (1 + y) / 2 + out)

    def both(self, mat, pts):
        for sign in (1, -1):
            self.m.face(mat, pts, tuple(sign * v for v in self.f.out))

    def twigs(self, mat, count, inner, outer, long, wide, low=-1.0):
        """Needles strewn between two ovals: each a thin leaf that points outwards and up."""
        for k in range(count):
            r = math.sqrt(inner ** 2 + (outer ** 2 - inner ** 2) * self.dice.random())
            a = 2.39996 * k
            x, y = r * math.cos(a), r * math.sin(a)
            if y < low:
                continue
            turn = a + self.dice.uniform(-.9, .9)
            dx, dy, out = math.cos(turn), math.sin(turn), self.dice.uniform(.0, .05)
            rs, ry = self.half
            tip = self.at(x + dx * long / rs, y + dy * long / ry, out + .03)
            side = [self.at(x + dx * long * .4 / rs - dy * w / rs, y + dy * long * .4 / ry + dx * w / ry, out + .015)
                    for w in (wide, -wide)]
            self.both(shade(mat, (.8, 1.15, 1.6)[k % 3]), [self.at(x, y, out), side[0], tip, side[1]])

    def ring(self, mat, r, thick, count=18):
        turns = [2 * math.pi * k / count for k in range(count)]
        pts = [self.at(r * math.cos(a), r * math.sin(a)) for a in turns]
        for a, b in zip(pts, pts[1:] + pts[:1]):
            self.m.beam(mat, a, b, thick)

    def petals(self, mat, c, size, count, rise, turn, wide=.5, tint=1.0):
        """Petals round the point c = (x, y, out): the tips stand `rise` ahead of the heart."""
        x, y, z = self.at(*c)
        d, n = self.f.d, self.f.n
        point = lambda a, r, o: (x + d[0] * math.cos(a) * r + n[0] * o, y + math.sin(a) * r,
                                 z + d[1] * math.cos(a) * r + n[1] * o)
        for k in range(count):
            a = turn + 2 * math.pi * k / count
            pts = [point(a, size * .08, 0), point(a - wide, size * .72, rise * .8), point(a, size, rise),
                   point(a + wide, size * .72, rise * .8)]
            self.m.face(shade(mat, tint * (1 if k % 2 else .88)), pts, self.f.out)

    def lily(self, mat, c, size, heart=YELLOW, turn=0.0):
        if not self.m.full:
            return self.spot(mat, c, size)
        self.petals(mat, c, size, 6, size * .28, turn, .36)
        self.petals(heart, (c[0], c[1], c[2] + .012), size * .3, 4, size * .1, turn, .7)

    def rose(self, mat, c, size, turn=0.0):
        """A full round rose: three rows of petals, the inner ones closed to a bud."""
        if not self.m.full:
            return self.spot(mat, c, size)
        for r, ahead, count, tint in ((1, .1, 6, 1.0), (.78, .42, 5, .9), (.5, .7, 4, .78), (.26, .9, 3, .62)):
            spot = c[0], c[1], c[2] + size * ahead * .45
            self.petals(mat, spot, size * r, count, size * .4, turn + r * 7, .72, tint)

    def spot(self, mat, c, size):
        """A flower from afar."""
        rs, ry = self.half
        self.both(mat, [self.at(c[0] + size * a / rs, c[1] + size * b / ry, c[2] + .05)
                        for a, b in ((-1, 0), (0, -1), (1, 0), (0, 1))])

    def sheet(self, mat, r, out=-.02):
        """What fills the oval behind the flowers."""
        self.both(mat, [self.at(r * math.cos(math.pi * k / 6), r * math.sin(math.pi * k / 6), out) for k in range(12)])

    def skirt(self, mat, wide, high):
        """The bundle of twigs that the wreath stands on."""
        count = 40 if self.m.full else 6
        for k in range(count):
            a = 2 * (k + .5) / count - 1
            top = self.foot / self.half[1]
            foot = self.f.p(self.s + a * wide, self.y + .005, self.o + .04 + .07 * (k * .618 % 1))
            head = [self.at(a * .35 + w, -1 - top + high / self.half[1], .02) for w in (-.09, .09)]
            self.both(shade(mat, (.8, 1.2, 1.6)[k % 3]), [foot, *head])


def dark(m, f, s, o, y):
    w = Wreath(m, f, s, o, y, (.31, .5), .12)
    if m.full:
        w.twigs(NET, 330, .0, .95, .15, .017)
        w.twigs(NET, 170, .72, 1.0, .13, .02)
        w.twigs('plain__2c6b4a', 26, 0, .4, .14, .012)
        w.ring(NET, .8, .035)
    else:
        w.sheet(NET, 1)
    w.skirt(NET, .2, .3)
    for k, (a, b, size) in enumerate(((-.22, .08, .075), (.12, .16, .085), (.38, .1, .07), (.24, -.08, .07),
                                      (.52, -.12, .075))):
        w.rose(RED, (a, b, .08), size, k)
    for k, (a, b, mat) in enumerate(((.55, -.44, PINK), (.72, -.38, PINK), (-.42, -.24, RED), (.22, -.27, RED),
                                     (-.85, -.36, PINK), (-.45, -.72, RED), (-.12, -.7, RED))):
        w.rose(mat, (a, b, .06), .05, k)
    if m.full:
        w.twigs(GREEN, 16, .1, .5, .1, .018)


def ringed(m, f, s, o, y):
    w = Wreath(m, f, s, o, y, (.29, .43), .12, .2, .35)
    if m.full:
        w.ring(FIR, .85, .05)
        w.twigs(FIR, 230, .75, .98, .1, .014)
        w.twigs(NET, 130, .0, .75, .12, .014, -1)
    else:
        w.sheet(FIR, 1)
    w.skirt(NET, .2, .3)
    for k in range(10):
        a = math.pi * (.5 + .2 * k)
        w.lily(RED, (.92 * math.cos(a), .92 * math.sin(a), .07), .058, 'plain__7c1f28', k)
    for k, (a, b, mat) in enumerate(((-.4, .12, RED), (.0, .1, RED), (.42, .12, RED), (-.2, -.06, GREEN),
                                     (.22, -.08, WHITE), (.0, -.2, WHITE), (.38, -.22, RED), (.12, -.3, YELLOW))):
        w.rose(mat, (a, b, .07), .042, k)


def lilies(m, f, s, o, y):
    w = Wreath(m, f, s, o, y, (.3, .43), .17, .2, .35)
    w.sheet(shade(FIR, 1.25), .86)
    if m.full:
        w.twigs(FIR, 170, .5, .95, .1, .014)
        for a in (-.45, -.25, .25, .45):
            foot = f.p(s + a * .42, y - .01, o + .05)
            m.beam(WIRE, foot, w.at(a, -.8, .0), .012)
        band = [(.62 * math.cos(2 * math.pi * k / 16), .1 + .82 * math.sin(2 * math.pi * k / 16)) for k in range(16)]
        for k, (p, q) in enumerate(zip(band, band[1:] + band[:1])):
            r = lambda v, by: (v[0] * by, .1 + (v[1] - .1) * by)
            w.both(shade(BAND, .85 + .3 * (k % 2)), [w.at(*r(p, .93), .115), w.at(*r(q, .93), .125),
                                                    w.at(*r(q, 1.12), .125), w.at(*r(p, 1.12), .115)])
    for k in range(10):
        a = math.pi * (.5 + .2 * (k + .5))
        w.lily(ORANGE, (1.0 * math.cos(a), .95 * math.sin(a), .06), .085, 'plain__d9642a', k)
    for k in range(9):
        a = math.pi * 2 * k / 9 + .5
        w.lily(WHITE, (.55 * math.cos(a), .08 + .58 * math.sin(a), .06), .075, 'plain__c9cce0', k * .7)
    for k, (a, b, mat) in enumerate(((-.1, .2, GREEN), (.18, .12, YELLOW), (-.08, -.08, GREEN), (.2, -.12, YELLOW),
                                     (.04, -.26, YELLOW), (.03, .42, GREEN))):
        w.lily(mat, (a, b, .085), .052, YELLOW, k)


def pale(m, f, s, o, y):
    w = Wreath(m, f, s, o, y, (.22, .36), .12, .2, .2)
    w.sheet(shade(FIR, .9), .8)
    if m.full:
        w.twigs(FIR, 110, .6, .95, .09, .014)
    w.skirt(NET, .12, .25)
    for k in range(14):
        r, a = .8 * math.sqrt((k + .5) / 14), 2.39996 * k
        w.lily((WHITE, BLUE, WHITE)[k % 3], (r * math.cos(a), .05 + r * math.sin(a), .05), .062, YELLOW, k)
