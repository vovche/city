"""assets.merge_into with a hero LOD: node naming, UV copy and texture remap.

Plain python (also collectable by pytest):  python3 map/tests/test_assets_lod.py
"""
import json
import struct
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import assets


def write_glb(path, doc, binary):
    js = json.dumps(doc).encode('utf-8')
    js += b' ' * (-len(js) % 4)
    binary = binary + b'\0' * (-len(binary) % 4)
    total = 12 + 8 + len(js) + 8 + len(binary)
    path.write_bytes(struct.pack('<III', 0x46546C67, 2, total)
                     + struct.pack('<II', len(js), 0x4E4F534A) + js
                     + struct.pack('<II', len(binary), 0x004E4942) + binary)


def read_glb(path):
    return assets.read_glb(path.read_bytes())


def pack(fmt, values):
    return b''.join(struct.pack(fmt, *v) for v in values)


def test_lod_merge():
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        world = root / 'world.glb'
        write_glb(world, {
            'asset': {'version': '2.0'}, 'buffers': [{'byteLength': 0}], 'bufferViews': [],
            'accessors': [], 'materials': [{'name': 'concrete'}], 'meshes': [], 'nodes': [],
            'scenes': [{'nodes': []}], 'scene': 0,
        }, b'')
        jpeg = b'\xff\xd8\xff\xe0fake-jpeg-bytes'
        positions = [(0.0, 0.0, 0.0), (2.0, 0.0, 0.0), (0.0, 3.0, 0.0)]
        normals = [(0.0, 0.0, 1.0)] * 3
        uvs = [(0.0, 0.0), (1.0, 0.0), (0.0, 1.0)]
        indices = [0, 1, 2]
        bin_parts = [jpeg]
        offsets = {}
        cursor = len(jpeg)
        for key, payload in (('pos', pack('<3f', positions)), ('nrm', pack('<3f', normals)),
                             ('uv', pack('<2f', uvs)), ('idx', pack('<H', [(i,) for i in indices]))):
            offsets[key] = (cursor, len(payload))
            bin_parts.append(payload)
            cursor += len(payload) + (-len(payload) % 4)
            bin_parts.append(b'\0' * ((-len(payload)) % 4))
        binary = b''.join(bin_parts)
        views = [{'buffer': 0, 'byteOffset': 0, 'byteLength': len(jpeg)}]
        accessors = []
        for key, fmt, typ in (('pos', 5126, 'VEC3'), ('nrm', 5126, 'VEC3'),
                              ('uv', 5126, 'VEC2'), ('idx', 5123, 'SCALAR')):
            off, length = offsets[key]
            views.append({'buffer': 0, 'byteOffset': off, 'byteLength': length})
            count = {'pos': 3, 'nrm': 3, 'uv': 3, 'idx': 3}[key]
            accessors.append({'bufferView': len(views) - 1, 'componentType': fmt,
                              'count': count, 'type': typ})
        lod_path = root / 'model_lod.glb'
        write_glb(lod_path, {
            'asset': {'version': '2.0'}, 'buffers': [{'byteLength': len(binary)}],
            'bufferViews': views, 'accessors': accessors,
            'materials': [{'name': 'panel9_lod_test_hero',
                           'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}}}],
            'meshes': [{'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2},
                                         'indices': 3, 'material': 0}]}],
            'nodes': [{'name': 'panel9_lod', 'mesh': 0}],
            'textures': [{'source': 0, 'sampler': 0, 'name': 'atlas'}],
            'images': [{'name': 'atlas', 'mimeType': 'image/jpeg', 'bufferView': 0}],
            'samplers': [{}], 'scenes': [{'nodes': [0]}], 'scene': 0,
        }, binary)
        record = {'id': 'test-hero', 'model': lod_path,
                  'lod': {'path': lod_path, 'sha256': 'x', 'triangles': 1, 'bytes': 10,
                          'material': 'panel9_lod_test_hero'}}
        placements = [{'id': 'test-hero', 'x': 10.0, 'y': 20.0, 'z': 30.0, 'yaw': 0.0}]
        added = assets.merge_into(world, [record], placements)
        assert added == 1, added
        doc, blob = read_glb(world)
        node_names = [n.get('name') for n in doc['nodes']]
        assert 'hero_lod_test-hero' in node_names, node_names
        mesh = doc['meshes'][-1]
        assert mesh['name'] == 'hero_lod_test-hero', mesh
        prim = mesh['primitives'][0]
        assert 'TEXCOORD_0' in prim['attributes'], prim
        mat = doc['materials'][prim['material']]
        assert mat['name'] == 'panel9_lod_test_hero', mat
        tex = doc['textures'][mat['pbrMetallicRoughness']['baseColorTexture']['index']]
        image = doc['images'][tex['source']]
        assert image['mimeType'] == 'image/jpeg' and 'atlas' in image['name'], image
        bv = doc['bufferViews'][image['bufferView']]
        start = bv.get('byteOffset', 0)
        assert blob[start:start + bv['byteLength']] == jpeg
        # yaw 0 placement moves the first vertex by (+10, +20, +30)
        acc = doc['accessors'][prim['attributes']['POSITION']]
        view = doc['bufferViews'][acc['bufferView']]
        first = struct.unpack_from('<3f', blob, view.get('byteOffset', 0) + acc.get('byteOffset', 0))
        assert first == (10.0, 20.0, 30.0), first


def test_site_anchor_placement():
    record = {'id': 'school-test',
              'placement': {'x': 1290.0, 'z': 925.0, 'yaw': 0.0, 'anchor': 'site'}}
    place = assets.resolve_placement(record, 560.0, 17.2, 900.0, 0.5, -0.5)
    assert place == {'id': 'school-test', 'x': 1290.0, 'y': 17.2, 'z': 925.0, 'yaw': 0.0}, place
    # osm-centroid keeps the old footprint-axis + placement.yaw behaviour.
    record = {'id': 'osm-test',
              'placement': {'x': 0.0, 'z': 0.0, 'yaw': 0.25, 'anchor': 'osm-centroid'}}
    place = assets.resolve_placement(record, 10.0, 3.0, 20.0, 0.0, 1.0)
    assert place['x'] == 10.0 and place['z'] == 20.0 and place['y'] == 3.0, place
    assert abs(place['yaw'] - (1.570796 + 0.25)) < 1e-5, place


if __name__ == '__main__':
    test_lod_merge()
    test_site_anchor_placement()
    print('assets lod merge fixture: passed')
