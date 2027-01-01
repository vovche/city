"""How the rubble walls of Troitska Street are laid, and the parapets of the bridge head.

A wall is a cross-section carried along a line. Loose crest stones, toothed ends and tile rolls lie on it as single
blocks, so that no wall ends like a cut box. From t_091, s_110, t_081, tri_003.
"""
import math
import random

from town_kit import RUBBLE, Frame

EARTHY, SOOTY = 'stone_rubble__a79d8a', 'stone_rubble__857d6f'
SLAB, SLAB_PALE = 'stone_plinth__a59d8c', 'stone_plinth__b7b0a0'
TILE, ROLL = 'roof_clay_tile__a4603f', 'roof_metal_tile__ad6a49'
IVY = ('plain__3f5a2b', 'plain__527036', 'plain__2f4723')


def line(points, step):
    """Points along a broken line, each with the vector to the mitred side of a wall one metre away."""
    path = []
    for a, b in zip(points, points[1:]):
        f = Frame(a, b)
        count = math.ceil(f.length / step)
        path.extend(f.at(f.length * (i / count - .5)) for i in range(count))
    path.append(points[-1])
    spans = [Frame(a, b) for a, b in zip(path, path[1:])]
    out = []
    for i, p in enumerate(path):
        u, v = spans[max(i - 1, 0)].n, spans[min(i, len(spans) - 1)].n
        k = 1 / (1 + u[0] * v[0] + u[1] * v[1])
        out.append((p, ((u[0] + v[0]) * k, (u[1] + v[1]) * k)))
    return out


def sweep(m, grade, points, mat, profile, step=2.5, rough=None, skip=None):
    """Carry a convex profile [(out, height), ...] along the ground; `rough` shakes the top of the section,
    `skip` is the number of a side to leave out."""
    stations = line(points, step if m.full else 8)
    low, sections = min(h for _, h in profile), []
    for p, n in stations:
        lift = rough.uniform(-.07, .05) if rough and m.full else 0
        sections.append([(p[0] + n[0] * o, grade(*p) + h + (lift if h > low else 0), p[1] + n[1] * o) for o, h in profile])
    turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(profile, profile[1:] + profile[:1])) > 0 else -1
    for (p, _), (q, _), a, b in zip(stations, stations[1:], sections, sections[1:]):
        f = Frame(p, q)
        for j in range(len(profile)):
            (o0, h0), (o1, h1) = profile[j - 1], profile[j]
            if j == skip or h0 == h1 == low and h0 < 0:
                continue
            side, rise = (h1 - h0) * turn, (o0 - o1) * turn
            m.face(mat, [a[j - 1], b[j - 1], b[j], a[j]], (f.n[0] * side, rise, f.n[1] * side))
    for section, a, b in ((sections[0], *points[:2]), (sections[-1], points[-1], points[-2])):
        m.face(mat, section, (a[0] - b[0], 0, a[1] - b[1]))


def strip(m, grade, points, mat, half, bottom, top, collision=True):
    """A plain wall of one thickness."""
    sweep(m, grade, points, mat, [(half, bottom), (half, top), (-half, top), (-half, bottom)])
    if collision:
        solids(m, grade, points, half, bottom, top)


def solids(m, grade, points, half, bottom, top):
    path = [p for p, _ in line(points, 4)]
    for a, b in zip(path, path[1:]):
        m.solid(a, b, half, min(grade(*a), grade(*b)) + bottom, max(grade(*a), grade(*b)) + top)


def rubble(m, grade, points, half, top, seed, mat=RUBBLE):
    """A battered wall with an uneven top."""
    foot = half + .07
    sweep(m, grade, points, mat, [(foot, -1.4), (half, top), (-half, top), (-foot, -1.4)], 1.4, random.Random(seed))
    solids(m, grade, points, foot, -1.4, top + .05)


def ragged(m, grade, points, half, top, seed):
    """The broken edge of a wall without a coping: small flat stones flush with both faces, long and short, some gone."""
    rnd = random.Random(seed)
    for a, b in zip(points, points[1:]) if m.full else ():
        f = Frame(a, b)
        for side in (-1, 1):
            s = -f.length / 2
            while s < f.length / 2 - .1:
                t = min(s + rnd.uniform(.14, .48), f.length / 2)
                if rnd.random() > .14:
                    deep, high = rnd.uniform(.09, .2), rnd.uniform(.02, .1)
                    o = side * (half + rnd.uniform(.022, .034) - deep / 2)
                    ends = [f.p(k, grade(*f.at(k)) + top + high - .08, o) for k in (s, t - .015)]
                    m.beam(rnd.choice((RUBBLE, RUBBLE, EARTHY, SOOTY)), *ends, deep, .16)
                s = t


def crest(m, grade, points, half, top, seed, size=(.35, .8), mats=(SLAB, SLAB_PALE, EARTHY), bump=.08):
    """Flat stones of different size along the top; one in twelve has fallen."""
    rnd = random.Random(seed)
    for a, b in zip(points, points[1:]) if m.full else ():
        f = Frame(a, b)
        s = -f.length / 2
        while s < f.length / 2 - .15:
            t = min(s + rnd.uniform(*size), f.length / 2)
            out, back = (half + rnd.choice((-.09, -.05, .03, .06)) for _ in range(2))
            if rnd.random() > .08:
                o, y = (out - back) / 2, top - .04 + rnd.uniform(-.5, .5) * bump
                ends = [f.p(k, grade(*f.at(k)) + y, o) for k in (s, t - .02)]
                m.beam(rnd.choice(mats), *ends, out + back, .17)
            s = t


def slabs(m, grade, points, half, top, seed, mats=(SLAB, SLAB_PALE)):
    """A broad flat top of long slabs with fine joints, flush with the face and almost level (s_148)."""
    rnd = random.Random(seed)
    for a, b in zip(points, points[1:]) if m.full else ():
        f = Frame(a, b)
        n = round(f.length / 1.35)
        cuts = [f.length * (k / n - .5) + (rnd.uniform(-.3, .3) if 0 < k < n else 0) for k in range(n + 1)]
        for s, t in zip(cuts, cuts[1:]):
            y, wide = top - .06 + rnd.uniform(-.006, .006), 2 * half + rnd.uniform(-.008, .008)
            m.beam(rnd.choice(mats), *[f.p(k, grade(*f.at(k)) + y) for k in (s + .006, t - .006)], wide, .12)


def toothing(m, grade, tip, inner, half, top, seed):
    """The free end of a wall: thin uneven courses of two or three stones, almost flush with the end and both faces."""
    f, rnd, ground = Frame(inner, tip), random.Random(seed), grade(*tip)
    end, h = f.length / 2, -.12
    while h < top - .06 and m.full:
        high = min(rnd.uniform(.08, .15), top - h)
        wide = half + .07 * (top - h) / (top + 1.4) + rnd.uniform(.021, .03)
        n = rnd.choice((2, 3, 3) if half > .22 else (2, 2, 3))
        cuts = [-wide, *(wide * (2 * k / n - 1 + rnd.uniform(-.22, .22)) for k in range(1, n)), wide]
        for k, (o0, o1) in enumerate(zip(cuts, cuts[1:])):
            deep = rnd.uniform(.14, .46) if k in (0, n - 1) else .1
            out, y = rnd.uniform(.02, .04), ground + h
            m.box(rnd.choice((RUBBLE, RUBBLE, RUBBLE, EARTHY, SOOTY)), f.at(end + (out - deep) / 2, (o0 + o1) / 2), f.d,
                  (deep + out) / 2, (o1 - o0) / 2 - .005, y, y + high - rnd.uniform(.004, .011))
        h += high


def tiles(m, grade, points, half, top, rise, mats=(TILE, ROLL)):
    """A saddle of clay tiles with single rolls down both slopes."""
    eave, first, last = half + .13, Frame(*points[:2]), Frame(*points[-2:])
    points = [first.at(-first.length / 2 - .04), *points[1:-1], last.at(last.length / 2 + .04)]
    section = [(eave, top - .13), (eave, top), (0, top + rise), (-eave, top), (-eave, top - .13)]
    sweep(m, grade, points, mats[0], section)
    for a, b in zip(points, points[1:]) if m.full else ():
        f = Frame(a, b)
        count = round(f.length / .23)
        for k in range(count):
            s = (k + .5) * f.length / count - f.length / 2
            y = grade(*f.at(s)) + top
            for sign in (-1, 1):
                m.beam(mats[1], f.p(s, y, sign * (eave + .025)), f.p(s, y + rise, sign * .03), .1, .07)


def ivy(m, f, o, spots, seed, count):
    """Leaves in front of a wall face: spots are (s, y, width, height) of ellipses."""
    rnd = random.Random(seed)
    if not m.full:
        for s, y, w, h in spots:
            f.shape(m, IVY[0], [(s + w * a, y + h * b) for a, b in ((-.5, -.5), (.5, -.5), (.33, .5), (-.33, .5))], o + .05)
        return
    total = sum(w * h for _, _, w, h in spots)
    for s, y, w, h in spots:
        for _ in range(round(count * w * h / total)):
            a, r = rnd.uniform(0, 2 * math.pi), rnd.random() ** .7 * 1.12
            u, v = s + r * w / 2 * math.cos(a), y + r * h / 2 * math.sin(a)
            z, k = o + rnd.uniform(.03, .16), rnd.uniform(.05, .1)
            lean, tilt = rnd.uniform(-.07, .07), rnd.uniform(.0, .08)
            leaf = [f.p(u, v + k, z), f.p(u + k, v, z + lean), f.p(u, v - k * 1.3, z + tilt), f.p(u - k, v, z - lean)]
            for tri in (leaf[:3], [leaf[0], *leaf[2:]]):
                m.face(rnd.choice(IVY), tri, f.out)


def parapets(m, grade):
    """The bridge head (t_091): to the south a thick wall with a broad pale top, to the north a thinner one, both
    without a coping and with a ragged edge. A plain pier as high as the wall stands at the bridge. The west ends are a guess."""
    south = [(92, -158), (99, -157.4), (107, -156.1), (117, -153.8), (127.9, -151)]
    north = [(96, -176), (104, -174.8), (113, -172.9), (121, -170.5), (127.85, -168)]
    for path, half, mat, seed in ((south, .32, SLAB_PALE, 61), (north, .22, EARTHY, 63)):
        foot = half + .07
        sweep(m, grade, path, RUBBLE, [(foot, -1.4), (half, .84), (-half, .84), (-foot, -1.4)], 1.4)
        inner = half - .05
        sweep(m, grade, path, mat, [(inner, .8), (inner, .865), (-inner, .865), (-inner, .8)], 1.4)
        solids(m, grade, path, foot, -1.4, .9)
        ragged(m, grade, path, half, .84, seed)
        toothing(m, grade, path[0], path[1], half, .8, seed + 4)
        f = Frame(path[-2], path[-1])
        e = f.length / 2
        y, wide = grade(*f.at(e - .5)), half + .1
        f.block(m, RUBBLE, e - .95, e + .06, y - 1.4, y + .92, -wide, wide)
        if m.full:
            for s0, s1, o0, o1, high in ((-.93, -.42, -.02, .97, .97), (-.38, .03, .1, .95, .95), (-.6, .02, -.96, -.1, .96)):
                f.block(m, EARTHY, e + s0, e + s1, y + .85, y + high, o0 * wide, o1 * wide)
        m.solid(f.at(e - .95), f.at(e), wide, y - 1.4, y + .95)
