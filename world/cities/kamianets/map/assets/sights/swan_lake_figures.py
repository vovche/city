"""Sculpture of the terraces over the canyon: the white stag, the eagle, the swans of the fountain, the maiden with
a jug, the lying lions, the lion's mask, and the wooden house of the swans."""
import math

from sight_kit import Frame, ball, circle, lathe, ring
from swan_lake_parts import IRON, crag, noise, tube

SNOW, BRONZE, GOLD, STONE = 'plaster_worn__eceae4', 'stone_plinth__6a4c38', 'plain__94743c', 'stone_plinth__7d6a56'


class Pose:
    """Places a figure: f metres ahead of `c`, h up, s to its right; `look` is where it faces."""

    def __init__(self, c, y, look, k=1.0):
        n = math.hypot(*look)
        self.c, self.y, self.k, self.d = c, y, k, (look[0] / n, look[1] / n)

    def __call__(self, f, h, s=0.0):
        k, (dx, dz) = self.k, self.d
        return self.c[0] + (dx * f - dz * s) * k, self.y + h * k, self.c[1] + (dz * f + dx * s) * k

    def limb(self, m, mat, rows, sides=8):
        """Rows of (f, h, s, half width[, half height])."""
        tube(m, mat, [(self(*r[:3]), r[3] * self.k, r[-1] * self.k) for r in rows], sides)


def stag(m, c, y, look, k=1.12):
    """A stag that stands with its head up and one hind leg back; whitewashed concrete."""
    p = Pose(c, y, look, k)
    p.limb(m, SNOW, [(-.98, 1.34, 0, .1), (-.86, 1.36, 0, .25, .28), (-.5, 1.38, 0, .29, .33), (0, 1.33, 0, .28, .32),
                     (.4, 1.36, 0, .3, .39),
                     (.68, 1.5, 0, .24, .36), (.84, 1.76, 0, .17, .27), (.95, 2.05, 0, .125, .18), (1.0, 2.25, 0, .11, .13)], 12)
    p.limb(m, SNOW, [(.9, 2.3, 0, .1, .12), (1.06, 2.31, 0, .115, .125), (1.24, 2.23, 0, .08, .085), (1.42, 2.15, 0, .055, .06),
                     (1.46, 2.13, 0, .03)], 8)
    p.limb(m, SNOW, [(-.95, 1.5, 0, .06), (-1.06, 1.36, 0, .06), (-1.06, 1.2, 0, .02)], 5)
    for s, front, back in ((-1, .06, -.3), (1, -.12, .12)):
        w = .17 * s
        p.limb(m, SNOW, [(.42, 1.3, w, .13, .19), (.46 + front, .95, w, .085, .1), (.47 + front, .7, w, .06),
                         (.46 + front, .62, w, .05),
                         (.45 + front, .14, w, .04), (.5 + front, .05, w, .055), (.53 + front, 0, w, .06)], 7)
        p.limb(m, SNOW, [(-.7, 1.35, w, .15, .27), (-.66 + back * .3, 1.0, w, .11, .17), (-.86 + back * .8, .7, w, .06, .07),
                         (-.84 + back, .6, w, .05), (-.78 + back, .14, w,
                                                     .04), (-.73 + back, .05, w, .055), (-.7 + back, 0, w, .06)], 7)
        p.limb(m, SNOW, [(.98, 2.38, .08 * s, .045), (.88, 2.45, .24 * s, .05, .03), (.84, 2.46, .32 * s, .01)], 5)
        beam = [(1.03, 2.38, .06 * s, .045), (.98, 2.48, .22 * s, .04), (.95, 2.54, .42 * s, .035), (1.0, 2.66, .58 * s, .026),
                (1.06, 2.82, .62 * s, .01)]
        p.limb(m, SNOW, beam, 5)
        for f, h, w, tip in ((1.0, 2.42, .1, (1.22, 2.6, .15)), (.96, 2.5, .28, (1.12, 2.74, .32)),
                             (.96, 2.56, .45, (.8, 2.76, .5))):
            p.limb(m, SNOW, [(f, h, w * s, .028), (*tip[:2], tip[2] * s, .009)], 4)


def eagle(m, c, y, look, k=1.0):
    """An eagle with both wings raised, painted in browns; its head is turned aside."""
    p = Pose(c, y, look, k)
    wing, body = 'stone_plinth__7a5f50', 'stone_plinth__82673f'
    p.limb(m, body, [(-.75, .1, 0, .28, .08), (-.5, .35, 0, .3, .16), (-.2, .75, 0, .33, .3), (.05, 1.2, 0, .34, .32),
                     (.14, 1.5, 0, .25, .25),
                     (.18, 1.75, .03, .17, .18), (.22, 1.98, .06, .15, .16), (.26, 2.12, .09, .1, .1)], 10)
    p.limb(m, body, [(.2, 2.02, .02, .11, .12), (.33, 2.06, .16, .1, .1), (.42, 2.05, .27, .05, .06)], 7)
    p.limb(m, 'stone_plinth__b9ab95', [(.4, 2.07, .24, .05, .055), (.5, 2.04, .37, .03, .04), (.51, 1.95, .4, .008)], 5)
    for s in (-1, 1):
        p.limb(m, body, [(.0, .8, .2 * s, .17), (.08, .4, .26 * s, .13), (.1, .12, .27 * s, .08), (.24, .02, .27 * s, .1, .05)],
               6)
        root = [(-.02, 1.55, .22), (-.08, 2.15, .55), (-.14, 2.8, .95), (-.16, 3.3, 1.42)]
        count = 12 if m.full else 5
        for j in range(count):
            t = j / (count - 1) * 2.999
            q = [u + (v - u) * (t % 1) for u, v in zip(root[int(t)], root[int(t) + 1])]
            reach, fall = .95 - .22 * abs(t - 1.4), .05 + .17 * (3 - t)
            tip = (q[0] - .1, q[1] - fall + .12 * t, q[2] + reach * (1 if t < 2.6 else .45))
            half = tuple((a + b) / 2 for a, b in zip(q, tip))
            wide = .15 if m.full else .33
            rows = [(q[0], q[1], q[2], .06, wide), (half[0] + .05, half[1] + .03, half[2], .075, wide),
                    (*tip[:3], .03, wide * .62)]
            p.limb(m, wing, [(f, h, w * s, a, b) for f, h, w, a, b in rows], 6)
        p.limb(m, wing, [(f + .05, h, w * s, .1) for f, h, w in root], 6)


def swan(m, c, y, look, k=1.0, mat=BRONZE):
    """A swan that sits upright against the column, its neck bent over its breast."""
    p = Pose(c, y, look, k)
    p.limb(m, mat, [(-.12, .02, 0, .16), (.0, .3, 0, .24, .22), (.02, .7, 0, .2, .19), (-.02, 1.0, 0, .1)], 8)
    p.limb(m, mat, [(-.02, .9, 0, .09), (.12, 1.2, 0, .07), (.1, 1.45, 0, .06), (.24, 1.58, 0, .065), (.36, 1.5, 0, .05),
                    (.46, 1.42, 0, .02)], 6)
    for s in (-1, 1) if m.full else ():
        p.limb(m, mat, [(-.05, .15, .2 * s, .04, .1), (.0, .6, .26 * s, .06, .17), (-.08, 1.12, .2 * s, .03, .07)], 6)


def swan_fountain(m, c, y):
    """Three swans round a column that carries a mossy bowl; `y` is the water of the lower pond."""
    crag(m, c, [(1.0, y - .8), (.85, y + .12), (.6, y + .3)], 9, 3.0, STONE)
    lathe(m, BRONZE, c, y, [(.34, .2), (.24, .6), (.2, 1.6), (.3, 1.75), (.2, 1.9), (.24, 2.15)], 10)
    lathe(m, 'stone_plinth__6f7a4c', c, y, [(.24, 2.12), (.78, 2.3), (.84, 2.44), (.76, 2.5)], 14)
    m.lid('stone_plinth__6f7a4c', circle(c, .78, 14 if m.full else 7), y + 2.485)
    for k in range(3):
        a = 2 * math.pi * k / 3 + .5
        d = (math.cos(a), math.sin(a))
        swan(m, (c[0] + d[0] * .34, c[1] + d[1] * .34), y + .26, d)
    for k in range(6 if m.full else 0):                   # thin jets that fall back into the bowl
        a = math.pi * k / 3
        d = (math.cos(a) * .3, math.sin(a) * .3)
        m.beam('plain__dfe3e2', (c[0], y + 2.46, c[1]), (c[0] + d[0], y + 2.78, c[1] + d[1]), .025)


def maiden(m, c, y, look):
    """The girl who pours water out of a jug into an urn, on three stones; white marble chips."""
    p = Pose(c, y, look)
    lathe(m, SNOW, p(0, 0)[::2], y, [(.3, -.7), (.3, .1), (.24, .16), (.1, .17)], 10)
    p.limb(m, SNOW, [(-.05, .14, 0, .2), (-.03, .5, 0, .17, .16), (0, .82, 0, .18, .15), (.02, 1.02, 0, .13, .11),
                     (.0, 1.22, 0, .16, .13),
                     (-.02, 1.4, 0, .13, .1), (.0, 1.47, 0, .055)], 10)
    p.limb(m, SNOW, [(.0, 1.44, 0, .05), (.03, 1.56, 0, .08, .09), (.03, 1.66, 0, .085, .1), (.01, 1.74, 0, .03)], 8)
    if not m.full:
        return
    ball(m, SNOW, p(-.09, 1.64), .06, 6)
    for s in (-1, 1):
        p.limb(m, SNOW, [(.0, 1.38, .17 * s, .055), (.06, 1.14, .2 * s, .045), (.26, 1.1, .08 * s, .035)], 6)
    p.limb(m, SNOW, [(.2, 1.12, 0, .09), (.32, 1.1, 0, .1), (.42, 1.06, 0, .05), (.47, 1.04, 0, .06)], 8)
    lathe(m, SNOW, p(.5, 0)[::2], y, [(.14, -.5), (.12, .06), (.21, .2), (.22, .36), (.15, .44), (.19, .5), (.13, .505)], 10)
    m.lid('plain__2a2926', circle(p(.5, 0)[::2], .14, 10), y + .49)
    for q, r in (((-.15, .5), .3), ((.45, -.5), .34), ((.75, .4), .28)):
        crag(m, p(q[0], 0, q[1])[::2], [(r, y - .7), (r * .95, y + .05), (r * .45, y + .22)], 7, r * 9,
             STONE if r < .33 else 'stone_plinth__9a948a')


def lion(m, c, y, look, k=1.0):
    """A lion that lies with its paws ahead, painted in gold; its mane stands round the face in locks."""
    p = Pose(c, y, look, k)
    p.limb(m, GOLD, [(-1.02, .3, 0, .16, .2), (-.85, .38, 0, .3, .34), (-.45, .4, 0, .29, .32), (0, .42, 0, .28, .34),
                     (.35, .5, 0, .28, .4),
                     (.6, .68, 0, .2, .3)], 12)
    for s in (-1, 1):
        p.limb(m, GOLD, [(-.95, .16, .3 * s, .13, .15), (-.7, .3, .32 * s, .14, .28), (-.42, .2, .34 * s, .11, .17),
                         (-.2, .08, .36 * s, .08)], 8)
        p.limb(m, GOLD, [(.25, .38, .24 * s, .12, .26), (.42, .16, .27 * s, .11, .15), (.75, .1, .25 * s, .095, .09),
                         (1.02, .09, .24 * s, .1, .085),
                         (1.12, .06, .24 * s, .07, .05)], 8)
    p.limb(m, GOLD, [(.42, .84, 0, .3, .34), (.62, .88, 0, .25, .27), (.8, .87, 0, .18, .19), (.9, .81, 0, .14, .13),
                     (1.03, .79, 0, .125, .11), (1.08, .78, 0, .07)], 10)
    p.limb(m, GOLD, [(.72, .7, 0, .1, .05), (.9, .66, 0, .08, .045), (.96, .66, 0, .03)], 6)
    p.limb(m, GOLD, [(-1.0, .22, 0, .05), (-1.1, .08, .2, .04), (-.8, .06, .5, .035), (-.5, .06, .56, .06)], 5)
    count = 11 if m.full else 0
    for tier, (f, r, size) in enumerate(((.62, .3, .1), (.46, .39, .13), (.26, .42, .15))):
        for j in range(count):
            a = 2 * math.pi * (j + tier * .5) / count
            h, w = .8 - tier * .06 + r * math.cos(a), r * math.sin(a) * .92
            if h < .2:
                continue
            g = size * (.8 + .4 * noise(j, tier))
            p.limb(m, GOLD, [(f + .1, h, w, g * .5), (f - .04, h + .02, w * 1.04, g), (f - .24, h - .06, w * 1.02, g * .75),
                             (f - .36, h - .13, w, .02)], 5)
    if not m.full:
        p.limb(m, GOLD, [(.7, .8, 0, .3, .34), (.4, .78, 0, .42, .46), (.05, .7, 0, .3, .34)])
        return
    for s in (-1, 1):
        ball(m, GOLD, p(.6, 1.12, .19 * s), .07 * k, 6)
        ball(m, 'plain__2a2926', p(.905, .925, .105 * s), .03 * k, 6)
        p.limb(m, GOLD, [(.84, 1.02, .03 * s, .035), (.92, .985, .1 * s, .035), (.86, .95, .17 * s, .02)], 5)
    p.limb(m, 'plain__2a2926', [(1.03, .87, 0, .05, .025), (1.1, .84, 0, .055, .035), (1.13, .82, 0, .02)], 5)


def lion_mask(m, f, s, y, o):
    """The spring: a lion's head on the wall `f` that lets water into a round bowl on a foot."""
    x, z = f.at(s, o)
    if m.full:
        tube(m, GOLD, [(f.p(s, y, o - .05), .2, .24), (f.p(s, y, o + .12), .23, .27), (f.p(s, y - .02, o + .2), .13, .15),
                       (f.p(s, y - .06, o + .32), .09, .09)], 9)
    for j in range(9 if m.full else 0):
        a = 2 * math.pi * j / 9
        q = f.p(s + .21 * math.cos(a), y + .25 * math.sin(a), o + .08)
        ball(m, GOLD, q, .075, 5)
    if not m.full:
        return
    bowl = f.at(s, o + .36)
    base = y - 1.15
    lathe(m, STONE, bowl, base, [(.2, -.3), (.2, .08), (.1, .16), (.12, .3), (.3, .46), (.33, .62), (.27, .64), (.03, .56)], 12)
    m.beam('plain__dfe3e2', f.p(s, y - .1, o + .33), f.p(s, base + .56, o + .38), .025)


def swan_house(m, c, y, look):
    """The log house of the swans on its raft, a gable roof of brown shingles."""
    side = Frame((c[0] + look[1] * .85, c[1] - look[0] * .85), (c[0] - look[1] * .85, c[1] + look[0] * .85))
    log, roof, raft = 'wood_planks__a8552f', 'roof_metal_tile__4d2f2d', 'wood_planks__8f897d'
    side.block(m, raft, -1.45, 1.45, y - .25, y + .12, -1.5, 1.5)
    w, d, eave, ridge = .85, 1.0, y + 1.2, y + 1.95
    side.block(m, log, -w, w, y + .12, eave, -d, d)
    for o in (d, -d):                                     # gables over the door and the back
        m.face(log, [side.p(-w, eave, o), side.p(w, eave, o), side.p(0, ridge - .08, o)], tuple(v * o for v in side.out))
    for k in range(5 if m.full else 0):                   # round logs, their ends cross at the corners
        h = y + .24 + .22 * k
        for s in (-w, w):
            m.beam(log, side.p(s, h, -d - .16), side.p(s, h, d + .16), .15)
        for o in (-d, d):
            m.beam(log, side.p(-w - .16, h - .1, o), side.p(w + .16, h - .1, o), .13)
    side.block(m, 'plain__2a2926', -.3, .3, y + .13, y + .95, d, d + .1)
    slope = (ridge - eave) / w
    for s in (-1, 1):
        edge, drop = w + .28, .28 * slope
        a, b, e, g = (side.p(s * edge, eave - drop, -d - .3), side.p(s * edge, eave - drop, d + .3), side.p(0, ridge, d + .3),
                      side.p(0, ridge, -d - .3))
        out = (side.d[0] * s * slope, 1.0, side.d[1] * s * slope)
        m.face(roof, [tuple(v + t for v, t in zip(q, (0, .07, 0))) for q in (a, b, e, g)], out)
        m.face(log, [a, b, e, g], tuple(-v for v in out))
        for p, q in ((a, b), (b, e), (g, a)):
            m.beam('wood_planks__6b3a26', p, q, .09)
    m.solid(side.at(-.9), side.at(.9), 1.05, y, ridge)


def lamp(m, p, y, along, mat):
    """Two hanging lamps on one post, as at the head of the bridge."""
    lathe(m, mat, p, y, [(.11, -.3), (.09, .4), (.045, .5), (.04, 3.0), (.07, 3.05), (.02, 3.3)], 7)
    for s in (-1, 1) if m.full else ():
        tip = (p[0] + along[0] * .42 * s, p[1] + along[1] * .42 * s)
        m.beam(mat, (p[0], y + 2.95, p[1]), (tip[0], y + 3.12, tip[1]), .04)
        ring(m, mat, tip, [(.05, y + 3.12), (.2, y + 2.9)][::-1], 8)
        ring(m, 'plain__f1ead0', tip, [(.1, y + 2.66), (.17, y + 2.9)], 8)
        ring(m, IRON, tip, [(.02, y + 2.6), (.1, y + 2.66)], 8)
