"""Builds every model of the Old Castle and the casemates of the New: `python build.py [id ...]`.

Writes <id>/model.glb, <id>/model_lod.glb, <id>/site.json (what a walker meets: colliders and decks)
and <id>/asset.json. `ground.json` holds the heights under the New Castle, taken from a built map
with `python build.py --ground drive.json`; everything else comes from plan.py.
"""
import json
import sys
from pathlib import Path

import bastions
import new_castle
import towers
import walls
import yard
from castle_build import make_all

HERE = Path(__file__).resolve().parent
GROUND = HERE / 'ground.json'


def ground(x, z):
    """Height of the hill under the New Castle, bilinear on a saved grid."""
    g = json.loads(GROUND.read_text(encoding='utf-8')) if not hasattr(ground, 'grid') else ground.grid
    ground.grid = g
    fx, fz = (x - g['x0']) / g['step'], (z - g['z0']) / g['step']
    i, j = min(max(int(fx), 0), g['cols'] - 2), min(max(int(fz), 0), len(g['rows']) - 2)
    a, b, r = fx - i, fz - j, g['rows']
    return (r[j][i] * (1 - a) + r[j][i + 1] * a) * (1 - b) + (r[j + 1][i] * (1 - a) + r[j + 1][i + 1] * a) * b


def save_ground(drive):
    t = json.loads(Path(drive).read_text(encoding='utf-8'))['terrain']
    x0, z0, step, cols, count = -1120, 130, 10, 21, 24
    pick = lambda x, z: round(t['heights'][round((z - t['z0']) / t['cell'])][round((x - t['x0']) / t['cell'])], 2)
    rows = [[pick(x0 + step * i, z0 + step * j) for i in range(cols)] for j in range(count)]
    GROUND.write_text(json.dumps({'x0': x0, 'z0': z0, 'step': step, 'cols': cols, 'rows': rows}) + '\n',
                      encoding='utf-8', newline='\n')


HILL = lambda build: lambda m: build(m, ground)
# id: (name, OpenStreetMap way, builder, other ways whose simple shapes it takes the place of)
ASSETS = {
    'castle-tower-new-east': ('Нова Східна (Чорна) вежа', 274743140, bastions.new_east, []),
    'castle-tower-lanckoron': ('Лянцкоронська вежа', 274743138, towers.lanckoron, []),
    'castle-tower-commandant': ('Комендантська вежа', 274743137, towers.commandant, []),
    'castle-tower-rozhanka': ('Рожанка', 274741660, towers.rozhanka, []),
    'castle-tower-water': ('Водяна вежа', 234868863, bastions.water, []),
    'castle-tower-new-west': ('Нова Західна вежа', 274748051, bastions.new_west, []),
    'castle-tower-day': ('Денна вежа', 274748050, bastions.day, []),
    'castle-tower-laska': ('Ляцька вежа', 274745997, towers.laska, []),
    'castle-tower-tenchyn': ('Тенчинська вежа', 274746003, towers.tenchyn, []),
    'castle-tower-kovpak': ('Вежа Ковпак', 274745990, towers.kovpak, []),
    'castle-tower-papal': ('Папська (Кармалюкова) вежа', 274745999, towers.papal, []),
    'castle-turret': ('Мала вежа біля східної казарми', 274743144, towers.turret, []),
    'castle-wall-north': ('Північний мур і тераса', 274743152, walls.north, []),
    'castle-battery': ('Мала Західна вежа й каземати', 274748057, walls.battery, []),
    'castle-wall-west': ('Мур між Денною й Ляцькою вежами', 274748058, walls.west, []),
    'castle-wall-south': ('Південний мур з галереєю', 274748060, walls.south, []),
    'castle-wall-east': ('Східний мур з брамою', 274746016, walls.east, []),
    'castle-outworks': ('Зовнішні мури над дорогою й Карвасарами', 807922777, walls.outworks, []),
    'castle-houses': ('Казарми й господарчі будівлі', 274743141, yard.houses,
                      [274743143, 274743146, 274743147, 274746007, 274746009]),
    'castle-yard-things': ('Криниця, гармати, сцена, каса', 585396827, yard.props, []),
    'castle-grounds': ('Бруківка подвір\'я, бойові ходи, поміст', 193661533, yard.grounds, []),
    'new-castle-casemates': ('Каземати Нового замку', 274737537, HILL(new_castle.casemates), []),
}
ALWAYS_WHOLE = ('castle-grounds',)     # the walker needs these faces in the tile

if __name__ == '__main__':
    if sys.argv[1:2] == ['--ground']:
        save_ground(sys.argv[2])
    else:
        make_all(HERE, ASSETS, sys.argv[1:], ALWAYS_WHOLE)
