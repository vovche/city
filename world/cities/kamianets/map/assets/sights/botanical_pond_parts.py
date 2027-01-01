"""Pieces of the botanical garden: walls and kerbs along a line, letters of a painted board, a rockery, the
street gate, the glasshouse."""
import math

from botanical_pond_land import lay
from sight_kit import UP, Frame, ring, sprout

WHITE, IRON = 'plaster_worn__dcd9d0', 'metal_painted__1d1e20'
STONES = 'limestone_rock__a39d8e'
STROKES = {                                              # on a grid 2 wide and 4 high
    'А': '0003142320|0222', 'Б': '240400202202', 'В': '0004142312212000|0212', 'Г': '000424', 'Д': '00142000',
    'Е': '24040020|0222', 'Ж': '0024|0420|1014', 'З': '04242212222000', 'И': '04002420', 'Й': '04002420|0525', 'І': '1014',
    'К': '0004|240220', 'Л': '00142420', 'М': '0004122420', 'Н': '0004|0222|2024', 'О': '0004242000', 'П': '00042420',
    'Р': '0004242202', 'С': '24040020', 'Т': '1014|0424', 'У': '2400|0412', 'Х': '0024|0420', 'Ь': '0400202202',
    '4': '20240121', '!': '1412|1010', '-': '0222', '.': '1010'}


def strip(m, mat, line, half, foot, closed=False, cap=None):
    """A wall along points (x, z, top), mitred at the corners; foot(x, z) gives its lower edge."""
    n = len(line)
    pairs = []
    for k in range(n):
        near = [line[(k + j) % n] if closed else line[min(max(k + j, 0), n - 1)] for j in (-1, 0, 1)]
        dirs = [(q[0] - p[0], q[1] - p[1]) for p, q in zip(near, near[1:]) if math.dist(p[:2], q[:2]) > 1e-6]
        norm = [(-d[1] / math.hypot(*d), d[0] / math.hypot(*d)) for d in dirs]
        s = (norm[0][0] + norm[-1][0], norm[0][1] + norm[-1][1])
        k2 = 2 / (s[0] ** 2 + s[1] ** 2)
        x, z, y = line[k]
        pairs.append([(x + s[0] * k2 * half * t, z + s[1] * k2 * half * t, y) for t in (1, -1)])
    for (a, b), (c, d) in zip(pairs, pairs[1:] + (pairs[:1] if closed else [])):
        m.face(cap or mat, [(p[0], p[2], p[1]) for p in (a, c, d, b)], UP)
        for p, q, other in ((a, c, b), (b, d, a)):
            out = (p[0] - other[0], 0, p[1] - other[1])
            m.face(mat, [(p[0], foot(*p[:2]), p[1]), (q[0], foot(*q[:2]), q[1]), (q[0], q[2], q[1]), (p[0], p[2], p[1])], out)
    if not closed:
        for (a, b), inner in ((pairs[0], line[1]), (pairs[-1], line[-2])):
            low = foot(*a[:2])
            out = (a[0] + b[0] - 2 * inner[0], 0, a[1] + b[1] - 2 * inner[1])
            m.face(mat, [(a[0], low, a[1]), (b[0], low, b[1]), (b[0], b[2], b[1]), (a[0], a[2], a[1])], out)


def fence_off(m, line, half, y0, y1, closed=False):
    """Solids along a line of points."""
    for a, b in zip(line, line[1:] + (line[:1] if closed else [])):
        m.solid(a[:2], b[:2], half, y0, y1)


def text(m, mat, f, words, s, y, size, o, thick=.16):
    """Block letters from `s` rightwards on the frame `f`; size: height of a letter."""
    cell = size / 4
    w = thick * size / 2
    for sign in words:
        for path in STROKES.get(sign, '').split('|'):
            pts = [(s + int(path[k]) * cell * .95, y + int(path[k + 1]) * cell) for k in range(0, len(path) - 1, 2)]
            for (s0, y0), (s1, y1) in zip(pts, pts[1:]):
                long = math.hypot(s1 - s0, y1 - y0) or 1
                ds, dy = ((s1 - s0) / long * w, (y1 - y0) / long * w) if (s0, y0) != (s1, y1) else (w, 0)
                m.face(mat, [f.p(a, b, o) for a, b in ((s0 - ds - dy, y0 - dy + ds), (s0 - ds + dy, y0 - dy - ds),
                                                       (s1 + ds + dy, y1 + dy - ds), (s1 + ds - dy, y1 + dy + ds))], f.out)
        s += cell * (2.75 if sign in STROKES and sign not in '.!' else 1.9)
    return s


def curl(m, at, s, y, r):
    """A flat ring of wrought iron, seen from both sides; at(s, y) lies in the plane of the grille."""
    ends = [(math.cos(math.pi * k / 4), math.sin(math.pi * k / 4)) for k in range(9)]
    p, q = at(0, 0), at(1, 0)
    n = (-(q[2] - p[2]), 0, q[0] - p[0])
    for (c0, s0), (c1, s1) in zip(ends, ends[1:]):
        pts = [at(s + c * k, y + v * k) for c, v, k in ((c0, s0, r), (c1, s1, r), (c1, s1, r - .014), (c0, s0, r - .014))]
        for sign in (1, -1):
            m.face(IRON, pts, tuple(sign * k for k in n))


def grille(m, a, d, width, y, bars=9):
    """Wrought iron between a and a + d * width: bars that rise towards the middle, three rails, rows of curls."""
    at = lambda s, h: (a[0] + d[0] * s, y + h, a[1] + d[1] * s)
    if not m.full:                                       # rails and a few bars, so that the bay does not look empty from afar
        for h in (.22, 1.72):
            m.beam(IRON, at(0, h), at(width, h), .035)
        for k in range(5):
            m.beam(IRON, at(.02 + (width - .04) * k / 4, .06), at(.02 + (width - .04) * k / 4, 1.95), .035)
        return
    gap = width / bars
    for h in (.22, .45, 1.72):
        m.beam(IRON, at(0, h), at(width, h), .026)
    for k in range(bars + 1):
        rise = 1.86 + .2 * math.sin(math.pi * k / bars)
        m.beam(IRON, at(min(max(k * gap, .012), width - .012), .06), at(min(max(k * gap, .012), width - .012), rise), .02)
        if k < bars:
            for h in (.54, .74, 1.0, 1.2, 1.46, 1.63):
                curl(m, at, (k + .5) * gap, h, gap * .46)
            curl(m, at, (k + .5) * gap, 1.8 + .19 * math.sin(math.pi * (k + .5) / bars), gap * .36)


def stone(m, c, y, r, h, turn):
    """A rough block of limestone."""
    ring(m, STONES, c, [(r * .9, y - .15), (r, y + h * .4), (r * .75, y + h * .85), (.02, y + h)], 5, turn=turn, smooth=False)


def rockery(m, c, radius, grade):
    """The round bed ringed with stones: a yucca in the middle, grey-green and violet plants."""
    count = 15 if m.full else 6
    for k in range(count):
        a = 2 * math.pi * k / count
        r = radius * (.96 + .07 * math.cos(5 * a))
        p = (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r)
        stone(m, p, grade(*p), (.27 + .06 * (k * .618 % 1)) * (15 / count) ** .8, .24 + .12 * (k * .382 % 1), k * 1.3)
    edge = [(c[0] + math.cos(math.pi * k / 5) * radius, c[1] + math.sin(math.pi * k / 5) * radius) for k in range(10)]
    lay(m, 'plain__5a5040', edge, grade, .12)
    if not m.full:
        return
    sprout(m, 'plain__8fa386', c, grade(*c) + .1, .5, .62, 16)
    for k in range(26):
        r, a = radius * (.36 + .46 * (k * .618 % 1)), 2.4 * k
        p = (c[0] + math.cos(a) * r, c[1] + math.sin(a) * r)
        sprout(m, ('plain__7d8f74', 'plain__7a62a6', 'plain__6f8a55')[k % 3], p, grade(*p) + .1, .17, .24, 6, a)


def glasshouse(m, grade, ring_, ridge):
    """Low walls and a gable roof of glass painted white, its ridge 2 m over the ground of its upper side."""
    long = sorted((Frame(a, b) for a, b in zip(ring_, ring_[1:] + ring_[:1])), key=lambda f: -f.length)
    eave = ridge - 1.15
    low = min(grade(*p) for p in ring_) - .8
    ends = [f.c for f in long[2:]]
    for a, b in zip(ring_, ring_[1:] + ring_[:1]):
        m.panel('plaster_worn__c9c5b8', a, b, low, eave)
        m.solid(a, b, .15, low, ridge)
    for f in long[2:]:
        c = min(ends, key=lambda e: math.dist(e, f.c))
        m.face('plain__d5dad8', [f.p(-f.length / 2, eave), f.p(f.length / 2, eave), (c[0], ridge, c[1])], f.out)
    for f in long[:2]:
        a, b = sorted(ends, key=lambda e: (e[0] - f.c[0]) * f.d[0] + (e[1] - f.c[1]) * f.d[1])
        slope = lambda s, t, o=0.0: tuple(p + (q - p) * t + k * o for p, q, k in zip(
            f.p(s * f.length, eave), (a[0] + (b[0] - a[0]) * (s + .5), ridge, a[1] + (b[1] - a[1]) * (s + .5)), (0, 1, 0)))
        for s in (-.5, -.25, 0, .25):
            m.face('plain__dfe4e2', [slope(s, 0), slope(s + .25, 0), slope(s + .25, 1), slope(s, 1)], (f.out[0], 1, f.out[2]))
        for k in range(24 if m.full else 0):
            m.beam('metal_painted__b4bab6', slope(-.5 + k / 23, .01, .02), slope(-.5 + k / 23, .99, .02), .035)
        for t in (.01, .34, .67, .99) if m.full else ():
            m.beam('metal_painted__b4bab6', slope(-.5, t, .02), slope(.5, t, .02), .03)


def gate(m, grade):
    """The street gate: three bays under one lintel, an open leaf in the middle one, on the mapped footway."""
    c, d = (640.8, 664.95), (.158, -.987)                # to the right of one who comes from the street
    f = Frame((c[0] - d[0], c[1] - d[1]), (c[0] + d[0], c[1] + d[1]))
    y, half, pier, side = max(grade(*f.at(s)) for s in (-.8, .8)) + .1, .74, .43, 1.6
    out = half + pier + side + pier
    low = min(grade(*f.at(s)) for s in (-out, out)) - .8
    for s in (half, half + pier + side):
        for a in (s, -s - pier):
            f.block(m, WHITE, a, a + pier, low, y + 2.3, -.215, .215)
            m.solid(f.at(a), f.at(a + pier), .22, low, y + 2.7)
    f.block(m, WHITE, -out, out, y + 2.3, y + 2.58, -.215, .215)
    f.block(m, 'plaster_worn__6b4a40', -out - .05, out + .05, y + 2.58, y + 2.7, -.27, .27)
    f.block(m, 'floor_stone_plinth__b9b4a8', -half, half, low, y, -.215, .215)
    for s in (half + pier, -half - pier - side):
        f.block(m, WHITE, s, s + side, low, y + .08, -.16, .16)
        m.solid(f.at(s), f.at(s + side), .12, low, y + 2.0)
        grille(m, f.at(s), f.d, side, y + .04, 10)
    f.block(m, IRON, -half + .02, -half + .06, y, y + 1.6, -.12, -.08)
    t = math.radians(80)                                 # one leaf, swung into the garden
    leaf = tuple(-f.d[k] * math.cos(t) - f.n[k] * math.sin(t) for k in (0, 1))
    grille(m, f.at(half - .03, -.2), leaf, 1.38, y, 9)


def arch(m, a, b, y, mat):
    """The rusty arch: two rods bent over quarter-round shoulders to a level lattice; a, b: its feet (x, z)."""
    f = Frame(a, b)
    half, r, top = f.length / 2, .8, 2.65
    bend = [(math.cos(math.pi * k / 10), math.sin(math.pi * k / 10)) for k in range(6)]
    left = [(-half + r - r * c, top - r + r * s) for c, s in bend]
    flat = [(-half + r + (2 * half - 2 * r) * k / 5, top) for k in range(1, 5)]
    line = left + flat + [(-s, h) for s, h in reversed(left)]
    rods = (-.18, .18) if m.full else (0,)
    for o in rods:
        path = [(-half, -.4)] + line + [(half, -.4)]
        for p, q in zip(path, path[1:]):
            m.beam(mat, f.p(p[0], y + p[1], o), f.p(q[0], y + q[1], o), .035)
    for s in (-half, half):
        m.solid(f.at(s, -.2), f.at(s, .2), .05, y - .5, y + 2)
    if not m.full:
        return
    for s, h in line + [(s, h) for s in (-half, half) for h in (.4, .85, 1.3)]:
        m.beam(mat, f.p(s, y + h, -.18), f.p(s, y + h, .18), .025)
    for k, (p, q) in enumerate(zip(line, line[1:])):
        o = .17 if k % 2 else -.17
        m.beam(mat, f.p(p[0], y + p[1], o), f.p(q[0], y + q[1], -o), .018)
