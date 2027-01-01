"""Pieces of Memory Square: posts with ball lamps, sloping balustrades, the sunburst fountain, the stele."""
import math

from sight_kit import DOWN, UP, Frame, circle, ring

GREY, BLOCKS, WHITE = 'plaster_worn__8b8f98', 'stone_plinth__80858f', 'plaster_worn__eeece6'
LAMP, GOLD, BOWL = 'plain__f6f4ee', 'metal_painted__c39a3c', 'stone_plinth__8f8f92'
STELE, GRANITE, SLAB = 'plaster_worn__dfdace', 'stone_plinth__5b3b35', 'plain__1c1d20'
WREATHS = ('plain__c23a35', 'plain__e9e2d6', 'plain__b0468f', 'plain__e08a3c')
PAVED = .085                                     # paving over the ground: the mapped paths lie at 5 and 6 cm
UNIT = ((1, 0, 0), (0, 1, 0), (0, 0, 1))


def egg(m, mat, c, radii, axes=UNIT, sides=8, rows=5):
    """A smooth ellipsoid."""
    if not m.full:
        sides, rows = 5, 3
    along = lambda v: tuple(sum(v[i] * axes[i][k] for i in range(3)) for k in range(3))

    def spot(row, k):
        tilt, turn = math.pi * (row / rows - .5), 2 * math.pi * k / sides
        v = (math.cos(tilt) * math.cos(turn), math.sin(tilt), math.cos(tilt) * math.sin(turn))
        p = along([a * r for a, r in zip(v, radii)])
        return tuple(a + b for a, b in zip(c, p)), along([a / r * min(radii) for a, r in zip(v, radii)])
    for row in range(rows):
        for k in range(sides):
            at = [(row, k), (row, k + 1), (row + 1, k + 1), (row + 1, k)]
            at = at[1:] if row == 0 else at[:3] if row == rows - 1 else at
            pts, normals = zip(*(spot(*q) for q in at))
            size = [math.sqrt(sum(v * v for v in n)) for n in normals]
            normals = [tuple(v / s for v in n) for n, s in zip(normals, size)]
            m.face(mat, list(pts), tuple(sum(n[i] for n in normals) for i in range(3)), normals=normals)


def tube(m, mat, rows, sides=6):
    """A limb through [(x, y, z, radius), ...] with rounded ends left open inside other bodies."""
    sides = sides if m.full else 4
    loops = []
    for k, row in enumerate(rows):
        a, b = rows[max(k - 1, 0)], rows[min(k + 1, len(rows) - 1)]
        d = [b[i] - a[i] for i in range(3)]
        n = math.sqrt(sum(v * v for v in d))
        d = [v / n for v in d]
        side = (-d[2], 0, d[0]) if math.hypot(d[0], d[2]) > .05 else (1, 0, 0)
        n = math.sqrt(sum(v * v for v in side))
        side = [v / n for v in side]
        up = (side[1] * d[2] - side[2] * d[1], side[2] * d[0] - side[0] * d[2], side[0] * d[1] - side[1] * d[0])
        turn = [2 * math.pi * j / sides for j in range(sides)]
        out = [tuple(side[i] * math.cos(t) + up[i] * math.sin(t) for i in range(3)) for t in turn]
        loops.append([(tuple(row[i] + o[i] * row[3] for i in range(3)), o) for o in out])
    for low, high in zip(loops, loops[1:]):
        for j in range(sides):
            four = [low[j], low[(j + 1) % sides], high[(j + 1) % sides], high[j]]
            m.face(mat, [p for p, _ in four], tuple(sum(o[i] for _, o in four) for i in range(3)), normals=[o for _, o in four])
    for loop, row, near in ((loops[0], rows[0], rows[1]), (loops[-1], rows[-1], rows[-2])):
        m.face(mat, [p for p, _ in loop], tuple(row[i] - near[i] for i in range(3)))


def drawn(grade, x, z):
    """Height of the terrain as its triangles are drawn: each cell is cut from corner to corner (terrain_tin.py)."""
    g = grade.g
    i, j = (x - g['x0']) // g['step'], (z - g['z0']) // g['step']
    a, b = (x - g['x0']) / g['step'] - i, (z - g['z0']) / g['step'] - j
    at = lambda p, q: grade(g['x0'] + (i + p) * g['step'], g['z0'] + (j + q) * g['step'])
    side = at(1, 0) if a > b else at(0, 1)
    return at(0, 0) + (side - at(0, 0)) * max(a, b) + (at(1, 1) - side) * min(a, b)


def halves(ring, far):
    """A convex (x, z) polygon cut in two where far(p) changes its sign."""
    out = [], []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        u, v = far(p), far(q)
        for part, sign in zip(out, (1, -1)):
            if u * sign >= 0:
                part.append(p)
            if u * v < 0:
                part.append(tuple(a + (b - a) * u / (u - v) for a, b in zip(p, q)))
    return [part for part in out if len(part) > 2]


def draped(m, mat, grade, cells, lift=PAVED):
    """Paving on the ground: convex (x, z) polygons cut along the triangles of the terrain, so that none sinks in."""
    x0, z0, step = (grade.g[k] for k in ('x0', 'z0', 'step'))
    for cell in cells:
        pieces = [cell]
        for along in (lambda p: (p[0] - x0) / step, lambda p: (p[1] - z0) / step, lambda p: (p[0] - x0 - p[1] + z0) / step):
            span = [along(p) for p in cell]
            for k in range(math.ceil(min(span)), math.floor(max(span)) + 1):
                pieces = [part for piece in pieces for part in halves(piece, lambda p: along(p) - k)]
        for piece in pieces:
            m.face(mat, [(x, drawn(grade, x, z) + lift, z) for x, z in piece], UP)


def wedge(m, mat, a, b, low, high, half):
    """A straight wall from (x, z) a to b; `low` and `high` are its heights at the two ends."""
    f = Frame(a, b)
    h = f.length / 2
    for o in (half, -half):
        m.face(mat, [f.p(-h, low[0], o), f.p(h, low[1], o), f.p(h, high[1], o), f.p(-h, high[0], o)],
               (f.n[0] * o, 0, f.n[1] * o))
    for ys, out in ((high, UP), (low, DOWN)):
        m.face(mat, [f.p(-h, ys[0], -half), f.p(h, ys[1], -half), f.p(h, ys[1], half), f.p(-h, ys[0], half)], out)
    for s, k in ((-h, 0), (h, 1)):
        m.face(mat, [f.p(s, low[k], -half), f.p(s, low[k], half), f.p(s, high[k], half), f.p(s, high[k], -half)],
               (f.d[0] * s, 0, f.d[1] * s))


def post(m, c, along, y, foot, height=1.25, lamp=True):
    """A square pier with a slab and a white ball on it; y: the floor beside it."""
    top = y + height
    m.box(GREY, c, along, .25, .25, foot, top)
    m.box(GREY, c, along, .3, .3, top, top + .08, bottom=True)
    if lamp:
        egg(m, LAMP, (c[0], top + .25, c[1]), (.2, .2, .2), sides=10, rows=6)


def rail(m, a, b, ya, yb, foot):
    """A balustrade from post to post, level or along a flight: a solid curb down to `foot` (one height or one
    for each end), square bars, a flat rail."""
    f = Frame(a, b)
    a, b = f.at(-f.length / 2 + .24), f.at(f.length / 2 - .24)
    f = Frame(a, b)
    slope = (yb - ya) / (f.length + .48)
    ya, yb = ya + slope * .24, yb - slope * .24
    under = foot if isinstance(foot, tuple) else (foot, foot)
    wedge(m, GREY, a, b, under, (ya + .3, yb + .3), .15)
    wedge(m, GREY, a, b, (ya + .84, yb + .84), (ya + .98, yb + .98), .17)
    if not m.full:
        wedge(m, GREY, a, b, (ya + .3, yb + .3), (ya + .84, yb + .84), .04)
    count = max(1, round(f.length / .27)) if m.full else 0
    for k in range(count):
        s = f.length * ((k + .5) / count - .5)
        y = (ya + yb) / 2 + slope * s
        m.box(GREY, f.at(s), f.d, .06, .08, y + .3 - abs(slope) * .06, y + .84 + abs(slope) * .06)
    m.solid(a, b, .2, min(under), max(ya, yb) + 1.1)


def burst(m, f, y, foot):
    """The sunburst fountain: a grey block, nine white rays round an arch with a gilded mask, a bowl on a foot."""
    base = y + .72
    f.block(m, BLOCKS, -1.45, 1.45, foot, base, -.85, 0)
    f.block(m, BLOCKS, -1.32, 1.32, base, base + .36, -.72, -.14)
    f.block(m, BLOCKS, -1.13, 1.13, base + .36, base + .8, -.72, -.14)
    f.block(m, BLOCKS, -.93, .93, base + .8, base + 1.12, -.72, -.14)
    at = lambda angle, r: (r * math.cos(angle), base + r * math.sin(angle))
    slab = lambda *line: f.shape(m, WHITE, list(line), -.04, .72)
    slab((-.99, base + .92), (-.22, base + .92), (-.22, base + 1.17), (-.99, base + 1.17))
    slab((.99, base + 1.17), (.22, base + 1.17), (.22, base + .92), (.99, base + .92))
    slab((-.11, base + .5), (.11, base + .5), (.21, base + 1.2), (-.21, base + 1.2))
    for k in (-1, 1):
        x = lambda s, h: (s * k, base + h)
        slab(x(.6, .02), x(1.36, .02), x(1.36, .24), x(.8, .24), x(.53, .13))
        slab(x(.49, .3), x(.86, .44), x(1.15, .44), x(1.15, .67), x(.8, .67), x(.41, .42))
        slab(x(.22, .53), x(.33, .47), x(.63, .915), x(.33, .915))
    steps = 12 if m.full else 6
    for k in range(steps):
        t0, t1 = math.pi * k / steps, math.pi * (k + 1) / steps
        f.shape(m, WHITE, [at(t0, .39), at(t0, .56), at(t1, .56), at(t1, .39)], .02, .3)
    f.shape(m, 'plaster_worn__6f737b', [at(math.pi * k / 8, .4) for k in range(9)], -.12)
    axes = ((f.d[0], 0, f.d[1]), (0, 1, 0), f.out)
    egg(m, GOLD, f.p(0, base + .2, -.08), (.15, .17, .12), axes)
    if m.full:
        egg(m, GOLD, f.p(0, base + .15, .03), (.06, .05, .06), axes, 6, 4)
        for k in range(7):
            s, h = at(math.pi * k / 6, .16)
            egg(m, GOLD, f.p(s, h + .18, -.09), (.05, .05, .05), axes, 5, 3)
    c = f.at(0, .3)
    m.box(BOWL, c, f.d, .22, .22, foot, y + .4)
    ring(m, BOWL, c, [(.2, y + .4), (.33, y + .47), (.33, y + .53), (.24, y + .57), (.36, y + .66), (.4, y + .74)], 12)
    m.lid(BOWL, circle(c, .4, 12), y + .74)
    m.lid('water__4f7f86', circle(c, .33, 12), y + .76)


def arched(half, low, top):
    """Outline of a slab with a round head."""
    return [(-half, low), (half, low)] + [(half * math.cos(math.pi * k / 8), top - half + half * math.sin(math.pi * k / 8))
                                          for k in range(9)]


def stele(m, f, y):
    """A tall shaft of pale stone with a round head, hooded mourners in relief one over another, a wing with
    faces on its left, a cross beam with a fallen youth across it, on a polished red block."""
    mourners(m, f, y)
    f.block(m, GRANITE, -.52, .52, y - 1.2, y + .68, -.92, .1)
    f.block(m, STELE, -.44, .44, y + .68, y + 1.2, -.84, .03)
    f.block(m, STELE, -1.05, .95, y + 1.2, y + 1.52, -.62, .42)
    move = lambda line, s: [(p + s, y + h) for p, h in line]
    f.shape(m, STELE, move(arched(.4, 1.52, 6.8), 0), 0, .8)
    f.shape(m, STELE, move(arched(.3, 1.52, 5.2), -.45), -.1, .5)
    f.shape(m, STELE, move(arched(.3, 4.05, 4.5), -.56), .02, .4)
    f.shape(m, STELE, move([(-.66, 2.4), (-.3, 1.9), (-.3, 4.2), (-.62, 4.1)], 0), .04, .4)
    f.block(m, STELE, .4, .46, y + 5.45, y + 6.3, -.42, -.28)
    f.block(m, STELE, .4, .45, y + 5.82, y + 5.94, -.58, -.12)
    fallen(m, f, y)


def mourners(m, f, y):
    """Hoods, faces and long folds of the front."""
    axes = ((f.d[0], 0, f.d[1]), (0, 1, 0), f.out)
    face = lambda s, h, o, r=.13: egg(m, STELE, f.p(s, y + h, o), (r * .8, r * 1.2, r), axes)

    def hood(s, low, top, half, o, thick=.045):
        """An arch over a face, its sides falling as folds."""
        line = [(half, low)] + [(half * math.cos(math.pi * k / 8), top - half + half * math.sin(math.pi * k / 8))
                                for k in range(9)] + [(-half, low)]
        tube(m, STELE, [(*f.p(s + p, y + h, o), thick) for p, h in line], 6)
    for s, low, top, half, o in ((-.14, 1.55, 5.85, .2, .05), (-.24, 1.55, 4.82, .17, .1), (-.02, 1.75, 4.32, .23, .17)):
        f.shape(m, STELE, [(s + p, y + h) for p, h in arched(half, low, top)], o, o + .02)
    if not m.full:
        return
    hood(0, 1.6, 6.77, .36, .02, .05)
    for s, low, top, half, o, h in ((-.17, 6.0, 6.52, .17, .03, 6.2), (.17, 6.0, 6.5, .13, .03, 6.12),
                                    (-.14, 3.5, 5.85, .2, .07, 5.5), (-.24, 3.2, 4.82, .17, .12, 4.5),
                                    (-.02, 2.4, 4.32, .23, .19, 4.02), (-.5, 4.5, 5.12, .17, -.08, 4.88)):
        hood(s, low, top, half, o)
        face(s, h, o + .04)
    for s, h, o in ((-.36, 4.98, .02), (-.44, 4.62, .02), (-.52, 4.22, .06), (-.56, 3.92, .08), (-.52, 3.68, .1)):
        face(s, h, o)
    for s, low, high, o, r in ((.3, 2.0, 5.9, .02, .035), (.24, 2.1, 4.9, .03, .03), (.09, 1.9, 3.3, .19, .05),
                               (-.1, 1.85, 3.3, .19, .05), (-.36, 1.8, 3.6, .1, .05), (-.52, 2.3, 3.6, .06, .05)):
        tube(m, STELE, [(*f.p(s, y + low, o), r), (*f.p(s, y + high, o), r * .7)], 6)
    for side in (-1, 1):
        tube(m, STELE, [(*f.p(-.02 + side * .2, y + 3.72, .2), .07), (*f.p(-.02 + side * .13, y + 3.4, .27), .06),
                        (*f.p(-.02 + side * .02, y + 3.6, .29), .04)])


def fallen(m, f, y):
    """The youth lies head down to the right, feet raised on the left, one arm hanging over the beam."""
    line = lambda *rows, sides=8: tube(m, STELE, [(*f.p(s, y + h, o), r) for s, h, o, r in rows], sides)
    line((-.98, 2.68, .16, .06), (-.72, 2.34, .3, .09), (-.6, 2.15, .36, .11), (-.3, 1.92, .36, .15), (-.1, 1.84, .34, .17))
    line((-.84, 2.74, .06, .05), (-.56, 2.42, .14, .09), (-.4, 2.22, .2, .1), (-.1, 1.95, .24, .15))
    line((-.2, 1.88, .3, .18), (.05, 1.78, .32, .18), (.3, 1.7, .32, .23), (.5, 1.72, .3, .19), (.66, 1.74, .3, .08), sides=10)
    line((.48, 1.66, .44, .09), (.42, 1.4, .52, .07), (.5, 1.14, .5, .05), (.56, .98, .48, .04))
    line((.5, 1.8, .16, .08), (.72, 1.6, .1, .07), (.95, 1.56, .16, .04))
    axes = ((f.d[0], 0, f.d[1]), (0, 1, 0), f.out)
    egg(m, STELE, f.p(.8, y + 1.72, .32), (.17, .13, .13), axes, 9, 6)


def wreaths(m, f, y):
    """A black slab without a word leans on the block; low wreaths of paper flowers stand round it."""
    a, b = f.p(0, y, .62), f.p(0, y + .82, .2)
    m.beam(SLAB, a, b, .55, .05)
    for n, (s, o, r) in enumerate(((-.72, .42, .34), (.72, .42, .36), (-1.0, -.1, .3), (1.0, -.15, .3))):
        lean = lambda t, q: f.p(s + math.cos(t) * q, y + r + .04 + math.sin(t) * q * 1.1, o - math.sin(t) * .12)
        turn = [2 * math.pi * k / 9 for k in range(10)]
        tube(m, 'plain__2f4630', [(*lean(t, r), .07) for t in turn], 5)
        for k in range(12 if m.full else 0):
            t = 2 * math.pi * k / 12
            p = lean(t, r + (.03 if k % 2 else -.03))
            c = (p[0] + f.n[0] * .06, p[1], p[2] + f.n[1] * .06)
            egg(m, WREATHS[(n + k // 3) % 4], c, (.055, .055, .045), sides=5, rows=3)
        for t in (-1.1, -2.04):
            m.beam(SLAB, f.p(s + math.cos(t) * r, y - .05, o), lean(t, r), .03)
