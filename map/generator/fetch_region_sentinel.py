"""Fetch open Copernicus Sentinel-2 L2A true-colour imagery for the Okhtyrka region.

The 15.6 km square around the city is covered by one Sentinel-2 tile (36UXA). The
Earth Search STAC index on AWS Open Data lists the free Copernicus Sentinel-2 L2A
COGs; this script picks a low-cloud summer scene, reads only the window over the
region and resamples it into the same local linear metre frame as the other region
inputs (north-up, 8192 px). Outputs:

  region-sentinel.jpg                8192 px overview for inspection and maps
  region-sentinel-tiles/<i>_<j>.jpg 512 px crops for the 17 x 17 outer region tiles
  region-sentinel.json               scene id, date, URLs and licence

Sentinel-2 data is free and open under the Copernicus Data Space Ecosystem terms
(CC BY 3.0 IGO / Copernicus Sentinel Data Terms); attribution: Contains modified
Copernicus Sentinel data 2025, processed by ESA.
"""
import argparse
import io
import json
import math
import os
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import rasterio
from rasterio.enums import Resampling
from rasterio.transform import from_origin
from rasterio.warp import reproject, transform_bounds
from rasterio.windows import from_bounds
from PIL import Image

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
DEFAULT_WORK = os.environ.get('OKHTYRKA_REGION_WORK', '/tmp/okhtyrka-region')
STAC_URL = 'https://earth-search.aws.element84.com/v1/search'
COLLECTIONS = ('sentinel-2-l2a',)
MINIMAP_PX = 8192
REGION_TILE_PX = 512
TILE_M = 1840.0
GRID = 17
DEFAULT_SCENE = 'S2B_36UXA_20250609_1_L2A'
# Sentinel-2 L2A Scene Classification Layer classes that are clear ground, not cloud/shadow/snow.
SCL_CLEAR = (1, 2, 4, 5, 6, 7)


def lonlat(x, z):
    return LON0 + x / M_PER_DEG_LON, LAT0 - z / M_PER_DEG_LAT


def stac_search(half, start, end, max_cloud):
    import requests

    west, north = lonlat(-half, -half)
    east, south = lonlat(half, half)
    body = {
        'collections': list(COLLECTIONS),
        'bbox': [west, south, east, north],
        'datetime': f'{start}T00:00:00Z/{end}T23:59:59Z',
        'query': {'eo:cloud_cover': {'lt': max_cloud}},
        'limit': 100,
    }
    for attempt in range(4):
        try:
            response = requests.post(STAC_URL, json=body, timeout=60)
            response.raise_for_status()
            return response.json().get('features', [])
        except Exception as exc:  # noqa: BLE001
            print('STAC retry:', exc, flush=True)
            time.sleep(1.5 + attempt)
    raise SystemExit('Sentinel-2 STAC search failed')


def item_assets(feature):
    assets = feature.get('assets', {})
    need = ('visual', 'red', 'green', 'blue', 'scl')
    missing = [key for key in need if key not in assets]
    if missing:
        return None
    href = {key: assets[key]['href'] for key in need}
    if not all(str(value).startswith('http') for value in href.values()):
        return None
    return href


def read_window(href, half, buffer_m=1200.0):
    west, north = lonlat(-half, -half)
    east, south = lonlat(half, half)
    with rasterio.Env(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', CPL_VSIL_CURL_ALLOWED_EXTENSIONS='.tif',
                      GDAL_HTTP_TIMEOUT='120', GDAL_HTTP_MAX_RETRY='3'):
        with rasterio.open('/vsicurl/' + href) as ds:
            b = transform_bounds('EPSG:4326', ds.crs, west, south, east, north, densify_pts=21)
            pad = buffer_m
            win = from_bounds(b[0] - pad, b[1] - pad, b[2] + pad, b[3] + pad, ds.transform)
            col0 = max(0, int(math.floor(win.col_off)))
            row0 = max(0, int(math.floor(win.row_off)))
            col1 = min(ds.width, int(math.ceil(win.col_off + win.width)))
            row1 = min(ds.height, int(math.ceil(win.row_off + win.height)))
            if col1 <= col0 or row1 <= row0:
                raise RuntimeError('scene does not overlap the region window')
            from rasterio.windows import Window
            read_win = Window(col0, row0, col1 - col0, row1 - row0)
            data = ds.read(window=read_win)
            transform = ds.window_transform(read_win)
            return data, transform, ds.crs.to_string()


def clear_share(feature, hrefs, half):
    data, transform, crs = read_window(hrefs['scl'], half)
    band = data[0]
    west, north = lonlat(-half, -half)
    east, south = lonlat(half, half)
    dst = np.zeros((512, 512), dtype=np.uint8)
    a, b, c, d = transform_bounds('EPSG:4326', crs, west, south, east, north)
    dst_transform = from_origin(a, d, (b - a) / 512.0, (d - c) / 512.0)
    reproject(band, dst, src_transform=transform, src_crs=crs,
              dst_transform=dst_transform, dst_crs=crs, resampling=Resampling.nearest)
    valid = dst != 0
    if not valid.any():
        return 0.0
    return float(np.isin(dst[valid], SCL_CLEAR).mean())


def choose_scene(features, half):
    candidates = []
    for feature in features:
        hrefs = item_assets(feature)
        if hrefs is None:
            continue
        props = feature.get('properties', {})
        candidates.append((feature, hrefs, float(props.get('eo:cloud_cover', 100.0)),
                           props.get('datetime', '')))
    candidates.sort(key=lambda row: (row[2], row[3]))
    if not candidates:
        raise SystemExit('no Sentinel-2 L2A scene with the needed COG assets in the requested period')
    best = None
    for feature, hrefs, cloud, dt in candidates[:8]:
        try:
            clear = clear_share(feature, hrefs, half)
        except Exception as exc:  # noqa: BLE001
            print('SCL check failed:', feature.get('id'), exc, flush=True)
            continue
        date = dt[:10]
        print(f"candidate {feature.get('id')} {date} scene cloud {cloud:.2f}% clear {clear * 100:.2f}%",
              flush=True)
        # Prefer an essentially cloud-free window over Okhtyrka, then a June-August scene
        # (lush summer cover). The STAC scene-level cloud cover breaks ties.
        summer = 1.0 if '2025-06-01' <= date <= '2025-08-31' else 0.0
        rank = (clear >= 0.995, clear, summer, -cloud)
        if best is None or rank > best[0]:
            best = (rank, feature, hrefs, clear)
        if clear >= 0.999 and '2025-06-01' <= date <= '2025-08-31':
            break
    if best is None:
        raise SystemExit('could not read any Sentinel-2 candidate')
    return best[1], best[2], best[3]


def build_mosaic(href, half, size):
    data, transform, crs = read_window(href, half)
    if data.shape[0] < 3:
        raise SystemExit(f'Sentinel-2 true-colour asset has {data.shape[0]} bands, expected RGB')
    src = np.moveaxis(data[:3], 0, -1)
    west, north = lonlat(-half, -half)
    east, south = lonlat(half, half)
    dst_transform = from_origin(west, north, (east - west) / size, (north - south) / size)
    dst = np.zeros((size, size, 3), dtype=np.uint8)
    for band in range(3):
        reproject(src[..., band], dst[..., band], src_transform=transform, src_crs=crs,
                  dst_transform=dst_transform, dst_crs='EPSG:4326',
                  resampling=Resampling.lanczos, num_threads=4)
    return dst


def write_tiles(mosaic, half, out_dir):
    out_dir.mkdir(parents=True, exist_ok=True)
    size = mosaic.shape[0]
    for j in range(GRID):
        for i in range(GRID):
            x0 = -half + i * TILE_M
            z0 = -half + j * TILE_M
            ix0 = int(round((x0 + half) / (2 * half) * size))
            ix1 = int(round((x0 + TILE_M + half) / (2 * half) * size))
            iz0 = int(round((z0 + half) / (2 * half) * size))
            iz1 = int(round((z0 + TILE_M + half) / (2 * half) * size))
            crop = mosaic[max(0, iz0):max(iz0 + 1, iz1), max(0, ix0):max(ix0 + 1, ix1)]
            image = Image.fromarray(crop).resize((REGION_TILE_PX, REGION_TILE_PX), Image.LANCZOS)
            image.save(out_dir / f'{i}_{j}.jpg', quality=82, optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument('--work', default=DEFAULT_WORK)
    parser.add_argument('--half', type=float, default=15640.0)
    parser.add_argument('--from', dest='start', default='2025-06-01')
    parser.add_argument('--to', dest='end', default='2025-09-30')
    parser.add_argument('--max-cloud', type=float, default=12.0)
    parser.add_argument('--scene', default=DEFAULT_SCENE,
                        help='STAC item id, or "auto" to choose from the search result')
    args = parser.parse_args()
    work = Path(args.work)
    work.mkdir(parents=True, exist_ok=True)

    features = stac_search(args.half, args.start, args.end, args.max_cloud)
    print(f'STAC candidates: {len(features)} ({args.start}..{args.end}, cloud < {args.max_cloud}%)',
          flush=True)
    if args.scene != 'auto':
        feature = next((f for f in features if f.get('id') == args.scene), None)
        if feature is None:
            raise SystemExit(f'scene {args.scene} not found in the search result; '
                             'use --scene auto or widen --from/--to')
        hrefs = item_assets(feature)
        if hrefs is None:
            raise SystemExit(f'scene {args.scene} has no RGB/SCL COG assets')
        clear = clear_share(feature, hrefs, args.half)
    else:
        feature, hrefs, clear = choose_scene(features, args.half)
    props = feature.get('properties', {})
    scene_id = feature.get('id')
    print(f"using {scene_id} {props.get('datetime', '')[:10]} clear {clear * 100:.2f}%", flush=True)

    mosaic = build_mosaic(hrefs['visual'], args.half, MINIMAP_PX)
    overview = Image.fromarray(mosaic)
    overview.save(work / 'region-sentinel.jpg', quality=82, optimize=True, progressive=True)
    write_tiles(mosaic, args.half, work / 'region-sentinel-tiles')

    meta = {
        'source': 'Copernicus Sentinel-2 L2A true-colour imagery (TCI)',
        'provider': 'Copernicus / ESA, Sentinel-2 L2A COGs on AWS Open Data (Element 84 Earth Search STAC)',
        'attribution': 'Contains modified Copernicus Sentinel data 2025, processed by ESA',
        'license': 'Copernicus Sentinel Data Terms and Conditions; free and open, attribution required',
        'licenseUrl': 'https://sentinels.copernicus.eu/documents/247904/690755/Sentinel_Data_Legal_Notice',
        'stacItem': scene_id,
        'datetime': props.get('datetime'),
        'platform': props.get('platform'),
        'processingBaseline': props.get('s2:processing_baseline'),
        'cloudCoverScene': props.get('eo:cloud_cover'),
        'clearShareWindow': round(float(clear), 4),
        'origin': {'lat': LAT0, 'lon': LON0},
        'halfM': args.half,
        'tileMetres': TILE_M,
        'grid': GRID,
        'mosaicPx': MINIMAP_PX,
        'tilePx': REGION_TILE_PX,
        'assets': {'visual': hrefs['visual'], 'scl': hrefs['scl']},
        'dateRange': [args.start, args.end],
    }
    (work / 'region-sentinel.json').write_text(json.dumps(meta, ensure_ascii=False, indent=1) + '\n',
                                               encoding='utf-8')
    print(json.dumps({'minimap': str(work / 'region-sentinel.jpg'),
                      'bytes': (work / 'region-sentinel.jpg').stat().st_size,
                      'tiles': GRID * GRID, 'scene': scene_id}), flush=True)


if __name__ == '__main__':
    main()
