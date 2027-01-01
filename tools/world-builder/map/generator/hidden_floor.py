"""The floor hidden under the decks of the models: only where a surface of a model covers it.

A deck is a plain strip, often wider than the terrace or the crest of the wall it stands for. Drawn whole, its
floor sticks out over the edge as a grey slab, so the strip is cut to the spans that lie under a model.
"""
import math

import numpy as np

from assets import read_glb

ALONG_M, ACROSS_M = 0.5, 0.4
BELOW_M, ABOVE_M = 0.3, 0.6      # a surface this far under or over the floor hides it (treads, kerbs)
CHUNK = 2048                     # triangles looked at in one go
STEEP = 0.3                      # flatter than this many parts of up is a wall, not a surface
PAVING, LAWN = 'floor_stone_plinth__8b8575', 'green_lawn'
COLORS = {PAVING: [0.258, 0.235, 0.178], LAWN: [0.0482, 0.0887, 0.0262]}
WIDTHS = {'SCALAR': 1, 'VEC3': 3}
TYPES = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}


def _read(doc, blob, index):
    accessor = doc['accessors'][index]
    view = doc['bufferViews'][accessor['bufferView']]
    kind, width = np.dtype(TYPES[accessor['componentType']]), WIDTHS[accessor['type']]
    start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
    step = view.get('byteStride') or kind.itemsize * width
    return np.ndarray((accessor['count'], width), kind, blob, start, (step, kind.itemsize))


def material(record):
    """Paving; under a model of turf alone a lawn, for the game draws paving over the lawns of the map."""
    doc, _ = read_glb(record['model'].read_bytes())
    return LAWN if {m['name'] for m in doc['materials']} == {LAWN} else PAVING


def surfaces(records):
    """For every model the triangles (n, 3, xyz) that a foot could stand on, in map metres."""
    found = []
    for record, place in records:
        doc, blob = read_glb(record['model'].read_bytes())
        c, s = math.cos(place['yaw']), math.sin(place['yaw'])
        own = []
        for primitive in (p for mesh in doc.get('meshes', []) for p in mesh['primitives']):
            points = _read(doc, blob, primitive['attributes']['POSITION']).astype(float)
            if 'indices' in primitive:
                points = points[_read(doc, blob, primitive['indices']).ravel().astype(int)]
            x, y, z = points.T
            tris = np.stack([place['x'] + x * c - z * s, place['y'] + y, place['z'] + x * s + z * c], 1).reshape(-1, 3, 3)
            normal = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
            own.append(tris[np.abs(normal[:, 1]) > STEEP * np.linalg.norm(normal, axis=1)])
        found.append(np.concatenate(own))
    return [bounded(tris) for tris in found if len(tris)]


def bounded(tris):
    """Triangles with their lowest and highest corners, asked once and not for every deck."""
    return tris, tris.min(1), tris.max(1), tris.min((0, 1)), tris.max((0, 1))


def around(found, points, half):
    """The triangles of all the models near one deck, points (x, y, z)."""
    low, high = np.min(points, 0) - (half, BELOW_M, half), np.max(points, 0) + (half, ABOVE_M, half)
    near = [np.zeros((0, 3, 3))]
    for tris, lowest, highest, bottom, top in found:
        if (top >= low).all() and (bottom <= high).all():
            near.append(tris[(highest >= low).all(1) & (lowest <= high).all(1)])
    return np.concatenate(near)


def covered(tris, x, y, z):
    """For every point: does a surface lie near it, over or a little under."""
    near = (tris[:, :, 1].max(1) > y.min() - BELOW_M) & (tris[:, :, 1].min(1) < y.max() + ABOVE_M)
    for axis, values in ((0, x), (2, z)):
        near &= (tris[:, :, axis].max(1) >= values.min()) & (tris[:, :, axis].min(1) <= values.max())
    tris, hit = tris[near], np.zeros(x.size, bool)
    px, py, pz = (np.ravel(v)[None, :] for v in (x, y, z))
    for start in range(0, len(tris), CHUNK):
        (ax, ay, az), (bx, by, bz), (cx, cy, cz) = tris[start:start + CHUNK].transpose(1, 2, 0)[..., None]
        area = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz)
        u = ((bz - cz) * (px - cx) + (cx - bx) * (pz - cz)) / area
        v = ((cz - az) * (px - cx) + (ax - cx) * (pz - cz)) / area
        level = u * ay + v * by + (1 - u - v) * cy
        inside = (u > -.01) & (v > -.01) & (u + v < 1.01)
        hit |= (inside & (level > py - BELOW_M) & (level < py + ABOVE_M)).any(0)
    return hit.reshape(x.shape)


def spans(tris, a, b, half):
    """Pieces (t0, t1, s0, s1) of the strip from a to b (x, y, z): t from 0 to 1 along, s metres to the side."""
    run = math.hypot(b[0] - a[0], b[2] - a[2])
    rows, cells = max(1, math.ceil(run / ALONG_M)), max(1, math.ceil(2 * half / ACROSS_M))
    t = ((np.arange(rows) + .5) / rows)[:, None]
    s = (((np.arange(cells) + .5) / cells * 2 - 1) * half)[None, :]
    x = a[0] + (b[0] - a[0]) * t - (b[2] - a[2]) / run * s
    z = a[2] + (b[2] - a[2]) * t + (b[0] - a[0]) / run * s
    hit = covered(tris, x, np.broadcast_to(a[1] + (b[1] - a[1]) * t, x.shape), z)
    out, open_ = [], {}
    for row in range(rows + 1):
        edges = np.flatnonzero(np.diff(np.r_[0, hit[row], 0])) if row < rows else []
        now = {(int(p), int(q)) for p, q in zip(edges[::2], edges[1::2])}
        for key in [k for k in open_ if k not in now]:
            out.append((open_.pop(key) / rows, row / rows, *(half * (2 * k / cells - 1) for k in key)))
        for key in now - set(open_):
            open_[key] = row
    return out
