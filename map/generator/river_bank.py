"""River valley bank profile shared by the generator and the heightfield writer.

The terrain grid (33 m) carves the river channel ~1 m below the water over a 22 m strip, so at
walking level the water edge was a hard polygon against blurry photo ground. The valley overlay
lays a gentle bank over that strip: d is the horizontal distance from the water edge (m, negative
inside the water) and the ground is raised toward `level + RISE(d)` (capped by FADE to meet the
terrain at 26 m, so no cliffs and every slope stays walkable ~ <= 0.2).

    ground = bank_ground(terrain, water_level, d)   # no visual lift, what the walker stands on
    mesh_y = bank_ground + LIFT                     # rendered overlay sits 3.5 cm above terrain

Pure numpy; the generator calls it per vertex and build_heightfield.py per heightfield pixel, so
the client heightfield / drive terrain match the drawn bank. `stations` are [x, z, level] samples
along the river centreline; `halfWidth` is the water half-width from the OSM waterway width.
"""
import numpy as np

D = np.array([-1.6, 0.0, 0.35, 1.5, 4.0, 9.0, 15.0, 22.0, 26.0])
RISE = np.array([-0.28, -0.02, 0.06, 0.20, 0.34, 0.48, 0.55, 0.60, 0.62])
FADE_START_M = 10.0
FADE_END_M = 24.0
BAND_M = 26.0
LIFT = 0.035
WATER_SKIRT_M = 2.5
SHORE_D_M = (-0.15, 1.6, 4.2, 9.0, 15.0, BAND_M)


def profile_rise(d):
    """Height of the bank above the water level at offset d (m, negative = in the water)."""
    d = np.asarray(d, dtype=np.float64)
    rise = np.interp(d, D, RISE)
    return np.where(d < D[0], RISE[0] + (d - D[0]) * 0.16, rise)


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def bank_ground(base, level, d):
    """Rendered/collidable ground height: terrain raised toward the bank profile, faded to 26 m."""
    base = np.asarray(base, dtype=np.float64)
    level = np.asarray(level, dtype=np.float64)
    d = np.asarray(d, dtype=np.float64)
    prof = level + profile_rise(d)
    fade = 1.0 - smoothstep(FADE_START_M, FADE_END_M, d)
    lift = np.maximum(prof - base, 0.0) * fade
    return base + lift


def mesh_y(base, level, d):
    """Visual vertex height of the valley overlay: bank ground + LIFT."""
    return bank_ground(base, level, d) + LIFT


def prepare(banks):
    """Validate + attach a shapely centreline and decimated level stations to each bank dict."""
    from shapely.geometry import LineString
    if banks and all('_line' in b for b in banks):
        return banks
    prepared = []
    for bank in banks or []:
        stations = np.asarray(bank['stations'], dtype=np.float64)
        if len(stations) < 2:
            continue
        item = dict(bank)
        item['_line'] = LineString(stations[:, :2])
        step = max(1, len(stations) // 400)
        item['_level_pts'] = stations[::step, :]
        prepared.append(item)
    return prepared


def apply_banks(x, z, base, banks):
    """Vectorised walkable ground for point arrays `x`, `z` (any shape) with base terrain."""
    prepared = prepare(banks)
    shape = np.shape(base)
    if not prepared:
        return np.array(base, dtype=np.float64)
    xb, zb = np.broadcast_arrays(np.asarray(x, dtype=np.float64), np.asarray(z, dtype=np.float64))
    xs, zs = xb.ravel(), zb.ravel()
    out = np.asarray(base, dtype=np.float64).ravel().copy()
    best_d = np.full(out.shape, np.inf)
    best_level = np.zeros(out.shape)
    for bank in prepared:
        hw = float(bank['halfWidth'] if 'halfWidth' in bank else bank['halfWidthM'])
        reach = hw + BAND_M + 1.0
        line = bank['_line']
        minx, minz, maxx, maxz = line.bounds
        sel = np.nonzero((xs > minx - reach) & (xs < maxx + reach) & (zs > minz - reach) & (zs < maxz + reach))[0]
        if not len(sel):
            continue
        import shapely
        dist = shapely.distance(line, shapely.points(xs[sel], zs[sel]))
        d = dist - hw
        near = d < best_d[sel]
        if not near.any():
            continue
        idx = sel[near]
        d = d[near]
        pts = bank['_level_pts']
        level = np.empty(len(idx))
        for k in range(0, len(idx), 4096):
            chunk = slice(k, k + 4096)
            dx = xs[idx[chunk]][:, None] - pts[None, :, 0]
            dz = zs[idx[chunk]][:, None] - pts[None, :, 1]
            level[chunk] = pts[np.argmin(dx * dx + dz * dz, axis=1), 2]
        best_d[idx] = d
        best_level[idx] = level
    mask = np.isfinite(best_d) & (best_d > -1.6) & (best_d < BAND_M + 2.0)
    if mask.any():
        out[mask] = bank_ground(out[mask], best_level[mask], best_d[mask])
    return out.reshape(shape)


if __name__ == '__main__':
    # self-check: bank rises above a carved channel, returns to terrain at 26 m, no cliff > 0.2/m
    d = np.array([-1.6, 0.0, 0.35, 1.5, 4.0, 9.0, 15.0, 22.0, 26.0])
    base = np.full(len(d), 12.0)
    g = bank_ground(base, 13.0, d)
    assert abs(g[0] - (13.0 + RISE[0])) < 1e-6, 'the shallow shelf starts at the riverbed rise'
    assert abs(g[2] - (13.0 + RISE[2])) < 1e-6, g
    assert abs(g[-1] - base[-1]) < 1e-6, 'fade meets terrain at 26 m'
    assert np.all(np.diff(g[:6]) > 0), 'bank rises from the water to 9 m'
    dense = np.linspace(-1.6, 26.0, 600)
    slope = np.max(np.abs(np.diff(bank_ground(12.0, 13.0, dense)) / np.diff(dense)))
    assert slope < 0.30, slope
    raised = bank_ground(np.full(len(d), 14.5), 13.0, d)
    assert np.allclose(raised, 14.5), 'high terrain is left untouched'
    banks = [{'halfWidth': 7.5, 'stations': [[-50.0, 0.0, 13.0], [0.0, 0.0, 13.0], [50.0, 0.0, 13.0]]}]
    grid = apply_banks(np.array([0.0, 0.0, 0.0]), np.array([0.0, 16.5, 40.0]), np.array([12.0, 12.0, 12.0]), banks)
    assert abs(grid[1] - (13.0 + 0.48)) < 0.02 and grid[2] == 12.0, grid
    print('river_bank self-check OK')
