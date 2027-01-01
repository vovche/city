"""Railings of the walkways of a canyon: pipes, bars, stone parapets and white balustrades, with their colliders."""
import math

import numpy as np
import shapely

from walkways import JOIN_HIGH_M

RAIL_M, POST_STEP_M = 0.95, 1.8
WALL_M, WALL_THICK_M = 0.75, 0.32
RAIL_BLOCK_M = 0.26      # half a collider: the game drops thinner ones
SHARP = 0.5              # radians: a turn that parts a railing
BODY_M = 0.35            # half the width of a person

STONE, STONE_DARK = 'far_stone_rubble__989284', 'far_stone_rubble__7d7769'
CAP = 'far_stone_plinth__a8a294'
WHITE = 'far_plaster_worn__d5d1c4'
PIPE, IRON = 'far_metal_painted__5d4334', 'far_metal_painted__2d2f31'
CONCRETE = 'far_panel_concrete__8f8b81'
# Tread and riser by the surface on the map; a floor is ground that people walk on.
PAVED = {'stone': ('floor_stone_rubble__a49d8c', STONE_DARK), 'concrete': ('floor_panel_concrete__aaa69b', CONCRETE),
         'metal': ('floor_metal_painted__4a4a48', IRON), 'wood': ('floor_wood_planks__7d6a52', 'far_wood_raw__6b5c49')}
COLORS = {WHITE: [0.665, 0.638, 0.552], STONE: [0.314, 0.287, 0.231], STONE_DARK: [0.205, 0.184, 0.141], CAP: [0.392, 0.361, 0.296],
          PIPE: [0.109, 0.056, 0.034], IRON: [0.026, 0.028, 0.031], CONCRETE: [0.274, 0.258, 0.220],
          'floor_stone_rubble__a49d8c': [0.371, 0.337, 0.262], 'floor_panel_concrete__aaa69b': [0.402, 0.381, 0.328],
          'floor_metal_painted__4a4a48': [0.069, 0.069, 0.065], 'floor_wood_planks__7d6a52': [0.205, 0.144, 0.084],
          'far_wood_raw__6b5c49': [0.147, 0.107, 0.067]}


class Rails:
    """The part of walkway_builder.Builder that keeps people on a way; it needs `quad`, `bar` and `_low` of it."""

    def solid(self, a, b, half, low, high):
        """A box from a to b; whoever is over or under it passes (last value of the row)."""
        d = np.array((b[0] - a[0], b[2] - a[2]))
        n = math.hypot(*d)
        if n < 0.05:
            return
        rx, rz = -d[1] / n * half, d[0] / n * half
        self.solids.append([round(float(v), 2) for v in (a[0] - rx, a[2] - rz, b[0] - rx, b[2] - rz, b[0] + rx, b[2] + rz,
                                                         a[0] + rx, a[2] + rz, low, high)] + [1])

    def crossed(self, walk, a, b):
        """Whether a railing from a to b would stand in a way: in another one that joins, or in its own at a sharp turn."""
        rail = shapely.LineString([(a[0], a[2]), (b[0], b[2])])
        for line, half, s, h, way_id in self.ways:
            if way_id == walk.id:
                if rail.dwithin(line, half - 0.2):
                    return True
            elif rail.dwithin(line, half * 0.7 + BODY_M):
                at = line.project(shapely.shortest_line(line, rail).interpolate(0))
                if abs(np.interp(at, s, h) - (a[1] + b[1]) / 2) < JOIN_HIGH_M:
                    return True
        return False

    def _spans(self, walk, s, side):
        """[(from, to, last of its run)]: a railing goes from corner to corner, and on the inner side of one it
        ends where the railing of the next flight begins, or it would stand in the turn."""
        bends = [(s[0], 0.0, 0)]
        for p, q, r in zip(walk.points, walk.points[1:], walk.points[2:]):
            t, n = (np.arctan2(v[1] - u[1], v[0] - u[0]) for u, v in ((p, q), (q, r)))
            turn = (n - t + math.pi) % (2 * math.pi) - math.pi
            if abs(turn) > SHARP:
                bends.append((walk.line.project(shapely.Point(q)), abs(turn), math.copysign(1, turn)))
        bends.append((s[-1], 0.0, 0))
        out = []
        for (a, turn_a, in_a), (b, turn_b, in_b) in zip(bends, bends[1:]):
            most = 0.4 * (b - a)
            back = lambda turn: min(walk.half * math.tan(min(turn / 2, 1.4)) + BODY_M, most)
            a, b = a + (back(turn_a) if in_a == side else 0), b - (back(turn_b) if in_b == side else 0)
            marks = self._pieces((a, b), POST_STEP_M)
            out += [(m, n, n == marks[-1]) for m, n in zip(marks, marks[1:]) if n - m > 0.2]
        return out

    def _rails(self, walk, s, point, level):
        kind, _, where = walk.rail.partition('-')
        sides = {'left': (-1,), 'right': (1,)}.get(where, (-1, 1))
        for side in sides:
            for a, b, last in self._spans(walk, s, side):
                if self.closed is not None and self.closed.intersects(shapely.Point(point((a + b) / 2, 0, 0)[::2])):
                    continue
                if where == 'valley' and side != self._valley(walk, point, (a + b) / 2):
                    continue
                if self.crossed(walk, *[point(x, side * walk.half, level(x)) for x in (a, b)]):
                    continue
                if kind == 'parapet':
                    self._parapet(walk, side, a, b, point, level)
                    continue
                if kind == 'balustrade':
                    self._balustrade(walk, side, a, b, point, level)
                    continue
                off = side * (walk.half - 0.06)
                p, q = point(a, off, level(a)), point(b, off, level(b))
                paint = IRON if walk.paving == 'metal' or walk.look == 'slab' else PIPE
                up = lambda v, y: (v[0], v[1] + y, v[2])
                self.bar(paint, up(p, RAIL_M), up(q, RAIL_M), 0.06)
                self.bar(paint, up(p, RAIL_M * 0.52), up(q, RAIL_M * 0.52), 0.04) if kind == 'pipe' else self._bars(paint, p, q)
                self.bar(paint, up(p, -0.1), up(p, RAIL_M), 0.055)
                if last:
                    self.bar(paint, up(q, -0.1), up(q, RAIL_M), 0.055)
                block = side * (walk.half + RAIL_BLOCK_M - 0.08)
                self.solid(point(a, block, 0), point(b, block, 0), RAIL_BLOCK_M, min(p[1], q[1]) - 0.3, max(p[1], q[1]) + RAIL_M)

    def _valley(self, walk, point, x):
        """The side where the slope goes down."""
        low = [self.ground(*point(x, side * (walk.half + 3.0), 0)[::2]) for side in (-1, 1)]
        return -1 if low[0] < low[1] else 1

    def _bars(self, material, p, q, top=RAIL_M, step=0.18, thick=0.025):
        count = max(2, round(math.dist(p, q) / step))
        for k in range(1, count):
            m = [u + (v - u) * k / count for u, v in zip(p, q)]
            self.bar(material, m, (m[0], m[1] + top, m[2]), thick)

    def _balustrade(self, walk, side, a, b, point, level):
        """White pillars with balusters and a slab over them."""
        off = side * (walk.half + 0.12)
        p, q = point(a, off, level(a)), point(b, off, level(b))
        up = lambda v, y: (v[0], v[1] + y, v[2])
        self.bar(WHITE, up(p, 0.82), up(q, 0.82), 0.16)
        self.bar(WHITE, up(p, 0.06), up(q, 0.06), 0.18)
        self._bars(WHITE, p, q, 0.8, 0.3, 0.09)
        for v in (p, q):
            self.pillar(up(v, WALL_M), 0.32, 0.3, WHITE)
        block = side * (walk.half + RAIL_BLOCK_M)
        self.solid(point(a, block, 0), point(b, block, 0), RAIL_BLOCK_M, min(p[1], q[1]) - 0.3, max(p[1], q[1]) + RAIL_M)

    def _parapet(self, walk, side, a, b, point, level):
        """A low wall of field stone with a slab on it, stepping along the stair, a pillar at every piece."""
        inner, outer = side * walk.half, side * (walk.half + WALL_THICK_M)
        ya, yb = level(a) + WALL_M, level(b) + WALL_M
        p = [point(a, inner, ya), point(b, inner, yb), point(b, outer, yb), point(a, outer, ya)]
        out = np.subtract(p[3], p[0])
        out = (out[0], 0, out[2])
        foot = lambda v: (v[0], self._low(v, v[1] - WALL_M), v[2])
        self.quad(STONE, p[3], p[2], foot(p[2]), foot(p[3]), out)
        self.quad(STONE, p[0], p[1], (p[1][0], p[1][1] - WALL_M - 0.3, p[1][2]), (p[0][0], p[0][1] - WALL_M - 0.3, p[0][2]),
                  (-out[0], 0, -out[2]))
        self.quad(CAP, *p, (0, 1, 0))
        self.pillar(point(a, (inner + outer) / 2, ya), 0.44, 0.32, STONE)
        block = side * (walk.half + RAIL_BLOCK_M)
        self.solid(point(a, block, 0), point(b, block, 0), RAIL_BLOCK_M,
                   min(ya, yb) - WALL_M - 0.3, max(ya, yb))

    def pillar(self, p, wide, over, material):
        w, y0, y1 = wide / 2, self._low(p, p[1] - WALL_M), p[1] + over
        ring = [(p[0] + dx * w, p[2] + dz * w) for dx, dz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
        for m, n in zip(ring, ring[1:] + ring[:1]):
            out = ((m[0] + n[0]) / 2 - p[0], 0, (m[1] + n[1]) / 2 - p[2])
            self.quad(material, (m[0], y0, m[1]), (n[0], y0, n[1]), (n[0], y1, n[1]), (m[0], y1, m[1]), out)
        self.quad(CAP, *[(x, y1, z) for x, z in ring], (0, 1, 0))
