"""Shapes the town's monuments share: draped bodies, broken rubble walls, slabs of raw stone, plain figures."""
import math

from sight_kit import Frame, ball
from swan_lake_figures import Pose
from swan_lake_parts import noise

BRONZE, WORN_BRONZE, DARK = 'metal_painted__54443a', 'metal_painted__7a6248', 'metal_painted__2f2e2d'
RUBBLE, COPING = 'stone_rubble__b3aea2', 'stone_plinth__bcb7ab'
PATINA, FLESH = 'metal_painted__2e4744', 'plaster_worn__b7a393'


def unit(v):
    n = math.sqrt(sum(k * k for k in v)) or 1.0
    return tuple(k / n for k in v)


def loft(m, mat, loops, smooth=True):
    """A skin over rings of points listed bottom to top, closed at both ends."""
    count = len(loops[0])
    middles = [tuple(sum(p[i] for p in ring) / count for i in range(3)) for ring in loops]

    def normal(k, j):
        ring, low, high = loops[k], loops[max(k - 1, 0)][j], loops[min(k + 1, len(loops) - 1)][j]
        a = [q - p for p, q in zip(ring[j - 1], ring[(j + 1) % count])]
        b = [q - p for p, q in zip(low, high)]
        n = unit((a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]))
        out = [p - c for p, c in zip(ring[j], middles[k])]
        return n if sum(p * q for p, q in zip(n, out)) >= 0 else tuple(-v for v in n)
    normals = [[normal(k, j) for j in range(count)] for k in range(len(loops))]
    for k in range(len(loops) - 1):
        for j in range(count):
            i = (j + 1) % count
            four = ((k, j), (k, i), (k + 1, i), (k + 1, j))
            pts, turned = [loops[a][b] for a, b in four], [normals[a][b] for a, b in four]
            out = tuple(sum(n[q] for n in turned) for q in range(3))
            for tri in ((0, 1, 2), (0, 2, 3)):
                m.face(mat, [pts[q] for q in tri], out, normals=[turned[q] for q in tri] if smooth and m.full else None)
    for ring, c, sign in ((loops[0], middles[0], -1), (loops[-1], middles[-1], 1)):
        for a, b in zip(ring, ring[1:] + ring[:1]):
            m.face(mat, [a, b, c], (0, sign, 0))


def robe(m, mat, p, rows, sides=26, folds=9):
    """Cloth round a body: rows of (height, ahead, aside, half depth, half width, folds, how much lower the hem is ahead)."""
    sides = sides if m.full else 7
    loops = []
    for h, f, s, deep, wide, fold, drop in rows:
        ring = []
        for j in range(sides):
            t = 2 * math.pi * j / sides
            r = 1 + (fold * math.cos(folds * t + h) if m.full else 0)
            ring.append(p(f + deep * r * math.cos(t), h - drop * max(0, math.cos(t)) ** 2, s + wide * r * math.sin(t)))
        loops.append(ring)
    loft(m, mat, loops)


def broken_wall(m, a, b, foot, tops, half=.24, stones=True):
    """A rubble wall from a to b whose broken top runs through `tops`; loose slabs of limestone lie on it."""
    f = Frame(a, b)
    count = max(2, round(f.length / .55)) if m.full else len(tops) - 1
    for k in range(count):
        s0, s1 = (f.length * (q / count - .5) for q in (k, k + 1))
        t = (k + .5) / count * (len(tops) - 1)
        i = min(int(t), len(tops) - 2)
        y = tops[i] + (tops[i + 1] - tops[i]) * (t - i)
        lift = .16 * (noise(k, a[0], b[1]) - .5) if m.full else 0
        f.block(m, RUBBLE, s0, s1, foot, y + lift, -half, half)
        if stones and m.full:
            wide = (s1 - s0) * (.4 + .2 * noise(k, 3))
            f.block(m, COPING, (s0 + s1) / 2 - wide, (s0 + s1) / 2 + wide, y + lift - .03, y + lift + .06 + .08 * noise(k, 7),
                    -half - .02 - .04 * noise(k, 1), half + .02 + .04 * noise(k, 2))
    m.solid(a, b, half, foot, max(tops) + .1)


def pope(m, c, y, look, k=1.0):
    """A standing man in a mitre and a wide chasuble: his right hand lifts a rosary, the left one holds a staff
    with a cross. Plain features, no likeness."""
    p = Pose(c, y, look, k)
    robe(m, BRONZE, p, [(0, 0, 0, .25, .31, .05, 0), (.25, 0, 0, .23, .3, .07, 0), (.7, 0, 0, .2, .28, .05, 0)], 24)
    robe(m, BRONZE, p, [(.6, .02, 0, .3, .4, .06, .17), (.8, .02, 0, .31, .42, .05, .1), (1.2, .02, 0, .3, .41, .035, 0),
                        (1.6, .01, 0, .27, .4, .02, 0), (1.82, 0, 0, .24, .37, 0, 0), (1.96, 0, 0, .17, .25, 0, 0),
                        (2.07, .01, 0, .11, .12, 0, 0)], 30)
    # the right arm goes outwards, its wide sleeve hangs; the fingers bend over the rosary
    p.limb(m, BRONZE, [(-.02, 1.8, .2, .15, .16), (.04, 1.8, .38, .14, .2), (.11, 1.82, .53, .125, .215),
                       (.18, 1.9, .65, .105, .18), (.22, 1.98, .73, .085, .13)], 14)
    p.limb(m, BRONZE, [(.2, 1.97, .69, .05), (.26, 2.08, .79, .044), (.3, 2.16, .86, .06, .035), (.32, 2.21, .91, .055, .024)], 9)
    if not m.full:
        p.limb(m, BRONZE, [(.32, 2.21, .91, .05, .025), (.35, 2.23, 1.0, .03, .015)])
    for k in range(4 if m.full else 0):
        q = .037 * (k - 1.5)
        p.limb(m, BRONZE, [(.32 + q, 2.205, .9, .017), (.335 + q, 2.245, .95, .016), (.35 + q, 2.235, 1.0, .014),
                           (.355 + q, 2.2, 1.025, .008)], 6)
    if m.full:
        p.limb(m, BRONZE, [(.33, 2.12, .84, .02), (.38, 2.14, .9, .017), (.39, 2.15, .95, .008)], 6)
    p.limb(m, BRONZE, [(-.02, 1.84, -.24, .13, .15), (.02, 1.68, -.4, .14, .15), (.08, 1.52, -.48, .13, .15),
                       (.15, 1.56, -.51, .12, .14),
                       (.22, 1.68, -.53, .095, .11), (.27, 1.77, -.53, .065)], 12)
    p.limb(m, BRONZE, [(.27, 1.76, -.53, .045), (.31, 1.86, -.53, .06), (.31, 1.95, -.54, .045)], 7)
    robe(m, BRONZE, p, [(2.0, .02, 0, .085, .09, 0, 0), (2.05, .035, 0, .095, .085, 0, 0), (2.12, .03, 0, .115, .11, 0, 0),
                        (2.2, .03, 0, .115, .11, 0, 0),
                        (2.3, .02, 0, .115, .115, 0, 0)], 14)
    robe(m, BRONZE, p, [(2.25, .01, 0, .135, .135, 0, 0), (2.42, .0, 0, .14, .17, 0, 0), (2.53, -.01, 0, .1, .155, 0, 0),
                        (2.62, -.02, 0, .05, .1, 0, 0), (2.68, -.02, 0, .012, .025, 0, 0)], 16)
    staff = [(.38, .0, -.24), (.33, 1.0, -.38), (.31, 1.9, -.53), (.3, 2.6, -.62)]
    p.limb(m, WORN_BRONZE, [(*q, .022) for q in staff], 6)
    p.limb(m, WORN_BRONZE, [(.3, 2.37, -.42, .015), (.3, 2.42, -.6, .02), (.3, 2.39, -.78, .015)], 5)
    if not m.full:
        return
    p.limb(m, BRONZE, [(.135, 2.2, 0, .014), (.16, 2.15, 0, .022), (.14, 2.125, 0, .014)], 6)
    p.limb(m, BRONZE, [(.125, 2.09, -.04, .008), (.14, 2.09, 0, .012), (.125, 2.09, .04, .008)], 5)
    for s in (-1, 1):
        p.limb(m, BRONZE, [(.14, 2.205, .02 * s, .013), (.12, 2.205, .075 * s, .013)], 5)
        p.limb(m, BRONZE, [(.02, 2.2, .11 * s, .025), (.02, 2.12, .105 * s, .018)], 5)
        p.limb(m, BRONZE, [(.1, .05, .13 * s, .06, .05), (.3, .04, .15 * s, .055, .04), (.36, .03, .15 * s, .02)], 7)
        p.limb(m, BRONZE, [(-.1, 2.27, .06 * s, .035, .012), (-.2, 2.05, .07 * s, .04, .012),
                           (-.24, 1.8, .07 * s, .045, .012)], 5)
    shape = [(.5, .3, .39), (.8, .31, .43), (1.2, .3, .42), (1.6, .27, .4), (1.82, .24, .37), (1.96, .17, .25)]

    def cloth(h, s, over):
        """A point on the front of the chasuble, `over` metres before it."""
        k = next(q for q in range(len(shape) - 1) if h <= shape[q + 1][0])
        (h0, d0, w0), (h1, d1, w1) = shape[k:k + 2]
        u = (h - h0) / (h1 - h0)
        return p(.02 + (d0 + (d1 - d0) * u) * math.sqrt(max(0, 1 - (s / (w0 + (w1 - w0) * u)) ** 2)) + over, h, s)

    def trim(mat, line, wide, over):
        """A flat band sewn on the cloth along [(height, aside), ...]."""
        for (h0, s0), (h1, s1) in zip(line, line[1:]):
            out = (look[0], .2, look[1])
            edge = ((h0, s0 - wide), (h0, s0 + wide), (h1, s1 + wide), (h1, s1 - wide))
            m.face(mat, [cloth(h, s, over) for h, s in edge], out)
    trim(WORN_BRONZE, [(1.25, 0), (1.4, 0), (1.6, 0), (1.75, 0), (1.9, 0)], .07, .025)
    trim(WORN_BRONZE, [(.64, -.2), (.8, -.13), (.95, -.03), (1.1, .07), (1.25, .15), (1.4, .21), (1.6, .27)], .035, .022)
    trim(BRONZE, [(.62, -.12), (.78, -.05), (.95, .06), (1.1, .16), (1.25, .24), (1.4, .29), (1.6, .33)], .03, .035)
    collar = [(2 * math.pi * t / 16) for t in range(17)]
    p.limb(m, WORN_BRONZE, [(.21 * math.cos(t), 1.93 - .03 * math.cos(t), .31 * math.sin(t), .03, .035) for t in collar], 5)
    p.limb(m, WORN_BRONZE, [(.147 * math.cos(t), 2.28, .147 * math.sin(t), .012, .025) for t in collar], 5)
    p.limb(m, WORN_BRONZE, [(.33, 2.36, -.6, .03), (.33, 2.25, -.6, .035, .03), (.32, 2.12, -.58, .02)], 6)
    for s in (-1, 1):
        p.limb(m, WORN_BRONZE, [(.33, 2.33, -.6 + .02 * s, .012), (.32, 2.4, -.6 + .13 * s, .01)], 4)
    p.limb(m, BRONZE, [(-.02, 1.35, .41, .05, .05), (.05, 1.0, .45, .07, .05), (.03, .7, .44, .05, .04),
                       (.02, .6, .42, .02)], 7)
    strands = ([(.35, 2.21, 1.0), (.37, 2.05, 1.03), (.37, 1.9, .98), (.36, 1.83, .95)],
               [(.33, 2.1, .84), (.35, 1.94, .82), (.36, 1.86, .9), (.36, 1.83, .95)],
               [(.36, 1.83, .95), (.36, 1.7, .955), (.36, 1.58, .96)])
    for line in strands:
        p.limb(m, WORN_BRONZE, [(*q, .006) for q in line], 4)
        for q, r in zip(line, line[1:]):
            count = round(math.dist(q, r) / .036)
            for k in range(count):
                ball(m, WORN_BRONZE, p(*(u + (v - u) * k / count for u, v in zip(q, r))), .013, 4)
    p.limb(m, WORN_BRONZE, [(.36, 1.59, .96, .012), (.36, 1.48, .96, .012)], 4)
    p.limb(m, WORN_BRONZE, [(.36, 1.55, .92, .011), (.36, 1.55, 1.0, .011)], 4)


def thinker(m, c, y, look):
    """The sorrowful Christ: he sits on a stone, his cheek on the right hand, a reed in the left one."""
    p = Pose(c, y, look, .9)
    robe(m, FLESH, p, [(0, -.12, 0, .24, .27, .04, 0), (.25, -.14, 0, .2, .24, .05, 0), (.46, -.12, 0, .19, .24, 0, 0)],
         14, 5)
    robe(m, FLESH, p, [(.4, -.1, 0, .18, .23, 0, 0), (.6, -.07, .01, .15, .19, 0, 0), (.8, .0, .02, .15, .23, 0, 0),
                       (.92, .05, .03, .11, .17, 0, 0), (.99, .08, .05, .06, .07, 0, 0)], 14)
    robe(m, FLESH, p, [(.94, .13, .09, .045, .045, 0, 0), (.99, .16, .1, .08, .07, 0, 0), (1.06, .17, .12, .105, .092, 0, 0),
                       (1.16, .15, .12, .115, .105, 0, 0), (1.25, .1, .1, .065, .065, 0, 0)], 12)
    for s in (-1, 1):
        p.limb(m, FLESH, [(-.05, .46, .11 * s, .1), (.24, .5, .12 * s, .08), (.27, .3, .11 * s, .06),
                          (.25, .06, .1 * s, .045),
                          (.36, .03, .11 * s, .05, .035)], 7)
    p.limb(m, FLESH, [(.0, .88, .2, .06), (.14, .68, .24, .05), (.24, .56, .17, .05)], 7)
    p.limb(m, FLESH, [(.24, .53, .17, .052), (.235, .8, .2, .04),
                      (.225, .95, .205, .038), (.2, 1.02, .2, .05, .035), (.17, 1.1, .205, .028, .03)], 8)
    p.limb(m, FLESH, [(.0, .88, -.15, .06), (.0, .64, -.24, .05), (.2, .57, -.1, .04)], 7)
    if not m.full:
        return
    p.limb(m, 'plaster_worn__9a6f62', [(-.12, .9, -.08, .15, .06), (-.24, .6, -.12, .17, .07), (-.15, .38, -.25, .12, .07),
                                       (.02, .22, -.27, .09, .05), (.03, .06, -.25, .04)], 7)
    p.limb(m, 'metal_painted__2f2e2d', [(.24, .5, -.12, .013), (.22, 1.1, -.07, .013), (.22, 1.16, -.07, .034),
                                        (.22, 1.24, -.07, .01)], 5)
    p.limb(m, FLESH, [(.25, 1.09, .12, .014), (.285, 1.055, .12, .02), (.255, 1.04, .12, .012)], 5)
    p.limb(m, 'plaster_worn__8d7a6a', [(.23, 1.0, .11, .05, .035), (.24, .94, .1, .03)], 6)
    crown = [2 * math.pi * t / 10 for t in range(11)]
    p.limb(m, 'plaster_worn__8d7a6a', [(.145 + .118 * math.cos(t), 1.17 + .015 * (-1) ** k, .12 + .108 * math.sin(t), .024)
                                       for k, t in enumerate(crown)], 5)


def bust(m, c, y, look, k=1.0):
    """A large head with a moustache right on a short coat collar that juts out at the back, over a narrow stump; plain
    features, no likeness."""
    p = Pose(c, y, look, k)
    robe(m, DARK, p, [(0, 0, 0, .2, .21, 0, 0), (.05, 0, 0, .2, .21, 0, 0), (.09, .01, 0, .17, .19, 0, 0),
                      (.26, .03, 0, .2, .21, 0, 0), (.42, .03, 0, .21, .25, 0, 0), (.54, -.01, 0, .24, .33, 0, 0),
                      (.63, -.07, 0, .28, .33, 0, 0), (.7, -.07, 0, .26, .27, 0, 0), (.78, -.02, 0, .17, .19, 0, 0),
                      (.88, .0, 0, .14, .15, 0, 0)], 20)
    robe(m, DARK, p, [(.735, .12, 0, .08, .07, 0, 0), (.77, .12, 0, .14, .125, 0, 0), (.86, .06, 0, .22, .175, 0, 0),
                      (.98, .03, 0, .265, .205, 0, 0), (1.12, .01, 0, .28, .215, 0, 0), (1.26, .0, 0, .265, .205, 0, 0),
                      (1.37, -.01, 0, .205, .165, 0, 0), (1.44, -.01, 0, .115, .09, 0, 0), (1.46, -.01, 0, .02, .02, 0, 0)], 20)
    if not m.full:
        return
    p.limb(m, DARK, [(.265, 1.12, 0, .02), (.335, 1.0, 0, .042), (.345, .955, 0, .022)], 7)
    p.limb(m, DARK, [(.24, .885, -.06, .012), (.262, .885, 0, .016), (.24, .885, .06, .012)], 5)
    for s in (-1, 1):
        p.limb(m, DARK, [(.3, .94, 0, .032), (.27, .92, .08 * s, .034), (.2, .85, .125 * s, .016)], 6)
        p.limb(m, DARK, [(.285, 1.1, .03 * s, .02), (.262, 1.115, .1 * s, .026), (.2, 1.1, .16 * s, .014)], 6)
        p.limb(m, DARK, [(.02, 1.06, .208 * s, .034), (.0, .98, .205 * s, .036), (.01, .9, .19 * s, .02)], 6)
        p.limb(m, DARK, [(-.06, 1.2, .16 * s, .07), (-.14, 1.02, .16 * s, .075), (-.15, .86, .12 * s, .05)], 7)
        p.limb(m, DARK, [(.16, .74, .1 * s, .04), (.235, .6, .12 * s, .05, .04), (.24, .4, .05 * s, .035)], 6)
        p.limb(m, DARK, [(-.27, .8, .0, .035), (-.25, .78, .12 * s, .045), (-.08, .75, .22 * s, .045),
                         (.13, .7, .15 * s, .035)], 6)


def feathers(m, p, rows, count):
    """A closed blade of a wing or a tail through rows of (front edge, rear edge) in the places of `p`: the feathers are
    only ridges on it, the rear edge has a shallow notch between them."""
    total = count * 2 if m.full else len(rows) - 1
    lines = []
    for k in range(total + 1):
        t = k / total * (len(rows) - 1)
        i = min(int(t), len(rows) - 2)
        a, b = ([u + (v - u) * (t - i) for u, v in zip(rows[i][e], rows[i + 1][e])] for e in (0, 1))
        crest = k % 2 or not m.full
        lines.append([p(*(u + (v - u) * w for u, v in zip(a, b))) for w in (0, .4, 1 if crest else .9)]
                     + [(.016, .022 if crest else .012, .005)])
    first, last = lines[0], lines[-1]
    u, v = [b - a for a, b in zip(first[0], last[0])], [b - a for a, b in zip(lines[total // 2][0], lines[total // 2][2])]
    n = unit((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
    at = lambda line, j, side: tuple(q + side * line[3][j] * w for q, w in zip(line[j], n))
    for a, b in zip(lines, lines[1:]):
        for side in (1, -1):
            for j in (0, 1):
                four = [at(a, j, side), at(b, j, side), at(b, j + 1, side), at(a, j + 1, side)]
                out = tuple(side * w for w in n)
                m.face(PATINA, four[:3], out)
                m.face(PATINA, [four[0], *four[2:]], out)
        for j, sign in ((0, -1), (2, 1)):
            m.face(PATINA, [at(a, j, 1), at(b, j, 1), at(b, j, -1), at(a, j, -1)], tuple(sign * w for w in v))
    for line, sign in ((first, -1), (last, 1)):
        for j in (0, 1):
            m.face(PATINA, [at(line, j, 1), at(line, j + 1, 1), at(line, j + 1, -1), at(line, j, -1)],
                   tuple(sign * w for w in u))


def bird(m, c, y, look):
    """A dove that lands with a twig in its beak: its right wing is raised and spread, the left one half folded."""
    p = Pose(c, y, look, 1.22)
    p.limb(m, PATINA, [(-.13, -.09, .1, .035, .03), (-.09, -.03, .06, .06, .05), (-.03, .06, .01, .08, .075),
                       (.05, .17, 0, .078, .08), (.09, .25, 0, .045, .045), (.1, .29, 0, .042, .042), (.13, .32, 0, .02)], 10)
    p.limb(m, PATINA, [(.12, .29, 0, .018), (.18, .275, 0, .006)], 5)
    feathers(m, p, [((.05, .22, .04), (-.06, .0, .06)), ((.02, .27, .15), (-.1, .06, .17)), ((-.02, .33, .27), (-.13, .14, .27)),
                    ((-.05, .36, .36), (-.13, .22, .35)), ((-.07, .365, .4), (-.11, .29, .4))], 9)
    feathers(m, p, [((.05, .22, -.04), (-.06, .0, -.05)), ((.03, .27, -.13), (-.09, .05, -.13)),
                    ((-.01, .29, -.21), (-.11, .11, -.2)), ((-.05, .285, -.28), (-.1, .19, -.27))], 7)
    feathers(m, p, [((-.09, -.04, .02), (-.17, -.21, .06)), ((-.1, -.04, .07), (-.2, -.23, .15)),
                    ((-.1, -.03, .12), (-.19, -.19, .23))], 5)
    if m.full:
        p.limb(m, PATINA, [(.17, .275, -.16, .006), (.18, .275, 0, .008), (.17, .25, .2, .006)], 4)
        for s, h in ((-.15, .3), (-.08, .24), (.1, .24), (.17, .29), (.2, .2)):
            p.limb(m, 'metal_painted__5e4a44', [(.17, .27, s * .9, .004), (.19, h, s, .025, .006),
                                                (.2, h + (h - .27) * .9, s * 1.05, .003)], 5)


def rough_slab(m, mat, f, y, foot, outline, thick):
    """A raw boulder split flat: `outline` [(s, h), ...] facing outwards, its edges broken away to the back."""
    middle = (sum(s for s, _ in outline) / len(outline), sum(h for _, h in outline) / len(outline))
    grow = lambda q, k: (middle[0] + (q[0] - middle[0]) * k, middle[1] + (q[1] - middle[1]) * k)
    layers = ((.93, thick / 2), (1.0, thick * .22), (.98, -thick * .3), (.85, -thick / 2))
    ring = lambda k, o: [f.p(*(lambda q: (q[0], y + (q[1] if q[1] > .1 else foot - y)))(grow(v, k)), o) for v in outline]
    loops = [ring(k, o) for k, o in layers]
    f.shape(m, mat, [(s, y + (h if h > .1 else foot - y)) for s, h in (grow(v, layers[0][0]) for v in outline)],
            layers[0][1])
    for a, b in zip(loops, loops[1:]):
        for j in range(len(outline)):
            i = (j + 1) % len(outline)
            s, h = ((outline[j][k] + outline[i][k]) / 2 - middle[k] for k in (0, 1))
            m.face(mat, [a[j], a[i], b[i]], (f.d[0] * s, h, f.d[1] * s))
            m.face(mat, [a[j], b[i], b[j]], (f.d[0] * s, h, f.d[1] * s))
    back = Frame(f.b, f.a)
    back.shape(m, mat, [(-s, y + (h if h > .1 else foot - y)) for s, h in (grow(v, layers[-1][0]) for v in outline)],
               thick / 2)
