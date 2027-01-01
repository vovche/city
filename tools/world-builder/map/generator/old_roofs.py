"""Roofs of old town houses over any footprint, in map metres.

Every slope rises from its own wall, so a roof is `profile(distance to the nearest wall)`: hips and
valleys come out by themselves. A footprint with wings is covered by the roofs of its longest
rectangles, which run into each other as they do on the houses. Standard library and shapely only.
"""
import math

from shapely.affinity import rotate
from shapely.geometry import Polygon, box
from shapely.ops import unary_union

CONVEX = 0.93          # share of the hull from which a footprint is roofed whole
WING_MIN_M = 2.2       # narrower steps of a wall stay under the roof of the wing beside them


def outward(ring):
    """The ring turned so that every wall is seen from outside left to right."""
    area = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    return list(ring) if area < 0 else list(reversed(ring))


def edges(ring):
    """[(a, b, length, direction, outward normal)]"""
    out = []
    for a, b in zip(ring, ring[1:] + ring[:1]):
        n = math.dist(a, b)
        d = ((b[0] - a[0]) / n, (b[1] - a[1]) / n)
        out.append((a, b, n, d, (-d[1], d[0])))
    return out


def clean(ring, turn=0.035):
    """Drop repeated points and points in the middle of a straight wall."""
    pts = [p for p, q in zip(ring, ring[1:] + ring[:1]) if math.dist(p, q) > 0.05]
    out = []
    for i, p in enumerate(pts):
        a, b = pts[i - 1], pts[(i + 1) % len(pts)]
        u, v = (p[0] - a[0], p[1] - a[1]), (b[0] - p[0], b[1] - p[1])
        if abs(u[0] * v[1] - u[1] * v[0]) > turn * math.hypot(*u) * math.hypot(*v):
            out.append(p)
    return out


def wings(poly):
    """Footprints of the roofs that cover `poly`: itself, or the rectangles it is made of."""
    hull = poly.convex_hull
    if poly.area >= CONVEX * hull.area:
        ring = clean(list(hull.simplify(0.35).exterior.coords)[:-1])
        return [ring] if len(ring) >= 3 else []
    ring = clean(list(poly.exterior.coords)[:-1])
    _, _, _, d, _ = max(edges(ring), key=lambda e: e[2])
    turn = math.degrees(math.atan2(d[1], d[0]))
    flat = rotate(poly, -turn, origin=(0, 0))
    lines = []
    for k in (0, 1):
        marks = []
        for v in sorted(p[k] for p in flat.exterior.coords):
            if not marks or v - marks[-1][-1] > 1.2:
                marks.append([v])
            else:
                marks[-1].append(v)
        lines.append([sum(m) / len(m) for m in marks])
    xs, zs = lines
    full = {(i, j) for i in range(len(xs) - 1) for j in range(len(zs) - 1)
            if flat.intersection(cell := box(xs[i], zs[j], xs[i + 1], zs[j + 1])).area > 0.6 * cell.area}
    found = []
    for i0 in range(len(xs) - 1):
        for i1 in range(i0, len(xs) - 1):
            for j0 in range(len(zs) - 1):
                for j1 in range(j0, len(zs) - 1):
                    if all((i, j) in full for i in range(i0, i1 + 1) for j in range(j0, j1 + 1)):
                        found.append((i0, i1 + 1, j0, j1 + 1))
    largest = [r for r in found if not any(q != r and q[0] <= r[0] and q[1] >= r[1] and q[2] <= r[2] and q[3] >= r[3]
                                           for q in found)]
    # Long wings first; the next ones only where they still cover something.
    size = lambda r: (xs[r[1]] - xs[r[0]], zs[r[3]] - zs[r[2]])
    largest.sort(key=lambda r: (-size(r)[0] * size(r)[1], r))
    out, covered = [], Polygon()
    for r in largest:
        shape = box(xs[r[0]], zs[r[2]], xs[r[1]], zs[r[3]])
        if min(size(r)) < WING_MIN_M or shape.difference(covered).area < max(3.0, 0.08 * shape.area):
            continue
        covered = unary_union([covered, shape])
        out.append(list(rotate(shape, turn, origin=(0, 0)).exterior.coords)[:-1])
    return out


class Roof:
    """One roof over a convex ring. `profile`: [(metres in from the wall, metres up), ...];
    `gables`: numbers of the walls that rise to the roof instead of carrying a slope."""

    def __init__(self, ring, profile, overhang=0.0, gables=()):
        self.ring = outward([tuple(p) for p in ring])
        self.sides, self.profile, self.over = edges(self.ring), profile, overhang
        self.gables = set(gables)
        self.slopes = [i for i in range(len(self.ring)) if i not in self.gables]

    def inset(self, i, p):
        a, _, _, _, n = self.sides[i]
        return -((p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1])

    def rise(self, d):
        pts = self.profile
        if d <= pts[0][0]:
            (d0, h0), (d1, h1) = pts[0], pts[1]
        else:
            (d0, h0), (d1, h1) = next((s for s in zip(pts, pts[1:]) if d <= s[1][0]), (pts[-2], pts[-1]))
        return h0 + (h1 - h0) * (d - d0) / (d1 - d0)

    def height(self, p):
        return self.rise(min(self.inset(i, p) for i in self.slopes))

    def outline(self):
        """The ring pushed out by the overhang."""
        out = []
        for i in range(len(self.ring)):
            (a, _, _, d, n), (b, _, _, e, m) = self.sides[i - 1], self.sides[i]
            p, q = ((a[0] + n[0] * self.over, a[1] + n[1] * self.over),
                    (b[0] + m[0] * self.over, b[1] + m[1] * self.over))
            den = d[0] * e[1] - d[1] * e[0]
            t = ((q[0] - p[0]) * e[1] - (q[1] - p[1]) * e[0]) / den if abs(den) > 1e-6 else 0
            out.append((p[0] + d[0] * t, p[1] + d[1] * t))
        return out

    @staticmethod
    def cut(ring, value):
        """The part of a ring where the linear `value` is not negative."""
        out = []
        for p, q in zip(ring, ring[1:] + ring[:1]):
            u, v = value(p), value(q)
            if u >= 0:
                out.append(p)
            if u * v < 0:
                t = u / (u - v)
                out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
        return out

    def faces(self):
        """[(wall, [(x, metres above the eave, z), ...])]: the slopes, cut where the pitch changes."""
        whole, out = self.outline(), []
        breaks = [-math.inf] + [d for d, _ in self.profile[1:-1]] + [math.inf]
        for i in self.slopes:
            part = whole
            for j in self.slopes:
                if j != i and len(part) > 2:
                    part = self.cut(part, lambda p, j=j: self.inset(j, p) - self.inset(i, p))
            for low, high in zip(breaks, breaks[1:]):
                piece = part
                if low > -math.inf and len(piece) > 2:
                    piece = self.cut(piece, lambda p: self.inset(i, p) - low)
                if high < math.inf and len(piece) > 2:
                    piece = self.cut(piece, lambda p: high - self.inset(i, p))
                if len(piece) > 2 and abs(Polygon(piece).area) > 0.02:
                    out.append((i, [(x, self.rise(self.inset(i, (x, z))), z) for x, z in piece]))
        return out

    def gable(self, i, steps=48):
        """Upper edge of a gable wall as [(metres from its left end, metres above the eave)]."""
        a, _, length, d, _ = self.sides[i]
        line = [(length * k / steps, self.height((a[0] + d[0] * length * k / steps, a[1] + d[1] * length * k / steps)))
                for k in range(steps + 1)]
        return [p for k, p in enumerate(line) if k in (0, steps) or abs(
            (p[1] - line[k - 1][1]) - (line[k + 1][1] - p[1])) > 1e-3]

    def top(self):
        return max(y for _, face in self.faces() for _, y, _ in face)
