"""UV0 for untextured asset primitives that take a textured world material."""
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import assets
from test_assets_lod import read_glb, write_glb


def read(doc, blob, index, fmt):
    acc = doc['accessors'][index]
    start = doc['bufferViews'][acc['bufferView']].get('byteOffset', 0)
    return list(struct.iter_unpack(fmt, blob[start:start + acc['count'] * struct.calcsize(fmt)]))


def merge(tmp_path, texture=True, uvs=None):
    positions = [(0, 0, 0), (2.4, 0, 0), (0, 0, 4.8)]
    streams = [('<3f', positions, 'VEC3'), ('<3f', [(0, 1, 0)] * 3, 'VEC3'), ('<I', [(0,), (2,), (1,)], 'SCALAR')]
    if uvs:
        streams.append(('<2f', uvs, 'VEC2'))
    doc = {'asset': {'version': '2.0'}, 'bufferViews': [], 'accessors': [],
           'materials': [{'name': 'path'}]}
    blob = b''
    for fmt, data, kind in streams:
        payload = b''.join(struct.pack(fmt, *v) for v in data)
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(payload)})
        doc['accessors'].append({'bufferView': len(doc['accessors']), 'type': kind, 'count': 3,
                                 'componentType': 5125 if fmt == '<I' else 5126})
        blob += payload
    attrs = {'POSITION': 0, 'NORMAL': 1, **({'TEXCOORD_0': 3} if uvs else {})}
    doc['meshes'] = [{'primitives': [{'attributes': attrs, 'indices': 2, 'material': 0}]}]
    doc['buffers'] = [{'byteLength': len(blob)}]
    write_glb(tmp_path / 'model.glb', doc, blob)
    material = {'name': 'path'}
    if texture:
        material['pbrMetallicRoughness'] = {'baseColorTexture': {'index': 0}}
    world = tmp_path / 'world.glb'
    write_glb(world, {'asset': {'version': '2.0'}, 'buffers': [{'byteLength': 0}], 'bufferViews': [],
                      'accessors': [], 'materials': [material], 'scenes': [{'nodes': []}]}, b'')
    assets.merge_into(world, [{'id': 'a', 'model': tmp_path / 'model.glb'}],
                      [{'id': 'a', 'x': 12, 'y': 1, 'z': -24, 'yaw': 0}])
    out, data = read_glb(world)
    index = out['meshes'][0]['primitives'][0]['attributes'].get('TEXCOORD_0')
    return None if index is None else read(out, data, index, '<2f')


def test_world_metre_uvs_in_exported_orientation(tmp_path):
    # build_data: (x, z) / 2.4; Blender's glTF export stores v as 1 - v.
    got = merge(tmp_path)
    assert got is not None
    for actual, expected in zip(got, [(5, 11), (6, 11), (5, 9)]):
        assert all(abs(a - e) < 1e-5 for a, e in zip(actual, expected))


def test_source_uvs_win(tmp_path):
    uvs = [(0, 0), (0.5, 0), (0, 0.25)]
    assert merge(tmp_path, uvs=uvs) == uvs


def test_untextured_world_material_stays_without_uvs(tmp_path):
    assert merge(tmp_path, texture=False) is None


def test_hospital_bed_has_horizontal_area_for_world_uvs():
    import runpy
    recipe = HERE.parent / 'assets/civic/crl-hospital/build.py'
    path = runpy.run_path(str(recipe))['model']()['path']
    assert len(path) == 2
    for a, b, c in path:
        assert a[1] == b[1] == c[1] == 0.22
        twice_area = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
        assert abs(twice_area - 4.8 * 2.0) < 1e-4
