"""Dry rubble for the cellars of Dovha street 2/2: walls with ragged tops, arches of split stones, heaps, creepers."""
import math

from sight_kit import UP, Frame, Hole, shade

STONE, DARK_STONE, CAP = 'stone_rubble__b5ae9c', 'stone_rubble__86827a', 'stone_plinth__cbc4b4'
OCHRE, BRICK = 'stone_plinth__b08d5e', 'brick_old__b9704c'
EARTH = 'plain__6b5a44'
STEP = .72


def chance(*key):
    """A steady number from 0 to 1 for the given key."""
    v = 0.0
    for k in key:
        v = math.sin(v * 91.7 + k * 12.9898 + 4.1) * 43758.5453
        v -= math.floor(v)
    return v


def level(tops, t):
    """Height of a line of (share of the length, height) at the share t."""
    for (t0, y0), (t1, y1) in zip(tops, tops[1:]):
        if t <= t1:
            return y0 + (y1 - y0) * (t - t0) / (t1 - t0)
    return tops[-1][1]


def panel(m, mat, f, s0, s1, y0, y1, o, holes=()):
    """A piece of a wall whose texture runs on from its neighbours."""
    mid = (s0 + s1) / 2
    moved = [Hole(h.s - mid, h.y, h.w, h.h, h.arch, h.back, h.deep) for h in holes]
    m.panel(mat, f.at(s0, o), f.at(s1, o), y0, y1, moved, u0=mid)


def wall(m, a, b, half, low, tops, mat=STONE, holes=(), key=1, solid=True, caps=True, bare=None, back=True, guard=0):
    """Rubble from a to b, `half` to either side, its top crumbled in steps along `tops`; `holes` in the right-hand
    face as seen from a. Slabs lie on it, single stones stand out of its faces: none where bare(s, y) of the right-hand
    face, none at all on the other face without `back`. `guard`: metres that nobody passes over the top."""
    f, g = Frame(a, b), Frame(b, a)
    h, count = f.length / 2, max(1, round(f.length / (STEP if m.full else 2.5)))
    cuts = [-h + f.length * k / count for k in range(count + 1)]
    high = [level(tops, (k + .5) / count) + (chance(key, k) - .5) * (.1 if m.full else 0) for k in range(count)]
    base = min(high) - .03
    panel(m, mat, f, -h, h, low, base, half, holes)
    panel(m, mat, g, -h, h, low, base, half)
    for k, top in enumerate(high):
        s0, s1 = cuts[k], cuts[k + 1]
        panel(m, mat, f, s0, s1, base, top, half)
        panel(m, mat, g, -s1, -s0, base, top, half)
        m.face(mat, [f.p(s0, top, -half), f.p(s1, top, -half), f.p(s1, top, half), f.p(s0, top, half)], UP)
        for s, other, sign in ((s0, high[k - 1] if k else low, -1), (s1, high[k + 1] if k < count - 1 else low, 1)):
            if other < top:
                m.face(mat, [f.p(s, other, -half), f.p(s, other, half), f.p(s, top, half), f.p(s, top, -half)],
                       (f.d[0] * sign, 0, f.d[1] * sign))
        if m.full and caps:
            slabs(m, f, s0, s1, top, half, key * 31 + k)
    if m.full:
        stand_out(m, f, half, low, high, cuts, holes, key, mat, bare)
        if back:
            stand_out(m, g, half, low, high[::-1], cuts, (), key + 50, mat)
    if solid:
        m.solid(a, b, half, low, max(high) + guard)


def slab(m, f, tone, s0, s1, o0, o1, y0, y1, key):
    """A flat stone with an irregular outline."""
    r = lambda k: .2 * min(s1 - s0, o1 - o0) * chance(key, k)
    ring = [(s0 + r(1), o0 + r(2)), ((s0 + s1) / 2 + r(3) - r(4), o0 + r(5) * .4), (s1 - r(6), o0 + r(7)),
            (s1 - r(8), o1 - r(9)), (s0 + r(10), o1 - r(11))]
    m.lid(tone, [f.at(*p) for p in ring], y1)
    middle = f.at((s0 + s1) / 2, (o0 + o1) / 2)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        (x0, z0), (x1, z1) = f.at(*p), f.at(*q)
        m.face(shade(tone, .9), [(x0, y0, z0), (x1, y0, z1), (x1, y1, z1), (x0, y1, z0)],
               ((x0 + x1) / 2 - middle[0], 0, (z0 + z1) / 2 - middle[1]))


def slabs(m, f, s0, s1, top, half, key):
    """Two rows of split slabs of all sizes on a piece of the top."""
    for row, side in enumerate((-1, 1)):
        ridge = (chance(key, 9) - .5) * .16
        o0, o1 = sorted((ridge + side * .012, side * (half + .035)))
        s, n = s0, 0
        while s < s1 - .05:
            q = min(s1, s + .2 + .5 * chance(key, row, n))
            q = s1 if s1 - q < .18 else q
            pick = chance(key, row, n, 1)
            if pick > .08:
                y = top + .035 + .045 * chance(key, row, n, 5)
                tone = OCHRE if pick > .975 else shade(CAP, .7 + .3 * chance(key, n, row, 3))
                slab(m, f, tone, s + .01, q - .01, o0, o1, top - .04, y, key + n)
            s, n = q, n + 1


def kerb(m, a, b, half, low, y0, y1, key):
    """An old wall top level with the turf: one row of large flat slabs with earth between them."""
    f, g = Frame(a, b), Frame(b, a)
    h, count = f.length / 2, max(2, round(f.length / 1.4))
    y = lambda s: y0 + (y1 - y0) * (s + h) / (2 * h)
    cuts = [-h + 2 * h * k / count for k in range(count + 1)]
    for s0, s1 in zip(cuts, cuts[1:]):
        for q, sign in ((f, 1), (g, -1)):
            m.face(STONE, [f.p(s0, low, half * sign), f.p(s1, low, half * sign), f.p(s1, y(s1), half * sign),
                           f.p(s0, y(s0), half * sign)], q.out)
        m.face(EARTH if m.full else shade(CAP, .75),
               [f.p(s0, y(s0), -half), f.p(s1, y(s1), -half), f.p(s1, y(s1), half), f.p(s0, y(s0), half)], UP)
    for s, sign in ((-h, -1), (h, 1)):
        m.face(STONE, [f.p(s, low, -half), f.p(s, low, half), f.p(s, y(s), half), f.p(s, y(s), -half)],
               (f.d[0] * sign, 0, f.d[1] * sign))
    if not m.full:
        return
    s, n = -h, 0
    while s < h - .2:
        q = min(h, s + .5 + .4 * chance(key, n))
        thin = .08 * chance(key, n, 1) - .02
        o0, o1 = -half + thin, half + .08 - .1 * chance(key, n, 2)
        slab(m, f, shade(CAP, .66 + .26 * chance(key, n, 3)), s + .005, q - .005, o0, o1, y((s + q) / 2) - .12,
             max(y(s), y(q)) + .02 + .05 * chance(key, n, 4), key + n)
        s, n = q, n + 1
    stand_out(m, f, half, low, [y((p + q) / 2) for p, q in zip(cuts, cuts[1:])], cuts, (), key, STONE)


def boulders(m, f, s0, s1, y0, y1, o, mat, key):
    """Courses of large weathered blocks before a face, each standing out by its own few centimetres."""
    if not m.full:
        return
    y, row = y0, 0
    while y < y1 - .06:
        top = min(y1, y + .13 + .13 * chance(key, row))
        s, n = s0, 0
        while s < s1 - .05:
            q = min(s1, s + .3 + .45 * chance(key, row, n))
            q = s1 if s1 - q < .2 else q
            f.block(m, shade(mat, .72 + .4 * chance(key, row, n, 1)), s + .012, q - .012, y + .01, top - .008, o - .06,
                    o + .02 + .07 * chance(key, row, n, 2))
            s, n = q, n + 1
        y, row = top, row + 1


def stand_out(m, f, half, low, high, cuts, holes, key, mat, bare=None):
    """Single stones a few centimetres before the face, none over an opening."""
    for k, top in enumerate(high):
        for n in range(int(min(top - low, 2.7) * 4.6)):
            s = cuts[k] + (cuts[k + 1] - cuts[k]) * chance(key, k, n, 1)
            y = top - .15 - min(top - low - .5, 2.5) * chance(key, k, n, 2)
            w, t = .1 + .13 * chance(key, k, n, 3), .03 + .045 * chance(key, k, n, 4)
            taken = any(abs(s - p.s) < p.w / 2 + .3 + w and p.y - .1 < y < p.y + p.h + .4 for p in holes)
            if taken or abs(s) + w > f.length / 2 or bare and bare(s, y):
                continue
            tone = OCHRE if chance(key, k, n, 6) > .96 else shade(mat, .84 + .34 * chance(key, k, n, 5))
            f.block(m, tone, s - w, s + w, y - t, y + t, half - .03, half + .022 + .03 * chance(key, k, n, 7))


def arch(m, f, hole, o, key, thick=.27):
    """Split stones set on edge round the top of a niche."""
    if not m.full:
        return
    count, spring, half = 13, hole.y + hole.h - hole.arch, hole.w / 2
    point = lambda a, grow: (hole.s + (half + grow) * math.cos(a), spring + (hole.arch + grow) * math.sin(a))
    for k in range(count):
        a0, a1 = (math.pi * (k + d) / count for d in (.06, .94))
        grow = thick * (.85 + .3 * chance(key, k))
        ring = [point(a0, .0), point(a0, grow), point(a1, grow), point(a1, .0)]
        f.shape(m, shade(CAP, .7 + .3 * chance(key, k, 2)), ring, o + .03 + .03 * chance(key, k, 3), .12)


def heap(m, grade, spots, key=5):
    """Fallen stones and bricks: (x, z, radius, how many, metres the middle rises)."""
    if not m.full:
        return
    for j, (x, z, radius, many, rise) in enumerate(spots):
        for k in range(many):
            r, a = radius * math.sqrt((k + .5) / many), 2.4 * k + j
            c = (x + r * math.cos(a), z + r * math.sin(a))
            turn, pick = 6.28 * chance(key, j, k), chance(key, j, k, 2)
            size = .07 + .13 * chance(key, j, k, 3)
            y = grade(*c) + rise * (1 - r / radius)
            tone = shade(BRICK, .8 + .4 * chance(k, j)) if pick > .8 else shade(CAP, .58 + .4 * chance(j, k, 4))
            m.box(tone, c, (math.cos(turn), math.sin(turn)), size, size * .62, y - .12 - rise * .5, y + size * .55)


def creeper(m, f, s, o, low, high, wide, many, key):
    """Leaves that climb a wall in a ragged strip."""
    if not m.full:
        return
    for k in range(many):
        up = chance(key, k)
        x = s + (chance(key, k, 1) - .5) * wide * (1.15 - .6 * up) + .1 * math.sin(up * 9)
        y, size = low + (high - low) * up, .05 + .055 * chance(key, k, 2)
        out = o + .03 + .09 * chance(key, k, 3)
        lean = (chance(key, k, 4) - .5) * size
        ring = [f.p(x, y - size, out + .03), f.p(x + size * .75, y + lean, out), f.p(x, y + size, out - .02),
                f.p(x - size * .75, y - lean, out)]
        m.face(shade('plain__5f8136', .75 + .55 * chance(key, k, 5)), ring, f.out)


def barrel(m, a, b, y, radius, plain, rust):
    """A steel tank that lies on its side, its back rusted."""
    f, count = Frame(a, b), 18 if m.full else 8
    h = f.length / 2
    turns = [2 * math.pi * k / count for k in range(count)]
    rim = [(radius * math.cos(a), radius * math.sin(a)) for a in turns]
    for k, ((o0, y0), (o1, y1)) in enumerate(zip(rim, rim[1:] + rim[:1])):
        out = (f.n[0] * (o0 + o1), y0 + y1, f.n[1] * (o0 + o1))
        sheet = [f.p(-h, y + y0, o0), f.p(h, y + y0, o0), f.p(h, y + y1, o1), f.p(-h, y + y1, o1)]
        m.face(rust if y0 + y1 > radius * 1.25 else plain, sheet, out)
    for s, sign in ((-h, -1), (h, 1)):
        m.face(plain, [f.p(s, y + q, o) for o, q in rim], (f.d[0] * sign, 0, f.d[1] * sign))
