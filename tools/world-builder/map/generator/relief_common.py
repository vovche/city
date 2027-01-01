"""Helpers of relief.py and relief_streets.py: map metres, sampling and the ways of the map."""
import math

import numpy as np

import city_site

M_LAT, M_LON = 110574.0, 111320.0 * math.cos(math.radians(city_site.LAT0))
HALF, GRID = city_site.HALF_M, city_site.GRID
CELL = 2 * HALF / GRID



def xy(point):
    return ((point['lon'] - city_site.LON0) * M_LON, (city_site.LAT0 - point['lat']) * M_LAT)


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def running_mean(values, half):
    kernel = np.ones(2 * half + 1) / (2 * half + 1)
    return np.convolve(np.pad(values, half, mode='edge'), kernel, 'valid')


def bilinear(heights, x, z):
    gx = np.clip((np.asarray(x) + HALF) / CELL, 0, GRID - 1e-9)
    gz = np.clip((np.asarray(z) + HALF) / CELL, 0, GRID - 1e-9)
    ix, iz = gx.astype(int), gz.astype(int)
    fx, fz = gx - ix, gz - iz
    return ((heights[iz, ix] * (1 - fx) + heights[iz, ix + 1] * fx) * (1 - fz)
            + (heights[iz + 1, ix] * (1 - fx) + heights[iz + 1, ix + 1] * fx) * fz)


def ways(elements, key, values=None):
    for e in elements:
        tags = e.get('tags') or {}
        pts = [xy(p) for p in e.get('geometry') or [] if p and 'lon' in p]
        if e['type'] == 'way' and key in tags and len(pts) > 1 and (values is None or tags[key] in values):
            yield e['id'], tags, pts
