"""Straight parts of the castle: walls with openings, lean-to roofs, stairs, railings, doors."""
import math
from random import Random

from castle_kit import DOWN, PLANKS, SLAB, STONE, STONE_PALE, TRIM, UP, WOOD, Hole, lerp, unit

# The grass of the map by its name in the model kit: near by the game paints `green_lawn` in a model as grey plaster.
TURF = 'grass_lawn__435429'


def offset(path, by, closed=False):
    """The line `by` metres to the left of a path (left of east is north), with mitred corners."""
    out, n = [], len(path)
    for k, p in enumerate(path):
        before = path[k - 1] if k or closed else None
        after = path[(k + 1) % n] if k + 1 < n or closed else None
        sides = []
        for a, b in ((before, p), (p, after)):
            if a and b:
                length = math.dist(a, b)
                sides.append(((b[1] - a[1]) / length, -(b[0] - a[0]) / length))
        if len(sides) == 1:
            nx, nz = sides[0]
        else:
            nx, nz = sides[0][0] + sides[1][0], sides[0][1] + sides[1][1]
            scale = max(0.35, 1 + sides[0][0] * sides[1][0] + sides[0][1] * sides[1][1])
            nx, nz = nx / scale, nz / scale
        out.append((p[0] + nx * by, p[1] + nz * by))
    return out


def spaced(length, pitch, margin=1.0):
    """Even places along a side, measured from its middle."""
    count = int((length - 2 * margin) // pitch) + 1 if length > 2 * margin else 0
    return [(k - (count - 1) / 2) * pitch for k in range(count)]


class Wall:
    """A wall along a path, its outer face to the left; y0 is deep in the ground.

    tops: one height, or one for every point of the path. foot: how much thicker the outside is at
    the bottom, up to the height `foot_y`. outer/inner: functions (side number, length) -> [Hole]."""

    def __init__(self, path, thick, y0, tops, mat=STONE, foot=0.0, foot_y=None, coping=SLAB, inner_y0=None):
        self.path, self.thick, self.y0, self.mat, self.coping = path, thick, y0, mat, coping
        self.tops = tops if isinstance(tops, (list, tuple)) else [tops] * len(path)
        self.foot, self.foot_y = foot, foot_y
        self.inner_y0 = y0 if inner_y0 is None else inner_y0

    def build(self, m, outer=None, inner=None, ends=(True, True), solid=True, gaps=()):
        half = self.thick / 2
        out, back = offset(self.path, half), offset(self.path, -half)
        base = min(self.tops)
        lean = offset(self.path, half + self.foot) if self.foot else out
        for k in range(len(self.path) - 1):
            length = math.dist(self.path[k], self.path[k + 1])
            a, b = out[k + 1], out[k]                      # left and right of who looks from outside
            if self.foot:
                m.panel(self.mat, lean[k + 1], lean[k], self.y0, self.foot_y, a1=a, b1=b)
                m.panel(self.mat, a, b, self.foot_y, base, outer(k, length) if outer else ())
            else:
                m.panel(self.mat, a, b, self.y0, base, outer(k, length) if outer else ())
            m.panel(self.mat, back[k], back[k + 1], self.inner_y0, base, inner(k, length) if inner else ())
            t0, t1 = self.tops[k], self.tops[k + 1]
            if t0 > base or t1 > base:
                for p, q, n in ((out[k], out[k + 1], 1), (back[k], back[k + 1], -1)):
                    d = (out[k][0] - back[k][0]) * n, 0, (out[k][1] - back[k][1]) * n
                    m.face(self.mat, [(p[0], base, p[1]), (q[0], base, q[1]), (q[0], t1, q[1]), (p[0], t0, p[1])], d)
            self.cap(m, k, out, back, t0, t1)
            if solid:
                self.collide(m, k, max(t0, t1), gaps)
        for k, on in ((0, ends[0]), (-1, ends[1])):
            if on:
                a, b = (out[0], back[0]) if k == 0 else (back[-1], out[-1])
                m.panel(self.mat, a, b, self.y0, self.tops[k])

    def cap(self, m, k, out, back, t0, t1):
        """Slabs over the crest, a little wider than the wall."""
        if not self.coping:
            return
        over, thick = (0.14, 0.16) if m.full else (0.0, 0.0)
        half = self.thick / 2 + over
        a, b = offset(self.path, half), offset(self.path, -half)
        p = [(a[k], t0), (a[k + 1], t1), (b[k + 1], t1), (b[k], t0)]
        m.face(self.coping, [(q[0], y + thick, q[1]) for q, y in p], UP)
        if m.full:
            m.face(self.coping, [(q[0], y, q[1]) for q, y in p], DOWN)
            for (q0, y0), (q1, y1), n in ((p[0], p[1], 1), (p[3], p[2], -1)):
                d = (a[k][0] - b[k][0]) * n, 0, (a[k][1] - b[k][1]) * n
                m.face(self.coping, [(q0[0], y0, q0[1]), (q1[0], y1, q1[1]), (q1[0], y1 + thick, q1[1]),
                                     (q0[0], y0 + thick, q0[1])], d)

    def collide(self, m, k, top, gaps):
        a, b = self.path[k], self.path[k + 1]
        length, half = math.dist(a, b), max(0.3, self.thick / 2)
        at = 0.0
        for side, middle, width, head in sorted(gaps):
            if side != k:
                continue
            s = length / 2 + middle
            if s - width / 2 - at > 0.3:
                m.solid(lerp(a, b, at / length), lerp(a, b, (s - width / 2) / length), half, self.y0, top)
            m.solid(lerp(a, b, (s - width / 2) / length), lerp(a, b, (s + width / 2) / length), half, head, top)
            at = s + width / 2
        if length - at > 0.3:
            m.solid(lerp(a, b, at / length), b, half, self.y0, top)


def crest(m, path, tops, half, seed, turf=False):
    """The uneven top of an old wall: loose courses of different height, no coping."""
    rng = Random(seed)
    for a, b, t0, t1 in zip(path, path[1:], tops, tops[1:]):
        length, d, s = math.dist(a, b), unit((b[0] - a[0], b[1] - a[1])), 0.0
        while s < length - 0.05:
            e = min(length, s + (rng.uniform(0.4, 1.0) if m.full else 2.6))
            low, high = (t0 + (t1 - t0) * k / length for k in (s, e))
            rise = rng.choice((0.03, 0.06, 0.1, 0.16, 0.24))
            m.box(STONE, lerp(a, b, (s + e) / 2 / length), d, (e - s) / 2, half * rng.uniform(0.86, 1.0),
                  min(low, high) - 0.1, max(low, high) + rise,
                  top=TURF if turf and rng.random() < 0.4 else STONE_PALE)
            s = e


def closed_wall(m, ring_points, thick, y0, y1, holes=None, mat=STONE, gaps=(), top=True, inner_y0=None, inner_mat=None):
    """Walls round a closed outline (its outside to the left): a hollow tower or a house."""
    inside = offset(ring_points, -thick, closed=True)
    count = len(ring_points)
    holes = holes or {}
    for k in range(count):
        j = (k + 1) % count
        a, b = ring_points[k], ring_points[j]
        length = math.dist(a, b)
        m.panel(mat, b, a, y0, y1, holes.get(k, ()))
        if m.full:
            through = [Hole(-h.s, h.y, h.w, h.h, h.arch, 'open', 0.02) for h in holes.get(k, ()) if h.back == 'open']
            inner = inner_y0 if inner_y0 is not None else y0
            through = [h for h in through if abs(h.s) + h.w / 2 < math.dist(inside[k], inside[j]) / 2]
            m.panel(inner_mat or mat, inside[k], inside[j], inner, y1, through)
        if top:
            m.face(SLAB, [(a[0], y1, a[1]), (b[0], y1, b[1]), (inside[j][0], y1, inside[j][1]),
                          (inside[k][0], y1, inside[k][1])], UP)
        side = Wall([a, b], thick, y0, y1)
        side.path = [lerp(a, inside[k], 0.5), lerp(b, inside[j], 0.5)]
        side.collide(m, 0, y1, [(0, -s * math.dist(*side.path) / length, w, head) for i, s, w, head in gaps if i == k])
    return inside


def lean_roof(m, mat, low, high, y_low, y_high, over=0.5, thick=0.14):
    """One slope from the line `low` up to the line `high` (two points each)."""
    rise = (y_high - y_low) / max(0.1, math.dist(lerp(*low, 0.5), lerp(*high, 0.5)))
    out = unit(tuple(p - q for p, q in zip(lerp(*low, 0.5), lerp(*high, 0.5))))
    eave = [(p[0] + out[0] * over, y_low - rise * over, p[1] + out[1] * over) for p in low]
    ridge = [(p[0], y_high, p[1]) for p in high]
    lift = lambda p, by: (p[0], p[1] + by, p[2])
    pts = [eave[0], eave[1], ridge[1], ridge[0]]
    slope = math.dist(lerp(eave[0], eave[1], 0.5), lerp(ridge[0], ridge[1], 0.5))
    width = math.dist(eave[0], eave[1])
    m.face(mat, [lift(p, thick) for p in pts], (out[0] * 0.2, 1, out[1] * 0.2), [(0, 0), (width, 0), (width, -slope), (0, -slope)])
    if m.full:
        # From the next corner: a twisted slope then splits along the same diagonal as its top.
        m.face(WOOD, pts[1:] + pts[:1], DOWN)
        m.face(mat, [eave[0], eave[1], lift(eave[1], thick), lift(eave[0], thick)], (out[0], 0, out[1]))
        for k in (0, 1):
            side = tuple(p - q for p, q in zip(eave[k], eave[1 - k]))
            m.face(WOOD, [eave[k], ridge[k], lift(ridge[k], thick), lift(eave[k], thick)], side)


def stairs(m, mat, a, b, half, rail=None, solid=True, rise=0.18):
    """Straight flight from a to b, [x, z, y] each, closed down to the ground."""
    length, height = math.dist(a[:2], b[:2]), b[2] - a[2]
    d = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
    n = (-d[1] * half, d[0] * half)
    steps = max(1, round(height / rise)) if m.full else 1
    at = lambda s, w, y: (a[0] + d[0] * s + n[0] * w, y, a[1] + d[1] * s + n[1] * w)
    foot = a[2] - 1.5
    if not m.full:
        m.face(mat, [at(0, -1, a[2]), at(0, 1, a[2]), at(length, 1, b[2]), at(length, -1, b[2])], UP)
    for k in range(steps if m.full else 0):
        s0, s1 = length * k / steps, length * (k + 1) / steps
        y0, y1 = a[2] + height * k / steps, a[2] + height * (k + 1) / steps
        m.face(mat, [at(s0, -1, y0), at(s0, 1, y0), at(s0, 1, y1), at(s0, -1, y1)], (-d[0], 0, -d[1]))
        m.face(mat, [at(s0, -1, y1), at(s0, 1, y1), at(s1, 1, y1), at(s1, -1, y1)], UP)
    if solid:
        for w in (-1, 1):
            m.face(mat, [at(0, w, foot), at(length, w, foot), at(length, w, b[2]), at(0, w, a[2])], (n[0] * w, 0, n[1] * w))
        m.panel(mat, at(length, -1, 0)[::2], at(length, 1, 0)[::2], foot, b[2])
    else:
        for w in (-0.92, 0.92):
            m.beam(PLANKS, at(0, w, a[2] - 0.1), at(length, w, b[2] - 0.1), 0.1, 0.34)
    m.deck(half - 0.4, (a[0], a[1], a[2]), (b[0], b[1], b[2]))
    for w in rail or ():
        railing(m, at(0, w, a[2]), at(length, w, b[2]))


def railing(m, p, q, height=1.05, crossed=True, solid=True):
    """Wooden railing with crossed laths between posts."""
    length = math.dist((p[0], p[2]), (q[0], q[2]))
    count = max(1, round(length / 1.9))
    up = lambda r, by: (r[0], r[1] + by, r[2])
    m.beam(WOOD, up(p, height), up(q, height), 0.11)
    if m.full:
        m.beam(WOOD, up(p, 0.18), up(q, 0.18), 0.09)
        for k in range(count + 1):
            r = lerp(p, q, k / count)
            m.beam(WOOD, r, up(r, height), 0.12)
            if k < count and crossed:
                r1 = lerp(p, q, (k + 1) / count)
                m.beam(WOOD, up(r, 0.2), up(r1, height - 0.08), 0.06)
                m.beam(WOOD, up(r, height - 0.08), up(r1, 0.2), 0.06)
    if solid:
        m.solid((p[0], p[2]), (q[0], q[2]), 0.27, min(p[1], q[1]) - 0.3, max(p[1], q[1]) + height)


def door(s, y, w=1.2, h=2.2, arch=0.5, mat=PLANKS, trim=TRIM, deep=0.35):
    return Hole(s, y, w, h, arch, back=mat, deep=deep, trim=trim)
