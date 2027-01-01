"""Masonry of the grotto-well: its own axes on the map, walls of single split stones, the flat vault, the well."""
import math

from sight_kit import UP, Frame, Hole

A0, SOUTH, WEST = (-241.54, -81.68), (.0773, .9970), (-.9970, .0773)      # corner of the way in the north-east
FACE, FACE_DARK, PALE = 'limestone_slab__938d7f', 'limestone_slab__7d776b', 'limestone_slab__aaa595'
INSIDE, SOOT, MOSS = 'stone_rubble__887f73', 'limestone_slab__776f65', 'limestone_slab__83836f'
BRICK, OCHRE = 'brick_red__b5694f', 'plaster_worn__afa58f'
EARTH, SLAB, SLAB_DARK = 'floor_stone_rubble__7d7066', 'floor_limestone_slab__a8a295', 'floor_limestone_slab__958e80'
WATER = 'water__4f7f86'


def place(a, b):
    """Map point `a` metres south and `b` metres west of the corner."""
    return A0[0] + SOUTH[0] * a + WEST[0] * b, A0[1] + SOUTH[1] * a + WEST[1] * b


def side(left, right):
    """Frame of a wall between two (a, b), given as seen by who looks at it."""
    return Frame(place(*left), place(*right))


def chance(*key):
    """A number from 0 to 1 that depends on the key alone."""
    v = math.sin(sum(k * w for k, w in zip(key, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return v - math.floor(v)


def plate(m, f, mat, quad, o, deep=.03):
    """A stone that stands `o` metres out of a wall: its front and four edges."""
    m.face(mat, [f.p(s, y, o) for s, y in quad], f.out)
    s, y = (sum(p[i] for p in quad) / len(quad) for i in (0, 1))
    for (s0, y0), (s1, y1) in zip(quad, quad[1:] + quad[:1]):
        u, v = (s0 + s1) / 2 - s, (y0 + y1) / 2 - y
        m.face(mat, [f.p(s0, y0, o), f.p(s1, y1, o), f.p(s1, y1, o - deep), f.p(s0, y0, o - deep)],
               (f.d[0] * u, v, f.d[1] * u))


def arched(hole, margin):
    """Height over s of an arch with its rim; far below anything beside it."""
    half, spring = hole.w / 2 + margin, hole.y + hole.h - hole.arch
    curve = lambda t: spring + (hole.arch + margin) * math.sqrt(max(0, 1 - t * t))
    return lambda s: curve((s - hole.s) / half) if abs(s - hole.s) < half else -99


def rubble(m, f, span, rise, key, size, mats, top=None, low=None, holes=(), free=(), kept=.97, out=(.012, .024), gap=.007):
    """Split stones laid close in wavy courses with slanting joints.

    top, low: heights over s where the masonry ends; holes: (Hole, width of its rim) that the stones go round; free: boxes
    (s0, s1, y0, y1) for something else; mats: names or a function of (s, y, chance)."""
    if not m.full:
        return
    pick = mats if callable(mats) else lambda s, y, c: mats[int(len(mats) * c)]
    arches, rows = [arched(*h) for h in holes], [rise[0]]
    while rows[-1] < rise[1] - 1e-6:
        y = rows[-1] + size[1] * (.55 + .9 * chance(key, len(rows)))
        rows.append(rise[1] if rise[1] - y < size[1] * .5 else y)

    def line(r, s):
        wave = 0 if r in (0, len(rows) - 1) else .22 * size[1]
        y = rows[r] + wave * (math.sin(s * 2.3 + r * 1.9 + key) + .35 * math.sin(s * 5.1 + r * 4.7))
        for q in free:
            if q[0] <= s <= q[1] and q[2] < y < q[3]:
                y = q[2] if y - q[2] < q[3] - y else q[3]
        return min(y, top(s)) if top else y
    for r in range(len(rows) - 1):
        middle, high = (rows[r] + rows[r + 1]) / 2, rows[r + 1] - rows[r]
        blocks = sorted([(q[0], q[1]) for q in free if q[2] < middle < q[3]]
                        + [(h.s - h.w / 2, h.s + h.w / 2) for h, _ in holes if h.y < middle < h.y + h.h - h.arch])
        s, k, lean = span[0], 0, 0
        while s < span[1] - .03:
            block = next((q for q in blocks if q[0] - .03 <= s < q[1]), None)
            if block:
                s, lean = block[1], 0
                continue
            stop = min([span[1]] + [q[0] for q in blocks if q[0] > s])
            e, k = s + size[0] * (.45 + 1.1 * chance(key, r, k, 5)), k + 1
            e, turn = (stop, 0) if stop - e < size[0] * .35 else (e, (chance(key, r, k, 6) - .5) * .5 * high)
            stone(m, f, line, arches, (s, e, lean, turn), r, (key, r, k), gap, high, low, kept, out, pick)
            s, lean = e, turn


def stone(m, f, line, arches, ends, r, seed, gap, high, low, kept, out, pick):
    """One stone of `rubble`, two of its corners knocked off."""
    s, e, lean, turn = ends
    mid, nick = (s + e) / 2, [min(.3 * high, .25 * (e - s)) * (.3 + .7 * chance(*seed[:2], seed[2] + .5, n)) for n in (0, 1)]
    if chance(*seed, 9) > kept or (low and line(r + 1, mid) < low(mid)):
        return
    a, b, c, d = s - lean / 2 + gap, e - turn / 2 - gap, e + turn / 2 - gap, s + lean / 2 + gap
    floor, roof = lambda x: line(r, x) + gap, lambda x: line(r + 1, x) - gap
    if min(roof(c) - floor(b), roof(d) - floor(a)) < .025:
        return
    if chance(*seed, 3) < .55:
        ring = [(a, floor(a)), (b, floor(b)), (c, roof(c)), (d, roof(d))]
    elif chance(*seed, 3) < .78:
        ring = [(a + nick[0], floor(a)), (b, floor(b)), (c, roof(c) - nick[1]), (c - nick[1], roof(c)), (d, roof(d)),
                (a, floor(a) + nick[0])]
    else:
        ring = [(a, floor(a)), (b - nick[0], floor(b)), (b, floor(b) + nick[0]), (c, roof(c)), (d + nick[1], roof(d)),
                (d, roof(d) - nick[1])]
    o, mat = out[0] + out[1] * (.62 * (r % 2) + .38 * chance(*seed, 8)), pick(mid, line(r, mid), chance(*seed, 7))
    arch = lambda x: max(q(x) for q in arches) if r and arches else -99
    if all(arch(x) < y for x, y in ring):
        plate(m, f, mat, ring, o, o + .01)
        return
    columns = [(x, max(floor(x), arch(x)), roof(x)) for x in (max(a, d) + (min(b, c) - max(a, d)) * k / 8 for k in range(9))]
    for p, q in zip(columns, columns[1:]):                 # a stone cut to the curve of the arch
        if min(p[2] - p[1], q[2] - q[1]) > .01:
            plate(m, f, mat, [(p[0], p[1]), (q[0], q[1]), (q[0], q[2]), (p[0], p[2])], o, o + .01)


def bricks(m, f, s0, s1, y0, rows, o=.042):
    """Courses of red brick, 22 by 7 cm, ragged at the right end."""
    for r in range(rows if m.full else 0):
        end, k = s1 - .16 * chance(s0, y0, r), 0
        s = s0 - (.11 if r % 2 else 0)
        while s < end:
            a, b = max(s, s0), min(s + .21, end)
            if b - a > .05:
                y = y0 + r * .082
                plate(m, f, BRICK, [(a, y), (b, y), (b, y + .068), (a, y + .068)], o + .01 * chance(k, r, y0))
            s, k = s + .222, k + 1


def rim(m, f, hole, mats, o=.03, long=.13):
    """Thin stones set close together on edge round the top of an opening."""
    if not m.full:
        return
    curve = hole.top(steps=60)
    run = [0.0]
    for p, q in zip(curve, curve[1:]):
        run.append(run[-1] + math.dist(p, q))
    count = round(run[-1] / .07)

    def at(t, r):
        k = min(range(1, 60), key=lambda i: abs(run[i] - t * run[-1]))
        (sa, ya), (sb, yb) = curve[k - 1], curve[k + 1]
        size = math.dist(curve[k - 1], curve[k + 1])
        return curve[k][0] + (yb - ya) / size * r, curve[k][1] - (sb - sa) / size * r
    for k in range(count):
        r, t0, t1 = long * (.72 + .28 * chance(k, hole.w)), (k + .05) / count, (k + .95) / count
        plate(m, f, mats[k % len(mats)], [at(t0, .005), at(t1, .005), at(t1, r), at(t0, r)], o * (.6 + .7 * chance(k, 5)))


def rock(m, mat, c, long, wide, y0, y1, seed):
    """A loose stone with six uneven sides."""
    turn = 3 * chance(seed, 91)
    ring = [(long / 2 * r * math.cos(t), wide / 2 * r * math.sin(t)) for t, r in
            ((math.pi * k / 3, .8 + .4 * chance(seed, k, 92)) for k in range(6))]
    at = lambda q, by: (c[0] + (q[0] * math.cos(turn) - q[1] * math.sin(turn)) * by,
                        c[1] + (q[0] * math.sin(turn) + q[1] * math.cos(turn)) * by)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        (ax, az), (bx, bz), (cx, cz), (dx, dz) = at(p, 1), at(q, 1), at(q, .84), at(p, .84)
        m.face(mat, [(ax, y0, az), (bx, y0, bz), (cx, y1, cz), (dx, y1, dz)], ((ax + bx) / 2 - c[0], .1, (az + bz) / 2 - c[1]))
    m.lid(mat, [at(p, .84) for p in ring], y1)


def slabs(m, a, b, cells, y, key, gap=.014, mat=None, rough=0, kept=None):
    """Flat stones of a floor, uneven, sunk into their bed; `y` is a height or a function of (a, b); `rough`: how ragged
    the edge of the group is; `kept`: which of them to lay, by a chance from 0 to 1."""
    high = y if callable(y) else lambda p, q: y
    na, nb = cells
    at = lambda i, j: (a[0] + (a[1] - a[0]) * ((i + (.56 * chance(key, i, j) - .28) * (1 if 0 < i < na else rough)) / na),
                       b[0] + (b[1] - b[0]) * ((j + (.56 * chance(key, i, j, 2) - .28) * (1 if 0 < j < nb else rough)) / nb))
    for i in range(na):
        for j in range(nb):
            if kept and not kept(chance(key, i, j, 6)):
                continue
            ring = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]
            mid = [sum(p[n] for p in ring) / 4 for n in (0, 1)]
            ring = [tuple(p[n] + math.copysign(gap, mid[n] - p[n]) for n in (0, 1)) for p in ring]
            up = .008 * chance(key, i, j, 3)
            slab(m, mat or (SLAB, SLAB_DARK)[chance(key, i, j, 4) > .7], ring, lambda p, q: high(p, q) + up)


def slab(m, mat, ring, high, deep=.06):
    """One flat stone over a ring of (a, b), `high` a function of them."""
    top = [(place(*p)[0], high(*p), place(*p)[1]) for p in ring]
    c = place(*(sum(p[n] for p in ring) / len(ring) for n in (0, 1)))
    m.face(mat, top, UP)
    for p, q in zip(top, top[1:] + top[:1]):
        m.face(mat, [p, q, (q[0], q[1] - deep, q[2]), (p[0], p[1] - deep, p[2])],
               ((p[0] + q[0]) / 2 - c[0], 0, (p[2] + q[2]) / 2 - c[1]))


class Vault:
    """A flat barrel vault over a room: springing and crown heights, axis along b."""

    def __init__(self, a0, a1, spring, crown):
        self.mid, self.half, self.spring, self.crown = (a0 + a1) / 2, (a1 - a0) / 2, spring, crown
        rise = crown - spring
        self.r = (self.half ** 2 + rise ** 2) / (2 * rise)

    def y(self, s):
        """Height at `s` metres from the axis."""
        return self.crown - self.r + math.sqrt(max(0, self.r ** 2 - s * s))

    def shell(self, m, mat, b0, b1):
        n = 12
        s = [self.half * (2 * k / n - 1) for k in range(n + 1)]
        for p, q in zip(s, s[1:]):
            for k in range(5):
                c0, c1 = (b0 + (b1 - b0) * e / 5 for e in (k, k + 1))
                quad = [(self.mid + p, c0, p), (self.mid + q, c0, q), (self.mid + q, c1, q), (self.mid + p, c1, p)]
                m.face(mat, [(place(a, b)[0], self.y(t), place(a, b)[1]) for a, b, t in quad], (0, -1, 0))

    def stones(self, m, b0, b1, mats):
        """Flat stones of the vault, long across it, that hang one to four centimetres out."""
        rows, count = round((b1 - b0) / .17), 14
        for i in range(rows):
            for j in range(count):
                if chance(i, j, 41) > .96:
                    continue
                shift = .5 * chance(i, 42)
                s0, s1 = (self.half * (2 * min(count, max(0, j + e + shift - .25)) / count - 1) for e in (.02, .97))
                c0, c1 = (b0 + (b1 - b0) * (i + e) / rows for e in (.03 + .06 * chance(i, j, 46), .84 + .13 * chance(i, j, 43)))
                drop = .012 + .03 * chance(i, j, 44)
                at = lambda s, b, d: (place(self.mid + s, b)[0], self.y(s) - d, place(self.mid + s, b)[1])
                ring, mat = [(s0, c0), (s1, c0), (s1, c1), (s0, c1)], mats[int(len(mats) * chance(i, j, 45))]
                m.face(mat, [at(*p, drop) for p in ring], (0, -1, 0))
                mid = at((s0 + s1) / 2, (c0 + c1) / 2, 0)
                for p, q in zip(ring, ring[1:] + ring[:1]):
                    quad = [at(*p, drop), at(*q, drop), at(*q, -.02), at(*p, -.02)]
                    m.face(mat, quad, tuple(quad[0][n] + quad[1][n] - 2 * mid[n] for n in range(3)))

    def end(self, m, f, mat, foot, hole):
        """The wall at an end of the room, up to the vault, with one opening."""
        curve = hole.top(steps=10)[::-1]
        steps = [self.half * (k / 6 - 1) for k in range(13)]
        inner = [s for s, _ in curve]
        cuts = [s for s in steps if s < inner[0] - .02] + inner + [s for s in steps if s > inner[-1] + .02]
        for p, q in zip(cuts, cuts[1:]):
            low = [foot, foot] if q <= inner[0] + 1e-9 or p >= inner[-1] - 1e-9 else [curve[inner.index(k)][1] for k in (p, q)]
            m.face(mat, [f.p(p, low[0]), f.p(q, low[1]), f.p(q, self.y(q)), f.p(p, self.y(p))], f.out)
        if hole.y > foot:
            f.wall(m, mat, inner[0], inner[-1], foot, hole.y)


def reveal(m, mats, near, far, a, b):
    """Splayed sides and head of a doorway between two openings `a` and `b` in two parallel walls."""
    rows = []
    for f, h, sign in ((near, a, 1), (far, b, -1)):
        line = [(h.s + h.w / 2, h.y), *h.top(steps=10), (h.s - h.w / 2, h.y)]
        rows.append([f.p(s, y) for s, y in (line if sign > 0 else [(2 * h.s - s, y) for s, y in line])])
    mid = [sum(p[n] for row in rows for p in (row[0], row[-1], row[6])) / 6 for n in range(3)]
    mid[1] = a.y + a.h * .55
    part = lambda p, q, t: tuple(u + (v - u) * t for u, v in zip(p, q))
    for k in range(len(rows[0]) - 1):
        cuts = [0, .34, .7, 1]
        for n, (t, u) in enumerate(zip(cuts, cuts[1:])):
            (p, q), (v, w) = (row[k:k + 2] for row in rows)
            quad = [part(p, v, t), part(q, w, t), part(q, w, u), part(p, v, u)]
            m.face(mats[int(len(mats) * chance(k, n, 3))] if 0 < k < len(rows[0]) - 2 else mats[0], quad,
                   tuple(mid[i] - sum(p[i] for p in quad) / 4 for i in range(3)))


def well(m, a, b, y, r=.72, high=.58):
    """Round kerb of rough blocks with water inside."""
    c = place(a, b)
    at = lambda q, t, h: (c[0] + q * math.cos(t), y + h, c[1] + q * math.sin(t))
    for row, (h0, h1) in enumerate(((-.2, .27), (.28, high))):
        for k in range(11):
            t0, t1 = (2 * math.pi * (k + e + row * .5) / 11 for e in (.02, .98))
            out, inn, top = r + .03 * chance(k, row), r - .24, h1 - .03 * chance(k, row, 2) * row
            mid = ((math.cos((t0 + t1) / 2)), math.sin((t0 + t1) / 2))
            mat = (FACE, FACE_DARK, INSIDE)[int(3 * chance(k, row, 3))]
            m.face(mat, [at(out, t0, h0), at(out, t1, h0), at(out, t1, top), at(out, t0, top)], (mid[0], 0, mid[1]))
            m.face(mat, [at(inn, t0, h0), at(inn, t1, h0), at(inn, t1, top), at(inn, t0, top)], (-mid[0], 0, -mid[1]))
            m.face(mat, [at(inn, t0, top), at(inn, t1, top), at(out, t1, top), at(out, t0, top)], UP)
            for t, sign in ((t0, 1), (t1, -1)):
                m.face(mat, [at(inn, t, h0), at(out, t, h0), at(out, t, top), at(inn, t, top)],
                       (math.sin(t) * sign, 0, -math.cos(t) * sign))
    for k in range(16):
        t0, t1 = 2 * math.pi * k / 16, 2 * math.pi * (k + 1) / 16
        m.face(WATER, [at(0, 0, .3), at(r - .2, t0, .3), at(r - .2, t1, .3)], UP)
        m.face(SOOT, [at(r - .16, t0, -.1), at(r - .16, t1, -.1), at(r - .16, t1, high - .12), at(r - .16, t0, high - .12)],
               (-math.cos((t0 + t1) / 2), 0, -math.sin((t0 + t1) / 2)))
    m.round_solid(c, r, y - .5, y + high)


def door(y, w, h, arch):
    return Hole(0, y, w, h, arch, back='open', deep=0)
