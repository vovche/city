"""Vertices of 20 bytes as `src/render/forest/tree-format.ts` describes them."""

import numpy as np

VERTEX = np.dtype([
    ('place', '<i2', 3), ('sway', 'u1'), ('phase', 'u1'), ('normal', 'i1', 3), ('open', 'i1'),
    ('uv', '<u2', 2), ('layer', 'u1'), ('kind', 'u1'), ('tint', 'u1'), ('through', 'u1'),
])
PER_METRE = 512
BARK_UV = 4096


def pack_vertices(mesh):
    out = np.zeros(len(mesh['place']), VERTEX)
    byte = lambda v, top=255: np.clip(np.round(np.asarray(v) * top), 0, top)
    out['place'] = np.round(mesh['place'] * PER_METRE)
    out['sway'], out['phase'] = byte(mesh['sway']), byte(mesh['phase'])
    out['normal'] = np.round(mesh['normal'] * 127)
    out['open'] = byte(mesh['open'], 127)
    leaf = mesh['kind'] > 0.5
    out['uv'] = np.round(np.where(leaf[:, None], mesh['uv'] * 65535, mesh['uv'] * BARK_UV))
    out['layer'], out['kind'] = mesh['layer'], mesh['kind']
    out['tint'], out['through'] = byte(mesh['tint']), byte(mesh['through'])
    return out


def unpack_vertices(rows):
    leaf = rows['kind'] == 1
    uv = np.where(leaf[:, None], rows['uv'] / 65535, rows['uv'] / BARK_UV)
    normal = rows['normal'] / 127.0
    return {
        'place': rows['place'] / PER_METRE, 'sway': rows['sway'] / 255, 'phase': rows['phase'] / 255,
        'normal': normal, 'open': rows['open'] / 127, 'uv': uv, 'layer': rows['layer'].astype(int),
        'kind': rows['kind'].astype(float), 'tint': rows['tint'] / 255, 'through': rows['through'] / 255,
    }
