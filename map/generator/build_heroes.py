#!/usr/bin/env python3
"""Write the hero manifest for a staged package: full (heavy) models shipped lazily.

Hero assets are the ones with a `lod` block in asset.json (panel-9 pilot): their tiles carry
only the LOD (node `hero_lod_<id>`), and the full model.glb is copied to `<package>/heroes/`
unmerged. The client reads `heroes.json`, lazy-loads a full model near its building and
switches by distance (see app/src/render/hero-lod.ts); `verify_package.py` checks the
manifest against the files and the tiles.

    python3 map/generator/build_heroes.py --work <build-dir> --package <package-dir>

Placements come from `<work>/assets.json` (written by build_data.py). Switch distances are
metres from the building centre (placement x/z): preload the full model inside PRELOAD_M,
show it inside SHOW_FULL_M, keep it until HIDE_FULL_M (hysteresis), dispose beyond UNLOAD_M.
"""
import argparse
import hashlib
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import assets as assets_mod

PRELOAD_M = 250
SHOW_FULL_M = 120
HIDE_FULL_M = 140
UNLOAD_M = 400


def build_heroes(work, package):
    work, package = Path(work), Path(package)
    placements = {p['id']: p for p in json.loads((work / 'assets.json').read_text(encoding='utf-8'))['assets']}
    heroes = []
    heroes_dir = package / 'heroes'
    for record in assets_mod.load_assets():
        if not record.get('lod'):
            continue
        place = placements.get(record['id'])
        if place is None:
            raise SystemExit(f"heroes: no placement for {record['id']} (rerun build_data.py)")
        heroes_dir.mkdir(parents=True, exist_ok=True)
        blob = record['model'].read_bytes()
        digest = hashlib.sha256(blob).hexdigest()
        rel = f"heroes/{record['id']}.glb"
        (package / rel).write_bytes(blob)
        heroes.append({
            'id': record['id'],
            'position': [place['x'], place['y'], place['z']],
            'yaw': place['yaw'],
            'full': {'url': rel, 'sha256': digest, 'bytes': len(blob), 'triangles': record['triangles']},
            'lod': {'sha256': record['lod']['sha256'], 'bytes': record['lod']['bytes'],
                    'triangles': record['lod']['triangles']},
            'switch': {'preloadM': PRELOAD_M, 'showFullM': SHOW_FULL_M,
                       'hideFullM': HIDE_FULL_M, 'unloadM': UNLOAD_M},
        })
    heroes_dir.mkdir(parents=True, exist_ok=True)
    doc = {'format': 1, 'heroes': sorted(heroes, key=lambda h: h['id'])}
    (package / 'heroes.json').write_text(
        json.dumps(doc, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(f"heroes: {len(doc['heroes'])} full models -> {package / 'heroes.json'}")
    return doc


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--work', type=Path, required=True)
    parser.add_argument('--package', type=Path, required=True)
    args = parser.parse_args(argv)
    build_heroes(args.work, args.package)
    return 0


if __name__ == '__main__':
    sys.exit(main())
