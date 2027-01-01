"""Plan, colours and Art Nouveau details of the mansion on Lesi Ukrainky street 60 (see lesi_60.py).

Local measures: e metres west of the street wall, s metres north of its south corner, heights over the top of the plinth.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, triangulate, walls

WAY = 262474936
Z = 88.45                                                   # top of the plinth, metres of the city map
TURRET, RADIUS = (1.22, 18.05), 2.7
FLOOR2, EAVES, OVER = 5.1, 10.05, 1.35

PINK, PEACH, WHITE = 'plaster_worn__d6aaa4', 'plaster_worn__d8b1a2', 'plaster_worn__e3e0d8'
GROOVE, OCHRE = 'plain__b7b2a8', 'plaster_worn__cfa886'
TAR, GREY = 'plaster_worn__2a2c2f', 'stone_plinth__7d848c'
WINE, GLASS, SHADE = 'metal_painted__5e2124', 'glass__26313a', 'plaster_worn__5b5a57'
IRON, PIPE, TIN = 'metal_painted__4a4e51', 'metal_painted__6d7072', 'roof_tin__8fa0ab'


def plan():
    """The mapped outline by its corners: north-east, north-west, south-east."""
    ring = walls(WAY)
    ne = max(ring, key=lambda p: p[0] - p[1])
    sw = min(ring, key=lambda p: p[0] - p[1])
    nw, se = sorted((p for p in ring if p not in (ne, sw)), key=lambda p: p[1])
    return ne, nw, se


NE, NW, SE = plan()
WEST = tuple((q - p) / math.dist(NE, NW) for p, q in zip(NE, NW))
SOUTH = tuple((q - p) / math.dist(NE, SE) for p, q in zip(NE, SE))


def at(e, s):
    """Local measures to the map: the turret touches the mapped outline in the north and in the east."""
    u, v = e + 1.45, 20.76 - s
    return NE[0] + WEST[0] * u + SOUTH[0] * v, NE[1] + WEST[1] * u + SOUTH[1] * v


def polar(r, degrees):
    """A point round the turret: 0 is east, 90 north."""
    a = math.radians(degrees)
    return at(TURRET[0] - r * math.cos(a), TURRET[1] + r * math.sin(a))


class Side(Frame):
    """A wall from a to b seen from outside; distances run from a, where they are `start`; heights over the plinth."""

    def __init__(self, a, b, start=0.0):
        super().__init__(a, b)
        self.start = start

    def at(self, s, o=0.0):
        t = s - self.start
        return self.a[0] + self.d[0] * t + self.n[0] * o, self.a[1] + self.d[1] * t + self.n[1] * o

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, Z + y, z

    def wall(self, m, mat, s0, s1, y0, y1, o=0.0, holes=(), axis=None, edge=WHITE):
        inside = [Hole(h.s - (s0 + s1) / 2, h.y + Z, h.w, h.h, h.arch, h.back, h.deep) for h in holes
                  if y0 < h.y + h.h / 2 < y1 and s0 < h.s < s1]
        m.panel(mat, self.at(s0, o), self.at(s1, o), Z + y0, Z + y1, inside, axis=axis, edge=edge)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1, back=True, caps=True, ends=True):
        """A box before the wall; `back`, `caps`, `ends`: False when these faces are sunk in the wall or in a frame."""
        if back:
            super().block(m, mat, s0, s1, Z + y0, Z + y1, o0, o1)
            return
        side = (self.d[0], 0, self.d[1])
        m.face(mat, [self.p(s0, y0, o1), self.p(s1, y0, o1), self.p(s1, y1, o1), self.p(s0, y1, o1)], self.out)
        for s, k in ((s0, -1), (s1, 1)) if ends else ():
            m.face(mat, [self.p(s, y0, o0), self.p(s, y0, o1), self.p(s, y1, o1), self.p(s, y1, o0)], tuple(k * v for v in side))
        for y, out in ((y0, DOWN), (y1, UP)) if caps else ():
            m.face(mat, [self.p(s0, y, o0), self.p(s1, y, o0), self.p(s1, y, o1), self.p(s0, y, o1)], out)

    def plate(self, m, mat, outline, o, deep):
        """A flat figure on the wall like Frame.shape, without its hidden back."""
        self.shape(m, mat, outline, o)
        turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1])) > 0 else -1
        for (s0, y0), (s1, y1) in zip(outline, outline[1:] + outline[:1]):
            u, v = (y1 - y0) * turn, (s0 - s1) * turn
            m.face(mat, [self.p(s0, y0, o), self.p(s1, y1, o), self.p(s1, y1, o - deep), self.p(s0, y0, o - deep)],
                   (self.d[0] * u, v, self.d[1] * u))


def ribbon(m, mat, f, pts, o, width=.03, back=True):
    """Flat iron bent along [(s, y), ...] in the plane `o` metres before a wall."""
    for (s0, y0), (s1, y1) in zip(pts, pts[1:]):
        long = math.hypot(s1 - s0, y1 - y0) or 1
        u, v = -(y1 - y0) / long * width / 2, (s1 - s0) / long * width / 2
        quad = [f.p(s0 - u, y0 - v, o), f.p(s1 - u, y1 - v, o), f.p(s1 + u, y1 + v, o), f.p(s0 + u, y0 + v, o)]
        m.face(mat, quad, f.out)
        if back:
            m.face(mat, quad, tuple(-k for k in f.out))


def curl(s, y, r, a0, a1, steps=6, shrink=1.0):
    """Points of an arc or, with `shrink`, of a scroll; degrees."""
    out = []
    for k in range(steps + 1):
        a, q = math.radians(a0 + (a1 - a0) * k / steps), r * shrink ** (k / steps)
        out.append((s + q * math.cos(a), y + q * math.sin(a)))
    return out


def bud(m, f, s, y, rx, ry, o, high=.05, mat=WHITE):
    """A swollen flower bud on a wall."""
    turns = [(math.cos(k * math.pi / 3), math.sin(k * math.pi / 3)) for k in range(6)]
    rings = [[(s + rx * q * c, y + ry * q * d) for c, d in turns] for q in (1, .6)]
    for k in range(6):
        j = (k + 1) % 6
        c = math.cos((k + .5) * math.pi / 3), math.sin((k + .5) * math.pi / 3)
        lean = (f.d[0] * c[0] + f.out[0], c[1] + .3, f.d[1] * c[0] + f.out[2])
        m.face(mat, [f.p(*rings[0][k], o), f.p(*rings[0][j], o), f.p(*rings[1][j], o + high), f.p(*rings[1][k], o + high)], lean)
    m.face(mat, [f.p(*q, o + high) for q in rings[1]], f.out)


def hood(m, f, s, y, w, o=.07, rich=True):
    """The moulded head of a window: ears down both sides, a crest with two buds, stems between them (`rich`)."""
    h = w / 2
    half = [(h + .01, .01), (h + .01, -1.0), (h + .4, -1.0), (h + .4, -.72), (h + .25, -.68), (h + .33, -.35), (h + .2, -.04),
            (h + .4, .02), (h + .4, .35), (h + .1, .37), (h - .02, .4), (h * .82, .55), (h * .6, .69), (h * .32, .77)]
    if not m.full:
        half = [(h + .01, .01), (h + .01, -.9), (h + .35, -.9), (h + .35, .35), (.3, .7)]
    half = [(a, b * .76) for a, b in half]
    f.plate(m, WHITE, [(s + a, y + b) for a, b in half] + [(s - a, y + b) for a, b in reversed(half)], o, .28)
    if not (m.full and rich):
        return
    for k in (-1, 1):
        bud(m, f, s + k * h * .34, y + .39, .15, .15, o)
        bud(m, f, s + k * (h + .15), y - .63, .12, .1, o)
        lines = ([(h * .28, .32), (h * .36, .2), (h * .55, .12), (h * .8, .16), (h + .08, .27), (h + .34, .29),
                  (h + .34, .08), (h + .18, .06)],
                 [(h + .06, .16), (h + .05, -.12), (h + .1, -.36), (h + .22, -.58), (h + .33, -.74),
                  (h + .33, -.93), (h + .08, -.95)],
                 [(h * .62, .55), (h * .84, .36), (h + .1, .14), (h + .13, -.14), (h + .25, -.38)])
        for line in lines:
            ribbon(m, GROOVE, f, [(s + k * a, y + b * .76) for a, b in line], o + .02, .025, back=False)


def sash(m, f, s, y, w, h, deep, transom=.27, panes=4, door=False, leaves=2):
    """The wine-red frame before the glass: a transom with narrow panes over two leaves."""
    o0, o1 = -deep + .02, -deep + .08
    left, right, top, cut = s - w / 2, s + w / 2, y + h, y + h * (1 - transom)
    bars = ((left, left + .09, y, top), (right - .09, right, y, top), (left, right, top - .09, top),
            (left, right, y, y + (.45 if door else .09)), (left, right, cut - .06, cut + .06), (s - .05, s + .05, y, cut))
    for s0, s1, y0, y1 in bars[:4 + leaves]:
        f.block(m, WINE, s0, s1, y0, y1, o0, o1 + (.03 if y0 == cut - .06 else 0), back=False,
                caps=s1 - s0 > .2, ends=s1 - s0 < .2)
    for k in range(1, panes):
        x = left + w * k / panes
        ribbon(m, WINE, f, [(x, cut), (x, top)], o1 - .01, .035, back=False)
    ribbon(m, WINE, f, [(left, y + h * .36), (right, y + h * .36)], o1 - .01, .035, back=False)
    for x in (left + .09, s + .05)[:leaves]:                         # pale curtains behind the panes
        ribbon(m, 'plain__a9b0b2', f, [(x + .09, y + .5), (x + .09, cut - .06)], o0 + .005, .13, back=False)


def panel(m, f, s, y0, y1, w):
    """The framed white field under a window."""
    f.block(m, WHITE, s - w / 2, s + w / 2, y0, y1, -.05, .03, back=False)
    if m.full:
        f.block(m, WHITE, s - w / 2 + .1, s + w / 2 - .1, y0 + .1, y1 - .1, .0, .075, back=False)
        ribbon(m, GROOVE, f, [(s - w / 2 + .07, y0 + .07), (s + w / 2 - .07, y0 + .07), (s + w / 2 - .07, y1 - .07),
                              (s - w / 2 + .07, y1 - .07), (s - w / 2 + .07, y0 + .07)], .05, .025, back=False)


def window(m, f, s, y, w, h, deep=.26, under=None, door=False, panes=4, head=True, rich=True, leaves=2):
    """What stands round an opening; returns the opening for Side.wall. `under`: bottom of the field below the sill."""
    if m.full:
        sash(m, f, s, y, w, h, deep, panes=panes, door=door, leaves=leaves)
        if not door:
            f.block(m, WINE, s - w / 2 - .06, s + w / 2 + .06, y - .07, y + .025, -deep, .07, back=False)
    if head:
        hood(m, f, s, y + h, w, rich=rich)
    if under is not None and m.full:
        panel(m, f, s, under, y - .12, w + .1)
    return Hole(s, y, w, h, back=GLASS, deep=deep)


CONSOLE = [(0, 0), (1.0, 0), (1.06, -.12), (1.0, -.3), (.8, -.36), (.52, -.5), (.36, -.72), (.3, -.96), (.27, -1.2), (0, -1.26)]
SMALL = [(0, 0), (1.0, 0), (1.02, -.1), (.92, -.24), (.42, -.24), (.25, -.36), (.2, -.6), (0, -.64)]


def console(m, foot, out, y, reach, width, tall=1.0, profile=CONSOLE, flower=True):
    """A scrolled bracket: `foot` on the wall, `out` the unit direction away from it, `y` its top."""
    side = (-out[1], out[0])
    pt = lambda o, h, w: (foot[0] + out[0] * (o * reach - .04) + side[0] * w, Z + y + h * tall,
                          foot[1] + out[1] * (o * reach - .04) + side[1] * w)
    if not m.full:
        profile = [(0, 0), (1.0, 0), (.9, -.3), (0, profile[-1][1])]
    for w, k in ((width / 2, 1), (-width / 2, -1)):
        for tri in triangulate(profile):
            m.face(WHITE, [pt(o, h, w) for o, h in tri], (side[0] * k, 0, side[1] * k))
    for (o0, h0), (o1, h1) in zip(profile[1:], profile[2:]):
        n = (h0 - h1, o1 - o0)                              # the front turns out and down
        m.face(WHITE, [pt(o0, h0, -width / 2), pt(o0, h0, width / 2), pt(o1, h1, width / 2), pt(o1, h1, -width / 2)],
               (out[0] * n[0], n[1], out[1] * n[0]))
    if m.full:                                              # the back shows where a bracket stands askew on its wall
        low = profile[-1][1]
        m.face(WHITE, [pt(0, 0, -width / 2), pt(0, 0, width / 2), pt(0, low, width / 2), pt(0, low, -width / 2)],
               (-out[0], 0, -out[1]))
    if m.full and flower:
        f = Frame((foot[0] + out[0] * reach - side[0], foot[1] + out[1] * reach - side[1]),
                  (foot[0] + out[0] * reach + side[0], foot[1] + out[1] * reach + side[1]))
        if f.n[0] * out[0] + f.n[1] * out[1] < 0:
            f = Frame(f.b, f.a)
        for h in (-.1, -.3):
            bud(m, f, 0, Z + y + h * tall, width * .42, .09, .03, .06)
            m.face(WHITE, [f.p(width * .42 * math.cos(k * math.pi / 3), Z + y + h * tall + .09 * math.sin(k * math.pi / 3), .03)
                           for k in range(6)], (-out[0], 0, -out[1]))


def coffer(m, c, along, y, half, across):
    """A framed field with a round flower on the soffit, turned down."""
    side = (-along[1], along[0])
    pt = lambda u, v, d=0.0: (c[0] + along[0] * u + side[0] * v, Z + y - d, c[1] + along[1] * u + side[1] * v)
    for a, b in ((half, across), (half - .09, across - .09)):
        ring = [(-a, -b), (a, -b), (a, b), (-a, b)]
        for (u0, v0), (u1, v1) in zip(ring, ring[1:] + ring[:1]):
            k = 1 - .035 / math.hypot(a, b)
            m.face(GROOVE, [pt(u0, v0, .02), pt(u1, v1, .02), pt(u1 * k, v1 * k, .02), pt(u0 * k, v0 * k, .02)], DOWN)
    r = min(half, across) * .55
    disc = [(r * math.cos(k * math.pi / 5), r * math.sin(k * math.pi / 5)) for k in range(10)]
    for (u0, v0), (u1, v1) in zip(disc, disc[1:] + disc[:1]):
        m.face(WHITE, [pt(u0, v0, .01), pt(u1, v1, .01), pt(u1 * .75, v1 * .75, .06), pt(u0 * .75, v0 * .75, .06)],
               (along[0] * u0 + side[0] * v0, -.5, along[1] * u0 + side[1] * v0))
    m.face(GROOVE, [pt(u * .75, v * .75, .06) for u, v in disc], DOWN)
    m.face(WHITE, [pt(u * .5, v * .5, .08) for u, v in disc], DOWN)


__all__ = [k for k in dir() if not k.startswith('_')]
