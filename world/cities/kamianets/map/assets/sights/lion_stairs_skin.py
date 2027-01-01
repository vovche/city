"""Clay for sculpture: rounded bodies that melt into one another, cut into a skin with smooth normals.

A `Clay` is a list of balls and limbs with the width of the seam where each one joins (or cuts) what was there before;
calling it gives the distance to its surface, negative inside. `skin` turns any such distance into triangles, `strand` lays
a tapered bent lock over it, `pipe` bends a round bar, `split` parts a skin along a line. All in the figure's own metres:
f ahead, h up, s to its right. Standard library only.
"""
import math

import sight_kit  # noqa: F401  (it knows the way to the kits)
from castle_kit import cross, unit


def gradient(field, p, e=.005):
    """The direction straight out of a body near its surface."""
    return unit(tuple(field(*(v + e * (i == k) for i, v in enumerate(p))) - field(*(v - e * (i == k) for i, v in enumerate(p)))
                      for k in range(3)))


def ball(c, r, tilt=0.0):
    """An egg with half axes r; `tilt` lifts its front, in degrees."""
    (cf, ch, cs), (rf, rh, rs) = c, r
    ct, st = math.cos(math.radians(tilt)), math.sin(math.radians(tilt))

    def far(f, h, s):
        f, h, s = f - cf, h - ch, s - cs
        f, h = (f * ct + h * st) / rf, (h * ct - f * st) / rh
        s /= rs
        inner = math.sqrt(f * f + h * h + s * s)
        slope = math.sqrt((f / rf) ** 2 + (h / rh) ** 2 + (s / rs) ** 2)
        return inner * (inner - 1) / slope if slope > 1e-9 else -min(r)
    return far


def limb(a, ra, b, rb):
    """A round bar from a to b, `ra` thick at one end and `rb` at the other."""
    d = tuple(q - p for p, q in zip(a, b))
    long = sum(v * v for v in d)

    def far(f, h, s):
        f, h, s = f - a[0], h - a[1], s - a[2]
        t = min(1.0, max(0.0, (f * d[0] + h * d[1] + s * d[2]) / long))
        return math.sqrt((f - d[0] * t) ** 2 + (h - d[1] * t) ** 2 + (s - d[2] * t) ** 2) - ra - (rb - ra) * t
    return far


class Clay:
    """Rows of (seam, body): a seam below zero cuts the body out. Both sides are alike (s and -s)."""

    def __init__(self, *rows):
        self.rows = rows

    def __call__(self, f, h, s):
        s, out = abs(s), 9.0
        for seam, body in self.rows:
            far = body(f, h, s)
            if seam > 0:
                gap = max(0.0, 1 - abs(out - far) / seam)
                out = min(out, far) - gap * gap * seam / 4
            else:
                gap = max(0.0, 1 - abs(out + far) / -seam)
                out = max(out, -far) - gap * gap * seam / 4
        return out


def skin(field, low, high, cell, hide=None):
    """Triangles of (point, normal) where `field` is zero in the box low..high; `hide` says which points nobody sees."""
    low = [v - cell for v in low]
    size = [math.ceil((b - a) / cell) + 3 for a, b in zip(low, high)]
    at = lambda i, j, k: (low[0] + i * cell, low[1] + j * cell, low[2] + k * cell)
    value = [[[field(*at(i, j, k)) for k in range(size[2])] for j in range(size[1])] for i in range(size[0])]
    get = lambda q: value[q[0]][q[1]][q[2]]
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    edges = [(a, b) for a in corners for b in corners if a < b and sum(p != q for p, q in zip(a, b)) == 1]
    points = {}

    def point(cube):
        if cube not in points:
            cuts = []
            for a, b in edges:
                a, b = (tuple(c + v for c, v in zip(cube, e)) for e in (a, b))
                va, vb = get(a), get(b)
                if (va < 0) != (vb < 0):
                    cuts.append(tuple(p + (q - p) * va / (va - vb) for p, q in zip(at(*a), at(*b))))
            p = tuple(sum(c[i] for c in cuts) / len(cuts) for i in range(3))
            n = gradient(field, p)
            step = max(-cell / 2, min(cell / 2, field(*p)))
            p = tuple(v - d * step for v, d in zip(p, n))
            points[cube] = p, gradient(field, p)
        return points[cube]
    out = []
    for axis in range(3):
        u, v = [(1, 2), (2, 0), (0, 1)][axis]
        for i in range(1, size[0] - 1):
            for j in range(1, size[1] - 1):
                for k in range(1, size[2] - 1):
                    here = (i, j, k)
                    if (get(here) < 0) == (get(tuple(c + (n == axis) for n, c in enumerate(here))) < 0):
                        continue
                    four = [point(tuple(c - du * (n == u) - dv * (n == v) for n, c in enumerate(here)))
                            for du, dv in ((0, 0), (1, 0), (1, 1), (0, 1))]
                    if hide and all(hide(*q[0]) for q in four):
                        continue
                    short = math.dist(four[0][0], four[2][0]) <= math.dist(four[1][0], four[3][0])
                    out += [[four[n] for n in tri] for tri in (((0, 1, 2), (0, 2, 3)) if short else ((0, 1, 3), (1, 2, 3)))]
    return out


# Across a lock: aside, up, where it looks (aside, up). Two rolls with a sharp parting between them.
ROLLS = [[(-1, -1, -1, .2), (-.9, .25, -.9, .5), (-.5, 1, -.1, 1), (0, .4, .8, .6)],
         [(0, .4, -.8, .6), (.5, 1, .1, 1), (.9, .25, .9, .5), (1, -1, 1, .2)]]


PLAIN = [[(-1, -1, -1, .3), (0, 1, 0, 1), (1, -1, 1, .3)]]              # one plain ridge, for the light model


def split(tris, field):
    """The triangles in two heaps, inside and outside of `field`, cut cleanly along its edge."""
    heaps = [], []
    for tri in tris:
        far = [field(*p) for p, _ in tri]
        signs = [v >= 0 for v in far]
        if len(set(signs)) == 1:
            heaps[signs[0]].append(tri)
            continue
        k = next(k for k in range(3) if signs.count(signs[k]) == 1)
        (a, b, c), (fa, fb, fc) = (tri[k:] + tri[:k]), (far[k:] + far[:k])
        between = lambda q, fq: tuple(tuple(u + (v - u) * fa / (fa - fq) for u, v in zip(*pair)) for pair in zip(a, q))
        ab, ac = between(b, fb), between(c, fc)
        heaps[signs[k]].append([a, ab, ac])
        heaps[not signs[k]].extend(([ab, b, c], [ab, c, ac]))
    return heaps


def pipe(rows, sides):
    """A bent round bar through rows of (point, radius), smooth all round; its ends stay open."""
    rings = []
    for k, (p, r) in enumerate(rows):
        ahead = unit(tuple(b - a for a, b in zip(rows[max(k - 1, 0)][0], rows[min(k + 1, len(rows) - 1)][0])))
        side = unit(cross(ahead, (0, 1, .01)))
        up = cross(side, ahead)
        turns = [(math.cos(6.2832 * j / sides), math.sin(6.2832 * j / sides)) for j in range(sides)]
        out = [tuple(u * a + v * b for u, v in zip(side, up)) for a, b in turns]
        rings.append([(tuple(v + r * d for v, d in zip(p, n)), n) for n in out])
    return [tri for low, high in zip(rings, rings[1:]) for j in range(sides) for i in [(j + 1) % sides]
            for tri in ([low[j], low[i], high[i]], [low[j], high[i], high[j]])]


def strand(rows, field, deep=.03, rolls=ROLLS):
    """A lock through rows of (point, half width): its sides go `deep` under the line, a parting runs along its back."""
    rings = []
    for k, (p, wide) in enumerate(rows):
        ahead = unit(tuple(b - a for a, b in zip(rows[max(k - 1, 0)][0], rows[min(k + 1, len(rows) - 1)][0])))
        up = gradient(field, p, .02)
        side = unit(cross(ahead, up))
        rings.append([[(tuple(p[i] + side[i] * u * wide + up[i] * (v * wide * .7 if v > 0 else -deep) for i in range(3)),
                        unit(tuple(side[i] * a + up[i] * b for i in range(3)))) for u, v, a, b in roll] for roll in rolls])
    out = []
    for lower, upper in zip(rings, rings[1:]):
        for low, high in zip(lower, upper):
            for j in range(len(low) - 1):
                out += [[low[j], low[j + 1], high[j + 1]], [low[j], high[j + 1], high[j]]]
    return out
