"""Rewrite of a baked GLB for the game: only live streams, paint UV in tile repeats."""
import json
import math
import struct

import numpy as np


def check(ok, message):
    if not ok:
        raise ValueError(message)


def model(source, target, bindings, materials):
    """Copy a baked GLB with its paint UV divided by the tile size. Returns paint keys and triangles."""
    data = source.read_bytes()
    magic, version, total, length, kind = struct.unpack_from('<4s4I', data)
    check((magic, version, total, kind) == (b'glTF', 2, len(data), 0x4e4f534a), source)
    g = json.loads(data[20:20+length])
    size, kind = struct.unpack_from('<II', data, 20+length)
    raw = data[28+length:]
    check(size == len(raw) and kind == 0x004e4942 and len(g['buffers']) == 1
          and 'uri' not in g['buffers'][0], 'expected one embedded buffer')
    check(not any(g.get(k) for k in ('animations', 'skins', 'images', 'extensionsUsed')),
          'expected plain static baked meshes')
    old, views = g['accessors'], g['bufferViews']
    g['accessors'], g['bufferViews'] = [], []
    out = bytearray()
    used = {}

    def copy(index, scale=None):
        # Repack only live streams. Split shared UV accessors by physical repeat.
        key = index, scale
        if key in used:
            return used[key]
        a = old[index].copy()
        view = views[a['bufferView']]
        dims = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
        dtype = np.dtype({5120:'i1', 5121:'u1', 5122:'<i2', 5123:'<u2',
                          5125:'<u4', 5126:'<f4'}[a['componentType']])
        check('sparse' not in a and view['buffer'] == 0, 'unsupported accessor')
        x = np.ndarray((a['count'], dims), dtype, raw,
                       view.get('byteOffset', 0) + a.get('byteOffset', 0),
                       (view.get('byteStride', dims*dtype.itemsize), dtype.itemsize))
        if scale:
            x = x.copy()
            x[:, 0] /= scale[0]
            x[:, 1] = (x[:, 1] - 1) / scale[1] + 1
            for field, fn in [('min', np.min), ('max', np.max)]:
                if field in a:
                    a[field] = fn(x, axis=0).tolist()
        check(np.isfinite(x).all(), 'nonfinite attribute')
        out.extend(bytes(-len(out) % 4))
        v = dict(buffer=0, byteOffset=len(out), byteLength=x.nbytes)
        if 'target' in view:
            v['target'] = view['target']
        a.update(bufferView=len(g['bufferViews']), byteOffset=0)
        g['bufferViews'].append(v)
        used[key] = len(g['accessors'])
        g['accessors'].append(a)
        out.extend(x.tobytes())
        return used[key]

    mapping, triangles = {}, 0
    for mesh in g['meshes']:
        for p in mesh['primitives']:
            check(p.get('mode', 4) == 4 and 'targets' not in p, 'expected triangles')
            name = g['materials'][p['material']]['name']
            key = bindings.get(name)
            scale = None
            if key is not None and key in materials:
                scale = tuple(materials[key]['sizeM'])
                check(len(scale) == 2 and all(math.isfinite(n) and n > 0 for n in scale),
                      f'invalid sizeM for {key}')
            mapping[name] = key if scale else None
            attrs = p['attributes']
            count = old[attrs['POSITION']]['count']
            check('NORMAL' in attrs and all(old[i]['count'] == count for i in attrs.values()),
                  'inconsistent vertex streams')
            for uv in ('TEXCOORD_0', 'TEXCOORD_1'):
                a = old[attrs[uv]]
                check(a['type'] == 'VEC2' and a['componentType'] == 5126, uv)
            for semantic, i in attrs.items():
                attrs[semantic] = copy(i, scale if semantic == 'TEXCOORD_0' else None)
            if 'indices' in p:
                count = old[p['indices']]['count']
                p['indices'] = copy(p['indices'])
            check(count > 0 and count % 3 == 0, 'bad triangle count')
            triangles += count // 3
    check(triangles, 'empty mesh')
    g['buffers'][0]['byteLength'] = len(out)
    out.extend(bytes(-len(out) % 4))
    meta = json.dumps(g, separators=(',', ':'), allow_nan=False).encode()
    meta += b' ' * (-len(meta) % 4)
    target.write_bytes(struct.pack('<4s4I', b'glTF', 2, 28+len(meta)+len(out),
                                   len(meta), 0x4e4f534a) + meta +
                       struct.pack('<II', len(out), 0x004e4942) + out)
    return mapping, triangles
