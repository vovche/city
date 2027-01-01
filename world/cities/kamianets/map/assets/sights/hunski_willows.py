"""The great weeping willows on the north bank of the basin of Hunski krynytsi (see hunski_krynytsi.py).

From photographs (fountain/08, 01, 07 and gunski/16): thick dark trunks which fork low and lean apart, a broad dome of
boughs some 15 to 18 m high, from which tufts of thin twigs hang over each other like thatch, the lowest nearly down to
the ground; narrow leaves, yellow-green in the sun (b1b15c), dark between the tufts (23300c). Three trees west of the jet
grow into one crown, two stand on the north bank behind it, two in the north-east.
The trees of the map end at 13 m and have no willow like these, so they are geometry: a twig is a chain of leaf sprays
which stand by turns on its left and its right, small ones where people walk, larger ones above. The game draws and lights
both sides of a face. Three shapes, each turned and scaled.
The model carries the way 1257412006, a footway between the western trees, which the map goes on drawing.
guess: heights to a metre or two, the boughs, every single twig; the two in the north-east are seen only from afar.
"""
import math
import random

from castle_kit import cross, unit
from sight_kit import UP, Sight

WAY = 1257412006
PALE, FRESH, GREEN, SHADE, DARK = 'plain__a8ab4a', 'plain__888f32', 'plain__626f27', 'plain__46561f', 'plain__333f1a'
BARK = 'wood_raw__5d4c3c'
HIDDEN = 'floor_stone_plinth__6f6c62'
# x, z, height, radius of the crown, turn, shape
TREES = ((587.2, -92.6, 17.0, 6.3, .4, 1), (589.3, -97.0, 18.6, 7.3, 2.3, 2), (594.8, -104.5, 17.6, 7.2, 4.1, 3),
         (607.0, -108.0, 15.0, 6.4, 1.2, 1), (613.0, -108.4, 17.4, 6.7, 3.3, 2), (637.9, -97.2, 17.6, 6.8, 5.2, 3),
         (641.7, -89.6, 15.4, 6.4, .9, 2))
# tufts of a crown: share of the radius, share of the height, how many round it, metres they hang down
TIERS = ((.13, .97, 3, 3.6), (.42, .93, 7, 3.8), (.68, .82, 9, 4.0), (.87, .68, 11, 4.4), (.97, .52, 12, 5.0),
         (.95, .36, 11, 9.0))


def tube(m, mat, rows, sides):
    """A round limb along [((x, y, z), radius), ...] with smooth sides."""
    rings = []
    for k, (p, r) in enumerate(rows):
        d = unit(tuple(b - a for a, b in zip(rows[max(k - 1, 0)][0], rows[min(k + 1, len(rows) - 1)][0])))
        u = unit(cross(d, (.13, .1, 1.0)))
        v = cross(d, u)
        spokes = [tuple(u[i] * math.cos(6.283185 * j / sides) + v[i] * math.sin(6.283185 * j / sides) for i in range(3))
                  for j in range(sides + 1)]
        rings.append([(tuple(p[i] + s[i] * r for i in range(3)), s, (.25 * j, -p[1])) for j, s in enumerate(spokes)])
    for low, high in zip(rings, rings[1:]):
        for j in range(sides):
            quad = (low[j], low[j + 1], high[j + 1], high[j])
            out = tuple(sum(q[1][i] for q in quad) for i in range(3))
            m.face(mat, [q[0] for q in quad], out, [q[2] for q in quad], [q[1] for q in quad])


def twig(m, mat, line, wide, across, light):
    """Leaf sprays by turns on both sides of a hanging line: each a narrow blade that points down and away from it."""
    for k, (a, b) in enumerate(zip(line, line[1:])):
        size = math.dist(a, b)
        side = (1 if k % 2 else -1) * wide * size
        turn = .22 * k
        e = (across[0] * math.cos(turn) - across[1] * math.sin(turn), across[0] * math.sin(turn) + across[1] * math.cos(turn))
        tip = (b[0] + e[0] * side, b[1] - .45 * size, b[2] + e[1] * side)
        out = light if abs(e[0] * light[2] - e[1] * light[0]) > 1e-3 else (e[1], .1, -e[0])
        m.face(mat, [a, b, tip], out, [(p[0], -p[1]) for p in (a, b, tip)], [light] * 3)


def ribbon(m, mat, line, half, across, light, rnd):
    """A twig in the shade: one uneven band with a pointed end, its corners by turns on the left and the right."""
    pts = [line[0]]
    for k, (x, y, z) in enumerate(line[1:-1]):
        w = half * rnd.uniform(.35, 1.2) * (1 if k % 2 else -1)
        pts.append((x + across[0] * w, y, z + across[1] * w))
    pts.append(line[-1])
    for tri in zip(pts, pts[1:], pts[2:]):
        m.face(mat, list(tri), light, [(p[0], -p[1]) for p in tri], [light] * 3)


class Willow:
    """One tree; `others`: the crowns beside it, in whose inside nobody would see its twigs."""

    def __init__(self, m, grade, tree, others):
        self.m, self.grade, self.others = m, grade, others
        self.x, self.z, self.height, self.radius, self.turn, shape = tree
        self.rnd = random.Random(shape)
        self.foot = grade(self.x, self.z)

    def at(self, a, r, y):
        a += self.turn
        return self.x + r * math.cos(a), self.foot + y, self.z + r * math.sin(a)

    def buried(self, p):
        return any(math.hypot(p[0] - x, p[2] - z) < .7 * r * min(1, 2.2 * (1 - (p[1] - self.grade(x, z)) / h) + .1)
                   for x, z, h, r, *_ in self.others if p[1] - self.grade(x, z) < h)

    def hang(self, mat, p, a, reach, drop, low, wide, coarse=1.0, jitter=.45, band=False):
        """A twig from p: over the bough outwards at the bearing `a`, then straight down with a slight sway."""
        rnd, line = self.rnd, [p]
        ground, bend, phase = self.grade(p[0], p[2]) + low, rnd.uniform(-.05, .05), rnd.random() * 6
        d, gone, over = (math.cos(a + self.turn), math.sin(a + self.turn)), 0.0, 0.0
        while gone < drop:
            x, y, z = line[-1]
            step = coarse * (min(.6, .11 + .009 * max(0, y - ground) ** 2) if self.m.full else 1.15)
            y -= step * (min(1, -.25 + 1.6 * over / reach) if over < reach else 1)
            ahead = step * .75 if over < reach * .8 else step * bend
            aside = .05 * step * math.sin(phase + 1.3 * gone)
            line.append((x + d[0] * ahead - d[1] * aside, y, z + d[1] * ahead + d[0] * aside))
            over, gone = over + step * .75, gone + step
            if y < ground:
                break
        view = rnd.uniform(-jitter, jitter)
        out = (d[0] * math.cos(view) - d[1] * math.sin(view), d[0] * math.sin(view) + d[1] * math.cos(view))
        light = unit((out[0], .55 + rnd.uniform(-.25, .25), out[1]))
        across, near = (-out[1], out[0]), len(line)
        if band and self.m.full:                         # near the eyes of a walker only leaves, higher up bands
            near = next((k for k, p in enumerate(line) if p[1] < ground + 4.6), near)
        if band and near > 2:
            ribbon(self.m, mat, line[:near + 1], wide, across, light, rnd)
        if not band or near < len(line) - 1:
            twig(self.m, mat, line[near:] if band else line, .2 if self.m.full else .36, across, light)

    def tufts(self):
        rnd, full = self.rnd, self.m.full
        for tier, (share, high, count, drop) in enumerate(TIERS):
            for k in range(count):
                a = 6.283185 * (k + .5 * (tier % 2) + rnd.uniform(-.3, .3)) / count
                r = self.radius * share * rnd.uniform(.88, 1.1)
                y, tone = self.height * high * rnd.uniform(.95, 1.03), rnd.random()
                seeds = [rnd.random() for _ in range(5)]
                self.tuft(a, r, y, drop * (.8 + .4 * seeds[0]), tier, tone, random.Random(int(seeds[1] * 1e9)))

    def tuft(self, a, r, y, drop, tier, tone, rnd):
        """Twigs which start side by side on the end of a bough: the outer ones lighter, their ends ragged."""
        if self.buried(self.at(a, r, y - .3 * drop)):
            return
        keep, self.rnd = self.rnd, rnd
        count, full = (13, True) if self.m.full else (4, False)
        for k in range(count):
            s = (k + .5) / count * 2 - 1
            along = s * (.95 + .05 * self.radius) * rnd.uniform(.8, 1.2)
            back = rnd.uniform(-.55, .35)
            p = self.at(a + along / max(r, 1.6), max(.1, r + back - .8), y - .35 * s * s + rnd.uniform(-.15, .15))
            pick = tone * .5 + rnd.random() * .6 + .25 * back
            mat = PALE if pick > .62 else FRESH if pick > .3 else GREEN
            band = k % 2 == 1 or not full
            self.hang(mat, p, a + .5 * s, rnd.uniform(.6, 1.15), drop * rnd.uniform(.65, 1.15), rnd.uniform(.8, 2.1),
                      (.1 if full else .3) if band else .34, 1.45 if band and full else 1, band=band)
        self.rnd = keep

    def heart(self):
        """The shade inside: long dark twigs, seen between the tufts."""
        rnd, full = self.rnd, self.m.full
        for k in range(74 if full else 22):
            a, share = 2.39996 * k, .42 + .42 * ((k * .618) % 1)
            y = self.height * (.92 - .42 * share ** 2) * rnd.uniform(.72, 1)
            p = self.at(a, self.radius * share, y)
            if not self.buried(p):
                self.hang(SHADE if k % 3 else DARK, p, a, .7, 14, rnd.uniform(1.4, 3), .17 if full else .3, 1.3, .8, True)

    def limbs(self):
        """A thick trunk that leans, three stems from its fork, boughs up to the tufts."""
        rnd, full = self.rnd, self.m.full
        low, thick = min(self.grade(self.x + i, self.z + j) for i in (-.7, .7) for j in (-.7, .7)) - self.foot, self.height / 32
        fork = 1.9 + .8 * rnd.random()
        trunk = [(self.at(0, 0, low - .8), thick * 1.55), (self.at(0, 0, .1), thick * 1.35), (self.at(0, .05, .8), thick * 1.02),
                 (self.at(0, .22, fork + .35), thick * .98)]
        tube(self.m, BARK, trunk if full else trunk[1:], 9 if full else 4)
        for k in range(3):
            a, r = 2.1 * k + rnd.uniform(-.3, .3), self.radius
            stem = [((a, .1, fork - .25), .62), ((a, .13 * r, fork + 1.5), .52), ((a + .15, .24 * r, .45 * self.height), .4),
                    ((a + .1, .33 * r, .68 * self.height), .24), ((a, .36 * r, .86 * self.height), .09)]
            tube(self.m, BARK, [(self.at(*p), thick * w) for p, w in (stem if full else stem[::2])], 6 if full else 3)
            for j in range(3 if full else 0):
                start, b = stem[1 + j][0], a + (j - 1) * .75 + rnd.uniform(-.2, .2)
                end = .6 + .07 * j
                line = [(start, .24), ((b, .42 * r, max(start[2], .8 * start[2] + .13 * self.height)), .17),
                        ((b, end * r, (.86 - .4 * end ** 2) * self.height), .1),
                        ((b, (end + .14) * r, (.8 - .4 * end ** 2) * self.height), .03)]
                tube(self.m, BARK, [(self.at(*p), thick * w) for p, w in line], 4)
        self.m.solid((self.x - .5, self.z), (self.x + .5, self.z), .5, self.foot + low - .8, self.foot + 3)

    def keep_clear(self):
        """A sheet 0.4 m under the lawn: build.py lists floors for the generator, which plants no tree over them."""
        ring = [self.at(math.pi * k / 4, self.radius * .95, 0) for k in range(8)]
        centre = (self.x, self.foot - .4, self.z)
        for a, b in zip(ring, ring[1:] + ring[:1]):
            self.m.face(HIDDEN, [centre, *((p[0], self.grade(p[0], p[2]) - .4, p[2]) for p in (a, b))], UP)


def build(m, grade):
    for tree in TREES:
        willow = Willow(m, grade, tree, [other for other in TREES if other is not tree])
        willow.limbs()
        willow.heart()
        willow.tufts()
        if m.full:
            willow.keep_clear()


SIGHTS = {'hunski-willows': Sight('Плакучі верби біля Гунських криниць', WAY, build, reach=65)}
