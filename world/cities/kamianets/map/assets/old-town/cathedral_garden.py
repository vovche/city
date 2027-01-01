"""Greenery round the cathedral: thujas, spruces, clipped box, and the rubble wall beside the minaret.

Clumps, their heights and the hedge follow the photographs of the west front and of the choir; exact
places are paced off by eye. How far the rubble wall runs to the north is a guess.
"""
from math import cos, hypot, pi, sin

from cathedral_parts import RUBBLE, Frame, noise

GREENS = ('plaster_worn__324820', 'plaster_worn__395024', 'plaster_worn__2d421d')
STONES = ('stone_rubble__b1a892', 'stone_rubble__9b927f', RUBBLE)
# Before the west front: metres to the right of its middle and out from it, height, radius.
FRONT = ((-2.75, 4.3, 4.6, .55), (2.75, 4.3, 5, .55), (-4.9, 7.6, 7.4, .78), (-3.9, 8.1, 6.9, .72), (-7.4, 7.7, 5.9, .72),
         (-8.4, 7.4, 6.5, .75), (-9.2, 8.2, 5.4, .6), (7.1, 8.2, 7.4, .72), (8.2, 7.7, 10.2, .98), (9.4, 8.2, 9.3, .9),
         (10.3, 7.4, 9.9, .8), (-14.2, 12.8, 8.6, .95), (-15.5, 13.4, 7.6, .85))
# Along the choir, in the frame of its south wall.
CHOIR = ((-3.5, 2.1, 6.3, .6), (-2.7, 2.5, 5.2, .5), (-1, 2.2, 9.4, .9), (0, 2.8, 8.8, .85), (.8, 2.1, 7.1, .7),
         (2.6, 2.4, 6.7, .68), (3.4, 2.9, 7.4, .66), (5.3, 2.3, 8.2, .8), (6.1, 2.8, 7.2, .7), (6.8, 2.3, 5, .52))
HEDGES = (((-6.6, 10.6), (-8.6, 14.5), (-10.4, 21)), ((4.2, 7.6), (4.7, 12), (5.2, 18.5)), ((-10.4, 21), (-15.5, 22)))


def thuja(m, c, y, height, radius, seed=0):
    """A dense column with a rounded, slightly ragged top and tufts that stand out of it."""
    n, steps = (9, (0, .06, .22, .38, .55, .72, .86, .95, 1)) if m.full else (4, (0, .78, 1))
    shape = lambda t: radius * (.8 + .5 * t if t < .4 else max(0, 1 - ((t - .4) / .6) ** 3.4) ** .55)

    def point(i, k):
        t = steps[i]
        r, a = max(.02, shape(t) * (.84 + .3 * noise(i, k % n, seed))), 2 * pi * (k + .35 * noise(k % n, seed, i)) / n
        rise = t + .03 * (noise(k % n, i, seed) - .5) * (0 < i < len(steps) - 1)
        return c[0] + r * cos(a), y - .3 + (height + .3) * rise, c[1] + r * sin(a)

    def lit(p, i):
        """Light falls on it as on a soft body, not on its facets."""
        x, z = p[0] - c[0], p[2] - c[1]
        up = .12 + 1.6 * steps[i] ** 5
        size = hypot(x, z, up * radius) or 1
        return x / size, up * radius / size, z / size
    for i in range(len(steps) - 1):
        for k in range(n):
            where = ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))
            pts = [point(*w) for w in where]
            out = (sum(p[0] for p in pts) / 4 - c[0], .1, sum(p[2] for p in pts) / 4 - c[1])
            m.face(GREENS[int(noise(k, i, seed + 5) * 3)], pts, out, [(q * .8 * radius, -height * steps[j]) for j, q in where],
                   [lit(p, w[0]) for p, w in zip(pts, where)])
    for i in range(int(height * 3.5) if m.full else 0):
        t, a = .04 + .92 * noise(i, seed, 1), 2 * pi * noise(i, seed, 2)
        r, w, up = max(.12, shape(t)), .09 + .08 * noise(i, 3, seed), .3 + .28 * noise(i, seed, 4)
        p = [(c[0] + r * e * cos(a + v), y + height * t + u, c[1] + r * e * sin(a + v))
             for e, v, u in ((.86, -w / r, 0), (1.13, 0, .06), (.86, w / r, 0), (1.05, 0, up))]
        for u, v in ((0, 1), (1, 2)):
            m.face(GREENS[i % 3], [p[u], p[v], p[3]], (cos(a) + (u - .5) * sin(a), .1, sin(a) - (u - .5) * cos(a)))


def spruce(m, c, y, height, radius, seed=0):
    """Tiers of open drooping branches round a thin stem."""
    tiers, n = (8, 7) if m.full else (2, 5)
    if m.full:
        m.beam('wood_raw__5b4838', (c[0], y - .3, c[1]), (c[0], y + height * .5, c[1]), .14)
    for i in range(tiers):
        t = i / tiers
        low, high = y + height * (.08 + .84 * t), min(y + height, y + height * (.08 + .84 * t) + height * (.2 if m.full else .6))
        r = radius * (1 - t) ** .85 + .12
        rim = []
        for k in range(2 * n):
            a, reach = pi * (k + .7 * i) / n, r * ((.8 + .35 * noise(k, i, seed)) if k % 2 else .42)
            rim.append((c[0] + reach * cos(a), low + (0 if k % 2 else .3 * r), c[1] + reach * sin(a)))
        for k, (p, q) in enumerate(zip(rim, rim[1:] + rim[:1])):
            out = ((p[0] + q[0]) / 2 - c[0], .5 * r, (p[2] + q[2]) / 2 - c[1])
            m.face(GREENS[(k + i) % 3], [p, q, (c[0], high, c[1])], out)
            if m.full:
                m.face(GREENS[2], [p, q, (c[0], low + .35 * r, c[1])], (0, -1, 0))


def bush(m, c, y, r, seed=0):
    """A clipped ball of box."""
    n, rows = (9 if m.full else 4), []
    steps = ((.7, -.2), (1, .35), (.95, .85), (.62, 1.3), (.05, 1.48)) if m.full else ((1, -.2), (.95, .8), (.05, 1.4))
    for i, (u, v) in enumerate(steps):
        rows.append([(c[0] + r * u * (.92 + .16 * noise(k, i, seed)) * cos(2 * pi * k / n), y + r * v,
                      c[1] + r * u * (.92 + .16 * noise(k, i, seed)) * sin(2 * pi * k / n)) for k in range(n)])
    for low, high in zip(rows, rows[1:]):
        for k in range(n):
            pts = [low[k], low[(k + 1) % n], high[(k + 1) % n], high[k]]
            out = (sum(p[0] for p in pts) / 4 - c[0], .4 * r, sum(p[2] for p in pts) / 4 - c[1])
            m.face(GREENS[(k * 2 + seed) % 3], pts, out)


def hedge(m, front, line, grade, wide=.55, high=.95, seed=0):
    """Clipped box along a line of (s, out) points: a loaf with a soft, slightly uneven top."""
    profile = ((-1, -.3), (-1.05, .55), (-.7, .95), (.7, .95), (1.05, .55), (1, -.3))
    profile = profile if m.full else ((-1, -.3), (0, 1.1), (1, -.3))
    points = [front.at(*p) for p in line]
    marks = []
    for a, b in zip(points, points[1:]):
        f = Frame(a, b)
        n = max(1, round(f.length / 1.05)) if m.full else 1
        marks += [(f, -f.length / 2 + f.length * k / n) for k in range(n + (b == points[-1]))]
    rows = []
    for i, (f, s) in enumerate(marks):
        base = f.at(s)
        swell = [1 + .16 * (noise(i, k, seed) - .5) for k in range(len(profile))]
        rows.append([f.p(s, grade(*base) + high * h * v, wide * o * v) for (o, h), v in zip(profile, swell)])
    for i, (low, up) in enumerate(zip(rows, rows[1:])):
        f = marks[i][0]
        for k in range(len(profile) - 1):
            side = (profile[k][0] + profile[k + 1][0]) / 2
            m.face(GREENS[(i * 2 + k) % 3], [low[k], low[k + 1], up[k + 1], up[k]], (f.n[0] * side, .5, f.n[1] * side))
    for row, sign, f in ((rows[0], -1, marks[0][0]), (rows[-1], 1, marks[-1][0])):
        m.face(GREENS[2], row, (f.d[0] * sign, 0, f.d[1] * sign))


def rubble_wall(m, front, grade):
    """A dry wall with a broken top from the foot of the minaret to the north, past the domed chapel."""
    line = [(-21.5, 7.4), (-18.7, 7.3), (-15.9, 7.2), (-13.1, 7.1), (-10.6, 7), (-9.3, 6.95), (-8.2, 6.9)]
    tops = (1.9, 1.95, 1.85, 2, 1.7, 1.25, .6)
    for i, (p, q) in enumerate(zip(line, line[1:])):
        f = Frame(front.at(*p), front.at(*q))
        ground = [grade(*f.a), grade(*f.b)]
        m.solid(f.a, f.b, .32, min(ground) - .8, max(ground) + max(tops[i:i + 2]))
        half, n = f.length / 2, max(2, round(f.length / .7)) if m.full else 1
        for k in range(n):
            s0, s1 = -half + 2 * half * k / n, -half + 2 * half * (k + 1) / n
            t = (k + .5) / n
            y = ground[0] + (ground[1] - ground[0]) * t
            top = y + tops[i] + (tops[i + 1] - tops[i]) * t + (.3 * (noise(k, i) - .5) if m.full else 0)
            f.block(m, RUBBLE, s0, s1, y - .9, top - .2, -.3, .3)
            deep = .26 + .1 * noise(i, k)
            f.block(m, STONES[(k + i) % 3], s0 + .02, s1 - .03 * noise(k, 2), top - .22, top, -deep, deep)


def garden(m, front, choir, grade):
    """Thujas in clumps before the front and along the choir, spruces behind the street wall, clipped box."""
    trees = [(front.at(s, o), h, r) for s, o, h, r in FRONT] + [(choir.at(s, o), h, r) for s, o, h, r in CHOIR]
    trees += [((-157.2, -9.9), 6.4, .7), ((-156.3, -10.3), 5.6, .65)]
    for k, (c, h, r) in enumerate(trees):
        thuja(m, c, grade(*c), h, r, k)
    firs = [((-139.4, -9.8), 6.8, 1.7), ((-141.4, -13.4), 7.4, 1.8), ((-137.2, -17.3), 3.2, .8), ((-135.6, -21.5), 3.6, .9)]
    firs += [(front.at(s, o), h, .9) for s, o, h in ((-12, 9.2, 3), (-17.4, 9.4, 3.6))]
    for k, (c, h, r) in enumerate(firs):
        spruce(m, c, grade(*c), h, r, k)
    for k, line in enumerate(HEDGES):
        hedge(m, front, line, grade, seed=k)
    rubble_wall(m, front, grade)
    balls = [(-149.6, -12.2), (-148, -11.7), (-146.5, -11.2), (-145, -10.7), (-153.6, -11.4), (-150.4, -15.6), (-143.4, -10.3),
             front.at(-6, 9.2)]
    for k, c in enumerate(balls if m.full else []):
        bush(m, c, grade(*c), .55 + .2 * noise(k, 2) + .2 * (k == 7), k)
