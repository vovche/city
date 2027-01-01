"""Decks laid under what is seen: a walked strip that floats a little over the steps or the rubble of its model would
show the floor which the generator hides beneath it (tools/world-builder/map/generator/hidden_floor.py)."""
import math

import numpy as np

HIDE_M = .015                    # the strip lies at most this far over the lowest surface; its floor is .03 lower
REACH_M, OVER_M = .4, .6         # surfaces this far under or over a deck belong to it
STEP_M, ROUGH_M, STRIP_M = .5, .12, 1.0
FLAT = .3


def treads(mesh):
    """Triangles (n, 3, xyz) that a foot could stand on."""
    tris = np.array([[p for p, _, _ in tri] for rows in mesh.groups.values() for tri in rows], float).reshape(-1, 3, 3)
    n = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    return tris[np.abs(n[:, 1]) > FLAT * np.linalg.norm(n, axis=1)]


def tops(tris, x, y, z):
    """The highest surface near the height y at every point, or nan."""
    low, high = tris.min(1), tris.max(1)
    near = ((high[:, 0] >= x.min()) & (low[:, 0] <= x.max()) & (high[:, 2] >= z.min()) & (low[:, 2] <= z.max())
            & (high[:, 1] >= y.min() - REACH_M) & (low[:, 1] <= y.max() + OVER_M))
    found = np.full(x.shape, -np.inf)
    for a, b, c in tris[near]:
        area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(area) < 1e-9:
            continue
        u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area
        v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area
        level = u * a[1] + v * b[1] + (1 - u - v) * c[1]
        inside = (u > -.005) & (v > -.005) & (u + v < 1.005) & (level > y - REACH_M) & (level < y + OVER_M)
        found = np.where(inside, np.maximum(found, level), found)
    return np.where(np.isfinite(found), found, np.nan)


def settle(mesh):
    """The decks of a model; one that shows is lowered, in strips where the ground is rough across."""
    tris, out = treads(mesh), []
    for half, *line in mesh.decks:
        points = [line[k:k + 3] for k in range(0, len(line), 3)]
        points = [p for k, p in enumerate(points) if not k or math.dist(p[:2], points[k - 1][:2]) > .05]
        runs = [Run(tris, half, a, b) for a, b in zip(points, points[1:])]
        if not any(run.shows for run in runs):
            out.append([half, *line])
            continue
        strips = max(run.strips for run in runs)
        for part in range(strips):
            spots = [p for run in runs for p in run.spots(part, strips)]
            line = [p for k, p in enumerate(spots) if not k or math.dist(p, spots[k - 1]) > .02]
            out.append([round(half / strips + (.02 if strips > 1 else 0), 3), *(round(v, 2) for p in line for v in p)])
    return out


def bear(solids, before, after):
    """Solids under a deck that has sunk: their tops go down with it, or they would push a walker off."""
    out = []
    for row in solids:
        corners = [row[k:k + 2] for k in (0, 2, 4, 6)]
        spots = [[sum(c[k] * w for c, w in zip(corners, part)) for k in (0, 1)]
                 for part in ((.25,) * 4, (.4, .1, .1, .4), (.1, .4, .4, .1), (.4, .4, .1, .1), (.1, .1, .4, .4))]
        sunk = [low - .02 for p in spots for high, low in [(level(before, p), level(after, p))]
                if high is not None and low is not None and low < row[9] <= high + .1]
        out.append([*row[:9], round(min(row[9], max(row[8] + .1, min(sunk))), 2), *row[10:]] if sunk else row)
    return out


def level(decks, p):
    """The height of the highest deck over a point, or None."""
    found = None
    for half, *line in decks:
        for k in range(0, len(line) - 3, 3):
            a, b = line[k:k + 3], line[k + 3:k + 6]
            long = math.dist(a[:2], b[:2])
            if long < .02:
                continue
            t = ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / long ** 2
            off = abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) / long
            if -.02 < t < 1.02 and off <= half + .05:
                y = a[2] + (b[2] - a[2]) * t
                found = y if found is None else max(found, y)
    return found


class Run:
    """A straight piece of a deck and how far every point of it must sink to be hidden."""

    def __init__(self, tris, half, a, b):
        self.half, self.a, self.b, self.long = half, a, b, math.dist(a[:2], b[:2])
        along, wide = max(2, math.ceil(self.long / .12) + 1), max(3, math.ceil(2 * half / .2))
        self.t = np.linspace(.002, .998, along)
        self.s = (np.arange(wide) + .5) / wide * 2 - 1
        x, z = self.at(self.t[:, None], self.s[None, :] * half)
        y = np.broadcast_to(a[2] + (b[2] - a[2]) * self.t[:, None], x.shape)
        self.drop = np.nan_to_num(y - tops(tris, x, y, z) - HIDE_M, nan=0).clip(0)
        self.shows = (self.drop > .01).mean() >= .02
        rough = self.shows and np.percentile(np.ptp(self.drop, axis=1), 75) > ROUGH_M
        self.strips = math.ceil(2 * half / STRIP_M) if rough else 1

    def at(self, t, side):
        (ax, az, _), (bx, bz, _) = self.a, self.b
        return ax + (bx - ax) * t - (bz - az) / self.long * side, az + (bz - az) * t + (bx - ax) / self.long * side

    def spots(self, part, strips):
        """Points (x, z, y) of one of the strips; a knot on a straight line is left out."""
        low, high = (2 * k / strips - 1 for k in (part, part + 1))
        mine = self.drop[:, (self.s > low - .05) & (self.s < high + .05)].max(1)
        knots = max(1, math.ceil(self.long / STEP_M)) if self.shows else 1
        spots = []
        for k in range(knots + 1):
            sink = mine[np.abs(self.t - k / knots) <= 1 / knots + 1e-6].max() if self.shows else 0
            spots.append((*self.at(k / knots, (low + high) / 2 * self.half),
                          self.a[2] + (self.b[2] - self.a[2]) * k / knots - sink))
        return [p for k, p in enumerate(spots) if k in (0, knots)
                or abs(p[2] - (spots[k - 1][2] + spots[k + 1][2]) / 2) > .004]
