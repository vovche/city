"""Grows the whole tree library of the game.

    python atlas.py <work>                  leaf pictures and cells.json (repository content only)
    python barks.py <scans> <work>          bark pictures (needs the CC0 scans)
    python build.py <work> [species ...]    trees: raw levels and their records into <work>/raw
    bun pack.ts <work> <app/public/assets/trees>    the container the game loads

Everything is seeded: two runs give the same bytes.
"""

import json
import os
import sys
from multiprocessing import Pool

import numpy as np

from container import VERTEX, pack_vertices, unpack_vertices
from judge import Atlas
from levels import coarse_levels
from species import SPECIES
from tree import Tree

PROCESSES = 8
# Metres up to which a level is meant to be drawn, for a tree of 13 m; small trees switch sooner.
REACH = (32, 95, 240)
_atlas = None


def reach_of(height):
    k = float(np.clip((height / 13) ** 0.75, 0.32, 1.25))
    return [int(round(r * k)) for r in REACH]


def cards_in_order(tree):
    """Neighbours in the crown lie beside each other in the file: that packs better."""
    middle = np.floor((tree.leaf_middle - tree.leaf_middle.min(0)) / 0.6).astype(int)
    order = np.lexsort((middle[:, 0], middle[:, 2], middle[:, 1]))
    for name in ('cards', 'leaf_area', 'leaf_middle'):
        setattr(tree, name, getattr(tree, name)[order])


def grow(job):
    global _atlas
    folder, s, v = job
    _atlas = _atlas or Atlas(folder)
    name, forms = SPECIES[s]
    spec = forms[v]
    tree = Tree(spec, _atlas.cells, s * 1000 + v)
    cards_in_order(tree)
    near = tree.near()
    reach = reach_of(spec['height'])
    coarse, facts = coarse_levels(tree, near, _atlas, reach)
    stem = os.path.join(folder, 'raw', f'{s:02}-{v}')
    counts = []
    for i, mesh in enumerate((near, *coarse)):
        pack_vertices(mesh).tofile(f'{stem}-{i}.vtx')
        mesh['faces'].astype('<u4').tofile(f'{stem}-{i}.idx')
        for kind, rows in zip(('tubes', 'rings', 'cards'), mesh['records']):
            rows.tofile(f'{stem}-{i}.{kind}')
        counts.append(len(mesh['faces']))
    top = near['place']
    info = {
        'species': s, 'variant': v, 'name': name, 'height': round(float(top[:, 1].max()), 2),
        'crown': round(float(np.percentile(np.hypot(top[:, 0], top[:, 2]), 99)), 2), 'reach': reach,
        'whitewashed': spec['whitewash'] > 0, 'pruned': spec['pruned'], 'triangles': counts, 'match': facts,
        'open': round(float(near['open'][near['kind'] > 0.5].mean()), 2),
    }
    with open(f'{stem}.json', 'w', encoding='utf8') as file:
        json.dump(info, file)
    m = ' | '.join(f"cover {f['cover']} light {f['light']} rgb {f['rgb']} x{f['scale']} t{f['tint']}" for f in facts)
    size = f"{info['height']:5} m crown {info['crown']:4} tris {counts} open {info['open']}"
    print(f'{s:2}.{v} {name:12} {size} {m}', flush=True)


def load_level(folder, s, v, level):
    stem = os.path.join(folder, 'raw', f'{s:02}-{v}-{level}')
    mesh = unpack_vertices(np.fromfile(stem + '.vtx', VERTEX))
    mesh['faces'] = np.fromfile(stem + '.idx', '<u4').reshape(-1, 3).astype(int)
    return mesh


def main():
    folder, wanted = sys.argv[1], [w for w in sys.argv[2:]]
    os.makedirs(os.path.join(folder, 'raw'), exist_ok=True)
    jobs = [
        (folder, s, v) for s, (_, forms) in enumerate(SPECIES) for v in range(len(forms))
        if not wanted or str(s) in wanted or f'{s}.{v}' in wanted
    ]
    with Pool(min(PROCESSES, len(jobs))) as pool:
        for _ in pool.imap_unordered(grow, jobs, 1):
            pass


if __name__ == '__main__':
    main()
