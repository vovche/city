"""Writes a mesh of castle_kit.py as a GLB file."""
import hashlib
import json
import struct

from far_metal import keep_metal


def linear(hex_colour):
    out = []
    for k in (0, 2, 4):
        v = int(hex_colour[k:k + 2], 16) / 255
        out.append(round(v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4, 5))
    return out


def shown(material, laid, walked=True):
    """`far_`: a model without coordinates of its own, its stones follow the map.
    Lawn and water of the map follow it already and keep their names. A floor keeps its name where it is
    `walked`: the game stands people on every `floor_`, and the coarse steps of a far model lie too high."""
    bare = laid or material.startswith(('plain', 'gold', 'metal', 'far_', 'window', 'green', 'water')) or (
        walked and material.startswith('floor_'))
    return material if bare else f'far_{material}'


def glb(mesh, name, origin, in_tile=False):
    """glTF 2.0: one node at `origin` (x, z), one primitive per material, shared vertices. `in_tile`: the
    model is melted into its map tile, which keeps no texture coordinates."""
    binary, views, accessors, primitives, materials = bytearray(), [], [], [], []
    laid = mesh.full and not in_tile
    groups = mesh.groups if mesh.full else keep_metal(mesh.groups)

    def add(data, target, component, count, kind, **extra):
        views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data), 'target': target})
        binary.extend(data)
        binary.extend(b'\0' * (-len(binary) % 4))
        accessors.append({'bufferView': len(views) - 1, 'componentType': component, 'count': count,
                          'type': kind, **extra})
        return len(accessors) - 1
    for material, rows in sorted(groups.items()):
        index, order, places = {}, [], []
        for tri in rows:
            for (x, y, z), n, uv in tri:
                key = (round(x - origin[0], 3), round(y, 3), round(z - origin[1], 3),
                       *(round(k, 3) for k in n), *(round(k, 3) for k in uv))
                places.append(index.setdefault(key, len(index)))
                if len(index) > len(order):
                    order.append(key)
        columns = [[k[i] for k in order] for i in range(3)]
        attributes = {
            'POSITION': add(b''.join(struct.pack('<3f', *k[:3]) for k in order), 34962, 5126, len(order), 'VEC3',
                            min=[min(c) for c in columns], max=[max(c) for c in columns]),
            'NORMAL': add(b''.join(struct.pack('<3f', *k[3:6]) for k in order), 34962, 5126, len(order), 'VEC3')}
        if laid:
            attributes['TEXCOORD_0'] = add(b''.join(struct.pack('<2f', *k[6:]) for k in order), 34962, 5126,
                                           len(order), 'VEC2')
        wide = len(order) > 65535
        indices = add(struct.pack(f"<{len(places)}{'I' if wide else 'H'}", *places), 34963,
                      5125 if wide else 5123, len(places), 'SCALAR')
        colour = linear(material.split('__')[1]) if '__' in material else [0.3, 0.3, 0.28]
        materials.append({'name': shown(material, laid, mesh.full), 'pbrMetallicRoughness': {
            'baseColorFactor': [*colour, 1.0], 'metallicFactor': 0.0, 'roughnessFactor': 0.9}})
        primitives.append({'attributes': attributes, 'indices': indices, 'material': len(materials) - 1, 'mode': 4})
    doc = {'asset': {'version': '2.0', 'generator': 'old-castle/castle_kit.py'}, 'scene': 0,
           'scenes': [{'nodes': [0]}], 'nodes': [{'name': name, 'mesh': 0}],
           'meshes': [{'name': name, 'primitives': primitives}], 'materials': materials,
           'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(binary)}]}
    js = json.dumps(doc, separators=(',', ':'), sort_keys=True).encode()
    js += b' ' * (-len(js) % 4)
    blob = (struct.pack('<III', 0x46546C67, 2, 28 + len(js) + len(binary)) + struct.pack('<II', len(js), 0x4E4F534A)
            + js + struct.pack('<II', len(binary), 0x004E4942) + bytes(binary))
    return blob, hashlib.sha256(blob).hexdigest(), sum(len(rows) for rows in mesh.groups.values())
