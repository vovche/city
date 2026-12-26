"""Merge the 15.6 km outer region layer into a staged Okhtyrka city package.

Takes the existing detailed city package (world.json, chunks.json, drive.json, the 100
city tiles, world.version, ...) and the output of build_region.py, copies the city package
to --out, adds the 264 region tiles (with explicit bounds and no separate far variant),
extends the manifest/report, and updates world.json (bounds, horizon, places, region info),
drive.json (regionTerrain, regionBuildings, regionRoads, regionStreets, minimap bounds) and
minimap.jpg. The world.version is content-derived from the city version plus every region
tile so clients bust their cached tiles whenever the region changes.

Run:
  python map/generator/merge_region_package.py --package CITY_PKG --region-build REGION_OUT \
      --out NEW_PKG
"""
import argparse
import hashlib
import json
import math
import shutil
from pathlib import Path

from PIL import Image

import road_trees

HALF = 15640.0
HORIZON_STEPS = 70

def srgb_to_linear(c):
    c = c / 255.0
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


REGION_ASSETS = Path(__file__).resolve().parents[1] / 'assets/region'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--package', required=True)
    parser.add_argument('--region-build', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    pkg = Path(args.package)
    rbuild = Path(args.region_build)
    out = Path(args.out)
    if out.resolve() == pkg.resolve():
        raise SystemExit('--out must differ from --package (keep the detailed city package untouched)')
    if out.exists():
        shutil.rmtree(out)
    shutil.copytree(pkg, out)

    region_manifest = json.loads((rbuild / 'region-chunks.json').read_text(encoding='utf-8'))
    region_info = json.loads((rbuild / 'region-info.json').read_text(encoding='utf-8'))
    region_drive = json.loads((rbuild / 'region-drive.json').read_text(encoding='utf-8'))
    region_places = json.loads((rbuild / 'region-places.json').read_text(encoding='utf-8'))

    # Copy region GLBs, atlas and metadata.
    for entry in region_manifest['chunks']:
        src = rbuild / entry['glb']
        shutil.copy2(src, out / entry['glb'])
    for atlas in (rbuild / 'atlases').glob('*'):
        (out / 'atlases').mkdir(exist_ok=True)
        shutil.copy2(atlas, out / 'atlases' / atlas.name)
    for name in ('PHOTO-LICENSES.txt', 'region-sources.json'):
        if (rbuild / name).exists():
            shutil.copy2(rbuild / name, out / name)
    # The outer minimap is drawn from OSM/Microsoft data; the city's own detailed triangle map
    # (minimap.png, 2048 px over +-4.6 km) is pasted over its centre at the same scale and the
    # result is the single minimap.jpg the client loads.
    region_minimap = Image.open(rbuild / 'minimap.jpg').convert('RGB')
    city_minimap_path = pkg / 'minimap.png'
    if city_minimap_path.is_file():
        city = Image.open(city_minimap_path).convert('RGB')
        span = int(round(region_minimap.width * (2.0 * 4600.0) / (2.0 * HALF)))
        city = city.resize((span, span), Image.LANCZOS)
        offset = (region_minimap.width - span) // 2
        # Feather the outer 64 px so the detailed city map fades into the drawn region.
        feather = 220
        mask = Image.new('L', (span, span), 255)
        mask_px = mask.load()
        for d in range(feather):
            value = int(255 * d / feather)
            for k in range(d, span - d):
                mask_px[k, d] = mask_px[k, span - 1 - d] = value
                mask_px[d, k] = mask_px[span - 1 - d, k] = value
        region_minimap.paste(city, (offset, offset), mask)
    region_minimap.save(out / 'minimap.jpg', quality=82, optimize=True, progressive=True)
    (out / 'minimap.png').unlink(missing_ok=True)

    # The Vysoke school (real building, map/assets/region): copy the full GLB and add its entry to
    # the package heroes manifest. The LOD node is already in the site region tile.
    school_hero = None
    school_hero_manifest = REGION_ASSETS / 'school-hero.json'
    if school_hero_manifest.exists():
        school_hero = json.loads(school_hero_manifest.read_text(encoding='utf-8'))
        hero_entry = school_hero['hero']
        hid = hero_entry['id']
        hero_src = REGION_ASSETS / hero_entry['full']['url']
        hero_dst = out / hero_entry['full']['url']
        hero_dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(hero_src, hero_dst)
        heroes_path = out / 'heroes.json'
        heroes_doc = json.loads(heroes_path.read_text(encoding='utf-8')) if heroes_path.exists() else {'format': 1, 'heroes': []}
        heroes = [h for h in heroes_doc.get('heroes', []) if h.get('id') != hid]
        heroes.append(hero_entry)
        heroes_doc['heroes'] = sorted(heroes, key=lambda h: h.get('id', ''))
        heroes_path.write_text(json.dumps(heroes_doc, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')

    # Merge the outer region's instanced trees into the package trees.json (never shipped separately).
    region_trees_path = rbuild / 'region-trees.json'
    merged_region_trees = 0
    if region_trees_path.exists():
        region_trees_doc = json.loads(region_trees_path.read_text(encoding='utf-8'))
        if (region_trees_doc.get('format') != 'bell-trees'
                or region_trees_doc.get('version') != 1
                or not isinstance(region_trees_doc.get('trees'), list)):
            raise SystemExit('region-trees.json is not a bell-trees v1 document')
        trees_path = out / 'trees.json'
        if trees_path.exists():
            trees_doc = json.loads(trees_path.read_text(encoding='utf-8'))
        else:
            trees_doc = {'format': 'bell-trees', 'version': 1,
                         'species': list(region_trees_doc.get('species', [])), 'trees': []}
        if trees_doc.get('format') != 'bell-trees' or trees_doc.get('version') != 1:
            raise SystemExit('package trees.json is not a bell-trees v1 document')
        if trees_doc.get('species') != region_trees_doc.get('species'):
            raise SystemExit('region trees species list differs from city trees.json')
        # The town and the region each know only their own lines; the river woods of the town
        # reach far into the region. The roads the car gets are the last word for both.
        town = json.loads((out / 'drive.json').read_text(encoding='utf-8'))
        town['regionRoads'] = region_drive.get('regionRoads', [])
        town['bridges'] = town.get('bridges', []) + region_drive.get('regionBridges', [])
        strips = road_trees.middle_of_drive(town)
        dropped = road_trees.drop_from_rows(trees_doc['trees'], trees_doc.get('sites', {}), strips)
        dropped += road_trees.drop_from_rows(region_trees_doc['trees'], {}, strips)
        print(f'trees taken off the roadway at merge {dropped}', flush=True)
        merged_region_trees = len(region_trees_doc['trees'])
        # Everything after the rows of the town stands in the region (see `tree_row_ranges`, 16_trees.py).
        trees_doc.setdefault('sites', {})['region'] = len(trees_doc['trees'])
        trees_doc['trees'].extend(region_trees_doc['trees'])
        trees_path.write_text(json.dumps(trees_doc, separators=(',', ':')), encoding='utf-8')

    # --- chunks manifest -----------------------------------------------------------------
    manifest = json.loads((out / 'chunks.json').read_text(encoding='utf-8'))
    tile_size = float(manifest.get('tileSize', 920.0))
    inner_chunks = manifest.get('chunks', [])
    for chunk in inner_chunks:
        if 'bounds' not in chunk:
            cx, cz = chunk['centre']
            chunk['bounds'] = [cx - tile_size / 2, cz - tile_size / 2,
                               cx + tile_size / 2, cz + tile_size / 2]
    # Merge the photo atlas entry into the shared atlas list (name by content hash).
    atlas_uri = region_manifest.get('atlas')
    if atlas_uri:
        atlas_path = rbuild / atlas_uri
        if not atlas_path.exists():
            atlas_path = out / atlas_uri
        entry = {'uri': atlas_uri, 'bytes': atlas_path.stat().st_size}
        manifest.setdefault('atlases', [])
        if not any(a.get('uri') == atlas_uri for a in manifest['atlases']):
            manifest['atlases'].append(entry)
            manifest['atlases'].sort(key=lambda a: a.get('uri', ''))
        manifest['atlasBytes'] = sum(a.get('bytes', 0) for a in manifest['atlases'])

    all_chunks = inner_chunks + region_manifest['chunks']
    manifest['chunks'] = all_chunks
    manifest['grid'] = 10
    manifest['layout'] = 'city10+region17'
    manifest['tileSize'] = tile_size
    manifest['origin'] = [-HALF, -HALF]
    manifest['region'] = {
        'halfM': HALF, 'tileSizeM': region_manifest.get('chunks', [{}])[0].get('bounds', [0, 0, 0, 0])[2]
        - region_manifest.get('chunks', [{}])[0].get('bounds', [0, 0, 0, 0])[0]
        if region_manifest.get('chunks') else 1840.0,
        'grid': region_info['grid'], 'innerHalfM': 4600.0,
        'tileCount': len(region_manifest['chunks']),
        'triangles': region_manifest['totalTriangles'],
        'bytes': region_manifest['totalBytes'],
    }
    manifest['totalBytes'] = sum(c['bytes'] for c in all_chunks)
    manifest['totalTriangles'] = sum(c['triangles'] for c in all_chunks)

    # Content-derived version: city world.version + every region tile's id/bytes/sha256.
    inner_version = (out / 'world.version').read_text(encoding='utf-8').strip()
    digest = hashlib.sha256()
    digest.update(inner_version.encode('utf-8'))
    for entry in sorted(region_manifest['chunks'], key=lambda c: c['id']):
        raw = (out / entry['glb']).read_bytes()
        digest.update(entry['id'].encode('ascii'))
        digest.update(len(raw).to_bytes(8, 'little'))
        digest.update(hashlib.sha256(raw).digest())
    if (out / 'water-bed.bin').exists():
        digest.update((out / 'water-bed.bin').read_bytes())
    if atlas_uri:
        digest.update(atlas_uri.encode('ascii'))
        digest.update((out / atlas_uri).read_bytes())
    if school_hero is not None:
        hero_entry = school_hero['hero']
        digest.update(hero_entry['id'].encode('ascii'))
        digest.update((out / hero_entry['full']['url']).read_bytes())
    if (out / 'trees.json').exists():
        trees_raw = (out / 'trees.json').read_bytes()
        digest.update(b'trees.json')
        digest.update(len(trees_raw).to_bytes(8, 'little'))
        digest.update(hashlib.sha256(trees_raw).digest())
    world_id = 'osm-okhtyrka-' + digest.hexdigest()[:10]
    manifest['world'] = world_id
    (out / 'chunks.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n', encoding='utf-8')
    (out / 'world.version').write_text(world_id + '\n', encoding='utf-8')

    # --- tile report ---------------------------------------------------------------------
    report = json.loads((out / 'tile-report.json').read_text(encoding='utf-8'))
    if not isinstance(report, list):
        report = []
    report.extend(region_manifest.get('report', []))
    (out / 'tile-report.json').write_text(json.dumps(report, separators=(',', ':')) + '\n', encoding='utf-8')

    # --- world.json ----------------------------------------------------------------------
    world = json.loads((out / 'world.json').read_text(encoding='utf-8'))
    terrain = region_info['terrain']
    cells = region_info['cells']
    cell = region_info['cellM']
    half = region_info['halfM']
    grid_n = region_info['grid']

    def mesh_height(x, z):
        gx = (x + half) / cell
        gz = (z + half) / cell
        ix = min(max(int(math.floor(gx)), 0), cells - 1)
        iz = min(max(int(math.floor(gz)), 0), cells - 1)
        fx = min(max(gx - ix, 0.0), 1.0)
        fz = min(max(gz - iz, 0.0), 1.0)
        h00, h10 = terrain[iz][ix], terrain[iz][ix + 1]
        h01, h11 = terrain[iz + 1][ix], terrain[iz + 1][ix + 1]
        if fz <= fx:
            return h00 + fx * (h10 - h00) + fz * (h11 - h10)
        return h00 + fz * (h01 - h00) + fx * (h11 - h01)

    # Border heights and colours for the client's horizon skirt (now at the region edge).
    minimap = Image.open(out / 'minimap.jpg').convert('RGB')
    mm_w, mm_h = minimap.size

    def border_xy(side, k):
        f = k / HORIZON_STEPS
        if side == 0:
            return (-half + 2 * half * f, -half)
        if side == 1:
            return (half, -half + 2 * half * f)
        if side == 2:
            return (half - 2 * half * f, half)
        return (-half, half - 2 * half * f)

    edge = []
    colour = []
    for side in range(4):
        for k in range(HORIZON_STEPS):
            x, z = border_xy(side, k)
            edge.append(round(mesh_height(x, z), 2))
            px = min(mm_w - 1, max(0, int((x + half) / (2 * half) * mm_w)))
            py = min(mm_h - 1, max(0, int((z + half) / (2 * half) * mm_h)))
            r, g, b = minimap.getpixel((px, py))
            colour.append([round(srgb_to_linear(r), 4), round(srgb_to_linear(g), 4),
                           round(srgb_to_linear(b), 4)])
    world['horizon'] = {'halfX': half, 'halfZ': half, 'steps': HORIZON_STEPS,
                        'edge': edge, 'colour': colour}
    inner_min = world.get('bounds', {}).get('min', [-4600, 0, -4600])
    inner_max = world.get('bounds', {}).get('max', [4600, 200, 4600])
    max_h = max(max(row) for row in terrain)
    world['bounds'] = {
        'min': [-half - 20, 0, -half - 20],
        'max': [half + 20, round(max(inner_max[1], max_h + 25), 2), half + 20],
    }
    existing_places = world.get('places', [])
    existing_ids = {p.get('id') for p in existing_places}
    for place in region_places:
        if place.get('id') in existing_ids:
            continue
        existing_places.append(place)
        existing_ids.add(place.get('id'))
    world['places'] = existing_places
    world['region'] = {
        'halfM': half, 'tileSizeM': 1840.0, 'grid': grid_n,
        'bounds': {'minX': -half, 'maxX': half, 'minZ': -half, 'maxZ': half},
        'minimap': {'image': 'minimap.jpg', 'px': region_info['minimapPx']},
        'tiles': len(region_manifest['chunks']),
        'triangles': region_manifest['totalTriangles'],
        'bytes': region_manifest['totalBytes'],
        'sources': 'region-sources.json',
        'photoLicenses': 'PHOTO-LICENSES.txt',
        **({'school': {'id': school_hero['hero']['id'],
                       'position': school_hero['hero']['position'],
                       'lodNode': f"hero_lod_{school_hero['hero']['id']}"}} if school_hero is not None else {}),
    }
    (out / 'world.json').write_text(json.dumps(world, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')

    # --- drive.json ----------------------------------------------------------------------
    drive = json.loads((out / 'drive.json').read_text(encoding='utf-8'))
    # parts name rows of `buildings` + `regionBuildings` taken together
    town_rows = len(drive.get('buildings', []))
    drive['buildingParts'] = drive.get('buildingParts', []) + [
        [town_rows + row[0], *row[1:]] for row in region_drive.get('regionBuildingParts', [])]
    for key in ('regionTerrain', 'regionBuildings', 'regionRoads', 'regionStreets', 'regionFences',
                'map'):
        if key in region_drive:
            drive[key] = region_drive[key]
    drive['bridges'] = drive.get('bridges', []) + region_drive.get('regionBridges', [])
    drive['region'] = {
        'halfM': half,
        'innerHalfM': 4600.0,
        'buildings': len(region_drive.get('regionBuildings', [])),
        'roads': len(region_drive.get('regionRoads', [])),
    }
    (out / 'drive.json').write_text(json.dumps(drive, ensure_ascii=False, separators=(',', ':')) + '\n',
                                    encoding='utf-8')
    print(json.dumps({
        'out': str(out), 'world': world_id, 'tiles': len(all_chunks),
        'chunksBytes': manifest['totalBytes'], 'chunksTriangles': manifest['totalTriangles'],
        'regionTiles': len(region_manifest['chunks']),
        'regionTrees': merged_region_trees,
    }, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
