"""Extract plans, sample terrain or write school models."""
import json
import math
import sys
from pathlib import Path

sys.dont_write_bytecode = True
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / 'old-castle'))

from castle_glb import glb
from castle_kit import Mesh, area2, lerp
from schools import SCHOOLS, SUSPENDED
from school_roofs import inside


def read(path):
    return json.loads(Path(path).read_text(encoding='utf-8'))


def save(name, data):
    lines = [json.dumps(k) + ':' + json.dumps(v, separators=(',', ':')) for k, v in data.items()]
    (HERE / name).write_text('{\n' + ',\n'.join(lines) + '\n}\n', encoding='utf-8', newline='\n')


def plan(path):
    elements = {(e['type'], e['id']): e for e in read(path)['elements']}
    scale = 111320 * math.cos(math.radians(48.6765))
    plans = {}
    for key, entry in SCHOOLS.items():
        element = elements[tuple(entry['osm'])]
        rings = []
        for member in element.get('members', [element]):
            ring = [[round((p['lon'] - 26.57424) * scale, 4), round((48.6765 - p['lat']) * 110574, 4)]
                    for p in member['geometry']]
            if ring[-1] == ring[0]:
                ring.pop()
            rings.append(ring)
        rings.sort(key=lambda r: -abs(area2(r)))
        for i, ring in enumerate(rings):
            if i and not inside(ring[0], rings[:1]):
                raise ValueError(f'{key}: expected one exterior with courtyards')
            if (area2(ring) > 0) == (i == 0):
                ring[1:] = ring[:0:-1]
        plans[key] = rings
    save('plan.json', plans)


def edges(rings):
    return [(a, b) for r in rings for a, b in zip(r, r[1:] + r[:1])]


def ground(path):
    t = read(path)['terrain']
    grid = t['heights']

    def height(x, z):
        u, v = (x - t['x0']) / t['cell'], (z - t['z0']) / t['cell']
        i, j = math.floor(u), math.floor(v)
        if not (0 <= i < len(grid[0]) - 1 and 0 <= j < len(grid) - 1):
            raise ValueError((x, z))
        u, v = u - i, v - j
        h = (1 - max(u, v)) * grid[j][i] + min(u, v) * grid[j + 1][i + 1]
        return round(h + abs(u - v) * (grid[j][i + 1] if u >= v else grid[j + 1][i]), 4)

    data = {}
    for key, rings in read(HERE / 'plan.json').items():
        rows = []
        for a, b in edges(rings):
            length = math.dist(a, b)
            rows.append([height(*lerp(a, b, d / length)) for d in range(0, math.ceil(length), 2)])
        data[key] = rows
    save('ground.json', data)


def inputs(key):
    rings = read(HERE / 'plan.json')[key]
    rows = read(HERE / 'ground.json')[key]
    base = min(row[0] for row in rows)
    foot = min(2.2, max(map(max, rows)) - base + .15)
    if 'floor' in SCHOOLS[key]['spec']:  # metres over the sea, for houses that share a floor
        foot = SCHOOLS[key]['spec']['floor'] - base
    samples = []
    for (a, b), row in zip(edges(rings), rows, strict=True):
        samples.extend((lerp(a, b, 2 * i / math.dist(a, b)), h - base) for i, h in enumerate(row))
    spec = dict(SCHOOLS[key]['spec'], ground=lambda p: min(samples, key=lambda pair: math.dist(pair[0], p))[1])
    origin = [round((min(c) + max(c)) / 2, 2) for c in zip(*rings[0])]
    return rings, spec, foot, origin


def make(key):
    from school_kit import school
    rings, spec, foot, origin = inputs(key)
    entry = SCHOOLS[key]
    folder = HERE / key
    folder.mkdir(exist_ok=True)
    meta = dict(format='bell-okhtyrka.asset', version=1, id=key, name=entry['name'],
                osm=dict(zip(('type', 'id'), entry['osm'])),
                placement=dict(x=origin[0], z=origin[1], yaw=0, anchor='site'), collider='osm-mrr',
                budget=dict(trianglesMax=25000, bytesMax=4000000),
                source=dict(refs=None, noRefs=('Shape after open photographs listed in the notes; none is bundled.' if entry['seen']
                                    else 'OSM footprint and a typical school: no open photograph was found.'),
                            notes='../notes.md'))
    if key in SUSPENDED:
        meta['suspended'] = True
    if len(rings) > 1:  # a closed yard: the house itself is what stops people and cars
        meta['outerRingOnly'] = True
    for full, field, filename, prefix in [(True, 'model', 'model.glb', 'static/asset/'),
                                           (False, 'lod', 'model_lod.glb', 'hero_lod_')]:
        mesh = Mesh(full)
        top = school(mesh, rings, spec, foot)
        blob, digest, count = glb(mesh, prefix + key, origin)
        meta[field] = dict(file=filename, sha256=digest, triangles=count)
        if full:
            meta.update(materials=sorted(mesh.groups), drive=dict(top=round(top, 4)))
        else:
            meta[field].update(flat=True, trianglesMax=1500, bytesMax=450000, bytes=len(blob))
        (folder / filename).write_bytes(blob)
    (folder / 'asset.json').write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n',
                                       encoding='utf-8', newline='\n')
    print(key, meta['model']['triangles'], meta['lod']['triangles'])


if __name__ == '__main__':
    args = sys.argv[1:]
    if args[:1] == ['--plan']:
        plan(args[1])
    elif args[:1] == ['--ground']:
        ground(args[1])
    else:
        for key in args or SCHOOLS:
            make(key)
