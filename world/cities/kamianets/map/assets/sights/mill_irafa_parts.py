"""Broken masonry for the ruin of the mill: walls laid course by course with ragged ends, and a hill of stone blocks.

A wall is a polygon (s, y) cut into courses: `s` metres along its frame, `y` metres over the datum of the yard.
"""
import math

from sight_kit import DOWN, UP


def scan(ring, y):
    """Runs (left, right) of a polygon at the height y."""
    cuts = sorted(a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1])
                  for a, b in zip(ring, ring[1:] + ring[:1]) if (a[1] > y) != (b[1] > y))
    return list(zip(cuts[::2], cuts[1::2]))


def without(runs, cut):
    """The runs less the run `cut`."""
    out = []
    for a, b in runs:
        out += [(p, q) for p, q in ((a, min(b, cut[0])), (max(a, cut[1]), b)) if q - p > .01]
    return out


def courses(rnd, ring, high, rough, holes=()):
    """Rows (y0, y1, runs): every course ends where its last stone broke off; `holes` (s0, s1, y0, y1) stay sharp."""
    low, top = min(p[1] for p in ring), max(p[1] for p in ring)
    levels = {low, top} | {y for h in holes for y in h[2:] if low < y < top}
    levels |= {low + high * k for k in range(1, int((top - low) / high) + 1)}
    marks = sorted(levels)
    marks = [y for k, y in enumerate(marks) if not k or y - marks[k - 1] > .02]
    out = []
    for y0, y1 in zip(marks, marks[1:]):
        mid = (y0 + y1) / 2
        runs = [(a + rnd.uniform(-rough, rough), b + rnd.uniform(-rough, rough)) for a, b in scan(ring, mid)]
        runs = [r for r in runs if r[1] - r[0] > .08]
        for h in holes:
            if h[2] < mid < h[3]:
                runs = without(runs, h)
        out.append((y0, y1, runs))
    return out


def lay(m, mat, f, rows, o0, o1, base, inner=None, back=None):
    """The courses as stone from o0 (behind) to o1 (in front); `inner`, `back`: materials of the other faces."""
    inner = inner or mat
    n, d = f.n, f.d
    at = lambda s, y, o: f.p(s, base + y, o)
    sheet = lambda y, a, b, out: m.face(inner, [at(a, y, o0), at(b, y, o0), at(b, y, o1), at(a, y, o1)], out)
    for k, (y0, y1, runs) in enumerate(rows):
        for a, b in runs:
            m.face(mat, [at(a, y0, o1), at(b, y0, o1), at(b, y1, o1), at(a, y1, o1)], (n[0], 0, n[1]))
            if back:
                m.face(back, [at(a, y0, o0), at(b, y0, o0), at(b, y1, o0), at(a, y1, o0)], (-n[0], 0, -n[1]))
            for s, sign in ((a, -1), (b, 1)):
                end = [at(s, y0, o0), at(s, y0, o1), at(s, y1, o1), at(s, y1, o0)]
                m.face(inner, end, (d[0] * sign, 0, d[1] * sign))
        for other, y, out in ((k + 1, y1, UP), (k - 1, y0, DOWN)):
            free = runs
            for cut in rows[other][2] if 0 <= other < len(rows) else ():
                free = without(free, cut)
            for a, b in free:
                sheet(y, a, b, out)


def turned(rnd, tilt):
    """Three axes of a stone that has come to rest anyhow."""
    yaw, lean, way = rnd.uniform(0, 6.283), rnd.uniform(0, tilt), rnd.uniform(0, 6.283)
    k = (math.cos(way), 0, math.sin(way))
    c, s = math.cos(lean), math.sin(lean)

    def spin(v):
        dot = k[0] * v[0] + k[2] * v[2]
        side = (-k[2] * v[1], k[2] * v[0] - k[0] * v[2], k[0] * v[1])
        return tuple(v[i] * c + side[i] * s + k[i] * dot * (1 - c) for i in range(3))
    return spin((math.cos(yaw), 0, math.sin(yaw))), spin((0, 1, 0)), spin((-math.sin(yaw), 0, math.cos(yaw)))


SIDES = ((4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7))


def chunk(m, rnd, mat, c, half, tilt=.6, rough=.24):
    """A broken block: six uneven faces, the lowest left out. Large ones get a crease over every face."""
    ax = turned(rnd, tilt)
    pts = []
    for v in (-1, 1):
        narrow = rnd.uniform(.62, 1) if v > 0 else 1
        for u, w in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            k = [side * size * narrow_k * (1 - rnd.uniform(0, 2 * rough)) for side, size, narrow_k in
                 zip((u, v, w), half, (narrow, 1, narrow))]
            pts.append(tuple(c[i] + sum(k[j] * ax[j][i] for j in range(3)) for i in range(3)))
    middle = [sum(p[i] for p in pts) / 8 for i in range(3)]
    for side in SIDES:
        ring = [pts[i] for i in side]
        parts = [ring] if max(half) < .45 or not m.full else [ring[:3], [ring[0], *ring[2:]]]
        for part in parts:
            m.face(mat, part, tuple(sum(p[i] for p in part) / len(part) - middle[i] for i in range(3)))


def shard(m, rnd, mat, c, size):
    """A splinter between the blocks: three faces that meet in a tip."""
    turn = rnd.uniform(0, 6.283)
    foot = [(c[0] + size * math.cos(turn + k), c[1] - size * .3, c[2] + size * math.sin(turn + k))
            for k in (0, 1.7, 3.9)]
    tip = (c[0] + size * rnd.uniform(-.5, .5), c[1] + size * rnd.uniform(.35, .8), c[2] + size * rnd.uniform(-.5, .5))
    for a, b in zip(foot, foot[1:] + foot[:1]):
        m.face(mat, [a, b, tip], ((a[0] + b[0]) / 2 - c[0], .1, (a[2] + b[2]) / 2 - c[2]))


def heap(m, mat, place, high, u, v, step):
    """The body of the hill under its blocks: a creased surface where `high(u, v)` is over the ground."""
    nu, nv = round((u[1] - u[0]) / step), round((v[1] - v[0]) / step)

    def corner(i, j):
        a, b = u[0] + step * i, v[0] + step * j
        a += .3 * step * math.sin(i * 12.9 + j * 78.2)
        b += .3 * step * math.sin(i * 39.3 + j * 11.1)
        h = high(a, b)
        return place(a, b, h - .1 + .13 * math.sin(i * 127.1 + j * 311.7)), h
    for i in range(nu):
        for j in range(nv):
            ring = [corner(i, j), corner(i + 1, j), corner(i + 1, j + 1), corner(i, j + 1)]
            for part in (ring[:3], [ring[0], *ring[2:]]):
                if max(h for _, h in part) > 0:
                    m.face(mat, [p for p, _ in part], UP)


def coping(m, rnd, mat, f, a, b, back):
    """Flat stones along the sloping top of a gable from a to b (s, height), centred `back` metres behind its face."""
    count = max(1, round(math.dist(a, b) / (.3 if m.full else 1)))
    for k in range(count):
        q = [(k + .5) / count, (k + .5) / count]
        s, y = (a[i] + (b[i] - a[i]) * q[i] for i in (0, 1))
        lean, half = (b[1] - a[1]) / math.dist(a, b), math.dist(a, b) / count * rnd.uniform(.55, .68)
        run = math.sqrt(1 - lean * lean) * (1 if b[0] > a[0] else -1)
        m.beam(mat, f.p(s - run * half, y - lean * half, -back), f.p(s + run * half, y + lean * half, -back),
               2 * back + rnd.uniform(.02, .14), rnd.uniform(.12, .2))


def bricks(m, rnd, f, half, ring, rows, high, base, choose):
    """Bricks one by one on a wall, as far as they fit under its broken top; `choose(s, y)`: their materials."""
    for row in rows:
        y = row * high
        for a, b in scan(ring, y + high * .7):
            s = a + (0, -.13)[row % 2]
            while s < b - .02:
                long = .125 if rnd.random() < .3 else .25
                s0, s1, s = max(s, a) + .005, min(s + long, b) - .005, s + long
                if s1 - s0 > .05:
                    pts = ((s0, y), (s1, y), (s1, y + high - .011), (s0, y + high - .011))
                    m.face(rnd.choice(choose(s0, y)), [f.p(p - half, base + q, .02) for p, q in pts], f.out)
