"""The pedimented front of the old hospital building on Ohiienka street 20a, after a-ohi-20a/00 (2015).

Three bays between four giant pilasters. The paint is as the photograph shows it: clean orange only in small fields
under the windows, worn grey plaster beside them and between the storeys, mint pilasters mottled along their edges.
"""
import math

from hospital_main_parts import (APEX, BARE, BASE, EDGE, FRAME, HIGH, LEDGE, LOW, MINT, ORANGE, OUT, PITCH, RED, ROWS,
                                 STAIN, TOP, WORN, sheet, whole, window)
from lesi_38_parts import coil, disc
from lesi_52_parts import quad
from shapely.geometry import Point, Polygon
from sight_kit import shade

DUSTY, PALE = 'plaster_worn__a3907c', 'plaster_worn__a9b5a8'
PATCH = [(-1.95, 13.06), (1.4, 13.06), (1.25, 13.4), (1.6, 13.6), (1.45, 14.15), (1.1, 14.65), (.75, 14.75),
         (.5, 14.95), (.35, 15.35), (.0, 15.45), (-.3, 15.25), (-.45, 14.85), (-.7, 14.5), (-1.15, 14.35),
         (-1.25, 13.85), (-1.75, 13.65)]


def chance(i, j, seed):
    """A fixed random number from 0 to 1 for a node of a net."""
    n = (i * 374761393 + j * 668265263 + seed * 974634777) & 0xffffffff
    n = ((n ^ (n >> 13)) * 1274126177) & 0xffffffff
    return ((n ^ (n >> 16)) & 0xffff) / 0xffff


def noise(s, y, seed):
    """Soft spots of two sizes, 0 to 1, a little higher than wide."""
    total = 0
    for wide, high, share in ((.24, .5, .4), (.075, .11, .6)):
        u, v = s / wide, y / high
        i, j = math.floor(u), math.floor(v)
        a, b = ((t * t * (3 - 2 * t)) for t in (u - i, v - j))
        row = [chance(i, j + k, seed) * (1 - a) + chance(i + 1, j + k, seed) * a for k in (0, 1)]
        total += share * (row[0] * (1 - b) + row[1] * b)
        seed += 50
    return total


def mottle(m, f, mat, box, o, value):
    """Worn spots inside `box` (s0, s1, y0, y1): one ragged layer wherever value(s, y) is above 0."""
    if not m.full:
        return
    s0, s1, y0, y1 = box
    across, up = max(1, round((s1 - s0) / .058)), max(1, round((y1 - y0) / .08))
    at = lambda i, j: (s0 + (s1 - s0) * i / across, y0 + (y1 - y0) * j / up)
    net = [[value(*at(i, j)) for i in range(across + 1)] for j in range(up + 1)]
    for j in range(up):
        run = None
        for i in range(across + 1):
            nodes = [(i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)] if i < across else []
            if nodes and all(net[q][p] > 0 for p, q in nodes):
                run = i if run is None else run
                continue
            if run is not None:
                quad(m, f, mat, at(run, j)[0], at(i, j)[0], at(0, j)[1], at(0, j + 1)[1], o)
                run = None
            ring = []
            for (p, q), (u, v) in zip(nodes, nodes[1:] + nodes[:1]):
                a, b = net[q][p], net[v][u]
                if a > 0:
                    ring.append(at(p, q))
                if (a > 0) != (b > 0):
                    t = a / (a - b)
                    ring.append(tuple(k + (n - k) * t for k, n in zip(at(p, q), at(u, v))))
            if len(ring) > 2:
                m.face(mat, [f.p(s, y, o) for s, y in ring], f.f.out)


def pilaster(m, f, c, n):
    """A giant flat pilaster over two storeys with a fluted neck and an Ionic capital; the outer two pass the corner."""
    half = .45
    left, right = c - half - (.03 if n == 0 else 0), c + half + (.03 if n == 3 else 0)
    f.block(m, MINT, left, right, LEDGE, 9.74, -.05, .14)
    f.block(m, MINT, left + .005, right - .005, 9.74, TOP + .02, -.05, .12)
    f.block(m, MINT, left - .03, right + .03, 9.72, 9.8, -.05, .18)
    f.block(m, MINT, c - .56, c + .56, 10.98, TOP + .03, -.05, .3)
    if not m.full:
        f.block(m, MINT, c - .66, c + .66, 10.66, 10.98, -.05, .22)
        return
    for k in range(7):
        s = c + (k - 3) * .118
        quad(m, f, STAIN, s - .033, s + .033, 9.88, 10.4 + .1 * (k % 2), .132)
    bowl = [(-.3, 10.72), (.3, 10.72), (.36, 10.98), (-.36, 10.98)]
    f.shape(m, MINT, [(c + u, y) for u, y in bowl], .2, .1)
    f.block(m, STAIN, c - .3, c + .3, 10.86, 10.9, .1, .212)
    for k in (-1, 1):
        x = c + k * .455
        disc(m, f, shade(MINT, .72), x, 10.84, .205, .2, .22, 14)
        coil(m, f, MINT, x, 10.84, .21, (90, -560), k, .2, .06, .06, 22)
        disc(m, f, MINT, x, 10.84, .05, .27, .07, 8)
    washed(m, f, c, n)

def washed(m, f, c, n):
    """Paint washed off a pilaster: dense along the edges and at half height, none in the lowest metre."""
    def value(s, y):
        edge, middle = (abs(s - c) / .45) ** 2, max(0, 1 - abs(y - 6.6) / 1.9)
        joint = .4 if abs(y - 6.72) < .06 else 0            # a pale joint over the lower windows
        return noise(s, y, 11 + n) - .65 + .16 * edge + .11 * middle - max(0, 4.7 - y) * .5 - joint
    mottle(m, f, STAIN, (c - .44, c + .44, LEDGE + .05, 9.7), .16, value)


def bay(m, f, c, n):
    """A field between two pilasters: worn strips beside the windows, sills, the panel. Returns its openings."""
    holes = [window(m, f, c, y0, y1, rich=True) for y0, y1 in ROWS]
    for k in (-1, 1):
        a, b = sorted((c + k * .72, c + k * .97))
        f.block(m, DUSTY, a, b, LEDGE, TOP + .02, -.05, .04)
        spots = lambda s, y: noise(s, y, 30 + 2 * n + k)
        mottle(m, f, WORN, (a, b, 4.3, TOP - .1), .06, lambda s, y: spots(s, y) - .56)
        mottle(m, f, ORANGE, (a, b, LEDGE + .05, TOP - .1), .06, lambda s, y: .35 - spots(s, y) + max(0, 4.3 - y) * .35)
    if not m.full:
        return []
    f.block(m, DUSTY, c - .72, c + .72, TOP - .06, TOP + .02, -.05, .04)
    f.block(m, WORN, c - .77, c + .77, 8.27, 8.42, -.02, .16)
    f.block(m, FRAME, c - .66, c + .66, 3.95, 4.0, -.02, .05)
    f.block(m, DUSTY, c - .7, c + .7, 8.42, 8.53, -.02, .05)
    f.block(m, DUSTY, c - .69, c + .69, 7.8, 7.85, -.02, .05)            # the raised edge of the panel
    for k in (-1, 1):
        f.block(m, DUSTY, c + k * .67 - .02, c + k * .67 + .02, 7.15, 7.8, -.02, .035)
    low = lambda s, y: noise(s, y, 60 + n)
    mottle(m, f, WORN, (c - .72, c + .72, 6.56, 8.1), .02, lambda s, y: low(s, y) - .47 - max(0, y - 7.8) * .4)
    mottle(m, f, WORN, (c - .72, c + .72, LEDGE + .04, 3.9), .02, lambda s, y: low(s, y) - .42 - (y - LEDGE) * .5)
    return holes


def pediment_front(m, f, s0, grade):
    """The projection at the right end of `f` from s0 on: three bays between four pilasters under a pediment."""
    s1, c = f.length, (s0 + f.length) / 2
    axes = [c - PITCH, c, c + PITCH]
    holes = [h for n, s in enumerate(axes) for h in bay(m, f, s, n)]
    sheet(m, f, ORANGE, s0, s1, BASE, TOP + .05, 0, holes if m.full else ())
    for n in range(4):
        pilaster(m, f, c + PITCH * (n - 1.5), n)
    whole(m, f, WORN, LOW, s0, s1, (1, 1))
    whole(m, f, MINT, [(.06, 11.6)] + [(o + .02, y) for o, y in HIGH[:-1]] + [(.07, 12.5)], s0, s1, (1, 1))
    for y0, y1, o in ((12.47, 12.8, .55), (12.8, 12.9, .58), (12.9, 12.99, .62)):
        f.block(m, MINT, c - 5.06 - (o - .55), c + 5.06 + (o - .55), y0, y1, -.4, o)
    f.block(m, EDGE, c - 5.16, c + 5.16, 12.99, 13.03, -.4, .66)
    gable(m, f, c)
    if m.full:
        for k in range(13):
            s = c + (k - 6) * .74
            f.block(m, MINT, s - .12, s + .12, 12.29, 12.48, .03, .42)
        ledge = lambda s, y: noise(s, y, 90) + .1 - .55 * abs(s - c - .9) - (.3 if y < 2.7 else 0)
        mottle(m, f, BARE, (c - .6, c + 2.4, 2.64, 3.04), .11, ledge)
        for n, u in enumerate((-4.4, -1.45, 1.45, 4.4)):    # older red paint on the piers of the ground storey
            half = .74 if abs(u) < 2 else .36
            mottle(m, f, RED, (c + u - half, c + u + half, -.6, 2.55), OUT + .017,
                   lambda s, y: noise(s, y, 80 + n) - .56)


def flaked(u, y):
    """Pinkish plaster round the rim of the bare patch, most of it on the left."""
    ring, spot = Polygon(PATCH), Point(u, y)
    away = .7 * ring.exterior.distance(spot) if ring.contains(spot) else .22 * ring.distance(spot)
    return noise(u, y, 7) - .5 - away - max(0, y - 13.1 - .68 * (4.0 - abs(u)))


def gable(m, f, c):
    """The pediment: orange plaster with a big pale patch of bare plaster, a raking cornice with brackets."""
    f.shape(m, ORANGE, [(c - 4.9, 13.0), (c + 4.9, 13.0), (c, 16.4)], .02)
    f.shape(m, PALE, [(c + u, y) for u, y in PATCH], .04)
    mottle(m, f, shade(RED, 1.08), (c - 3.3, c + 1.9, 13.05, 15.7), .06, lambda s, y: flaked(s - c, y))
    rake = [(-5.1, 13.04), (-4.42, 13.04), (0, 16.08), (4.42, 13.04), (5.1, 13.04), (0, APEX)]
    f.shape(m, MINT, [(c + u, y) for u, y in rake], .6, .7)
    slope = (APEX - 13.04) / 5.1
    for k in range(7) if m.full else ():
        for side in (-1, 1):
            s = side * (.35 + .57 * k)
            y = 16.0 - abs(s) * slope
            m.beam(MINT, f.p(c + s, y - .02, .0), f.p(c + s, y - .02, .45), .22, .2)
