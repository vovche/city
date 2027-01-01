"""Pick kit recipes for every non-private Okhtyrka building.

Pure selection logic: no shapely, no Blender, no city geometry. `build_data.py`
calls `select_city_kits` / `build_record` for each non-private OSM building when
`OKHTYRKA_CITY_KITS=1`. `--check` validates the mapping against `kits.json`;
`--write` serializes a sample of records in the `buildings.jsonl` format for
manual inspection (it reads `osm.json` and needs shapely only for that path).
"""

import argparse
import json
import math
import os
from hashlib import sha256
from pathlib import Path

HERE = Path(__file__).resolve().parent
import city_site
from world_paths import shared

KITS_PATH = shared('sources/kits.json')
ROOT = Path(os.environ.get('OKHTYRKA_WORK', '/tmp/okhtyrka'))

APARTMENT_KINDS = {'apartments'}
COMMERCIAL_KINDS = {'commercial', 'retail', 'shop', 'office', 'kiosk'}
INDUSTRIAL_KINDS = {'industrial', 'warehouse', 'garage', 'garages', 'hangar', 'shed'}
CIVIC_KINDS = {'school', 'kindergarten', 'hospital', 'civic', 'public', 'government'}
HOUSE_KINDS = {'house', 'detached', 'terrace', 'bungalow', 'farm'}
CHURCH_KINDS = {'church', 'chapel', 'cathedral'}
# `residential` below four levels and the anonymous `yes`/`default` tags behave
# like a small house for roof and facade selection.
GABLE_KINDS = HOUSE_KINDS | {'residential', 'cabin', 'barn', 'yes', 'default'}
LOW_RISE_LEVELS = 3  # 3 storeys <= 9 m

CATEGORY_KITS = {
    'apartment': {
        'shell': ('shell.apartment',),
        'facade': ('facade.panel-grid', 'facade.grey-panel', 'facade.white-lime'),
        'window': ('window.triplet',),
        'door': ('door.double-steel',),
    },
    'commercial': {
        'shell': ('shell.shop',),
        'facade': ('facade.shopfront',),
        'window': ('window.display',),
        'door': ('door.glazed',),
    },
    'industrial': {
        'shell': ('shell.utility',),
        'facade': ('facade.utility-block',),
        'window': ('window.transom', 'window.small-utility'),
        'door': ('door.double-steel',),
    },
    'civic': {
        'shell': ('shell.townhouse',),
        'facade': ('facade.cream-render', 'facade.ochre-render'),
        'window': ('window.double', 'window.tall-sash'),
        'door': ('door.double-steel',),
    },
    'house': {
        'shell': ('shell.townhouse',),
        'facade': ('facade.cream-render', 'facade.pale-brick', 'facade.grey-panel',
                   'facade.white-lime', 'facade.ochre-render', 'facade.dark-brick'),
        'window': ('window.double', 'window.tall-sash'),
        'door': ('door.panel',),
    },
    'default': {
        'shell': ('shell.townhouse',),
        'facade': ('facade.cream-render', 'facade.pale-brick', 'facade.grey-panel',
                   'facade.white-lime', 'facade.dark-brick'),
        'window': ('window.single',),
        'door': ('door.panel',),
    },
}

ROOF_KITS = {
    'flat': ('roof.flat',),
    'hip': ('roof.hip',),
    'gable': ('roof.gable',),
    'l-gable': ('roof.l-gable',),
}

ROOF_RISE = {'flat': 0.0, 'hip': 1.4, 'gable': 1.8, 'l-gable': 1.8}
HOUSE_GABLE_RISE = 1.8
OTHER_GABLE_RISE = 2.4


def load_registry(path=KITS_PATH):
    return json.loads(Path(path).read_text(encoding='utf-8'))


REGISTRY = load_registry()
RECIPE_VERSION = REGISTRY['recipe_version']
ALL_KIT_IDS = {item['id'] for group in REGISTRY['items'].values() for item in group}


def select_id(recipe_version, building_id, slot, eligible_ids):
    """Mirror of facade_kits.select_id; both read the contract in kits.json."""
    ids = sorted(set(eligible_ids))
    if not ids:
        return None
    key = json.dumps(
        [recipe_version, building_id, slot], ensure_ascii=False, separators=(',', ':')
    ).encode('utf-8')
    index = int.from_bytes(sha256(key).digest()[:8], 'big') % len(ids)
    return ids[index]


def category_for(kind, levels):
    """Return the facade category or None when the building keeps its own geometry."""
    kind = (kind or 'yes').strip().lower()
    if kind in CHURCH_KINDS:
        return None
    if kind in APARTMENT_KINDS or (kind == 'residential' and levels >= 4):
        return 'apartment'
    if kind in COMMERCIAL_KINDS:
        return 'commercial'
    if kind in INDUSTRIAL_KINDS:
        return 'industrial'
    if kind in CIVIC_KINDS:
        return 'civic'
    if kind in HOUSE_KINDS:
        return 'house'
    return 'default'


def roof_kind_for(kind, category, levels, area, longest, shortest, has_courtyard):
    """Resolve the roof form; gable and l-gable are deliberately conservative."""
    if category in ('apartment', 'commercial', 'industrial'):
        return 'flat'
    if has_courtyard and kind in GABLE_KINDS and levels <= LOW_RISE_LEVELS:
        return 'l-gable'
    aspect = longest / max(shortest, 1e-6)
    fill = area / max(longest * shortest, 1e-6)
    if (kind in GABLE_KINDS and levels <= LOW_RISE_LEVELS
            and fill > 0.82 and aspect > 1.15):
        return 'gable'
    if levels <= LOW_RISE_LEVELS:
        return 'hip'
    return 'flat'


def select_city_kits(kind, levels, area, longest, shortest, has_courtyard, seed):
    """Return kit IDs for one non-private building, or None for churches.

    `seed` is the stable building ID (`osm:way:<id>`); a bare integer is also
    accepted for fixtures. `has_courtyard` marks a footprint with a reflex corner
    (an L-shape), the only case where `l-gable` is eligible. Selection matches
    kits.json `selection`: sha256 of the compact JSON
    [recipe_version, building_id, slot], first eight bytes, big endian, modulo
    the sorted eligible pool.
    """
    kind = (kind or 'yes').strip().lower()
    levels = max(1, int(round(float(levels or 1))))
    building_id = str(seed)
    category = category_for(kind, levels)
    if category is None:
        return None

    roof_kind = roof_kind_for(kind, category, levels, float(area),
                              float(longest), float(shortest), bool(has_courtyard))
    pools = {slot: tuple(kit for kit in CATEGORY_KITS[category][slot] if kit in ALL_KIT_IDS)
             for slot in ('shell', 'facade', 'window', 'door')}
    roof_pool = tuple(kit for kit in ROOF_KITS[roof_kind] if kit in ALL_KIT_IDS)
    if not roof_pool or any(not pool for pool in pools.values()):
        return None

    choice = {slot: select_id(RECIPE_VERSION, building_id, slot, pools[slot])
              for slot in ('shell', 'facade', 'window', 'door')}
    choice['roof'] = select_id(RECIPE_VERSION, building_id, 'roof', roof_pool)
    choice['roof_kind'] = roof_kind
    choice['floors'] = levels
    return choice


def roof_rise(kind, roof_kind):
    if roof_kind == 'gable':
        return HOUSE_GABLE_RISE if kind in HOUSE_KINDS else OTHER_GABLE_RISE
    if roof_kind == 'l-gable':
        return HOUSE_GABLE_RISE if kind in HOUSE_KINDS else OTHER_GABLE_RISE
    return ROOF_RISE.get(roof_kind, 0.0)


def stable_seed(building_id):
    return int.from_bytes(
        sha256(f'{RECIPE_VERSION}:{building_id}'.encode('utf-8')).digest()[:4], 'big')


def build_record(building_id, ring, choice, kind, eave):
    """Serialize one building in the `buildings.jsonl` contract for build_data."""
    wall = [[round(float(x), 2), round(float(z), 2)] for x, z in ring]
    rise = roof_rise(kind, choice['roof_kind'])
    longest = 0
    axis = 0.0
    for index in range(len(wall)):
        a, b = wall[index], wall[(index + 1) % len(wall)]
        length = math.hypot(b[0] - a[0], b[1] - a[1])
        if length > longest:
            longest = length
            axis = math.degrees(math.atan2(b[0] - a[0], a[1] - b[1])) % 180
    return {
        'id': building_id,
        'wallRingXZ': wall,
        'roofRingXZ': wall,
        'baseY': 0.0,
        'eaveY': round(float(eave), 3),
        'ridgeY': round(float(eave) + rise, 3),
        'roofKind': choice['roof_kind'],
        'axisDeg': round(axis, 3),
        'kitIds': [choice['shell'], choice['roof'], choice['facade'],
                   choice['window'], choice['door']],
        'floors': choice['floors'],
        'confidence': {
            'footprint': 'osm',
            'model': 'city-kits-1',
            'assumptions': {
                'classification': f'building={kind}',
                'eaveY': 'OSM height/levels or kind fallback',
                'roof': 'rules in city_kits.roof_kind_for',
                'openings': 'procedural rhythm from the selected window/door recipe',
            },
        },
        'sourceIds': [building_id, 'kits.json', 'city-kits-1'],
        'seed': stable_seed(building_id),
    }


CASES = [
    # (kind, levels, area, longest, shortest, has_courtyard, seed)
    ('apartments', 9, 800.0, 60.0, 14.0, False, 'osm:way:1'),
    ('apartments', 5, 400.0, 40.0, 10.0, False, 'osm:way:2'),
    ('apartments', 12, 2500.0, 90.0, 28.0, False, 'osm:way:3'),
    ('residential', 5, 360.0, 40.0, 10.0, False, 'osm:way:4'),
    ('residential', 3, 200.0, 20.0, 10.0, False, 'osm:way:5'),
    ('commercial', 1, 150.0, 20.0, 8.0, False, 'osm:way:6'),
    ('retail', 2, 240.0, 30.0, 8.0, False, 'osm:way:7'),
    ('shop', 1, 80.0, 12.0, 7.0, False, 'osm:way:8'),
    ('office', 4, 500.0, 35.0, 14.0, False, 'osm:way:9'),
    ('kiosk', 1, 25.0, 6.0, 4.0, False, 'osm:way:10'),
    ('industrial', 1, 900.0, 50.0, 18.0, False, 'osm:way:11'),
    ('warehouse', 2, 1200.0, 60.0, 20.0, False, 'osm:way:12'),
    ('garage', 1, 40.0, 8.0, 5.0, False, 'osm:way:13'),
    ('garages', 1, 120.0, 20.0, 6.0, False, 'osm:way:14'),
    ('hangar', 1, 300.0, 30.0, 10.0, False, 'osm:way:15'),
    ('shed', 1, 20.0, 5.0, 4.0, False, 'osm:way:16'),
    ('school', 3, 1500.0, 70.0, 22.0, False, 'osm:way:17'),
    ('kindergarten', 2, 600.0, 30.0, 20.0, False, 'osm:way:18'),
    ('hospital', 4, 2000.0, 80.0, 25.0, False, 'osm:way:19'),
    ('civic', 2, 800.0, 40.0, 20.0, False, 'osm:way:20'),
    ('public', 1, 200.0, 20.0, 10.0, False, 'osm:way:21'),
    ('government', 3, 900.0, 50.0, 18.0, False, 'osm:way:22'),
    ('house', 2, 90.0, 12.0, 8.0, False, 'osm:way:23'),
    ('detached', 1, 70.0, 10.0, 7.0, False, 'osm:way:24'),
    ('terrace', 2, 120.0, 20.0, 6.0, False, 'osm:way:25'),
    ('bungalow', 1, 60.0, 9.0, 7.0, False, 'osm:way:26'),
    ('farm', 1, 140.0, 16.0, 9.0, False, 'osm:way:27'),
    ('yes', 1, 60.0, 10.0, 6.0, False, 'osm:way:28'),
    ('yes', 2, 44.0, 10.0, 6.0, False, 'osm:way:29'),
    ('default', 3, 300.0, 24.0, 10.0, False, 'osm:way:30'),
    ('yes', 1, 80.0, 12.0, 9.0, False, 'osm:way:31'),
    ('default', 1, 70.0, 10.0, 7.0, False, 'osm:way:32'),
    ('yes', 1, 80.0, 12.0, 9.0, True, 'osm:way:33'),
    ('house', 2, 90.0, 12.0, 8.0, True, 'osm:way:34'),
    ('terrace', 1, 95.0, 14.0, 7.0, True, 'osm:way:35'),
    ('church', 2, 300.0, 24.0, 14.0, False, 'osm:way:36'),
    ('chapel', 1, 80.0, 12.0, 8.0, False, 'osm:way:37'),
    ('cathedral', 3, 600.0, 40.0, 18.0, False, 'osm:way:38'),
]


def run_check():
    try:
        from facade_kits import select_id as reference_select
    except ImportError:  # pragma: no cover - only when map/generator is not on sys.path
        reference_select = None
    errors = []
    if len(CASES) < 20:
        errors.append(f'expected 20+ cases, got {len(CASES)}')
    distribution = {'shell': {}, 'facade': {}, 'roof': {}}
    results = 0
    for kind, levels, area, longest, shortest, courtyard, seed in CASES:
        choice = select_city_kits(kind, levels, area, longest, shortest, courtyard, seed)
        again = select_city_kits(kind, levels, area, longest, shortest, courtyard, seed)
        if kind in CHURCH_KINDS:
            if choice is not None:
                errors.append(f'{seed}: church received kits')
            continue
        results += 1
        if choice != again:
            errors.append(f'{seed}: selection is not deterministic')
        if not isinstance(choice, dict):
            errors.append(f'{seed}: no selection')
            continue
        if set(choice) != {'shell', 'facade', 'roof', 'window', 'door', 'roof_kind', 'floors'}:
            errors.append(f'{seed}: unexpected keys {sorted(choice)}')
        for slot in ('shell', 'facade', 'roof', 'window', 'door'):
            kit = choice[slot]
            if kit not in ALL_KIT_IDS or not kit.startswith(slot + '.'):
                errors.append(f'{seed}: unknown {slot} kit {kit}')
            if slot in distribution:
                distribution[slot][kit] = distribution[slot].get(kit, 0) + 1
        if choice['roof_kind'] not in ROOF_KITS:
            errors.append(f'{seed}: unknown roof kind {choice["roof_kind"]}')
        if choice['roof_kind'] == 'l-gable' and not courtyard:
            errors.append(f'{seed}: l-gable on a rectangular footprint')
        if reference_select is not None:
            for slot in ('shell', 'facade', 'roof', 'window', 'door'):
                pool = {'shell': CATEGORY_KITS[category_for(kind, levels)]['shell'],
                        'facade': CATEGORY_KITS[category_for(kind, levels)]['facade'],
                        'window': CATEGORY_KITS[category_for(kind, levels)]['window'],
                        'door': CATEGORY_KITS[category_for(kind, levels)]['door'],
                        'roof': ROOF_KITS[choice['roof_kind']]}[slot]
                expected = reference_select(RECIPE_VERSION, str(seed), slot, pool)
                if expected != choice[slot]:
                    errors.append(f'{seed}: {slot} differs from facade_kits.select_id')
    if not any(c[5] for c in CASES):
        errors.append('no L-shaped case: l-gable is never exercised')
    if 'l-gable' not in {select_city_kits(*case)['roof_kind'] for case in CASES
                         if case[0] not in CHURCH_KINDS}:
        errors.append('l-gable was never selected')

    for error in errors:
        print(f'city_kits: {error}')
    if errors:
        raise SystemExit(1)

    print(f'{RECIPE_VERSION}: {len(CASES)} cases, {results} selections ok')
    for slot in ('shell', 'facade', 'roof'):
        items = ', '.join(f'{kit} {count}' for kit, count in sorted(distribution[slot].items()))
        print(f'  {slot}: {items}')
    return 0


# --- optional: serialize records for manual inspection ------------------------

LAT0, LON0 = city_site.LAT0, city_site.LON0
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))

FALLBACK_HEIGHT = {
    'apartments': 12.0, 'residential': 7.0, 'school': 9.0, 'university': 9.0,
    'hospital': 9.0, 'industrial': 8.0, 'warehouse': 7.0, 'commercial': 6.5,
    'retail': 6.0, 'office': 9.0, 'kindergarten': 5.0, 'garage': 2.6,
    'garages': 2.6, 'shed': 2.6, 'house': 4.5, 'detached': 4.5,
}


def _xy(lon, lat):
    return ((lon - LON0) * M_PER_DEG_LON, (LAT0 - lat) * M_PER_DEG_LAT)


def _ring_local(points):
    out = []
    for lon, lat in points:
        x, z = _xy(lon, lat)
        if not out or math.hypot(x - out[-1][0], z - out[-1][1]) > 0.05:
            out.append((x, z))
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out


def _polygon_from(points):
    from shapely.geometry import Polygon

    local = _ring_local(points)
    if len(local) < 3:
        return None
    try:
        poly = Polygon(local)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty or poly.area < 4:
            return None
        poly = poly.simplify(0.7, preserve_topology=True)
        return poly if not poly.is_empty and poly.area >= 4 else None
    except Exception:
        return None


def _height(tags, kind):
    value = tags.get('height')
    if value:
        try:
            return max(2.4, float(str(value).lower().replace('m', '').split(';')[0].strip()))
        except Exception:
            pass
    levels = tags.get('building:levels')
    if levels:
        try:
            return max(2.4, float(str(levels).split(';')[0]) * 3.0 + 0.4)
        except Exception:
            pass
    return FALLBACK_HEIGHT.get(kind, 5.5)


def _is_private(poly, kind, height, tags):
    """Mirror of build_data.is_private_house for the inspection sample."""
    if kind not in ('yes', 'house', 'detached'):
        return False
    if not (35.0 <= poly.area <= 150.0) or height > 6.5:
        return False
    levels = tags.get('building:levels')
    if levels:
        try:
            if float(str(levels).split(';')[0]) > 1.2:
                return False
        except Exception:
            pass
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon':
        return False
    corners = list(rect.exterior.coords)[:-1]
    if len(corners) != 4:
        return False
    sides = [math.hypot(corners[i][0] - corners[(i + 1) % 4][0],
                        corners[i][1] - corners[(i + 1) % 4][1]) for i in range(4)]
    return max(sides) <= 16.0 and min(sides) <= 11.0


def _concave(ring):
    signs = []
    for index in range(len(ring)):
        ax, az = ring[index - 1]
        bx, bz = ring[index]
        cx, cz = ring[(index + 1) % len(ring)]
        cross = (bx - ax) * (cz - bz) - (bz - az) * (cx - bx)
        if abs(cross) > 1e-6:
            signs.append(cross > 0)
    return bool(signs) and any(sign != signs[0] for sign in signs)


def write_records(path, osm_path, limit=0):
    osm_path = Path(osm_path)
    if not osm_path.exists():
        raise SystemExit(f'city_kits: {osm_path} not found (set OKHTYRKA_WORK or pass --osm)')
    osm = json.loads(osm_path.read_text(encoding='utf-8'))
    rows = []
    skipped_private = 0
    for element in osm.get('elements', []):
        tags = element.get('tags') or {}
        if 'building' not in tags or element.get('type') != 'way':
            continue
        poly = _polygon_from([(p['lon'], p['lat']) for p in element.get('geometry') or []
                              if 'lon' in p])
        if poly is None or poly.geom_type != 'Polygon':
            continue
        kind = tags.get('building') or 'yes'
        height = _height(tags, kind)
        if _is_private(poly, kind, height, tags):
            skipped_private += 1
            continue
        ring = [[round(x, 2), round(z, 2)] for x, z in list(poly.exterior.coords)[:-1]]
        lengths = [math.hypot(ring[(i + 1) % len(ring)][0] - ring[i][0],
                              ring[(i + 1) % len(ring)][1] - ring[i][1])
                   for i in range(len(ring))]
        levels_tag = tags.get('building:levels')
        if levels_tag:
            try:
                levels = max(1, int(round(float(str(levels_tag).split(';')[0]))))
            except Exception:
                levels = max(1, int(height // 3.0))
        else:
            levels = max(1, int(height // 3.0))
        building_id = f'osm:way:{element["id"]}'
        choice = select_city_kits(kind, levels, poly.area, max(lengths), min(lengths),
                                  _concave(ring), building_id)
        if choice is None:
            continue
        rows.append(build_record(building_id, ring, choice, kind, height))
        if limit and len(rows) >= limit:
            break
    out = Path(path)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(''.join(json.dumps(row, separators=(',', ':')) + '\n' for row in rows),
                   encoding='utf-8')
    print(f'{len(rows)} records → {out} ({skipped_private} private houses skipped)')


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='validate the mapping and determinism')
    parser.add_argument('--write', type=Path, help='write city records in buildings.jsonl format')
    parser.add_argument('--osm', type=Path, default=ROOT / 'osm.json', help='source osm.json for --write')
    parser.add_argument('--limit', type=int, default=0, help='stop --write after N records')
    args = parser.parse_args()
    if args.check:
        return run_check()
    if args.write:
        write_records(args.write, args.osm, args.limit)
        return 0
    parser.print_help()
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
