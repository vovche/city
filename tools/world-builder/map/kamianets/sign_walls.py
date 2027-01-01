"""Where a board can hang: the real surface of a wall, read from the finished meshes of the map.

Nothing here knows how a house was built. Generated houses and landmark models look the same: a pile of
triangles before an edge of the mapped outline.
"""
import math
import re

import numpy as np

CELL = 0.1                    # m, of the picture of a wall
REACH_IN, REACH_OUT = -1.0, 1.7
OPEN = re.compile(r'glass|window|door|curtain|grille|interior')
CANOPY = re.compile(r'awning')
GROUND = re.compile(r'^(ground_|green_|road_|sidewalk|path|yard_|asphalt|house_path|shoulder_|floor_|step_|terrain)')
LOOSE = re.compile(r'^(tree|wire|car_|bus_|lamp_|traffic_|sign_|street_face|fence_|gate_|grave_|bench|bin_|pole_|river|cliff|rail_)')


class Scene:
    """Triangles of the map around the houses with shops."""

    def __init__(self, parts, boxes, margin=6.0):
        """`boxes`: x0, z0, x1, z1 of the houses that matter; triangles elsewhere are left out."""
        boxes = np.array(boxes) + (-margin, -margin, margin, margin)
        kept = []
        for name, tris in parts:
            if LOOSE.match(name):
                continue
            low, high = tris.min(axis=1), tris.max(axis=1)
            near = np.zeros(len(tris), bool)
            for x0, z0, x1, z1 in boxes:
                near |= (high[:, 0] >= x0) & (low[:, 0] <= x1) & (high[:, 2] >= z0) & (low[:, 2] <= z1)
            if near.any():
                kept.append((name, tris[near]))
        self.names = [name for name, _ in kept]
        self.tris = np.concatenate([tris for _, tris in kept]).astype(np.float64)
        self.kind = np.concatenate([np.full(len(tris), n) for n, (_, tris) in enumerate(kept)])
        self.open = np.array([bool(OPEN.search(n)) for n in self.names])
        self.canopy = np.array([bool(CANOPY.search(n)) for n in self.names])
        self.ground = np.array([bool(GROUND.match(n)) for n in self.names])
        self.low, self.high = self.tris.min(axis=1), self.tris.max(axis=1)

    def near(self, x0, z0, x1, z1):
        return np.flatnonzero((self.high[:, 0] >= x0) & (self.low[:, 0] <= x1)
                              & (self.high[:, 2] >= z0) & (self.low[:, 2] <= z1))


class Wall:
    """An edge of an outline seen from the street: `s` metres to the right, `y` up, `o` outwards."""

    def __init__(self, a, b, outward):
        # Right-hand direction of someone who faces the wall.
        self.n = np.array(outward)
        self.d = np.array((outward[1], -outward[0]))
        self.a = np.array(a if (b[0] - a[0]) * self.d[0] + (b[1] - a[1]) * self.d[1] > 0 else b)
        self.length = math.dist(a, b)

    def at(self, s, o=0.0):
        return self.a + self.d * s + self.n * o

    def survey(self, scene, subset):
        """Pictures of the wall: depth of the front surface, what is an opening, what is a canopy."""
        tris = scene.tris[subset]
        rel = tris[:, :, (0, 2)] - self.a
        s, o, y = rel @ self.d, rel @ self.n, tris[:, :, 1]
        flat = scene.ground[scene.kind[subset]]
        feet = flat & (o.max(1) > 0.3) & (o.min(1) < 3) & (s.max(1) > 0) & (s.min(1) < self.length)
        self.ground_tris = np.stack([s[feet], y[feet], o[feet]], axis=2)
        keep = ~flat & (o.max(1) > REACH_IN) & (o.min(1) < REACH_OUT) & (s.max(1) > 0) & (s.min(1) < self.length)
        base = self.ground_at(self.length / 2)
        if base is None:
            base = float(y[keep].min()) if keep.any() else 0.0
        self.base = base
        self.columns, self.rows = max(1, int(self.length / CELL)), int(9 / CELL)
        self.y0 = base - 1.0
        self.depth = np.full((self.columns, self.rows), -np.inf)
        self.holes = np.zeros((self.columns, self.rows), bool)
        self.canopies = np.zeros((self.columns, self.rows), bool)
        for t in np.flatnonzero(keep):
            kind = scene.kind[subset[t]]
            self.paint(s[t], y[t], o[t], scene.open[kind], scene.canopy[kind])

    def paint(self, s, y, o, is_open, is_canopy):
        c = (s / CELL) - 0.5
        r = ((y - self.y0) / CELL) - 0.5
        c0, c1 = max(0, math.ceil(c.min() - 0.5)), min(self.columns - 1, math.floor(c.max() + 0.5))
        r0, r1 = max(0, math.ceil(r.min() - 0.5)), min(self.rows - 1, math.floor(r.max() + 0.5))
        if c0 > c1 or r0 > r1:
            return
        area = (c[1] - c[0]) * (r[2] - r[0]) - (c[2] - c[0]) * (r[1] - r[0])
        gc, gr = np.meshgrid(np.arange(c0, c1 + 1), np.arange(r0, r1 + 1), indexing='ij')
        if abs(area) < 0.05:          # seen edge-on: the lid of a canopy, a reveal
            deep, hit = np.full(gc.shape, min(o.max(), REACH_OUT)), np.ones(gc.shape, bool)
        else:
            u = ((c[1] - gc) * (r[2] - gr) - (c[2] - gc) * (r[1] - gr)) / area
            v = ((c[2] - gc) * (r[0] - gr) - (c[0] - gc) * (r[2] - gr)) / area
            w = 1 - u - v
            hit = (u > -0.02) & (v > -0.02) & (w > -0.02)
            deep = u * o[0] + v * o[1] + w * o[2]
        hit &= (deep > REACH_IN) & (deep < REACH_OUT + 0.01)
        view = (slice(c0, c1 + 1), slice(r0, r1 + 1))
        front = hit & (deep > self.depth[view] + 1e-4)
        self.depth[view] = np.where(front, deep, self.depth[view])
        if is_open:                   # a pane behind its frame still is a window
            self.holes[view] |= hit
        if is_canopy:
            self.canopies[view] |= hit

    def ground_at(self, s, out=0.8):
        best = None
        for t in self.ground_tris:
            (sa, ya, oa), (sb, yb, ob), (sc, yc, oc) = t
            area = (sb - sa) * (oc - oa) - (sc - sa) * (ob - oa)
            if abs(area) < 1e-6:
                continue
            v = ((s - sa) * (oc - oa) - (sc - sa) * (out - oa)) / area
            w = ((sb - sa) * (out - oa) - (s - sa) * (ob - oa)) / area
            if v < -0.01 or w < -0.01 or v + w > 1.01:
                continue
            y = ya + v * (yb - ya) + w * (yc - ya)
            best = y if best is None else max(best, y)
        return best

    def has_door(self, middle, reach):
        """An opening from the ground up near the board: the shop needs no door of its own."""
        level = lambda y: self.holes[max(0, int((middle - reach) / CELL)):int((middle + reach) / CELL), int((self.base + y - self.y0) / CELL)]
        return bool((level(0.6) & level(1.2) & level(1.8)).any())

    def places(self, width, height, want, lowest, highest, prefer=2.9, trees=(), hidden=None):
        """Best free rectangle: (cost, s of the middle, y of the foot, depth of what is behind).

        `hidden`: metres along the wall and the cost of a board there that the street does not see."""
        cw, ch = math.ceil(width / CELL), math.ceil(height / CELL)
        if cw + 2 > self.columns:
            return None
        found = np.isfinite(self.depth)
        solid = self.depth[found & ~self.holes]
        if not len(solid):
            return None
        face = float(np.median(solid))
        bad = (~found | self.holes | (self.depth > face + 0.45) | (self.depth < face - 0.5)).astype(np.int32)
        total = np.pad(bad.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        proud = (self.depth > face + 0.06).astype(np.int32)
        steps = np.pad(proud.cumsum(0).cumsum(1), ((1, 0), (1, 0)))
        rows = np.arange(max(0, int((self.base + lowest - self.y0) / CELL)),
                         min(self.rows - ch, int((self.base + highest - self.y0) / CELL)))
        if not len(rows):
            return None
        shade = np.pad(self.canopies.astype(np.int32).cumsum(1), ((0, 0), (1, 0)))
        shade = (shade[:, rows] - shade[:, np.maximum(0, rows - 7)] > 0).astype(np.int32)
        shade = np.pad(shade.cumsum(0), ((1, 0), (0, 0)))
        # Off the corners, where the wall allows it: pilasters and downpipes stand there.
        edge = 5 if self.columns > cw + 12 else 1
        left = np.arange(edge, self.columns - cw - edge + 1)
        count = lambda t: (t[left + cw][:, rows + ch] - t[left][:, rows + ch] - t[left + cw][:, rows] + t[left][:, rows])
        middle = (left + cw / 2) * CELL
        cost = 0.3 * np.abs(middle - want)[:, None] + 1.4 * np.abs(rows * CELL + self.y0 - self.base - prefer)[None] \
            + 1.5 * count(steps) / (cw * ch) - 1.5 * ((shade[left + cw] - shade[left]) > 0.6 * cw)
        for tree in trees:            # better beside a trunk than behind it
            cost += 1.6 * (np.abs(middle - tree) < width / 2 + 1.2)[:, None]
        if hidden is not None:
            cost += np.interp(middle, *hidden)[:, None]
        cost[count(total) > 0] = np.inf
        c, r = np.unravel_index(np.argmin(cost), cost.shape)
        if not np.isfinite(cost[c, r]):
            return None
        behind = self.depth[left[c]:left[c] + cw, rows[r]:rows[r] + ch]
        return float(cost[c, r]), float(middle[c]), float(rows[r] * CELL + self.y0), float(behind.max())

    def occupy(self, middle, foot, width, height, margin=0.35):
        c0, c1 = int((middle - width / 2 - margin) / CELL), math.ceil((middle + width / 2 + margin) / CELL)
        r0, r1 = int((foot - 0.15 - self.y0) / CELL), math.ceil((foot + height + 0.15 - self.y0) / CELL)
        self.holes[max(0, c0):c1, max(0, r0):r1] = True
