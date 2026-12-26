"""The bed grid of rivers, lakes and ponds: depth under the water surface. Pure; tests in map/tests.

Depth, not height: the game takes the drawn water surface and goes down from it, so the grid holds
on level water of the town and on water draped over the hills of the region alike. The file is a
sparse grid of `CELL_M` cells, gzipped: header `<4sfHI` (magic, cell m, cells per tile side, tiles),
then per tile `<hh` and one byte per cell (depth in `STEP_M`; 0 = no data), rows of growing z, each byte
the difference from the cell before it in the row (mod 256), which gzip packs far smaller.
"""
import gzip
import math
import struct

import numpy as np

MAGIC = b'BED1'
CELL_M = 3.0
TILE_CELLS = 64
STEP_M = 0.05
MIN_DEPTH_M = 0.05          # a water cell never reads as "no data"
DEEPEST_M = 4.0
FORD_M = 0.6                # below the 0.7 m that takes a car
POINT_HOLD_M = 120.0        # a measured depth holds this far round its place ...
POINT_FADE_M = 900.0        # ... and has faded into the estimate here
PERIOD_WIDTHS = 6.0         # pool and riffle, in river widths


def smooth(t):
    t = np.clip(t, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def noise(a, b=0.0, seed=0.0):
    """0..1, the same for the same arguments."""
    v = np.sin(np.asarray(a) * 12.9898 + np.asarray(b) * 78.233 + seed * 37.719) * 43758.5453
    return v - np.floor(v)


def river_centre_depth(along, mean, top, riffle, width, seed):
    """Depth of the deepest line at `along` metres down a river: riffles, pools, a few deep holes."""
    period = max(30.0, PERIOD_WIDTHS * width)
    turns = np.asarray(along, dtype=np.float64) / period
    turns = turns + 0.18 * np.sin(turns * 2.3 + seed)          # uneven spacing
    index = np.floor(turns)
    usual = min(top, 2.0 * mean - riffle)
    pool = usual + (top - usual) * noise(index, 1.0, seed) ** 3
    return riffle + (pool - riffle) * (0.5 - 0.5 * np.cos(2.0 * math.pi * (turns - index)))


def with_points(depth, x, z, points):
    """Pulls `depth` to the measured values near their places; points are (x, z, depth)."""
    for px, pz, measured in points:
        far = np.hypot(x - px, z - pz)
        w = 1.0 - smooth((far - POINT_HOLD_M) / (POINT_FADE_M - POINT_HOLD_M))
        depth = depth + (measured - depth) * w
    return depth


def profile(shore, full, reach):
    """Depth at `shore` metres from the bank: a shallow margin, then down to `full` at `reach`."""
    return full * smooth(np.asarray(shore) / reach)


def quantise(depth):
    return np.clip(np.rint(np.clip(depth, 0.0, DEEPEST_M) / STEP_M), 0, 255).astype(np.uint8)


def encode(tiles):
    """`tiles`: {(tx, tz): uint8 [TILE_CELLS, TILE_CELLS]}; the same input gives the same bytes."""
    keys = sorted(k for k, v in tiles.items() if v.any())
    out = [struct.pack('<4sfHI', MAGIC, CELL_M, TILE_CELLS, len(keys))]
    for key in keys:
        out.append(struct.pack('<hh', *key))
        out.append(np.diff(tiles[key], axis=1, prepend=np.uint8(0)).tobytes())
    return gzip.compress(b''.join(out), compresslevel=9, mtime=0)


def decode(blob):
    raw = gzip.decompress(blob)
    magic, cell, side, count = struct.unpack_from('<4sfHI', raw, 0)
    assert magic == MAGIC
    at, tiles = struct.calcsize('<4sfHI'), {}
    for _ in range(count):
        key = struct.unpack_from('<hh', raw, at)
        steps = np.frombuffer(raw, np.uint8, side * side, at + 4).reshape(side, side)
        tiles[key] = np.cumsum(steps, axis=1, dtype=np.uint8)
        at += 4 + side * side
    return tiles


def depth_at(tiles, x, z):
    """Blend four cell centres exactly as the game does, including across tile boundaries."""
    def value(i, k):
        tile = tiles.get((i // TILE_CELLS, k // TILE_CELLS))
        return 0.0 if tile is None else float(tile[k % TILE_CELLS, i % TILE_CELLS]) * STEP_M

    u, v = x / CELL_M - 0.5, z / CELL_M - 0.5
    i, k = math.floor(u), math.floor(v)
    a, b = u - i, v - k
    return ((1 - b) * ((1 - a) * value(i, k) + a * value(i + 1, k))
            + b * ((1 - a) * value(i, k + 1) + a * value(i + 1, k + 1)))
