"""Weeds of the powder stores: grass and yellow heads, elder bushes, the fringe that hangs over the wall to the river.

Every blade and leaf is one triangle seen from both sides; both sides share their points and one soft normal.
"""
import math

from powder_stores_parts import chance
from sight_kit import UP

GREENS = ('plain__5f7a35', 'plain__4c6b34', 'plain__7d8a42', 'plain__8f8d4c')
FLOWERS, TWIG = 'plain__b9b03a', 'plain__5d5140'


def leaf(m, mat, pts, normal=UP):
    """A triangle seen from both sides."""
    size = math.hypot(*normal)
    soft = tuple(k / size for k in normal)
    tri = tuple((p, soft, (0.0, 0.0)) for p in pts)
    m.groups.setdefault(mat, []).extend((tri, tri[::-1]))


def tuft(m, c, y, high, seed, blades=5, to=(0, 0), sink=.08):
    """A few thin blades in a fan; `to`: metres by which their tips lean aside."""
    for k in range(blades):
        a, h = 6.283 * (k + chance(seed, k)) / blades, high * (.55 + .6 * chance(seed, k, 2))
        d, lean, w = (math.cos(a), math.sin(a)), h * (.15 + .4 * chance(seed, k, 3)), .03 + high * .05
        root = [(c[0] - d[1] * w * j, y - sink, c[1] + d[0] * w * j) for j in (-1, 1)]
        tip = (c[0] + d[0] * lean + to[0], y + h, c[1] + d[1] * lean + to[1])
        leaf(m, GREENS[int(chance(seed, k, 5) * 3.6)], [*root, tip])


def hanging(m, f, s, y, long, seed, blades=5):
    """Weeds rooted in the face of a wall: blades that bend out of it and down."""
    for k in range(blades):
        a = 3.6 * (k + chance(seed, k)) / blades - .25        # a little up at the sides, mostly down
        h, out, w = long * (.5 + .6 * chance(seed, k, 2)), .07 + .3 * long * chance(seed, k, 3), .025 + .05 * long
        side, down = math.cos(a), -math.sin(a)
        root = [f.p(s + j * w * down, y - j * w * side, -.02) for j in (-1, 1)]
        tip = f.p(s + side * h * .7, y + down * h, out)
        leaf(m, GREENS[int(chance(seed, k, 5) * 3.6)], [*root, tip], (f.out[0], .6, f.out[2]))


def umbel(m, c, y, high, seed):
    """A tall weed with flat yellow heads."""
    for k in range(3):
        a, h, r = 6.283 * (k / 3 + chance(seed, k)), high * (.75 + .3 * chance(seed, k, 2)), .07 + .05 * chance(seed, k, 3)
        d = (math.cos(a), math.sin(a))
        x, z = c[0] + d[0] * .16, c[1] + d[1] * .16
        leaf(m, GREENS[0], [*((c[0] - d[1] * w, y - .05, c[1] + d[0] * w) for w in (.012, -.012)), (x, y + h, z)])
        head = [(x + r * math.cos(t), y + h + .02 * math.sin(t + k), z + r * math.sin(t)) for t in (1.257 * j for j in range(5))]
        for j in (1, 2, 3):
            leaf(m, FLOWERS, [head[0], head[j], head[j + 1]])


def twig(m, a, b, wide):
    """A thin stem: three faces that meet at its tip."""
    foot = [(a[0] + wide * math.cos(t), a[1], a[2] + wide * math.sin(t)) for t in (0, 2.09, 4.19)]
    for k, p in enumerate(foot):
        q, t = foot[(k + 1) % 3], 2.09 * k + 1.05
        m.face(TWIG, [p, q, b], (math.cos(t), 0, math.sin(t)))


def bush(m, c, y, lift, r, seed, sprays):
    """Elder: stems from the ground at `y` and sprays of six leaves, .15-.24 m long, in a mass `lift` metres above it."""
    heart = (c[0], y + lift, c[1])
    for k in range(sprays):
        a, up, far = 6.283 * chance(seed, k), 1.75 * chance(seed, k, 2) - .75, r * (.62 + .4 * chance(seed, k, 3))
        flat = math.sqrt(max(0, 1 - up * up))
        way = (math.cos(a) * flat, up, math.sin(a) * flat)
        p = tuple(heart[i] + way[i] * far * (1, .8, 1)[i] for i in range(3))
        if k < 7:
            knee = tuple(heart[i] + (p[i] - heart[i]) * .3 for i in range(3))
            twig(m, (c[0] + way[0] * .1, y - .1, c[1] + way[2] * .1), knee, .022)
            twig(m, knee, p, .014)
        soft = tuple(way[i] + (0, .8, 0)[i] for i in range(3))
        for j in range(6):
            t, long = 6.283 * (j + .5 * chance(seed, k, j)) / 6, .15 + .09 * chance(seed, k, j, 2)
            u, roll = (math.cos(t), -.75 + .9 * chance(seed, k, j, 3), math.sin(t)), 1.6 * chance(seed, k, j, 4) - .8
            root = [tuple(p[i] + u[i] * .03 + (-u[2], roll, u[0])[i] * w * long for i in range(3)) for w in (-.33, .33)]
            leaf(m, GREENS[(k + j // 4) % 3], [*root, tuple(p[i] + u[i] * long for i in range(3))], soft)


def within(edge, s, t):
    """Is the point inside the ring?"""
    hit = False
    for (a, b), (c, d) in zip(edge, edge[1:] + edge[:1]):
        if (b > t) != (d > t) and s < a + (c - a) * (t - b) / (d - b):
            hit = not hit
    return hit


def on_roof(m, f, edge, portals, roof):
    """Tall grass on the earth, thicker over the south front; it leans over the raking cornices and into the pit."""
    end = f.length / 2 - .8
    for k in range(1350):
        s, front = (chance(k, 1) * 2 - 1) * end, k % 2 == 0
        t = .75 + (3 if front else 19) * chance(k, 2)
        if not within(edge, s, t):
            tuft(m, f.at(s, -t), roof(s, t) - .05, .28 + .6 * chance(k, 3) ** 2, k, 5 if front else 4)
    for k in range(120):
        p, ds = portals[k % 2], (chance(k, 11) * 2 - 1) * 2.8
        tuft(m, f.at(p + ds, .06 - .5 * chance(k, 12)), roof(p + ds, 0), .2 + .25 * chance(k, 13), k)
    middle = [sum(p[i] for p in edge) / len(edge) for i in (0, 1)]
    for k in range(110):
        (s0, t0), (s1, t1) = edge[k % len(edge)], edge[(k + 1) % len(edge)]
        u, grow = chance(k, 51), 1.02 + .1 * chance(k, 52)
        s, t = (middle[i] + ((s0, t0)[i] + ((s1, t1)[i] - (s0, t0)[i]) * u - middle[i]) * grow for i in (0, 1))
        c, heart = f.at(s, -t), f.at(middle[0], -middle[1])
        tuft(m, c, roof(s, t) - .06, .25 + .3 * chance(k, 53), k + 300, 4, [(heart[i] - c[i]) * .11 for i in (0, 1)])
    for k, (s, t, y, lift, r, n) in enumerate(((-4.9, 11.0, 14.7, 2.75, 1.1, 135), (-2.3, 11.3, 14.7, 2.6, 1.0, 115),
                                               (-4.9, 8.9, 14.7, 2.0, .85, 75), (-.9, 7.0, roof(-.9, 7) - .1, .5, .6, 28),
                                               (-7.1, 1.4, 15.9, .5, .65, 30))):
        bush(m, f.at(s, -t), y, lift, r, k + 45, n)


def in_yard(m, f, portals, grade):
    """The yard but for the ways to the doors, yellow heads beside the first door, elder in the corners."""
    end = f.length / 2 - .8
    for k in range(260):
        s, o = (chance(k, 21) * 2 - 1) * end, .2 + 3 * chance(k, 22) - (.8 if k % 2 else 0)
        if min(abs(s - p) for p in portals) > (1.3 if o > .35 else 9):
            tuft(m, f.at(s, o), grade(*f.at(s, o)), .3 + .5 * chance(k, 23), k + 900)
    for k in range(110):
        s, o = portals[0] + (1.4 + 4.5 * chance(k, 41)) * (1 if k % 2 else -1), .3 + 3 * chance(k, 42)
        umbel(m, f.at(s, o), grade(*f.at(s, o)), .55 + .6 * chance(k, 43), k)
    for k, (s, o, r) in enumerate(((-14.3, -.1, .9), (-7.2, -.1, .8), (7.1, -.1, .8), (20.4, .1, .85))):
        bush(m, f.at(s, o), 11.9, r * .8, r, k + 40, 45)


def on_river_wall(m, f, top, middles, grade):
    """Photograph 03: a close fringe on the top of the wall and over its edge, small bushes, low green at the foot."""
    end = f.length / 2 - .1
    if not m.full:
        for k in range(40):
            s, h = end * (2 * chance(k, 71) - 1), .25 + .3 * chance(k, 72)
            leaf(m, GREENS[k % 3], [f.p(s - .5, top(s) - .1, -.15), f.p(s + .5, top(s) - .1, -.15), f.p(s, top(s) + h, -.1)])
        return
    for k in range(330):
        s = end * (2 * (k + chance(k, 61)) / 330 - 1)
        tuft(m, f.at(s, -.04 - .46 * chance(k, 62)), top(s), .18 + .4 * chance(k, 63) ** 2, k + 2000, 4, sink=.12)
    for k in range(230):
        s = end * (2 * (k + chance(k, 64)) / 230 - 1)
        hanging(m, f, s, top(s) - .02 - .3 * chance(k, 65) ** 2 - (.5 * chance(k, 67) if k % 5 == 0 else 0),
                .14 + .3 * chance(k, 66), k + 2500)
    for k, s in enumerate((-17.6, -9.3, -1.5, 5.2, 14.4)):
        bush(m, f.at(s, -.3), top(s) - .05, .22, .34 + .16 * chance(k, 68), k + 80, 20)
    for k in range(340):
        s, o = end * (2 * chance(k, 73) - 1), .05 + .75 * chance(k, 74) ** 1.5
        if min(abs(s - c) for c in middles) > 1.2 or o > .4:
            tuft(m, f.at(s, o), grade(*f.at(s, o)), .12 + .26 * chance(k, 75), k + 3000, 5)
