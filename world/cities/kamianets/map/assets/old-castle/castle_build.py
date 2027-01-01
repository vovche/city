"""Writes the models of one folder: <id>/model.glb, model_lod.glb, site.json and asset.json."""
import json

from castle_glb import glb, shown
from castle_kit import Mesh

NO_REFS = 'Photographs were used for reference only and carry different licences: listed with links in ../notes.md.'


def make(here, aid, entry, whole=False):
    """`entry`: (name, OpenStreetMap way, builder, other ways it takes the place of). `whole`: without a
    light model, for faces that must stay in the tile."""
    name, way, build, replaces = entry
    full = Mesh(True)
    build(full)
    points = [p for rows in full.groups.values() for tri in rows for p, _, _ in tri]
    origin = tuple(round((min(p[k] for p in points) + max(p[k] for p in points)) / 2, 1) for k in (0, 2))
    folder = here / aid
    folder.mkdir(exist_ok=True)
    blob, digest, triangles = glb(full, f'static/asset/{aid}', origin, whole)
    (folder / 'model.glb').write_bytes(blob)
    meta = {
        'format': 'bell-okhtyrka.asset', 'version': 1, 'id': aid, 'name': name, 'osm': {'type': 'way', 'id': way},
        'placement': {'x': origin[0], 'y': 0.0, 'z': origin[1], 'yaw': 0.0, 'anchor': 'site'},
        'collider': 'none', 'replaces': [way, *replaces], 'site': 'site.json',
        'budget': {'trianglesMax': 60000, 'bytesMax': 4000000},
        'model': {'file': 'model.glb', 'sha256': digest, 'triangles': triangles}}
    size = [len(blob), triangles]
    if not whole:
        far = Mesh(False)
        build(far)
        blob, digest, triangles = glb(far, f'hero_lod_{aid}', origin)
        (folder / 'model_lod.glb').write_bytes(blob)
        meta['lod'] = {'file': 'model_lod.glb', 'flat': True, 'trianglesMax': 6000, 'bytesMax': 450000,
                       'sha256': digest, 'triangles': triangles, 'bytes': len(blob)}
        size += [len(blob), triangles]
    meta['materials'] = sorted(shown(material, not whole) for material in full.groups)
    meta['source'] = {'refs': None, 'noRefs': NO_REFS, 'notes': '../notes.md'}
    site = {'solids': full.solids, 'decks': full.decks, **({'carStops': full.stops} if full.stops else {})}
    (folder / 'site.json').write_text(json.dumps(site, separators=(',', ':'))
                                      + '\n', encoding='utf-8', newline='\n')
    (folder / 'asset.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8',
                                       newline='\n')
    print(f'{aid:26} full {size[1]:6} tris {size[0] / 1024:6.0f} kB', *(
        (f'  far {size[3]:5} tris {size[2] / 1024:5.0f} kB',) if len(size) > 2 else ()), f'  solids {len(full.solids)}')
    return size


def make_all(here, assets, wanted, whole=()):
    sizes = [make(here, aid, assets[aid], aid in whole) for aid in wanted or assets]
    print('all', [sum(s[k] for s in sizes if len(s) > k) for k in range(4)])
