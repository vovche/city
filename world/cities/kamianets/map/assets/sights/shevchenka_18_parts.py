"""Parts of the houses at Shevchenka street 18 and 25: a wall line, sunk windows, balconies, mouldings, hipped roofs.

A Wall runs from its left end as seen from outside: `s` metres to the right, `o` metres out; heights are those of the
map.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, shade, triangulate

GLASS, WHITE, BROWN, IRON = 'glass__39434a', 'plain__e4e7e8', 'wood_planks__6e3f28', 'metal_painted__2a2b2d'
LEDGE, REVEAL, ZINC = 'stone_plinth__8f8579', 'plaster_worn__d9d4cc', 'metal_painted__9aa3a8'
SLAB = 'stone_plinth__8a857b'


class Wall:
    """The straight line of a wall between (x, z) points a and b."""

    def __init__(self, a, b):
        self.f = Frame(a, b)
        self.length, self.out, self.d = self.f.length, self.f.out, self.f.d

    def at(self, s, o=0.0):
        return self.f.at(s - self.length / 2, o)

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, y, z

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        self.f.block(m, mat, s0 - self.length / 2, s1 - self.length / 2, y0, y1, o0, o1)

    def bar(self, m, mat, s0, s1, y0, y1, o0, o1):
        """A block whose lower end nobody sees."""
        m.box(mat, self.at((s0 + s1) / 2, (o0 + o1) / 2), self.d, (s1 - s0) / 2, (o1 - o0) / 2, y0, y1)

    def rod(self, m, mat, s0, s1, y0, y1, o0, o1, seen):
        """A bar of a frame, only the sides that show: f front, l left, r right, u top, d underside."""
        p, d, out = self.p, self.d, self.out
        for side, ring, way in (
                ('f', (p(s0, y0, o1), p(s1, y0, o1), p(s1, y1, o1), p(s0, y1, o1)), out),
                ('l', (p(s0, y0, o0), p(s0, y0, o1), p(s0, y1, o1), p(s0, y1, o0)), (-d[0], 0, -d[1])),
                ('r', (p(s1, y0, o0), p(s1, y0, o1), p(s1, y1, o1), p(s1, y1, o0)), (d[0], 0, d[1])),
                ('u', (p(s0, y1, o0), p(s0, y1, o1), p(s1, y1, o1), p(s1, y1, o0)), UP),
                ('d', (p(s0, y0, o0), p(s0, y0, o1), p(s1, y0, o1), p(s1, y0, o0)), DOWN)):
            if side in seen:
                m.face(mat, list(ring), way)

    def solid(self, m, y0, y1, s0=0.0, s1=None, o=-.25):
        m.solid(self.at(s0, o), self.at(self.length if s1 is None else s1, o), .26, y0, y1)

    def face(self, m, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=REVEAL):
        """A stretch of plaster; `holes` are rows (s0, s1, y0, y1, back, depth)."""
        mid = (s0 + s1) / 2
        cut = [Hole((a + b) / 2 - mid, lo, b - a, hi - lo, back=back, deep=deep) for a, b, lo, hi, back, deep in holes]
        m.panel(mat, self.at(s0, o), self.at(s1, o), y0, y1, cut, edge=edge)

    def shape(self, m, mat, ring, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.length / 2, y) for s, y in ring], o, deep)

    def line(self, m, mat, points, width=.03):
        """Bars through the points (s, y, o)."""
        for a, b in zip(points, points[1:]):
            m.beam(mat, self.p(*a), self.p(*b), width)


def window(m, w, s, half, lo, hi, style=WHITE, o=0.0, bar=0.0, sill=LEDGE, lip=(.12, .085, .13)):
    """A sunk window of two leaves; `bar`: share of the height under a crossbar; `lip`: how far the sill passes the
    opening, its thickness, its depth before the wall. Returns the opening for Wall.face."""
    a, b, back, front = s - half, s + half, o - .22, o - .13
    if m.full:
        for u, v, seen in ((a, a + .08, 'fr'), (b - .08, b, 'fl'), (s - .05, s + .05, 'flr')):
            w.rod(m, style, u, v, lo, hi, back, front, seen)
        for y, seen in ((lo, 'fu'), (hi - .08, 'fd'), *(((lo + (hi - lo) * bar, 'fud'),) if bar else ())):
            w.rod(m, style, a + .08, b - .08, y, y + .08, back, front - .012, seen)
        if sill:
            w.block(m, sill, a - lip[0], b + lip[0], lo - .005 - lip[1], lo - .005, o, o + lip[2])
    else:
        w.shape(m, style, [(s - .07, lo), (s + .07, lo), (s + .07, hi), (s - .07, hi)], o + .07)
    return a, b, lo, hi, GLASS, .24


def door(m, w, s, half, lo, hi, style=BROWN, light=0.0, o=0.0):
    """A door leaf with two sunk panels, a pane over it when `light` is its height. Returns the opening."""
    a, b, top = s - half, s + half, hi - light
    if m.full:
        w.block(m, shade(style, 1.12), a, b, lo, top, o - .24, o - .18)
        for u, v in ((a, a + .09), (b - .09, b)):
            w.block(m, style, u, v, lo, hi, o - .22, o - .12)
        for y0, y1 in ((lo, lo + .2), (lo + (top - lo) * .45, lo + (top - lo) * .55), (top - .12, top)):
            w.block(m, style, a + .09, b - .09, y0, y1, o - .22, o - .13)
        w.block(m, IRON, b - .17, b - .14, lo + .95, lo + 1.15, o - .13, o - .08)
    return a, b, lo, hi, GLASS if light else shade(style, .8), .25


def moulding(m, w, mat, rows, s0, s1, turn=(1, 1)):
    """A profile [(o, y), ...] along the wall; `turn`: how its ends follow the corners (1 out, -1 in, 0 flat)."""
    for (o0, y0), (o1, y1) in zip(rows, rows[1:]):
        a = [w.p(s0 - turn[0] * o, y, o) for o, y in ((o0, y0), (o1, y1))]
        b = [w.p(s1 + turn[1] * o, y, o) for o, y in ((o1, y1), (o0, y0))]
        side = (y1 - y0, o0 - o1)
        m.face(mat, a + b, (w.out[0] * side[0], side[1] or -1e-6, w.out[2] * side[0]))
    for s, sign, t in ((s0, -1, turn[0]), (s1, 1, turn[1])):
        if not t:
            ring = [w.p(s, y, o) for o, y in (*rows, (-.02, rows[-1][1]), (-.02, rows[0][1]))]
            flat = [(o, y) for o, y in (*rows, (-.02, rows[-1][1]), (-.02, rows[0][1]))]
            for tri in triangulate(flat):
                m.face(mat, [ring[flat.index(q)] for q in tri], (w.d[0] * sign, 0, w.d[1] * sign))


def pipe(m, w, s, top, low, over=.5, mat=ZINC):
    """A rainwater pipe: a funnel at the eaves, a bend to the wall, a shoe over the pavement."""
    if not m.full:
        w.line(m, mat, [(s, top - .6, .1), (s, low, .1)], .11)
        return
    w.line(m, mat, [(s, top, over), (s, top - .2, over), (s, top - .75, .1), (s, low + .35, .1),
                    (s, low + .15, .28)], .11)
    w.block(m, mat, s - .12, s + .12, top - .1, top + .08, over - .1, over + .12)
    for k in range(3):
        y = low + 1.2 + (top - low - 2.4) * k / 2
        w.block(m, IRON, s - .08, s + .08, y, y + .04, -.02, .17)


def brackets(m, w, s0, s1, y, mat, out=.95):
    """Two curved consoles under a slab."""
    if not m.full:
        return
    side = [(-.02, y), (out, y), (out, y - .1), (out * .75, y - .2), (out * .4, y - .24), (.16, y - .4),
            (-.02, y - .45)]
    for s in (s0 + .42, s1 - .42):
        for q, sign in ((s - .1, -1), (s + .1, 1)):
            for tri in triangulate(side):
                m.face(mat, [w.p(q, h, o) for o, h in tri], (w.d[0] * sign, 0, w.d[1] * sign))
        for (o0, y0), (o1, y1) in zip(side[1:], side[2:]):
            m.face(mat, [w.p(s - .1, y0, o0), w.p(s + .1, y0, o0), w.p(s + .1, y1, o1), w.p(s - .1, y1, o1)],
                   (w.out[0] * (y0 - y1), o1 - o0, w.out[2] * (y0 - y1)))


def slab(m, w, s0, s1, floor, out, mat=SLAB):
    """A concrete slab with a thin nosing."""
    w.block(m, mat, s0, s1, floor - .16, floor, -.02, out)
    if m.full:
        w.block(m, shade(mat, 1.15), s0 - .05, s1 + .05, floor - .06, floor + .015, -.02, out + .05)


def sides(s0, s1, out):
    """The three free edges of a balcony as pairs of points (s, o)."""
    return ((s0, 0), (s0, out)), ((s0, out), (s1, out)), ((s1, out), (s1, 0))


def iron_balcony(m, w, s0, s1, floor, out=1.0, paint=IRON, frame=0.0, step=.13, mesh=None):
    """An open balcony: bars between two rails; `frame`: height of the thin rods for washing lines,
    `mesh`: the paint of a net behind the bars."""
    slab(m, w, s0, s1, floor, out)
    i, e, far = s0 + .06, s1 - .06, out - .06
    for (a, p), (b, q) in sides(i, e, far):
        for y, wide in ((.12, .035), (.98, .05)) if m.full else ((.98, .06),):
            w.line(m, paint, [(a, floor + y, p), (b, floor + y, q)], wide)
        count = max(2, round(math.dist((a, p), (b, q)) / step)) if m.full else 0
        for k in range(1, count):
            t = k / count
            s, o = a + (b - a) * t, p + (q - p) * t
            w.line(m, paint, [(s, floor + .12, o), (s, floor + .98, o)], .022)
        for k in range(1, 9) if mesh and m.full else ():
            w.line(m, mesh, [(a, floor + .12 + .095 * k, p), (b, floor + .12 + .095 * k, q)], .012)
    for s in (i, e) if m.full else ():
        w.line(m, paint, [(s, floor, far), (s, floor + (frame or 1.0), far)], .035)
        if frame:
            w.line(m, paint, [(s, floor + frame, far), (s, floor + frame, 0)], .025)
    if frame and m.full:
        w.line(m, paint, [(i, floor + frame, far), (e, floor + frame, far)], .025)
    m.solid(w.at(s0, out - .08), w.at(s1, out - .08), .08, floor, floor + 1)


def rim(m, mat, sheet, thick):
    """The edges of a sheet of four points, given round about from the left corner before the wall."""
    c = [sum(p[k] for p in sheet) / 4 for k in range(3)]
    for a, b in zip(sheet, sheet[1:] + sheet[:1]):
        away = ((a[0] + b[0]) / 2 - c[0], 0, (a[2] + b[2]) / 2 - c[2])
        m.face(mat, [a, b, (b[0], b[1] - thick, b[2]), (a[0], a[1] - thick, a[2])], away)


def closed_balcony(m, w, s0, s1, floor, top, clad, frame, out=1.0, bar=True, roof=True, ribs=.16):
    """A balcony closed in with panes over a ribbed parapet, under a sheet-metal roof."""
    slab(m, w, s0, s1, floor, out)
    sill = floor + 1.0
    w.block(m, clad, s0 + .02, s1 - .02, floor - .02, sill, -.02, out - .02)
    w.block(m, GLASS, s0 + .07, s1 - .07, sill, top - .05, -.02, out - .07)
    if roof:
        sheet = [w.p(s, y, o) for s, y, o in ((s0 - .12, top - .06, out + .2), (s1 + .12, top - .06, out + .2),
                                             (s1 + .12, top + .16, -.02), (s0 - .12, top + .16, -.02))]
        for side, drop in ((UP, 0), (DOWN, .035)):
            m.face('roof_tin__4d4a48', [(x, y - drop, z) for x, y, z in sheet], side)
        rim(m, 'roof_tin__4d4a48', sheet, .035)
        for k in range(round((s1 - s0) / .2) if m.full else 0):
            s = s0 + .2 * k
            w.line(m, 'roof_tin__403d3b', [(s, top - .05, out + .2), (s, top + .165, .02)], .05)
    w.block(m, frame, s0 + .02, s1 - .02, top - .1, top - .02, -.02, out - .02)
    for (a, p), (b, q) in sides(s0 + .05, s1 - .05, out - .05) if m.full else ():
        long = math.dist((a, p), (b, q))
        for y in (sill + .03, *((sill + (top - sill) * .68,) if bar else ())):
            w.line(m, frame, [(a, y, p), (b, y, q)], .08)
        count = max(1, round(long / .55))
        for k in range(count + 1):
            t = k / count
            s, o = a + (b - a) * t, p + (q - p) * t
            w.line(m, frame, [(s, sill, o), (s, top - .06, o)], .08)
    if m.full and ribs:
        for k in range(round((s1 - s0 - .1) / ribs)):
            s = s0 + .05 + ribs * k
            w.rod(m, shade(clad, 1.08), s, s + ribs * .55, floor + .03, sill - .03, out - .03, out + .012, 'flru')
        for k in range(round((out - .1) / ribs)):
            o = .06 + ribs * k
            for a, b in ((s0 - .012, s0 + .03), (s1 - .03, s1 + .012)):
                w.bar(m, shade(clad, 1.08), a, b, floor + .03, sill - .03, o, o + ribs * .55)


def clip(poly, side):
    """The part of a convex polygon where side(p) >= 0; `side` is linear."""
    out = []
    for p, q in zip(poly, poly[1:] + poly[:1]):
        a, b = side(p), side(q)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            t = a / (a - b)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(out, out[1:] + out[:1]))
    return out if len(out) > 2 and abs(area) > .004 else []


def hips(m, mat, plan, rects, y, pitch):
    """Hipped roofs of one pitch over boxes (u0, u1, v0, v1) of a plan, cut where they meet: only the highest shows."""
    slopes = [(lambda p, k=k, c=c, g=g: (p[k] - c) * g) for r in rects
              for k, c, g in ((0, r[0], 1), (0, r[1], -1), (1, r[2], 1), (1, r[3], -1))]
    groups = [slopes[k:k + 4] for k in range(0, len(slopes), 4)]
    for i, (u0, u1, v0, v1) in enumerate(rects):
        for n, high in enumerate(groups[i]):
            whole = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for j, other in enumerate(groups[i]):
                whole = clip(whole, lambda p: other(p) - high(p)) if whole and j != n else whole
            parts = [whole] if whole else []
            for j, group in enumerate(groups):
                if j != i:
                    parts = [q for part in parts for q in lower(part, group, high, 1e-6 if j < i else -1e-6)]
            for part in parts:
                m.face(mat, [(plan(*p)[0], y + high(p) * pitch, plan(*p)[1]) for p in part], UP)


def lower(part, group, high, tie):
    """Pieces of a slope that no slope group of another box covers."""
    out = []
    for other in group:
        out.append(clip(part, lambda p: high(p) - other(p) - tie))
        part = clip(part, lambda p: other(p) - high(p) + tie)
        if not part:
            break
    return [q for q in out if q]
