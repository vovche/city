"""Extract Microsoft GlobalMLBuildingFootprints inside the Okhtyrka region bbox.

Microsoft publishes the footprints as gzipped GeoJSON-seq parts, listed in dataset-links.csv
keyed by quadkey. The z9 quadkeys covering +-15.6 km around Okhtyrka are selected from the
links table (or local ``part-*.csv.gz`` copies can be supplied with ``--parts``); only
features fully inside the bbox are kept. Output is gzip-compressed JSON lines:
``{"ring": [[lon, lat], ...], "height": h}``. License: Microsoft Buildings, ODbL (see the
package's microsoft-footprints-license.txt).

Run: python map/generator/extract_microsoft.py --work DIR --links dataset-links.csv --parts DIR
"""
import argparse
import csv
import gzip
import json
import math
import os
import time
from pathlib import Path
from urllib.request import Request, urlopen

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
DEFAULT_WORK = os.environ.get('OKHTYRKA_REGION_WORK', '/tmp/okhtyrka-region')


def quadkey(lon, lat, zoom):
    n = 1 << zoom
    x = int((lon + 180.0) / 360.0 * n)
    y = int((1.0 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2.0 * n)
    out = ''
    for i in range(zoom, 0, -1):
        digit = 0
        mask = 1 << (i - 1)
        if x & mask:
            digit += 1
        if y & mask:
            digit += 2
        out += str(digit)
    return out


def needed_parts(links_path, lat0, lat1, lon0, lon1):
    """Rows of dataset-links.csv whose Ukraine quadkey overlaps our bbox."""
    keys = {quadkey(lon, lat, 9) for lat in (lat0, (lat0 + lat1) / 2, lat1)
            for lon in (lon0, (lon0 + lon1) / 2, lon1)}
    rows = []
    with open(links_path, newline='', encoding='utf-8') as handle:
        for row in csv.DictReader(handle):
            if row.get('Location') != 'Ukraine':
                continue
            qk = row.get('QuadKey', '')
            if len(qk) == 9 and qk in keys:
                rows.append(row)
    missing = keys - {row['QuadKey'] for row in rows}
    if missing:
        raise SystemExit(f'no Ukraine footprint parts for quadkeys {sorted(missing)}')
    return rows


def download(url, path):
    for attempt in range(3):
        try:
            req = Request(url, headers={'User-Agent': 'bell-okhtyrka-region/0.1'})
            with urlopen(req, timeout=180) as response:
                data = response.read()
            if data[:2] == b'\x1f\x8b':
                path.write_bytes(data)
                return
        except Exception:  # noqa: BLE001
            time.sleep(1 + attempt * 2)
    raise SystemExit(f'failed to download {url}')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', default=DEFAULT_WORK)
    parser.add_argument('--links', default=None)
    parser.add_argument('--parts', default=None, help='directory with pre-downloaded part-*.csv.gz')
    parser.add_argument('--half', type=float, default=15640.0)
    args = parser.parse_args()
    work = Path(args.work)
    work.mkdir(parents=True, exist_ok=True)
    dlat = args.half / M_PER_DEG_LAT
    dlon = args.half / M_PER_DEG_LON
    lat0, lat1 = LAT0 - dlat, LAT0 + dlat
    lon0, lon1 = LON0 - dlon, LON0 + dlon

    part_dirs = []
    if args.parts:
        part_dirs = [Path(p) for p in args.parts.split(os.pathsep) if p]
    if args.links:
        rows = needed_parts(args.links, lat0, lat1, lon0, lon1)
        downloads = work / 'microsoft-parts'
        downloads.mkdir(exist_ok=True)
        for row in rows:
            name = row['Url'].rsplit('/', 1)[-1]
            if not any((d / name).exists() for d in part_dirs):
                target = downloads / name
                if not target.exists():
                    print('download', name, row.get('Size'), flush=True)
                    download(row['Url'], target)
                part_dirs.append(downloads)
                break
    if not part_dirs:
        raise SystemExit('supply --links dataset-links.csv and/or --parts DIR')
    files = []
    seen = set()
    for d in part_dirs:
        for file in sorted(d.glob('part-*.csv.gz')):
            if file.name not in seen:
                seen.add(file.name)
                files.append(file)
    if not files:
        raise SystemExit(f'no part-*.csv.gz in {part_dirs}')

    out_path = work / 'microsoft-region.jsonl.gz'
    total = kept = 0
    with gzip.open(out_path, 'wt', encoding='utf-8') as out:
        for file in files:
            with gzip.open(file, 'rt', encoding='utf-8') as handle:
                for line in handle:
                    total += 1
                    try:
                        feature = json.loads(line)
                        geom = feature['geometry']
                        coord_lists = geom['coordinates']
                        if geom['type'] == 'Polygon':
                            rings = [coord_lists[0]]
                        else:
                            rings = [poly[0] for poly in coord_lists]
                        pts = [[float(p[0]), float(p[1])] for p in rings[0]]
                        lons = [p[0] for p in pts]
                        lats = [p[1] for p in pts]
                        if not (lon0 <= min(lons) and max(lons) <= lon1
                                and lat0 <= min(lats) and max(lats) <= lat1):
                            continue
                        # MultiPolygon parts outside the main ring are rare; keep the largest ring.
                        if len(rings) > 1:
                            pts = max(([[float(p[0]), float(p[1])] for p in ring] for ring in rings),
                                      key=len)
                        props = feature.get('properties') or {}
                        out.write(json.dumps({
                            'ring': [[round(p[0], 7), round(p[1], 7)] for p in pts],
                            'height': float(props.get('height', -1.0)),
                        }, separators=(',', ':')) + '\n')
                        kept += 1
                    except (KeyError, TypeError, ValueError, IndexError):
                        continue
    print(json.dumps({'out': str(out_path), 'files': len(files), 'read': total, 'kept': kept,
                      'bytes': out_path.stat().st_size}), flush=True)


if __name__ == '__main__':
    main()
