"""Small geometry fixtures, including a round trip through the actual near/far tiler."""
import json
import math
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import assets
import nb3_sites
from test_assets_lod import read_glb, write_glb


def test_house_selection_and_pose():
    inputs = dict(kind={'name': 'silicate-trim', 'roof': 'hip'}, roof='roof_metal_red',
                  standard=True, edited=False, dormer=False, veranda=False, sample=.4)
    def tag(**changes):
        return nb3_sites.house_tag(-12.34, 1.2, 56, (-1, 0), **(inputs | changes))
    assert tag() == 'static/okhtyrka/nb3/house/-1234/120/5600/-15708'
    assert tag(roof='roof_metal_brown') == tag()
    assert not tag(kind={'name': 'red-brick', 'roof': 'hip'})
    assert not tag(kind={'name': 'silicate-trim', 'roof': 'gable'})
    assert not tag(standard=False)
    assert not tag(edited=True)
    assert not tag(dormer=True)
    assert not tag(veranda=True)
    assert not tag(roof='roof_metal_blue')
    assert not tag(sample=.9)


def test_partition_keeps_uv_and_triangle_pairs():
    ranges = {}
    groups = {'wall': [0]}
    for name in ('a', 'b'):
        before = {key: len(value) for key, value in groups.items()}
        groups['wall'].extend([1, 2])
        groups.setdefault('cap', []).append(3)
        nb3_sites.record(ranges, name, groups, before)
        groups['wall'].append(4)
    pieces = list(nb3_sites.partition([
        dict(material='wall', triangles=groups['wall'], uvs=list(range(7))),
        dict(material='cap', triangles=groups['cap']),
    ], ranges))
    assert [(p['material'], p.get('site'), p['triangles'], p.get('uvs')) for p in pieces] == [
        ('wall', None, [0, 4, 4], [0, 3, 6]), ('wall', 'a', [1, 2], [1, 2]),
        ('wall', 'b', [1, 2], [4, 5]), ('cap', 'a', [3], None), ('cap', 'b', [3], None)]


def test_station_and_tile_isolation(tmp_path):
    world = tmp_path / 'world.glb'
    write_glb(world, {
        'asset': {'version': '2.0'}, 'buffers': [{'byteLength': 0}], 'bufferViews': [],
        'accessors': [], 'materials': [], 'meshes': [], 'nodes': [],
        'scenes': [{'nodes': []}], 'scene': 0,
    }, b'')
    station = next((HERE.parent / 'assets').glob('**/railway-station/model.glb'))
    record = {'id': 'railway-station', 'model': station}
    place = {'id': record['id'], 'x': 300, 'y': -2, 'z': 400, 'yaw': math.pi / 2}
    assets.merge_into(world, [record], [place])
    doc, blob = read_glb(world)
    node = doc['nodes'][0]
    assert node['name'] == 'static/asset/railway-station'
    site = 'static/okhtyrka/nb3/station/30000/-200/40000/-15708'
    assert node['extras']['nb3Site'] == site
    # Shared materials, same tile. A second valid site must keep its own batch.
    house = site.replace('station', 'house')
    # A second part of the same house over the tile line invalidates both parts.
    crossing = house.replace('30000', '30001')
    for i, tag in enumerate((house, 'malformed', None, crossing)):
        doc['nodes'].append(dict(node, name=f'static/okhtyrka/other{i}', extras={'nb3Site': tag}))
        doc['scenes'][0]['nodes'].append(len(doc['nodes']) - 1)
    write_glb(world, doc, blob)
    moved = dict(place, id='roof', x=-300)
    assets.merge_into(world, [dict(record, id='roof')], [moved])
    doc, blob = read_glb(world)
    doc['nodes'][-1]['extras'] = {'nb3Site': crossing}
    write_glb(world, doc, blob)
    (tmp_path / 'world.json').write_text(json.dumps({
        'bounds': {'min': [-4600, -10, -4600], 'max': [4600, 30, 4600]},
        'spawn': {'x': 300, 'z': 400}}))
    subprocess.run(['node', HERE / 'tile_world.mjs', '--input', world, '--out', tmp_path,
                    '--budget', 'off', '--only', '5_5', '--far'], check=True)
    near, _ = read_glb(tmp_path / 'okhtyrka-5_5.glb')
    far, _ = read_glb(tmp_path / 'okhtyrka-5_5-far.glb')
    names = [n['name'] for n in near['nodes']]
    assert set(names) == {site, house, 'static/okhtyrka/other1'}
    assert names.count(site) == names.count(house) == len(near['materials'])
    assert all('/nb3/' not in n['name'] for n in far['nodes'])
    assert len(far['nodes']) <= len(near['materials'])
