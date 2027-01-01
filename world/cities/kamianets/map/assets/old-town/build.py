"""Builds every model of the Old Town: `python build.py [id ...]`.

Writes <id>/model.glb, <id>/model_lod.glb, <id>/site.json and <id>/asset.json like
../old-castle/build.py. Two inputs are saved beside this file: `ground.json`, heights of the ground
from a built map (`build.py --ground drive.json`), and `houses.json`, outlines from OpenStreetMap
(`build.py --plan osm.json`).
"""
import json
import sys
from pathlib import Path

import town_kit  # noqa: F401  (finds the kit of the castle and the generator)
from castle_glb import glb
from castle_kit import Mesh
from stout import stout

HERE = Path(__file__).resolve().parent
GROUND = HERE / 'ground.json'
X0, Z0, STEP, COLS, ROWS_ = -520, -420, 5, 145, 178


def ground(x, z):
    g = ground.rows
    fx, fz = (x - X0) / STEP, (z - Z0) / STEP
    if not (0 <= fx <= COLS - 1 and 0 <= fz <= ROWS_ - 1):
        raise ValueError(f'no height at {x:.0f}, {z:.0f}: widen the area of ground.json')
    i, j = min(max(int(fx), 0), COLS - 2), min(max(int(fz), 0), ROWS_ - 2)
    a, b = fx - i, fz - j
    return ((g[j][i] * (1 - a) + g[j][i + 1] * a) * (1 - b) + (g[j + 1][i] * (1 - a) + g[j + 1][i + 1] * a) * b) / 100


def save_ground(drive):
    t = json.loads(Path(drive).read_text(encoding='utf-8'))['terrain']
    at = lambda x, z: round(100 * t['heights'][round((z - t['z0']) / t['cell'])][round((x - t['x0']) / t['cell'])])
    rows = [[at(X0 + STEP * i, Z0 + STEP * j) for i in range(COLS)] for j in range(ROWS_)]
    GROUND.write_text(json.dumps(rows, separators=(',', ':')).replace('],', '],\n') + '\n', encoding='utf-8', newline='\n')


def assets():
    """id: (name, OpenStreetMap way, builder, other ways whose simple shapes it takes the place of)"""
    import administration
    import armenian_well
    import bridge_piers
    import cathedral
    import cleopatra
    import east_ruin
    import houses
    import josaphat
    import ratusha
    import street
    import troitska_street
    import trinity
    from rows import JOINED, ROWS
    out = {
        'town-hall': ('Ратуша', 82591715, ratusha.build, [274387175]),
        'trinitarian-church': ('Тринітарський костел', 170317497, josaphat.build, [800123004]),
        'armenian-well': ('Вірменська криниця', 82591717, armenian_well.build, []),
        'souvenir-stalls': ('Сувенірний ринок', 304697720, street.stalls, []),
        'polskyi-rynok-things': ('Ліхтарі й лави Польського Ринку', 82591709, street.square_things, []),
        'armenian-market-globe': ('Глобус на Вірменському Ринку', 170317489, street.globe, []),
        'novoplanivskyi-piers': ('Новопланівський міст, кам’яні опори', 37669987, bridge_piers.stone, []),
    }
    for aid, name, ways in ROWS:
        out[aid] = (name, ways[0], houses.row(ways), [*ways[1:], *(j for w in ways for j in JOINED.get(w, ()))])
    for part in (cathedral, cleopatra, administration, trinity, troitska_street, east_ruin):
        out.update(part.ASSETS)
    return out


NOT_BUILDINGS = ('armenian-market-globe', 'novoplanivskyi-piers', 'polskyi-rynok-things', 'troitska-things')
NO_REFS = 'Photographs were used for reference only and carry different licences: listed with links in ../notes.md.'


def make(aid, name, way, build, replaces):
    full, far = Mesh(True), Mesh(False)
    build(full, ground)
    build(far, ground)
    points = [p for rows in full.groups.values() for tri in rows for p, _, _ in tri]
    origin = tuple(round((min(p[k] for p in points) + max(p[k] for p in points)) / 2, 1) for k in (0, 2))
    folder = HERE / aid
    folder.mkdir(exist_ok=True)
    blob, digest, triangles = glb(full, f'static/asset/{aid}', origin)
    (folder / 'model.glb').write_bytes(blob)
    light, far_digest, far_triangles = glb(far, f'hero_lod_{aid}', origin)
    (folder / 'model_lod.glb').write_bytes(light)
    meta = {
        'format': 'bell-okhtyrka.asset', 'version': 1, 'id': aid, 'name': name, 'osm': {'type': 'way', 'id': way},
        'placement': {'x': origin[0], 'y': 0.0, 'z': origin[1], 'yaw': 0.0, 'anchor': 'site'},
        'collider': 'none', 'replaces': [] if aid in NOT_BUILDINGS else [way, *replaces], 'site': 'site.json',
        'budget': {'trianglesMax': 60000, 'bytesMax': 4000000},
        'model': {'file': 'model.glb', 'sha256': digest, 'triangles': triangles},
        'lod': {'file': 'model_lod.glb', 'flat': True, 'trianglesMax': 6000, 'bytesMax': 450000,
                'sha256': far_digest, 'triangles': far_triangles, 'bytes': len(light)},
        'materials': sorted(full.groups), 'source': {'refs': None, 'noRefs': NO_REFS, 'notes': '../notes.md'}}
    (folder / 'site.json').write_text(json.dumps({'solids': stout(full.solids), 'decks': full.decks}, separators=(',', ':'))
                                      + '\n', encoding='utf-8', newline='\n')
    (folder / 'asset.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8', newline='\n')
    print(f'{aid:24} full {triangles:6} tris {len(blob) / 1024:6.0f} kB  far {far_triangles:5} tris {len(light) / 1024:5.0f} kB'
          f'  solids {len(full.solids)}')
    return len(blob), triangles, len(light), far_triangles


if __name__ == '__main__':
    if sys.argv[1:2] == ['--ground']:
        save_ground(sys.argv[2])
    elif sys.argv[1:2] == ['--plan']:
        import houses
        houses.save_plan(sys.argv[2], HERE / 'houses.json')
    else:
        ground.rows = json.loads(GROUND.read_text(encoding='utf-8'))
        every = assets()
        sizes = [make(aid, *every[aid]) for aid in sys.argv[1:] or every]
        print('all', [sum(s[k] for s in sizes) for k in range(4)])
