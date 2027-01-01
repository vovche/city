"""Bedded rock, triangles and lines shared by the Watch tower and the ruins of the church of Mary and Joseph."""
import math

from castle_kit import UP, lerp
from sight_kit import leaves

ROCK = 'cliff_rock__aaa395'
LAWN = 'green_lawn'
GREENS = ('plain__4c6b34', 'plain__55702f', 'plain__40562c', 'plain__59653a')


def chance(*key):
    v = math.sin(sum(k * f for k, f in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453
    return v - math.floor(v)


def wave(x, *key):
    """Smooth chance along a line."""
    i = math.floor(x)
    t = (x - i) ** 2 * (3 - 2 * (x - i))
    return chance(i, *key) * (1 - t) + chance(i + 1, *key) * t


def facet(m, mat, pts, out):
    """A quad that need not be flat, as two triangles."""
    m.face(mat, [pts[0], pts[1], pts[2]], out)
    m.face(mat, [pts[0], pts[2], pts[3]], out)


def refined(path, most):
    """Points (x, z, y) with no more than `most` metres between them."""
    out = []
    for a, b in zip(path, path[1:]):
        n = max(1, math.ceil(math.dist(a[:2], b[:2]) / most))
        out += [lerp(a, b, k / n) for k in range(n)]
    return out + [path[-1]]


def normals(path, inner):
    """Directions out of a line at its points, away from the point `inner`."""
    out = []
    for k in range(len(path)):
        a, b = path[max(k - 1, 0)], path[min(k + 1, len(path) - 1)]
        n, size = (a[1] - b[1], b[0] - a[0]), math.dist(a, b)
        out.append((n[0] / size, n[1] / size))
    mid = len(path) // 2
    if (inner[0] - path[mid][0]) * out[mid][0] + (inner[1] - path[mid][1]) * out[mid][1] > 0:
        out = [(-x, -z) for x, z in out]
    return out


def cliff(m, spots, grade, beds, least=0.0):
    """Beds of limestone from the top down into the ground, hard ones standing out over soft ones.

    spots: (point, direction outwards, reach, top) along the edge; the rock stands out by `least` or more
    right from the top. What a walker meets follows its face."""
    shelf, down = [0.0], [0.0]
    for k in range(beds):
        shelf.append(shelf[-1] + .15 + chance(k, 3, 11) ** 2)
        down.append(down[-1] + .5 + chance(k, 5, 2))
    columns, reached = [], []
    for i, (p, n, reach, top) in enumerate(spots):
        out, column = 0.0, []
        crack = .45 * (chance(i, 21) > .8) if m.full else 0
        end = (p[0] + n[0] * reach, p[1] + n[1] * reach)
        foot = min(grade(*end), top - .4) - 1.2
        for k in range(beds + 1):
            y = top - (top - foot) * down[k] / down[-1]
            column.append((p[0] + n[0] * out, y, p[1] + n[1] * out))
            if k < beds:
                rough = 1.0 * wave(i / 3.4, k, 9) + .16 * chance(i, k, 4) - .55 if m.full else 0
                out = max(out + .03, least, .35 + (reach - .35) * shelf[k + 1] / shelf[-1] + rough - crack)
                column.append((p[0] + n[0] * out, y, p[1] + n[1] * out))
        columns.append(column)
        low = grade(p[0] + n[0] * out, p[1] + n[1] * out)
        far = [math.dist(q[::2], p) for q in column if q[1] > low + .5] or [out]
        reached.append((p[0] + n[0] * (max(far) - .25), p[1] + n[1] * (max(far) - .25), foot, top))
    for (ax, az, y0, y1), (bx, bz, y2, y3) in zip(reached, reached[1:]):
        m.solid((ax, az), (bx, bz), .3, min(y0, y2), min(y1, y3))
    for i, j in zip(range(len(spots)), range(1, len(spots))):
        n = tuple(p + q for p, q in zip(spots[i][1], spots[j][1]))
        for k in range(len(columns[i]) - 1):
            pts = [columns[i][k], columns[j][k], columns[j][k + 1], columns[i][k + 1]]
            facet(m, ROCK, pts, UP if k % 2 == 0 else (n[0], .1, n[1]))


def clump(m, p, r, k, flat=.8, twigs=11):
    """A shrub about the point (x, z, y): an uneven crown with sprigs that stick out of it."""
    x, z, y = p
    if m.full:
        leaves(m, (x, z), y - r * flat, r * 1.1, r * flat * 1.95, GREENS[int(4 * chance(k, 41))])
        return
    rows, sides = ((.55, -.75), (1.0, -.2), (.86, .4), (.4, .85)), 7
    mat = GREENS[int(4 * chance(k, 41))]
    spot = lambda i, q: (x + r * rows[q][0] * (.7 + .5 * chance(k, i % sides, q)) * math.cos(math.tau * i / sides + k),
                         y + r * flat * (rows[q][1] + .24 * chance(k, i % sides, q + 7) - .12),
                         z + r * rows[q][0] * (.7 + .5 * chance(k, i % sides, q)) * math.sin(math.tau * i / sides + k))
    def leaf(*pts):                                        # the outside is where the corners run clockwise
        (a, b), c = ([p - q for p, q in zip(v, pts[0])] for v in pts[1:]), pts
        m.face(mat, c, (a[2] * b[1] - a[1] * b[2], a[0] * b[2] - a[2] * b[0], a[1] * b[0] - a[0] * b[1]))
    for i in range(sides):
        for q in range(3):
            pts = [spot(i, q), spot(i + 1, q), spot(i + 1, q + 1), spot(i, q + 1)]
            leaf(*pts[:3])
            leaf(pts[0], pts[2], pts[3])
        for q, tip in ((0, -.8), (3, 1.0)):
            low, high = (spot(i, q), spot(i + 1, q))[::1 if q else -1]
            leaf(low, high, (x, y + r * flat * tip, z))
    for i in range(twigs):
        sprig(m, GREENS[(k + i) % 4], (x, y, z), r, 2.4 * i + k, .1 + 1.0 * chance(k, i, 3), .34 + .2 * chance(k, i, 4), flat)


def sprig(m, mat, c, r, turn, rise, long, flat):
    """A leafy twig on the crown: a kite seen from both sides."""
    d = (math.cos(turn) * math.cos(rise), math.sin(rise), math.sin(turn) * math.cos(rise))
    side = (-math.sin(turn), 0, math.cos(turn))
    at = lambda s, w: tuple(c[n] + d[n] * r * s * (flat if n == 1 else 1) + side[n] * r * w for n in range(3))
    pts = [at(.8, 0), at(.85 + long * .4, .17), at(.85 + long, .02), at(.85 + long * .4, -.17)]
    for sign in (-1, 1):
        m.face(mat, pts, tuple(sign * v for v in (-d[1] * math.cos(turn), math.cos(rise), -d[1] * math.sin(turn))))


def tuft(m, p, high, k):
    """Weeds: a few blades, seen from both sides."""
    x, y, z = p
    for i in range(6):
        a, lean = 1.047 * i + k, .25 + .5 * chance(k, i)
        c, s, w = math.cos(a), math.sin(a), high * .04 + .006
        tip = high * (.7 + .4 * chance(k, i, 2))
        pts = [(x - s * w, y, z + c * w), (x + s * w, y, z - c * w), (x + c * lean * tip, y + tip, z + s * lean * tip)]
        for sign in (-1, 1):
            m.face(GREENS[(k + i) % 4], pts, (sign * c, 0, sign * s))
