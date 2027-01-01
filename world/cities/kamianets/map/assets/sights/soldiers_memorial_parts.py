"""Concrete, iron and plants of the common grave: slabs of names, whitewashed kerbs, the low
fence, ferns, flowers (photographs c12-hrush-74/01 to 03)."""
import math
import random

from memory_square_parts import drawn, wedge
from sight_kit import UP, lathe
from swan_lake_parts import noise

BLACK, PLATE, LIME = 'plaster_worn__26272b', 'plaster_worn__85868a', 'plaster_worn__e6e6e2'
GILT, TWIG, IRON = 'plain__cda845', 'plain__dcc673', 'metal_painted__1f2124'
FERN, GREEN, SOIL = ('plain__6a9a3f', 'plain__86ae4e', 'plain__548334'), 'plain__4c7a34', 'floor_plaster_worn__5d4f42'
PETALS = ('plain__6b3f7c', 'plain__b56b9a', 'plain__d8cfdc')


class Plot:
    """Axes of a plot: at(a, b) is a metres along `way` and b metres to its right; `level` the drawn ground there."""

    def __init__(self, grade, c, way):
        n = math.hypot(*way)
        self.grade, self.c, self.u = grade, c, (way[0] / n, way[1] / n)
        self.v = (-self.u[1], self.u[0])

    def at(self, a, b):
        return tuple(self.c[k] + self.u[k] * a + self.v[k] * b for k in (0, 1))

    def level(self, a, b):
        return drawn(self.grade, *self.at(a, b))

    def ring(self, a0, a1, b0, b1):
        return [self.at(a, b) for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1))]


def leaning(plot, a, b, wide, long, y0, y1, h):
    """Corners of a slab whose foot lies towards +b at the height y0 and whose head at y1; h: over its plane."""
    return [(*plot.at(a + p * wide / 2, b + q * long / 2), (y0 if q > 0 else y1) + h) for p,
            q in ((-1, 1), (1, 1), (1, -1), (-1, -1))]


def box(m, mat, low, high):
    """A body between two rings of (x, z, height)."""
    top, foot = ([(x, h, z) for x, z, h in ring] for ring in (high, low))
    middle = [sum(p[k] for p in top) / 4 for k in range(3)]
    m.face(mat, top, UP)
    for k in range(4):
        i = (k + 1) % 4
        m.face(mat, [foot[k], foot[i], top[i], top[k]],
               ((top[k][0] + top[i][0]) / 2 - middle[0], 0, (top[k][2] + top[i][2]) / 2 - middle[2]))


OAK = [(-1, -.2), (-.62, -.12), (-.5, .2), (-.3, .1), (-.16, .42), (.08, .2), (.3, .42), (.42, .16), (.72, .3),
       (1, .02),
       (.66, -.18), (.5, -.1), (.34, -.4), (.1, -.14), (-.12, -.36), (-.28, -.12), (-.6, -.24)]


def names(m, plot, seed, rows, framed=True):
    """A slab of concrete chips in a black bed, its foot towards +b: rows of gilt lines too small to read, a twig."""
    a, b, wide, long = 0, 0, 1.02, 1.42
    y = plot.level(0, 0)
    y0, y1 = y + .14, y + .28
    base = [(x, z, y - .4) for x, z, _ in leaning(plot, a, b, wide, long, 0, 0, 0)]
    box(m, BLACK, base, leaning(plot, a, b, wide, long, y0, y1, 0))
    shift = .0 if framed else -.035                          # one slab lies within its frame, the other upon it
    inner = (.84, 1.2) if framed else (.94, 1.27)
    lift = .022 if framed else .05
    plate = leaning(plot, a, b + shift, *inner, y0 + .01, y1 - .01, lift)
    box(m, PLATE, [(x, z, h - .03) for x, z, h in plate], plate)
    m.solid(plot.at(a, b - long / 2), plot.at(a, b + long / 2), wide / 2, y - .3, y + .3)
    if not m.full:
        return

    def put(s, t):
        """s across, t from the head (0) to the foot (1) of the plate."""
        x, z = plot.at(a + s * inner[0] / 2, b + shift + (t - .5) * inner[1])
        return x, y1 - .01 + (y0 - y1 + .02) * t + lift + .014, z
    dice = random.Random(seed)
    for k in range(rows):
        t = .1 + .76 * k / (rows - 1)
        cuts = [(-.82, -.82 + dice.uniform(.3, .36))]
        s = -.42
        for long_ in (dice.uniform(.3, .46), dice.uniform(.24, .4), dice.uniform(.36, .5)):
            cuts.append((s, min(.86, s + long_)))
            s += long_ + .06
        for p, q in cuts:
            m.face(GILT, [put(p, t - .005), put(q, t - .005), put(q, t + .005), put(p, t + .005)], UP)
    twig = [put(.02 + .22 * u, .935 - .058 * v) for u, v in OAK]
    heart = [sum(p[k] for p in twig) / len(twig) for k in range(3)]
    for p, q in zip(twig, twig[1:] + twig[:1]):
        m.face(TWIG, [heart, p, q], UP)
    if framed:
        star_ = [put(.03 * (1 if k % 2 == 0 else .42) * math.sin(math.pi * k / 5),
                     .05 - .021 * (1 if k % 2 == 0 else .42)
                     * math.cos(math.pi * k / 5)) for k in range(10)]
        for p, q in zip(star_, star_[1:] + star_[:1]):
            m.face(GILT, [put(0, .05), p, q], UP)


def kerb(m, plot, *points, high=.1, half=.06):
    """A whitewashed kerb of blocks about a metre long that follows the ground."""
    for p, q in zip(points, points[1:]):
        long = math.dist(p, q)
        count = max(1, round(long / (1.0 if m.full else 2.5)))
        for k in range(count):
            e0, e1 = ((k + .006 * (k > 0)) / count, (k + 1 - .006 * (k < count - 1)) / count)
            ends = [tuple(v + (w - v) * e for v, w in zip(p, q)) for e in (e0, e1)]
            ys = [plot.level(*e) for e in ends]
            tip = .012 * noise(k, long) if m.full else 0
            wedge(m, LIME, plot.at(*ends[0]), plot.at(*ends[1]), [v - .3 for v in ys], [v + high - tip for v in ys],
                  half)


def fence(m, plot, a, b0, b1):
    """The low black fence along b: posts with white knobs, two rails, a saltire with a lozenge between them."""
    count = round(abs(b1 - b0) / 2.0)
    spots = [(a, b0 + (b1 - b0) * k / count) for k in range(count + 1)]
    ys = [plot.level(*p) for p in spots]
    for p, y in zip(spots, ys):
        x, z = plot.at(*p)
        m.beam(IRON, (x, y - .3, z), (x, y + .6, z), .07)
        if m.full:
            lathe(m, LIME, (x, z), y + .6, [(.02, 0), (.036, .03), (.03, .06), (.006, .1)], 8)
    for (p, y), (q, w) in zip(zip(spots, ys), zip(spots[1:], ys[1:])):
        def at(t, h):
            x, z = plot.at(a, p[1] + (q[1] - p[1]) * t)
            return x, y + (w - y) * t + h, z
        for h in (.12, .54):
            m.beam(IRON, at(0, h), at(1, h), .035)
        lines = (((0, .54), (.32, .33), (.5, .13)), ((0, .13), (.32, .33), (.5, .53)),
                 ((1, .54), (.68, .33), (.5, .13)), ((1, .13), (.68, .33), (.5, .53)))
        for line in lines if m.full else ():
            for e, g in zip(line, line[1:]):
                m.beam(IRON, at(*e), at(*g), .018)
        m.solid(plot.at(*p), plot.at(*q), .05, min(y, w) - .2, max(y, w) + .62)


def both(m, mat, pts, out):
    for sign in (1, -1):
        m.face(mat, pts, tuple(v * sign for v in out))


def fern(m, c, y, size, high, seed, fronds=6):
    """A plant of feathered leaves that bow outwards: pairs of pointed leaflets on a bent rib."""
    for k in range(fronds):
        turn = math.tau * (k + .7 * noise(seed, k)) / fronds
        d, s = (math.cos(turn), math.sin(turn)), (-math.sin(turn), math.cos(turn))
        tall, reach = high * (.7 + .3 * noise(k, seed, 2)), size * (.7 + .4 * noise(k, seed, 3))
        rib = lambda t: (c[0] + d[0] * reach * t ** 1.5, y + tall * (1.25 * t - .25 * t ** 3),
                         c[1] + d[1] * reach * t ** 1.5)
        mat = FERN[(k + seed) % 3]
        for j in range(5):
            t = .3 + .15 * j
            root, far = rib(t), rib(t + .1)
            wide = size * .42 * math.sin(math.pi * (.25 + .15 * j)) + .01
            for e in (1, -1):
                tip = tuple(p + w for p, w in zip(rib(min(1.05, t + .13)),
                                                  (s[0] * wide * e, -.25 * wide, s[1] * wide * e)))
                both(m, mat, [root, tip, far], (-d[0] * .5, 1, -d[1] * .5))
        both(m, mat, [rib(.0), tuple(p + .012 * w for p, w in zip(rib(.5), (s[0], 0, s[1]))), rib(1.02)],
             (-d[0], .6, -d[1]))


def columbine(m, c, y, high, seed):
    """A tall thin flower over a tuft of leaves."""
    for k in range(3):
        a = 2.1 * k + seed
        d = (math.cos(a), math.sin(a))
        tip = (c[0] + d[0] * .09, y + high * (1 - .18 * k), c[1] + d[1] * .09)
        m.beam(GREEN, (c[0], y, c[1]), tip, .008)
        mat = PETALS[(seed + k) % 5 % 3]
        for j in range(3):
            e = a + 2.1 * j
            p, q = ((tip[0] + .045 * math.cos(e + w), tip[1] - .03, tip[2] + .045 * math.sin(e + w)) for w in (-.7, .7))
            both(m, mat, [(tip[0], tip[1] + .035, tip[2]), p, q], (math.cos(e), .4, math.sin(e)))
