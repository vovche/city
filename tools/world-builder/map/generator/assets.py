#!/usr/bin/env python3
"""Unique-building assets (docs/assets.md): load/validate `assets/**/asset.json` and merge the
models into the world GLB.

    python3 map/generator/assets.py --check            # every asset.json, hash, budget, refs
    python3 map/generator/assets.py merge --work DIR   # DIR/okhtyrka.glb += assets at DIR/assets.json

`build_data.py` imports `load_assets`/`resolve_placement`/`write_placements`; the pipeline runs
`merge` between the Blender export (build_glb.py) and build_world.py. Stdlib only, no random().
"""
import argparse
import hashlib
import json
import math
import re
import struct
import sys
from pathlib import Path

import nb3_sites

from world_paths import WORLD_MAP as REPO
ASSETS_ROOT = REPO / 'assets'
BUILD_GLB = Path(__file__).with_name('build_glb.py')
FORMAT = 'bell-okhtyrka.asset'
COLLIDERS = ('osm-mrr', 'none')
ANCHORS = ('osm-centroid', 'site')
# Surfaces of the town's pages in a colour of their own: allowed besides the palette.
KIT_MATERIAL = re.compile(r'^[a-z_]+__[0-9a-f]{6}$')
JSON_CHUNK, BIN_CHUNK = 0x4E4F534A, 0x004E4942
# Metres per tile for world materials projected on (x, z); mirrors build_data.AUTO_UV_TILE_M.
WORLD_UV_TILE_M = {'path': 2.4}


class AssetError(Exception):
    """Validation failure; the message starts with `asset.<id>.<reason>`."""


def palette():
    text = BUILD_GLB.read_text(encoding='utf-8')
    block = text.split('COLORS = {', 1)[1].split('\n}', 1)[0]
    return set(re.findall(r"^\s+'([a-z0-9_]+)':\s*\(", block, re.M))


def read_glb(data):
    magic, version, total = struct.unpack_from('<III', data, 0)
    if magic != 0x46546C67 or version != 2:
        raise AssetError('glb.header: not a glTF 2.0 binary')
    chunks, offset = {}, 12
    while offset < len(data):
        length, kind = struct.unpack_from('<II', data, offset)
        chunks[kind] = data[offset + 8:offset + 8 + length]
        offset += 8 + length
    doc = json.loads(chunks[JSON_CHUNK].decode().rstrip(' \0'))
    return doc, chunks.get(BIN_CHUNK, b'')


def glb_triangles(doc):
    total = 0
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            acc = doc['accessors'][prim['indices'] if 'indices' in prim else prim['attributes']['POSITION']]
            total += acc['count'] // 3
    return total


def load_site(path, fail):
    """What a walker meets in a model, in map metres: `solids` [four corners x, z, foot, top] and
    `decks` [half width, x, z, height, ...]. For the generator, `clear`: triangles x, z of water and
    floors where, as on the decks, no tree of its own grows; `bushes`: [x, z, height] it plants."""
    if not path.is_file():
        fail('site', f'{path.name} missing')
    site = json.loads(path.read_text(encoding='utf-8'))
    if any(len(row) != 10 or row[8] >= row[9] for row in site.get('solids', [])):
        fail('site.solids', 'eight coordinates, foot and top expected')
    if any(len(row) < 7 or len(row) % 3 != 1 for row in site.get('decks', [])):
        fail('site.decks', 'half width and points x, z, height expected')
    return site


def load_assets(root=None, include_suspended=False):
    """Read every assets/**/asset.json; verify hash, budget, materials, refs. Sorted by id.

    An asset with `"suspended": true` is validated but left out unless include_suspended (it is not placed)."""
    root = Path(root) if root else ASSETS_ROOT
    known = palette()
    records, seen = [], {}
    for meta_path in sorted(root.glob('**/asset.json')):
        folder = meta_path.parent
        try:
            meta = json.loads(meta_path.read_text(encoding='utf-8'))
        except ValueError as exc:
            raise AssetError(f'asset.{folder.name}.json: {exc}')
        aid = meta.get('id')
        if not isinstance(aid, str) or not aid:
            raise AssetError(f'asset.{folder.name}.id: missing')

        def fail(reason, detail=''):
            raise AssetError(f'asset.{aid}.{reason}' + (f': {detail}' if detail else ''))
        if meta.get('format') != FORMAT or meta.get('version') != 1:
            fail('format', f"expected {FORMAT} v1, got {meta.get('format')} v{meta.get('version')}")
        if folder.name != aid:
            fail('id', f'directory is {folder.name}')
        if aid in seen:
            fail('id', f'duplicate of {seen[aid]}')
        seen[aid] = folder
        osm = meta.get('osm') or {}
        if osm.get('type') not in ('node', 'way', 'relation') or not isinstance(osm.get('id'), int):
            fail('osm', 'need {type: node|way|relation, id: int}')
        place = meta.get('placement') or {}
        if place.get('anchor') not in ANCHORS:
            fail('placement.anchor', f'must be one of {ANCHORS}')
        for key in ('x', 'z', 'yaw'):
            if not isinstance(place.get(key), (int, float)):
                fail(f'placement.{key}', 'number expected')
        # A height of its own frees the model from the footprint: always placed, whatever the map
        # holds there, instead of the ways it `replaces`.
        if 'y' in place and (not isinstance(place['y'], (int, float)) or place['anchor'] != 'site'):
            fail('placement.y', 'number expected, with the site anchor')
        if any(not isinstance(i, int) for i in meta.get('replaces', [])):
            fail('replaces', 'ids of ways expected')
        site = load_site(folder / meta['site'], fail) if 'site' in meta else None
        if meta.get('collider') not in COLLIDERS:
            fail('collider', f'must be one of {COLLIDERS}')
        budget = meta.get('budget') or {}
        model = meta.get('model') or {}
        model_path = folder / model.get('file', 'model.glb')
        if not model_path.is_file():
            fail('model.missing', str(model_path.relative_to(REPO)) if model_path.is_relative_to(REPO) else str(model_path))
        blob = model_path.read_bytes()
        digest = hashlib.sha256(blob).hexdigest()
        if digest != model.get('sha256'):
            fail('model.sha256', f"asset.json {model.get('sha256')!r} != file {digest}; rebuild or update")
        if len(blob) > budget.get('bytesMax', 0):
            fail('budget.bytes', f"{len(blob)} > {budget.get('bytesMax')}")
        doc, _ = read_glb(blob)
        triangles = glb_triangles(doc)
        if triangles > budget.get('trianglesMax', 0):
            fail('budget.triangles', f"{triangles} > {budget.get('trianglesMax')}")
        declared = list(meta.get('materials') or [])
        used = sorted({m.get('name') for m in doc.get('materials', [])})
        if sorted(declared) != used:
            fail('materials', f'asset.json {sorted(declared)} != model {used}')
        for name in declared:
            if name not in known and not KIT_MATERIAL.match(name):
                fail('materials', f'{name} is not in the build_glb.py palette')
        # Optional hero LOD (panel-9 pilot): a textured box model merged into tiles instead of
        # the full model, which ships separately and is switched in by the client. Its single
        # material is per-asset and textured, so it is exempt from the flat palette above.
        lod_info = None
        lod_meta = meta.get('lod')
        if lod_meta is not None:
            if not isinstance(lod_meta, dict):
                fail('lod', 'object expected')
            lod_path = folder / lod_meta.get('file', 'model_lod.glb')
            if not lod_path.is_file():
                fail('lod.missing', str(lod_path))
            lod_blob = lod_path.read_bytes()
            lod_digest = hashlib.sha256(lod_blob).hexdigest()
            if lod_digest != lod_meta.get('sha256'):
                fail('lod.sha256', f"asset.json {lod_meta.get('sha256')!r} != file {lod_digest}; rebuild or update")
            if len(lod_blob) > lod_meta.get('bytesMax', 450_000):
                fail('lod.budget.bytes', f"{len(lod_blob)} > {lod_meta.get('bytesMax', 450_000)}")
            if lod_meta.get('bytes') is not None and lod_meta['bytes'] != len(lod_blob):
                fail('lod.bytes', f"asset.json {lod_meta['bytes']} != file {len(lod_blob)}")
            lod_doc, _ = read_glb(lod_blob)
            lod_triangles = glb_triangles(lod_doc)
            if lod_triangles > lod_meta.get('trianglesMax', 6000):
                fail('lod.budget.triangles', f"{lod_triangles} > {lod_meta.get('trianglesMax', 6000)}")
            if lod_meta.get('triangles') is not None and lod_meta['triangles'] != lod_triangles:
                fail('lod.triangles', f"asset.json {lod_meta['triangles']} != file {lod_triangles}")
            # A flat LOD is plain geometry in world materials; the other kind carries one atlas.
            flat = bool(lod_meta.get('flat'))
            want_mat = f"panel9_lod_{aid.replace('-', '_')}"
            lod_mats = [m.get('name') for m in lod_doc.get('materials', [])]
            if flat:
                odd = [n for n in lod_mats if n not in known and not KIT_MATERIAL.match(n or '')]
                if odd or lod_doc.get('textures'):
                    fail('lod.materials', f'flat LOD with textures or unknown materials {odd}')
            else:
                if lod_mats != [want_mat]:
                    fail('lod.materials', f'{lod_mats} != [{want_mat}]')
                tex_ref = ((lod_doc['materials'][0].get('pbrMetallicRoughness') or {}).get('baseColorTexture') or {})
                image = (lod_doc.get('images') or [{}])[lod_doc['textures'][tex_ref['index']]['source']] \
                    if tex_ref and lod_doc.get('textures') else {}
                if image.get('mimeType') not in ('image/jpeg', 'image/png', 'image/webp'):
                    fail('lod.texture', f"baseColorTexture image mime {image.get('mimeType')!r}")
                if 'atlas' not in (image.get('name') or ''):
                    fail('lod.texture', 'atlas image name expected (the tile pipeline shares it by name)')
            lod_info = {'path': lod_path, 'sha256': lod_digest, 'triangles': lod_triangles,
                        'bytes': len(lod_blob), 'material': None if flat else want_mat,
                        'flat': flat}
        src = meta.get('source') or {}
        if src.get('refs') is None:
            # A building with no published photo: the reason is recorded, the model stays plain.
            if not isinstance(src.get('noRefs'), str) or not src['noRefs'].strip():
                fail('refs', 'source.refs or an explicit source.noRefs reason expected')
        else:
            refs = folder / src['refs']
            photos = ([p for p in refs.glob('*') if p.suffix.lower() in ('.jpg', '.jpeg', '.png', '.webp')]
                      if refs.is_dir() else [])
            if not 1 <= len(photos) <= 5:
                fail('refs', f'1-5 photos expected in {refs}, found {len(photos)}')
            if not (refs / 'source.json').is_file():
                fail('refs', 'source.json (URL, date, licence) missing')
        if not (folder / src.get('notes', 'notes.md')).is_file():
            fail('notes', 'notes.md missing')
        records.append({'id': aid, 'dir': folder, 'meta': meta, 'model': model_path, 'sha256': digest,
                        'lod': lod_info,
                        'triangles': triangles, 'bytes': len(blob), 'osmId': osm['id'],
                        'placement': place, 'collider': meta['collider'],
                        'replaces': meta.get('replaces', []), 'site': site,
                        'driveTop': (meta.get('drive') or {}).get('top'),
                        'driveRowTop': (meta.get('drive') or {}).get(
                            'rowTop', (meta.get('drive') or {}).get('top')),
                        'suspended': bool(meta.get('suspended'))})
    records = [r for r in records if include_suspended or not r['suspended']]
    return sorted(records, key=lambda r: r['id'])


def missing_placements(records, placed_ids):
    """Ids of non-suspended assets that have no placement (OKH-G1 gate)."""
    placed = set(placed_ids)
    return sorted(r['id'] for r in records if not r.get('suspended') and r['id'] not in placed)


def resolve_placement(record, x, y, z, ex, ez):
    """World placement of an asset.

    `site` anchors use the explicit placement.x/z/yaw from asset.json (models built in a
    fixed site frame, e.g. the school campuses) with the terrain ground y from the generator;
    `osm-centroid` places at the OSM centroid (x, z) with the footprint axis yaw (ex, ez = unit
    +x of the model) plus placement.yaw.
    """
    place = record['placement']
    if place['anchor'] == 'site':
        y = place.get('y', y)
        return {'id': record['id'], 'x': round(place['x'], 4), 'y': round(y, 4),
                'z': round(place['z'], 4), 'yaw': round(place['yaw'], 6)}
    return {'id': record['id'], 'x': round(x, 4), 'y': round(y, 4), 'z': round(z, 4),
            'yaw': round(math.atan2(ez, ex) + place['yaw'], 6)}


def write_placements(path, placements):
    Path(path).write_text(json.dumps({'assets': sorted(placements, key=lambda p: p['id'])},
                                     separators=(',', ':')) + '\n')


def merge_into(world_glb_path, records, placements, out_path=None):
    """Append each asset (static/asset/<id>) to the world GLB with its placement baked into the
    vertices (tile_world.mjs ignores node transforms). Materials are reused by name. Returns the
    number of triangles added."""
    world_glb_path = Path(world_glb_path)
    world_doc, world_bin = read_glb(world_glb_path.read_bytes())
    by_id = {p['id']: p for p in placements}
    binary = bytearray(world_bin)
    binary += b'\0' * ((-len(binary)) % 4)
    mats = world_doc.setdefault('materials', [])
    nodes = world_doc.setdefault('nodes', [])
    scene = world_doc['scenes'][world_doc.get('scene', 0)]
    existing = {n.get('name') for n in nodes}
    added = 0
    for record in sorted(records, key=lambda r: r['id']):
        place = by_id.get(record['id'])
        if place is None:
            raise AssetError(f"asset.{record['id']}.placement: not in placements (rerun build_data.py)")
        # Hero assets (with a lod block) merge their LOD as a separate named node the client
        # can hide; every other asset merges its full model as before.
        lod = record.get('lod')
        name = f"hero_lod_{record['id']}" if lod else f"static/asset/{record['id']}"
        if name in existing:
            raise AssetError(f'asset.{record["id"]}.merge: {name} already in the world GLB')
        doc, blob = read_glb((lod['path'] if lod else record['model']).read_bytes())
        # LOD textures/materials are remapped into the world document (indices in the LOD file
        # mean nothing there); other assets keep the flat-colour path below untouched.
        tex_remap, mat_remap = {}, {}
        atlas = bool(lod) and not lod.get('flat')
        if atlas:
            w_textures = world_doc.setdefault('textures', [])
            w_images = world_doc.setdefault('images', [])
            w_samplers = world_doc.setdefault('samplers', [])
            for old_idx, tex in enumerate(doc.get('textures', [])):
                img = doc['images'][tex['source']]
                view = doc['bufferViews'][img['bufferView']]
                start = view.get('byteOffset', 0)
                payload = blob[start:start + view['byteLength']]
                binary += b'\0' * ((-len(binary)) % 4)
                world_doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary),
                                                  'byteLength': len(payload)})
                binary += payload + b'\0' * ((-len(payload)) % 4)
                w_images.append({'name': img.get('name'), 'mimeType': img.get('mimeType'),
                                 'bufferView': len(world_doc['bufferViews']) - 1})
                sampler = doc['samplers'][tex['sampler']] if 'sampler' in tex and doc.get('samplers') else {}
                w_samplers.append(sampler)
                entry = {'source': len(w_images) - 1, 'sampler': len(w_samplers) - 1}
                entry['name'] = tex.get('name') or img.get('name') or 'atlas'
                w_textures.append(entry)
                tex_remap[old_idx] = len(w_textures) - 1
            for old_idx, mat in enumerate(doc.get('materials', [])):
                remapped = json.loads(json.dumps(mat))
                pbr = remapped.setdefault('pbrMetallicRoughness', {})
                if 'baseColorTexture' in pbr:
                    pbr['baseColorTexture'] = {'index': tex_remap[pbr['baseColorTexture']['index']]}
                mats.append(remapped)
                mat_remap[old_idx] = len(mats) - 1
        c, s = math.cos(place['yaw']), math.sin(place['yaw'])
        primitives = []
        index_formats = {5121: ('<B', 1), 5123: ('<H', 2), 5125: ('<I', 4)}
        # Asset models may contain one mesh with several material primitives, or
        # several meshes/nodes (the panel9 Blender generator emits one node per
        # material; the old single-mesh loop silently dropped all but the first).
        # Index component type may be uint16 when a primitive has < 65536 vertices.
        for prim in (p for mesh in doc.get('meshes', []) for p in mesh.get('primitives', [])):
            def raw(accessor_index, fmt, width):
                acc = doc['accessors'][accessor_index]
                view = doc['bufferViews'][acc['bufferView']]
                start = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
                return list(struct.iter_unpack(fmt, blob[start:start + acc['count'] * width]))
            pos = raw(prim['attributes']['POSITION'], '<3f', 12)
            nrm = raw(prim['attributes']['NORMAL'], '<3f', 12)
            idx_acc = doc['accessors'][prim['indices']]
            idx_fmt, idx_width = index_formats[idx_acc['componentType']]
            idx = raw(prim['indices'], idx_fmt, idx_width)
            wpos = [(place['x'] + c * x - s * z, place['y'] + y, place['z'] + s * x + c * z) for x, y, z in pos]
            wnrm = [(c * x - s * z, y, s * x + c * z) for x, y, z in nrm]
            lo = [min(p[k] for p in wpos) for k in range(3)]
            hi = [max(p[k] for p in wpos) for k in range(3)]
            attrs = {}
            for semantic, data, fmt, kind, extra in (
                    ('POSITION', wpos, '<3f', 'VEC3', {'min': lo, 'max': hi}),
                    ('NORMAL', wnrm, '<3f', 'VEC3', {})):
                payload = b''.join(struct.pack(fmt, *v) for v in data)
                world_doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary),
                                                 'byteLength': len(payload), 'target': 34962})
                binary += payload + b'\0' * ((-len(payload)) % 4)
                world_doc['accessors'].append({'bufferView': len(world_doc['bufferViews']) - 1, 'componentType': 5126,
                                               'count': len(data), 'type': kind, **extra})
                attrs[semantic] = len(world_doc['accessors']) - 1
            uv_data = None
            textured = False
            if not atlas:
                # The world material of the same name replaces the asset's flat colour, texture included.
                material_name = doc['materials'][prim['material']]['name']
                world_mat = next((m for m in mats if m.get('name') == material_name), {})
                slots = (*world_mat.get('pbrMetallicRoughness', {}).values(), *world_mat.values())
                textured = any(isinstance(v, dict) and 'index' in v and not v.get('texCoord') for v in slots)
            if (atlas or textured) and 'TEXCOORD_0' in prim.get('attributes', {}):
                uv_data = raw(prim['attributes']['TEXCOORD_0'], '<2f', 8)
            elif textured and material_name in WORLD_UV_TILE_M:
                # v is flipped as in build_glb.py's Blender glTF export.
                tile = WORLD_UV_TILE_M[material_name]
                uv_data = [(x / tile, 1 - z / tile) for x, _, z in wpos]
            if uv_data is not None:
                payload = b''.join(struct.pack('<2f', *v) for v in uv_data)
                world_doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary),
                                                  'byteLength': len(payload), 'target': 34962})
                binary += payload + b'\0' * ((-len(payload)) % 4)
                world_doc['accessors'].append({'bufferView': len(world_doc['bufferViews']) - 1,
                                                'componentType': 5126, 'count': len(uv_data), 'type': 'VEC2'})
                attrs['TEXCOORD_0'] = len(world_doc['accessors']) - 1
            payload = b''.join(struct.pack('<I', i[0]) for i in idx)
            world_doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(payload),
                                             'target': 34963})
            binary += payload + b'\0' * ((-len(payload)) % 4)
            world_doc['accessors'].append({'bufferView': len(world_doc['bufferViews']) - 1, 'componentType': 5125,
                                           'count': len(idx), 'type': 'SCALAR'})
            if atlas:
                mat_index = mat_remap[prim['material']]
            else:
                mat_index = next((i for i, m in enumerate(mats) if m.get('name') == material_name), None)
                if mat_index is None:
                    mats.append(doc['materials'][prim['material']])
                    mat_index = len(mats) - 1
            primitives.append({'attributes': attrs, 'indices': len(world_doc['accessors']) - 1,
                               'material': mat_index, 'mode': 4})
            added += len(idx) // 3
        world_doc.setdefault('meshes', []).append({'name': name, 'primitives': primitives})
        nodes.append({'name': name, 'mesh': len(world_doc['meshes']) - 1})
        if name == 'static/asset/railway-station':
            # Asset rotation maps +Z to (-sin(yaw), cos(yaw)).
            nodes[-1]['extras'] = {'nb3Site': nb3_sites.tag(
                'station', place['x'], place['y'], place['z'], -place['yaw'])}
        scene.setdefault('nodes', []).append(len(nodes) - 1)
    world_doc['buffers'][0]['byteLength'] = len(binary)
    js = json.dumps(world_doc, separators=(',', ':')).encode()
    js += b' ' * ((-len(js)) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    out = Path(out_path) if out_path else world_glb_path
    with open(out, 'wb') as fh:
        fh.write(struct.pack('<III', 0x46546C67, 2, total))
        fh.write(struct.pack('<II', len(js), JSON_CHUNK) + js)
        fh.write(struct.pack('<II', len(binary), BIN_CHUNK) + bytes(binary))
    return added


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--check', action='store_true', help='validate all assets and exit')
    parser.add_argument('--root', type=Path, default=ASSETS_ROOT)
    sub = parser.add_subparsers(dest='command')
    merge = sub.add_parser('merge', help='merge assets into <work>/okhtyrka.glb')
    merge.add_argument('--work', type=Path, required=True)
    args = parser.parse_args(argv)
    try:
        records = load_assets(args.root, include_suspended=args.command != 'merge')
        if args.command == 'merge':
            placements = json.loads((args.work / 'assets.json').read_text())['assets']
            missing = missing_placements(records, [p['id'] for p in placements])
            if missing:
                raise AssetError('not placed: ' + ', '.join(missing))
            wanted = [r for r in records if r['id'] in {p['id'] for p in placements}]
            added = merge_into(args.work / 'okhtyrka.glb', wanted, placements)
            print(json.dumps({'merged': [r['id'] for r in wanted], 'triangles': added}))
            return 0
    except AssetError as exc:
        print(f'assets: {exc}', file=sys.stderr)
        return 1
    if not args.check:
        parser.print_help()
        return 2
    for r in records:
        lod_txt = f", lod {r['lod']['triangles']} tris, {r['lod']['bytes']} B" if r.get('lod') else ''
        print(f"ok {r['id']}: osm {r['osmId']}, {r['triangles']} tris, {r['bytes']} B{lod_txt}, sha256 {r['sha256'][:12]}")
    print(f'assets: {len(records)} valid')
    return 0


if __name__ == '__main__':
    sys.exit(main())
