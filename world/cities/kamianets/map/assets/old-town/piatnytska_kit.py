"""Fronts and roofs of the houses along Piatnytska Street: rows of like windows, belts, roofs of several parts."""
import math

from old_roofs import Roof, edges, outward
from pink_parts import Arch, band, mould, wall
from rows_troitska import clear_wall
from town_kit import GLASS, IRON, WHITE, wall_to
from zarvanska_upper import surround

BROWN_PIPE, TILE = 'metal_painted__3a2c28', 'roof_metal_tile__572a23'
FRAME, DARK, PLASTIC = 'wood_planks__5a3427', 'wood_planks__3a2620', 'wood_planks__e6e4de'


def front(m, ring, side, floor, eave):
    """The wall that looks to `side`, bare for a drawing of its own."""
    f = wall_to(ring, side)
    clear_wall(m, f, floor, eave)
    return f


def row(m, f, mat, l, r, y0, y1, bays, y, w, h, wood=FRAME, rim=.15, arch=0.0, more=(), sill=True, deep=.18, trim=WHITE):
    """A storey between `l` and `r` with like windows at `bays`; `more`: doors and odd openings."""
    holes = [Arch(s, y, w, h, arch, GLASS, deep) for s in bays]
    wall(m, f, mat, l, r, y0, y1, [*holes, *more], wood)
    for x in holes:
        if arch:
            band(m, f, x, 0, rim, x.y, .06)
        elif rim:
            surround(m, f, x, rim, trim, .05)
        if sill and m.full:
            f.block(m, trim, x.s - w / 2 - rim - .06, x.s + w / 2 + rim + .06, y - rim - .08, y - rim, -.03, .15)
    return holes


def gouge(m, f, eave):
    """Takes out everything the generator set into a wall: panel, foot, glass and sashes."""
    def inside(p):
        u, v = p[0] - f.c[0], p[2] - f.c[1]
        return p[1] < eave + .01 and abs(u * f.d[0] + v * f.d[1]) < f.length / 2 + .02 and abs(u * f.n[0] + v * f.n[1]) < .5
    for name in list(m.groups):
        m.groups[name] = [t for t in m.groups[name] if not all(inside(p) for p, _, _ in t)]


def niche(m, f, s, y, w, h, t=.09, trim=WHITE):
    """A painted frame where a window is walled up."""
    for a, b, c, d in ((-w / 2, w / 2, 0, t), (-w / 2, w / 2, h - t, h), (-w / 2, t - w / 2, t, h - t), (w / 2 - t, w / 2, t,
            h - t)):
        f.block(m, trim, s + a, s + b, y + c, y + d, -.03, .04)


def belt(m, f, l, r, y, turn=(0, 0), trim=WHITE):
    mould(m, f, l, r, y, [(-.24, -.1, .07), (-.1, .06, .16)], turn, trim)


def eaves(m, f, l, r, eave, turn=(0, 0), trim=WHITE):
    mould(m, f, l, r, eave, [(-.5, -.36, .07), (-.36, -.2, .16), (-.2, -.04, .28)], turn, trim)


def pipe(m, f, s, ground, eave, mat=BROWN_PIPE):
    """A downpipe with a knee, in the colour of the house."""
    m.beam(mat, f.p(s, ground + .15, .16), f.p(s, eave - .7, .16), .11)
    m.beam(mat, f.p(s, eave - .72, .16), f.p(s, eave - .12, .45), .1)


def railing(m, points, height=1.0, step=.14, iron=IRON):
    """Upright bars between two rails along [(x, y, z), ...]."""
    for a, b in zip(points, points[1:]):
        at = lambda t, h: tuple(a[k] + t * (b[k] - a[k]) + (h if k == 1 else 0) for k in range(3))
        for h, t in ((height, .05), (.1, .035)):
            m.beam(iron, at(0, h), at(1, h), t)
        n = max(1, round(math.dist(a, b) / step)) if m.full else 1
        for k in range(n + 1):
            m.beam(iron, at(k / n, 0), at(k / n, height), .022 if 0 < k < n else .045)


def bars(m, f, h, out=.09, step=.17):
    """A flat iron lattice before a window."""
    if not m.full:
        return
    n, a, b = round(h.w / step), h.s - h.w / 2 + .03, h.s + h.w / 2 - .03
    for k in range(n + 1):
        s = a + (b - a) * k / n
        m.beam(IRON, f.p(s, h.y, out), f.p(s, h.y + h.h, out), .022)
    for t in (.04, .35, .65, .96):
        m.beam(IRON, f.p(a, h.y + h.h * t, out), f.p(b, h.y + h.h * t, out), .026)


def bare_roof(m, ring, eave, mat):
    """Takes off the roof of the generator with its gables and chimneys."""
    xs, zs = [p[0] for p in ring], [p[1] for p in ring]
    near = lambda p: min(xs) - 1.5 < p[0] < max(xs) + 1.5 and min(zs) - 1.5 < p[2] < max(zs) + 1.5
    for name, tris in list(m.groups.items()):
        low = eave - (1.2 if name == mat else .5)
        tris[:] = [t for t in tris if not (all(near(p) and p[1] > low for p, _, _ in t)
                                           and (name == mat or max(p[1] for p, _, _ in t) > eave + .02))]
        if not tris:
            del m.groups[name]


def roof(m, ring, eave, mat, pitch, over=.42, gables=(), face=WHITE, line=None):
    """One roof over a convex outline; `gables`: directions (x, z) its upright ends look to. Returns the Roof."""
    ring = outward(list(ring))
    ends = [max(range(len(ring)), key=lambda i: edges(ring)[i][4][0] * g[0] + edges(ring)[i][4][1] * g[1]) for g in gables]
    r = Roof(ring, line or [(0.0, 0.0), (1.0, math.tan(math.radians(pitch)))], over, ends)
    for i, pts in r.faces():
        n = r.sides[i][4]
        m.face(mat, [(x, eave + y + .04, z) for x, y, z in pts], (n[0] * .4, 1.0, n[1] * .4))
        m.face(DARK, [(x, eave + y - .08, z) for x, y, z in pts], (-n[0] * .4, -1.0, -n[1] * .4))
    edge, low = r.outline(), eave + r.rise(-over)
    for i, (a, b) in enumerate(zip(edge, edge[1:] + edge[:1])):
        if not ends:
            m.panel(mat, a, b, low - .1, low + .04)
    for i in ends:
        a, _, length, d, n = r.sides[i]
        up = [(a[0] + d[0] * s, eave + h, a[1] + d[1] * s) for s, h in r.gable(i)]
        m.face(face, up, (n[0], 0.0, n[1]))
        verge(m, r, i, eave, over, mat)
    return r


def verge(m, r, i, eave, over, mat):
    """The boards along the slopes of a gable."""
    a, _, length, d, n = r.sides[i]
    pts = [(s, h) for s, h in r.gable(i) if h > .01 or s < .01 or s > length - .01]
    pts = [pts[0], max(pts, key=lambda p: p[1]), pts[-1]]
    for (s0, h0), (s1, h1) in zip(pts, pts[1:]):
        p, q = [(a[0] + d[0] * s + n[0] * over, eave + h - .03, a[1] + d[1] * s + n[1] * over) for s, h in ((s0, h0), (s1, h1))]
        m.beam(DARK, p, q, .07, .16)


def pot(m, x, z, low, high, mat='brick_old__a9735a', w=.45, d=.35, along=(1.0, 0.0)):
    m.box(mat, (x, z), along, w, d, low, high)
    m.box('stone_plinth__bdb6a4', (x, z), along, w + .08, d + .08, high, high + .12)


def tent(m, f, s, y, half, back, rise, mat, wood=FRAME, deep=2.2, tall=1.1):
    """A little roofed window on a slope, `back` metres behind the wall line; its foot stands at y."""
    f.block(m, wood, s - half, s + half, y - .3, y + tall, -back - deep, -back)
    f.block(m, GLASS, s - half + .16, s + half - .16, y + .15, y + tall - .12, -back - .04, -back + .02)
    if m.full:
        f.block(m, WHITE, s - .03, s + .03, y + .15, y + tall - .12, -back, -back + .05)
        f.block(m, WHITE, s - half + .16, s + half - .16, y + tall * .52, y + tall * .52 + .05, -back, -back + .05)
    top, e = y + tall + rise, half + .22
    f.shape(m, wood, [(s - half, y + tall), (s + half, y + tall), (s, top - .05)], -back)
    for u in (-1, 1):
        low = y + tall - .22 * rise / half
        quad = [(s, top, -back + .25), (s + u * e, low, -back + .25), (s + u * e, low, -back - deep), (s, top,
                -back - deep - rise)]
        m.face(mat, [f.p(*p) for p in quad], (f.d[0] * u, 1, f.d[1] * u))
        m.face(wood, [f.p(a, b - .06, c) for a, b, c in quad], (-f.d[0] * u, -1, -f.d[1] * u))


def steps(m, f, s0, s1, ground, floor, mat, reach=.32, first=.0):
    """Stone steps down from a door, one tread to every 16 cm."""
    n = max(1, round((floor - ground) / .16))
    for k in range(n):
        f.block(m, mat, s0, s1, ground - .3, floor - (floor - ground) * k / n, .01, first + reach * (k + 1))


def cap_wall(m, a, b, ground, tall, mat, tile, half=.25):
    """A stone fence with a tiled ridge between two points."""
    from town_kit import Frame
    f = Frame(a, b)
    h = f.length / 2
    f.block(m, mat, -h, h, ground - .6, ground + tall, -half, half)
    for u in (-1, 1):
        m.face(tile, [f.p(-h - .06, ground + tall - .04, u * (half + .16)), f.p(h + .06, ground + tall - .04, u * (half + .16)),
                      f.p(h + .06, ground + tall + .3, 0), f.p(-h - .06, ground + tall + .3, 0)], (f.n[0] * u, 1.2, f.n[1] * u))
    for s in (-h - .06, h + .06):
        f_out = (f.d[0] * s, 0, f.d[1] * s)
        m.face(tile, [f.p(s, ground + tall - .04, -half - .16), f.p(s, ground + tall - .04, half + .16), f.p(s,
                ground + tall + .3, 0)], f_out)
    m.solid(a, b, half, ground - .6, ground + tall)
