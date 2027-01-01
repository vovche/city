"""Earth held by stone: leaning scarps with a cordon, turf behind their crest, worn free walls.

Map metres as in ../old-castle/castle_kit.py. A path may run either way: `inner`, a point on the side
of the earth, tells the outside. `ground(x, z)`: height of the finished terrain.
"""
import math

from castle_kit import DOWN, STONE_PALE, UP, Hole, lerp
from castle_walls import offset

GRASS = 'green_lawn'          # ground of the map: it stays in the tile
ROCK = 'cliff_rock__aaa498'
OLD, OLD_DARK = 'stone_rubble__9a9382', 'stone_rubble__867f71'
CORDON = 'stone_plinth__9a927f'
LIP = 0.3                     # bare stone of a crest before the turf begins


def chance(*key):
    v = math.sin(sum(k * f for k, f in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453
    return v - math.floor(v)


def outward(path, inner):
    """The path with its outside on the left."""
    a, b = min(zip(path, path[1:]), key=lambda s: math.dist(lerp(*s, 0.5), inner))
    left = (b[1] - a[1]) * (inner[0] - a[0]) - (b[0] - a[0]) * (inner[1] - a[1])
    return list(reversed(path)) if left > 0 else list(path)


def rounded(path, corners, reach, steps=5):
    """Corners by number become curves that begin `reach` metres before them."""
    out = []
    for k, p in enumerate(path):
        if k not in corners:
            out.append(p)
            continue
        a, b = (lerp(p, q, min(0.45, reach / math.dist(p, q))) for q in (path[k - 1], path[k + 1]))
        out += [lerp(lerp(a, p, t), lerp(p, b, t), t) for t in (i / steps for i in range(steps + 1))]
    return out


def pieces(path, tops, most):
    """The path cut into parts no longer than `most`, with a height for every point."""
    pts, high = [], []
    for (p, q), (y0, y1) in zip(zip(path, path[1:]), zip(tops, tops[1:])):
        n = max(1, math.ceil(math.dist(p, q) / most))
        pts += [lerp(p, q, k / n) for k in range(n)]
        high += [y0 + (y1 - y0) * k / n for k in range(n)]
    return pts + [path[-1]], high + [tops[-1]]


def strip(m, mat, low, high, out):
    """Quads between two rows of (x, y, z)."""
    for a, b, c, d in zip(low, low[1:], high[1:], high):
        m.face(mat, [a, b, c, d], out(a, b) if callable(out) else out)


def left_of(a, b):
    return b[2] - a[2], 0.15, a[0] - b[0]


def between(high, low, top, base, y):
    """Point of a leaning edge from (low, base) to (high, top) at the height y, or below its foot."""
    return lerp(high, low, (top - y) / (top - base))


def scarp(m, path, tops, ground, mat=OLD, lean=0.9, cordon=None, holes=None, turf=8.0, solid=True, foot=None):
    """A wall that leans on its earth. cordon: metres of the moulding below the crest. holes: {side of
    the path: [Hole]}; turf: metres of grass from the crest inwards, None without."""
    whole = [(k, h) for k, h in (holes or {}).items()]
    pts, high = [], []
    for k in range(len(path) - 1):
        part = pieces(path[k:k + 2], tops[k:k + 2], 1e9 if holes and k in holes else 8.0 if m.full else 24.0)
        pts, high = pts[:-1] + part[0], high[:-1] + part[1]
    base = [foot[0] if foot else ground(*p) for p in offset(pts, lean + 0.6)]
    high = [max(y, b + 0.5) for y, b in zip(high, base)]
    low_line = offset(pts, lean)
    at_holes = {pts.index(path[k]): h for k, h in whole}
    drop = cordon or 0.0
    for k in range(len(pts) - 1):
        y0 = min(base[k], base[k + 1]) - 1.6
        t0, t1 = high[k] - drop, high[k + 1] - drop
        flat = min(t0, t1)
        edge = lambda i, y: between(pts[i], low_line[i], high[i] - drop, min(base[i], high[i] - drop - 1), y)
        p, q = edge(k, flat), edge(k + 1, flat)
        # Seen from outside the end of the piece is on the left.
        m.panel(mat, edge(k + 1, y0), edge(k, y0), y0, flat, at_holes.get(k, ()), a1=q, b1=p)
        out = left_of((pts[k][0], 0, pts[k][1]), (pts[k + 1][0], 0, pts[k + 1][1]))
        m.face(mat, [(p[0], flat, p[1]), (q[0], flat, q[1]),
                     (pts[k + 1][0], t1, pts[k + 1][1]), (pts[k][0], t0, pts[k][1])], out)
        if solid:
            a, b = (offset(pts[k:k + 2], -0.45))
            m.solid(a, b, 0.45, y0, max(high[k], high[k + 1]))
    crest = [(p[0], y, p[1]) for p, y in zip(pts, high)]
    if cordon:
        lip = offset(pts, 0.2)
        under = [(p[0], y - drop, p[1]) for p, y in zip(pts, high)]
        if m.full:
            low, top = ([(p[0], y - drop + h, p[1]) for p, y in zip(lip, high)] for h in (0.0, 0.28))
            strip(m, CORDON, under, low, DOWN)
            strip(m, CORDON, low, top, left_of)
            strip(m, CORDON, top, [(x, y + 0.28, z) for x, y, z in under], UP)
        strip(m, mat, under, crest, left_of)
    # The crest is uneven: slabs are missing, turf hangs over.
    back = [(p[0], y + 0.05, p[1]) for p, y in zip(offset(pts, -LIP), high)]
    strip(m, STONE_PALE if turf is None else mat, crest, back, UP)
    if turf:
        lay_turf(m, pts, high, turf, ground)


def lay_turf(m, pts, high, wide, ground, part=slice(None)):
    """Grass from the crest to the ground behind it, in two flights, and the way to walk there. It hides
    the cells of the terrain that fall to the foot of the wall. `part`: which points of the path get it."""
    first, last = offset(pts, 0.05 - LIP), offset(pts, -wide)
    middle = [lerp(a, b, 0.6) for a, b in zip(first, last)]
    ends = [max(ground(*p), ground(*q)) for p, q in zip(last, offset(pts, -wide - 3))]
    # It climbs to the height of the earth first: raised corners of the terrain begin there.
    rows = [[(p[0], y + 0.07, p[1]) for p, y in zip(first, high)],
            [(p[0], y + (e - y) + 0.12, p[1]) for p, y, e in zip(middle, high, ends)],
            [(p[0], e - 0.12, p[1]) for p, e in zip(last, ends)]]
    rows = [row[part] for row in rows]
    for low, top in zip(rows, rows[1:]):
        strip(m, GRASS, low, top, UP)
        line = [lerp(a, b, 0.5) for a, b in zip(low, top)]
        m.deck(wide / 4 + 0.2, *[(x, z, y - 0.03) for x, y, z in line])


def ruin(m, path, thick, high, ground, mat=OLD, holes=None, lean=0.3, solid=True, level=False):
    """A free wall that follows the ground, its crest worn by the centuries. `high`: metres above the
    ground, one or one per point (`level`: heights of the map instead)."""
    high = high if isinstance(high, (list, tuple)) else [high] * len(path)
    tops = list(high) if level else [ground(*p) + h for p, h in zip(path, high)]
    for k in range(len(path) - 1):
        given = (holes or {}).get(k, ())
        pts, ys = pieces(path[k:k + 2], tops[k:k + 2], 1e9 if given else 7.0 if m.full else 28.0)
        if not given and not level:
            ys = [ys[0], *[ground(*p) + high[k] for p in pts[1:-1]], ys[-1]]
        out, back = offset(pts, thick / 2), offset(pts, -thick / 2)
        low = offset(pts, thick / 2 + lean)
        for i in range(len(pts) - 1):
            foot = min(ground(*p) for p in (*low[i:i + 2], *back[i:i + 2])) - 1.2
            flat = min(ys[i], ys[i + 1])
            edge = lambda n, y: between(out[n], low[n], ys[n], min(ground(*low[n]), ys[n] - 1), y)
            p, q = edge(i, flat), edge(i + 1, flat)
            m.panel(mat, edge(i + 1, foot), edge(i, foot), foot, flat, given, a1=q, b1=p)
            m.panel(mat, back[i], back[i + 1], foot, flat, [Hole(-h.s, h.y, h.w, h.h, h.arch, 'open', 0.02)
                                                           for h in given if h.back == 'open'])
            if solid:
                m.solid(pts[i], pts[i + 1], thick / 2, foot, max(ys[i], ys[i + 1]))
            crest(m, mat, (p, q), (back[i], back[i + 1]), flat, ys[i], ys[i + 1])
        for i, a, b in ((0, low[0], back[0]), (-1, back[-1], low[-1])):
            m.panel(mat, a, b, min(ground(*a), ground(*b)), ys[i],
                    a1=out[0] if i == 0 else back[-1], b1=back[0] if i == 0 else out[-1])
            m.panel(mat, a, b, min(ground(*a), ground(*b)) - 1.2, min(ground(*a), ground(*b)))


def crest(m, mat, out, back, flat, t0, t1):
    """The uppermost courses, every couple of metres of another height."""
    length = math.dist(*out)
    n = max(1, round(length / (1.7 if m.full else 9.0)))
    wear = lambda k: 0.45 * chance(out[0][0] + k, out[0][1], 3) ** 2 if m.full and 0 < k < n else 0.0
    rows = [(lerp(*out, k / n), lerp(*back, k / n), max(flat, t0 + (t1 - t0) * k / n - wear(k))) for k in range(n + 1)]
    n0 = (out[1][1] - out[0][1], 0, out[0][0] - out[1][0])
    for (a, c, y0), (b, d, y1) in zip(rows, rows[1:]):
        m.face(mat, [(a[0], flat, a[1]), (b[0], flat, b[1]), (b[0], y1, b[1]), (a[0], y0, a[1])], n0)
        m.face(mat, [(c[0], flat, c[1]), (d[0], flat, d[1]), (d[0], y1, d[1]), (c[0], y0, c[1])], (-n0[0], 0, -n0[2]))
        m.face(mat, [(a[0], y0, a[1]), (b[0], y1, b[1]), (d[0], y1, d[1]), (c[0], y0, c[1])], UP)


def rock(m, path, top, ground, reach=3.0, beds=5):
    """Bedded rock that shows under a wall: ledges of uneven height and depth, from its foot out to the slope."""
    pts, _ = pieces(path, [top] * len(path), 1.3 if m.full else 9.0)
    beds = beds * 3 // 2 if m.full else 2
    # Hard beds stand almost flush, soft ones have let the rock over them fall: a few deep ledges, many small.
    out, down = [0.0], [0.0]
    for k in range(beds):
        out.append(out[-1] + 0.12 + chance(k, 3, 11) ** 3)
        down.append(down[-1] + 0.5 + chance(k, 5, 2))
    lines = []
    for k in range(beds + 1):
        rough = [0.7 * chance(i // 3, k, 9) + 0.5 * chance(i, k, 4) - 0.5 for i in range(len(pts))]
        far = [0.5 + (reach - 0.5) * out[k] / out[-1] + min(1.3, reach / 3) * r * (k > 0) for r in rough]
        lines.append([offset(pts, f)[i] for i, f in enumerate(far)])
    for k in range(beds):
        rows = []
        for i in range(len(pts)):
            low = ground(*lines[-1][i]) - 0.8
            rows.append([top - (top - low) * down[n] / down[-1] for n in (k, k + 1)])
        upper = [(p[0], y[0], p[1]) for p, y in zip(lines[k + 1], rows)]
        lower = [(p[0], y[1], p[1]) for p, y in zip(lines[k + 1], rows)]
        ledge = [(p[0], y[0], p[1]) for p, y in zip(lines[k], rows)]
        strip(m, ROCK, ledge, upper, UP)
        strip(m, ROCK, lower, upper, left_of)


def plateau(m, ring, y, lines=()):
    """Level turf over a whole work; lines: [half, a, b], the ways over it."""
    m.lid(GRASS, ring, y)
    for half, a, b in lines:
        m.deck(half, (*a, y - 0.03), (*b, y - 0.03))
