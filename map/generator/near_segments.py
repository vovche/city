"""The nearest of many line segments: the answer of testing them one by one in list order, but fast.

numpy narrows the segments down to those within rounding error of the best one. The winner among
them is found with plain floats, so the result does not depend on the vector code of the machine.
"""
import math

import numpy as np

# Segments whose distance is this close to the smallest one are compared exactly, m.
SAME_M = 1e-6
# Shorter segments have no direction (squared length, m2).
MIN_LENGTH2 = 1e-6


def segments(lines):
    """Rows (ax, az, ex, ez, length2, owner, index) of `lines`, pairs of (owner, points)."""
    rows = []
    for owner, points in lines:
        for index in range(len(points) - 1):
            ax, az = points[index]
            bx, bz = points[index + 1]
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 >= MIN_LENGTH2:
                rows.append((ax, az, ex, ez, length2, owner, index))
    return rows


def nearest_of(rows, x, z, max_dist=math.inf):
    """(distance, owner, px, pz, ux, uz, index) of the first nearest row closer than `max_dist`."""
    best = None
    for ax, az, ex, ez, length2, owner, index in rows:
        t = max(0.0, min(1.0, ((x - ax) * ex + (z - az) * ez) / length2))
        px, pz = ax + ex * t, az + ez * t
        dist = math.hypot(x - px, z - pz)
        if dist < max_dist and (best is None or dist < best[0]):
            inv = 1.0 / math.sqrt(length2)
            best = (dist, owner, px, pz, ex * inv, ez * inv, index)
    return best


class NearSegments:
    """Many questions about the same lines."""

    def __init__(self, lines):
        self.rows = segments(lines)
        self.table = np.array([row[:5] for row in self.rows], dtype=np.float64).reshape(-1, 5).T

    def nearest(self, x, z, max_dist=math.inf):
        if not self.rows:
            return None
        ax, az, ex, ez, length2 = self.table
        t = np.clip(((x - ax) * ex + (z - az) * ez) / length2, 0.0, 1.0)
        away = np.hypot(x - (ax + ex * t), z - (az + ez * t))
        close = np.flatnonzero(away <= away.min() + SAME_M)
        return nearest_of([self.rows[k] for k in close], x, z, max_dist)
