#!/usr/bin/env python3
"""Fetch the Meta / WRI High Resolution Canopy Height Map v2 window for Okhtyrka.

The global dataset is published as Cloud-Optimised GeoTIFFs on AWS Open Data
(CC BY 4.0, Tolan et al. 2024). Okhtyrka sits in tile 120312201.tif. This
script reads the bounding window (lat 50.268..50.352, lon 34.832..34.962) once,
caches the small EPSG:3857 GeoTIFF crop and local-grid NPZ in
``~/.cache/okhtyrka/meta-canopy/`` (``OKHTYRKA_CANOPY_DIR``), and resamples it onto the same
local grid as build_data.py (projection, sampling and tree-height helpers live in
``canopy.py`` and are re-exported here). Later runs reuse the cache without network.

Usage:
    python fetch_meta_canopy.py [--out PATH] [--step 2.0] [--force]
"""
import argparse
import math
import os
from pathlib import Path

import numpy as np

from canopy import (  # noqa: F401  (re-exported for generators/tests)
    BBOX_LAT_MAX, BBOX_LAT_MIN, BBOX_LON_MAX, BBOX_LON_MIN, CACHE_DIR, CACHE_VERSION,
    CANOPY_MIN_TREE_HEIGHT_M, CANOPY_TREE_SCALE_MAX, CANOPY_TREE_SCALE_MIN,
    DEFAULT_OUT, DEFAULT_STEP, M_PER_DEG_LAT, M_PER_DEG_LON, ORIGIN_LAT, ORIGIN_LON,
    TREE_SPECIES_BASE_HEIGHT_M, WEB_MERCATOR_R, apply_canopy_heights, bilinear_sample,
    canopy_tree_scale, grid_from_bbox, load_canopy, lonlat, lonlat_to_mercator,
    resample_from_window, sample_chm_grid, xy,
)

CHM_URL = (
    'https://dataforgood-fb-data.s3.amazonaws.com/'
    'forests/v1/alsgedi_global_v6_float/chm/120312201.tif'
)


def crop_path_for(out_path):
    """Cached raw GeoTIFF crop path beside the local-grid NPZ."""
    out_path = Path(out_path)
    return out_path.with_name(out_path.stem + '-window.tif')


def _write_npz(out_path, chm, x0, z0, nx, nz, step, lat_min, lat_max, lon_min, lon_max, url):
    out_path = Path(out_path)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        out_path,
        cache_version=np.int32(CACHE_VERSION),
        chm=chm,
        x0=np.float64(x0),
        z0=np.float64(z0),
        step=np.float64(step),
        nx=np.int32(nx),
        nz=np.int32(nz),
        origin_lat=np.float64(ORIGIN_LAT),
        origin_lon=np.float64(ORIGIN_LON),
        m_per_deg_lat=np.float64(M_PER_DEG_LAT),
        m_per_deg_lon=np.float64(M_PER_DEG_LON),
        bbox_lat_min=np.float64(lat_min),
        bbox_lat_max=np.float64(lat_max),
        bbox_lon_min=np.float64(lon_min),
        bbox_lon_max=np.float64(lon_max),
        source_url=np.asarray(url),
        license=np.asarray('CC BY 4.0'),
        attribution=np.asarray(
            'Meta & World Resources Institute, High Resolution Canopy Height Map v2 '
            '(Tolan et al. 2024)'),
    )


def _stats_from_chm(chm, out_path, x0, z0, step, cached, source):
    return {
        'path': str(out_path),
        'shape': tuple(int(v) for v in chm.shape),
        'x0': x0, 'z0': z0,
        'x1': x0 + chm.shape[1] * step, 'z1': z0 + chm.shape[0] * step,
        'step': step,
        'cached': cached,
        'source': source,
        'min': int(chm.min()),
        'max': int(chm.max()),
        'mean': float(chm.mean()),
        'nonzero': int(np.count_nonzero(chm)),
        'nonzero_pct': 100.0 * float(np.count_nonzero(chm)) / chm.size,
        'ge_2_5m': int(np.count_nonzero(chm >= CANOPY_MIN_TREE_HEIGHT_M)),
        'ge_4m': int(np.count_nonzero(chm >= 4.0)),
        'p50': int(np.percentile(chm, 50)),
        'p90': int(np.percentile(chm, 90)),
        'p99': int(np.percentile(chm, 99)),
    }


def _cached_npz_matches(out_path, step, lat_min, lat_max, lon_min, lon_max, url):
    try:
        with np.load(out_path, allow_pickle=False) as z:
            if int(z['cache_version']) != CACHE_VERSION:
                return None
            if abs(float(z['step']) - step) > 1e-9:
                return None
            for key, want in (('bbox_lat_min', lat_min), ('bbox_lat_max', lat_max),
                              ('bbox_lon_min', lon_min), ('bbox_lon_max', lon_max)):
                if abs(float(z[key]) - want) > 1e-9:
                    return None
            if 'source_url' in z and str(z['source_url']) != url:
                return None
            return np.asarray(z['chm']), float(z['x0']), float(z['z0'])
    except (OSError, ValueError, KeyError):
        return None


def _download_crop(url, lat_min, lat_max, lon_min, lon_max, crop_path):
    import rasterio
    from rasterio.windows import from_bounds

    # Environment must be set before opening the vsicurl dataset.
    os.environ.setdefault('GDAL_DISABLE_READDIR_ON_OPEN', 'EMPTY_DIR')
    os.environ.setdefault('AWS_NO_SIGN_REQUEST', 'YES')
    vsi_url = url if url.startswith('/vsi') else '/vsicurl/' + url
    corners_x, corners_y = lonlat_to_mercator(
        np.array([lon_min, lon_max, lon_min, lon_max]),
        np.array([lat_min, lat_min, lat_max, lat_max]),
    )
    with rasterio.Env(
        GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR',
        AWS_NO_SIGN_REQUEST='YES',
        GDAL_HTTP_TIMEOUT='120',
        GDAL_HTTP_MAX_RETRY='3',
        CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
    ):
        with rasterio.open(vsi_url) as ds:
            if ds.count < 1:
                raise RuntimeError(f'{vsi_url}: raster has no bands')
            if ds.crs is None or ds.crs.to_epsg() != 3857:
                raise RuntimeError(f'{vsi_url}: expected EPSG:3857 CHM, got {ds.crs}')
            pad_x = abs(ds.transform.a) * 2.0
            pad_y = abs(ds.transform.e) * 2.0
            win = from_bounds(
                float(corners_x.min()) - pad_x, float(corners_y.min()) - pad_y,
                float(corners_x.max()) + pad_x, float(corners_y.max()) + pad_y,
                transform=ds.transform,
            )
            col_off = max(0, int(math.floor(win.col_off)))
            row_off = max(0, int(math.floor(win.row_off)))
            col_end = min(ds.width, int(math.ceil(win.col_off + win.width)))
            row_end = min(ds.height, int(math.ceil(win.row_off + win.height)))
            read_win = rasterio.windows.Window(col_off, row_off, col_end - col_off, row_end - row_off)
            src = ds.read(1, window=read_win)
            win_transform = rasterio.windows.transform(read_win, ds.transform)
    crop_path.parent.mkdir(parents=True, exist_ok=True)
    with rasterio.open(
        crop_path, 'w', driver='GTiff', height=src.shape[0], width=src.shape[1],
        count=1, dtype=src.dtype, crs='EPSG:3857', transform=win_transform, compress='deflate',
    ) as dst:
        dst.write(src, 1)
    return src, win_transform


def fetch_meta_canopy(out_path=DEFAULT_OUT, step=DEFAULT_STEP, url=CHM_URL,
                      lat_min=BBOX_LAT_MIN, lat_max=BBOX_LAT_MAX,
                      lon_min=BBOX_LON_MIN, lon_max=BBOX_LON_MAX, force=False):
    """Download the Okhtyrka window once, cache crop + local grid, return stats."""
    import rasterio

    out_path = Path(out_path)
    if not force and out_path.is_file():
        cached = _cached_npz_matches(out_path, step, lat_min, lat_max, lon_min, lon_max, url)
        if cached is not None:
            chm, x0, z0 = cached
            return _stats_from_chm(chm, out_path, x0, z0, step, True, 'npz-cache')

    x0, z0, nx, nz = grid_from_bbox(lat_min, lat_max, lon_min, lon_max, step)
    crop_path = crop_path_for(out_path)
    if force:
        crop_path.unlink(missing_ok=True)
    downloaded = False
    source_kind = 'crop-cache'
    if not crop_path.is_file():
        src, transform = _download_crop(url, lat_min, lat_max, lon_min, lon_max, crop_path)
        downloaded = True
        source_kind = 'downloaded'
        col_off = row_off = 0
    else:
        try:
            with rasterio.open(crop_path) as ds:
                if ds.count < 1 or ds.crs is None or ds.crs.to_epsg() != 3857:
                    raise ValueError(f'{crop_path}: expected EPSG:3857 crop')
                src = ds.read(1)
                transform = ds.transform
                col_off = row_off = 0
        except Exception as exc:
            print(f'canopy crop cache unusable ({exc}); refetching', flush=True)
            crop_path.unlink(missing_ok=True)
            src, transform = _download_crop(url, lat_min, lat_max, lon_min, lon_max, crop_path)
            downloaded = True
            source_kind = 'downloaded'
            col_off = row_off = 0

    chm = resample_from_window(src, transform, row_off, col_off, x0, z0, nx, nz, step)
    _write_npz(out_path, chm, x0, z0, nx, nz, step,
               lat_min, lat_max, lon_min, lon_max, url)
    return _stats_from_chm(chm, out_path, x0, z0, step, not downloaded, source_kind)


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--out', type=Path, default=DEFAULT_OUT,
                        help=f'output NPZ (default: {DEFAULT_OUT})')
    parser.add_argument('--step', type=float, default=DEFAULT_STEP,
                        help='local grid spacing in metres (default 2.0)')
    parser.add_argument('--url', default=CHM_URL, help='source CHM COG URL')
    parser.add_argument('--force', action='store_true',
                        help='ignore cached crop/NPZ and refetch the window')
    args = parser.parse_args(argv)
    stats = fetch_meta_canopy(args.out, args.step, args.url, force=args.force)
    print('Meta/WRI CHM v2 Okhtyrka window:')
    print(f"  file: {stats['path']} ({stats['source']})")
    print(f"  crop: {crop_path_for(args.out)}")
    print(f"  grid: {stats['shape'][1]} x {stats['shape'][0]} px @ {stats['step']} m")
    print(f"  bounds x [{stats['x0']:.1f}, {stats['x1']:.1f}] z [{stats['z0']:.1f}, {stats['z1']:.1f}]")
    print(f"  height m: min {stats['min']} max {stats['max']} mean {stats['mean']:.2f} "
          f"p50 {stats['p50']} p90 {stats['p90']} p99 {stats['p99']}")
    print(f"  nonzero: {stats['nonzero']} ({stats['nonzero_pct']:.1f}%)  "
          f">=2.5 m: {stats['ge_2_5m']}  >=4 m: {stats['ge_4m']}")


if __name__ == '__main__':
    main()
