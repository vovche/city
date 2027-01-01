"""Pieces of the terraces over the canyon: white balustrades on a slope, stone banks, floors, rock, iron rails,
and `tube`, the rounded limb every animal of swan_lake_figures.py is put together of."""
import math

from sight_kit import UP, Frame, lathe, old_roofs, ring
from sky import drawn, knit, thread

WHITE, CAP = 'plaster_worn__e8e6df', 'plaster_worn__dedcd4'
BANK, RUBBLE, COPING = 'limestone_slab__a7a294', 'stone_rubble__9a9384', 'stone_plinth__b9b3a5'
ROCK, ROCK_DARK = 'limestone_rock__b0a795', 'limestone_rock__968d7d'
PAVING, GREY = 'floor_stone_rubble__9b968c', 'plaster_worn__8f9095'
GRASS, IRON, TEAL = 'green_lawn', 'metal_painted__26282a', 'metal_painted__2f8583'
POST, POST_H, RAIL_H = .2, 1.32, 1.02


def add(a, b, k=1.0):
    return tuple(p + q * k for p, q in zip(a, b))


def noise(*seed):
    """0..1, always the same for the same numbers."""
    v = math.sin(sum(s * k for s, k in zip(seed, (12.9898, 78.233, 37.719)))) * 43758.5453
    return v - math.floor(v)


class Axis:
    """A line on the map: `at(s, u)` is s metres along it and u to its right."""

    def __init__(self, a, b):
        n = math.dist(a, b)
        self.a, self.d, self.length = a, ((b[0] - a[0]) / n, (b[1] - a[1]) / n), n
        self.r = (-self.d[1], self.d[0])

    def at(self, s, u=0.0):
        return self.a[0] + self.d[0] * s + self.r[0] * u, self.a[1] + self.d[1] * s + self.r[1] * u

    def box(self, m, mat, s0, s1, u0, u1, y0, y1, top=None):
        m.box(mat, self.at((s0 + s1) / 2, (u0 + u1) / 2), self.d, (s1 - s0) / 2, (u1 - u0) / 2, y0, y1, top, bottom=m.full)


def tube(m, mat, rows, sides=8, normals=True):
    """A limb through rows of ((x, y, z), half width, half height); its ends are closed."""
    sides = sides if m.full else 4
    loops = []
    for k, (p, wide, high) in enumerate(rows):
        a, b = rows[max(k - 1, 0)][0], rows[min(k + 1, len(rows) - 1)][0]
        d = [q - o for o, q in zip(a, b)]
        n = math.sqrt(sum(v * v for v in d)) or 1.0
        d = [v / n for v in d]
        flat = math.hypot(d[0], d[2])
        side = (-d[2] / flat, 0.0, d[0] / flat) if flat > .12 else loops[-1][1] if loops else (1.0, 0.0, 0.0)
        up = (side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0])
        pts = []
        for j in range(sides):
            c, s = math.cos(2 * math.pi * (j + .5) / sides), math.sin(2 * math.pi * (j + .5) / sides)
            out = tuple(side[i] * c * high + up[i] * s * wide for i in range(3))
            size = math.sqrt(sum(v * v for v in out)) or 1.0
            pts.append((tuple(p[i] + side[i] * c * wide + up[i] * s * high for i in range(3)), tuple(v / size for v in out)))
        loops.append((pts, side, d))
    for (low, _, _), (high, _, _) in zip(loops, loops[1:]):
        for j in range(sides):
            i = (j + 1) % sides
            four = (low[j], low[i], high[i], high[j])
            out = tuple(sum(q[1][k] for q in four) for k in range(3))
            m.face(mat, [q[0] for q in four], out, normals=[q[1] for q in four] if normals and m.full else None)
    for (pts, _, d), sign in ((loops[0], -1), (loops[-1], 1)):
        m.face(mat, [q[0] for q in pts], tuple(sign * v for v in d))


def post(m, p, y, high=POST_H, half=POST, along=(1.0, 0.0), foot=.35):
    """A white pillar with a low pyramid for a cap."""
    m.box(WHITE, p, along, half, half, y - foot, y + high - .1)
    if not m.full:
        return
    e, (dx, dz), top = half + .06, along, y + high
    m.box(CAP, p, along, e, e, top - .1, top, bottom=True)
    corners = [(p[0] + dx * u - dz * v, p[1] + dz * u + dx * v) for u, v in ((-e, -e), (e, -e), (e, e), (-e, e))]
    for a, b in zip(corners, corners[1:] + corners[:1]):
        mid = ((a[0] + b[0]) / 2 - p[0], (a[1] + b[1]) / 2 - p[1])
        m.face(CAP, [(a[0], top, a[1]), (b[0], top, b[1]), (p[0], top + .14, p[1])], (mid[0], e, mid[1]))


def balustrade(m, a, ya, b, yb, bay=2.5, first=True, last=True):
    """White turned balusters between posts, level or on a slope; a and b are (x, z), ya and yb the ground."""
    f = Frame(a, b)
    count, half = max(1, round(f.length / (bay if m.full else 1.7 * bay))), f.length / 2
    y = lambda s: ya + (yb - ya) * (s + half) / f.length
    for h, wide, high in ((.13, .3, .3), (RAIL_H - .07, .26, .14)):
        m.beam(WHITE, f.p(-half, ya + h), f.p(half, yb + h), wide, high)
    for k in range(count + 1):
        if (k or first) and (k < count or last):
            s = -half + f.length * k / count
            post(m, f.at(s), y(s), along=f.d)
    m.solid(a, b, .22, min(ya, yb) - .5, max(ya, yb) + 1.2)
    for k in range(count if m.full else 0):
        s0, s1 = (-half + f.length * q / count for q in (k, k + 1))
        n = max(1, round((s1 - s0 - 2 * POST) / .29))
        for j in range(n):
            s = s0 + POST + (s1 - s0 - 2 * POST) * (j + .5) / n
            ring(m, WHITE, f.at(s), [(.045, y(s) + .26), (.085, y(s) + .42), (.04, y(s) + .72), (.06, y(s) + .9)], 5)


def run(m, points, **more):
    """A balustrade through [(x, z, ground), ...] with one post at every corner."""
    for k, (p, q) in enumerate(zip(points, points[1:])):
        balustrade(m, p[:2], p[2], q[:2], q[2], first=not k, **more)


def low(grade, a, b, out=1.0):
    """The lowest ground within `out` metres of a line."""
    f = Frame(a, b)
    n = max(1, math.ceil(f.length / 2))
    return min(grade(*f.at(-f.length / 2 + f.length * k / n, o)) for k in range(n + 1) for o in (-out, 0, out))


def bank(m, grade, a, b, top, thick=.5, mat=BANK, coping=COPING, foot=None, solid=True):
    """A retaining wall whose face runs from a (left, seen from outside) to b; `thick` metres go back from it."""
    f = Frame(a, b)
    y0, h = (low(grade, a, b) if foot is None else foot) - .9, f.length / 2
    f.block(m, mat, -h, h, y0, top - (.12 if coping else 0), -thick, 0)
    if coping:
        f.block(m, coping, -h - .02, h + .02, top - .12, top, -thick - .04, .06)
    if solid:
        m.solid(f.at(-h, -thick / 2), f.at(h, -thick / 2), max(thick / 2, .2), y0, top + .1)


def slab(m, mat, ring_, y, side=BANK, foot=None):
    """A level floor with sides that go down to `foot`."""
    edge = old_roofs.outward(ring_)
    m.lid(mat, edge, y)
    for a, b in zip(edge, edge[1:] + edge[:1]) if foot is not None else ():
        m.panel(side, a, b, foot, y - .015)


def strip(m, mat, rows):
    """A ribbon through [(left point, right point)] of (x, y, z), seen from above."""
    for (a, b), (c, d) in zip(rows, rows[1:]):
        m.face(mat, [a, b, d], UP)
        m.face(mat, [a, d, c], UP)


def railing(m, points, mat=IRON, height=1.0, bars=True):
    """Iron rail through (x, y, z) points."""
    for a, b in zip(points, points[1:]):
        n = max(1, round(math.dist(a, b) / (2 if m.full else 5)))
        at = lambda t, h: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + h, a[2] + (b[2] - a[2]) * t)
        for h in (height, .12) if m.full else (height,):
            m.beam(mat, at(0, h), at(1, h), .05)
        for k in range(n + 1):
            m.beam(mat, at(k / n, -.1), at(k / n, height), .05)
        for k in range(1, round(math.dist(a, b) / .24) if m.full and bars else 0):
            t = k * .24 / math.dist(a, b)
            m.beam(mat, at(t, .12), at(t, height), .018)
        m.solid((a[0], a[2]), (b[0], b[2]), .15, min(a[1], b[1]) - .3, max(a[1], b[1]) + height)


def crag(m, c, rows, sides=9, seed=1.0, mat=ROCK, squash=(1.0, 1.0)):
    """A heap of rock: rows of (radius, y) from the ground up, each edge broken; closed on top."""
    sides = sides if m.full else 4
    loops = []
    for k, (r, y) in enumerate(rows):
        pts = []
        for j in range(sides):
            a, q = -2 * math.pi * j / sides, r * (.8 + .4 * noise(seed, k // 2, j))
            pts.append((c[0] + q * math.cos(a) * squash[0], y + (.22 * noise(j, seed, (k + 1) // 2) if 0 < k < len(rows) - 1 else 0),
                        c[1] + q * math.sin(a) * squash[1]))
        loops.append(pts)
    for lower, upper, (_, y0), (_, y1) in zip(loops, loops[1:], rows, rows[1:]):
        for j in range(sides):
            i = (j + 1) % sides
            mid = add(lower[j], lower[i])
            far, over = (math.hypot((p[0] + q[0]) / 2 - c[0], (p[2] + q[2]) / 2 - c[1])
                         for p, q in ((lower[j], lower[i]), (upper[j], upper[i])))
            out = ((mid[0] / 2 - c[0]) / far * (y1 - y0), far - over, (mid[2] / 2 - c[1]) / far * (y1 - y0))
            m.face(mat, [lower[j], lower[i], upper[i]], out)
            m.face(mat, [lower[j], upper[i], upper[j]], out)
    top = (c[0], rows[-1][1] + .02, c[1])
    for a, b in zip(loops[-1], loops[-1][1:] + loops[-1][:1]):
        m.face(mat, [a, b, top], UP)


def ledges(m, a, b, top, foot, seed=1.0, course=1.5, lean=.22, back=1.2):
    """Bedded limestone under the terraces, face from a (left, seen from outside) to b: courses that step out."""
    f = Frame(a, b)
    count = max(1, round((top - foot) / (course if m.full else 3.5)))
    pieces = max(1, round(f.length / (2.6 if m.full else 7)))
    for k in range(count):
        y1, y0 = top - (top - foot) * k / count, top - (top - foot) * (k + 1) / count
        cuts = [-f.length / 2 - .03 + (f.length + .06) * (j + (.5 * noise(seed, k, j) - .25 if 0 < j < pieces else 0)) / pieces
                for j in range(pieces + 1)]
        for j, (s0, s1) in enumerate(zip(cuts, cuts[1:])):
            out = lean * k * course / 1.5 + .45 * noise(j, k, seed)
            f.block(m, ROCK if (j + k) % 3 else ROCK_DARK, s0, s1, y0 - .05, y1 - .12 * noise(k, j, seed) * (k > 0), -back, out)


def globe(m, p, y, height=3.0):
    """A park lamp: a ball on a thin post."""
    had = drawn(m)
    lathe(m, IRON, p, y, [(.09, -.3), (.07, .5), (.035, .6), (.035, height)], 6)
    lathe(m, 'plain__f1ead0', p, y + height, [(.08, 0), (.19, .1), (.19, .24), (.02, .36)], 8)
    thread(m, IRON, [(p[0] + s, y + height + .17, p[1]) for s in (-.14, .14)])       # inside the ball: a post as wide as it
    knit(m, had, IRON)
