"""Cast-iron lanterns of Troitska Street with their scrolls and flower bowls (t_002, t_007, t_010, t_014, t_091)."""
import math
import random

from town_kit import DOWN, IRON, LAMP, Frame, circle, drawn, knit, lathe, ring, thread

CLAY, PETALS = 'plain__a34a32', ('plain__b23a78', 'plain__c9568f', 'plain__8c2f66', 'plain__456331', 'plain__5a7a3c')
CREST = [(0, 4.36), (.12, 4.345), (.24, 4.29), (.34, 4.2), (.42, 4.08), (.5, 4.01), (.57, 4.05), (.61, 4.16), (.61, 4.38)]
BELLY = [(.47, 4.02), (.41, 3.9), (.3, 3.8), (.16, 3.74), (.03, 3.73)]
HEAD = [(.29, 4.82), (.3, 4.86), (.13, 4.98), (.07, 5.0), (.07, 5.06), (.1, 5.07), (.1, 5.1), (.02, 5.14)]


def spiral(s, y, r, start, turns, steps):
    """Points of a scroll that winds in to its eye."""
    return [(s + r * (1 - .82 * k / steps) * math.cos(start + turns * 2 * math.pi * k / steps),
             y + r * (1 - .82 * k / steps) * math.sin(start + turns * 2 * math.pi * k / steps)) for k in range(steps + 1)]


# Each scroll starts on the post or on one of the two long bars.
SCROLLS = [[(.07, 4.355), *spiral(.2, 4.1, .15, 1.75, -1.6, 12)], [(.44, 4.06), *spiral(.31, 3.93, .1, .6, 1.4, 9)],
           [(.03, 4.02), *spiral(.13, 3.87, .08, 1.9, -1.3, 8)], [(.49, 4.02), *spiral(.54, 3.93, .07, 1.8, -1.3, 7)]]


def wire(m, f, y, points, r):
    """A forged bar of three sides along points [(s, height), ...] in the plane of the arms."""
    loops = []
    for i, (s, h) in enumerate(points):
        (s0, h0), (s1, h1) = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        k = math.hypot(s1 - s0, h1 - h0)
        n = (h0 - h1) / k, (s1 - s0) / k
        loops.append([(f.p(s + n[0] * r * u, y + h + n[1] * r * u, r * v), (n[0] * u, n[1] * u, v))
                      for u, v in ((1, 0), (-.5, .87), (-.5, -.87))])
    for a, b in zip(loops, loops[1:]):
        for j in range(3):
            u, h, v = (a[j - 1][1][k] + a[j][1][k] for k in range(3))
            m.face(IRON, [a[j - 1][0], b[j - 1][0], b[j][0], a[j][0]],
                   (f.d[0] * u + f.n[0] * v, h, f.d[1] * u + f.n[1] * v))


def head(m, c, y, turn):
    """A four-sided lamp that widens upwards, under a swept roof."""
    ring(m, LAMP, c, [(.135, y + 4.44), (.24, y + 4.83)], 4, turn=turn, smooth=False)
    ring(m, IRON, c, [(r, y + h) for r, h in (HEAD if m.full else (HEAD[0], HEAD[2], HEAD[-1]))], 4, turn=turn, smooth=False)
    m.lid(IRON, circle(c, .29, 4, turn), y + 4.82, DOWN)


def cage(m, c, y, turn):
    """The small iron of a lamp: its foot and the four bars at its edges."""
    ring(m, IRON, c, [(.03, y + 4.33), (.05, y + 4.37), (.155, y + 4.41), (.155, y + 4.445)], 4, turn=turn, smooth=False)
    for low, high in zip(circle(c, .142, 4, turn), circle(c, .247, 4, turn)):
        m.beam(IRON, (low[0], y + 4.43, low[1]), (high[0], y + 4.83, high[1]), .022)


def bowl(m, c, y, seed):
    """A clay bowl, petunias over its rim."""
    ring(m, CLAY, c, [(.06, y), (.18, y + .04), (.27, y + .16), (.29, y + .2)], 12 if m.full else 6)
    rnd = random.Random(seed)
    if not m.full:
        ring(m, PETALS[0], c, [(.34, y + .14), (.32, y + .33), (.02, y + .45)], 6)
        return
    ring(m, PETALS[3], c, [(.27, y + .19), (.24, y + .31), (.02, y + .37)], 10)
    for _ in range(150):
        a, t, k = rnd.uniform(0, 2 * math.pi), rnd.random(), rnd.uniform(.042, .07)
        r, h = (.13 + .22 * math.sin(math.pi * t * .8), .42 - .4 * t)
        out = (math.cos(a), .7 - t, math.sin(a))
        p = (c[0] + r * out[0], y + h + rnd.uniform(-.04, .04), c[1] + r * out[2])
        side = (-out[2] * k, 0, out[0] * k)
        up = (-out[0] * k * (1 - t), k * .8, -out[2] * k * (1 - t))
        quad = [tuple(p[i] + u * side[i] + v * up[i] for i in range(3)) for u, v in ((-1, 0), (0, -1), (1, 0), (0, 1))]
        m.face(rnd.choice(PETALS), quad, out)


def lantern(m, c, y, turn, flowers=0):
    """Five metres of post: a thick foot to the hip, a thin shaft, a fan of scrolls and two lamps 1.2 m apart.

    `flowers` is the side of the post, -1 or 1, where a bowl hangs on a bracket; 0 for none."""
    d = (math.cos(turn), math.sin(turn))
    f = Frame((c[0] - d[0], c[1] - d[1]), (c[0] + d[0], c[1] + d[1]))
    shaft = [(.2, -.3), (.2, .06), (.13, .12), (.115, 1.24), (.17, 1.27), (.17, 1.32), (.08, 1.4), (.058, 3.4),
             (.09, 3.43), (.09, 3.49), (.035, 3.54), (.03, 4.42), (.055, 4.46), (.04, 4.52), (.01, 4.56)]
    had = drawn(m)
    lathe(m, IRON, c, y, shaft if m.full else [shaft[k] for k in (0, 3, 6, 11)])
    for sign in (-1, 1):
        head(m, f.at(sign * .61), y, turn + math.pi / 4)
        wire(m, f, y, [(sign * s, h) for s, h in (CREST if m.full else CREST[::4])], .019)
    # Post, bars and roofs are one piece, both glasses another, or the lamps hang in the air from afar (see sky.py).
    top = [f.p(s, y + h) for s, h in ((0, 3.4), (0, 4.36))]
    thread(m, LAMP, top)
    for sign in (-1, 1):
        x, z = circle(f.at(sign * .61), .135, 4, turn + math.pi / 4)[0]
        thread(m, LAMP, [top[1], f.p(sign * .42, y + 4.08), (x, y + 4.44, z)])
    knit(m, had, IRON)
    for sign in (-1, 1) if m.full else ():
        cage(m, f.at(sign * .61), y, turn + math.pi / 4)
        for curve in (BELLY, *SCROLLS):
            wire(m, f, y, [(sign * s, h) for s, h in curve], .019 if curve is BELLY else .016)
        wire(m, f, y, [(sign * s, h) for s, h in ((.07, 3.98), (.07, 3.5), (.09, 3.42), (.13, 3.4), (.14, 3.45))], .012)
    if flowers:
        bowl(m, f.at(flowers * .42), y + 2.5, round(c[0]))
        for bar in ([(.04, 2.16), (.14, 2.17), (.27, 2.24), (.37, 2.37), (.41, 2.51)], [(.04, 2.6), (.16, 2.63)]):
            wire(m, f, y, [(flowers * s, h) for s, h in bar], .018)
    m.round_solid(c, .2, y - .2, y + 4)
