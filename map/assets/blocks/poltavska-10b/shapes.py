"""Quads, boxes and the GLB writer of the block. Standard library only.

A `Mesh` collects quads per material. A material is a kit name `<surface>__<rrggbb>` (the pages of
the town paint it with the scanned surface in that colour) or `window_glass` (panes of the tile).
"""
import json
import math
import struct


def _linear(byte):
    v = byte / 255
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


class Mesh:
    def __init__(self):
        self.groups = {}

    def quad(self, material, a, b, c, d, normal):
        """Four corners around the face, wound so that the front looks along `normal`."""
        u = [b[i] - a[i] for i in range(3)]
        v = [c[i] - a[i] for i in range(3)]
        cross = (u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0])
        if sum(cross[i] * normal[i] for i in range(3)) < 0:
            a, b, c, d = a, d, c, b
        length = math.sqrt(sum(n * n for n in normal))
        unit = tuple(n / length for n in normal)
        points, normals, indices = self.groups.setdefault(material, ([], [], []))
        first = len(points)
        points.extend((a, b, c, d))
        normals.extend((unit,) * 4)
        indices.extend((first, first + 1, first + 2, first, first + 2, first + 3))

    def box(self, material, x0, x1, y0, y1, z0, z1, faces='xXyYzZ'):
        """Axis box; `faces` names the drawn sides (small letter = the low side of the axis)."""
        for face in faces:
            axis = 'xyz'.index(face.lower())
            normal = [0, 0, 0]
            normal[axis] = 1 if face.isupper() else -1
            at = ((x0, x1), (y0, y1), (z0, z1))
            fixed = at[axis][1 if face.isupper() else 0]
            i, j = [k for k in range(3) if k != axis]
            corners = []
            for a, b in ((0, 0), (1, 0), (1, 1), (0, 1)):
                p = [0, 0, 0]
                p[axis], p[i], p[j] = fixed, at[i][a], at[j][b]
                corners.append(tuple(p))
            self.quad(material, *corners, normal)

    def triangles(self):
        return sum(len(g[2]) // 3 for g in self.groups.values())


class Face:
    """A wall seen from outside: `s` metres to the right from its left end, `o` metres outwards."""

    def __init__(self, mesh, origin, right, out):
        self.mesh, self.origin, self.right, self.out = mesh, origin, right, out

    def at(self, s, y, o=0.0):
        return (self.origin[0] + self.right[0] * s + self.out[0] * o, y,
                self.origin[1] + self.right[1] * s + self.out[1] * o)

    def rect(self, material, s0, s1, y0, y1, o=0.0):
        self.mesh.quad(material, self.at(s0, y0, o), self.at(s1, y0, o), self.at(s1, y1, o),
                       self.at(s0, y1, o), (self.out[0], 0, self.out[1]))

    def side(self, material, s, y0, y1, o0, o1, facing):
        """A face across the wall at `s`; `facing` -1 looks left, +1 looks right."""
        self.mesh.quad(material, self.at(s, y0, o0), self.at(s, y0, o1), self.at(s, y1, o1),
                       self.at(s, y1, o0), (self.right[0] * facing, 0, self.right[1] * facing))

    def flat(self, material, s0, s1, y, o0, o1, up=True):
        self.mesh.quad(material, self.at(s0, y, o0), self.at(s1, y, o0), self.at(s1, y, o1),
                       self.at(s0, y, o1), (0, 1 if up else -1, 0))

    def block(self, material, s0, s1, y0, y1, o0, o1, faces='flrtb'):
        """Front, left, right, top, bottom of a thing standing on the wall."""
        if 'f' in faces:
            self.rect(material, s0, s1, y0, y1, o1)
        if 'l' in faces:
            self.side(material, s0, y0, y1, o0, o1, -1)
        if 'r' in faces:
            self.side(material, s1, y0, y1, o0, o1, 1)
        if 't' in faces:
            self.flat(material, s0, s1, y1, o0, o1)
        if 'b' in faces:
            self.flat(material, s0, s1, y0, o0, o1, up=False)


def write_glb(path, mesh):
    binary = bytearray()
    doc = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0]}],
           'nodes': [{'mesh': 0, 'name': 'block'}], 'meshes': [{'primitives': []}],
           'materials': [], 'accessors': [], 'bufferViews': []}

    def column(payload, target, component, count, kind, **extra):
        doc['bufferViews'].append({'buffer': 0, 'byteOffset': len(binary),
                                   'byteLength': len(payload), 'target': target})
        binary.extend(payload + b'\0' * (-len(payload) % 4))
        doc['accessors'].append({'bufferView': len(doc['bufferViews']) - 1, 'count': count,
                                 'componentType': component, 'type': kind, **extra})
        return len(doc['accessors']) - 1

    for name in sorted(mesh.groups):
        points, normals, indices = mesh.groups[name]
        colour = name.split('__')[1] if '__' in name else '26303a'
        rgb = [round(_linear(int(colour[i:i + 2], 16)), 5) for i in (0, 2, 4)]
        doc['materials'].append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': [*rgb, 1], 'metallicFactor': 0,
            'roughnessFactor': 0.2 if 'glass' in name else 0.86}})
        short = len(points) < 65536
        position = column(b''.join(struct.pack('<3f', *p) for p in points), 34962, 5126,
                          len(points), 'VEC3', min=[min(p[i] for p in points) for i in range(3)],
                          max=[max(p[i] for p in points) for i in range(3)])
        normal = column(b''.join(struct.pack('<3f', *n) for n in normals), 34962, 5126,
                        len(normals), 'VEC3')
        index = column(struct.pack(f'<{len(indices)}{"H" if short else "I"}', *indices), 34963,
                       5123 if short else 5125, len(indices), 'SCALAR')
        doc['meshes'][0]['primitives'].append({
            'attributes': {'POSITION': position, 'NORMAL': normal}, 'indices': index,
            'material': len(doc['materials']) - 1})
    doc['buffers'] = [{'byteLength': len(binary)}]
    text = json.dumps(doc, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    with open(path, 'wb') as out:
        out.write(struct.pack('<III', 0x46546C67, 2, 28 + len(text) + len(binary)))
        out.write(struct.pack('<II', len(text), 0x4E4F534A) + text)
        out.write(struct.pack('<II', len(binary), 0x004E4942) + bytes(binary))
