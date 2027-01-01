"""The bell tower, the well, the paving and the road wall of the church in Karvasary (see cross_church.py)."""
import math

from sight_kit import DOWN, UP, Frame, Hole, lathe
from castle_kit import lerp
from cross_church_parts import BEAM, EDGE, LOG, ROOF, Axes, battens, cap, eave, limb, loft, octagon

BOARDS, SHUTTER = 'wood_planks__665442', 'wood_planks__4a3c30'
STONE, FLAGS = 'limestone_slab__aaa393', 'floor_stone_rubble__a8a294'
IRON, SHED = 'metal_painted__26282a', 'wood_planks__7c8085'
NECK = 'wood_planks__a89c8a'
BASE, FOOT = 6.55, 5.87                                     # floor of the bell tower; its boards go down to the grass (10)
HALF, LEAN, WALL = 2.72, .14, 4.4                           # half side at the foot, narrower at the top by LEAN, height
UPPER, FLOOR, TOP = 1.95, BASE + 5.65, BASE + 7.0           # the storey of the bells
WELL = -16.5, 7.0                                           # in the axes of the church
PAVED = [[(-12, -8.6), (-15, -4), (-15.4, 5.2), (-12.5, 8.6), (5, 8.6), (5, -8.6)],             # round the church
         [(-3, -8.6), (1, -9.75), (6.3, -10.6), (7.2, -10.4), (9.55, -8.6)],                    # to the bell tower (12)
         [(5, -8.6), (9.55, -8.6), (9.8, -7.6), (9.8, -6.4), (5, -6.4)],                        # to the gate (04, 12)
         [(-15.4, 5.2), (-16.3, 4.8), (-17.7, 5.2), (-18.7, 6.4), (-18.7, 7.7), (-17.8, 8.9), (-16.4, 9.2), (-14.5, 9.1),
          (-12.5, 8.6)]]                                                                        # round the well (14)
YARD, PARAPET = 7.65, .4                                    # height of the terrace in the east, of its wall over it
TERRACE = 2.6, 9.8, -6.3, 8.6                               # u and v of its sides
MEET, RAIL = .4, 1.4                                        # u where its north edge leaves the slope, where the wall begins


def tower(m, ring, grade):
    c = tuple((min(p[i] for p in ring) + max(p[i] for p in ring)) / 2 for i in (0, 1))
    x = Axes(c, (1.0, 0.0))
    square = lambda q: [x.at(u * q, v * q) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    foot, top = square(HALF + LEAN * (BASE - FOOT) / WALL), square(HALF - LEAN)
    low = min(grade(*p) for p in square(HALF + .2)) - .9
    loft(m, STONE, [(square(HALF + .03), low), (square(HALF + .03), FOOT - .02), (square(HALF - .05), FOOT - .01)])
    for k in range(4):
        j, y = (k + 1) % 4, BASE
        holes = {0: [Hole(.7, y + .12, .95, 1.98, back=SHUTTER, deep=.08), Hole(.7, y + 2.4, .95, .4, back='glass__8a8f8c',
                                                                                deep=.08)],
                 2: [Hole(.3, y - .33, .95, 1.9, back=SHUTTER, deep=.08), Hole(.3, y + 1.8, .85, .7, back=SHUTTER,
                                                                                deep=.08)]}.get(k, [])
        m.panel(BOARDS, foot[k], foot[j], FOOT, y + WALL, holes, top[k], top[j])
        leaning(m, foot[k], foot[j], top[k], top[j], holes)
        m.solid(foot[k], foot[j], .2, low, y + WALL)
    out = [(square(HALF - LEAN + .34), BASE + WALL), (square(UPPER + .32), FLOOR - .52), (square(UPPER - .02), FLOOR)]
    loft(m, ROOF, out)
    eave(m, out[0][0], top, BASE + WALL, BASE + WALL - .09)
    loft(m, BEAM, [(square(HALF - LEAN + .06), BASE + WALL - .3), (square(HALF - LEAN + .06), BASE + WALL - .09)])
    bells(m, square(UPPER))
    rows = ((UPPER + .38, 0, 0), (UPPER - .13, .42, .03), (1.44, 1.15, .3), (1.03, 2.05, .42), (.68, 2.8, .36), (.36, 3.6, None))
    loft(m, ROOF, [(octagon(x, q, cut), TOP + h) for q, h, cut in rows])
    eave(m, octagon(x, UPPER + .38, 0), octagon(x, UPPER, 0), TOP, TOP - .09)
    cap(m, x, TOP + 3.52, 1.15, (0.0, 1.0), .36, NECK)


def leaning(m, a, b, a1, b1, holes):
    """Battens of a wall that leans in."""
    if not m.full:
        return
    f, g = Frame(a, b), Frame(a1, b1)
    count = round(f.length / .26)
    for k in range(count + 1):
        t = min(max(k / count - .5, -.494), .494)
        point = lambda y, o, side: tuple(p + (q - p) * (y - FOOT) / (BASE + WALL - FOOT) for p, q in zip(
            f.p(t * f.length + side * .028, y, o), g.p(t * g.length + side * .028, y, o)))
        spans = [(FOOT, BASE + WALL - .3)]
        for h in holes:
            if abs(t * f.length - h.s) < h.w / 2 + .06:
                spans = [q for y0, y1 in spans for q in ((y0, min(y1, h.y - .06)), (max(y0, h.y + h.h + .06), y1))]
        for y0, y1 in spans:
            if y1 - y0 < .1:
                continue
            m.face(BOARDS, [point(y0, .035, -1), point(y0, .035, 1), point(y1, .035, 1), point(y1, .035, -1)], f.out)
            for s in (-1, 1):
                m.face(BOARDS, [point(y0, 0, s), point(y0, .035, s), point(y1, .035, s), point(y1, 0, s)], (f.d[0] * s, 0,
                                                                                                            f.d[1] * s))
    for h in holes:
        o = -(h.y + h.h / 2 - BASE) * LEAN / WALL
        a, b, top = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h
        for s0, s1, y0, y1 in ((a - .07, a + .02, h.y, top - .02), (b - .02, b + .07, h.y, top - .02),
                               (a - .07, b + .07, top - .02, top + .1)):
            f.block(m, BEAM, s0, s1, y0, y1, o - .06, o + .07)
        if h.h < 1 and h.back != SHUTTER:
            for s in (-h.w / 6, h.w / 6):
                f.block(m, BEAM, h.s + s - .025, h.s + s + .025, h.y, h.y + h.h, o - .06, o + .02)


def bells(m, ring):
    """The open storey: a breast of boards, posts, four eight-sided openings on each side with iron grilles."""
    sill, lintel, wide, thick = FLOOR + .55, TOP - .15, .73, .1
    cut = wide * .29
    for a, b in zip(ring, ring[1:] + ring[:1]):
        f = Frame(a, b)
        h, pitch = f.length / 2, f.length / 4
        if not m.full:
            f.wall(m, BOARDS, -h, h, FLOOR - .1, TOP, 0, [Hole(-h + pitch * (k + .5), sill, wide,
                                                               lintel - sill) for k in range(4)])
            continue
        f.block(m, BOARDS, -h, h, FLOOR - .1, sill, -thick, 0)
        battens(m, BOARDS, f, -h, h, FLOOR - .05, sill - .02)
        f.block(m, BEAM, -h, h, lintel, TOP, -thick, .03)
        for k in range(5):
            s = -h + pitch * k
            f.block(m, BOARDS, max(-h, s - (pitch - wide) / 2), min(h, s + (pitch - wide) / 2), sill, lintel, -thick, .02)
        for k in range(4):
            mid = -h + pitch * (k + .5)
            for s in (-1, 1):
                e = mid + s * wide / 2
                for y, up in ((sill, 1), (lintel, -1)):
                    f.shape(m, BOARDS, [(e, y), (e, y + up * cut), (e - s * cut, y)], -.02, .06)
                m.beam(IRON, f.p(mid + s * .13, sill, -.06), f.p(mid + s * .13, lintel, -.06), .02)
                y = (sill + lintel) / 2 + s * .14
                m.beam(IRON, f.p(mid - wide / 2, y, -.06), f.p(mid + wide / 2, y, -.06), .02)
    m.lid(SHUTTER, ring, FLOOR)
    m.lid(SHUTTER, ring, TOP - .1, DOWN)


def well(m, x, grade):
    """A round well of split stone with two arched cheeks and a wheel, its roof on one crooked trunk."""
    c = x.at(*WELL)
    around = [grade(c[0] + s, c[1] + t) for s in (-.8, 0, .8) for t in (-.8, 0, .8)]
    y = sum(around) / 9
    lathe(m, STONE, c, min(around) - .8, [(.82, 0), (.82, y + .8 - min(around) + .82)], 16)
    lathe(m, STONE, c, y + .82, [(.9, 0), (.9, .2)] + ([] if m.full else [(.02, .21)]), 16)
    ring = [(c[0] + .9 * math.cos(-math.pi * k / 8), c[1] + .9 * math.sin(-math.pi * k / 8)) for k in range(16)]
    if m.full:
        m.lid(SHUTTER, ring, y + 1.018)
    m.round_solid(c, .9, y - .8, y + 1.6)
    d = x.d
    f = Frame(x.at(WELL[0] - 1, WELL[1]), x.at(WELL[0] + 1, WELL[1]))
    if m.full:
        arch = [(math.cos(math.pi * k / 10), math.sin(math.pi * k / 10)) for k in range(11)]
        for o in (.42, -.42):                                # two half arches lean on each other over the water
            figure = [(.72 * s, y + 1.0 + .72 * h) for s, h in arch] + [(.42 * s, y + 1.0 + .46 * h) for s, h in arch[::-1]]
            f.shape(m, STONE, [p for i, p in enumerate(figure)], o + .12, .24)
        m.beam(LOG, f.p(0, y + 1.45, -.7), f.p(0, y + 1.45, .7), .16)
        rim = [f.p(.42 * math.cos(math.pi * k / 6), y + 1.45 + .42 * math.sin(math.pi * k / 6), .66) for k in range(12)]
        for k in range(12):
            m.beam(LOG, rim[k], rim[(k + 1) % 12], .06)
        for k in range(3):
            m.beam(LOG, rim[2 * k], rim[2 * k + 6], .045)
    shed(m, Axes(c, d), y, grade)


def shed(m, x, y, grade):
    """Four slopes of grey boards over the well."""
    square = lambda q: [x.at(u * q, v * q) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    eaves = y + 2.15
    loft(m, SHED, [(square(1.62), eaves), (square(1.05), eaves + .5), (square(.1), eaves + 1.42)])
    m.lid(SHED, square(.1), eaves + 1.42)
    loft(m, BEAM, [(square(1.6), eaves - .03), (square(.1), eaves + 1.35)], under=True)
    loft(m, SHED, [(square(1.62), eaves - .04), (square(1.62), eaves)])
    base = grade(*x.at(-1.95, 0))
    share = lambda t: base + (eaves - base) * t
    trunk = [x.p(-2.05, 0, base - .5), x.p(-1.85, .02, share(.2)), x.p(-1.5, .05, share(.5)), x.p(-1.2, 0, share(.72)),
             x.p(-.95, 0, eaves + .15)]
    limb(m, BEAM, trunk, (.2, .17, .14, .16, .12))
    m.solid(x.at(-2.05, 0), x.at(-1.6, 0), .16, base - .3, base + 1.8)
    if m.full:
        for v in (-1.2, 1.2):
            limb(m, BEAM, [trunk[3], x.p(-1.15, v * .5, share(.88)), x.p(-1.0, v, eaves + .1)], (.12, .08, .06), 5)
            m.beam(BEAM, x.p(-1.35, v, eaves + .1), x.p(1.35, v, eaves + .1), .1)
        m.beam(BEAM, x.p(-1.1, 0, eaves + .1), x.p(1.3, 0, eaves + .1), .12)
        for u in (-1.2, 0, 1.2):
            m.beam(BEAM, x.p(u, -1.35, eaves + .06), x.p(u, 1.35, eaves + .06), .09)


def clipped(poly, ring):
    """The part of a convex polygon inside a convex ring (both of (x, z))."""
    sign = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else -1
    for a, b in zip(ring, ring[1:] + ring[:1]):
        side = lambda p: sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
        out = []
        for p, q in zip(poly, poly[1:] + poly[:1]):
            if side(p) >= 0:
                out.append(p)
            if side(p) * side(q) < 0:
                out.append(lerp(p, q, side(p) / (side(p) - side(q))))
        poly = out
        if len(poly) < 3:
            return []
    return poly


def paving(m, x, grade):
    """Flagstones round the church, five centimetres over the drawn triangles of the terrain (cells of 5 m, diagonal 0-2)."""
    for piece in PAVED:
        flags(m, [x.at(*p) for p in piece], grade)


def flags(m, ring, grade, step=5.0):
    """One convex piece of it."""
    lo = [math.floor(min(p[i] for p in ring) / step) for i in (0, 1)]
    hi = [math.ceil(max(p[i] for p in ring) / step) for i in (0, 1)]
    for i in range(lo[0], hi[0]):
        for j in range(lo[1], hi[1]):
            cell = [(i * step, j * step), ((i + 1) * step, j * step), ((i + 1) * step, (j + 1) * step), (i * step,
                                                                                                         (j + 1) * step)]
            h = [grade(*p) + .05 for p in cell]
            for tri in ((0, 1, 2), (0, 2, 3)):
                (ex, ez), low = ((h[1] - h[0], h[2] - h[1]) if tri[1] == 1 else (h[2] - h[3], h[3] - h[0])), h[0]
                part = clipped([cell[k] for k in tri], ring)
                if part:
                    m.face(FLAGS, [(px, low + ex * (px / step - i) + ez * (pz / step - j), pz) for px, pz in part], UP)


def terrace(m, x, grade):
    """The level yard east of the church behind a retaining wall (08). In the west it runs out under the rising flagstones; its
    north edge is a kerb first, one low step up, and a wall from where the ground lies deeper."""
    west, u1, v0, v1 = TERRACE
    for u0, u2, v2 in ((west, u1, v1), (MEET, west, -3.1)):
        m.face(FLAGS, [x.p(u, v, YARD) for u, v in ((u0, v0), (u2, v0), (u2, v2), (u0, v2))], UP)
        m.deck((u2 - u0) / 2, (*x.at((u0 + u2) / 2, v0), YARD), (*x.at((u0 + u2) / 2, v2), YARD))
    f = Frame(x.at(RAIL + .1, v0), x.at(MEET, v0))
    f.block(m, STONE, -f.length / 2, f.length / 2, grade(*f.a) - .9, YARD + .03, -.25, .25)
    ring = [x.at(*p) for p in ((3.8, v1), (u1, v1), (u1, v0), (RAIL, v0))]
    for k, (a, b) in enumerate(zip(ring, ring[1:])):
        f, low = Frame(a, b), min(grade(*p) for p in (a, b)) - .9
        h, o = f.length / 2, .25 if k == 1 else 0            # the long side laps over the ends of the short ones
        f.block(m, STONE, -h - o, h + o, low, YARD + PARAPET - (0 if k == 1 else .02), -.25, .25)
        m.solid(a, b, .25, low, YARD + 1.1)


def road_wall(m, path, high, grade, half=.25):
    """A dry wall whose top follows the ground."""
    for a, b in zip(path, path[1:]):
        n = max(1, round(math.dist(a, b) / 2.5))
        f = Frame(a, b)
        at = [-f.length / 2 + f.length * k / n for k in range(n + 1)]
        ground = [min(grade(*f.at(s, o)) for o in (-half, half)) for s in at]
        for k in range(n):
            s0, s1, g0, g1 = at[k], at[k + 1], ground[k], ground[k + 1]
            for o in (-half, half):
                m.face(STONE, [f.p(s0, g0 - .9, o), f.p(s1, g1 - .9, o), f.p(s1, g1 + high, o), f.p(s0, g0 + high, o)],
                       tuple(q * o for q in f.out))
            m.face(STONE, [f.p(s0, g0 + high, -half), f.p(s1, g1 + high, -half), f.p(s1, g1 + high, half), f.p(s0, g0 + high,
                                                                                                               half)], UP)
        for s, g, sign in ((at[0], ground[0], -1), (at[-1], ground[-1], 1)):
            m.face(STONE, [f.p(s, g - .9, -half), f.p(s, g - .9, half), f.p(s, g + high, half), f.p(s, g + high, -half)],
                   (f.d[0] * sign, 0, f.d[1] * sign))
        m.solid(a, b, half, min(ground) - .9, max(ground) + high)


def gate(m, grade):
    """Two iron leaves between the bell tower and the road wall, standing open (04, 12)."""
    if not m.full:
        return
    for hinge, end in (((-782.0, 494.55), (-783.0, 495.45)), ((-779.75, 497.1), (-781.1, 497.35))):
        y = grade(*hinge) + .15
        lathe(m, IRON, hinge, y - .7, [(.05, 0), (.05, 2.4), (.01, 2.5)], 6)
        f = Frame(hinge, end)
        for h in (.1, 1.2):
            m.beam(IRON, f.p(-f.length / 2, y + h, 0), f.p(f.length / 2, y + h, 0), .035)
        for k in range(8):
            s = -f.length / 2 + f.length * (k + 1) / 8
            m.beam(IRON, f.p(s, y + .05, 0), f.p(s, y + 1.45 + .15 * math.sin(math.pi * k / 7), 0), .022)


def yard(m, x, grade):
    paving(m, x, grade)
    terrace(m, x, grade)
    well(m, x, grade)
    road_wall(m, [(-782.4, 488.5), (-782.4, 494.4)], .95, grade)      # against the boards of the bell tower (10)
    road_wall(m, [x.at(9.8, 8.9), (-779.6, 522.0), (-778.9, 534.0)], .95, grade)
    gate(m, grade)
