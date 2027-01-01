"""Triangles of the walkways of a canyon: a level bed held by earth or stone, stairs with steps, slabs."""
import math

import numpy as np
import shapely

from walkway_rails import CONCRETE, IRON, PAVED, STONE, Rails
from walkways import heights, stations, treads

KEEP_M = 2.0             # a gentle path is drawn in pieces of about this length
VERGE_M = 0.7            # the earth beside a path runs out over this
STEEP = 0.35             # ground steeper than this around a path: the walker goes by its own profile
OVER_M = 0.45            # or a way that stands this far over the ground
BUILT_M = 1.5            # stands this far over the ground: a wall nobody walks through
SLAB_M = 0.3


class Builder(Rails):
    """Pure geometry: `add(material, a, b, c)` takes the triangles, `decks` and `solids` go to the walker."""

    def __init__(self, add, ground, closed=None):
        self.add, self.ground = add, ground
        self.closed = closed             # the streets, which keep their own surface
        self.decks, self.solids, self.strips = [], [], []
        self.ways = []                   # (line, half width, stations, heights, id): where railings must open

    def know(self, walk_id, line, half, s, h):
        self.ways.append((line, half, s, h, walk_id))

    def quad(self, material, a, b, c, d, out):
        n = np.cross(np.subtract(b, a), np.subtract(c, a)) + np.cross(np.subtract(c, a), np.subtract(d, a))
        if np.dot(n, out) < 0:
            a, b, c, d = d, c, b, a
        for tri in ((a, b, c), (a, c, d)):
            if np.linalg.norm(np.cross(np.subtract(tri[1], tri[0]), np.subtract(tri[2], tri[0]))) > 1e-5:
                self.add(material, *[tuple(float(v) for v in p) for p in tri])

    def _level(self, material, a, b, c):
        turn = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
        if abs(turn) > 1e-5:
            self.add(material, *[tuple(float(v) for v in p) for p in ((a, b, c) if turn > 0 else (a, c, b))])

    def bar(self, material, a, b, thick):
        """A bar between two points, four faces."""
        d = np.subtract(b, a)
        flat = math.hypot(d[0], d[2])
        r = np.array((-d[2], 0, d[0])) / flat if flat > 1e-6 else np.array((1.0, 0, 0))
        up = np.cross(r, d)
        up = up / (np.linalg.norm(up) or 1.0)
        r, up = r * thick / 2, up * thick / 2
        ring = [r + up, r - up, -r - up, -r + up]
        for p, q in zip(ring, ring[1:] + ring[:1]):
            self.quad(material, np.add(a, p), np.add(b, p), np.add(b, q), np.add(a, q), p + q)

    def build_all(self, walks):
        for walk in walks:
            if walk.profile is None:
                s, at, normal = stations(walk)
                walk.profile = s, heights(walk, s, at, normal, self.ground)
            self.know(walk.id, walk.line, walk.half, *walk.profile)
        for walk in walks:
            self.build(walk)

    def build(self, walk):
        s, at, normal = stations(walk)
        h = walk.profile[1] if walk.profile else heights(walk, s, at, normal, self.ground)
        steps = treads(walk, s, h) if walk.steps else None
        self.strips.append(walk.strip())
        point = lambda x, off, y: self._at(s, at, normal, x, off, y)
        if steps:
            self._stair(walk, steps, point)
        else:
            self._bed(walk, s, at, normal, h)
        self._deck(walk, s, at, normal, h)
        level = lambda x: float(np.interp(x, s, h))
        if walk.rail != 'none':
            self._rails(walk, s, point, level)
        if walk.levels or walk.steps:
            self._body(walk, s, point, level)
        return s, h

    @staticmethod
    def _at(s, at, normal, x, off, y):
        p = [np.interp(x, s, c) for c in (*at.T, *normal.T)]
        return (p[0] + p[2] * off, y, p[1] + p[3] * off)

    def _low(self, p, y):
        """Foot of a side at the point p of an edge: in the ground."""
        return min(self.ground(p[0], p[2]) - 0.25, y - 0.05)

    def _bed(self, walk, s, at, normal, h):
        top = PAVED[walk.paving][0] if walk.paving else 'path'
        keep = [0]
        for k in range(1, len(s)):       # fewer pieces where the way is straight and even
            a = keep[-1]
            t = (s[a:k + 1] - s[a]) / (s[k] - s[a])
            bent = np.abs(h[a:k + 1] - (h[a] + (h[k] - h[a]) * t)).max() > 0.02
            turned = np.dot(normal[a], normal[k]) < 0.995
            if (bent or turned or s[k] - s[a] > KEEP_M) and k - 1 > a:
                keep.append(k - 1)
        keep.append(len(s) - 1)
        rag = lambda k, side: (0.0 if walk.paving else 0.16 * math.sin(s[k] * 1.9 + side * 2 + walk.id % 7) * math.sin(s[k] * 0.73))
        edge = lambda k, side: walk.half * side + rag(k, side) * side
        spot = lambda k, off, y: (at[k][0] + normal[k][0] * off, y, at[k][1] + normal[k][1] * off)
        for a, b in zip(keep, keep[1:]):
            if self.closed is not None and self.closed.intersects(shapely.Point((at[a] + at[b]) / 2)):
                continue
            self.quad(top, spot(a, edge(a, -1), h[a]), spot(b, edge(b, -1), h[b]),
                      spot(b, edge(b, 1), h[b]), spot(a, edge(a, 1), h[a]), (0, 1, 0))
            for side in (-1, 1):
                p, q = spot(a, edge(a, side), h[a]), spot(b, edge(b, side), h[b])
                if walk.levels:
                    if walk.look == 'solid':
                        self._side(STONE, p, q, normal[a] * side)
                    continue
                low = [self.ground(*spot(k, edge(k, side) + VERGE_M * side, 0)[::2]) for k in (a, b)]
                if max(h[a] - low[0], h[b] - low[1]) < 0.02:
                    continue
                m, n = (spot(k, edge(k, side) + VERGE_M * side, min(y - 0.06, h[k] - 0.02)) for k, y in zip((a, b), low))
                tall = max(h[a] - low[0], h[b] - low[1]) > VERGE_M * 1.2
                self.quad(STONE if walk.paving or tall else top, p, q, n, m, (normal[a][0] * side, 0.6, normal[a][1] * side))
        if walk.levels and walk.look == 'slab':
            for a, b in zip(keep, keep[1:]):
                self._slab(walk, spot, a, b, h)

    def _slab(self, walk, spot, a, b, h):
        w = walk.half
        low = [spot(k, off, h[k] - SLAB_M) for k in (a, b) for off in (-w, w)]
        self.quad(CONCRETE, low[0], low[1], low[3], low[2], (0, -1, 0))
        for i, off in ((0, -w), (1, w)):
            top = [spot(k, off, h[k]) for k in (a, b)]
            self.quad(CONCRETE, top[0], top[1], low[i + 2], low[i], np.subtract(spot(a, off, 0), spot(a, 0, 0)))

    def _side(self, material, p, q, out):
        self.quad(material, p, q, (q[0], self._low(q, q[1]), q[2]), (p[0], self._low(p, p[1]), p[2]), (out[0], 0, out[1]))

    def _stair(self, walk, steps, point):
        tread, riser = PAVED[walk.paving]
        w = walk.half
        body = {'stone': STONE, 'concrete': CONCRETE}.get(walk.paving, riser)
        for k, (a, b, y) in enumerate(steps):
            middle = (a + b) / 2
            # A stair of known heights reaches the street by itself: the drawn street may be narrower there.
            hidden = self.closed is not None and not walk.levels
            if hidden and self.closed.intersects(shapely.Point(point(middle, 0, 0)[::2])):
                continue
            count = max(1, math.ceil((b - a) / 1.5))
            cuts = [a + (b - a) * i / count for i in range(count + 1)]
            for c, d in zip(cuts, cuts[1:]):
                p = [point(c, -w, y), point(d, -w, y), point(d, w, y), point(c, w, y)]
                for tri in ((p[0], p[1], p[2]), (p[0], p[2], p[3])):      # a sharp turn folds the quad
                    self._level(tread, *tri)
                out = np.subtract(point(c, w, 0), point(c, 0, 0))
                for side, (m, n) in ((-1, (p[0], p[1])), (1, (p[3], p[2]))):
                    if walk.look == 'open':
                        lower = [(v[0], v[1] - 0.32, v[2]) for v in (n, m)]
                        self.quad(IRON, m, n, *lower, out * side)
                        self.quad(IRON, m, n, *lower, out * -side)
                    else:
                        self._side(body, m, n, (out[0] * side, out[2] * side))
            if k + 1 < len(steps):
                y1 = steps[k + 1][2]
                along = np.subtract(point(b + 0.05, 0, 0), point(b - 0.05, 0, 0)) * (-1 if y1 > y else 1)
                low = min(y, y1) - (0.02 if walk.look == 'open' else 0.0)
                self.quad(riser, point(b, -w, low), point(b, w, low), point(b, w, max(y, y1)), point(b, -w, max(y, y1)), along)

    def _deck(self, walk, s, at, normal, h):
        """The profile the walker follows where the ground around would throw them off."""
        slope, over = 0.0, 0.0
        for k in range(0, len(s), 3):
            x, z = at[k]
            over = max(over, h[k] - self.ground(x, z))
            slope = max(slope, math.hypot(self.ground(x + 1.5, z) - self.ground(x - 1.5, z),
                                          self.ground(x, z + 1.5) - self.ground(x, z - 1.5)) / 3)
        if not walk.levels and slope < STEEP and over < OVER_M:
            return
        keep = shapely.get_coordinates(shapely.LineString(np.column_stack((s, h * 4))).simplify(0.3))[:, 0]
        corners = [walk.line.project(shapely.Point(p)) for p in walk.points]
        marks = np.unique(np.round(np.concatenate((keep, corners)), 2))
        row = [round(walk.half, 2)]
        for x in marks:
            p = self._at(s, at, normal, x, 0, float(np.interp(x, s, h)))
            row += [round(float(p[0]), 2), round(float(p[2]), 2), round(float(p[1]), 2)]
        if len(row) >= 7:
            self.decks.append(row)

    def _pieces(self, s, step):
        n = max(1, round((s[-1] - s[0]) / step))
        return [s[0] + (s[-1] - s[0]) * k / n for k in range(n + 1)]

    def _body(self, walk, s, point, level):
        """What stands high over the ground stops whoever walks against it from below."""
        if walk.look != 'solid':
            return
        marks = self._pieces(s, 1.5)
        for a, b in zip(marks[1:], marks[2:-1]):       # its foot and its head are free
            p, q = point(a, 0, level(a)), point(b, 0, level(b))
            low = min(self.ground(v[0] + dx, v[2] + dz) for v in (p, q) for dx in (-1, 1) for dz in (-1, 1))
            if min(p[1], q[1]) - low > BUILT_M:
                self.solid(p, q, walk.half, low - 0.5, min(p[1], q[1]) - 0.9)      # clear of the turns of the stair
