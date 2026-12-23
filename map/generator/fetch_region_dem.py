"""Sample the AWS Terrain Tiles (Mapzen terrarium, public domain/CC-BY) over the wide region.

The city build samples z15 at ~33 m. The 15.6 km half-size region uses a 238 x 238 grid
(131.43 m = 920/7 m cells, aligned with the 920 m city tile grid) from z13, which is smooth
enough for the low-detail outer ring and keeps the download to ~120 small PNG tiles.

Writes ``region-dem.json``: absolute elevations (m) in the same local metre frame as the
city (origin LAT0/LON0) and the grid metadata.
"""
import argparse
import json
import math
import os
import time
from pathlib import Path

import numpy as np
import requests
from PIL import Image

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
DEFAULT_WORK = os.environ.get('OKHTYRKA_REGION_WORK', '/tmp/okhtyrka-region')
ZOOM = 13
CELLS = 238  # 17 tiles * 14 cells; 920 / 7 m


def lonlat(x, z):
    return LON0 + x / M_PER_DEG_LON, LAT0 - z / M_PER_DEG_LAT


def tile_index(lon, lat, zoom=ZOOM):
    n = 2 ** zoom
    return ((lon + 180.0) / 360.0 * n,
            (1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n)


def tile_url(tx, ty):
    return f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{ZOOM}/{tx}/{ty}.png'


def fetch_tile(tx, ty, cache_dir, session):
    path = cache_dir / f'{tx}_{ty}.png'
    if path.exists() and path.stat().st_size > 100:
        return path
    for attempt in range(4):
        try:
            response = session.get(tile_url(tx, ty), timeout=45)
            if response.ok and response.content[:8] == b'\x89PNG\r\n\x1a\n':
                path.write_bytes(response.content)
                return path
        except Exception:  # noqa: BLE001
            pass
        time.sleep(0.6 + attempt)
    raise SystemExit(f'DEM tile {tx}/{ty} failed')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', default=DEFAULT_WORK)
    parser.add_argument('--half', type=float, default=15640.0)
    parser.add_argument('--cells', type=int, default=CELLS)
    args = parser.parse_args()
    work = Path(args.work)
    cache = work / 'dem-z13-tiles'
    cache.mkdir(parents=True, exist_ok=True)
    session = requests.Session()
    session.headers['User-Agent'] = 'bell-okhtyrka-region/0.1 (internal model build)'

    # Fetch every z13 tile touched by the region bbox.
    west, north = lonlat(-args.half, -args.half)
    east, south = lonlat(args.half, args.half)
    px0, py0 = tile_index(west, north)
    px1, py1 = tile_index(east, south)
    tx0, ty0, tx1, ty1 = int(px0 // 1), int(py0 // 1), int(px1 // 1), int(py1 // 1)
    tiles = {}
    for ty in range(ty0, ty1 + 1):
        for tx in range(tx0, tx1 + 1):
            path = fetch_tile(tx, ty, cache, session)
            image = Image.open(path).convert('RGB')
            arr = np.asarray(image, dtype=np.float32)
            tiles[(tx, ty)] = arr[..., 0] * 256.0 + arr[..., 1] + arr[..., 2] / 256.0 - 32768.0
    print(f'DEM tiles {len(tiles)} ({tx0}..{tx1}, {ty0}..{ty1})', flush=True)

    def elevation(lon, lat):
        px, py = tile_index(lon, lat)
        tx, ty = int(math.floor(px)), int(math.floor(py))
        fx, fy = (px - tx) * 256.0 - 0.5, (py - ty) * 256.0 - 0.5
        ix, iy = int(math.floor(fx)), int(math.floor(fy))
        def sample(txx, tyy, sx, sy):
            tile = tiles.get((txx, tyy))
            if tile is None:
                return 0.0
            sx = min(max(sx, 0), 255)
            sy = min(max(sy, 0), 255)
            return float(tile[int(sy), int(sx)])
        v00 = sample(tx, ty, ix, iy)
        v10 = sample(tx, ty, ix + 1, iy)
        v01 = sample(tx, ty, ix, iy + 1)
        v11 = sample(tx, ty, ix + 1, iy + 1)
        wx, wy = fx - ix, fy - iy
        return (v00 * (1 - wx) + v10 * wx) * (1 - wy) + (v01 * (1 - wx) + v11 * wx) * wy

    cell = 2 * args.half / args.cells
    heights = []
    for iz in range(args.cells + 1):
        z = -args.half + iz * cell
        row = []
        for ix in range(args.cells + 1):
            x = -args.half + ix * cell
            lon, lat = lonlat(x, z)
            row.append(round(elevation(lon, lat), 3))
        heights.append(row)
    out = {
        'source': 'AWS Terrain Tiles / Mapzen terrarium (elevation-tiles-prod)',
        'zoom': ZOOM,
        'origin': {'lat': LAT0, 'lon': LON0},
        'halfM': args.half,
        'cells': args.cells,
        'cellM': cell,
        'heights': heights,
    }
    path = work / 'region-dem.json'
    path.write_text(json.dumps(out, separators=(',', ':')), encoding='utf-8')
    print(json.dumps({'out': str(path), 'min': min(map(min, heights)), 'max': max(map(max, heights)),
                      'bytes': path.stat().st_size}), flush=True)


if __name__ == '__main__':
    main()
