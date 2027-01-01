"""Parts of Nihynske shose 79: mouldings swept round corners, windows, corrugated roofs, pipes, meters."""
import math

from lesi_4_parts import dish
from sight_kit import DOWN, UP, lathe
from skoro_kit import Face

WALL, TRIM, PLINTH = 'plaster_worn__b4afa6', 'plaster_worn__a59e93', 'plaster_worn__9a958a'
PATCH, WHITE, TIN = 'plaster_worn__8f8d88', 'plaster_worn__e6e5e1', 'metal_painted__4a403c'
PVC, OLD, DARK, GLASS = 'plain__eceeee', 'wood_planks__5f332b', 'wood_planks__47302a', 'glass__39434b'
SLATE, RIDGE, FASCIA = 'roof_slate__8c8e8d', 'roof_slate__5f6162', 'wood_planks__3a2825'
ZINC, GAS, CONCRETE = 'metal_painted__87929a', 'metal_painted__c2a02c', 'stone_plinth__9d9a91'
WIRE, PITCH, WAVE = 'plain__2a2a2c', .364, .15
WAY, ANNEX, BASE = 362356233, 797532174, 106.1     # the ways of OpenStreetMap; the top of the plinth
LOW, HIGH, EAVE = .78, 4.68, 7.78                  # sills of the two storeys, edge of the roof
PROJ = (10.57, 14.46, .8)                          # the projection: from, to, metres from the left end; how far out
BELT = [(0, 3.2), (.1, 3.26), (.13, 3.4), (.3, 3.62), (.36, 3.66), (.36, 3.8), (0, 3.92)]


class Wall(Face):
    """A wall whose places count from its left end, as seen from outside."""

    def at(self, s, o=0.0):
        return super().at(s - self.length / 2, o)


def sweep(m, mat, pts, rows, closed=False):
    """A moulding along the plan line `pts` that runs to the right as seen from outside.

    `rows` are (out, height), from below."""
    n = len(pts)
    legs = [(pts[k], pts[(k + 1) % n]) for k in range(n if closed else n - 1)]
    out = [(-(b[1] - a[1]) / math.dist(a, b), (b[0] - a[0]) / math.dist(a, b)) for a, b in legs]

    def corner(k, o):
        near = [out[k - 1]] if closed or k else []
        near += [out[k % len(out)]] if closed or k < n - 1 else []
        p, q = near[0], near[-1]
        grow = o / (1 + p[0] * q[0] + p[1] * q[1])
        return pts[k % n][0] + (p[0] + q[0]) * grow, pts[k % n][1] + (p[1] + q[1]) * grow
    for k in range(len(legs)):
        for (o0, y0), (o1, y1) in zip(rows, rows[1:]):
            ring = [(*corner(j, o), y) for j, o, y in ((k, o0, y0), (k + 1, o0, y0), (k + 1, o1, y1), (k, o1, y1))]
            side = (out[k][0] * (y1 - y0), o0 - o1, out[k][1] * (y1 - y0))
            m.face(mat, [(x, y, z) for x, z, y in ring], side)
    for k in () if closed else (0, n - 1):
        d = legs[0 if k == 0 else -1]
        way = tuple((d[0][j] - d[1][j]) * (1 if k == 0 else -1) for j in (0, 1))
        ring = [(*corner(k, o), y) for o, y in rows]
        m.face(mat, [(x, y, z) for x, z, y in ring], (way[0], 0, way[1]))


def hood(m, f, w, mat=TRIM, high=.36, flare=.13, o=.05):
    """The raised wedge over an upper window, wider at its top."""
    low, rise = w.curve(0, 6)[1:-1], w.h + w.high - w.arch
    wide = 1 + flare / (w.w / 2)
    top = [(w.s + (s - w.s) * wide, h + high) for s, h in low]
    if m.full:
        f.ribbon(m, mat, [(s, max(h, rise + .01)) for s, h in low], top, o)
        for (a, b), k in ((((low[0]), top[0]), -1), ((low[-1], top[-1]), 1)):
            m.face(mat, [f.p(*a), f.p(*b), f.p(*b, o), f.p(*a, o)], (f.d[0] * k, -.2, f.d[1] * k))


def glaze(m, f, w, kind='pvc', o=0.0, deep=.24):
    """`pvc`: white frame, a light over two sashes; `old`, `dark`: brown frame with small panes; from afar one pane."""
    if not m.full:
        f.glaze(m, w, o=o)
        return
    at, r = o - deep + .05, w.w / 2
    mat, thin = (PVC, .06) if kind == 'pvc' else (DARK if kind == 'dark' else OLD, .05)
    line, inside = w.curve(0, 6), w.curve(-thin, 6)
    f.ribbon(m, mat, line, [(s, max(h, w.h)) for s, h in inside], at + .02, at - .04)
    f.slab(m, mat, w.s - r + thin, w.s + r - thin, w.h, w.h + thin, at + .02, at - .04)
    bar = w.h + w.high * .7
    half = .025 if w.w < .6 else .045
    f.slab(m, mat, w.s - r + thin, w.s + r - thin, bar - half, bar + half, at + .015, at - .04)
    if kind == 'pvc':
        f.slab(m, mat, w.s - .055, w.s + .055, w.h + thin, bar - .045, at + .01, at - .04)
        return
    if w.w < .6 and w.panes == 1:                                 # the little ones beside the middle of 00
        return
    f.slab(m, mat, w.s - .03, w.s + .03, w.h + thin, w.top_at(w.s) - thin, at + .01, at - .04)
    if w.w < .6:
        return
    for h in (w.h + w.high * .24, w.h + w.high * .47):
        f.quad(m, mat, w.s - r + thin, w.s + r - thin, h - .015, h + .015, at)


def sill(m, f, w, mat=TIN, grow=.07, out=.1, o=0.0):
    """A thin tin sill that slopes outwards."""
    if m.full:
        s0, s1 = w.s - w.w / 2 - grow, w.s + w.w / 2 + grow
        for lift, way in ((0, UP), (-.03, DOWN)):
            m.face(mat, [f.p(s0, w.h + .01 + lift, o + .002), f.p(s1, w.h + .01 + lift, o + .002),
                         f.p(s1, w.h - .03 + lift, o + out), f.p(s0, w.h - .03 + lift, o + out)], way)
        f.quad(m, mat, s0, s1, w.h - .06, w.h - .03, o + out)


def slope(m, f, y, cut, step=WAVE):
    """A slope of corrugated slate over the eaves `f`; `cut(s)`: how far in it reaches at the place s."""
    lift = lambda t: y - f.base + t * PITCH
    up = (f.n[0] * PITCH, 1, f.n[1] * PITCH)
    if m.full:
        n = round(f.length / step) * 4
        line = [(f.length * k / n, .028 * (0, 1, 0, -1)[k % 4]) for k in range(n + 1)]
    else:
        line = [(f.length * k / 24, 0) for k in range(25)]
        line = [line[0], *(p for p, a, b in zip(line[1:], line, line[2:])
                           if abs(cut(a[0]) + cut(b[0]) - 2 * cut(p[0])) > .01), line[-1]]
    for (a, h), (b, g) in zip(line, line[1:]):
        m.face(SLATE, [f.p(a, lift(0) + h), f.p(b, lift(0) + g), f.p(b, lift(cut(b)) + g, -cut(b)),
                       f.p(a, lift(cut(a)) + h, -cut(a))], up)


def pipe(m, f, mat, pts, width=.03):
    """A pipe through points (place, height, out)."""
    for a, b in zip(pts, pts[1:]) if m.full else ():
        m.beam(mat, f.p(*a), f.p(*b), width)


def downpipe(m, f, s, top, low, belt=True, o=.14, lean=0.0):
    """Zinc pipe from the gutter to the ground, stepping out round the belt; its shoe turns aside by `lean`."""
    if not m.full:
        m.beam(ZINC, f.p(s, top, o), f.p(s, low, o), .1)
        return
    lathe(m, ZINC, f.at(s, .52), f.base + top - .42, [(.05, 0), (.1, .12), (.1, .34)], 8)
    bow = [(s, 4.45, o), (s, 4.2, .42), (s, 3.25, .42), (s, 2.95, o)] if belt else []
    pipe(m, f, ZINC, [(s, top - .4, .52), (s, top - .65, .5), (s, top - 1.15, o), *bow, (s, low + .3, o),
                      (s + lean, low + .06, o + .3)], .1)
    for h in (1.2, 2.4, 5.4):
        f.slab(m, ZINC, s - .065, s + .065, h, h + .04, o + .065)


def meter(m, f, s, risers=(-.1, .12), top=3.17, y=.82):
    """A yellow gas meter under its two thin pipes."""
    if not m.full:
        return
    f.slab(m, GAS, s - .2, s + .2, y, y + .38, .24, .04)
    f.quad(m, WIRE, s - .07, s + .05, y + .2, y + .28, .252)
    for r in risers:
        pipe(m, f, GAS, [(s + r, y + .38, .12), (s + r, top, .12)], .028)


def vent(m, f, s, y):
    """The short black flue of a gas heater."""
    if m.full:
        m.beam(WIRE, f.p(s, y, 0), f.p(s, y, .16), .15)


def plate(m, f, s, y, n, r=.45):
    """A dish on its arm."""
    if m.full:
        c = f.p(s, y, .55)
        m.beam(ZINC, f.p(s, y - .25, 0), tuple(c[k] - n[k] * .16 for k in range(3)), .05)
        dish(m, c, n, r)

