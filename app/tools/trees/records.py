"""The compact form of a level: rings of its limbs and one record per leaf card.

`src/render/forest/tree-unfold.ts` makes the same triangles out of them as `mesh.py` and
`foliage.py` do here; directions are rounded first, so both sides start from equal numbers.
"""

import numpy as np

from skeleton import unit

PER_METRE = 512
RADIUS = 8192  # steps per metre of a radius
SIZE_STEP = 0.02  # size of a card: 255 steps up to 5.1 times its cell
TUBE = np.dtype([
    ('rings', 'u1'), ('sides', 'u1'), ('bark', 'u1'), ('tint', 'u1'), ('phase', 'u1'), ('flare', 'u1'),
    ('seed', 'u1'), ('start', 'u1'),
])
RING = np.dtype([('place', '<i2', 3), ('radius', '<u2'), ('sway', 'u1'), ('open', 'u1'), ('rest', 'u1', 2)])
CARD = np.dtype([
    ('base', '<i2', 3), ('along', 'i1', 2), ('out', 'i1', 2), ('spin', 'u1'), ('cell', 'u1'), ('size', 'u1'),
    ('sway', 'u1'), ('phase', 'u1'), ('tint', 'u1'), ('open', 'u1', 4),
])


def byte(values, top=255):
    return np.clip(np.round(np.asarray(values, float) * top), 0, top)


def folded(d):
    """Unit vectors on two signed bytes: the octahedron, y is its axis."""
    d = d / np.abs(d).sum(1, keepdims=True)
    x, y, z = d[:, 0], d[:, 1], d[:, 2]
    fx = np.where(y >= 0, x, (1 - np.abs(z)) * np.where(x >= 0, 1, -1))
    fz = np.where(y >= 0, z, (1 - np.abs(x)) * np.where(z >= 0, 1, -1))
    return np.round(np.stack([fx, fz], 1) * 127).astype(int)


def unfolded(q):
    x, z = q[:, 0] / 127, q[:, 1] / 127
    y = 1 - np.abs(x) - np.abs(z)
    t = np.maximum(-y, 0)
    return unit(np.stack([x - np.where(x >= 0, t, -t), y, z - np.where(z >= 0, t, -t)], 1))


def side_of(d):
    """A fixed direction square to `d`, the zero of the spin."""
    flat = np.abs(d[:, 1]) < 0.9
    return unit(np.where(flat[:, None], np.stack([-d[:, 2], 0 * d[:, 0], d[:, 0]], 1),
                         np.stack([0 * d[:, 0], d[:, 2], -d[:, 1]], 1)))
