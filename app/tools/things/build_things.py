"""Builds public/assets/things: things.glb with every thing near (`<name>`) and far (`<name>_far`), and things.json.

    python app/tools/things/build_things.py [--kit map/assets/kit] [--no-shade] [--only name,...] [--single DIR]

Needs numpy and the landmark kit. Same input, same bytes. Files are glTF with KHR_mesh_quantization.
"""
import argparse
import json
import struct
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
parser = argparse.ArgumentParser()
parser.add_argument('--kit', type=Path, default=ROOT / 'map/assets/kit', help='folder of the landmark kit')
parser.add_argument('--no-shade', action='store_true')
parser.add_argument('--only', default='', help='only these things, separated by commas')
parser.add_argument('--single', type=Path, help='write a file per model there instead of the library')
args = parser.parse_args()
sys.path[:0] = [str(args.kit.resolve().parent), str(args.kit.resolve()), str(HERE)]

import numpy as np  # noqa: E402
from mesh import linear  # noqa: E402
from catalog import CATALOG  # noqa: E402
from thing_kit import Thing, fine_shade  # noqa: E402

OUT = ROOT / 'app/public/assets/things'


# Bytes from one corner to the next in the columns place, normal, texture place, shade; the last one holds indices.
STRIDES = (8, 4, 8, 4, 0)


class Library:
    """A GLB with many nodes that share their materials."""

    def __init__(self):
        self.columns, self.accessors = [bytearray() for _ in STRIDES], []
        self.nodes, self.meshes, self.materials = [], [], {}

    def _add(self, column, data, component, count, kind, **extra):
        """Appends to one of the five columns of the file; every column is one buffer view."""
        store = self.columns[column]
        store.extend(b'\0' * (-len(store) % 4))
        self.accessors.append({'bufferView': column, 'byteOffset': len(store), 'componentType': component, 'count': count, 'type': kind, **extra})
        store.extend(data)
        return len(self.accessors) - 1

    def add(self, name, groups, light):
        """All materials of a node share its corners: fewer accessors, a shorter file."""
        reach = max(abs(c) for rows in groups.values() for row in rows for p in row[0] for c in p)
        corners, index, r = {}, {}, 0
        for material, rows in groups.items():
            index[material] = []
            for tri, uvs, normals in rows:
                for c in range(3):
                    shade = 255 if light is None else int(round(float(light[r][c]) * 255))
                    place = [int(round(v / reach * 32767)) for v in tri[c]]
                    length = max(1e-9, sum(v * v for v in normals[c]) ** .5)
                    normal = [int(round(v / length * 127)) for v in normals[c]]
                    key = struct.pack('<4h4b2f4B', *place, 0, *normal, 0, *(round(v, 3) + 0.0 for v in uvs[c]), shade, shade, shade, 255)
                    # Corners of two materials stay apart: the game gives every corner one look.
                    index[material].append(corners.setdefault((material, key), len(corners)))
                r += 1
        raw = np.frombuffer(b''.join(key for _, key in corners), dtype=np.uint8).reshape(-1, 24)
        place = raw[:, :6].copy().view('<i2')
        attributes = {
            'POSITION': self._add(0, raw[:, :8].tobytes(), 5122, len(raw), 'VEC3', normalized=True,
                                  min=[int(v) for v in place.min(0)], max=[int(v) for v in place.max(0)]),
            'NORMAL': self._add(1, raw[:, 8:12].tobytes(), 5120, len(raw), 'VEC3', normalized=True),
            'TEXCOORD_0': self._add(2, raw[:, 12:20].tobytes(), 5126, len(raw), 'VEC2'),
            'COLOR_0': self._add(3, raw[:, 20:].tobytes(), 5121, len(raw), 'VEC3', normalized=True)}
        primitives = [{'attributes': attributes, 'indices': self._add(4, np.array(rows, dtype='<u2').tobytes(), 5123, len(rows), 'SCALAR'), 'mode': 4,
                       'material': self.materials.setdefault(material, len(self.materials))} for material, rows in sorted(index.items())]
        self.meshes.append({'name': name, 'primitives': primitives})
        self.nodes.append({'name': name, 'mesh': len(self.meshes) - 1, 'scale': [reach] * 3})

    def bytes(self):
        materials = []
        for name in self.materials:
            colour, rough, metal = linear(name)
            materials.append({'name': name, 'pbrMetallicRoughness': {'baseColorFactor': [*colour, 1.0], 'metallicFactor': metal, 'roughnessFactor': rough}})
        binary, views = bytearray(), []
        for stride, column in zip(STRIDES, self.columns):
            views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(column), 'target': 34962 if stride else 34963,
                          **({'byteStride': stride} if stride else {})})
            binary.extend(column + b'\0' * (-len(column) % 4))
        doc = {'asset': {'version': '2.0', 'generator': 'app/tools/things'}, 'extensionsUsed': ['KHR_mesh_quantization'],
               'extensionsRequired': ['KHR_mesh_quantization'], 'scene': 0, 'scenes': [{'nodes': list(range(len(self.nodes)))}],
               'nodes': self.nodes, 'meshes': self.meshes, 'materials': materials, 'accessors': self.accessors,
               'bufferViews': views, 'buffers': [{'byteLength': len(binary)}]}
        text = json.dumps(doc, separators=(',', ':')).encode()
        text += b' ' * (-len(text) % 4)
        return (struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(binary)) + struct.pack('<II', len(text), 0x4E4F534A) + text
                + struct.pack('<II', len(binary), 0x004E4942) + bytes(binary))


def size_of(groups):
    points = np.array([p for rows in groups.values() for row in rows for p in row[0]])
    low, high = points.min(0), points.max(0)
    return [[round(float(v), 2) for v in low], [round(float(v), 2) for v in high]]


def main():
    wanted = set(filter(None, args.only.split(',')))
    library, listed, total = Library(), {}, [0, 0]
    for name, entry in CATALOG.items():
        if wanted and name not in wanted:
            continue
        counts = []
        for far in (False, True):
            thing = Thing(not far)
            entry['build'](thing)
            light = None if args.no_shade else fine_shade(thing.groups)
            node = name + ('_far' if far else '')
            if args.single:
                alone = Library()
                alone.add(node, thing.groups, light)
                args.single.mkdir(parents=True, exist_ok=True)
                (args.single / f'{node}.glb').write_bytes(alone.bytes())
            library.add(node, thing.groups, light)
            counts.append(thing.triangles())
            total[far] += thing.triangles()
            if not far:
                box = size_of(thing.groups)
                paints = entry.get('paints')
                if paints and paints[0] not in thing.groups:
                    raise SystemExit(f'{name}: no part is painted {paints[0]}')
            elif paints and paints[0] not in thing.groups:
                raise SystemExit(f'{name}_far: no part is painted {paints[0]}')
        listed[name] = {'triangles': counts, 'box': box, 'feel': entry['feel'], **({'solid': entry['solid']} if entry['solid'] else {}),
                        **({'paint': paints[0], 'paints': [p.split('__')[1] if '__' in p else p.lstrip('#') for p in paints]} if paints else {})}
        print(f'{name:16} {counts[0]:5} {counts[1]:4}  {box}')
    blob = library.bytes()
    print(len(listed), 'things', total, 'triangles', len(library.materials), 'materials', len(blob), 'bytes')
    if args.single or wanted:
        return
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'things.glb').write_bytes(blob)
    text = json.dumps({'version': 1, 'things': listed}, separators=(',', ':')).replace('},"', '},\n"') + '\n'
    (OUT / 'things.json').write_text(text, encoding='utf-8', newline='\n')


main()
