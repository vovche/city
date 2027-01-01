"""Trees that would grow through a model of its own: the generator knows only the outline of the house on the
map, the crowns come from a canopy survey, and between them a trunk may stand under a roof."""
import math

import numpy as np

import assets

# A solid part of a model this high over the foot of a trunk is a roof or a wall, not a step or a lawn, m.
OVER_FOOT_M = 2.5
COMPONENTS = {5121: 'u1', 5123: '<u2', 5125: '<u4'}


def triangles(path):
    """Every triangle of a GLB in its own metres, (n, 3, 3)."""
    doc, blob = assets.read_glb(path.read_bytes())

    def read(index, kind, width):
        accessor = doc['accessors'][index]
        view = doc['bufferViews'][accessor['bufferView']]
        start = view.get('byteOffset', 0) + accessor.get('byteOffset', 0)
        step = view.get('byteStride', 0) or np.dtype(kind).itemsize * width
        return np.ndarray((accessor['count'], width), kind, blob, start, (step, np.dtype(kind).itemsize))
    out = [np.zeros((0, 3, 3))]
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            points = read(prim['attributes']['POSITION'], '<f4', 3).astype(float)
            if 'indices' in prim:
                kind = COMPONENTS[doc['accessors'][prim['indices']]['componentType']]
                points = points[read(prim['indices'], kind, 1).ravel()]
            out.append(points[:len(points) // 3 * 3].reshape(-1, 3, 3))
    return np.concatenate(out)


def placed(tris, place):
    """The same triangles on the map; the turn is that of assets.py `merge_into`."""
    c, s = math.cos(place['yaw']), math.sin(place['yaw'])
    x, y, z = tris[..., 0], tris[..., 1], tris[..., 2]
    return np.stack([place['x'] + c * x - s * z, place['y'] + y, place['z'] + s * x + c * z], axis=-1)


def highest(tris, x, z):
    """The top of the triangles over a point, or None."""
    near = ((tris[..., 0].min(1) <= x) & (tris[..., 0].max(1) >= x)
            & (tris[..., 2].min(1) <= z) & (tris[..., 2].max(1) >= z))
    a, b, c = np.moveaxis(tris[near], 1, 0)
    area = (b[:, 2] - c[:, 2]) * (a[:, 0] - c[:, 0]) + (c[:, 0] - b[:, 0]) * (a[:, 2] - c[:, 2])
    flat = np.abs(area) > 1e-9
    a, b, c, area = a[flat], b[flat], c[flat], area[flat]
    u = ((b[:, 2] - c[:, 2]) * (x - c[:, 0]) + (c[:, 0] - b[:, 0]) * (z - c[:, 2])) / area
    v = ((c[:, 2] - a[:, 2]) * (x - c[:, 0]) + (a[:, 0] - c[:, 0]) * (z - c[:, 2])) / area
    over = (u >= 0) & (v >= 0) & (u + v <= 1)
    if not over.any():
        return None
    return float((u * a[:, 1] + v * b[:, 1] + (1 - u - v) * c[:, 1])[over].max())


def under(rows, models):
    """One flag per tree row [x, y, z, ...]: a model of `models` [(path, placement)] stands over its foot."""
    hit = [False] * len(rows)
    if not rows:
        return hit
    feet = np.array([row[:3] for row in rows], dtype=float)
    for path, place in models:
        tris = placed(triangles(path), place)
        if not len(tris):
            continue
        low, high = tris.min(axis=(0, 1)), tris.max(axis=(0, 1))
        for i in np.flatnonzero((feet[:, 0] >= low[0]) & (feet[:, 0] <= high[0])
                                & (feet[:, 2] >= low[2]) & (feet[:, 2] <= high[2])):
            top = highest(tris, feet[i, 0], feet[i, 2])
            hit[i] = hit[i] or (top is not None and top - feet[i, 1] > OVER_FOOT_M)
    return hit
