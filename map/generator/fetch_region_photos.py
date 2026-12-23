"""Collect openly licensed geotagged photos around Okhtyrka from Wikimedia Commons.

The Commons geosearch API covers up to 10 km per query, so five overlapping queries (the
centre plus four points 7.5 km out) cover the 15.6 km half-size region. For every unique file
the script records coordinates, author, license, description and thumb URL, and downloads a
small thumbnail for attribution/photo-board use.

Outputs: region-photos.json, photos/<pageid>.jpg (thumbnails), PHOTO-LICENSES.txt.
"""
import argparse
import html
import json
import math
import os
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))
DEFAULT_WORK = os.environ.get('OKHTYRKA_REGION_WORK', '/tmp/okhtyrka-region')
API = 'https://commons.wikimedia.org/w/api.php'
UA = 'bell-okhtyrka-region/0.1 (local research build; geotagged open photo layer)'
SEARCH_RADIUS = 10000
QUERY_POINTS = [(0, 0), (7500, 0), (-7500, 0), (0, 7500), (0, -7500)]


def strip_html(text):
    if not text:
        return ''
    text = re.sub(r'<[^>]+>', ' ', str(text))
    return re.sub(r'\s+', ' ', html.unescape(text)).strip()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', default=DEFAULT_WORK)
    parser.add_argument('--half', type=float, default=15640.0)
    args = parser.parse_args()
    work = Path(args.work)
    photos_dir = work / 'photos'
    photos_dir.mkdir(parents=True, exist_ok=True)
    session = requests.Session()
    session.headers['User-Agent'] = UA

    found = {}
    for dx, dz in QUERY_POINTS:
        lat = LAT0 - dz / M_PER_DEG_LAT
        lon = LON0 + dx / M_PER_DEG_LON
        params = {
            'action': 'query', 'list': 'geosearch', 'gscoord': f'{lat}|{lon}',
            'gsradius': SEARCH_RADIUS, 'gslimit': 500, 'gsnamespace': 6, 'format': 'json',
        }
        for attempt in range(3):
            try:
                res = session.get(API, params=params, timeout=45)
                if res.ok:
                    data = res.json()
                    for item in data.get('query', {}).get('geosearch', []):
                        title = item.get('title')
                        if not title:
                            continue
                        prev = found.get(title)
                        if prev is None or item.get('dist', 1e9) < prev.get('_dist', 1e9):
                            found[title] = {
                                'title': title, 'lat': item.get('lat'), 'lon': item.get('lon'),
                                'pageid': item.get('pageid'), '_dist': item.get('dist'),
                            }
                    break
            except Exception as error:  # noqa: BLE001
                print('geosearch retry', error, flush=True)
                time.sleep(1.5 + attempt)
        print('geosearch', lat, lon, 'unique so far', len(found), flush=True)
        time.sleep(0.4)

    # Resolve coordinates and license metadata in batches of 50.
    titles = list(found)
    details = {}
    for start in range(0, len(titles), 50):
        batch = titles[start:start + 50]
        params = {
            'action': 'query', 'titles': '|'.join(batch), 'prop': 'imageinfo|coordinates',
            'iiprop': 'url|extmetadata|size', 'iiurlwidth': 320, 'colimit': 'max', 'format': 'json',
        }
        for attempt in range(3):
            try:
                res = session.get(API, params=params, timeout=60)
                if not res.ok:
                    continue
                data = res.json()
                for page in data.get('query', {}).get('pages', {}).values():
                    title = page.get('title')
                    if not title:
                        continue
                    infos = page.get('imageinfo') or []
                    if not infos:
                        continue
                    info = infos[0]
                    meta = info.get('extmetadata') or {}
                    def field(name):
                        return strip_html((meta.get(name) or {}).get('value', ''))
                    coords = (page.get('coordinates') or [{}])[0]
                    rec = found.get(title) or {'title': title}
                    rec = {
                        'title': title,
                        'pageid': page.get('pageid') or rec.get('pageid'),
                        'lat': coords.get('lat', rec.get('lat')),
                        'lon': coords.get('lon', rec.get('lon')),
                        'distanceFromCenterM': rec.get('_dist'),
                        'descriptionUrl': info.get('descriptionurl'),
                        'thumbUrl': info.get('thumburl'),
                        'width': info.get('width'),
                        'height': info.get('height'),
                        'author': field('Artist'),
                        'license': field('LicenseShortName'),
                        'licenseUrl': field('LicenseUrl'),
                        'usageTerms': field('UsageTerms'),
                        'description': field('ImageDescription')[:400],
                        'date': field('DateTimeOriginal')[:80],
                    }
                    details[title] = rec
                break
            except Exception as error:  # noqa: BLE001
                print('imageinfo retry', error, flush=True)
                time.sleep(1.5 + attempt)
        time.sleep(0.5)
        print('metadata', min(start + 50, len(titles)), '/', len(titles), flush=True)

    records = []
    for title, rec in details.items():
        lat, lon = rec.get('lat'), rec.get('lon')
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            continue
        x = (lon - LON0) * M_PER_DEG_LON
        z = (LAT0 - lat) * M_PER_DEG_LAT
        if abs(x) > args.half or abs(z) > args.half:
            continue
        rec['x'] = round(x, 1)
        rec['z'] = round(z, 1)
        rec.pop('_dist', None)
        rec['thumbFile'] = f'photos/{rec.get("pageid") or abs(hash(title)) % 10**9}.jpg'
        records.append(rec)
    records.sort(key=lambda r: (r['x'] ** 2 + r['z'] ** 2, r['title']))

    def download(rec):
        url = rec.get('thumbUrl')
        if not url:
            return False
        target = work / rec['thumbFile']
        if target.exists() and target.stat().st_size > 1000:
            return True
        for attempt in range(3):
            try:
                res = session.get(url, timeout=45)
                if res.ok and len(res.content) > 1000:
                    target.write_bytes(res.content)
                    return True
            except Exception:  # noqa: BLE001
                pass
            time.sleep(0.5 + attempt)
        return False

    downloaded = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = [pool.submit(download, rec) for rec in records]
        for future in as_completed(futures):
            if future.result():
                downloaded += 1
    for rec in records:
        if not (work / rec['thumbFile']).exists():
            rec['thumbFile'] = None

    payload = {
        'source': 'Wikimedia Commons geosearch + imageinfo',
        'attribution': 'Wikimedia Commons contributors; per-file author and licence in each record',
        'origin': {'lat': LAT0, 'lon': LON0},
        'halfM': args.half,
        'count': len(records),
        'downloaded': downloaded,
        'photos': records,
    }
    (work / 'region-photos.json').write_text(json.dumps(payload, ensure_ascii=False, indent=1) + '\n',
                                             encoding='utf-8')
    lines = ['Geotagged photos used in the Okhtyrka 15 km region layer (Wikimedia Commons).', '']
    for rec in records:
        lines.append(f"{rec['title']} — {rec.get('author') or 'unknown'} — {rec.get('license') or 'unknown'}"
                     f" — {rec.get('descriptionUrl') or ''}")
    (work / 'PHOTO-LICENSES.txt').write_text('\n'.join(lines) + '\n', encoding='utf-8')
    print(json.dumps({'photos': len(records), 'downloaded': downloaded}), flush=True)


if __name__ == '__main__':
    main()
