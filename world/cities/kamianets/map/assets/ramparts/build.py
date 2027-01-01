"""Builds the ramparts of Kamianets: `python build.py [id ...]`.

`python build.py --ground drive.json` first, whenever the terrain has changed: the walls stand on the
heights of a built map, kept in ground.json. Shares the kit of ../old-castle.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'old-castle'), str(HERE.parent / 'sights')]

import bastions_town as town
import bridge_iron
import new_castle_walls as new
import town_walls as old
from castle_build import make_all
from drape import drape
from rampart_kit import GRASS

GROUND, GROUND_LEDGE = HERE / 'ground.json', HERE / 'ledge.json'
# x, z, columns and rows of the windows whose heights are kept.
WINDOWS = {'new': (-1130, 95, 54, 56), 'arm': (-520, 190, 57, 53), 'turk': (-80, -445, 21, 20), 'niches': (-290, -345, 15, 17),
           'ruska': (-435, 380, 41, 36), 'south': (-270, 505, 55, 50), 'inner': (-155, 395, 36, 34), 'bridge': (-685, 310, 40, 13), 'rock': (-245, -550, 11, 12)}
LEDGE = {'ledge': (-715, 335, 9, 7)}           # the castle end of the bridge


def save_ground(drive):
    t = json.loads(Path(drive).read_text(encoding='utf-8'))['terrain']
    for path, windows in ((GROUND, WINDOWS), (GROUND_LEDGE, LEDGE)):
        out = {}
        for name, (x0, z0, cols, rows) in windows.items():
            i, j = round((x0 - t['x0']) / t['cell']), round((z0 - t['z0']) / t['cell'])
            out[name] = {'x0': t['x0'] + i * t['cell'], 'z0': t['z0'] + j * t['cell'], 'step': t['cell'],
                         'rows': [[round(v, 2) for v in t['heights'][j + r][i:i + cols]] for r in range(rows)]}
        path.write_text(json.dumps(out, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
    bridge_iron.save(drive)


def ground(x, z):
    """Height of the terrain, bilinear, from the first window that holds the point."""
    if not hasattr(ground, 'grids'):
        ground.grids = [g for path in (GROUND, GROUND_LEDGE)
                        for g in json.loads(path.read_text(encoding='utf-8')).values()]
    for g in ground.grids:
        fx, fz, r = (x - g['x0']) / g['step'], (z - g['z0']) / g['step'], g['rows']
        i, j = int(fx), int(fz)
        if fx >= 0 and fz >= 0 and i < len(r[0]) - 1 and j < len(r) - 1:
            a, b = fx - i, fz - j
            return ((r[j][i] * (1 - a) + r[j][i + 1] * a) * (1 - b)
                    + (r[j + 1][i] * (1 - a) + r[j + 1][i + 1] * a) * b)
    raise ValueError(f'no heights kept for {x:.0f}, {z:.0f}')


def stone(*parts):
    """The masonry of these builders; their grass goes into the model that stays in the tile."""
    def build(m):
        for part in parts:
            part(m, ground)
        m.groups.pop(GRASS, None)
        m.decks.clear()
    return build


def turf(m):
    kept = {}
    for _, _, _, parts in PARTS.values():
        for part in parts:
            part(m, ground)
    kept = m.groups.get(GRASS, [])
    m.groups.clear()
    m.solids.clear()
    m.groups[GRASS] = kept
    m.decks[:] = drape(m)


# id: (name, OpenStreetMap way, other ways it takes the place of, builders)
PARTS = {
    'new-castle-scarps': ('Бастіони Нового замку', 274547743, [], (new.outer,)),
    'new-castle-court': ('Мури подвір\'я Нового замку', 274547747, [], (new.court,)),
    'new-castle-ditches': ('Контрескарпи Нового замку', 274547742, [], (new.counterscarps,)),
    'armenian-bastion': ('Вірменський бастіон', 274557693, [], (town.armenian,)),
    'armenian-street-wall': ('Мур над Замковою вулицею', 274572866, [], (town.armenian_street,)),
    'lower-town-gate': ('Міські ворота й нижня батарея', 234868860, [], (town.lower_gate,)),
    'castle-road-walls': ('Мури вздовж дороги до замку', 807922776, [], (town.road_walls,)),
    'turkish-bastion': ('Турецький бастіон', 274535779, [800123665], (town.turkish,)),
    'polish-gate-wall': ('Мур з нішами біля Польської брами', 274749770, [], (town.niches,)),
    'hlover-walls': ('Мури над Руською брамою', 274565519, [], (old.hlover,)),
    'south-town-walls': ('Південні мури Старого міста', 274565526, [], (old.southern,)),
    'inner-town-walls': ('Мури за монастирями', 274565518, [], (old.inner,)),
    'north-town-walls': ('Мури над каньйоном', 274562449, [], (old.northern,)),
    'castle-bridge-ends': ('Краї Замкового мосту й скелі під ним', 274741661, [], (old.bridge_ends,)),
    # Not the id of the bridge itself: a model takes the place of its way.
    'castle-bridge-iron': ('Перила, відбійник і парапети Замкового мосту', 274557694, [], (bridge_iron.ironwork,)),
}
ASSETS = {aid: (name, way, stone(*parts), replaces) for aid, (name, way, replaces, parts) in PARTS.items()}
ASSETS['rampart-turf'] = ('Дерен на валах', 274547744, turf, [])

if __name__ == '__main__':
    if sys.argv[1:2] == ['--ground']:
        save_ground(sys.argv[2])
    else:
        make_all(HERE, ASSETS, sys.argv[1:], ('rampart-turf',))
