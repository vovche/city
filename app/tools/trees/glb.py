"""One level as a GLB, to look at it in any viewer.

    python glb.py <work> <species.variant.level> <out.glb>
"""

import json
import os
import struct
import sys

import numpy as np

from build import load_level
from judge import tint_of

ARRAY, ELEMENTS, FLOAT, UNSIGNED = 34962, 34963, 5126, 5125  # numbers of the glTF standard


def write_glb(path, mesh, atlas_folder):
    """One level as a GLB: a primitive per picture, shade as vertex colour."""
    leaf = mesh['kind'][mesh['faces'][:, 0]] > 0.5
    layer = mesh['layer'][mesh['faces'][:, 0]].astype(int)
    blob, views, accessors, prims, images, materials = b'', [], [], [], [], []

    def view(data, target=None):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4)
        kind = {'target': target} if target else {}
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), **kind})
        blob += data
        return len(views) - 1

    for is_leaf in (False, True):
        for n in np.unique(layer[leaf == is_leaf]):
            faces = mesh['faces'][(leaf == is_leaf) & (layer == n)]
            used, index = np.unique(faces, return_inverse=True)
            fields = {
                'POSITION': (mesh['place'][used], 'VEC3'), 'NORMAL': (mesh['normal'][used], 'VEC3'),
                'TEXCOORD_0': (mesh['uv'][used], 'VEC2'),
                'COLOR_0': (tint_of(mesh['tint'][used]) * mesh['open'][used][:, None], 'VEC3'),
            }
            attributes = {}
            for name, (data, kind) in fields.items():
                data = np.asarray(data, '<f4')
                bounds = {'min': data.min(0).tolist(), 'max': data.max(0).tolist()} if name == 'POSITION' else {}
                accessors.append({
                    'bufferView': view(data.tobytes(), ARRAY), 'componentType': FLOAT, 'count': len(data),
                    'type': kind, **bounds,
                })
                attributes[name] = len(accessors) - 1
            accessors.append({
                'bufferView': view(index.astype('<u4').tobytes(), ELEMENTS), 'componentType': UNSIGNED,
                'count': index.size, 'type': 'SCALAR',
            })
            name = f"{'leaves' if is_leaf else 'bark'}-{n}"
            with open(os.path.join(atlas_folder, name + '.webp'), 'rb') as file:
                images.append({'bufferView': view(file.read()), 'mimeType': 'image/webp'})
            materials.append({
                'name': name, 'doubleSided': is_leaf, **({'alphaMode': 'MASK', 'alphaCutoff': 0.4} if is_leaf else {}),
                'pbrMetallicRoughness': {
                    'baseColorTexture': {'index': len(images) - 1}, 'metallicFactor': 0, 'roughnessFactor': 0.9,
                },
            })
            prims.append({'attributes': attributes, 'indices': len(accessors) - 1, 'material': len(materials) - 1})
    head = {
        'asset': {'version': '2.0', 'generator': 'app/tools/trees'}, 'extensionsUsed': ['EXT_texture_webp'],
        'scene': 0, 'scenes': [{'nodes': [0]}], 'nodes': [{'mesh': 0}], 'meshes': [{'primitives': prims}],
        'buffers': [{'byteLength': len(blob)}], 'bufferViews': views, 'accessors': accessors, 'images': images,
        'samplers': [{'wrapS': 10497, 'wrapT': 10497}],
        'textures': [{'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': i}}} for i in range(len(images))],
        'materials': materials,
    }
    text = json.dumps(head).encode()
    text += b' ' * (-len(text) % 4)
    blob += b'\0' * (-len(blob) % 4)
    with open(path, 'wb') as file:
        file.write(struct.pack('<4sII', b'glTF', 2, 28 + len(text) + len(blob)))
        file.write(struct.pack('<I4s', len(text), b'JSON') + text + struct.pack('<I4s', len(blob), b'BIN\0') + blob)


if __name__ == '__main__':
    folder, which, out = sys.argv[1:]
    write_glb(out, load_level(folder, *map(int, which.split('.'))), folder)
