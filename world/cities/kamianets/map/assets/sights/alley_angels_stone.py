"""Surfaces in one piece for the cherubs of alley_angels_parts.py: `skin` through rows of points, and with it the stone they
lean on, the cloth round their hips, the wings and the vine round the capital. `g` is a Figure: f ahead, h up, s aside.
"""
import math

from castle_kit import cross, unit
from swan_lake_parts import noise

SNOW = 'plaster_worn__eeece6'


def skin(m, mat, loops, soft=True, ends=True):
    """One surface through closed loops of as many points each, turned outwards; `ends` closes the first and the last."""
    n, tris, sums = len(loops[0]), [], {}
    for k in range(len(loops) - 1):
        for j in range(n):
            a, b, c, d = (k, j), (k, (j + 1) % n), (k + 1, (j + 1) % n), (k + 1, j)
            tris += [(a, b, c), (a, c, d)]
    at = lambda q: loops[q[0]][q[1]]
    middle = tuple(sum(p[i] for loop in loops for p in loop) / n / len(loops) for i in range(3))
    turned, outs = 0.0, []
    for tri in tris:
        p, q, r = map(at, tri)
        out = cross(tuple(v - w for v, w in zip(q, p)), tuple(v - w for v, w in zip(r, p)))
        outs.append(out)
        turned += sum(o * (v - w) for o, v, w in zip(out, p, middle))
        for key in tri:
            sums[key] = tuple(v + w for v, w in zip(sums.get(key, (0, 0, 0)), out))
    sign = 1 if turned > 0 else -1
    for tri, out in zip(tris, outs):
        m.face(mat, [at(q) for q in tri], tuple(sign * v for v in out),
               normals=[unit(tuple(sign * v for v in sums[q])) for q in tri] if soft and m.full else None)
    for loop in (loops[0][::-1], loops[-1]) if ends else ():
        c = tuple(sum(p[i] for p in loop) / n for i in range(3))
        for p, q in zip(loop, loop[1:] + loop[:1]):
            m.face(mat, [p, q, c], tuple(sign * v for v in cross(tuple(v - w for v, w in zip(q, p)),
                                                                tuple(v - w for v, w in zip(c, p)))))


def rock(g):
    """The stone a cherub kneels in and leans against: one rough mass from the hip down to a wide base."""
    rows = [(0, -3.2, -.32, .95), (.18, -3.27, -.4, 1.0), (.42, -3.2, -.85, .97), (.7, -3.2, -1.36, .92),
            (.95, -3.08, -1.85, .86), (1.3, -3.1, -2.06, .8), (1.65, -2.95, -2.1, .7), (2.0, -2.94, -2.16, .6),
            (2.3, -2.8, -2.24, .46), (2.52, -2.66, -2.36, .26)]
    rows, sides = (rows, 20) if g.m.full else (rows[::3], 6)
    loops = []
    for k, (h, back, front, wide) in enumerate(rows):
        loop = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            r = 1 + (.2 * noise(k // 2, j // 2, back) - .1 + .08 * noise(k, j)) * (g.m.full and front < -.5)
            loop.append(g.p((back + front) / 2 + (front - back) / 2 * math.cos(a) * r, h + (.1 * noise(j, k, 3) if k else 0),
                            wide * math.sin(a) * r))
        loops.append(loop)
    skin(g.m, g.mat, loops, soft=False)


def drape(g, waist, hip):
    """A cloth wound round the hips down to the middle of the thighs, with a few shallow slanting folds."""
    (f1, h1, w1, d1), (f0, h0, w0, d0) = waist, hip
    count, sides = (10, 32) if g.m.full else (2, 6)
    loops = []
    for k in range(count + 1):
        t = k / count
        lip = .13 if g.m.full and k in (0, count) else 0  # its edges turn in to the body
        q = min(1, max(0, (k - 1) / (count - 2))) if g.m.full else t
        f, h = f1 + (f0 + .03 - f1) * min(1, q * 1.5), h1 - .02 + (h0 - .62 - h1) * q
        w = w1 + .06 + (w0 + .17 - w1 - .06) * min(1, q * 1.4) - lip
        d = d1 + .06 + (d0 + .08 - d1 - .06) * min(1, q * 1.4) - lip
        loop = []
        for j in range(sides):
            a = 2 * math.pi * j / sides
            fold = .045 * math.sin(6 * a + 5 * q) * (.35 + .65 * q) if g.m.full else 0
            slant = .16 * math.sin(a) * (2 * q - 1) - .3 * d * math.cos(a) * (1 - .8 * q)
            loop.append(g.p(f + (d + fold) * math.cos(a), h + slant, (w + fold) * math.sin(a)))
        loops.append(loop)
    skin(g.m, g.mat, loops)


def wing(g, s):
    """A butterfly's wing in one sheet: five raised lobes that fan out of the shoulder to a scalloped edge."""
    edge = curve([(-2.3, 5.42), (-2.52, 5.0), (-2.6, 4.5), (-2.72, 3.95), (-2.8, 3.5), (-2.5, 3.15), (-2.2, 3.02)], 5)
    edge, reach = (edge, (0, .1, .3, .5, .7, .86, .96, 1)) if g.m.full else (edge[::6], (0, .5, 1))
    loops, last = [], len(edge) - 1
    for u in reach:
        faces = [], []
        for j, (f, h) in enumerate(edge):
            v = j / last
            lobe = abs(math.sin(5 * math.pi * v)) if g.m.full else 1
            far = u * (.9 + .1 * lobe ** .7)
            root = -1.56 - .06 * v, 4.42 - .5 * v
            out = .26 + .68 * far ** .8 - .1 * v * u + .07 * lobe * u ** .5
            half = .05 * min(1, 12 * u, 6 * (1 - u))
            for side, thick in zip(faces, (half, -half)):
                side.append(g.p(root[0] + (f - root[0]) * far, root[1] + (h - root[1]) * far, (out + thick) * s))
        loops.append(faces[0] + faces[1][::-1])
    skin(g.m, g.mat, loops, ends=False)


def vine(m, mat, c, y, r):
    """The wave that runs round the capital: one closed ridge, 16 waves about the height y."""
    count, loops = 16 * 9, ([], [], [])
    for k in range(count):
        a = 2 * math.pi * k / count
        lift = .013 * math.sin(16 * a)
        for loop, up, out in zip(loops, (-.011, 0, .011), (-.006, .012, -.006)):
            loop.append((c[0] + (r + out) * math.cos(a), y + lift + up, c[1] + (r + out) * math.sin(a)))
    skin(m, mat, loops, ends=False)


def curve(points, steps=3):
    """A smooth line through the points."""
    out = []
    for k in range(len(points) - 1):
        a, b, c, d = (points[min(max(k + i, 0), len(points) - 1)] for i in (-1, 0, 1, 2))
        for j in range(steps):
            t = j / steps
            out.append(tuple(q + .5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p)))
                             for p, q, r, s in zip(a, b, c, d)))
    return [*out, points[-1]]
