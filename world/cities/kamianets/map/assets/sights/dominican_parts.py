"""The bell tower of the Dominican church above its portal (see dominican.py).

Heights are metres above the pavement of Dominikanska Street. They were measured on
photographs whose cameras were found from the corners of the houses on the map.
"""
import math

from dominican_kit import (BLACK, BRICK, COPPER, GOLD, IRON, LEAD, PALE, PINK, RED, RUBBLE, STONE, arc, arch_band, disc, leaf,
                           ring_band, wall, y)
from dominican_portal import portal
from sight_kit import Frame, Hole, ball, balustrade, statue, vase
from sky import crucifix

NICHE = 'plaster_worn__b9705e'


class Tier:
    """A storey of the tower: a rectangle 2w x 2d round `c` (s, o) of the frame of the front."""

    def __init__(self, front, w, d, o):
        self.front, self.w, self.d, self.o = front, w, d, o

    def at(self, s, t):
        return self.front.at(s, self.o + t)

    def faces(self, grow=0.0):
        w, d = self.w + grow, self.d + grow
        ring = [self.at(-w, d), self.at(w, d), self.at(w, -d), self.at(-w, -d)]
        return [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]

    def slab(self, m, mat, y0, y1, grow):
        m.box(mat, self.at(0, 0), self.front.d, self.w + grow, self.d + grow, y0, y1, bottom=True)

    def corners(self, m, mat, y0, y1, inner, grow):
        """The same block on every corner, from `inner` metres before it to `grow` metres past it."""
        half, back = (inner + grow) / 2, (inner - grow) / 2
        for p in (-1, 1):
            for q in (-1, 1):
                m.box(mat, self.at(p * (self.w - back), q * (self.d - back)), self.front.d, half, half, y0, y1, bottom=True)


def capital(m, f, s, y0, half, height, mat=RED):
    """Two scrolls under a slab."""
    if not m.full:
        return
    f.block(m, mat, s - half, s + half, y(y0), y(y0 + height), .02, .36)
    f.block(m, PALE, s - half - .1, s + half + .1, y(y0 + height - .16), y(y0 + height), .02, .46)
    if m.full:
        for e in (-1, 1):
            f.shape(m, PALE, disc(s + e * half, y(y0 + height * .42), .2, 10), .48, .4)


def pilaster(m, f, s, y0, y1, half, mat, cap=.75, out=.2):
    f.block(m, mat, s - half, s + half, y(y0), y(y1 - cap if m.full else y1), -.05, out)
    capital(m, f, s, y1 - cap, half, cap)


def apron(m, f, tier):
    """Lead between the cornice of the portal and the tower."""
    a, b = f.length / 2 + .2, tier.w
    front, back = tier.o + tier.d, tier.o - tier.d
    m.face(LEAD, [f.p(-a, y(9.74), .5), f.p(a, y(9.74), .5), f.p(b, y(10.4), front), f.p(-b, y(10.4), front)],
           (f.n[0], 1, f.n[1]))
    for e in (-1, 1):
        out = (e * f.d[0], 1.5, e * f.d[1])
        m.face(LEAD, [f.p(e * a, y(9.74), .5), f.p(e * a, y(9.74), back), f.p(e * b, y(10.4), back),
                      f.p(e * b, y(10.4), front)], out)
        f.block(m, PALE, min(e * a, e * (b - .3)), max(e * a, e * (b - .3)), y(9.35), y(9.72), back, -.31)


def first_tier(m, front, tier):
    """Pilasters on pedestals, belfry windows, a round tablet under a cornice that rises in an arch."""
    steps = 14 if m.full else 6
    for k, f in enumerate(tier.faces()):
        bell = (0, y(14.95), 1.35, 2.7, .3, 'louvre')
        niche = (0, y(10.75), 1.6, 2.35, .8, 'sash')
        south = k == 1
        wall(m, RUBBLE if south else PINK, f, y(9.0), y(21.1), [bell] + ([niche] if k == 0 else []) if k != 2 else (),
             trim=None, deep=.5)
        gable = [(-2.15, y(21.1)), (2.15, y(21.1))] + arc(0, y(21.1), 2.1, 1.65, 10 if m.full else 4)[1:-1]
        f.shape(m, PINK, gable, 0, .9)
        arch_band(m, f, PALE, 0, y(21.1), 1.95, 1.5, .22, .22, 1.1)
        arch_band(m, f, PALE, 0, y(21.12), 2.17, 1.72, .26, .5, 1.4)
        x = f.length / 2 - 1.08
        for e in (-1, 1):
            f.block(m, BRICK if south else PINK, e * x - .5, e * x + .5, y(10.9), y(13.0), -.05, .26)
            f.block(m, PALE, e * x - .62, e * x + .62, y(13.0), y(13.35), -.05, .44)
            pilaster(m, f, e * x, 13.35, 20.25, .4, BRICK if south else PALE)
        if k != 2:
            medallion(m, f, y(19.95), k != 1)
            f.block(m, PALE, -.75, .75, y(14.72), y(14.92), 0, .16)
        if south and m.full:
            patches(m, f)
        elif m.full:
            edge = f.length / 2 - .06                     # stone laid bare along the corner
            f.shape(m, RUBBLE, [(edge - .45, y(10.95)), (edge, y(10.95)), (edge, y(15.2)), (edge - .3, y(14.6)),
                                (edge - .4, y(12.8))], .025)
    tier.slab(m, PALE, y(9.9), y(10.9), .3)
    tier.corners(m, PINK, y(20.3), y(21.12), 1.6, .3)
    tier.corners(m, PALE, y(20.25), y(20.5), 1.65, .38)
    tier.corners(m, PALE, y(21.1), y(21.35), 1.72, .5)
    tier.corners(m, PALE, y(21.35), y(21.65), 1.85, .78)
    m.lid(LEAD, [f.a for f in tier.faces(-.05)], y(21.62))
    f = tier.faces()[0]
    for e in (-1, 1):
        f.block(m, PALE, min(e * .82, e * 1.12), max(e * .82, e * 1.12), y(10.9), y(12.35), -.05, .3)
        f.block(m, PALE, min(e * .76, e * 1.3), max(e * .76, e * 1.3), y(12.35), y(12.55), -.05, .42)
    arch_band(m, f, PALE, 0, y(12.55), .84, .72, .34, .5, .55)
    f.block(m, PALE, -.42, .42, y(13.1), y(13.95), -.05, .75)
    statue(m, f.at(0, .4), y(13.95), 2.2, look=f.n)


def medallion(m, f, h, hanging):
    """A sunk disc in a round moulding with a cross of two bars; carving hangs under it and climbs over it."""
    steps = 16 if m.full else 6
    ring_band(m, f, PALE, 0, h, .68, .92, .2, .22, steps)
    f.shape(m, 'plaster_worn__c4b496', disc(0, h, .7, steps), .045)          # before the plaster of the south face
    if not m.full:
        return
    ring_band(m, f, PALE, 0, h, .62, .7, .1, .1, steps)
    bar = 'plaster_worn__e6dcc6'
    f.block(m, bar, -.05, .05, h - .48, h + .48, .0, .11)
    for low, half in ((.14, .24), (-.14, .24)):
        f.block(m, bar, -half, half, h + low - .045, h + low + .045, .0, .1)
    for turn, size in ((-.3, .3), (.8, .24), (1.57, .3), (2.34, .24), (3.44, .3), (-1.57, .42)) if hanging else ():
        leaf(m, f, RED, 0, h - 1.22, turn, size, .02, .36, .4)
    for i in range(4) if hanging else ():
        leaf(m, f, STONE, 0, h + .96 + .2 * i, 1.57 + (.7 if i % 2 else -.7) * (i < 3), .34, .02, .4, .4)


def patches(m, f):
    """Plaster that is left on the bare south face (photo 02)."""
    for ring in ([(-3.12, 11), (-2.75, 11), (-2.68, 20.2), (-3.12, 20.2)],
                 [(-1.95, 19.2), (-1.0, 18.9), (-.2, 19.0), (.6, 18.8), (.9, 20.5), (.5, 21.9), (-.9, 22.1), (-1.9, 21.6)],
                 [(-1.95, 13.7), (-1.5, 14.0), (-.9, 15.2), (-.95, 16.2), (-1.95, 16.7)],
                 [(1.2, 18.6), (1.95, 17.6), (1.95, 19.6)]):
        f.shape(m, PINK, [(s, y(h)) for s, h in ring], .025)


def second_tier(m, tier):
    """The narrower storey: a sunk niche with a dark window, its arch on imposts and jambs, Corinthian pilasters
    and a balustrade."""
    for f in tier.faces():
        half = f.length / 2
        niche = [Hole(0, y(22.95), 2.3, 4.2, 1.15, back=NICHE, deep=.5)] if m.full else ()
        f.wall(m, PINK, -half, half, y(21.6), y(28.3), 0, niche)
        f.wall(m, 'plain__15130f', -.67, .67, y(23.4), y(25.65), -.46 if m.full else .05)
        for e in (-1, 1) if m.full else ():
            f.block(m, PALE, min(e * .67, e * .85), max(e * .67, e * .85), y(23.3), y(25.65), -.52, -.36)
            f.block(m, PALE, min(e * 1.13, e * 1.4), max(e * 1.13, e * 1.4), y(22.95), y(25.8), -.05, .1)
            f.block(m, PALE, min(e * 1.09, e * 1.47), max(e * 1.09, e * 1.47), y(25.8), y(26.02), -.05, .18)
        if m.full:
            f.block(m, PALE, -.95, .95, y(25.65), y(25.9), -.52, -.28)
            f.block(m, PALE, -1.45, 1.45, y(22.75), y(22.95), -.05, .16)
        arch_band(m, f, PALE, 0, y(26.0), 1.13, 1.13, .26, .12, .17)
        for e in (-1, 1):
            pilaster(m, f, e * (half - .66), 22.5, 28.3, .33, PALE)
        balustrade(m, PALE, f.at(-half + .4, .1), f.at(half - .4, .1), y(29.8), 1.0, post=1.6, ends=False)
    tier.slab(m, PALE, y(21.7), y(22.5), .16)
    tier.slab(m, PALE, y(28.3), y(28.55), .16)
    tier.slab(m, PINK, y(28.54), y(29.1), .1)
    tier.slab(m, PALE, y(29.1), y(29.42), .34)
    tier.slab(m, PALE, y(29.41), y(29.8), .6)
    tier.corners(m, PALE, y(29.79), y(30.9), .5, .3)
    vase(m, tier.at(-tier.w + .25, tier.d - .25), y(30.88), 1.4)


def loft(m, mat, c, d, rows):
    """A square body with cut corners through [(half width, height, share of the corner cut off), ...]."""
    def ring(half, _, cut=.3):
        k = half * (1 - cut)
        pts = [(-k, half), (k, half), (half, k), (half, -k), (k, -half), (-k, -half), (-half, -k), (-half, k)]
        return [(c[0] + d[0] * s - d[1] * o, c[1] + d[1] * s + d[0] * o) for s, o in pts]
    for below, above in zip(rows, rows[1:]):
        low, high = ring(*below), ring(*above)
        (r0, h0), (r1, h1) = below[:2], above[:2]
        for k in range(8):
            j = (k + 1) % 8
            pts = [(p[0], y(h), p[1]) for p, h in ((low[k], h0), (low[j], h0), (high[j], h1), (high[k], h1))]
            mid = (sum(p[0] for p in pts) / 4 - c[0], sum(p[2] for p in pts) / 4 - c[1])
            out = math.hypot(*mid) or 1
            slope = (r0 - r1) / max(h1 - h0, .01)
            m.face(mat, pts, (mid[0] / out, max(-3, min(3, slope)), mid[1] / out))


def cupola(m, tier):
    """The black metal top: a belfry on a flared foot, three swept steps, a copper ball and a cross."""
    c, d = tier.at(0, 0), tier.front.d
    loft(m, BLACK, c, d, [(2.2, 29.7), (2.25, 30.6), (2.75, 30.9, .1), (2.75, 31.1, .1), (2.45, 31.2, .14), (2.15, 31.38, .2),
                          (1.95, 31.72, .26), (1.84, 32.2), (1.8, 32.7), (1.8, 34.3), (1.9, 34.4), (2.15, 34.75),
                          (2.15, 34.87), (1.7, 35.1), (1.3, 35.6), (1.12, 36.3), (1.36, 36.42), (1.36, 36.55),
                          (.85, 36.9), (.64, 37.6), (.8, 37.7), (.8, 37.83), (.46, 38.2), (.38, 38.9), (.1, 39.1)])
    steps = 8 if m.full else 3
    for f in Tier(tier.front, 1.81, 1.81, tier.o).faces():
        f.shape(m, 'metal_painted__4a4d55', [(-.6, y(32.1)), (.6, y(32.1))] + arc(0, y(32.8), .6, .6, steps), .04, .1)
        f.shape(m, 'metal_painted__4a4d55', disc(0, y(33.95), .3, 12 if m.full else 6), .04, .1)
        if m.full:
            arch_band(m, f, BLACK, 0, y(32.8), .62, .62, .13, .1, .2)
            arch_band(m, f, BLACK, 0, y(34.45), .85, .35, .16, .45, .6)
            for k in range(7):
                f.block(m, BLACK, -.58, .58, y(32.15 + k * .16), y(32.21 + k * .16), .0, .09)
            for e in (-1, 1):
                f.block(m, BLACK, e * .92 - .1, e * .92 + .1, y(32.3), y(34.35), -.05, .09)
    ball(m, COPPER, (c[0], y(39.5), c[1]), .46, 12 if m.full else 6)
    ball(m, GOLD, (c[0], y(40.1), c[1]), .2, 8 if m.full else 5)
    a, b = tier.at(-.78, 0), tier.at(.78, 0)
    d = ((b[0] - a[0]) / 1.56, (b[1] - a[1]) / 1.56)
    crucifix(m, IRON, c, y(40.1), d, 2.8, [(2.0, .78)], .15)
    for x, h, z in ((a[0], 42.1, a[1]), (b[0], 42.1, b[1]), (c[0], 42.9, c[1])) if m.full else ():
        ball(m, IRON, (x, y(h), z), .14, 6)


def tower(m, front, low, grade):
    """`front`: the wall line of the portal on the street, the tower stands a metre behind it."""
    one, two = Tier(front, 3.45, 3.2, -4.2), Tier(front, 3.1, 2.85, -4.2)
    portal(m, front, low, grade)
    for e in (-1, 1):
        a, b = front.at(e * front.length / 2, 0), front.at(e * front.length / 2, -7.4)
        m.panel(PINK, *((a, b) if e > 0 else (b, a)), low, y(9.4))
    apron(m, front, one)
    first_tier(m, front, one)
    second_tier(m, two)
    cupola(m, two)
    m.solid(front.at(-front.length / 2, -.4), front.at(front.length / 2, -.4), .4, low, y(20))
