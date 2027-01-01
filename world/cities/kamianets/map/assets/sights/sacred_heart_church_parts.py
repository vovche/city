"""Parts of the Sacred Heart church: its axes, windows with straight pointed tops, bell-shaped gables and their roofs.

at(u, v): `u` metres from the front of the towers back to the west along the axis, `v` metres south of the axis.
Heights h are metres over the ground at the front (Y); the walls of a side are drawn through `South` and `North`.
"""
import math

from nevsky_parts import collar, offset, prism
from sight_kit import Frame, Hole

X0, Z0, Y = -148.8, -1864.28, 106.7
WHITE, YELLOW, PLINTH = 'plaster_worn__eceef1', 'plaster_worn__ebdd93', 'stone_plinth__8d8f92'
TILE, SHEET, SLATE = 'roof_metal_tile__4a4d55', 'roof_tin__3d4047', 'roof_slate__555860'
SOFFIT, BROWN, GLASS = 'wood_planks__9a5530', 'wood_raw__6e4028', 'glass__2a333d'
STEEL, IRON, DOOR = 'metal_painted__c9ccd0', 'metal_painted__222327', 'wood_planks__4c2f22'
GUTTER = 'metal_painted__33363c'

# Half width (share), height of the bell-shaped gables from the eave to the flat top, right half.
BELL = ((1.0, 7.12), (.985, 7.62), (.87, 7.78), (.76, 8.05), (.65, 8.5), (.56, 9.05), (.47, 9.5), (.35, 9.9),
        (.22, 10.35),
        (.12, 10.9))


def at(u, v):
    return X0 - u, Z0 + v


def ring(*points):
    """An outline of (u, v) turned so that every side is seen from outside left to right."""
    pts = [at(*p) for p in points]
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(pts, pts[1:] + pts[:1]))
    return pts if area < 0 else pts[::-1]


def east(u, v0, v1):
    """A wall that looks to the road; its s runs from south to north."""
    return Frame(at(u, max(v0, v1)), at(u, min(v0, v1)))


def west(u, v0, v1):
    return Frame(at(u, min(v0, v1)), at(u, max(v0, v1)))


class Flank:
    """One long side: k = 1 the south, -1 the north. s(u) is the place along the frame of a wall `v` from the axis."""

    def __init__(self, k):
        self.k = k

    def wall(self, u0, u1, v):
        u0, u1 = sorted((u0, u1))
        return Frame(at(u1, v), at(u0, v)) if self.k > 0 else Frame(at(u0, -v), at(u1, -v))

    def s(self, f, u):
        x = at(u, 0)[0]
        return (x - f.c[0]) * f.d[0]


class Peak(Hole):
    """An opening under two straight slopes, `arch` high."""

    def top(self, grow=0.0, steps=6):
        half, spring = self.w / 2 + grow, self.y + self.h - self.arch
        return [(self.s + half, spring + grow * .45), (self.s, spring + self.arch + grow * 1.2),
                (self.s - half, spring + grow * .45)]


def outline_of(hole, grow):
    return [(hole.s - hole.w / 2 - grow, hole.y - grow * .6), (hole.s + hole.w / 2 + grow, hole.y - grow * .6),
            *hole.top(grow)]


def window(m, f, s, y0, y1, w, peak=.3, grow=.2, rows=1, deep=.26, frame=True, back=GLASS, sill=True):
    """A pointed window in a yellow frame with a brown sash; gives the hole for the wall."""
    hole = Peak(s, y0, w, y1 - y0, peak, back=back, deep=deep)
    if not m.full:
        f.shape(m, YELLOW, outline_of(hole, grow), .025)
        return hole
    surround(m, f, hole, grow)
    if frame:
        sash(m, f, hole, rows, -deep + .05)
    if sill:
        f.block(m, GUTTER, s - w / 2 - .02, s + w / 2 + .02, y0 - .03, y0 + .02, -deep + .05, .1)
    return hole


def surround(m, f, hole, grow, o=.07, mat=YELLOW):
    """The raised frame round an opening, mitred at its corners."""
    inner = [(hole.s - hole.w / 2, hole.y), (hole.s + hole.w / 2, hole.y), *hole.top()]
    band(m, f, mat, inner, outline_of(hole, grow), o)


def band(m, f, mat, inner, outer, o, close=True, back=0.0):
    """A flat band between two outlines (s, y) with the same corners, `o` before the wall, both edges seen."""
    pairs = list(zip(inner, outer))
    for (a, b), (c, d) in zip(pairs, pairs[1:] + pairs[:1] if close else pairs[1:]):
        m.face(mat, [f.p(*a, o), f.p(*c, o), f.p(*d, o), f.p(*b, o)], f.out)
        mid = lambda p, q, r, t: ((r[0] + t[0] - p[0] - q[0]) / 2, (r[1] + t[1] - p[1] - q[1]) / 2)
        for p, q, away in ((a, c, mid(b, d, a, c)), (b, d, mid(a, c, b, d))):
            if math.dist(p, q) < 1e-6:
                continue
            n = (q[1] - p[1], p[0] - q[0])
            sign = 1 if n[0] * away[0] + n[1] * away[1] > 0 else -1
            m.face(mat, [f.p(*p, back), f.p(*q, back), f.p(*q, o), f.p(*p, o)],
                   (f.d[0] * n[0] * sign, n[1] * sign, f.d[1] * n[0] * sign))


def sash(m, f, hole, rows, o):
    """Brown bars inside an opening: a rim, `rows` panes one above the other."""
    if not m.full:
        return
    rim = [(hole.s - hole.w / 2, hole.y), (hole.s + hole.w / 2, hole.y), *hole.top()]
    c = (hole.s, hole.y + hole.h / 2)
    inner = [(s + (.055 if s < c[0] - .01 else -.055 if s > c[0] + .01 else 0), y + (.06 if y < c[1] else -.06)) for s,
             y in rim]
    band(m, f, BROWN, inner, rim, o, back=o - .04)
    high = hole.h - hole.arch
    for k in range(1, rows):
        y = hole.y + high * k / (rows - 1 if rows > 2 else rows)
        f.block(m, BROWN, hole.s - hole.w / 2 + .05, hole.s + hole.w / 2 - .05, y - .05, y + .05, o - .04, o)


def brick(m, mat, f, s0, s1, y0, y1, o, back=0.0, under=True):
    """A stone or a small piece of trim on a wall: a box without its hidden back."""
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.out)
    for s, k in ((s0, -1), (s1, 1)):
        m.face(mat, [f.p(s, y0, back), f.p(s, y0, o), f.p(s, y1, o), f.p(s, y1, back)], (f.d[0] * k, 0, f.d[1] * k))
    for y, k in ((y1, 1), (y0, -1)) if under else ((y1, 1),):
        m.face(mat, [f.p(s0, y, back), f.p(s1, y, back), f.p(s1, y, o), f.p(s0, y, o)], (0, k, 0))


def pilaster(m, f, s, w, y0, y1, o=.09, cap=True, mat=YELLOW):
    """A flat yellow strip, with a small capital of two courses."""
    if not m.full:
        f.wall(m, mat, s - w / 2, s + w / 2, y0, y1, .03)
        return
    f.block(m, mat, s - w / 2, s + w / 2, y0, y1, -.04, o)
    if cap:
        f.block(m, mat, s - w / 2 - .05, s + w / 2 + .05, y1 - .3, y1 - .2, -.03, o + .05)
        f.block(m, mat, s - w / 2 - .09, s + w / 2 + .09, y1 - .2, y1 - .06, -.02, o + .1)


def bell(half, lift=0.0, grow=0.0):
    """The whole outline of a bell-shaped gable, left to right."""
    right = [(half * t + grow, Y + h + lift) for t, h in BELL]
    return [(-s, y) for s, y in right] + right[::-1]


def bell_gable(m, f, half, deep, mat=WHITE):
    """The gable wall, its dark sheet cover and the tiled roof of the same shape, `deep` metres back."""
    line = bell(half)
    f.shape(m, mat, [(half, Y + 7.03), *line[::-1], (-half, Y + 7.03)][::-1], 0, .3)
    if m.full:
        inner = [(s * .955, y - .13) for s, y in line]
        band(m, f, YELLOW, inner, line, .06, close=False)
    cover, low = bell(half, .08, .12), bell(half, -.08, .04)
    for (a, b), (c, d) in zip(zip(line, line[1:]), zip(cover, cover[1:])) if m.full else ():
        m.face(SHEET, [f.p(*a, -.1), f.p(*b, -.1), f.p(*d, -.1), f.p(*c, -.1)], f.out)
    sweep(m, f, SHEET, cover, .16, -.85, .07)
    sweep(m, f, TILE, low, -.85, -deep, 0)
    for (a, b), (c, d) in zip(zip(cover, cover[1:]), zip(low, low[1:])) if m.full else ():
        m.face(SHEET, [f.p(*a, -.85), f.p(*b, -.85), f.p(*d, -.85), f.p(*c, -.85)], tuple(-v for v in f.out))


def sweep(m, f, mat, line, o0, o1, thick):
    """A sheet over an outline (s, y), from o0 back to o1; `thick`: its front edge."""
    if not m.full:
        line = line[::2] + line[-1:] if len(line) % 2 == 0 else line[::2]
    for a, b in zip(line, line[1:]):
        out = (-(b[1] - a[1]) * f.d[0], b[0] - a[0], -(b[1] - a[1]) * f.d[1])
        m.face(mat, [f.p(*a, o0), f.p(*b, o0), f.p(*b, o1), f.p(*a, o1)], out)
        if thick:
            m.face(mat, [f.p(*a, o0), f.p(*b, o0), f.p(b[0], b[1] - thick, o0), f.p(a[0], a[1] - thick, o0)], f.out)
            m.face(mat, [f.p(a[0], a[1] - thick, o0), f.p(b[0], b[1] - thick, o0), f.p(b[0], b[1] - thick, o1),
                         f.p(a[0], a[1] - thick, o1)], tuple(-v for v in out))


def octagon(c, half, cut):
    """A square with cut corners round the point c = (u, v)."""
    e, (u, v) = half - cut, c
    pts = ((-half, -e), (-half, e), (-e, half), (e, half), (half, e), (half, -e), (e, -half), (-e, -half))
    return ring(*((u + a, v + b) for a, b in pts))


def eave(m, body, o, y, up, drop=.16):
    """Boards under a roof edge that stands `o` out: y is the height of the edge, `up` their rise inwards."""
    edge = offset(body, o)
    prism(m, SHEET, edge, y - drop, y)
    collar(m, SOFFIT, body, edge, y - drop, y - drop + up, -1)
    return edge


def pipe(m, points, r=.1):
    """A rain pipe through (x, y, z) points."""
    if m.full:
        for a, b in zip(points, points[1:]):
            m.beam(GUTTER, a, b, r)
