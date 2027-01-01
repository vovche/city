"""Thujas and tall yellow flowers in the yard of the chapel in Dovzhok. See dovzhok_chapel.py."""
import math

from sight_kit import lathe, leaves, sprout

NEEDLES = ('plain__3d5426', 'plain__52702f', 'plain__67843a')
FLOWER, STALK, FOLIAGE = 'plain__e8c81e', 'plain__5d6a34', 'plain__5b5a30'
# A broad thuja with a blunt top: (share of the height, share of the radius).
SHAPE = ((0, .74), (.1, .93), (.28, 1), (.48, .98), (.64, .87), (.78, .68), (.9, .44), (1, .12))


def chance(j, q):
    """An even share between 0 and 1, the same at every build."""
    return (j * j * .3247 + j * (.5497 + q * .1731) + q * .271) % 1


def lobes(a, t, k):
    """How far the uneven crown stands out in the direction `a` at the share `t` of its height."""
    return 1 + .05 * math.sin(3 * a + k) + .03 * math.sin(5 * a + 2 * k + 7 * t)


def width(t):
    i = next(q for q in range(len(SHAPE) - 1) if t <= SHAPE[q + 1][0])
    (t0, r0), (t1, r1) = SHAPE[i:i + 2]
    return r0 + (r1 - r0) * (t - t0) / (t1 - t0)


def thuja(m, c, y, height, radius, k):
    """A dark heart under flat twigs that point up, several tips at the top; from afar the heart alone."""
    n, share = (10, .9) if m.full else (9, 1)
    rows = [SHAPE[q] for q in ((0, 2, 4, 5, 6, 7) if m.full else (0, 2, 3, 4, 5, 6))]

    def on(j, q):
        a, (t, r) = 2 * math.pi * q / n + k, rows[j]
        r *= radius * share * lobes(a, t, k)
        lift = 0 if m.full or j < len(rows) - 2 else .02 * height * math.sin(3 * a + k)
        high = y - .15 + (height * (.97 if m.full else 1) + .15) * t + lift
        return c[0] + r * math.cos(a), high, c[1] + r * math.sin(a)
    for j in range(len(rows) - 1):
        for q in range(n):
            a = 2 * math.pi * (q + .5) / n + k
            tone = NEEDLES[0] if m.full else NEEDLES[1 + int(chance(q + 1, j) * 1.4)]
            for tri in ((on(j, q), on(j, q + 1), on(j + 1, q + 1)), (on(j, q), on(j + 1, q + 1), on(j + 1, q))):
                m.face(tone, list(tri), (math.cos(a), .3, math.sin(a)))
    top = [on(len(rows) - 1, q) for q in range(n)]
    tip = (c[0], y + height * (.93 if m.full else .97), c[1])
    for p, q in zip(top, top[1:] + top[:1]):
        m.face(NEEDLES[0 if m.full else 1], [p, q, tip], (0, 1, 0))
    if m.full:
        twigs(m, c, y, height, radius, k)
        tips(m, c, y, height, radius, k)
    m.round_solid(c, .27, y - .3, y + 2)


def twigs(m, c, y, height, radius, k):
    count = round(190 * height * radius)
    for j in range(count):
        t, a = .01 + .93 * (j + .5) / count, 2.39996 * j + k
        r = radius * width(t) * lobes(a, t, k) * (.84 + .12 * chance(j, 1))
        d, lean, long = (math.cos(a), math.sin(a)), .02 + .1 * chance(j, 2), .16 + .2 * chance(j, 3)
        x, h, z, w = c[0] + d[0] * r, y + height * t - .14, c[1] + d[1] * r, .07 + .05 * chance(j, 4)
        m.face(NEEDLES[int(3 * chance(j, 5))], [(x - d[1] * w, h, z + d[0] * w), (x + d[1] * w, h, z - d[0] * w),
                                    (x + d[0] * lean, h + long, z + d[1] * lean)], (d[0], .35, d[1]))


def tips(m, c, y, height, radius, k):
    """Leaders of the crown: tufts of upright twigs of different height."""
    for j in range(9):
        a, r = 2.4 * j + k, radius * (.08 + .5 * (j / 9) ** .7)
        p = c[0] + r * math.cos(a), c[1] + r * math.sin(a)
        foot = y + height * (.9 - .22 * (r / radius) ** 1.5 - .08)
        sprout(m, NEEDLES[1 + j % 2], p, foot, .13, height * (.13 + .05 * (j * .618 % 1)), 4, a)


def flower(m, c, y, high, k):
    """A plant with brown and green leaves up to a man's breast and small yellow heads on thin stalks."""
    if not m.full:
        rows = [(.25, -.1), (.32, .4), (.28, .75), (.17, .95), (.01, 1)]
        lathe(m, FOLIAGE, c, y, [(r, h * high * .74) for r, h in rows], 5, k)
    else:
        leaves(m, c, y - .05, .3, high * .74, FOLIAGE)
        sprout(m, STALK, c, y + .3, .26, high * .6, 5, k)
        sprout(m, FOLIAGE, c, y + .5, .2, high * .5, 4, k + 1)
    for j in range(3 if m.full else 1):
        a, r = 2.4 * j + 1.7 * k, .08 + .08 * j
        tip = c[0] + r * math.cos(a), y + high * (1 - .1 * j), c[1] + r * math.sin(a)
        foot = c[0] + r * .3 * math.cos(a), y + high * .5, c[1] + r * .3 * math.sin(a)
        for turn in (0, 1.57) if m.full else ():
            w = (.008 * math.cos(turn), .008 * math.sin(turn))
            for sign in (1, -1):
                m.face(STALK, [(foot[0] - w[0], foot[1], foot[2] - w[1]), (foot[0] + w[0], foot[1], foot[2] + w[1]),
                               tip], (-w[1] * sign, 0, w[0] * sign))
        daisy(m, tip, a)


def daisy(m, c, a):
    """A six-pointed head that looks up and to the street, seen from both sides."""
    lean = .5 + .3 * math.sin(a)
    u, v = (0, 0, 1), (.7071 * (1 + lean / 4), .7071, 0)
    for turn in (0, 1.047):
        tri = [tuple(c[k] + .06 * (math.cos(turn + q * 2.0944) * u[k] + math.sin(turn + q * 2.0944) * v[k])
                     + turn * (-.01, .01, 0)[k] for k in range(3)) for q in range(3)]
        for out in ((-1, 1, 0), (1, -1, 0)):
            m.face(FLOWER, tri, out)
