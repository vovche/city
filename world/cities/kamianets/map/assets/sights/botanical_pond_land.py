"""Ground and plants of the botanical garden: sheets laid exactly over the triangles of the terrain, conifers of small twigs."""
import math

from sight_kit import UP, lathe, shade, triangulate


def beyond(points, d):
    """The closed outline moved `d` metres outwards (the pond runs clockwise from the north on this map: x east, z south)."""
    out = []
    for p, q, r in zip(points[-1:] + points[:-1], points, points[1:] + points[:1]):
        n = [((b[1] - a[1]) / math.dist(a, b), -(b[0] - a[0]) / math.dist(a, b)) for a, b in ((p, q), (q, r))]
        s = (n[0][0] + n[1][0], n[0][1] + n[1][1])
        k = 2 * d / (s[0] ** 2 + s[1] ** 2)
        out.append((q[0] + s[0] * k, q[1] + s[1] * k))
    return out


def dense(points, step):
    out = []
    for a, b in zip(points, points[1:] + points[:1]):
        n = max(1, round(math.dist(a, b) / step))
        out += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
    return out


class Terrain:
    """Height of the terrain as it is drawn: every cell is two triangles, cut from its north-west to its south-east corner."""

    def __init__(self, ground):
        self.g = ground.g

    def __call__(self, x, z):
        g, r = self.g, self.g['rows']
        fx, fz = (x - g['x0']) / g['step'], (z - g['z0']) / g['step']
        i, j = min(max(int(fx), 0), len(r[0]) - 2), min(max(int(fz), 0), len(r) - 2)
        a, b = fx - i, fz - j
        north, south, west, east = r[j][i], r[j + 1][i + 1], r[j + 1][i], r[j][i + 1]
        if a > b:
            return north + (east - north) * a + (south - east) * b
        return north + (south - west) * a + (west - north) * b

    def cells(self, pts):
        """Triangles (x, z) of the terrain round a polygon."""
        g, s = self.g, self.g['step']
        i0, i1, j0, j1 = (math.floor((f(p[k] for p in pts) - g[o]) / s) for k, o in ((0, 'x0'), (1, 'z0')) for f in (min, max))
        for i in range(i0, i1 + 1):
            for j in range(j0, j1 + 1):
                a, b, c, d = ((g['x0'] + s * (i + u), g['z0'] + s * (j + v)) for u, v in ((0, 0), (1, 0), (1, 1), (0, 1)))
                yield a, b, c
                yield a, c, d


def clip(pts, tri):
    """The part of a convex polygon (x, z, height) inside a triangle (x, z)."""
    turn = (tri[1][0] - tri[0][0]) * (tri[2][1] - tri[0][1]) - (tri[1][1] - tri[0][1]) * (tri[2][0] - tri[0][0])
    for a, b in zip(tri, tri[1:] + tri[:1]):
        side = [((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) * math.copysign(1, turn) for p in pts]
        out = []
        for k, p in enumerate(pts):
            q, d, e = pts[k - 1], side[k], side[k - 1]
            if (d > 1e-9) != (e > 1e-9) and abs(d - e) > 1e-9:
                t = e / (e - d)
                out.append(tuple(u + (v - u) * t for u, v in zip(q, p)))
            if d > 1e-9:
                out.append(p)
        pts = out
        if len(pts) < 3:
            return []
    return pts


def drape(m, mat, tri, terrain, lift):
    """A triangle (x, z, height) that never lies less than `lift` over the terrain: cut along the edges of its triangles."""
    for cell in terrain.cells(tri):
        part = clip(list(tri), cell)
        if part:
            m.face(mat, [(x, max(h, terrain(x, z) + lift), z) for x, z, h in part], UP)


def lay(m, mat, outline, terrain, lift):
    """A flat polygon laid `lift` over the terrain; a third number of a point is the least height there."""
    high = {tuple(p[:2]): p[2] if len(p) > 2 else 0 for p in outline}
    for tri in triangulate([tuple(p[:2]) for p in outline]):
        drape(m, mat, [(*p, high[tuple(p)]) for p in tri], terrain, lift)


CONE = lambda up: (1 - up) ** .8 * (.9 + .1 * min(1, up * 8))
MOUND = lambda up: math.sqrt(max(0, 1 - (up * 1.12 - .22) ** 2)) * (1 - .35 * up ** 3)
FLAME = lambda up: (.72 + .28 * math.sin(math.pi * min(1, up / .6))) * (1 - up) ** .45


def conifer(m, c, y, radius, height, mat, shape=CONE, count=220, size=.13, rise=.7):
    """Dense small twigs over a dark heart; shape(0..1) gives the radius from the ground to the tip."""
    levels = (0, .15, .35, .6, .82)
    lathe(m, shade(mat, .62) if m.full else mat, c, y - .05,
          [(radius * shape(u) * (.84 if m.full else 1), height * u) for u in levels] + [(.015, height * .97)], 8 if m.full else 6)
    if not m.full:
        return
    for k in range(count):
        up = 1 - (1 - (k + .5) / count) ** (.55 if shape is CONE else .75)
        a = 2.39996 * k + c[0]
        d, r = (math.cos(a), math.sin(a)), radius * shape(up) * (.8 + .1 * (k * .618 % 1))
        tilt = rise * (.6 + .8 * up) + .35 * (k * .382 % 1)
        long, w = size * (.9 + .7 * (k * .7549 % 1)), size * .3
        x, h, z = c[0] + d[0] * r, y + height * up * .95, c[1] + d[1] * r
        tip = (x + d[0] * long * math.cos(tilt), h + long * math.sin(tilt), z + d[1] * long * math.cos(tilt))
        pts = [(x - d[1] * w, h, z + d[0] * w), (x + d[1] * w, h, z - d[0] * w), tip]
        for sign in (1, -1):
            m.face(shade(mat, (1, 1.18, .84)[k % 3]), pts, tuple(sign * q for q in (-d[0] * math.sin(tilt), math.cos(tilt),
                                                                                       -d[1] * math.sin(tilt))))
