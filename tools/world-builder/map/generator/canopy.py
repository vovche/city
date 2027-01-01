"""Local Okhtyrka canopy-height grid helpers shared by the fetcher and generators.

The Meta/WRI CHM v2 window is resampled onto the same local equirectangular metre grid
as build_data.py:

    x = (lon - LON0) * M_PER_DEG_LON     (+x = east)
    z = (LAT0 - lat) * M_PER_DEG_LAT     (+z = south)

This module also owns the tree-height rule: where the local CHM has canopy at a tree
site (>= 2.5 m), scale is derived from the CHM height and the species' base height in
the client's volumetric tree model; elsewhere the generator's own scale is kept.
"""
import math
import os
from pathlib import Path

import numpy as np

import city_site

# Keep these constants in lockstep with build_data.py.
ORIGIN_LAT, ORIGIN_LON = city_site.LAT0, city_site.LON0
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(ORIGIN_LAT))

# Requested Okhtyrka bounding box (degrees).
BBOX_LAT_MIN = 50.268
BBOX_LAT_MAX = 50.352
BBOX_LON_MIN = 34.832
BBOX_LON_MAX = 34.962

CACHE_DIR = Path(os.environ.get('OKHTYRKA_CANOPY_DIR', Path.home() / '.cache/okhtyrka/meta-canopy'))
DEFAULT_OUT = CACHE_DIR / 'okhtyrka-chm-v2.npz'
DEFAULT_STEP = 2.0
WEB_MERCATOR_R = 6378137.0

# Base height in metres of each species at scale 1 in the client's volumetric tree model
# (client/src/render/volumetric-trees.ts SPECIES_SHAPES; order matches TREE_SPECIES).
TREE_SPECIES_BASE_HEIGHT_M = (13.0, 10.2, 14.0, 11.0, 11.0, 9.4)
# CHM values below this are ground noise / low shrubs, not a tree canopy.
CANOPY_MIN_TREE_HEIGHT_M = 2.5
CANOPY_TREE_SCALE_MIN = 0.35
CANOPY_TREE_SCALE_MAX = 3.0
# Bump when the cache format or content changes.
CACHE_VERSION = 1


def xy(lon, lat):
    """Lon/lat -> local Okhtyrka metres (same formula as build_data.py: +x east, +z south)."""
    return ((np.asarray(lon, dtype=np.float64) - ORIGIN_LON) * M_PER_DEG_LON,
            (ORIGIN_LAT - np.asarray(lat, dtype=np.float64)) * M_PER_DEG_LAT)


def lonlat(x, z):
    """Local Okhtyrka metres -> lon/lat (same formula as build_data.py)."""
    return (ORIGIN_LON + np.asarray(x, dtype=np.float64) / M_PER_DEG_LON,
            ORIGIN_LAT - np.asarray(z, dtype=np.float64) / M_PER_DEG_LAT)


def lonlat_to_mercator(lon, lat):
    """WGS84 lon/lat in degrees -> EPSG:3857 metres (exact spherical Mercator)."""
    lon = np.asarray(lon, dtype=np.float64)
    lat = np.asarray(lat, dtype=np.float64)
    x = WEB_MERCATOR_R * np.radians(lon)
    y = WEB_MERCATOR_R * np.log(np.tan(np.pi / 4.0 + np.radians(lat) / 2.0))
    return x, y


def grid_from_bbox(lat_min, lat_max, lon_min, lon_max, step=DEFAULT_STEP):
    """Local grid aligned to multiples of ``step`` covering the lon/lat bounding box.

    Returns ``(x0, z0, nx, nz)`` where pixel (row i, col j) has its centre at
    ``x = x0 + (j + 0.5) * step`` and ``z = z0 + (i + 0.5) * step``.
    Row 0 is the northern edge (smallest z), col 0 the western edge (smallest x).
    """
    step = float(step)
    xs, zs = [], []
    for lon in (lon_min, lon_max):
        for lat in (lat_min, lat_max):
            x, z = xy(lon, lat)
            xs.append(float(x))
            zs.append(float(z))
    x0 = math.floor(min(xs) / step) * step
    x1 = math.ceil(max(xs) / step) * step
    z0 = math.floor(min(zs) / step) * step
    z1 = math.ceil(max(zs) / step) * step
    nx = int(round((x1 - x0) / step))
    nz = int(round((z1 - z0) / step))
    return x0, z0, nx, nz


def bilinear_sample(array, col, row, fill=0.0):
    """Sample a 2-D array at fractional column/row coordinates with bilinear interpolation.

    Pixel centres are integer indices 0..w-1 / 0..h-1 (edges inclusive);
    points outside the array are treated as ``fill``.
    """
    arr = np.asarray(array, dtype=np.float32)
    col = np.asarray(col, dtype=np.float64)
    row = np.asarray(row, dtype=np.float64)
    valid = np.isfinite(col) & np.isfinite(row)
    h, w = arr.shape
    out = np.zeros(col.shape, dtype=np.float64) + float(fill)
    if h == 0 or w == 0:
        return out
    ok = valid & (col >= 0) & (col <= w - 1) & (row >= 0) & (row <= h - 1)
    if not ok.any():
        return out
    if h == 1 or w == 1:
        cc = np.clip(np.rint(col[ok]), 0, w - 1).astype(np.int64)
        rr = np.clip(np.rint(row[ok]), 0, h - 1).astype(np.int64)
        out[ok] = arr[rr, cc].astype(np.float64)
        return out
    c = np.where(ok, col, 0.0)
    r = np.where(ok, row, 0.0)
    # Clamp the cell origin so the last pixel centre uses cell (w-2, h-2) with t=1.
    c0 = np.minimum(np.floor(c).astype(np.int64), w - 2)
    r0 = np.minimum(np.floor(r).astype(np.int64), h - 2)
    tc = c - c0
    tr = r - r0
    rr = r0[ok]
    cc = c0[ok]
    v00 = arr[rr, cc].astype(np.float64)
    v10 = arr[rr, cc + 1].astype(np.float64)
    v01 = arr[rr + 1, cc].astype(np.float64)
    v11 = arr[rr + 1, cc + 1].astype(np.float64)
    tx = tc[ok]
    ty = tr[ok]
    out[ok] = ((v00 * (1.0 - tx) + v10 * tx) * (1.0 - ty)
               + (v01 * (1.0 - tx) + v11 * tx) * ty)
    return out


def sample_chm_grid(chm, x0, z0, step, x, z):
    """Sample a local CHM grid at local world metres (x, z).

    ``(x0, z0)`` is the north-west corner of the grid and pixels are centred at
    ``x0 + (j + 0.5) * step`` / ``z0 + (i + 0.5) * step`` (same convention as the
    heightfield). Returns heights in metres (float). Outside the grid returns 0.
    """
    arr = np.asarray(chm, dtype=np.float32)
    x = np.asarray(x, dtype=np.float64)
    z = np.asarray(z, dtype=np.float64)
    if arr.ndim != 2:
        raise ValueError('chm must be a 2-D array')
    col = (x - float(x0)) / float(step) - 0.5
    row = (z - float(z0)) / float(step) - 0.5
    col = np.clip(col, 0.0, arr.shape[1] - 1.0)
    row = np.clip(row, 0.0, arr.shape[0] - 1.0)
    inside = ((x >= float(x0)) & (x <= float(x0) + arr.shape[1] * float(step))
              & (z >= float(z0)) & (z <= float(z0) + arr.shape[0] * float(step)))
    sampled = bilinear_sample(arr, col, row)
    return np.where(inside, sampled, 0.0)


def resample_from_window(source, transform, window_row_off, window_col_off,
                         x0, z0, nx, nz, step):
    """Resample a source raster window onto the local (x, z) grid.

    ``source`` is the 2-D array read from the GeoTIFF window whose top-left source pixel
    is ``(window_col_off, window_row_off)`` in the full dataset. ``transform`` is the
    dataset's affine transform (EPSG:3857 for the Meta CHM). Every destination pixel centre
    is mapped local (x, z) -> lon/lat -> EPSG:3857, then bilinearly sampled.
    """
    col_centres = x0 + (np.arange(nx, dtype=np.float64) + 0.5) * step
    row_centres = z0 + (np.arange(nz, dtype=np.float64) + 0.5) * step
    xx, zz = np.meshgrid(col_centres, row_centres)
    lon, lat = lonlat(xx, zz)
    mx, my = lonlat_to_mercator(lon, lat)
    px = (mx - transform.c) / transform.a
    py = (my - transform.f) / transform.e
    col = px - float(window_col_off)
    row = py - float(window_row_off)
    vals = bilinear_sample(source, col, row)
    return np.clip(np.rint(vals), 0, 255).astype(np.uint8)


def load_canopy(path=DEFAULT_OUT, required=False):
    """Load a local CHM grid NPZ; returns None when missing unless ``required``."""
    path = Path(path)
    if not path.is_file():
        if required:
            raise FileNotFoundError(f'canopy CHM NPZ not found: {path}')
        return None
    try:
        with np.load(path, allow_pickle=False) as z:
            chm = np.asarray(z['chm'])
            if chm.ndim != 2 or chm.size == 0:
                raise ValueError(f'{path}: chm must be a non-empty 2-D array')
            x0, z0, step = float(z['x0']), float(z['z0']), float(z['step'])
            if not math.isfinite(step) or step <= 0:
                raise ValueError(f'{path}: step {step!r} is not positive')
            return {
                'chm': chm,
                'x0': x0, 'z0': z0, 'step': step,
                'x1': x0 + chm.shape[1] * step,
                'z1': z0 + chm.shape[0] * step,
                'path': str(path),
                'source_url': str(z['source_url']) if 'source_url' in z else '',
                'attribution': str(z['attribution']) if 'attribution' in z else '',
                'license': str(z['license']) if 'license' in z else '',
            }
    except (OSError, ValueError, KeyError) as exc:
        if required:
            raise ValueError(f'{path}: invalid canopy NPZ ({exc})') from exc
        print(f'canopy CHM warning: ignoring invalid {path}: {exc}', flush=True)
        return None


def canopy_tree_scale(chm_height, species_idx, fallback_scale,
                      species_base_heights=TREE_SPECIES_BASE_HEIGHT_M,
                      min_height=CANOPY_MIN_TREE_HEIGHT_M,
                      min_scale=CANOPY_TREE_SCALE_MIN,
                      max_scale=CANOPY_TREE_SCALE_MAX):
    """Scale for one instanced tree: CHM height / species base height, else the fallback."""
    h = float(chm_height) if chm_height is not None else 0.0
    if not math.isfinite(h) or h < min_height:
        return float(fallback_scale)
    base = float(species_base_heights[int(species_idx)])
    return min(max(h / base, min_scale), max_scale)


def apply_canopy_heights(trees, canopy, species_base_heights=TREE_SPECIES_BASE_HEIGHT_M,
                         min_height=CANOPY_MIN_TREE_HEIGHT_M,
                         min_scale=CANOPY_TREE_SCALE_MIN,
                         max_scale=CANOPY_TREE_SCALE_MAX):
    """Override tree scales from CHM heights where a canopy exists.

    ``trees`` is the mutable list of ``[x, base, z, scale, species_idx, yaw]`` rows
    used by trees.json. Rows whose sample is outside the crop or below
    ``min_height`` keep their existing (generator + species) scale.
    """
    stats = {'total': len(trees), 'used': 0, 'fallback': 0, 'heights': []}
    if not trees or canopy is None:
        stats['fallback'] = len(trees)
        return stats
    rows = np.asarray(trees, dtype=np.float64)
    if rows.ndim != 2 or rows.shape[1] != 6:
        raise ValueError('instanced tree rows must be N x 6')
    heights = sample_chm_grid(canopy['chm'], canopy['x0'], canopy['z0'], canopy['step'],
                              rows[:, 0], rows[:, 2])
    used_heights = []
    for k, row in enumerate(trees):
        h = float(heights[k])
        if not math.isfinite(h) or h < min_height:
            stats['fallback'] += 1
            continue
        species_idx = int(row[4])
        if not 0 <= species_idx < len(species_base_heights):
            stats['fallback'] += 1
            continue
        row[3] = float(canopy_tree_scale(h, species_idx, row[3], species_base_heights,
                                         min_height, min_scale, max_scale))
        stats['used'] += 1
        used_heights.append(h)
    stats['heights'] = used_heights
    return stats
