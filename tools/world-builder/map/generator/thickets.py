"""Bushes where photographs show thickets and the canopy map, which starts at a metre or two, does not.

`thickets` of site.json: {"line": [[x, z], ...], "reach": 6, "spacingM": 3, "heightM": [1.2, 3]} or a
`ring` instead of the line. `cliffThickets`: true plants strips at the foot and on the rim of every cliff.
The places are a guess, the strips are not.
"""
import math

import numpy as np
import shapely

CLIFF_ROWS = ((-10.0, 2.0, 6.5), (-7.0, 1.6, 4.4), (-4.2, 1.4, 2.6), (6.6, 1.8, 3.6), (9.0, 2.2, 6.0), (12.4, 2.4, 8.5),
              (15.8, 2.0, 7.5))
TREE_M = 4.2                       # taller ones are young trees
CLIFF_STEP_M = 3.1


def chance(*key):
    v = math.sin(sum(k * f for k, f in zip(key, (127.1, 311.7, 74.7)))) * 43758.5453
    return v - math.floor(v)


def clump(x, z):
    """0..1, about the same within ten metres: bushes stand in groups."""
    u, v = x / 11.0, z / 11.0
    i, j = math.floor(u), math.floor(v)
    a, b = u - i, v - j
    return ((chance(i, j) * (1 - a) + chance(i + 1, j) * a) * (1 - b)
            + (chance(i, j + 1) * (1 - a) + chance(i + 1, j + 1) * a) * b)


def places(items, walls, cliffs):
    """(x, z, height) of every bush, before streets, houses and trees take theirs away."""
    for item in items:
        shape = shapely.Polygon(item['ring']) if 'ring' in item else shapely.LineString(item['line']).buffer(
            item['reach'], cap_style='flat')
        step, (low, high) = item.get('spacingM', 3.0), item.get('heightM', (1.3, 3.0))
        x0, z0, x1, z1 = shape.bounds
        for j in range(int((z1 - z0) / step) + 1):
            for i in range(int((x1 - x0) / step) + 1):
                x = x0 + (i + 0.9 * chance(i, j, x0)) * step
                z = z0 + (j + 0.9 * chance(i, j, z1)) * step
                if clump(x, z) > 0.33 and shapely.intersects_xy(shape, x, z):
                    yield x, z, low + (high - low) * chance(x, z)
    for wall in walls if cliffs else ():
        rows = np.asarray(wall['points'])
        along = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(rows[:, :2], axis=0).T))))
        for k in range(int(along[-1] / CLIFF_STEP_M)):
            for off, low, high in CLIFF_ROWS:
                s = (k + 0.9 * chance(k, off, 1)) * CLIFF_STEP_M
                x, z, nx, nz, tall = (float(np.interp(s, along, rows[:, c])) for c in range(5))
                out = off + 1.6 * (chance(k, off, 2) - 0.5)
                x, z = x + nx * out, z + nz * out
                if tall > 3 and clump(x, z) > 0.4:
                    yield x, z, low + (high - low) * chance(x, z)
