"""Relief and mouldings of the mansion on Shevchenka street 17: leaves, garlands, scrolls, twisted columns, balusters.

A wall is a rolle_house_parts.Wall: `s` metres from its left end, heights over the common zero, `o` metres outwards.
"""
import math

import rolle_house_parts
from sight_kit import DOWN, UP, lathe

WHITE, SHADE, PLINTH = 'plaster_worn__e8e7e3', 'plaster_worn__d5d3cd', 'stone_plinth__9ba0a9'
CREAM, RELIEF = 'plaster_worn__dcd6c8', 'plaster_worn__e3dfd4'
TIN, WOOD, RED, PIPE = 'roof_tin__7b858d', 'wood_planks__573629', 'wood_planks__6f3526', 'metal_painted__4b2f2d'
GLASS, IRON, GREY = 'glass__39434a', 'metal_painted__1d2126', 'stone_plinth__8b8a85'
URN, ASPHALT = 'stone_plinth__aaa9a4', '__8b8a86'
# The side view (metres out, height) of a rolled bracket under the eaves, as shares of its depth and height.
ROLL = ((0, 0), (.26, 0), (.36, .14), (.32, .36), (.52, .44), (.86, .4), (1, .56), (.92, .76), (1, .8), (1, 1), (0, 1))


class Wall(rolle_house_parts.Wall):
    """The same wall; a block that begins inside of it is drawn without its hidden back."""

    def block(self, m, mat, s0, s1, y0, y1, o0, o1, sunk=None):
        if not m.full or not (o0 == -.05 if sunk is None else sunk):
            super().block(m, mat, s0, s1, y0, y1, o0, o1)
            return
        d, n = self.f.d, self.f.out
        m.face(mat, [self.p(s0, y0, o1), self.p(s1, y0, o1), self.p(s1, y1, o1), self.p(s0, y1, o1)], n)
        for y, out in ((y0, DOWN), (y1, UP)):
            m.face(mat, [self.p(s0, y, o0), self.p(s1, y, o0), self.p(s1, y, o1), self.p(s0, y, o1)], out)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [self.p(s, y0, o0), self.p(s, y0, o1), self.p(s, y1, o1), self.p(s, y1, o0)],
                   (d[0] * sign, 0, d[1] * sign))


def panel(m, f, mat, s0, s1, y0, y1, holes=(), o=0.0):
    """A plastered face `o` metres before the line of the wall."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes)


def run(m, f, mat, s0, s1, profile, o=0.0):
    """A moulding [(metres out, height), ...] along a piece of the wall, its ends closed."""
    n, d = f.f.out, f.f.d
    for (a, y0), (b, y1) in zip(profile, profile[1:]):
        m.face(mat, [f.p(s0, y0, o + a), f.p(s1, y0, o + a), f.p(s1, y1, o + b), f.p(s0, y1, o + b)],
               (n[0] * (y1 - y0), a - b, n[2] * (y1 - y0)))
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [f.p(s, y0, o), f.p(s, y0, o + a), f.p(s, y1, o + b), f.p(s, y1, o)], (d[0] * sign, 0, d[1] * sign))


def ribbon(m, f, mat, inner, outer, o, deep, ends=False):
    """A band between two curves of equal length, `deep` metres thick: archivolts, arched hoods. `ends`: cut ends to be seen."""
    d, n = f.f.d, f.f.out
    for p, q, r in ((inner[0], outer[0], inner[1]), (inner[-1], outer[-1], inner[-2])) if ends else ():
        m.face(mat, [f.p(*p, o), f.p(*q, o), f.p(*q, o - deep), f.p(*p, o - deep)],
               (d[0] * (p[0] - r[0]), p[1] - r[1], d[1] * (p[0] - r[0])))
    for a, b, c, e in zip(inner, outer, outer[1:], inner[1:]):
        m.face(mat, [f.p(*q, o) for q in (a, b, c, e)], n)
        for p, q, other in ((b, c, a), (a, e, b)):
            side = ((p[0] + q[0]) / 2 - other[0], (p[1] + q[1]) / 2 - other[1])
            normal = (q[1] - p[1], p[0] - q[0])
            if normal[0] * side[0] + normal[1] * side[1] < 0:
                normal = (-normal[0], -normal[1])
            m.face(mat, [f.p(*p, o), f.p(*q, o), f.p(*q, o - deep), f.p(*p, o - deep)],
                   (d[0] * normal[0], normal[1], d[1] * normal[0]))


def arc(s, y, wide, high, start=0.0, turn=180.0, steps=12):
    """Points of an ellipse; 0 degrees is right, 90 is up."""
    angles = [math.radians(start + turn * k / steps) for k in range(steps + 1)]
    return [(s + wide * math.cos(q), y + high * math.sin(q)) for q in angles]


def wire(m, f, mat, points, o, wide, flat=False):
    """Bent iron or a scroll of plaster: a three-sided rod through [(s, y), ...]; `flat`: a strip seen from both sides,
    or only from the front when it is 'front'."""
    d, n = f.f.d, f.f.out
    for (s0, y0), (s1, y1) in zip(points, points[1:]):
        long = math.dist((s0, y0), (s1, y1)) or 1
        u, v = -(y1 - y0) / long * wide / 2, (s1 - s0) / long * wide / 2
        if flat:
            strip = [f.p(s0 + u, y0 + v, o), f.p(s1 + u, y1 + v, o), f.p(s1 - u, y1 - v, o), f.p(s0 - u, y0 - v, o)]
            m.face(mat, strip, n)
            if flat != 'front':
                m.face(mat, strip, tuple(-k for k in n))
            continue
        rim = [(u, v, -wide / 3), (-u, -v, -wide / 3), (0, 0, wide * .6)]
        for (a, b, c), (e, g, h) in zip(rim, rim[1:] + rim[:1]):
            x, y, z = a + e, b + g, c + h
            m.face(mat, [f.p(s0 + a, y0 + b, o + c), f.p(s1 + a, y1 + b, o + c), f.p(s1 + e, y1 + g, o + h),
                         f.p(s0 + e, y0 + g, o + h)],
                   (d[0] * x + n[0] * z, y, d[1] * x + n[2] * z))


def bracket(m, f, s, wide, y0, y1, out, mat=WHITE):
    """A bracket with a roll in front and a small one at its foot."""
    run(m, f, mat, s - wide / 2, s + wide / 2, [(out * a, y0 + (y1 - y0) * b) for a, b in ROLL])


def rail(m, f, mat, s0, s1, y0, y1, o0, o1):
    """A lath between two neighbours: its front and its long sides, without the hidden back and ends."""
    d, n, upright = f.f.d, f.f.out, y1 - y0 > s1 - s0
    m.face(mat, [f.p(s0, y0, o1), f.p(s1, y0, o1), f.p(s1, y1, o1), f.p(s0, y1, o1)], n)
    for k in (0, 1):
        p, q = (((s0, s1)[k], y0), ((s0, s1)[k], y1)) if upright else ((s0, (y0, y1)[k]), (s1, (y0, y1)[k]))
        m.face(mat, [f.p(*p, o0), f.p(*q, o0), f.p(*q, o1), f.p(*p, o1)],
               (d[0] * (2 * k - 1), 0, d[1] * (2 * k - 1)) if upright else (0, 2 * k - 1, 0))


def leaf(m, f, s, y, angle, length, wide, o, mat=RELIEF, rise=.05):
    """A leaf of plaster that starts at (s, y), folded along its middle; `angle` in degrees, 90 is up."""
    c, z = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    at = lambda u, v: (s + c * u - z * v, y + z * u + c * v)
    root, tip, ridge = f.p(*at(0, 0), o), f.p(*at(length, 0), o + rise * .4), f.p(*at(length * .45, 0), o + rise)
    n = f.f.out
    for side in (-1, 1):
        edge = f.p(*at(length * .45, side * wide / 2), o)
        m.face(mat, [root, edge, ridge], n)
        m.face(mat, [edge, tip, ridge], n)


def plume(m, f, points, wide, o, mat=RELIEF, rise=.09):
    """A long feathery leaf along a curve [(s, y), ...], broad in its first half, folded along its middle."""
    n, rows = f.f.out, []
    for i, (s, y) in enumerate(points):
        a, b = points[max(i - 1, 0)], points[min(i + 1, len(points) - 1)]
        long, t = math.dist(a, b), i / (len(points) - 1)
        half = wide / 2 * (.35 + 1.3 * t if t < .5 else 2 * (1 - t))
        u, v = -(b[1] - a[1]) / long * half, (b[0] - a[0]) / long * half
        rows.append((f.p(s + u, y + v, o), f.p(s, y, o + rise * (1 - .5 * t)), f.p(s - u, y - v, o)))
    for low, high in zip(rows, rows[1:]):
        for k in (0, 1):
            m.face(mat, [low[k], low[k + 1], high[k + 1], high[k]], n)


def stem(m, f, points, o, wide=.03, mat=RELIEF):
    """A flat stalk or scroll through points of the wall."""
    wire(m, f, mat, points, o, wide)


def spiral(s, y, r, side, start, turns=1.3, steps=10):
    """A scroll that begins on its rim and winds inwards."""
    return [(s + side * r * (1 - .75 * k / steps) * math.cos(math.radians(start + 360 * turns * k / steps)),
             y + r * (1 - .75 * k / steps) * math.sin(math.radians(start + 360 * turns * k / steps))) for k in range(steps + 1)]


def dome(m, f, mat, s, y, wide, high, o, rise, sides=10):
    """A bulging oval: a boss, a cartouche, a face."""
    rows = [(1, 0), (.8, .6), (.45, .92)]
    ring = [[f.p(s + wide * r * math.cos(2 * math.pi * k / sides), y + high * r * math.sin(2 * math.pi * k / sides), o + rise * h)
             for k in range(sides)] for r, h in rows]
    d, n = f.f.d, f.f.out
    for low, top in zip(ring, ring[1:]):
        for k in range(sides):
            q, a = (k + 1) % sides, 2 * math.pi * (k + .5) / sides
            m.face(mat, [low[k], low[q], top[q], top[k]], (n[0] + d[0] * math.cos(a), math.sin(a), n[2] + d[1] * math.cos(a)))
    m.face(mat, ring[-1], n)


def garland(m, f, s, top, low, o):
    """A hanging bunch of leaves, flowers and fruit under a bow, half a metre wide."""
    for side in (-1, 1):
        for angle, long in ((38, .25), (0, .27), (-40, .24)):
            leaf(m, f, s, top - .1, 90 - side * (90 - angle), long, .15, o)
    count = 7
    for k in range(count):
        y = top - .32 - (top - low - .58) * k / (count - 1)
        size = (.17, .24, .3, .24, .29, .2, .14)[k]
        for side in (-1, 1):
            leaf(m, f, s + side * .02, y + .06, -90 + side * 72, size, .15, o)
            leaf(m, f, s, y, -90 + side * 30, size, .14, o + .015)
    for y, r in ((top - .1, .07), (top - .55, .085), (top - 1.0, .08)):
        dome(m, f, RELIEF, s, y, r, r, o, .08, 6)
    leaf(m, f, s, low + .24, -90, .24, .1, o)


def branch(m, f, c, side, spring, r, o):
    """A laurel twig that fills the corner over the big arch: up beside it, then inwards, with shoots into the corner."""
    twigs = [[(2.16, .5), (2.05, .95), (1.92, 1.3), (1.69, 1.63), (1.38, 1.89), (1.02, 2.03), (.78, 2.08)],
             [(2.05, .95), (2.17, 1.25)], [(1.92, 1.3), (2.06, 1.62), (2.13, 1.9)], [(1.69, 1.63), (1.82, 1.86), (1.88, 2.03)],
             [(1.38, 1.89), (1.52, 2.06)]]
    for n, twig in enumerate(twigs):
        path = [(c + side * a, spring + b) for a, b in twig]
        stem(m, f, path, o, .035 if n == 0 else .025)
        for k, ((s0, y0), (s1, y1)) in enumerate(zip(path, path[1:])):
            way = math.degrees(math.atan2(y1 - y0, s1 - s0))
            for t in (.2, .7):
                for turn in (-44, 40):
                    short = n == 0 and turn * side > 0       # the leaves on the side of the arch
                    leaf(m, f, s0 + (s1 - s0) * t, y0 + (y1 - y0) * t, way + turn, .17 if short else .23, .105, o)
        leaf(m, f, *path[-1], way, .2, .1, o)


def twisted(m, f, s, o, y0, y1, r, front=False):
    """A column wound like a rope. `front`: only the half that stands out of the wall is drawn."""
    sides, rows, turn = 6 if front else 10, max(6, round((y1 - y0) / .135)), 3.2
    span = math.pi if front else 2 * math.pi

    def at(k, j):
        a, y = span * k / sides, y0 + (y1 - y0) * j / rows
        q = r * (1 + .17 * math.cos(3 * (a - turn * (y - y0) * 2)))
        return f.p(s + q * math.cos(a), y, o + q * math.sin(a))
    d, n = f.f.d, f.f.out
    for j in range(rows):
        for k in range(sides):
            a = span * (k + .5) / sides
            out = (d[0] * math.cos(a) + n[0] * math.sin(a), 0, d[1] * math.cos(a) + n[2] * math.sin(a))
            for tri in ((at(k, j), at(k + 1, j), at(k + 1, j + 1)), (at(k, j), at(k + 1, j + 1), at(k, j + 1))):
                m.face(RELIEF, list(tri), out)


def capital(m, f, s, o0, o1, y0, y1, wide):
    """A leafy capital: a bell of two blocks, a slab, leaves and corner scrolls."""
    h, high = wide / 2, y1 - y0
    f.block(m, WHITE, s - h * .78, s + h * .78, y0, y1 - high * .18, o0, o1 - .05)
    f.block(m, WHITE, s - h, s + h, y1 - high * .18, y1, o0, o1 + .02)
    f.block(m, WHITE, s - h * .9, s + h * .9, y0 - .05, y0 + .02, o0, o1 - .01)
    if m.full:
        for k in (-.55, 0, .55):
            leaf(m, f, s + k * h, y0 + .02, 90, high * .6, h * .5, o1 - .04, rise=.09)
        for side in (-1, 1):
            stem(m, f, spiral(s + side * h * .66, y1 - high * .36, high * .2, side, 90, 1, 7), o1, .035)
            leaf(m, f, s + side * h * .3, y0 + high * .3, 90 - side * 35, high * .5, h * .35, o1 - .04, rise=.08)


def foliage(m, f, s, half, y0, y1, o, small=False):
    """Two rows of leaves on one side of a capital, a flower and two big corner scrolls. `small`: one row."""
    high = y1 - y0
    for k in (-.72, -.24, .24, .72):
        leaf(m, f, s + k * half, y0, 90, high * .5, half * .52, o, rise=.09)
    for k in () if small else (-.45, 0, .45):
        leaf(m, f, s + k * half, y0 + high * .28, 90, high * .52, half * .5, o + .03, rise=.09)
    for side in (-1, 1):
        r = high * .25
        stem(m, f, spiral(s + side * (half - r * .55), y1 - r * 1.05, r, side, 100, 1.2, 8), o + .05, .06)
        leaf(m, f, s + side * half * .1, y0 + high * .5, 90 - side * 48, half * .62, .1, o + .04, rise=.07)
    dome(m, f, RELIEF, s, y1 - high * .1, half * .16, high * .12, o + .06, .06, 6)


def baluster(m, f, s, o, y0, y1, r=.115, half=False):
    """Pear-shaped with a fat low belly, a thin neck and a ring, between a square foot and a square head.
    `half`: it stands against a wall, only its front is drawn."""
    k, w, d, n = y1 - y0, r * .82, f.f.d, f.f.out
    back = 0 if half else -w
    for low, high, lid, up in ((y0, y0 + k * .09, y0 + k * .09, UP), (y1 - k * .1, y1 + .001, y1 - k * .1, DOWN)):
        ring = [(-w, back), (-w, w), (w, w), (w, back)]
        for p, q in list(zip(ring, ring[1:])) + ([] if half else [(ring[3], ring[0])]):
            u, v = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 if p[0] == q[0] and not half else (p[1] == q[1]) * p[1]
            m.face(CREAM, [f.p(s + a, y, o + b) for (a, b), y in ((p, low), (q, low), (q, high), (p, high))],
                   (d[0] * u + n[0] * v, 0, d[1] * u + n[2] * v))
        m.face(CREAM, [f.p(s + a, lid, o + b) for a, b in ring], up)
    rows = [(r * .55, k * .08), (r * .97, k * .26), (r * .97, k * .4), (r * .42, k * .7), (r * .75, k * .8), (r * .6, k * .91)]
    if not half:
        lathe(m, CREAM, f.at(s, o), f.y + y0, rows, 8)
        return
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        for j in range(4):
            a, b, c = (math.pi * t / 4 for t in (j, j + 1, j + .5))
            m.face(CREAM, [f.p(s + q * math.cos(t), y0 + h, o + q * math.sin(t))
                           for q, h, t in ((r0, h0, a), (r0, h0, b), (r1, h1, b), (r1, h1, a))],
                   (d[0] * math.cos(c) + n[0] * math.sin(c), 0, d[1] * math.cos(c) + n[2] * math.sin(c)))


def bars(m, f, mat, s, y, w, h, uprights, levels, o, wide=.07):
    """The wooden frame of a window with uprights and rails at shares of its width and height."""
    if not m.full:
        uprights, levels, o, wide = uprights[:1], levels[:1], .06, .09
    left, right = s - w / 2, s + w / 2
    if m.full:
        for a, b, c, d in ((left, left + wide, y, y + h), (right - wide, right, y, y + h),
                           (left + wide, right - wide, y, y + wide), (left + wide, right - wide, y + h - wide, y + h)):
            rail(m, f, mat, a, b, c, d, o - .08, o)
    for t in levels:
        rail(m, f, mat, left + wide, right - wide, y + h * t - wide * .55, y + h * t + wide * .55, o - .08, o + .015)
    for t in uprights:
        middle = left + w * t
        rail(m, f, mat, middle - wide * .55, middle + wide * .55, y + wide, y + h * (levels or (1,))[0], o - .08, o + .008)


def floor(m, f, grade, mat, s0, s1, o0, o1, lift, step=2.0):
    """A thin sheet that follows the terrain."""
    across, out = max(1, math.ceil((s1 - s0) / step)), max(1, math.ceil((o1 - o0) / step))
    at = lambda s, o: (f.at(s, o)[0], grade(*f.at(s, o)) + lift, f.at(s, o)[1])
    for k in range(across):
        for j in range(out):
            a, b = (s0 + (s1 - s0) * q / across for q in (k, k + 1))
            c, d = (o0 + (o1 - o0) * q / out for q in (j, j + 1))
            m.face(mat, [at(a, c), at(b, c), at(b, d)], UP)
            m.face(mat, [at(a, c), at(b, d), at(a, d)], UP)
