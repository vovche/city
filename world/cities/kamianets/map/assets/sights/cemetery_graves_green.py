"""Green of the old cemetery: box hedges and the tall bed as long loaves of leaves, and clumps of day lilies."""
import math
import random

from memory_square_parts import drawn
from sight_kit import shade


def loaf(m, grade, a, b, half, high, leaf, per_metre, mat, seed):
    """A dense strip of leaves from a to b, `half` to either side: a dark lumpy heart under leaves `leaf` long."""
    dice = random.Random(seed)
    long = math.dist(a, b)
    d = tuple((q - p) / long for p, q in zip(a, b))

    def spot(t, turn, swell):
        """A point of the skin: t metres along, `turn` from one foot over the top to the other."""
        end = max(0.0, 1 - min(t, long - t) / .3)
        k = swell * math.sqrt(max(.04, 1 - end * end))
        across, up = math.cos(turn), math.sin(turn)
        o = half * k * math.copysign(abs(across) ** .5, across)
        x, z = a[0] + d[0] * t - d[1] * o, a[1] + d[1] * t + d[0] * o
        return x, drawn(grade, x, z) - .03 + high * k * max(up, 0) ** .5, z

    def out(turn, t):
        end = 1.5 * ((t > long - .2) - (t < .2))
        s, u = math.cos(turn), math.sin(turn)
        return d[0] * end - d[1] * s, u, d[1] * end + d[0] * s

    sides, piece = (9, .4) if m.full else (5, 1.6)
    inner = max(1, round((long - .7) / piece))
    rows = [0, .1, *(.35 + (long - .7) * i / inner for i in range(inner + 1)), long - .1, long]
    pieces = len(rows) - 1
    lump = {(i, j): (.86 + .1 * dice.random()) if m.full else .98 for i in range(pieces + 1) for j in range(sides + 1)}
    heart = shade(mat, .62 if m.full else .8)
    node = lambda i, j: spot(rows[i], math.pi * j / sides, lump[i, j])
    for i in range(pieces):
        for j in range(sides):
            mid = math.pi * (j + .5) / sides
            p, q, r, s = node(i, j), node(i + 1, j), node(i + 1, j + 1), node(i, j + 1)
            for tri in ((p, q, r), (p, r, s)):
                m.face(heart, list(tri), out(mid, long / 2))
    for end, sign in ((0, -1), (pieces, 1)):
        m.face(heart, [node(end, j) for j in range(sides + 1)], (d[0] * sign, 0, d[1] * sign))
    for k in range(round(long * per_metre) if m.full else 0):
        t, q = dice.uniform(0, long), dice.uniform(-1, 1)
        turn = math.acos(q * abs(q))                      # evenly over the top, or evenly up a side
        if dice.random() > half / (half + high):
            turn = math.asin(max(.02, q * q)) if q > 0 else math.pi - math.asin(max(.02, q * q))
        x, y, z = spot(t, turn, dice.uniform(.9, 1.04))
        n = [v + dice.uniform(-.55, .55) for v in out(turn, t)]
        size = leaf * dice.uniform(.75, 1.25)
        spin = dice.uniform(0, 6.28)
        u = [math.cos(spin) * .7, .75, math.sin(spin) * .7]
        s = sum(p * q for p, q in zip(u, n)) / sum(q * q for q in n)
        u = [p - s * q for p, q in zip(u, n)]
        r = math.hypot(*u) or 1
        u = [p / r * size for p in u]
        w = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]]
        w = [p / math.hypot(*n) * .27 for p in w]
        at = lambda f, g: (x + u[0] * f + w[0] * g, y + u[1] * f + w[1] * g, z + u[2] * f + w[2] * g)
        m.face(shade(mat, (.85, 1.0, 1.15, 1.4)[k % 4]), [at(-.5, 0), at(.05, 1), at(.5, 0), at(.05, -1)], n)


def blade(m, mat, c, y, turn, reach, tall, wide):
    """A long leaf that rises and hangs over, seen from both sides."""
    d = math.cos(turn), math.sin(turn)
    rows = [(0, 0, 1), (.2, .66, 1), (.5, 1, .9), (.82, .84, .6), (1.05, .42, .05)]
    edge = lambda sign: [(c[0] + d[0] * reach * r - d[1] * wide * w * sign / 2, y + tall * h,
                          c[1] + d[1] * reach * r + d[0] * wide * w * sign / 2) for r, h, w in rows]
    left, right = edge(1), edge(-1)
    for k in range(4):
        pts = [left[k], right[k], right[k + 1], left[k + 1]]
        for sign in (1, -1):
            m.face(mat, pts, (-.5 * d[0] * sign, sign, -.5 * d[1] * sign))


def lilies(m, f, s, o, y, size, count=26):
    """A clump of day lily leaves."""
    for k in range(count):
        c = f.at(s + .07 * math.cos(2.4 * k) * size, o + .07 * math.sin(2.4 * k) * size)
        far = .45 + .55 * (k * .618 % 1)
        blade(m, ('plain__6b9a42', 'plain__578536', 'plain__86ac55')[k % 3], c, y, 2.4 * k + s, .62 * far * size,
              .44 * (1.25 - .5 * far) * size, .026)
