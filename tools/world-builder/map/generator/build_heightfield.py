"""W3-HF: city height map for the client's "poor man's Lumen" (sun shadows, street AO, sky view).

One RGBA8 PNG covering the whole city, built from the data the city itself is built from
(`data.json` of build_data.py: `driveBuildings` footprint rectangles with base/top heights, and the
`terrain` grid). Per pixel:

    R  building height above its terrain in metres / `heightScale` (0 = no building)
    G  terrain elevation, 0..255 over `groundMin` .. `groundMin + groundRange` (metres)
    B  wetness around water (255 at the water's edge, fading out over ~3 map pixels)
    A  ground sky visibility / baked ambient occlusion (255 = open sky, lower near walls)

Next to it `heightfield.json` carries the world-space bounds the client needs. Row 0 is the
smallest z; column 0 is the smallest x. Deterministic: the same data gives the same bytes.

    python build_heightfield.py --data ~/.cache/okhtyrka/m7/data.json --out DIR

`terrain_at` repeats build_data.terrain_at (D5: the rendered triangle, not the bilinear surface);
build_data.py is a script that builds the city on import, so it cannot be imported here.
"""
import argparse
import hashlib
import json
import math
import re
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

import city_site
import river_bank

HALF_M = city_site.HALF_M        # the city spans -HALF..+HALF on x and z
SIZE_PX = 2048                   # ~4.5 m per pixel
HEIGHT_SCALE_MIN_M = 0.25        # metres per R step at least (quantisation <= 0.125 m)
FORMAT = 1
# Baked ground shade channels (B wetness, A sky visibility), computed from the same map.
AO_DIRECTIONS = 12               # azimuths of the horizon scan
AO_RADII_PX = (1, 2, 3, 5)       # horizons sampled 4.5 .. 22 m out
AO_BIAS_M = 0.6                  # terrain quantisation tolerance (m): slopes must not self-occlude
WET_FALLOFF = (0.72, 0.42, 0.16) # wetness at 1, 2 and 3 pixels from the water (8-neighbour rings)


def terrain_at(heights, cell_x, cell_z, grid, x, z):
    """Vectorised build_data.terrain_at: height of the rendered terrain triangle at (x, z)."""
    h = np.asarray(heights, dtype=np.float64)
    gx = (np.asarray(x, dtype=np.float64) + HALF_M) / cell_x
    gz = (np.asarray(z, dtype=np.float64) + HALF_M) / cell_z
    ix = np.clip(gx.astype(np.int64), 0, grid - 1)
    iz = np.clip(gz.astype(np.int64), 0, grid - 1)
    fx = np.clip(gx - ix, 0.0, 1.0)
    fz = np.clip(gz - iz, 0.0, 1.0)
    h00, h10 = h[iz, ix], h[iz, ix + 1]
    h01, h11 = h[iz + 1, ix], h[iz + 1, ix + 1]
    lower = h00 + fx * (h10 - h00) + fz * (h11 - h10)
    upper = h00 + fz * (h01 - h00) + fx * (h11 - h01)
    return np.where(fz <= fx, lower, upper)


def flat_terrain(level=0.0, grid=4):
    """A terrain stand-in (all `level`); the grid size does not matter for a constant."""
    cell = 2 * HALF_M / grid
    return {'grid': grid, 'cellX': cell, 'cellZ': cell, 'heights': [[level] * (grid + 1)] * (grid + 1)}


def rasterise(buildings, terrain, size=SIZE_PX):
    """Returns (height_m float32 [size, size], ground_m float64 [size, size], max_height)."""
    step = 2 * HALF_M / size
    centres = -HALF_M + (np.arange(size) + 0.5) * step
    ground = terrain_at(terrain['heights'], terrain['cellX'], terrain['cellZ'], terrain['grid'],
                        centres[None, :], centres[:, None])
    height = np.zeros((size, size), dtype=np.float32)
    for row in buildings:
        quad = np.array(row[:8], dtype=np.float64).reshape(4, 2)
        h = float(row[9]) - float(row[8])
        if h <= 0:
            continue
        i0 = max(int(math.floor((quad[:, 0].min() + HALF_M) / step - 0.5)), 0)
        i1 = min(int(math.ceil((quad[:, 0].max() + HALF_M) / step - 0.5)), size - 1)
        j0 = max(int(math.floor((quad[:, 1].min() + HALF_M) / step - 0.5)), 0)
        j1 = min(int(math.ceil((quad[:, 1].max() + HALF_M) / step - 0.5)), size - 1)
        if i1 < i0 or j1 < j0:
            continue
        px = centres[i0:i1 + 1][None, :]
        pz = centres[j0:j1 + 1][:, None]
        signs = []
        for k in range(4):
            ax, az = quad[k]
            bx, bz = quad[(k + 1) % 4]
            signs.append((bx - ax) * (pz - az) - (bz - az) * (px - ax))
        inside = (np.all([s >= 0 for s in signs], axis=0)) | (np.all([s <= 0 for s in signs], axis=0))
        block = height[j0:j1 + 1, i0:i1 + 1]
        np.maximum(block, np.where(inside, h, 0.0).astype(np.float32), out=block)
        # a footprint smaller than a pixel still marks the pixel under its centre
        ci = min(max(int((quad[:, 0].mean() + HALF_M) / step), 0), size - 1)
        cj = min(max(int((quad[:, 1].mean() + HALF_M) / step), 0), size - 1)
        height[cj, ci] = max(height[cj, ci], h)
    return height, ground, float(height.max())


# Rendered geometry that stands up from the ground (houses, assets, panel blocks, trees, bridges).
# Flat ground, roads, thin props and vehicles stay out: a lamp pole or fence would be a 4.5 m pixel spike
# (utility poles and overhead wires too: they smeared a dark band along every wired street).
GLB_SKIP = re.compile(r'^(grave_|ground_|green_|road_|path$|sidewalk$|rail_|bump_|car_|plate_|sign_|street_face$|'
                      r'lamp_|traffic_|fence_|gate_|train_|bus_|shop_sign$|awning_|foundation$|balcony_rail$|pole_|wire$|'
                      r'house_path$|metal_|cliff_rock|path_river_|river_|pier_|bench_|bin_)')
GLB_COMPONENT = {5126: np.float32, 5125: np.uint32, 5123: np.uint16, 5121: np.uint8}
GLB_WIDTH = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def _glb_primitives(path):
    """Yields (material name, positions [n,3] float64, triangles [m,3] int64) of an uncompressed GLB."""
    blob = Path(path).read_bytes()
    n = struct.unpack('<I', blob[12:16])[0]
    doc = json.loads(blob[20:20 + n])
    bin_start = 20 + n + 8

    def accessor(i):
        a = doc['accessors'][i]
        view = doc['bufferViews'][a['bufferView']]
        width = GLB_WIDTH[a['type']]
        dtype = GLB_COMPONENT[a['componentType']]
        stride = view.get('byteStride', 0)
        offset = bin_start + view.get('byteOffset', 0) + a.get('byteOffset', 0)
        if stride and stride != width * np.dtype(dtype).itemsize:
            raise ValueError(f'interleaved accessor {i} is not supported')
        return np.frombuffer(blob, dtype=dtype, count=a['count'] * width, offset=offset).reshape(-1, width)

    for node in doc['nodes']:
        if 'mesh' not in node:
            continue
        if any(k in node for k in ('matrix', 'translation', 'rotation', 'scale')):
            raise ValueError(f"node {node.get('name')} has a transform; the city GLB is expected flat")
        for prim in doc['meshes'][node['mesh']]['primitives']:
            name = doc['materials'][prim['material']]['name'] if 'material' in prim else ''
            if prim.get('mode', 4) != 4 or GLB_SKIP.match(name):
                continue
            pos = accessor(prim['attributes']['POSITION']).astype(np.float64)
            idx = accessor(prim['indices']).reshape(-1, 3).astype(np.int64) if 'indices' in prim \
                else np.arange(len(pos), dtype=np.int64).reshape(-1, 3)
            yield name, pos, idx


def rasterise_glb(glb_path, terrain, size=SIZE_PX, banks=None):
    """Like `rasterise`, but from the rendered city GLB: per pixel the highest standing surface over terrain.

    Each triangle is sampled on a barycentric grid finer than half a pixel, so a roof or a crown marks
    every pixel it covers and the map matches what the client draws (assets, kit blocks, trees).
    """
    step = 2 * HALF_M / size
    centres = -HALF_M + (np.arange(size) + 0.5) * step
    ground = terrain_at(terrain['heights'], terrain['cellX'], terrain['cellZ'], terrain['grid'],
                        centres[None, :], centres[:, None])
    if banks:
        # river valley overlay: the drawn/walkable bank sits above the carved terrain (river_bank.py)
        ground = river_bank.apply_banks(centres[None, :], centres[:, None], ground, banks)
    top = np.full(size * size, -1.0e9)
    for _, pos, tris in _glb_primitives(glb_path):
        a, b, c = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
        edge = np.maximum.reduce([np.hypot(*(b - a)[:, [0, 2]].T), np.hypot(*(c - b)[:, [0, 2]].T),
                                  np.hypot(*(a - c)[:, [0, 2]].T)])
        k_all = np.clip(np.ceil(edge / (step * 0.5)).astype(np.int64), 1, 512)
        for k in np.unique(k_all):
            sel = k_all == k
            u, v = np.meshgrid(np.arange(k + 1), np.arange(k + 1))
            keep = (u + v) <= k
            u, v = u[keep] / k, v[keep] / k
            pts = (a[sel, None, :] * (1 - u - v)[None, :, None] + b[sel, None, :] * u[None, :, None]
                   + c[sel, None, :] * v[None, :, None]).reshape(-1, 3)
            ix = np.floor((pts[:, 0] + HALF_M) / step).astype(np.int64)
            iz = np.floor((pts[:, 2] + HALF_M) / step).astype(np.int64)
            ok = (ix >= 0) & (ix < size) & (iz >= 0) & (iz < size)
            np.maximum.at(top, iz[ok] * size + ix[ok], pts[ok, 1])
    height = np.clip(top.reshape(size, size) - ground, 0.0, None).astype(np.float32)
    height[height < 0.5] = 0.0
    return height, ground, float(height.max())


def water_mask(data, size=SIZE_PX):
    """Boolean water mask of the data's `water` group triangles, drawn into the map grid."""
    step = 2 * HALF_M / size
    img = Image.new('L', (size, size), 0)
    draw = ImageDraw.Draw(img)
    for group in data.get('groups', []):
        if group.get('material') != 'water':
            continue
        for tri in group.get('triangles', []):
            pts = [((p[0] + HALF_M) / step, (p[2] + HALF_M) / step) for p in tri]
            if max(p[0] for p in pts) < 0 or min(p[0] for p in pts) > size:
                continue
            if max(p[1] for p in pts) < 0 or min(p[1] for p in pts) > size:
                continue
            draw.polygon([(x, z) for x, z in pts], fill=255)
    return np.asarray(img, dtype=np.uint8) > 0


def wetness(mask):
    """0..1 wet band around water: 1 on water, three fading 8-neighbour rings outwards."""
    size = mask.shape[0]
    wet = np.zeros((size, size), dtype=np.float32)
    wet[mask] = 1.0
    cur = mask.copy()
    for falloff in WET_FALLOFF:
        padded = np.pad(cur, 1, mode='constant', constant_values=False)
        grown = cur.copy()
        for dz in (-1, 0, 1):
            for dx in (-1, 0, 1):
                if dx == 0 and dz == 0:
                    continue
                grown |= padded[1 + dz:1 + dz + size, 1 + dx:1 + dx + size]
        wet[grown & ~cur] = falloff
        cur = grown
    return wet


def surface_visibility(height, ground):
    """Ground sky visibility (0..1) by a horizon scan of the top surface in 12 azimuths.

    At every pixel the observer is the terrain (the B/A channels are read by ground materials
    only); the occluders are the top surface, so roofs and tree crowns darken the ground around
    them while a wall's own footprint stays an occluder for the pixels next to it.
    """
    size = height.shape[0]
    ground32 = np.asarray(ground, dtype=np.float32)
    top = ground32 + np.asarray(height, dtype=np.float32)
    pad = max(AO_RADII_PX) + 1
    padded = np.pad(top, pad, mode='edge')
    blocked = np.zeros((size, size), dtype=np.float32)
    step = 2 * HALF_M / size
    for k in range(AO_DIRECTIONS):
        angle = (k + 0.5) * 2.0 * math.pi / AO_DIRECTIONS
        worst = np.zeros((size, size), dtype=np.float32)
        for radius in AO_RADII_PX:
            dx = int(round(math.cos(angle) * radius))
            dz = int(round(math.sin(angle) * radius))
            if dx == 0 and dz == 0:
                continue
            shifted = padded[pad + dz:pad + dz + size, pad + dx:pad + dx + size]
            over = np.maximum(shifted - ground32 - AO_BIAS_M, 0.0)
            dist = math.hypot(dx, dz) * step
            np.maximum(worst, over * over / (over * over + dist * dist), out=worst)
        blocked += worst
    return np.clip(1.0 - blocked / AO_DIRECTIONS, 0.0, 1.0).astype(np.float32)


def encode(height, ground, max_height, wet=None, sky=None):
    """Returns (rgba uint8 [size, size, 4], meta dict). B=wetness, A=sky visibility when given."""
    scale = max(HEIGHT_SCALE_MIN_M, math.ceil(max_height / 255.0 * 100.0) / 100.0)
    g_min = math.floor(float(ground.min()))
    g_range = max(math.ceil(float(ground.max())) - g_min, 1)
    size = height.shape[0]
    rgba = np.zeros((size, size, 4), dtype=np.uint8)
    rgba[..., 0] = np.clip(np.rint(height / scale), 0, 255).astype(np.uint8)
    rgba[..., 1] = np.clip(np.rint((ground - g_min) / g_range * 255.0), 0, 255).astype(np.uint8)
    if wet is not None:
        rgba[..., 2] = np.clip(np.rint(wet * 255.0), 0, 255).astype(np.uint8)
    rgba[..., 3] = (
        np.clip(np.rint(sky * 255.0), 0, 255).astype(np.uint8) if sky is not None else 255
    )
    meta = {
        'format': FORMAT,
        'image': 'heightfield.png',
        'size': size,
        'x0': -HALF_M,
        'z0': -HALF_M,
        'width': 2 * HALF_M,
        'depth': 2 * HALF_M,
        'metersPerPixel': 2 * HALF_M / size,
        'heightScale': scale,
        'maxHeight': round(max_height, 2),
        'groundMin': g_min,
        'groundRange': g_range,
    }
    if wet is not None:
        meta['wet'] = True
    if sky is not None:
        meta['skyVisibility'] = True
    return rgba, meta


def write(out_dir, rgba, meta):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    png = out_dir / meta['image']
    Image.fromarray(rgba, 'RGBA').save(png, format='PNG', compress_level=9, optimize=False)
    meta = {**meta, 'sha256': hashlib.sha256(png.read_bytes()).hexdigest()}
    (out_dir / 'heightfield.json').write_text(json.dumps(meta, indent=2) + '\n')
    return meta


def build(data_path, out_dir, size=SIZE_PX, glb_path=None):
    data = json.loads(Path(data_path).read_text())
    if glb_path:
        height, ground, max_height = rasterise_glb(glb_path, data['terrain'], size, data.get('riverBanks'))
    else:
        height, ground, max_height = rasterise(data['driveBuildings'], data['terrain'], size)
    water = water_mask(data, size)
    wet = wetness(water)
    sky = surface_visibility(height, ground)
    rgba, meta = encode(height, ground, max_height, wet=wet, sky=sky)
    meta['buildings'] = len(data['driveBuildings'])
    return write(out_dir, rgba, meta)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--data', required=True, help='data.json from build_data.py')
    parser.add_argument('--out', required=True, help='output directory (not the shared package)')
    parser.add_argument('--size', type=int, default=SIZE_PX)
    parser.add_argument('--glb', help='rendered city GLB (okhtyrka.glb after the asset merge): map what is drawn, '
                                      'not the OSM footprints')
    args = parser.parse_args()
    print(json.dumps(build(args.data, args.out, args.size, args.glb), indent=2))
