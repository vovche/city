"""Region-coherent ground for the Okhtyrka open land.

Helpers shared with the ground stage: map terrain triangles to the grid slots, find shared
edges, grow edge-connected regions of similar shade and measure how much planned canopy covers
a triangle.
Pure numpy: no OSM, no I/O. `python3 map/generator/ground_regions.py` runs the self-check.
"""
import numpy as np

DARK_GREEN_RED_RATIO = 1.05
DARK_GREEN_BLUE_RATIO = 1.08
DARK_GREEN_MAX_BRIGHTNESS = 105.0
GRID_VERTEX_TOLERANCE_M = 0.01


def is_dark_green(rgb):
    """Forest-coloured pixels: green above red and blue, and not too bright. `rgb` is (..., 3)."""
    rgb = np.asarray(rgb)
    return (
        (rgb[..., 1] > rgb[..., 0] * DARK_GREEN_RED_RATIO)
        & (rgb[..., 1] > rgb[..., 2] * DARK_GREEN_BLUE_RATIO)
        & (rgb.mean(axis=-1) < DARK_GREEN_MAX_BRIGHTNESS)
    )


def pixel_features(pooled, half_x, half_z, pool_m, cell_x, cell_z, grid):
    """Per terrain triangle, from every pooled pixel whose centre lies in it.

    `pooled` is the (rows, cols, 3) raster in sRGB 0..255 with NaN where a source tile is missing;
    row/column (j, i) starts at (-half_x + i * pool_m, -half_z + j * pool_m). Triangle
    `2 * (iz * grid + ix)` is the upper-right half of cell (ix, iz), `+ 1` the lower-left half.
    Returns `count` (pixels), `sum` (count, 3) and `dark` (dark-green pixels), each of length
    `grid * grid * 2`.
    """
    triangles = grid * grid * 2
    rows, cols = pooled.shape[:2]
    px = -half_x + (np.arange(cols) + 0.5) * pool_m
    pz = -half_z + (np.arange(rows) + 0.5) * pool_m
    ix = np.clip((px + half_x) // cell_x, 0, grid - 1).astype(np.int64)
    iz = np.clip((pz + half_z) // cell_z, 0, grid - 1).astype(np.int64)
    # the diagonal runs corner to corner, so the half is told by the offset inside the cell
    lower_left = ((pz + half_z) % cell_z)[:, None] > ((px + half_x) % cell_x)[None, :]
    slot = 2 * (iz[:, None] * grid + ix[None, :]).ravel() + lower_left.ravel().astype(np.int64)
    rgb = pooled.reshape(-1, 3).astype(np.float64)
    valid = np.isfinite(rgb).all(axis=1)
    rgb = np.where(valid[:, None], rgb, 0.0)
    count = np.bincount(slot, weights=valid.astype(np.float64), minlength=triangles)
    total = np.stack([np.bincount(slot, weights=rgb[:, c], minlength=triangles) for c in range(3)], axis=1)
    dark = np.bincount(slot, weights=(valid & is_dark_green(rgb)).astype(np.float64), minlength=triangles)
    return {'count': count, 'sum': total, 'dark': dark}


def cell_slots(xz, half_x, half_z, cell_x, cell_z, grid):
    """Terrain triangle id of each triangle in `xz` (n, 3, 2), or -1 for any other triangle.

    A terrain triangle spans exactly one grid cell; the one holding the lower-left corner is the
    second half of the cell, the one without it the first.
    """
    low = xz.min(axis=1)
    high = xz.max(axis=1)
    ix = np.rint((low[:, 0] + half_x) / cell_x).astype(np.int64)
    iz = np.rint((low[:, 1] + half_z) / cell_z).astype(np.int64)
    on_grid = (
        (np.abs(-half_x + ix * cell_x - low[:, 0]) < GRID_VERTEX_TOLERANCE_M)
        & (np.abs(-half_z + iz * cell_z - low[:, 1]) < GRID_VERTEX_TOLERANCE_M)
        & (np.abs(high[:, 0] - low[:, 0] - cell_x) < GRID_VERTEX_TOLERANCE_M)
        & (np.abs(high[:, 1] - low[:, 1] - cell_z) < GRID_VERTEX_TOLERANCE_M)
        & (ix >= 0) & (ix < grid) & (iz >= 0) & (iz < grid)
    )
    at_low_x = np.abs(xz[:, :, 0] - low[:, None, 0]) < GRID_VERTEX_TOLERANCE_M
    at_high_z = np.abs(xz[:, :, 1] - high[:, None, 1]) < GRID_VERTEX_TOLERANCE_M
    second = (at_low_x & at_high_z).any(axis=1)
    slot = 2 * (iz * grid + ix) + second.astype(np.int64)
    return np.where(on_grid, slot, -1)


def edge_pairs(xz):
    """Indices (u, v) of the triangle pairs that share an edge. `xz` is (n, 3, 2) in metres."""
    count = len(xz)
    # vertices are shared exactly, so a quantised coordinate identifies one
    key = np.rint(xz * 100).astype(np.int64)
    vertex = key[..., 0] * 0x1_0000_0000 + key[..., 1]
    owner = np.tile(np.arange(count), 3)  # edge lists go slot by slot: all first edges, then second, third
    a = np.concatenate([vertex[:, 0], vertex[:, 1], vertex[:, 2]])
    b = np.concatenate([vertex[:, 1], vertex[:, 2], vertex[:, 0]])
    low, high = np.minimum(a, b), np.maximum(a, b)
    order = np.lexsort((high, low))
    low, high, owner = low[order], high[order], owner[order]
    same = (low[1:] == low[:-1]) & (high[1:] == high[:-1])
    return owner[:-1][same], owner[1:][same]


def grow_regions(u, v, colour, group, threshold, min_size):
    """Region id per triangle: -1 where `group` is -1, else the lowest triangle index of the region.

    Edge-connected triangles of one group whose colours are closer than `threshold` (Euclidean
    RGB distance) form a region. A region of fewer than `min_size` triangles is then joined to the
    adjacent region of its group with the closest mean colour, until none is left with a neighbour.
    """
    count = len(colour)
    parent = list(range(count))

    def find(x):
        while parent[x] != x:
            parent[x] = parent[parent[x]]
            x = parent[x]
        return x

    distance = np.sqrt(((colour[u] - colour[v]) ** 2).sum(axis=1))
    joined = (group[u] >= 0) & (group[u] == group[v])
    for a, b in zip(u[joined & (distance < threshold)].tolist(), v[joined & (distance < threshold)].tolist()):
        ra, rb = find(a), find(b)
        if ra != rb:
            parent[max(ra, rb)] = min(ra, rb)
    while True:
        root = np.fromiter((find(i) for i in range(count)), np.int64, count)
        ids, inverse, sizes = np.unique(root, return_inverse=True, return_counts=True)
        small = sizes < min_size
        if not small.any():
            break
        ru, rv = root[u], root[v]
        between = joined & (ru != rv)
        left, right = inverse[u[between]], inverse[v[between]]
        # each small region names its closest neighbour; one merge per region and pass
        side = np.concatenate([left, right])
        other = np.concatenate([right, left])
        gap = np.concatenate([distance[between], distance[between]])
        pick = small[side]
        side, other, gap = side[pick], other[pick], gap[pick]
        if not len(side):
            break
        order = np.lexsort((gap, side))
        side, other = side[order], other[order]
        first = np.ones(len(side), dtype=bool)
        first[1:] = side[1:] != side[:-1]
        merged = False
        for a, b in zip(ids[side[first]].tolist(), ids[other[first]].tolist()):
            ra, rb = find(int(a)), find(int(b))
            if ra != rb:
                parent[max(ra, rb)] = min(ra, rb)
                merged = True
        if not merged:
            break
    root = np.fromiter((find(i) for i in range(count)), np.int64, count)
    return np.where(group >= 0, root, -1)


def canopy_coverage(mask, xz, half_x, half_z, step):
    """Share of each triangle's bounding box covered by `mask` cells.

    `mask[j, i]` is the cell starting at (-half_x + i*step, -half_z + j*step). Used to check
    that a solid forest floor is only placed where planned crowns actually cover the ground.
    """
    xz = np.asarray(xz, dtype=np.float64)
    if not len(xz):
        return np.zeros(0)
    rows, cols = mask.shape
    low = xz.min(axis=1)
    high = xz.max(axis=1)
    # a box edge exactly on a cell line does not overlap the cell beyond it
    i0 = np.clip(((low[:, 0] + half_x) // step).astype(np.int64), 0, cols - 1)
    i1 = np.clip(np.floor((high[:, 0] + half_x) / step - 1e-9).astype(np.int64), 0, cols - 1)
    j0 = np.clip(((low[:, 1] + half_z) // step).astype(np.int64), 0, rows - 1)
    j1 = np.clip(np.floor((high[:, 1] + half_z) / step - 1e-9).astype(np.int64), 0, rows - 1)
    integral = np.pad(mask.astype(np.int64), ((1, 0), (1, 0))).cumsum(axis=0).cumsum(axis=1)
    inside = (integral[j1 + 1, i1 + 1] - integral[j0, i1 + 1]
              - integral[j1 + 1, i0] + integral[j0, i0])
    cells = (i1 - i0 + 1) * (j1 - j0 + 1)
    return inside / np.maximum(cells, 1)


def principal_axis(x, z):
    """Direction (dx, dz) of the longest spread of the points, unit length."""
    x, z = np.asarray(x, np.float64), np.asarray(z, np.float64)
    dx, dz = x - x.mean(), z - z.mean()
    sxx, szz, sxz = (dx * dx).sum(), (dz * dz).sum(), (dx * dz).sum()
    angle = 0.5 * np.arctan2(2.0 * sxz, sxx - szz)
    return float(np.cos(angle)), float(np.sin(angle))


if __name__ == '__main__':
    rng = np.random.RandomState(7)
    # one 4x4 grid of cells, three flat-colour fields plus one odd triangle
    grid, cell, half = 4, 10.0, 20.0
    xs = -half + np.arange(grid + 1) * cell
    xz = []
    for iz in range(grid):
        for ix in range(grid):
            x0, x1, z0, z1 = xs[ix], xs[ix + 1], xs[iz], xs[iz + 1]
            xz.append([(x0, z0), (x1, z0), (x1, z1)])
            xz.append([(x0, z0), (x1, z1), (x0, z1)])
    xz = np.asarray(xz, np.float64)
    slots = cell_slots(xz, half, half, cell, cell, grid)
    assert np.array_equal(slots, np.arange(2 * grid * grid)), 'grid triangles map to their own slots'
    assert cell_slots(np.array([[(0.0, 0.0), (5.0, 0.0), (5.0, 5.0)]]), half, half, cell, cell, grid)[0] == -1
    u, v = edge_pairs(xz)
    assert len(u) == 3 * grid * grid - 2 * grid, 'each interior and diagonal edge once, none of the rim'
    pairs = list(zip(u.tolist(), v.tolist()))
    assert len(pairs) == len(set(pairs)) and len(pairs) == len({(b, a) for a, b in pairs}), 'no edge twice'

    column = slots // 2 % grid
    colour = np.zeros((len(slots), 3))
    for c, base in enumerate(((120, 110, 60), (70, 110, 50), (150, 130, 90))):
        chosen = column == c
        colour[chosen] = base + rng.uniform(-2.0, 2.0, (chosen.sum(), 3))
    rest = column == 3
    colour[rest] = (70, 110, 50) + rng.uniform(-2.0, 2.0, (rest.sum(), 3))
    odd = 2 * (1 * grid + 3)
    colour[odd] += (60.0, -30.0, 20.0)
    group = np.zeros(len(slots), np.int64)
    group[2 * (0 * grid + 0)] = -1
    region = grow_regions(u, v, colour, group, threshold=8.0, min_size=4)
    assert region[0] == -1 and (region[1:] >= 0).all(), 'the ungrouped triangle stays alone'
    regions = np.unique(region[1:])
    assert len(regions) == 4, f'four columns: two share a colour but are not adjacent ({len(regions)})'
    assert region[odd] == region[odd + 1], 'the odd triangle joined the rest of its cell'
    assert np.unique(region[1:], return_counts=True)[1].min() >= 4, 'no region smaller than min_size'
    assert len(np.unique(region[column == 2])) == 1 and len(np.unique(region[column == 0][1:])) == 1
    assert np.allclose(principal_axis([0, 1, 2, 3], [0, 0, 0, 0]), (1.0, 0.0)), 'axis of a line along x'

    pooled = np.full((grid * 4, grid * 4, 3), np.nan, np.float32)
    pool_m = cell / 4
    for iz in range(grid):
        for ix in range(grid):
            r0, c0 = iz * 4, ix * 4
            pooled[r0:r0 + 4, c0:c0 + 4] = (70, 110, 50)
            for r in range(4):
                for c in range(4):
                    px = -half + (c0 + c + 0.5) * pool_m
                    pz = -half + (r0 + r + 0.5) * pool_m
                    if (pz + half) % cell <= (px + half) % cell:
                        pooled[r0 + r, c0 + c] = (150, 130, 90)
    features = pixel_features(pooled, half, half, pool_m, cell, cell, grid)
    assert features['count'].sum() == (grid * 4) ** 2, 'every pixel lands in one triangle'
    first = features['sum'][0::2] / features['count'][0::2, None]
    second = features['sum'][1::2] / features['count'][1::2, None]
    assert np.allclose(first, (150, 130, 90), atol=1.5) and np.allclose(second, (70, 110, 50), atol=1.5), 'halves keep their colours'
    assert (features['dark'][1::2] == features['count'][1::2]).all() and features['dark'][0::2].sum() == 0, 'dark-green count'

    # canopy coverage: full inside the mask, bare in an empty cell, partial across the edge
    cmask = np.zeros((4, 4), dtype=bool)
    cmask[1:3, 1:3] = True
    cov = canopy_coverage(cmask, np.asarray([
        [(0.0, 0.0), (10.0, 0.0), (10.0, 10.0)],
        [(-20.0, -20.0), (-10.0, -20.0), (-20.0, -10.0)],
        [(-10.0, -10.0), (10.0, -10.0), (10.0, 10.0)],
        [(-20.0, -10.0), (10.0, -10.0), (10.0, 10.0)],
    ]), half, half, cell)
    assert cov[0] == 1.0 and cov[1] == 0.0 and cov[2] == 1.0, cov
    assert cov[3] == 4 / 6, cov
    print('ground_regions self-check OK')
