"""Builds the sights of Kamianets: `python build.py [id ...]`.

Every module beside this file lists its models in SIGHTS (see sight_kit.Sight). `python build.py
--ground drive.json [id ...]` first, whenever the terrain has changed or a sight is new: a model
stands on the heights of a built map, kept in <id>/ground.json. Shares the kits of ../old-castle and
../old-town.
"""
import hashlib
import importlib
import json
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))

from settle import bear, settle
from sight_kit import Ground, Mesh, glb, outline, stout, triangulate, ways
from roof_hold import hold

Mesh.FAR_ARCH = 2      # the large churches just keep within 6000 triangles from afar

# The game keeps a row of its table for every material of every model.
MATERIALS = 64

# The lawn of the map, by the name that the game keeps for a model near by: it paints `green_lawn` there as grey plaster.
LAWN = 'grass_lawn__435429'

NO_REFS = 'Photographs were used for reference only and carry different licences: listed with links in ../notes.md.'


def sights():
    out = {}
    for path in sorted(HERE.glob('*.py')):
        if path.stem not in ('build', 'sight_kit', 'settle') and 'SIGHTS' in path.read_text(encoding='utf-8'):
            out.update(importlib.import_module(path.stem).SIGHTS)
    return out


def save_ground(drive, wanted, every):
    t = json.loads(Path(drive).read_text(encoding='utf-8'))['terrain']
    for aid in wanted:
        ring = outline(every[aid].way)
        lo = [min(p[k] for p in ring) - every[aid].reach for k in (0, 1)]
        hi = [max(p[k] for p in ring) + every[aid].reach for k in (0, 1)]
        i, j = (max(0, int((lo[k] - t[('x0', 'z0')[k]]) / t['cell'])) for k in (0, 1))
        cols, rows = (int((hi[k] - lo[k]) / t['cell']) + 2 for k in (0, 1))
        data = {'x0': t['x0'] + i * t['cell'], 'z0': t['z0'] + j * t['cell'], 'step': t['cell'],
                'rows': [[round(v, 2) for v in row[i:i + cols]] for row in t['heights'][j:j + rows]]}
        (HERE / aid).mkdir(exist_ok=True)
        (HERE / aid / 'ground.json').write_text(json.dumps(data, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')


def merge_tones(groups):
    """Stones and bricks with a tint of their own each: near tints of one material become the most used of them."""
    rgb = lambda mat: [int(mat.split('__')[1][k:k + 2], 16) for k in (0, 2, 4)]
    for reach in (6, 9, 12, 16, 20):
        if len(groups) <= MATERIALS:
            return
        kept = []
        for mat in sorted((g for g in groups if '__' in g), key=lambda g: (-len(groups[g]), g)):
            near = [k for k in kept if k.split('__')[0] == mat.split('__')[0]
                    and max(abs(a - b) for a, b in zip(rgb(k), rgb(mat))) <= reach]
            if near:
                groups[min(near, key=lambda k: math.dist(rgb(k), rgb(mat)))] += groups.pop(mat)
            else:
                kept.append(mat)


def make(aid, sight):
    ground = Ground(HERE / aid / 'ground.json')
    full, far = Mesh(True), Mesh(False)
    sight.build(full, ground)
    sight.build(far, ground)
    for mesh in (full, far):
        if 'green_lawn' in mesh.groups:
            mesh.groups[LAWN] = mesh.groups.pop('green_lawn')
    merge_tones(full.groups)
    merge_tones(far.groups)
    held = hold(full)
    points = [p for rows in full.groups.values() for tri in rows for p, _, _ in tri]
    origin = tuple(round((min(p[k] for p in points) + max(p[k] for p in points)) / 2, 1) for k in (0, 2))
    folder = HERE / aid
    blob, digest, triangles = glb(full, f'static/asset/{aid}', origin)
    (folder / 'model.glb').write_bytes(blob)
    light, far_digest, far_triangles = glb(far, f'hero_lod_{aid}', origin)
    (folder / 'model_lod.glb').write_bytes(light)
    meta = {
        'format': 'bell-okhtyrka.asset', 'version': 1, 'id': aid, 'name': sight.name, 'osm': {'type': 'way', 'id': sight.way},
        'placement': {'x': origin[0], 'y': 0.0, 'z': origin[1], 'yaw': 0.0, 'anchor': 'site'},
        'collider': 'none', 'replaces': list(sight.replaces), 'site': 'site.json',
        'budget': {'trianglesMax': 60000, 'bytesMax': 4000000},
        'model': {'file': 'model.glb', 'sha256': digest, 'triangles': triangles},
        'lod': {'file': 'model_lod.glb', 'flat': True, 'trianglesMax': 6000, 'bytesMax': 450000,
                'sha256': far_digest, 'triangles': far_triangles, 'bytes': len(light)},
        'materials': sorted(full.groups), 'source': {'refs': None, 'noRefs': NO_REFS, 'notes': '../notes.md'}}
    # No tree of the generator in the water, on the floors and stairs of a sight.
    clear = [[round(v, 1) for p, _, _ in tri for v in (p[0], p[2])] for mat, rows in full.groups.items()
             if mat.startswith(('water', 'floor_')) for tri in rows if tri[0][1][1] > .5]
    # Nor inside the houses that a sight stands for: without their simple shapes the generator takes the place for a yard.
    for way in (w for w in sight.replaces if 'building' in ways().get(w, {}).get('tags', {})):
        clear += [[round(v, 1) for p in tri for v in p] for tri in triangulate(outline(way))]
    decks = settle(full)
    site = {'clear': clear, **({'bushes': full.bushes} if full.bushes else {}),
            'solids': bear(stout(full.solids, full.decks), full.decks, decks), 'decks': decks,
            **({'carStops': full.stops} if full.stops else {})}
    for name, text in (('site.json', json.dumps(site, separators=(',', ':'))),
                       ('asset.json', json.dumps(meta, ensure_ascii=False, indent=2))):
        (folder / name).write_text(text + '\n', encoding='utf-8', newline='\n')
    over = ' OVER BUDGET' if triangles > 60000 or len(blob) > 4e6 or far_triangles > 6000 or len(light) > 45e4 else ''
    print(f'{aid:24} full {triangles:6} tris {len(blob) / 1024:6.0f} kB  far {far_triangles:5} tris {len(light) / 1024:5.0f} kB'
          f'  solids {len(full.solids)}  decks {len(full.decks)}  {hashlib.sha256(blob).hexdigest()[:8]}'
          f'{f"  slate held {held}" if held else ""}{over}')


if __name__ == '__main__':
    every = sights()
    if sys.argv[1:2] == ['--ground']:
        save_ground(sys.argv[2], sys.argv[3:] or every, every)
    else:
        for name in sys.argv[1:] or every:
            make(name, every[name])
