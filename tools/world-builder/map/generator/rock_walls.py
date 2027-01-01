"""The rock of a mapped cliff: a face in beds of limestone laid over the steep terrain cells.

The terrain carries the walker, so the face stays close to it. The beds, their thickness and the
wear are drawn by a formula: nobody has measured them. Colour, joints and stains come from the game
(app/src/render/city/shaders/stone-wear.ts): one material here, or the change of it would show as blocks.
"""
import math

import numpy as np
import shapely

# Weathered limestone, linear: an estimate from photographs of the canyon.
COLORS = {'cliff_rock': [0.40, 0.375, 0.32]}
STEEP = math.cos(math.radians(50))   # terrain steeper than this is bare rock near a cliff
NEAR_M = 20.0
BACK = np.array([-18.0, -14.0, -11.0, -8.0, -5.5, -3.0])   # the turf on the rim, from inland to the edge
TURF = 'ground_grass_1'
STATION_M = 2.5
ACROSS = np.array([-3.0, -2.1, -1.0, 0.0, 1.0, 2.1, 3.2, 4.4, 6.0])
LEDGE_M = 1.1                        # how far a bed stands out at most, about
WAVE_M = 11.0                        # the face swings in and out over about this length
CLEFT_M = 0.7
MIN_WALL_M = 2.5
GENTLE = 1.3                         # metres out per metre up: the slope of a shelf, not of a face
UNBROKEN = 2.2                       # the same for a cliff whose lowest bed runs on: no boxes of rock at its foot


def _noise(a, b, seed):
    v = math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
    return v - math.floor(v)


def _wave(x, b, seed):
    """Smooth 0..1 along the wall, about one wave per unit."""
    i = math.floor(x)
    f = x - i
    f = f * f * (3 - 2 * f)
    return _noise(i, b, seed) * (1 - f) + _noise(i + 1, b, seed) * f


def steep(triangles, walls):
    """Mask of terrain triangles that are the bare rock of a wall."""
    if not walls:
        return np.zeros(len(triangles), bool)
    u, v = triangles[:, 1] - triangles[:, 0], triangles[:, 2] - triangles[:, 0]
    normal = np.cross(u, v)
    up = np.abs(normal[:, 1]) / np.maximum(np.linalg.norm(normal, axis=1), 1e-9)
    lines = shapely.union_all([shapely.LineString([p[:2] for p in w['points']]) for w in walls])
    shapely.prepare(lines)
    middle = triangles.mean(axis=1)
    mask = up < STEEP
    mask[mask] = shapely.dwithin(lines, shapely.points(middle[mask][:, [0, 2]]), NEAR_M)
    return mask


def rim(edges, heights, half):
    """Upright faces along the edge of the city, from its own ground to the land outside, seen from
    both sides. `edges`: heights of that land in the north, south, west and east."""
    n = len(heights) - 1
    at = np.linspace(-half, half, n + 1)
    own = (heights[0], heights[n], [row[0] for row in heights], [row[n] for row in heights])
    out = []
    for side in range(4):
        fixed = -half if side in (0, 2) else half
        for i in range(n):
            quad = [(at[k], h[k] + dy) for k in (i, i + 1) for h, dy in ((own[side], 0.0), (edges[side], 0.0))]
            (u, a0), (_, b0), (v, a1), (_, b1) = quad
            if max(abs(a0 - b0), abs(a1 - b1)) < 0.05:
                continue
            p, q, r, s = ((t, float(y), fixed) if side < 2 else (fixed, float(y), t)
                          for t, y in ((u, a0), (v, a1), (v, b1), (u, b0)))
            for tri in ((p, q, r), (p, r, s)):
                out += [tri, (tri[0], tri[2], tri[1])]
    return out


def beds():
    """Heights where one bed of the rock ends and the next begins, from the lowest ground up."""
    levels = [0.0]
    while levels[-1] < 200:
        levels.append(levels[-1] + 0.9 + 2.0 * _noise(len(levels), 3, 5.0) ** 2)
    return np.array(levels)


def rim_turf(x, z, nx, nz, height_at, taken):
    """Heights of the turf behind the edge, a row per station. The cells of the terrain climb a rim that
    runs across them in teeth; the turf lies on the tips of the teeth. `taken`: a street or a house."""
    px, pz = x[:, None] + nx[:, None] * BACK, z[:, None] + nz[:, None] * BACK
    ground = np.array([[height_at(a, b) for a, b in zip(*row)] for row in zip(px, pz)])
    inland = np.array([ground[:, (BACK >= off - 7) & (BACK <= off)].max(axis=1) for off in BACK]).T
    pad = lambda rows: np.pad(rows, ((2, 2), (0, 0)), mode='edge')
    window = lambda rows: np.lib.stride_tricks.sliding_window_view(pad(rows), 5, axis=0)
    turf = window(window(inland).max(axis=-1)).mean(axis=-1)
    # It meets the ground inland, and a street or a house keeps the ground it stands on.
    keep = np.array([[taken(a, b) for a, b in zip(*row)] for row in zip(px, pz)]).any(axis=1).astype(float)
    free = 1 - window(window(keep[:, None]).max(axis=-1)).mean(axis=-1)
    lift = np.maximum(turf - ground, 0) * free * np.clip((BACK - BACK[0]) / 6.0, 0, 1)
    turf = ground + lift + 0.04
    turf[:, 0] = ground[:, 0] - 0.15
    return px, pz, turf


def face(wall, height_at, half, taken, gentle=GENTLE):
    """(material, triangle) of one wall; `points` rows are x, z, normal to the low side, wall height.

    Every bed is an upright band that stands out by its own amount, with a ledge on its top. The bands
    hang on the terrain: the profile across the wall says how far out each height lies."""
    rows = np.asarray(wall['points'])
    along = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(rows[:, :2], axis=0).T))))
    count = max(2, int(along[-1] / STATION_M) + 1)
    s = np.linspace(0, along[-1], count)
    x, z, nx, nz, tall = (np.interp(s, along, rows[:, k]) for k in range(5))
    # A sharp bend would fold the face over itself: turn the normals gradually.
    kernel = np.ones(5) / 5
    nx, nz = (np.convolve(np.pad(n, 2, mode='edge'), kernel, 'valid') for n in (nx, nz))
    norm = np.maximum(np.hypot(nx, nz), 1e-6)
    nx, nz = nx / norm, nz / norm
    levels = beds()
    px, pz, turf = rim_turf(x, z, nx, nz, height_at, taken)
    columns = []
    for i in range(count):
        y = np.array([height_at(x[i] + nx[i] * off, z[i] + nz[i] * off) for off in ACROSS])
        y[0] = turf[i, -1]
        y = np.minimum.accumulate(y) - 1e-4 * np.arange(len(y))     # falls all the way
        top, foot = y[0], y[-1] - 0.3
        reach = lambda h: float(np.interp(-h, -y, ACROSS))
        cut = np.clip(levels, foot, top)
        column = []
        for k in range(len(levels) - 1):
            low, high = float(cut[k]), float(cut[k + 1])
            # The band stands where the terrain is at its foot, so nothing of the ground shows through.
            # A bed keeps its depth for tens of metres; the whole face swings, and clefts cut it.
            wear = (0.45 * _noise(k, 1, 2.0) + 0.35 * _wave(s[i] / WAVE_M, k // 4, 1.0)
                    + 0.3 * _wave(s[i] / 4.0, k, 3.0)) * LEDGE_M
            wear -= CLEFT_M * max(0.0, _wave(s[i] / 5.0, 77, 6.0) - 0.72) / 0.28
            out = reach(low) + max(0.12, 0.15 + wear) * min(1.0, tall[i] / 6.0)
            # A shelf with a street or a path is no rock face: there the ground itself shows.
            bare = high - low > 0.02 and reach(low) - reach(high) < gentle * (high - low)
            column.append((low, high, x[i] + nx[i] * out, z[i] + nz[i] * out, bare))
        columns.append(column)
    out = []
    for i in range(count - 1):
        if min(tall[i], tall[i + 1]) < MIN_WALL_M or max(abs(x[i]), abs(z[i]), abs(x[i + 1]), abs(z[i + 1])) > half - 8:
            continue
        for k in range(len(BACK) - 1):
            quad = [(float(px[j, m]), float(turf[j, m]), float(pz[j, m])) for j, m in ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))]
            for tri in ((quad[0], quad[1], quad[2]), (quad[0], quad[2], quad[3])):
                n = np.cross(np.subtract(tri[1], tri[0]), np.subtract(tri[2], tri[0]))
                out.append((TURF, tri if n[1] > 0 else (tri[0], tri[2], tri[1])))
        a, b = columns[i], columns[i + 1]
        for k in range(len(levels) - 1):
            (al, ah, ax, az, rock_a), (bl, bh, bx, bz, rock_b) = a[k], b[k]
            if not rock_a and not rock_b:
                continue
            quads = [((ax, al, az), (bx, bl, bz), (bx, bh, bz), (ax, ah, az))]
            if k + 2 < len(levels) and (a[k + 1][4] or b[k + 1][4]):
                cx, cz = a[k + 1][2:4]
                dx, dz = b[k + 1][2:4]
                quads.append(((ax, ah, az), (bx, bh, bz), (dx, bh, dz), (cx, ah, cz)))
            for step, (p, q, r, t) in enumerate(quads):
                for tri in ((p, q, r), (p, r, t)):
                    n = np.cross(np.subtract(tri[1], tri[0]), np.subtract(tri[2], tri[0]))
                    if np.dot(n, n) < 1e-8:
                        continue
                    facing = n[1] if step else n[0] * nx[i] + n[2] * nz[i]
                    tri = tuple(tuple(float(v) for v in point) for point in tri)
                    out.append(('cliff_rock', tri if facing > 0 else (tri[0], tri[2], tri[1])))
    return out
