"""Parts of the college of food industry: walls with sunk windows, mouldings swept round the building, pipes, roofs.

Heights are metres over ZERO (see food_college.py): the sills of the ground floor lie at 4.88, those of the upper floor
at 9.85. A place on a wall is `s` metres from its left end as seen from outside.
"""
import math

from shapely.geometry import Polygon

from sight_kit import UP, Frame, Hole, triangulate

YELLOW, PEACH, PALE = 'plaster_worn__dfb668', 'plaster_worn__dba768', 'plaster_worn__e9e4ba'
WHITE, FRAMING = 'plaster_worn__e3e1d6', 'plaster_worn__efeee8'
FOOTING, RUBBLE = 'plaster_worn__5a342b', 'stone_rubble__95796d'
PLASTIC, BROWN, OCHRE = 'plain__e8ebec', 'wood_planks__4a2a22', 'wood_planks__9a5c30'
GLASS, GLASS_DARK, DARK = 'glass__3a4650', 'glass__2a3238', 'plain__15130f'
ZINC, RUST, LEAD = 'metal_painted__a6abae', 'metal_painted__5b3128', 'roof_tin__7d7f80'
IRON, CONCRETE = 'metal_painted__3a3434', 'stone_plinth__8d8b84'
RED, SLATE, EDGE = 'roof_tin__7c3a44', 'roof_slate__99948b', 'metal_painted__4a4845'
CORNICE = [(0, 12.4), (.1, 12.4), (.1, 12.62), (.17, 12.66), (.24, 12.86), (.4, 13.0), (.4, 13.22), (.44, 13.24)]
BELT = [(0, 8.7), (.05, 8.72), (.05, 8.86), (.12, 8.94), (.12, 9.07), (0, 9.14)]
EAVE, OVER, PITCH = 13.36, .78, .4


class Wall:
    """One wall of the building; `y` is the height of the zero line, `f` the frame behind."""

    def __init__(self, a, b, y):
        self.a, self.b, self.y, self.f = a, b, y, Frame(a, b)
        self.length, self.d, self.out = self.f.length, self.f.d, self.f.out

    def at(self, s, o=0.0):
        return self.f.at(s - self.length / 2, o)

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, self.y + y, z

    def spot(self, s, y, o=0.0):
        """The same place in the order of a deck: x, z, height."""
        return (*self.at(s, o), self.y + y)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        h = self.length / 2
        self.f.block(m, mat, s0 - h, s1 - h, self.y + y0, self.y + y1, o0, o1)

    def plane(self, m, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=None):
        mid = (s0 + s1) / 2
        for h in holes:
            h.s, h.y = h.s - mid, h.y + self.y
        m.panel(mat, self.at(s0, o), self.at(s1, o), self.y + y0, self.y + y1, holes, edge=edge)

    def shape(self, m, mat, points, o, deep=0.0):
        h = self.length / 2
        self.f.shape(m, mat, [(s - h, self.y + y) for s, y in points], o, deep)

    def beam(self, m, mat, p, q, width, height=None):
        """A bar between two places (s, y, o)."""
        m.beam(mat, self.p(*p), self.p(*q), width, height)

    def solid(self, m, s0, s1, y0, y1, o0=-.6, o1=.1):
        o = (o0 + o1) / 2
        m.solid(self.at(s0, o), self.at(s1, o), (o1 - o0) / 2, self.y + y0, self.y + y1)

    def ground(self, grade, s, o=.5):
        return grade(*self.at(s, o)) - self.y


def window(m, w, s, y, wide=1.1, high=2.1, paint=PLASTIC, o=0.0, deep=.32, light=.33, trim=False, plain=False):
    """A sunk window of two leaves under a light; returns its Hole. `trim`: the white surround of the front."""
    a, b, top = s - wide / 2, s + wide / 2, y + high
    if trim and m.full:
        for s0, s1, y0, y1 in ((a - .2, a, y - .02, top + .2), (b, b + .2, y - .02, top + .2), (a, b, top, top + .2)):
            w.block(m, FRAMING, s0, s1, y0, y1, o - .01, o + .05)
        w.block(m, FRAMING, a - .26, b + .26, top + .2, top + .25, o - .01, o + .08)
    elif trim:
        w.block(m, FRAMING, a - .2, b + .2, y, top + .2, o - .02, o + .014)
    if m.full:
        glass, front = o - deep, o - deep + .07
        rows = [(a, a + .075, y, top), (b - .075, b, y, top), (s - .05, s + .05, y, top)]
        rows += [(a, b, y, y + .075), (a, b, top - .075, top)]
        if light:
            rows.append((a, b, top - high * light - .035, top - high * light + .035))
        for s0, s1, y0, y1 in rows[2:3] if plain else rows:
            w.block(m, paint, s0, s1, y0, y1, glass - .01, front)
        if not plain:
            w.block(m, LEAD if not trim else FRAMING, a - .05, b + .05, y - .05, y + .012, glass, o + .07)
    return Hole(s, y, wide, high, back=GLASS_DARK if paint == BROWN else GLASS, deep=deep)


def blind(m, w, s, y, wide, high, mat):
    """A walled-up window: a shallow niche."""
    return Hole(s, y, wide, high, back=mat if m.full else shade_of(mat), deep=.16)


def shade_of(mat, by=.86):
    name, c = mat.split('__')
    return f'{name}__' + ''.join(f'{round(int(c[k:k + 2], 16) * by):02x}' for k in (0, 2, 4))


def corner(prev, here, after, o, first, last):
    """The point `o` metres out of a corner of a path; at its ends square to the wall."""
    unit = lambda p, q: ((q[0] - p[0]) / math.dist(p, q), (q[1] - p[1]) / math.dist(p, q))
    d, e = unit(prev, here) if not first else None, unit(here, after) if not last else None
    d, e = d or e, e or d
    n, k = (-d[1], d[0]), (-e[1], e[0])
    share = o / max(.2, 1 + n[0] * k[0] + n[1] * k[1])
    return here[0] + (n[0] + k[0]) * share, here[1] + (n[1] + k[1]) * share


def sweep(m, mat, path, rows, y, closed=False):
    """A moulding [(out, height), ...] from bottom to top along the walls of `path`, mitred at the corners."""
    count = len(path)
    if not m.full and len(rows) > 3:
        rows = [rows[0], max(rows, key=lambda r: (r[0], r[1])), rows[-1]]
    lines = [[corner(path[k - 1], path[k], path[(k + 1) % count], o, not closed and k == 0,
                     not closed and k == count - 1) for k in range(count)] for o, _ in rows]
    for k in range(count if closed else count - 1):
        j = (k + 1) % count
        f = Frame(path[k], path[j])
        for r in range(len(rows) - 1):
            (o0, y0), (o1, y1) = rows[r:r + 2]
            out = (f.n[0] * (y1 - y0), o0 - o1, f.n[1] * (y1 - y0))
            m.face(mat, [(p[0], y + h, p[1]) for p, h in ((lines[r][k], y0), (lines[r][j], y0), (lines[r + 1][j], y1),
                                                          (lines[r + 1][k], y1))], out)


def eaves(m, path, y, closed=False, base=EAVE, edge=EDGE):
    """The boarded underside and the thin edge of a roof."""
    sweep(m, WHITE, path, [(.3, base - .13), (OVER, base - .12)], y, closed)
    sweep(m, edge, path, [(OVER, base - .12), (OVER, base)], y, closed)


def rafters(m, w, s0, s1):
    """Ends of the rafters under the older roofs (photographs 00, 03, 07)."""
    if m.full:
        count = round((s1 - s0) / 1.45)
        for k in range(count + 1):
            s = s0 + (s1 - s0) * k / count
            w.block(m, 'wood_raw__4d443c', s - .06, s + .06, EAVE - .3, EAVE - .115, .36, OVER - .04)


def pipe(m, w, s, low, mat=ZINC, o=0.0, top=EAVE - .1, out=OVER):
    """A downpipe with a swan neck under the gutter and a shoe."""
    wall, r = o + .12, .12
    points = [(s, top, out - .02), (s, top - .22, out - .06), (s, top - 1.0, wall), (s, low + .35, wall),
              (s, low, wall + .2)]
    for p, q in zip(points, points[1:]):
        w.beam(m, mat, p, q, r)
    if m.full:
        w.block(m, mat, s - .13, s + .13, top - .08, top + .12, out - .14, out + .1)
        for y in range(int(low) + 2, int(top) - 1, 2):
            w.block(m, IRON, s - .09, s + .09, y, y + .035, o, wall + .08)


class Rect:
    """A hipped roof over a rectangle of the plan grid (u, v): slopes rise from `base` at the edge of the eaves."""

    def __init__(self, u0, u1, v0, v1, mat, base=EAVE, over=OVER):
        self.box, self.mat, self.base = (u0 - over, u1 + over, v0 - over, v1 + over), mat, base
        self.over = over

    def sides(self):
        """The four planes as (a, b, c): height = a u + b v + c."""
        u0, u1, v0, v1 = self.box
        k, h = PITCH, self.base
        return (k, 0, h - k * u0), (-k, 0, h + k * u1), (0, k, h - k * v0), (0, -k, h + k * v1)

    def ring(self, inset=0.0):
        u0, u1, v0, v1 = (b + inset * k for b, k in zip(self.box, (1, -1, 1, -1)))
        return [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]


def cut(ring, plane, other, eps):
    """The part of a ring where `plane` is not higher than `other` minus eps."""
    a, b, c = (q - p for p, q in zip(plane, other))
    out, value = [], lambda p: a * p[0] + b * p[1] + c - eps
    for p, q in zip(ring, ring[1:] + ring[:1]):
        g, h = value(p), value(q)
        if g >= 0:
            out.append(p)
        if g * h < 0:
            t = g / (g - h)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def roofs(m, rects, place, y):
    """The upper surface of crossing roofs; `place` turns (u, v) into map metres."""
    for i, r in enumerate(rects):
        for plane in r.sides():
            ring = r.ring()
            for other in r.sides():
                if other != plane:
                    ring = cut(ring, plane, other, 0) if len(ring) > 2 else ring
            if len(ring) < 3:
                continue
            left = Polygon(ring)
            for j, q in enumerate(rects):
                hidden = q.ring(q.over if q.base > r.base + .1 else 0)      # a lower roof goes on under the eaves
                for other in q.sides() if j != i else ():
                    hidden = cut(hidden, plane, other, 1e-4 if j > i else -1e-4) if len(hidden) > 2 else hidden
                if j != i and len(hidden) > 2:
                    left = left.difference(Polygon(hidden))
            for part in getattr(left, 'geoms', [left]):
                for tri in triangulate(list(part.exterior.coords)[:-1]) if part.area > .02 else ():
                    face = [(*place(u, v), plane[0] * u + plane[1] * v + plane[2]) for u, v in tri]
                    m.face(r.mat, [(x, y + h, z) for x, z, h in face], UP)


def terrain_strip(m, w, mat, grade, s0, s1, o0, o1, rise=.035, step=3.6):
    """A thin paving over the terrain on a grid."""
    cols, rows = math.ceil((s1 - s0) / step), math.ceil((o1 - o0) / step)
    at = lambda i, j: w.at(s0 + (s1 - s0) * i / cols, o0 + (o1 - o0) * j / rows)
    high = lambda p: (p[0], grade(*p) + rise, p[1])
    for i in range(cols):
        for j in range(rows):
            a, b, c, d = (high(at(*q)) for q in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)))
            m.face(mat, [a, b, c], UP)
            m.face(mat, [a, c, d], UP)

