"""Fetch the wide Okhtyrka region OSM extract (15.6 km half-size, Overpass/ODbL).

The city extract in fetch_osm.py covers only +-4.6 km. This script queries the square
+-REGION_HALF_M around the same origin in 3x3 sub-cells (smaller queries are kinder to
Overpass and survive a single timeout), merges the elements by (type, id), and writes
``osm-region.json`` into the work directory.

Run:  python map/generator/fetch_region_osm.py [--work DIR] [--half METRES]
"""
import argparse
import json
import math
import os
import time
from pathlib import Path

import requests

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
DEFAULT_WORK = os.environ.get('OKHTYRKA_REGION_WORK', '/tmp/okhtyrka-region')
CELLS = 3

TAG_FILTERS = (
    'way["highway"]',
    'way["railway"]',
    'way["waterway"]',
    'way["natural"~"water|wood|scrub|grassland|heath|wetland|peak|spring"]',
    'relation["natural"~"water|wood"]',
    'way["landuse"~"residential|industrial|commercial|retail|farmland|forest|grass|meadow|cemetery|orchard|quarry|landfill|military"]',
    'relation["landuse"~"residential|industrial|commercial|retail|farmland|forest|grass|meadow|cemetery|orchard|quarry|landfill|military"]',
    'way["leisure"~"park|pitch|garden|playground|nature_reserve|sports_centre"]',
    'way["building"]',
    'relation["building"]',
    'way["amenity"~"school|kindergarten|college|hospital|place_of_worship|fuel|library|townhall|police|fire_station|bus_station"]',
    'node["place"]',
    'node["amenity"~"school|kindergarten|hospital|place_of_worship|fuel|library|townhall|police|fire_station|bus_station|cafe|restaurant|pharmacy|bank|post_office|cinema|community_centre"]',
    'node["tourism"]',
    'way["tourism"]',
    'node["natural"~"peak|spring"]',
)

MIRRORS = (
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
)


def bbox_for(x0, z0, x1, z1):
    """Local metres -> Overpass (south, west, north, east)."""
    lat_n = LAT0 - z0 / M_PER_DEG_LAT
    lat_s = LAT0 - z1 / M_PER_DEG_LAT
    lon_w = LON0 + x0 / M_PER_DEG_LON
    lon_e = LON0 + x1 / M_PER_DEG_LON
    return f'{lat_s:.6f},{lon_w:.6f},{lat_n:.6f},{lon_e:.6f}'


def query_for(bbox):
    body = '\n'.join(f'  {rule}({bbox});' for rule in TAG_FILTERS)
    return f'[out:json][timeout:180];\n(\n{body}\n);\nout geom;'


def fetch_cell(index, bbox, cache_dir, force=False):
    cache = cache_dir / f'cell-{index}.json'
    if cache.exists() and not force:
        try:
            data = json.loads(cache.read_text(encoding='utf-8'))
            if data.get('elements') is not None:
                return data
        except (OSError, ValueError):
            pass
    query = query_for(bbox)
    last_error = None
    for attempt in range(3):
        for url in MIRRORS:
            try:
                started = time.time()
                response = requests.post(
                    url,
                    data={'data': query},
                    timeout=220,
                    headers={'User-Agent': 'bell-okhtyrka-region/0.1 (internal model build)'},
                )
                if response.ok and response.content[:1] == b'{':
                    data = response.json()
                    if isinstance(data.get('elements'), list):
                        cache.write_bytes(response.content)
                        print(f'cell {index}: {len(data["elements"])} elements, '
                              f'{len(response.content)} B in {time.time() - started:.1f}s ({url})',
                              flush=True)
                        return data
                    last_error = f'no elements array from {url}'
                else:
                    last_error = f'HTTP {response.status_code} from {url}'
            except Exception as error:  # noqa: BLE001
                last_error = f'{url}: {error}'
        time.sleep(2 + attempt * 3)
    raise SystemExit(f'cell {index} failed: {last_error}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', default=DEFAULT_WORK)
    parser.add_argument('--half', type=float, default=15640.0)
    parser.add_argument('--force', action='store_true')
    args = parser.parse_args()
    work = Path(args.work)
    work.mkdir(parents=True, exist_ok=True)
    cache_dir = work / 'osm-cells'
    cache_dir.mkdir(exist_ok=True)

    seen = {}
    cells = []
    size = 2 * args.half / CELLS
    for cy in range(CELLS):
        for cx in range(CELLS):
            x0 = -args.half + cx * size
            x1 = x0 + size
            z0 = -args.half + cy * size
            z1 = z0 + size
            index = cy * CELLS + cx
            bbox = bbox_for(x0, z0, x1, z1)
            data = fetch_cell(index, bbox, cache_dir, force=args.force)
            cells.append({'index': index, 'bbox': bbox, 'elements': len(data['elements'])})
            for element in data['elements']:
                seen[(element.get('type'), element.get('id'))] = element
    out = {
        'version': 0.6,
        'generator': 'bell-okhtyrka fetch_region_osm.py (Overpass)',
        'origin': {'lat': LAT0, 'lon': LON0},
        'halfM': args.half,
        'attribution': '© OpenStreetMap contributors, ODbL',
        'cells': cells,
        'elements': list(seen.values()),
    }
    path = work / 'osm-region.json'
    path.write_text(json.dumps(out, ensure_ascii=False), encoding='utf-8')
    print(json.dumps({'out': str(path), 'elements': len(out['elements']), 'bytes': path.stat().st_size}),
          flush=True)


if __name__ == '__main__':
    main()
