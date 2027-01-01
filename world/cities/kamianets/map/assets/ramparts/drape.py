"""Ways over the turf laid on the grass that is seen.

The strips of the walls are straight from corner to corner, the grass between them is not: where the two part by more
than a step the generator finds no surface over the strip and leaves its hidden floor out
(tools/world-builder/map/generator/hidden_floor.py), and a walker falls through the crest."""
import math

import numpy as np
from settle import treads

STEP_M, NEAR_M, LINE_M = 1.0, 2.0, .04


def drape(mesh):
    tris, out = treads(mesh), []
    low, high = tris.min(1), tris.max(1)
    for half, *line in mesh.decks:
        knots = [line[k:k + 3] for k in range(0, len(line), 3)]
        spots = [knots[0]]
        for a, b in zip(knots, knots[1:]):
            n = max(1, math.ceil(math.dist(a[:2], b[:2]) / STEP_M))
            spots += [[a[k] + (b[k] - a[k]) * i / n for k in range(3)] for i in range(1, n + 1)]
        laid = []
        for k, (x, z, y) in enumerate(spots):
            seen = surface(tris[(low[:, 0] <= x) & (high[:, 0] >= x) & (low[:, 2] <= z) & (high[:, 2] >= z)], x, y, z)
            laid.append([x, z, y if seen is None else seen])
        out.append([half, *(round(v, 2) for p in thinned(laid) for v in p)])
    return out


def surface(tris, x, y, z):
    """The height of the grass over a point that is nearest to y, or None."""
    found = None
    for a, b, c in tris:
        area = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
        if abs(area) < 1e-9:
            continue
        u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / area
        v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / area
        at = float(u * a[1] + v * b[1] + (1 - u - v) * c[1])
        if min(u, v, 1 - u - v) > -.005 and abs(at - y) < NEAR_M and (found is None or abs(at - y) < abs(found - y)):
            found = at
    return found


def thinned(points):
    """Without the points that lie on the line between their neighbours."""
    kept, first = [points[0]], 0
    for k in range(2, len(points) + 1):
        a, b = np.array(points[first]), np.array(points[min(k, len(points) - 1)])
        t = np.linspace(0, 1, k - first + 1)[1:-1, None] if k < len(points) else None
        if t is None or np.abs(a + (b - a) * t - np.array(points[first + 1:k])).max() > LINE_M:
            kept.append(points[k - 1])
            first = k - 1
    return kept
