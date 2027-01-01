"""The maple behind the pillar of the spring of Mary and the boulder at its foot.

Photographs 00, 01, 04, 06: two or three thin dark stems which part at the ground, the left one bent low over the slope,
an open crown of fresh broad leaves that begins over the top of the pillar and rises behind the cross; a rounded
grey-brown boulder half sunk in the earth between the tree and the path.
guess: height (4.8 m, from the shaft beside it), every single twig.
"""
import math

from castle_kit import unit
from grotto_well_parts import chance
from hunski_willows import tube

BARK, ROCK = 'wood_raw__4b3e33', ('limestone_rock__75695a', 'limestone_rock__6a5e50', 'limestone_rock__807463')
LEAF = 'plain__86b23a', 'plain__74a233', 'plain__98c248', 'plain__62892f'
ROOT = -.35, -3.65                                        # local place of the tree
# each stem: points (s, o, height over the root), and its thickness below
STEMS = ((((-.28, .1, -.3), (-.55, .2, .25), (-.72, .1, .8), (-.68, -.05, 1.5), (-.95, -.3, 2.4),
           (-1.3, -.4, 3.3)), .06),
         (((-.02, 0, -.3), (-.08, -.05, .4), (-.22, -.15, 1.0), (-.12, -.3, 1.9), (.1, -.5, 2.9),
           (-.05, -.6, 4.1)), .085),
         (((.06, .02, -.3), (.2, 0, .5), (.42, -.1, 1.1), (.85, -.2, 1.8), (1.2, -.45, 2.6), (1.35, -.6, 3.5)), .07))


def along(line, t):
    """The place at the share `t` of a stem."""
    k = min(len(line) - 2, int(t * (len(line) - 1)))
    u = t * (len(line) - 1) - k
    return tuple(a + (b - a) * u for a, b in zip(line[k], line[k + 1]))


def boughs():
    """Boughs out of the upper part of every stem, in turn to all sides, the lower ones longer."""
    for n, (line, thick) in enumerate(STEMS):
        for k in range(9):
            t = .42 + .58 * k / 8
            a, long = 2.4 * k + 2.1 * n, 1.8 - .8 * k / 8 + .3 * chance(n, k, 71)
            p = along(line, t)
            way = math.cos(a), math.sin(a)
            if p[2] < 2.4 and way[1] > 0:                  # nothing hangs before the cross
                way = way[0], -way[1]
            rows = [tuple(p[i] + (way[i] * long * u if i < 2 else long * (.5 * u - .22 * u * u)) for i in range(3))
                    for u in (0, .35, .7, 1)]
            yield rows, thick * .38, n * 9 + k


def spray(m, at, p, a, size, mat):
    """Three pointed leaves that spread from the end of a twig."""
    for k in (-1, 0, 1):
        b, drop = a + .95 * k, .25 - .55 * chance(p[0], k, 72)
        long = size * (1 - .2 * abs(k))
        d, e = (math.cos(b), math.sin(b)), (-math.sin(b), math.cos(b))
        roll = 1.3 * (chance(p[1], k, 79) - .5)
        spot = lambda u, v: at(tuple(p[i] + (d[i] * u + e[i] * v if i < 2 else drop * u + roll * v) for i in range(3)))
        m.face(mat, [spot(0, 0), spot(.55 * long, .42 * long), spot(long, 0), spot(.55 * long, -.42 * long)], (0, 1, 0))


def maple(m, f, bank):
    """Stems, boughs and leaves; from afar fewer and larger leaves. Not solid: the pillar stands a metre away."""
    low = bank.ground(*ROOT)
    at = lambda q: f.p(ROOT[0] + q[0], low + q[2], ROOT[1] + q[1])
    for line, thick in STEMS:
        last = len(line) - 1
        tube(m, BARK, [(at(q), max(thick * (1.25 - 1.1 * k / last), .012)) for k, q in enumerate(line)],
             7 if m.full else 3)
    for rows, thick, key in boughs():
        if m.full:
            tube(m, BARK, [(at(q), thick * (1 - .28 * k)) for k, q in enumerate(rows)], 4)
        for k in range(44 if m.full else 7):
            u = .22 + .8 * chance(key, k, 73)
            side = (.2 + .42 * u) * (2 * chance(key, k, 74) - 1)
            p = along(rows, min(u, .999))
            d = unit((rows[3][0] - rows[0][0], 0, rows[3][1] - rows[0][1]))
            q = (p[0] - d[2] * side, p[1] + d[0] * side, p[2] + .95 * (chance(key, k, 75) - .4))
            a = math.atan2(d[2], d[0]) + 1.1 * (1 if side > 0 else -1) + chance(key, k, 76)
            spray(m, at, q, a, (.2 + .09 * chance(key, k, 77)) if m.full else .55, LEAF[int(4 * chance(key, k, 78))])


def boulder(m, f, bank):
    """An uneven rounded rock, wider than high."""
    s, o = -.95, -3.0
    low, around = min(bank.ground(s + a, o + b) for a in (-.3, .3) for b in (-.2, .2)), 9 if m.full else 6
    rows = [(.95, -.25), (1.08, .1), (.95, .3), (.55, .43)]
    spot = lambda r, h, k: (lambda q, a: f.p(s + .36 * q * math.cos(a), low + h * (.85 + .3 * chance(k, h, 81)),
                                             o + .27 * q * math.sin(a)))(r * (.8 + .36 * chance(k, r, 82)),
                                                                        2 * math.pi * (k + .5 * chance(k, 83)) / around)
    rings = [[spot(r, h, k) for k in range(around)] for r, h in rows]
    peak, middle = f.p(s - .05, low + .47, o), f.p(s, low + .1, o)
    out = lambda tri: tuple(sum(q[i] for q in tri) / 3 - middle[i] for i in range(3))
    for k in range(around):
        n = (k + 1) % around
        faces = [(rings[-1][k], rings[-1][n], peak)]
        for a, b in zip(rings, rings[1:]):
            faces += [(a[k], a[n], b[n]), (a[k], b[n], b[k])]
        for j, tri in enumerate(faces):
            m.face(ROCK[int(3 * chance(k, j, 84))], list(tri), out(tri))
