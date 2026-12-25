"""Build the low-detail 15.6 km outer ring for the Okhtyrka world.

The city generator covers +-4.6 km in detail. This script turns the wide open-data extracts
into 264 outer region tiles on a 17 x 17 grid of 1840 m tiles (the central 5 x 5 tiles are the
detailed city package). Every tile is a small plain GLB containing:

* terrain: the region DEM grid (920/7 m cells, seam vertices match the city terrain border)
  with a 512 px crop of the open Copernicus Sentinel-2 L2A true-colour mosaic as its texture;
* water: OSM lakes/ponds and river/stream ribbons draped on the terrain;
* roads and railways: OSM ways as asphalt/gravel ribbons, plus drive rows for the car;
* buildings: Microsoft GlobalMLBuildingFootprints (and OSM buildings Microsoft missed) as
  low-poly boxes with drive collision rows;
* forest: low-poly tree cones sampled from OSM woodland/scrub polygons;
* geotagged photos: Wikimedia Commons geosearch results as small photo boards and minimap
  POIs, with attribution in PHOTO-LICENSES.txt.

Outputs (in --out): region-<i>_<j>.glb, region-chunks.json, region-drive.json,
region-info.json, minimap.jpg (drawn from OSM/place data; no satellite imagery),
region-sources.json, PHOTO-LICENSES.txt, atlases/<sha>.jpg.

Run:
  python map/generator/build_region.py --work DIR --inner-data build/data.json --out OUT
"""
import argparse
import gzip
from collections import defaultdict
import hashlib
import json
import math
import os
import statistics
import struct
import time
from pathlib import Path

import mapbox_earcut
import numpy as np
import road_trees
import school_site
import embankment_build
import embankments
import village_signs
import village_houses
import village_yards
import sources as map_sources
import fetch_meta_canopy
from PIL import Image, ImageDraw
from shapely import STRtree, affinity, contains_xy, get_coordinates, minimum_rotated_rectangle, points
from shapely.geometry import LineString, MultiLineString, MultiPolygon, Point, Polygon, box
from shapely.ops import polygonize, unary_union

LAT0 = 50.3115386
LON0 = 34.8868923
M_PER_DEG_LAT = 110574.0
M_PER_DEG_LON = 111320.0 * math.cos(math.radians(LAT0))

HALF = 15640.0
TILE_M = 1840.0
GRID = 17
INNER_HALF = 4600.0
CELL = 920.0 / 7.0
CELLS = 238
INNER_LO = 6
INNER_HI = 10  # inclusive tile index range of the central detailed city
OKH_INSTANCED_TREES = os.environ.get('OKH_INSTANCED_TREES', '1') != '0'
CANOPY_CHM_PATH = Path(os.environ.get('OKHTYRKA_CANOPY_CHM',
                                      str(fetch_meta_canopy.DEFAULT_OUT)))
TREE_SPECIES = ['spruce', 'oak', 'poplar', 'birch', 'linden', 'willow']


def instanced_tree_yaw(x, z):
    """Deterministic yaw in [0, 2*pi) from a world position hash (trees.json contract)."""
    return ((math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1.0) * math.tau


def region_tree_rows(tree_points):
    """Region forest tree points -> trees.json rows (spruce/oak; fallback height = cone height)."""
    rows = []
    for x, z, base, height, _radius, material in tree_points:
        species = 0 if material == 'region_tree_a' else 1
        scale = height / fetch_meta_canopy.TREE_SPECIES_BASE_HEIGHT_M[species]
        rows.append([float(x), float(base), float(z), float(scale),
                     int(species), float(instanced_tree_yaw(x, z))])
    return rows

WATER_KINDS = {'natural': {'water', 'bay', 'strait'}, 'landuse': {'reservoir', 'basin'}}
FOREST_TAGS = (
    ('natural', {'wood', 'scrub', 'heath'}),
    ('landuse', {'forest', 'orchard', 'cemetery'}),
    ('leisure', {'nature_reserve', 'park'}),
)
DRIVE_ROAD_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified',
                    'living_street', 'pedestrian'}
ROAD_STYLE = {
    'motorway': (12.0, 'region_road_major'), 'trunk': (11.0, 'region_road_major'),
    'primary': (10.0, 'region_road_major'), 'secondary': (8.5, 'region_road_major'),
    'tertiary': (7.5, 'region_road_minor'), 'residential': (5.6, 'region_road_minor'),
    'unclassified': (5.2, 'region_road_minor'), 'living_street': (5.0, 'region_road_minor'),
    'pedestrian': (4.5, 'region_road_minor'), 'service': (4.2, 'region_road_service'),
    'track': (3.8, 'region_road_service'),
}


def xy(lon, lat):
    return ((lon - LON0) * M_PER_DEG_LON, (LAT0 - lat) * M_PER_DEG_LAT)


def srgb_to_linear(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_linear(value):
    value = value.lstrip('#')
    return [round(srgb_to_linear(int(value[i:i + 2], 16) / 255.0), 4) for i in (0, 2, 4)] + [1.0]


# --- GLB writer ---------------------------------------------------------------------------
class MeshData:
    """One indexed primitive being accumulated for a material."""
    def __init__(self):
        self.pos = []
        self.nor = []
        self.uv = []
        self.idx = []
        self._weld = {}

    def vertex(self, p, n=None, uv=None):
        key = (round(p[0], 2), round(p[1], 2), round(p[2], 2),
               None if n is None else (round(n[0], 3), round(n[1], 3), round(n[2], 3)),
               None if uv is None else (round(uv[0], 5), round(uv[1], 5)))
        got = self._weld.get(key)
        if got is not None:
            return got
        index = len(self.pos) // 3
        self.pos.extend((float(p[0]), float(p[1]), float(p[2])))
        nn = n if n is not None else (0.0, 1.0, 0.0)
        self.nor.extend((float(nn[0]), float(nn[1]), float(nn[2])))
        if uv is not None:
            self.uv.extend((float(uv[0]), float(uv[1])))
        self._weld[key] = index
        return index

    def tri(self, i0, i1, i2):
        self.idx.extend((i0, i1, i2))

    def tri_count(self):
        return len(self.idx) // 3


def face_normal(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    return (nx / length, ny / length, nz / length)


def add_flat_tri(mesh, a, b, c, desired, uv=None):
    """Add a triangle wound so its geometric / vertex normal points along `desired`."""
    n = face_normal(a, b, c)
    if n[0] * desired[0] + n[1] * desired[1] + n[2] * desired[2] < 0:
        b, c = c, b
        n = (-n[0], -n[1], -n[2])
        if uv is not None:
            uv = (uv[0], uv[2], uv[1])
    uvs = (None, None, None) if uv is None else uv
    i0 = mesh.vertex(a, n, uvs[0])
    i1 = mesh.vertex(b, n, uvs[1])
    i2 = mesh.vertex(c, n, uvs[2])
    mesh.tri(i0, i1, i2)


def add_up_tri(mesh, a, b, c, uv=None):
    add_flat_tri(mesh, a, b, c, (0.0, 1.0, 0.0), uv)


# material table: name -> dict(color, roughness, metallic, doubleSided, texture uri?)
# The land under the school lies this far below its own floors.
SCHOOL_SINK_M = 0.15
EMBANKMENT_MATERIALS = {'asphalt': 'region_road_major', 'shoulder': 'road_gravel', 'line': 'road_marking',
                       'white': 'road_marking', 'black': 'region_post_black', 'rail': 'region_rail_guard'}
MATERIAL_DEFS = {
    **village_houses.material_defs(hex_linear),
    'terrain': {'color': [1, 1, 1, 1], 'roughness': 1.0, 'metallic': 0.0, 'doubleSided': False, 'terrain_tex': True},
    'region_water': {'color': hex_linear('#2a6078'), 'roughness': 0.2, 'metallic': 0.05, 'doubleSided': True},
    'region_road_major': {'color': hex_linear('#34373b'), 'roughness': 0.95, 'metallic': 0.0, 'doubleSided': True},
    'region_road_minor': {'color': hex_linear('#45484b'), 'roughness': 0.95, 'metallic': 0.0, 'doubleSided': True},
    'region_road_service': {'color': hex_linear('#625d51'), 'roughness': 0.97, 'metallic': 0.0, 'doubleSided': True},
    'region_rail': {'color': hex_linear('#49423b'), 'roughness': 0.9, 'metallic': 0.15, 'doubleSided': True},
    'region_wall_a': {'color': hex_linear('#c2b9a6'), 'roughness': 0.93, 'metallic': 0.0, 'doubleSided': True},
    'region_wall_b': {'color': hex_linear('#ae9378'), 'roughness': 0.93, 'metallic': 0.0, 'doubleSided': True},
    'region_wall_c': {'color': hex_linear('#9a9d9a'), 'roughness': 0.93, 'metallic': 0.0, 'doubleSided': True},
    'region_roof_a': {'color': hex_linear('#6b4a3d'), 'roughness': 0.9, 'metallic': 0.0, 'doubleSided': True},
    'region_roof_b': {'color': hex_linear('#55595e'), 'roughness': 0.9, 'metallic': 0.0, 'doubleSided': True},
    'region_roof_c': {'color': hex_linear('#80463a'), 'roughness': 0.9, 'metallic': 0.0, 'doubleSided': True},
    'region_roof_d': {'color': hex_linear('#3e4b43'), 'roughness': 0.9, 'metallic': 0.0, 'doubleSided': True},
    'region_tree_a': {'color': hex_linear('#2f4a26'), 'roughness': 0.95, 'metallic': 0.0, 'doubleSided': True},
    'region_tree_b': {'color': hex_linear('#3d5d2c'), 'roughness': 0.95, 'metallic': 0.0, 'doubleSided': True},
    'region_photo_post': {'color': hex_linear('#5b4a36'), 'roughness': 0.9, 'metallic': 0.0, 'doubleSided': True},
    'region_photo_board': {'color': [1, 1, 1, 1], 'roughness': 0.8, 'metallic': 0.0, 'doubleSided': True, 'atlas_tex': True},
    'road_gravel': {'color': [0.30, 0.27, 0.22, 1], 'roughness': 1.0, 'metallic': 0.0, 'doubleSided': False},
    'road_marking': {'color': [0.75, 0.75, 0.72, 1], 'roughness': 0.8, 'metallic': 0.0, 'doubleSided': False},
    'region_post_black': {'color': [0.03, 0.03, 0.03, 1], 'roughness': 0.7, 'metallic': 0.0, 'doubleSided': False},
    'region_rail_guard': {'color': [0.42, 0.44, 0.46, 1], 'roughness': 0.5, 'metallic': 0.3, 'doubleSided': False},
    'region_school_lod': {'color': [1, 1, 1, 1], 'roughness': 0.95, 'metallic': 0.0, 'doubleSided': False, 'extra_tex': True},
}


def write_glb(path, meshes, terrain_jpeg=None, atlas_uri=None, extra_images=None, node_names=None):
    """Write a glTF 2.0 binary from material -> MeshData."""
    used = [(name, mesh) for name, mesh in meshes.items() if mesh.tri_count() > 0]
    bin_parts = []
    offset = 0
    accessors = []
    buffer_views = []
    primitives = []
    nodes = []
    materials = []
    textures = []
    images = []
    samplers = []
    mat_index = {}
    tex_index = {}

    def add_view(data, target=None):
        nonlocal offset
        pad = (-len(data)) % 4
        if pad:
            data = data + b'\x00' * pad
        view = {'buffer': 0, 'byteOffset': offset, 'byteLength': len(data) - pad}
        if target is not None:
            view['target'] = target
        buffer_views.append(view)
        bin_parts.append(data)
        offset += len(data)
        return len(buffer_views) - 1

    for name, mesh in used:
        definition = MATERIAL_DEFS.get(name, {'color': [0.6, 0.6, 0.6, 1], 'roughness': 0.9, 'metallic': 0.0})
        material = {
            'name': name,
            'pbrMetallicRoughness': {
                'baseColorFactor': definition.get('color', [1, 1, 1, 1]),
                'metallicFactor': definition.get('metallic', 0.0),
                'roughnessFactor': definition.get('roughness', 0.9),
            },
            'doubleSided': bool(definition.get('doubleSided', False)),
        }
        if definition.get('terrain_tex') and terrain_jpeg is not None:
            view = add_view(terrain_jpeg)
            images.append({'bufferView': view, 'mimeType': 'image/jpeg', 'name': 'terrain'})
            samplers.append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
            textures.append({'source': len(images) - 1, 'sampler': len(samplers) - 1})
            material['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
        elif definition.get('atlas_tex') and atlas_uri:
            images.append({'uri': atlas_uri, 'name': 'photo-atlas'})
            samplers.append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
            textures.append({'source': len(images) - 1, 'sampler': len(samplers) - 1})
            material['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
        elif definition.get('extra_tex') and extra_images and name in extra_images:
            blob = extra_images[name]
            view = add_view(blob)
            images.append({'bufferView': view, 'mimeType': 'image/jpeg', 'name': name})
            samplers.append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071})
            textures.append({'source': len(images) - 1, 'sampler': len(samplers) - 1})
            material['pbrMetallicRoughness']['baseColorTexture'] = {'index': len(textures) - 1}
        materials.append(material)
        mat_index[name] = len(materials) - 1

        pos = np.asarray(mesh.pos, dtype=np.float32)
        nor = np.asarray(mesh.nor, dtype=np.float32)
        verts = len(mesh.pos) // 3
        pos_view = add_view(pos.tobytes(), 34962)
        acc_pos = {'bufferView': pos_view, 'componentType': 5126, 'count': verts, 'type': 'VEC3',
                   'min': [float(v) for v in pos.reshape(-1, 3).min(axis=0)],
                   'max': [float(v) for v in pos.reshape(-1, 3).max(axis=0)]}
        accessors.append(acc_pos)
        pos_acc = len(accessors) - 1
        nor_view = add_view(nor.tobytes(), 34962)
        accessors.append({'bufferView': nor_view, 'componentType': 5126, 'count': verts, 'type': 'VEC3'})
        nor_acc = len(accessors) - 1
        attributes = {'POSITION': pos_acc, 'NORMAL': nor_acc}
        if len(mesh.uv) // 2 == verts:
            uv = np.asarray(mesh.uv, dtype=np.float32)
            uv_view = add_view(uv.tobytes(), 34962)
            accessors.append({'bufferView': uv_view, 'componentType': 5126, 'count': verts, 'type': 'VEC2'})
            attributes['TEXCOORD_0'] = len(accessors) - 1
        if verts <= 65535:
            indices = np.asarray(mesh.idx, dtype=np.uint16)
            comp = 5123
        else:
            indices = np.asarray(mesh.idx, dtype=np.uint32)
            comp = 5125
        idx_view = add_view(indices.tobytes(), 34963)
        accessors.append({'bufferView': idx_view, 'componentType': comp,
                          'count': len(mesh.idx), 'type': 'SCALAR'})
        idx_acc = len(accessors) - 1
        primitives.append({'attributes': attributes, 'indices': idx_acc, 'material': mat_index[name], 'mode': 4})
        nodes.append({'name': (node_names or {}).get(name, f'static/okhtyrka/{name}'), 'mesh': len(nodes)})

    doc = {
        'asset': {'version': '2.0', 'generator': 'bell-okhtyrka build_region.py'},
        'scene': 0,
        'scenes': [{'nodes': list(range(len(nodes)))}],
        'nodes': nodes,
        'meshes': [{'name': f'region-{i}', 'primitives': [primitive]}
                   for i, primitive in enumerate(primitives)],
        'materials': materials,
        'accessors': accessors,
        'bufferViews': buffer_views,
        'buffers': [{'byteLength': sum(len(p) for p in bin_parts)}],
    }
    if textures:
        doc['textures'] = textures
        doc['images'] = images
        doc['samplers'] = samplers
    # GLB layout
    json_bytes = json.dumps(doc, separators=(',', ':')).encode('utf-8')
    json_bytes += b' ' * ((-len(json_bytes)) % 4)
    bin_blob = b''.join(bin_parts)
    bin_blob += b'\x00' * ((-len(bin_blob)) % 4)
    total = 12 + 8 + len(json_bytes) + 8 + len(bin_blob)
    with open(path, 'wb') as handle:
        handle.write(struct.pack('<4sII', b'glTF', 2, total))
        handle.write(struct.pack('<I4s', len(json_bytes), b'JSON'))
        handle.write(json_bytes)
        handle.write(struct.pack('<I4s', len(bin_blob), b'BIN\x00'))
        handle.write(bin_blob)


# --- geometry helpers ---------------------------------------------------------------------
def triangulate_polygon(poly):
    rings = [list(poly.exterior.coords)[:-1]] + [list(r.coords)[:-1] for r in poly.interiors]
    coords = np.asarray([p for ring in rings for p in ring], dtype=np.float64)
    if len(coords) < 3:
        return []
    ends = np.cumsum([len(ring) for ring in rings]).astype(np.uint32)
    try:
        idx = mapbox_earcut.triangulate_float64(coords, ends).reshape(-1, 3)
    except Exception:
        return []
    return [[tuple(coords[i]) for i in tri] for tri in idx]


def triangulate_ring(ring):
    coords = np.asarray(ring, dtype=np.float64)
    if len(coords) < 3:
        return []
    try:
        idx = mapbox_earcut.triangulate_float64(coords, np.array([len(coords)], dtype=np.uint32))
        idx = idx.reshape(-1, 3)
    except Exception:
        return []
    return [[tuple(coords[i]) for i in tri] for tri in idx]


def geom_polygons(geom):
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == 'Polygon':
        return [geom]
    if geom.geom_type in ('MultiPolygon', 'GeometryCollection'):
        out = []
        for part in getattr(geom, 'geoms', []):
            out.extend(geom_polygons(part))
        return out
    return []


def geom_lines(geom):
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == 'LineString':
        return [geom]
    if geom.geom_type in ('MultiLineString', 'GeometryCollection'):
        out = []
        for part in getattr(geom, 'geoms', []):
            out.extend(geom_lines(part))
        return out
    return []


def clean_polygon(poly):
    if poly is None or poly.is_empty:
        return None
    if not poly.is_valid:
        poly = poly.buffer(0)
    parts = geom_polygons(poly)
    if not parts:
        return None
    return max(parts, key=lambda p: p.area)


def way_local(element):
    pts = []
    for node in element.get('geometry') or []:
        if 'lon' in node and 'lat' in node:
            x, z = xy(node['lon'], node['lat'])
            if not pts or math.hypot(x - pts[-1][0], z - pts[-1][1]) > 0.2:
                pts.append((x, z))
    return pts


def relation_polygons(element):
    lines = []
    for member in element.get('members') or []:
        if member.get('type') != 'way':
            continue
        pts = []
        for node in member.get('geometry') or []:
            if 'lon' in node and 'lat' in node:
                pts.append(xy(node['lon'], node['lat']))
        if len(pts) >= 2:
            lines.append(LineString(pts))
    if not lines:
        return None
    try:
        polys = list(polygonize(unary_union(lines)))
        if not polys:
            return None
        out = unary_union(polys)
        return out if not out.is_empty else None
    except Exception:
        return None


def has_any(tags, spec):
    return any(tags.get(key) in values for key, values in spec)


def tile_range_for_bbox(minx, maxz, maxx, minz):
    i0 = max(0, min(GRID - 1, int(math.floor((minx + HALF) / TILE_M))))
    i1 = max(0, min(GRID - 1, int(math.floor((maxx + HALF - 1e-6) / TILE_M))))
    j0 = max(0, min(GRID - 1, int(math.floor((minz + HALF) / TILE_M))))
    j1 = max(0, min(GRID - 1, int(math.floor((maxz + HALF - 1e-6) / TILE_M))))
    return range(i0, i1 + 1), range(j0, j1 + 1)


def is_inner_tile(i, j):
    return INNER_LO <= i <= INNER_HI and INNER_LO <= j <= INNER_HI


def clip_polygons_to_tile(poly, tile_box):
    clipped = poly.intersection(tile_box)
    return [p for p in geom_polygons(clipped) if p.area > 1.0]


def ribbon_segments(pts, width):
    """Quads along a polyline; returns list of (left_i, right_i) pairs per point."""
    if len(pts) < 2:
        return []
    half = width / 2.0
    edges = []
    for i, (x, z) in enumerate(pts):
        if i == 0:
            dx, dz = pts[1][0] - x, pts[1][1] - z
        elif i == len(pts) - 1:
            dx, dz = x - pts[i - 1][0], z - pts[i - 1][1]
        else:
            ax, az = x - pts[i - 1][0], z - pts[i - 1][1]
            bx, bz = pts[i + 1][0] - x, pts[i + 1][1] - z
            la = math.hypot(ax, az) or 1.0
            lb = math.hypot(bx, bz) or 1.0
            dx, dz = ax / la + bx / lb, az / la + bz / lb
        length = math.hypot(dx, dz) or 1.0
        nx, nz = -dz / length, dx / length
        edges.append(((x + nx * half, z + nz * half), (x - nx * half, z - nz * half)))
    return edges


def hash01(a, b, c=0):
    h = (int(a * 73856093) ^ int(b * 19349663) ^ int(c * 83492791)) & 0xffffffff
    h = (h ^ (h >> 13)) * 1274126177 & 0xffffffff
    return ((h ^ (h >> 16)) & 0xffffff) / float(0x1000000)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--work', default='/tmp/okhtyrka-region')
    parser.add_argument('--inner-data', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    work = Path(args.work)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    (out / 'atlases').mkdir(exist_ok=True)
    started = time.time()
    print('loading inputs…', flush=True)

    inner = json.loads(Path(args.inner_data).read_text(encoding='utf-8'))
    inner_h = inner['terrain']['heights']
    inner_grid = inner['terrain']['grid']
    assert inner_grid == 280 and len(inner_h) == 281 and len(inner_h[0]) == 281

    dem = json.loads((work / 'region-dem.json').read_text(encoding='utf-8'))
    raw_h = dem['heights']
    assert dem['cells'] == CELLS and len(raw_h) == CELLS + 1
    # The city terrain heights are shifted to its own minimum; recover the shift by comparing
    # the shared grid vertices (region grid = 4 x city grid) and use the median (river carving
    # only affects a small fraction of vertices).
    diffs = []
    for gz in range(0, 71):
        iz = gz * 4
        for gx in range(0, 71):
            ix = gx * 4
            diffs.append(raw_h[84 + gz][84 + gx] - inner_h[iz][ix])
    offset = statistics.median(diffs)
    H = [[round(raw_h[j][i] - offset, 3) for i in range(CELLS + 1)] for j in range(CELLS + 1)]
    # Force the whole inner square (and especially its border) to the city terrain heights at
    # the shared vertices, so the two terrain meshes meet exactly.
    for gz in range(84, 155):
        for gx in range(84, 155):
            H[gz][gx] = inner_h[(gz - 84) * 4][(gx - 84) * 4]
    print(f'terrain grid {CELLS}x{CELLS}, offset {offset:.3f}, '
          f'height {min(map(min, H)):.1f}..{max(map(max, H)):.1f}', flush=True)

    def mesh_height(x, z, grid=None):
        grid = H if grid is None else grid
        gx = (x + HALF) / CELL
        gz = (z + HALF) / CELL
        ix = min(max(int(math.floor(gx)), 0), CELLS - 1)
        iz = min(max(int(math.floor(gz)), 0), CELLS - 1)
        fx = min(max(gx - ix, 0.0), 1.0)
        fz = min(max(gz - iz, 0.0), 1.0)
        h00, h10 = grid[iz][ix], grid[iz][ix + 1]
        h01, h11 = grid[iz + 1][ix], grid[iz + 1][ix + 1]
        if fz <= fx:
            return h00 + fx * (h10 - h00) + fz * (h11 - h10)
        return h00 + fz * (h01 - h00) + fx * (h11 - h01)

    def grid_normal(ix, iz):
        ix = min(max(ix, 0), CELLS)
        iz = min(max(iz, 0), CELLS)
        left = H[iz][max(ix - 1, 0)]
        right = H[iz][min(ix + 1, CELLS)]
        up = H[max(iz - 1, 0)][ix]
        down = H[min(iz + 1, CELLS)][ix]
        dx = (right - left) / (2 * CELL)
        dz = (down - up) / (2 * CELL)
        nx, ny, nz = -dx, 1.0, -dz
        length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
        return (nx / length, ny / length, nz / length)

    # School campus pad: flatten a broad disc under the adapted school model (the region mesh
    # cell is 131 m, so the pad must cover every vertex of the triangles under the campus and
    # --- OSM parse ------------------------------------------------------------------------
    osm = json.loads((work / 'osm-region.json').read_text(encoding='utf-8'))
    # Land of the villages that their road entry raises (map/sources/embankments, `village`).
    for entry in map_sources.entries('embankments'):
        village = entry.get('village')
        if not village:
            continue
        lines = [way_local(el) for el in osm['elements'] if el.get('id') in village['highway']]
        road = max(embankments.chain(lines), key=len)
        natural = [row[:] for row in H]
        before = lambda x, z: mesh_height(x, z, natural)
        junction = village['junction']
        level = before(*junction) + entry['height'] + village['above']
        for j in range(CELLS + 1):
            for i in range(CELLS + 1):
                x, z = -HALF + i * CELL, -HALF + j * CELL
                if not (abs(x) <= 4600.0 and abs(z) <= 4600.0):
                    H[j][i] = round(embankments.village_height(
                        x, z, natural[j][i], before, village['box'], level, road), 3)
        print(f"village land {entry['id']}: level {level:.2f}", flush=True)

    # blend outward). The hero model and LOD sit on site_base.
    site_base = round(mesh_height(school_site.SITE_X, school_site.SITE_Z), 2)
    for iz in range(CELLS + 1):
        zz = -HALF + iz * CELL
        for ix in range(CELLS + 1):
            xx = -HALF + ix * CELL
            d = math.hypot(xx - school_site.SITE_X, zz - school_site.SITE_Z)
            if d >= 420.0:
                continue
            if d <= 180.0:
                t = 0.0
            else:
                u = (d - 180.0) / (420.0 - 180.0)
                t = u * u * (3.0 - 2.0 * u)
            # just under the school's own floors, which stand at site_base
            H[iz][ix] = round((site_base - SCHOOL_SINK_M) * (1.0 - t) + H[iz][ix] * t, 3)
    print(f'school campus pad: base {site_base:.2f} m at ({school_site.SITE_X:.1f}, {school_site.SITE_Z:.1f})',
          flush=True)

    outer_box = box(-HALF, -HALF, HALF, HALF)
    inner_box = box(-INNER_HALF, -INNER_HALF, INNER_HALF, INNER_HALF)
    ring_box = outer_box.difference(inner_box)

    water_polys = []
    water_lines = []      # (LineString, width)
    forest_polys = []
    land_polys = []       # (kind, polygon) for the drawn minimap backdrop
    roads = []            # dict(kind, name, width, material, pts, drive)
    rails = []
    drive_roads = []      # (kind, LineString)
    region_streets = []
    osm_places = []
    raw_osm_buildings = []

    for element in osm['elements']:
        tags = element.get('tags') or {}
        etype = element.get('type')
        eid = element.get('id')
        if etype == 'node':
            x, z = xy(element['lon'], element['lat'])
            if abs(x) > HALF or abs(z) > HALF or (abs(x) <= INNER_HALF and abs(z) <= INNER_HALF):
                continue
            name = tags.get('name:uk') or tags.get('name')
            if tags.get('place') and name:
                osm_places.append({'id': f'osm/node/{eid}', 'name': name, 'x': round(x, 1), 'z': round(z, 1),
                                   'kind': 'village' if tags['place'] in ('village', 'hamlet') else 'place'})
            elif tags.get('amenity') and name:
                kind = {'place_of_worship': 'church', 'school': 'school', 'hospital': 'hospital',
                        'fuel': 'fuel'}.get(tags['amenity'], tags['amenity'])
                osm_places.append({'id': f'osm/node/{eid}', 'name': name, 'x': round(x, 1), 'z': round(z, 1),
                                   'kind': kind})
            elif tags.get('tourism') and name:
                osm_places.append({'id': f'osm/node/{eid}', 'name': name, 'x': round(x, 1), 'z': round(z, 1),
                                   'kind': 'attraction'})
            elif tags.get('natural') in ('peak', 'spring') and name:
                osm_places.append({'id': f'osm/node/{eid}', 'name': name, 'x': round(x, 1), 'z': round(z, 1),
                                   'kind': tags['natural']})
            continue
        if etype == 'way':
            pts = way_local(element)
            if len(pts) < 2:
                continue
            hw = tags.get('highway')
            if hw in ROAD_STYLE:
                width, material = ROAD_STYLE[hw]
                try:
                    line = LineString(pts)
                except Exception:
                    continue
                if line.is_empty:
                    continue
                roads.append({'kind': hw, 'name': tags.get('name:uk') or tags.get('name') or '',
                              'width': width, 'material': material, 'pts': line,
                              'drive': hw in DRIVE_ROAD_KINDS})
                continue
            rw = tags.get('railway')
            if rw in ('rail', 'light_rail', 'narrow_gauge', 'industrial'):
                rails.append(LineString(pts))
                continue
            ww = tags.get('waterway')
            if ww in ('river', 'stream', 'canal') and len(pts) >= 2:
                width = 15.0 if ww == 'river' else (8.0 if ww == 'canal' else 4.5)
                water_lines.append((LineString(pts), width))
                continue
            if tags.get('natural') in WATER_KINDS['natural'] or tags.get('landuse') in WATER_KINDS['landuse']:
                if len(pts) >= 3:
                    poly = clean_polygon(Polygon(pts))
                    if poly is not None and poly.area > 150.0:
                        water_polys.append(poly)
                continue
            if has_any(tags, FOREST_TAGS):
                if len(pts) >= 3:
                    poly = clean_polygon(Polygon(pts))
                    if poly is not None and poly.area > 400.0:
                        forest_polys.append(poly)
                if tags.get('natural') == 'water' or tags.get('landuse') in WATER_KINDS['landuse']:
                    pass
                continue
            if tags.get('building'):
                if len(pts) >= 3:
                    raw_osm_buildings.append((element, pts))
                continue
            land_kind = next((tags.get(key) for key in ('landuse', 'leisure', 'natural') if tags.get(key)), None)
            if land_kind and len(pts) >= 3:
                poly = clean_polygon(Polygon(pts))
                if poly is not None and poly.area > 150.0:
                    land_polys.append((str(land_kind), poly))
                continue
            name = tags.get('name:uk') or tags.get('name')
            if name and (tags.get('amenity') or tags.get('tourism')):
                poly_pts = Polygon(pts) if len(pts) >= 3 and Polygon(pts).area < 50000 else None
                if poly_pts is not None and not poly_pts.is_empty:
                    c = poly_pts.centroid
                    x, z = c.x, c.y
                else:
                    x, z = pts[0]
                if abs(x) > HALF or abs(z) > HALF or (abs(x) <= INNER_HALF and abs(z) <= INNER_HALF):
                    continue
                kind = {'place_of_worship': 'church', 'school': 'school', 'hospital': 'hospital',
                        'fuel': 'fuel'}.get(tags.get('amenity'), tags.get('amenity') or tags.get('tourism'))
                osm_places.append({'id': f'osm/way/{eid}', 'name': name, 'x': round(x, 1), 'z': round(z, 1),
                                   'kind': kind})
        elif etype == 'relation':
            if tags.get('type') != 'multipolygon':
                continue
            geom = relation_polygons(element)
            if geom is None:
                continue
            if tags.get('natural') in WATER_KINDS['natural'] or tags.get('landuse') in WATER_KINDS['landuse']:
                for poly in geom_polygons(geom):
                    if poly.area > 150.0:
                        water_polys.append(poly)
            elif has_any(tags, FOREST_TAGS):
                for poly in geom_polygons(geom):
                    if poly.area > 400.0:
                        forest_polys.append(poly)
            elif tags.get('building'):
                for poly in geom_polygons(geom):
                    raw_osm_buildings.append((element, list(poly.exterior.coords)[:-1]))
            else:
                land_kind = next((tags.get(key) for key in ('landuse', 'leisure', 'natural') if tags.get(key)), None)
                if land_kind:
                    for poly in geom_polygons(geom):
                        if poly.area > 150.0:
                            land_polys.append((str(land_kind), poly))

    # Clean polygon lists to the outer ring (they may overlap the city; the city package wins).
    water_polys = [p for p in water_polys if p.intersects(ring_box)]
    forest_polys = [p for p in forest_polys if p.intersects(ring_box)]
    land_polys = [(kind, p) for kind, p in land_polys if p.intersects(ring_box)]
    print(f'OSM: {len(roads)} roads, {len(rails)} rail ways, {len(water_polys)} water polygons, '
          f'{len(water_lines)} water lines, {len(forest_polys)} forest polygons, '
          f'{len(raw_osm_buildings)} OSM buildings', flush=True)

    def clip_to_ring(line):
        try:
            inter = line.intersection(ring_box)
        except Exception:
            return []
        out_lines = []
        for part in geom_lines(inter):
            if part.length < 8.0:
                continue
            coords = [(round(x, 1), round(z, 1)) for x, z in part.coords]
            if len(coords) >= 2:
                out_lines.append(coords)
        return out_lines

    region_roads = []
    for rec in roads:
        if not rec['drive']:
            continue
        for coords in clip_to_ring(rec['pts']):
            region_roads.append([rec['kind'], coords])
            if rec['name']:
                region_streets.append([rec['name'], coords])
    print(f'drive roads {len(region_roads)}, named streets {len(region_streets)}', flush=True)

    # --- raised roads: the part outside the city square (map/sources/embankments) ----------
    def outside_city(x, z):
        return abs(x) > 4600.0 or abs(z) > 4600.0

    emb_ways = {el['id']: way_local(el) for el in osm['elements']
                if el.get('type') == 'way' and 'highway' in (el.get('tags') or {})}
    emb_entries = map_sources.entries('embankments')
    emb_ids = {i for entry in emb_entries for i in entry['wayIds'] + entry.get('lanes', [])}
    emb_joints = [p for i, line in emb_ways.items() if i not in emb_ids for p in line]
    emb_parts = {}
    region_bridges = []
    emb_rails = []
    emb_decks = []
    emb_mains = []
    for entry in emb_entries:
        parts, rows, boxes, decks = embankment_build.build(
            entry, emb_ways, emb_joints, mesh_height, outside_city)
        for name, tris in parts.items():
            emb_parts.setdefault(name, []).extend(tris)
        region_bridges.extend(rows)
        emb_rails.extend(boxes)
        emb_decks.extend(decks)
        if entry.get('signs'):
            emb_mains.extend(embankments.chain([emb_ways[i] for i in entry['wayIds'] if i in emb_ways]))
    print('region embankments', len(emb_decks), 'drive rows', len(region_bridges), 'rails', len(emb_rails), flush=True)

    # Cross-layer alignment: road/water geometry here is OSM, while building footprints can
    # come from OSM or Microsoft. Keep footprints off the carriageway and out of water, and
    # away from the inner city (which owns every building touching its ±4.6 km square).
    road_corridors = [rec['pts'].buffer(rec['width'] / 2.0, cap_style=2, join_style=2)
                      for rec in roads]
    road_tree = STRtree(road_corridors) if road_corridors else None
    water_shapes = [poly if poly.is_valid else poly.buffer(0) for poly in water_polys]
    water_shapes += [line.buffer(width / 2.0, cap_style=2, join_style=2)
                     for line, width in water_lines]
    water_tree = STRtree(water_shapes) if water_shapes else None
    inner_seam = box(-INNER_HALF, -INNER_HALF, INNER_HALF, INNER_HALF)

    def building_conflict(poly, c):
        """True when a footprint belongs to the city or overlaps a road corridor / water."""
        if abs(c.x) > HALF or abs(c.y) > HALF:
            return True
        if abs(c.x) <= INNER_HALF and abs(c.y) <= INNER_HALF:
            return True
        if poly.intersects(inner_seam.buffer(0.5)):
            return True
        if school_site.in_yard(c.x, c.y, margin=2.0):
            return True  # adapted school hero owns its campus yard
        if road_tree is not None:
            centre = Point(c.x, c.y)
            for idx in road_tree.query(poly, predicate='intersects'):
                corridor = road_corridors[idx]
                piece = poly.intersection(corridor)
                if (not piece.is_empty and piece.area > 2.0) or corridor.contains(centre):
                    return True
        if water_tree is not None:
            centre = Point(c.x, c.y)
            for idx in water_tree.query(poly, predicate='intersects'):
                shape = water_shapes[idx]
                piece = poly.intersection(shape)
                if (not piece.is_empty and piece.area > 0.5) or shape.contains(centre):
                    return True
        return False

    # --- OSM + Microsoft footprints, force-aligned to mapped OSM geometry ------------------
    # 1. Load every outer Microsoft footprint first (no conflict filter yet): it is needed both
    #    for the local OSM<->Microsoft displacement field and for matching OSM buildings.
    # 2. OSM is the vector reference for contours: every usable outer OSM building is kept as
    #    its actual footprint polygon (rendered as such, not as a rotated rectangle).
    # 3. Microsoft footprints overlapping an OSM building are replaced by that OSM footprint.
    # 4. Remaining Microsoft-only footprints are shifted by the
    #    smooth local displacement field measured from the overlapping OSM<->Microsoft pairs,
    #    so village clusters stay registered to the OSM frame instead of carrying a per-village
    #    offset of several metres. After the shift they are re-checked against roads, water,
    #    the city seam and OSM footprints.
    ms_all = []
    with gzip.open(work / 'microsoft-region.jsonl.gz', 'rt', encoding='utf-8') as handle:
        for line in handle:
            try:
                feat = json.loads(line)
                ring = [xy(p[0], p[1]) for p in feat['ring']]
                if len(ring) < 4:
                    continue
                poly = Polygon(ring)
                if not poly.is_valid:
                    poly = poly.buffer(0)
                poly = clean_polygon(poly)
                if poly is None or poly.area < 8.0 or poly.area > 25000.0:
                    continue
                c = poly.centroid
                if abs(c.x) > HALF or abs(c.y) > HALF:
                    continue
                if abs(c.x) <= INNER_HALF and abs(c.y) <= INNER_HALF:
                    continue
                if poly.intersects(inner_seam.buffer(0.5)):
                    continue
                ms_all.append((poly, feat.get('height', -1.0)))
            except Exception:
                continue

    # Usable outer OSM building footprints (the OSM polygon itself is the contour reference).
    osm_all = []
    osm_dropped_conflict = 0
    for element, pts in raw_osm_buildings:
        try:
            poly = Polygon(pts)
            if not poly.is_valid:
                poly = poly.buffer(0)
            poly = clean_polygon(poly)
            if poly is None or poly.area < 8.0 or poly.area > 120000.0:
                continue
            c = poly.centroid
            if abs(c.x) <= INNER_HALF and abs(c.y) <= INNER_HALF:
                continue  # the detailed city package owns the inner square
            if building_conflict(poly, c):
                osm_dropped_conflict += 1
                continue
            tags = element.get('tags') or {}
            osm_all.append((poly, tags))
        except Exception:
            continue
    print(f'OSM outer buildings kept: {len(osm_all)} '
          f'(dropped {osm_dropped_conflict} on roads/water/seam)', flush=True)

    # Match OSM footprints to Microsoft ones: replace duplicates and measure local displacement.
    ms_geom = [p for p, _ in ms_all]
    ms_tree = STRtree(ms_geom) if ms_geom else None
    covered_ms = set()
    field_samples = []
    osm_matched = 0
    if ms_tree is not None:
        for poly, _tags in osm_all:
            hits = ms_tree.query(poly, predicate='intersects')
            best = None
            for idx in hits:
                q = ms_geom[int(idx)]
                inter = poly.intersection(q).area
                if inter <= 0.0:
                    continue
                if inter > 0.15 * q.area or q.centroid.within(poly):
                    covered_ms.add(int(idx))
                iou = inter / max(1e-9, poly.union(q).area)
                if best is None or iou > best[0]:
                    best = (iou, int(idx))
            if best is not None and best[0] > 0.08:
                q = ms_geom[best[1]]
                c_osm, c_ms = poly.centroid, q.centroid
                dx, dz = c_osm.x - c_ms.x, c_osm.y - c_ms.y
                if math.hypot(dx, dz) <= 15.0:
                    field_samples.append((c_ms.x, c_ms.y, dx, dz))
                    osm_matched += 1

    # Smooth 16 x 16 (≈2 km cells) median displacement field, filled and blurred once.
    FIELD_N = 16
    FIELD_CELL = 2.0 * HALF / FIELD_N
    buckets = defaultdict(list)
    for x, z, dx, dz in field_samples:
        ix = min(FIELD_N - 1, max(0, int((x + HALF) / FIELD_CELL)))
        iz = min(FIELD_N - 1, max(0, int((z + HALF) / FIELD_CELL)))
        buckets[(iz, ix)].append((dx, dz))
    field = np.full((FIELD_N, FIELD_N, 2), np.nan, dtype=np.float64)
    for (iz, ix), values in buckets.items():
        if len(values) >= 4:
            field[iz, ix] = (statistics.median(v[0] for v in values),
                             statistics.median(v[1] for v in values))
    if np.isnan(field[..., 0]).all():
        field[:] = (0.0, 0.0)
    # Fill empty cells from their nearest filled neighbours (iterative 8-neighbour average).
    for _ in range(FIELD_N * 2):
        if not np.isnan(field[..., 0]).any():
            break
        updated = field.copy()
        for iz in range(FIELD_N):
            for ix in range(FIELD_N):
                if not np.isnan(field[iz, ix, 0]):
                    continue
                neigh = []
                for dz in (-1, 0, 1):
                    for dx in (-1, 0, 1):
                        jz, jx = iz + dz, ix + dx
                        if 0 <= jz < FIELD_N and 0 <= jx < FIELD_N and not np.isnan(field[jz, jx, 0]):
                            neigh.append(field[jz, jx])
                if neigh:
                    updated[iz, ix] = np.mean(neigh, axis=0)
        field = updated
    smooth = field.copy()
    for iz in range(FIELD_N):
        for ix in range(FIELD_N):
            neigh = [field[iz, ix]]
            for dz in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    jz, jx = iz + dz, ix + dx
                    if 0 <= jz < FIELD_N and 0 <= jx < FIELD_N:
                        neigh.append(field[jz, jx])
            smooth[iz, ix] = np.mean(neigh, axis=0)
    field = smooth

    def field_at(x, z):
        fx = min(max((x + HALF) / FIELD_CELL - 0.5, 0.0), FIELD_N - 1.0)
        fz = min(max((z + HALF) / FIELD_CELL - 0.5, 0.0), FIELD_N - 1.0)
        ix0, iz0 = int(fx), int(fz)
        ix1, iz1 = min(ix0 + 1, FIELD_N - 1), min(iz0 + 1, FIELD_N - 1)
        tx, tz = fx - ix0, fz - iz0
        a = field[iz0, ix0] * (1 - tx) + field[iz0, ix1] * tx
        b = field[iz1, ix0] * (1 - tx) + field[iz1, ix1] * tx
        return a * (1 - tz) + b * tz

    # Microsoft-only footprints: shift by the local OSM displacement field, then re-filter.
    osm_tree = STRtree([p for p, _ in osm_all]) if osm_all else None
    ms_polys = []
    ms_dropped_conflict = 0
    ms_shifted = 0
    shifts = []
    for idx, (poly, height) in enumerate(ms_all):
        if idx in covered_ms:
            continue
        c = poly.centroid
        shift = field_at(c.x, c.y)
        dx, dz = float(shift[0]), float(shift[1])
        mag = math.hypot(dx, dz)
        if mag > 8.0:
            dx, dz = dx * 8.0 / mag, dz * 8.0 / mag
            mag = 8.0
        if mag > 0.05:
            poly = affinity.translate(poly, xoff=dx, yoff=dz)
            c = poly.centroid
            ms_shifted += 1
            shifts.append(mag)
        if building_conflict(poly, c):
            ms_dropped_conflict += 1
            continue
        if osm_tree is not None and osm_tree.query(poly, predicate='intersects').size:
            duplicate = False
            for j in osm_tree.query(poly, predicate='intersects'):
                q = osm_all[int(j)][0]
                inter = poly.intersection(q).area
                if inter > 0.2 * min(poly.area, q.area):
                    duplicate = True
                    break
            if duplicate:
                ms_dropped_conflict += 1
                continue
        ms_polys.append((poly, height))
    field_mag = np.hypot(field[..., 0], field[..., 1])
    print(f'Microsoft outer matched to OSM: {len(covered_ms)} replaced, {osm_matched} displacement pairs; '
          f'field median {float(np.median(field_mag)):.2f} m, max {float(field_mag.max()):.2f} m', flush=True)
    print(f'Microsoft-only footprints kept: {len(ms_polys)}; shifted {ms_shifted} '
          f'(median {statistics.median(shifts) if shifts else 0.0:.2f} m), '
          f'dropped {ms_dropped_conflict} after alignment on roads/water/seam', flush=True)

    # Batch minimum rotated rectangles for collision rows and building bases.
    all_polys = [p for p, _ in osm_all] + [p for p, _ in ms_polys]
    if all_polys:
        arr = np.array(all_polys, dtype=object)
        rects = minimum_rotated_rectangle(arr)
    else:
        rects = []
    corners_list = []
    if len(all_polys):
        coords, idx = get_coordinates(rects, return_index=True)
        for k in range(len(all_polys)):
            sel = coords[idx == k]
            if len(sel) >= 5:
                c4 = sel[:4]
            elif len(sel) == 4:
                c4 = sel
            else:
                minx, minz, maxx, maxz = all_polys[k].bounds
                c4 = np.array([(minx, minz), (maxx, minz), (maxx, maxz), (minx, maxz)])
            corners_list.append([(float(x), float(z)) for x, z in c4])

    buildings = []
    n_osm = len(osm_all)
    for idx_b, (poly, corners) in enumerate(zip(all_polys, corners_list)):
        cx = sum(p[0] for p in corners) / 4.0
        cz = sum(p[1] for p in corners) / 4.0
        area = poly.area
        is_osm = idx_b < n_osm
        if is_osm:
            tags = osm_all[idx_b][1]
            levels = tags.get('building:levels')
            htag = tags.get('height')
            try:
                levels = float(str(levels).replace(',', '.')) if levels else None
            except ValueError:
                levels = None
            try:
                htag = float(str(htag).replace(',', '.')) if htag else None
            except ValueError:
                htag = None
            if htag:
                wall_h = max(3.0, min(30.0, htag))
            elif levels:
                wall_h = max(3.0, min(30.0, levels * 3.0 + 1.0))
            else:
                wall_h = 4.5 if area < 100 else 6.0
            simp = poly.simplify(0.45, preserve_topology=True)
            ring = [(float(x), float(z)) for x, z in list(simp.exterior.coords)[:-1]]
            if len(ring) < 3:
                ring = corners
        else:
            tags = None
            ring = corners
            if area < 35:
                wall_h = 3.4
            elif area < 80:
                wall_h = 4.4
            elif area < 170:
                wall_h = 5.6
            elif area < 420:
                wall_h = 7.2
            elif area < 1600:
                wall_h = 9.5
            else:
                wall_h = 12.5
            wall_h += (hash01(cx, cz, 3) - 0.5) * 1.4
        base = min(mesh_height(x, z) for x, z in ring) - 0.15
        top = base + max(2.4, wall_h)
        wh = hash01(cx, cz, 5)
        wall_mat = ('region_wall_a', 'region_wall_b', 'region_wall_c')[
            min(2, int(wh * 3.0))]
        roof_mat = ('region_roof_a', 'region_roof_b', 'region_roof_c', 'region_roof_d')[
            min(3, int(hash01(cx, cz, 7) * 4.0))]
        buildings.append({
            'corners': corners, 'ring': ring, 'cx': cx, 'cz': cz, 'base': base, 'top': top,
            'wall': wall_mat, 'roof': roof_mat, 'source': 'osm' if is_osm else 'microsoft',
        })
    fruit_trees, village_fences = village_yards.dress(buildings, all_polys, osm_all, map_sources.entries('villages'),
                         [(rec['pts'], rec['width']) for rec in roads], road_corridors + water_shapes, mesh_height)
    print(f'outer buildings: {len(buildings)} (OSM snapped {n_osm}, Microsoft aligned {len(ms_polys)})',
          flush=True)

    # --- forest canopy samples ------------------------------------------------------------
    forest_union = unary_union(forest_polys).intersection(ring_box) if forest_polys else None
    tree_points = []
    if forest_union is not None and not forest_union.is_empty:
        step = 92.0
        xs = np.arange(-HALF + step / 2, HALF, step)
        zs = np.arange(-HALF + step / 2, HALF, step)
        xx, zz = np.meshgrid(xs, zs)
        flat_x = xx.ravel()
        flat_z = zz.ravel()
        mask = contains_xy(forest_union, flat_x, flat_z)
        flat_x = flat_x[mask]
        flat_z = flat_z[mask]
        candidates = []
        for k in range(len(flat_x)):
            x = float(flat_x[k]) + (hash01(flat_x[k], flat_z[k], 11) - 0.5) * step * 0.8
            z = float(flat_z[k]) + (hash01(flat_x[k], flat_z[k], 12) - 0.5) * step * 0.8
            if forest_union.contains(Point(x, z)):
                candidates.append((x, z))
        # Cap the number of cones so far-away forest is still readable without bloating tiles.
        TREE_CAP = 14000
        if len(candidates) > TREE_CAP:
            stride = len(candidates) / TREE_CAP
            candidates = [candidates[int(k * stride)] for k in range(TREE_CAP)]
        for x, z in candidates:
            if school_site.in_yard(x, z, margin=2.0):
                continue
            h = 8.0 + hash01(x, z, 13) * 8.0
            r = 2.8 + hash01(x, z, 14) * 2.0
            tree_points.append((x, z, mesh_height(x, z), h, r,
                                'region_tree_a' if hash01(x, z, 15) < 0.55 else 'region_tree_b'))
    on_road = road_trees.on_carriageway([(t[0], t[1]) for t in tree_points], road_corridors)
    print(f'forest tree cones: {len(tree_points)}, on a roadway {sum(on_road)}', flush=True)
    tree_points = [t for t, gone in zip(tree_points, on_road) if not gone]
    near_deck = {(int(n[0] // 8) + i, int(n[1] // 8) + j)
                 for deck in emb_decks for n in deck for i in (-1, 0, 1) for j in (-1, 0, 1)}
    tree_points = [t for t in tree_points if (int(t[0] // 8), int(t[1] // 8)) not in near_deck]
    region_trees = region_tree_rows(tree_points) if OKH_INSTANCED_TREES else []
    if region_trees:
        canopy_chm = fetch_meta_canopy.load_canopy(CANOPY_CHM_PATH)
        if canopy_chm is not None:
            canopy_stats = fetch_meta_canopy.apply_canopy_heights(region_trees, canopy_chm)
            heights = canopy_stats.pop('heights', [])
            if heights:
                canopy_stats['height_mean_m'] = round(sum(heights) / len(heights), 2)
            print('region canopy trees', canopy_stats, flush=True)
    if OKH_INSTANCED_TREES:  # after the canopy heights: an orchard is not a forest
        linden = TREE_SPECIES.index('linden')
        base_h = fetch_meta_canopy.TREE_SPECIES_BASE_HEIGHT_M[linden]
        region_trees += [[x, mesh_height(x, z), z, h / base_h, linden, instanced_tree_yaw(x, z)]
                         for x, z, h in fruit_trees]

    # --- geotagged photos atlas + boards --------------------------------------------------
    photo_payload = json.loads((work / 'region-photos.json').read_text(encoding='utf-8'))
    photos = []
    for rec in photo_payload.get('photos', []):
        x, z = rec.get('x'), rec.get('z')
        if not isinstance(x, (int, float)) or not isinstance(z, (int, float)):
            continue
        if abs(x) > HALF or abs(z) > HALF:
            continue
        if abs(x) <= INNER_HALF and abs(z) <= INNER_HALF:
            continue
        photos.append(rec)
    # Deduplicate same-location duplicate shots (e.g. several ISS frames at one coordinate) into
    # a row of boards, preserving every photo in the atlas and attribution file.
    atlas_uri = None
    atlas_sha = None
    photo_boards = []
    villages = [(el['tags']['name'], *xy(el['lon'], el['lat'])) for el in osm['elements']
                if el.get('type') == 'node' and (el.get('tags') or {}).get('place') == 'village'
                and el['tags'].get('name')]
    signs = village_signs.places(emb_mains, village_signs.turnoffs(
        list(emb_ways.values()), villages, emb_mains))
    signs = [sign for sign in signs if outside_city(sign[0], sign[1])]
    sign_boards = []
    print('village signs', [(sign[4], round(sign[0]), round(sign[1]), sign[5]) for sign in signs], flush=True)
    if photos:
        cols = int(math.ceil(math.sqrt(len(photos) + len(signs))))
        cell = 2048 // cols
        atlas_size = cell * cols
        atlas_img = Image.new('RGB', (atlas_size, atlas_size), (26, 28, 24))
        for idx_p, rec in enumerate(photos):
            col, row = idx_p % cols, idx_p // cols
            thumb_rel = rec.get('thumbFile')
            tile_img = None
            if thumb_rel and (work / thumb_rel).exists():
                try:
                    tile_img = Image.open(work / thumb_rel).convert('RGB')
                except Exception:
                    tile_img = None
            if tile_img is not None:
                tile_img.thumbnail((cell, cell), Image.LANCZOS)
                ox = col * cell + (cell - tile_img.width) // 2
                oy = row * cell + (cell - tile_img.height) // 2
                atlas_img.paste(tile_img, (ox, oy))
            rec['_cell'] = (col * cell / atlas_size, row * cell / atlas_size,
                            (col + 1) * cell / atlas_size, (row + 1) * cell / atlas_size)
        for idx_s, (sx, sz, dx, dz, name, arrow) in enumerate(signs):
            col, row = (len(photos) + idx_s) % cols, (len(photos) + idx_s) // cols
            atlas_img.paste(village_signs.draw(name, arrow, cell), (col * cell, row * cell))
            sign_boards.append((sx, sz, dx, dz, (col * cell / atlas_size, row * cell / atlas_size,
                                                 (col + 1) * cell / atlas_size,
                                                 (row + 0.5) * cell / atlas_size)))
        atlas_path = out / 'photo-atlas.jpg'
        atlas_img.save(atlas_path, quality=80, optimize=True)
        atlas_bytes = atlas_path.read_bytes()
        atlas_sha = hashlib.sha256(atlas_bytes).hexdigest()[:16]
        atlas_uri = f'atlases/{atlas_sha}.jpg'
        (out / 'atlases' / f'{atlas_sha}.jpg').write_bytes(atlas_bytes)
        atlas_path.unlink(missing_ok=True)
        # Place boards, offset duplicates at the same spot.
        seen_pos = {}
        for rec in photos:
            x, z = float(rec['x']), float(rec['z'])
            key = (round(x / 25.0), round(z / 25.0))
            count = seen_pos.get(key, 0)
            seen_pos[key] = count + 1
            yaw = hash01(x, z, 21) * math.pi * 2.0
            off = (count % 5) * 2.5 - 5.0
            bx = x + math.cos(yaw) * off
            bz = z - math.sin(yaw) * off
            photo_boards.append((bx, bz, yaw, rec['_cell']))

    photo_places = []
    for rec in photos:
        title = rec.get('title', '')
        name = title[5:] if title.startswith('File:') else title
        photo_places.append({
            'id': f"photo/{rec.get('pageid') or title}",
            'name': name[:90],
            'x': round(float(rec['x']), 1), 'z': round(float(rec['z']), 1),
            'kind': 'photo',
            'author': rec.get('author') or '',
            'license': rec.get('license') or '',
            'url': rec.get('descriptionUrl') or '',
        })
    print(f'geotagged outer photos: {len(photos)} boards, atlas {atlas_uri}', flush=True)

    # --- bucket features into outer region tiles -----------------------------------------
    tile_buckets = {(i, j): {'roads': [], 'rails': [], 'water_polys': [], 'water_lines': [], 'embankment': [], 'signs': [],
                             'buildings': [], 'trees': [], 'photos': []}
                    for i in range(GRID) for j in range(GRID) if not is_inner_tile(i, j)}

    def add_bucket(kind, geom_bbox, item):
        minx, minz, maxx, maxz = geom_bbox
        ir, jr = tile_range_for_bbox(minx, maxz, maxx, minz)
        for i in ir:
            for j in jr:
                bucket = tile_buckets.get((i, j))
                if bucket is not None:
                    bucket[kind].append(item)

    for rec in roads:
        add_bucket('roads', rec['pts'].bounds, rec)
    if True:
        for kind, tris in emb_parts.items():
            for tri in tris:
                i = int(math.floor((sum(p[0] for p in tri) / 3 + HALF) / TILE_M))
                j = int(math.floor((sum(p[2] for p in tri) / 3 + HALF) / TILE_M))
                if (i, j) in tile_buckets:
                    tile_buckets[(i, j)]['embankment'].append((kind, tri))
    for line in rails:
        add_bucket('rails', line.bounds, line)
    for poly in water_polys:
        add_bucket('water_polys', poly.bounds, poly)
    for line, width in water_lines:
        add_bucket('water_lines', line.bounds, (line, width))
    for b in buildings:
        xs = [p[0] for p in b['corners']]
        zs = [p[1] for p in b['corners']]
        # centroid tile only: the small box must not be duplicated across neighbouring tiles
        i = max(0, min(GRID - 1, int(math.floor((b['cx'] + HALF) / TILE_M))))
        j = max(0, min(GRID - 1, int(math.floor((b['cz'] + HALF) / TILE_M))))
        if not is_inner_tile(i, j):
            tile_buckets[(i, j)]['buildings'].append(b)
    if not OKH_INSTANCED_TREES:
        for tree in tree_points:
            x, z = tree[0], tree[1]
            i = max(0, min(GRID - 1, int(math.floor((x + HALF) / TILE_M))))
            j = max(0, min(GRID - 1, int(math.floor((z + HALF) / TILE_M))))
            if not is_inner_tile(i, j):
                tile_buckets[(i, j)]['trees'].append(tree)
    for bx, bz, yaw, celluv in photo_boards:
        i = max(0, min(GRID - 1, int(math.floor((bx + HALF) / TILE_M))))
        j = max(0, min(GRID - 1, int(math.floor((bz + HALF) / TILE_M))))
        if not is_inner_tile(i, j):
            tile_buckets[(i, j)]['photos'].append((bx, bz, yaw, celluv))
    for sign in sign_boards:
        i = int(math.floor((sign[0] + HALF) / TILE_M))
        j = int(math.floor((sign[1] + HALF) / TILE_M))
        if (i, j) in tile_buckets:
            tile_buckets[(i, j)]['signs'].append(sign)

    # --- adapted school LOD (embedded in the site tile) -----------------------------------
    SCHOOL_TILE = (int((school_site.SITE_X + HALF) // TILE_M),
                   int((school_site.SITE_Z + HALF) // TILE_M))
    LOD_SWATCH = {'wall': (0.25, 0.25), 'roof': (0.75, 0.25),
                  'yard': (0.25, 0.75), 'trim': (0.75, 0.75)}

    def school_lod_jpeg():
        """2x2 swatch atlas for the low-poly school LOD (wall/roof/yard/trim)."""
        import io as _io
        img = Image.new('RGB', (64, 64), (232, 228, 217))
        d = ImageDraw.Draw(img)
        d.rectangle((0, 0, 31, 31), fill=(232, 228, 217))   # wall, cream plaster
        d.rectangle((32, 0, 63, 31), fill=(92, 96, 102))    # roof, dark slate
        d.rectangle((0, 32, 31, 63), fill=(123, 139, 111))  # yard / planted ground
        d.rectangle((32, 32, 63, 63), fill=(150, 166, 180)) # trim / glazing band
        buf = _io.BytesIO()
        img.save(buf, format='JPEG', quality=88)
        return buf.getvalue()

    def add_school_lod(mesh, site_base_y):
        def wp(lx, ly, lz):
            wx, wz = school_site.school_to_world(lx, lz)
            return (wx, school_site.world_y(ly, site_base_y), wz)

        def quad(pts, swatch, desired):
            uv = LOD_SWATCH[swatch]
            if desired[1] == 0.0:
                dx, dz = desired[0], desired[2]
                wx = school_site.COS_YAW * dx - school_site.SIN_YAW * dz
                wz = school_site.SIN_YAW * dx + school_site.COS_YAW * dz
                desired = (wx, 0.0, wz)
            add_flat_tri(mesh, pts[0], pts[1], pts[2], desired, uv=(uv, uv, uv))
            add_flat_tri(mesh, pts[0], pts[2], pts[3], desired, uv=(uv, uv, uv))

        for x0, x1, z0, z1, y0, y1 in school_site.WINGS:
            quad([wp(x0, y0, z0), wp(x1, y0, z0), wp(x1, y1, z0), wp(x0, y1, z0)], 'wall', (0, 0, -1))
            quad([wp(x0, y0, z1), wp(x1, y0, z1), wp(x1, y1, z1), wp(x0, y1, z1)], 'wall', (0, 0, 1))
            quad([wp(x0, y0, z0), wp(x0, y0, z1), wp(x0, y1, z1), wp(x0, y1, z0)], 'wall', (-1, 0, 0))
            quad([wp(x1, y0, z0), wp(x1, y0, z1), wp(x1, y1, z1), wp(x1, y1, z0)], 'wall', (1, 0, 0))
            quad([wp(x0, y1, z0), wp(x1, y1, z0), wp(x1, y1, z1), wp(x0, y1, z1)], 'roof', (0, 1, 0))
        x0, x1 = school_site.YARD_X0, school_site.YARD_X1
        z0, z1 = school_site.YARD_Z0, school_site.YARD_Z1
        gy = school_site.GROUND_Y + 0.05
        quad([wp(x0, gy, z0), wp(x1, gy, z0), wp(x1, gy, z1), wp(x0, gy, z1)], 'yard', (0, 1, 0))
        # glazing bands on the two long south-wing faces (trim swatch), slightly proud of the wall.
        for zface, dz in ((-3.9, -0.06), (13.4, 0.06)):
            for yb, yt in ((1.0, 2.9), (4.4, 6.3)):
                quad([wp(-40.0, yb, zface + dz), wp(23.0, yb, zface + dz),
                      wp(23.0, yt, zface + dz), wp(-40.0, yt, zface + dz)], 'trim', (0, 0, -1 if dz < 0 else 1))

    lod_jpeg = school_lod_jpeg()

    # --- tile meshes ----------------------------------------------------------------------
    chunk_entries = []
    report_rows = []
    sentinel_dir = work / 'region-sentinel-tiles'

    def add_terrain_cell(meshes, ix, iz, terrain_mesh, tile_mesh, vcache):
        x0 = -HALF + ix * CELL
        z0 = -HALF + iz * CELL
        x1 = x0 + CELL
        z1 = z0 + CELL
        # whether this cell touches the inner city border and must follow the city's 33 m seam
        seam = None
        if ix == 83 and 84 <= iz <= 153:
            seam = ('west', iz)
        elif ix == 154 and 84 <= iz <= 153:
            seam = ('east', iz)
        elif iz == 83 and 84 <= ix <= 153:
            seam = ('north', ix)
        elif iz == 154 and 84 <= ix <= 153:
            seam = ('south', ix)

        def vpos(x, z, h, normal=None):
            key = (round(x, 4), round(z, 4))
            got = vcache.get(key)
            if got is not None:
                return got
            gx = (x + HALF) / CELL
            gz = (z + HALF) / CELL
            n = normal or grid_normal(int(round(gx)), int(round(gz)))
            idx_v = terrain_mesh.vertex((x, h, z), n, ((x - tile_x0) / TILE_M, (z - tile_z0) / TILE_M))
            vcache[key] = idx_v
            return idx_v

        if seam is None:
            h00 = H[iz][ix]
            h10 = H[iz][ix + 1]
            h11 = H[iz + 1][ix + 1]
            h01 = H[iz + 1][ix]
            a = vpos(x0, z0, h00)
            b = vpos(x1, z0, h10)
            c = vpos(x1, z1, h11)
            d = vpos(x0, z1, h01)
            # upward winding: a,d,c and a,c,b? check with vector math: a->c->b gives +Y
            terrain_mesh.tri(a, c, b)
            terrain_mesh.tri(a, d, c)
            return

        # Refined cell along the inner seam: 4 sub-edges (core cell 920/7 / 4 = 920/28 m).
        kind, k = seam
        sub = CELL / 4.0

        def tri_idx_up(pa, ia, pb, ib, pc, ic):
            ny = (pb[1] - pa[1]) * (pc[0] - pa[0]) - (pb[0] - pa[0]) * (pc[1] - pa[1])
            if ny >= 0:
                terrain_mesh.tri(ia, ib, ic)
            else:
                terrain_mesh.tri(ia, ic, ib)

        if kind in ('west', 'east'):
            inner_x_idx = 0 if kind == 'west' else 280
            inner_z_base = (k - 84) * 4
            edge_x = x1 if kind == 'west' else x0
            opp_x = x0 if kind == 'west' else x1
            edge = []
            for s in range(5):
                zz = z0 + s * sub
                hh = inner_h[inner_z_base + s][inner_x_idx]
                edge.append(((edge_x, zz), vpos(edge_x, zz, hh)))
            hx0 = H[iz][ix if opp_x == x0 else ix + 1]
            hx1 = H[iz + 1][ix if opp_x == x0 else ix + 1]
            b0 = ((opp_x, z0), vpos(opp_x, z0, hx0))
            b1 = ((opp_x, z1), vpos(opp_x, z1, hx1))
            for s in range(4):
                tri_idx_up(b0[0], b0[1], edge[s][0], edge[s][1], edge[s + 1][0], edge[s + 1][1])
            tri_idx_up(b0[0], b0[1], edge[4][0], edge[4][1], b1[0], b1[1])
        else:
            inner_z_idx = 0 if kind == 'north' else 280
            inner_x_base = (k - 84) * 4
            edge_z = z1 if kind == 'north' else z0
            opp_z = z0 if kind == 'north' else z1
            edge = []
            for s in range(5):
                xx = x0 + s * sub
                hh = inner_h[inner_z_idx][inner_x_base + s]
                edge.append(((xx, edge_z), vpos(xx, edge_z, hh)))
            hb0 = H[iz if opp_z == z0 else iz + 1][ix]
            hb1 = H[iz if opp_z == z0 else iz + 1][ix + 1]
            b0 = ((x0, opp_z), vpos(x0, opp_z, hb0))
            b1 = ((x1, opp_z), vpos(x1, opp_z, hb1))
            for s in range(4):
                tri_idx_up(b0[0], b0[1], edge[s][0], edge[s][1], edge[s + 1][0], edge[s + 1][1])
            tri_idx_up(b0[0], b0[1], edge[4][0], edge[4][1], b1[0], b1[1])

    for j in range(GRID):
        for i in range(GRID):
            if is_inner_tile(i, j):
                continue
            tile_x0 = -HALF + i * TILE_M
            tile_z0 = -HALF + j * TILE_M
            tile_box = box(tile_x0, tile_z0, tile_x0 + TILE_M, tile_z0 + TILE_M)
            bucket = tile_buckets[(i, j)]
            meshes = {}
            terrain_mesh = MeshData()
            meshes['terrain'] = terrain_mesh
            vcache = {}
            gx0 = i * 14
            gz0 = j * 14
            for lz in range(14):
                for lx in range(14):
                    add_terrain_cell(meshes, gx0 + lx, gz0 + lz, terrain_mesh, terrain_mesh, vcache)
            # sanity: terrain indices are upward; add_terrain_cell used explicit order

            for sx, sz, dx, dz, (u0, v0, u1, v1) in bucket['signs']:
                right = (-dz, dx)
                # on the shoulder of the deck: the highest drive row right there
                near = min((n for deck in emb_decks for n in deck), key=lambda n: (n[0] - sx) ** 2 + (n[1] - sz) ** 2)
                base = near[2]
                cx, cz = sx + right[0] * 8.3, sz + right[1] * 8.3
                wp = lambda side, y, back=0.0: (cx + right[0] * side + dx * back, base + y, cz + right[1] * side + dz * back)
                face = meshes.setdefault('region_photo_board', MeshData())
                normal = (-dx, 0.0, -dz)
                corners = [(wp(-1.5, 1.4), (u0, v1)), (wp(1.5, 1.4), (u1, v1)),
                           (wp(1.5, 2.9), (u1, v0)), (wp(-1.5, 2.9), (u0, v0))]
                for a, b, c in ((0, 1, 2), (0, 2, 3)):
                    tri = [corners[a], corners[b], corners[c]]
                    add_flat_tri(face, *(p for p, _ in tri), normal, uv=[u for _, u in tri])
                back_mesh = meshes.setdefault('region_rail_guard', MeshData())
                add_flat_tri(back_mesh, wp(-1.5, 1.4, 0.04), wp(1.5, 1.4, 0.04), wp(1.5, 2.9, 0.04), (dx, 0, dz))
                add_flat_tri(back_mesh, wp(-1.5, 1.4, 0.04), wp(1.5, 2.9, 0.04), wp(-1.5, 2.9, 0.04), (dx, 0, dz))
                for side in (-1.1, 1.1):
                    for k in (-1, 1):
                        add_flat_tri(back_mesh, wp(side - 0.06, -2.5, 0.08 * k), wp(side + 0.06, -2.5, 0.08 * k),
                                     wp(side + 0.06, 1.5, 0.08 * k), (dx * k, 0, dz * k))
                        add_flat_tri(back_mesh, wp(side - 0.06, -2.5, 0.08 * k), wp(side + 0.06, 1.5, 0.08 * k),
                                     wp(side - 0.06, 1.5, 0.08 * k), (dx * k, 0, dz * k))

            for kind, tri in bucket['embankment']:
                if kind == 'slope':  # the slopes wear the field picture they grow out of
                    add_up_tri(terrain_mesh, *tri, uv=[((p[0] - tile_x0) / TILE_M, (p[2] - tile_z0) / TILE_M)
                                                       for p in tri])
                    continue
                mesh = meshes.setdefault(EMBANKMENT_MATERIALS[kind], MeshData())
                if kind in ('asphalt', 'shoulder', 'line'):
                    add_up_tri(mesh, *tri)
                else:  # walls and posts keep their own winding
                    add_flat_tri(mesh, *tri, face_normal(*tri))

            # roads
            for rec in bucket['roads']:
                clipped = rec['pts'].intersection(tile_box)
                for part in geom_lines(clipped):
                    if part.length < 2.5:
                        continue
                    part = part.segmentize(75.0)
                    pts = list(part.coords)
                    edges = ribbon_segments(pts, rec['width'])
                    mesh = meshes.setdefault(rec['material'], MeshData())
                    lift = {'region_road_major': 0.34, 'region_road_minor': 0.28,
                            'region_road_service': 0.22}[rec['material']]
                    prev = None
                    for idx_p, (l, r) in enumerate(edges):
                        pl = (l[0], mesh_height(l[0], l[1]) + lift, l[1])
                        pr = (r[0], mesh_height(r[0], r[1]) + lift, r[1])
                        if prev is not None:
                            pl0, pr0 = prev
                            add_up_tri(mesh, pl0, pr0, pr)
                            add_up_tri(mesh, pl0, pr, pl)
                        prev = (pl, pr)
            # rails
            for line in bucket['rails']:
                clipped = line.intersection(tile_box)
                for part in geom_lines(clipped):
                    if part.length < 2.0:
                        continue
                    part = part.segmentize(70.0)
                    pts = list(part.coords)
                    edges = ribbon_segments(pts, 3.8)
                    mesh = meshes.setdefault('region_rail', MeshData())
                    prev = None
                    for idx_p, (l, r) in enumerate(edges):
                        pl = (l[0], mesh_height(l[0], l[1]) + 0.24, l[1])
                        pr = (r[0], mesh_height(r[0], r[1]) + 0.24, r[1])
                        if prev is not None:
                            pl0, pr0 = prev
                            add_up_tri(mesh, pl0, pr0, pr)
                            add_up_tri(mesh, pl0, pr, pl)
                        prev = (pl, pr)
            # water polygons
            for poly in bucket['water_polys']:
                for part in clip_polygons_to_tile(poly, tile_box):
                    mesh = meshes.setdefault('region_water', MeshData())
                    for tri in triangulate_polygon(part):
                        a = (tri[0][0], mesh_height(tri[0][0], tri[0][1]) + 0.16, tri[0][1])
                        b = (tri[1][0], mesh_height(tri[1][0], tri[1][1]) + 0.16, tri[1][1])
                        c = (tri[2][0], mesh_height(tri[2][0], tri[2][1]) + 0.16, tri[2][1])
                        add_up_tri(mesh, a, b, c)
            # water lines
            for line, width in bucket['water_lines']:
                clipped = line.intersection(tile_box)
                for part in geom_lines(clipped):
                    if part.length < 2.0:
                        continue
                    part = part.segmentize(65.0)
                    pts = list(part.coords)
                    edges = ribbon_segments(pts, width)
                    mesh = meshes.setdefault('region_water', MeshData())
                    prev = None
                    for idx_p, (l, r) in enumerate(edges):
                        pl = (l[0], mesh_height(l[0], l[1]) + 0.20, l[1])
                        pr = (r[0], mesh_height(r[0], r[1]) + 0.20, r[1])
                        if prev is not None:
                            pl0, pr0 = prev
                            add_up_tri(mesh, pl0, pr0, pr)
                            add_up_tri(mesh, pl0, pr, pl)
                        prev = (pl, pr)
            # buildings: actual OSM footprint rings or aligned Microsoft rotated rectangles
            for b in bucket['buildings']:
                if 'village' in b:
                    for material, triangles in b['village'].items():
                        mesh = meshes.setdefault(material, MeshData())
                        for p0, p1, p2, outward, uv in triangles:
                            add_flat_tri(mesh, p0, p1, p2, outward, uv)
                    continue
                ring = b.get('ring') or b['corners']
                base, top = b['base'], b['top']
                wall_mesh = meshes.setdefault(b['wall'], MeshData())
                roof_mesh = meshes.setdefault(b['roof'], MeshData())
                n = len(ring)
                signed_area = sum(ring[k][0] * ring[(k + 1) % n][1]
                                  - ring[(k + 1) % n][0] * ring[k][1] for k in range(n))
                orient = 1.0 if signed_area >= 0 else -1.0
                for k in range(n):
                    ax, az = ring[k]
                    bx, bz = ring[(k + 1) % n]
                    a0 = (ax, base, az)
                    b0 = (bx, base, bz)
                    b1 = (bx, top, bz)
                    a1 = (ax, top, az)
                    ex, ez = bx - ax, bz - az
                    nx, nz = orient * ez, -orient * ex
                    length = math.hypot(nx, nz) or 1.0
                    nrm = (nx / length, 0.0, nz / length)
                    add_flat_tri(wall_mesh, a0, b0, b1, nrm)
                    add_flat_tri(wall_mesh, a0, b1, a1, nrm)
                for tri in triangulate_ring(ring):
                    add_up_tri(roof_mesh,
                               (tri[0][0], top, tri[0][1]),
                               (tri[1][0], top, tri[1][1]),
                               (tri[2][0], top, tri[2][1]))
            # trees: 6-sided cones
            for (x, z, base, height, radius, mat) in bucket['trees']:
                mesh = meshes.setdefault(mat, MeshData())
                tip = (x, base + height, z)
                pts = []
                for s in range(6):
                    ang = 2 * math.pi * s / 6.0
                    px, pz = x + math.cos(ang) * radius, z + math.sin(ang) * radius
                    pts.append((px, base, pz))
                for s in range(6):
                    p0 = pts[s]
                    p1 = pts[(s + 1) % 6]
                    mid = ((p0[0] + p1[0]) / 2 - x, 0.0, (p0[2] + p1[2]) / 2 - z)
                    n = face_normal(p0, p1, tip)
                    if n[0] * mid[0] + n[2] * mid[2] < 0:
                        p0, p1 = p1, p0
                        n = (-n[0], -n[1], -n[2])
                    i0 = mesh.vertex(p0, n)
                    i1 = mesh.vertex(p1, n)
                    i2 = mesh.vertex(tip, n)
                    mesh.tri(i0, i1, i2)
            # photo boards
            for bx, bz, yaw, (u0, v0, u1, v1) in bucket['photos']:
                base = mesh_height(bx, bz)
                # post: simple vertical box (2 visible quads)
                post_mesh = meshes.setdefault('region_photo_post', MeshData())
                px, pz = 0.09, 0.09
                for dx, dz, nx, nz in ((px, 0, 1, 0), (-px, 0, -1, 0), (0, pz, 0, 1), (0, -pz, 0, -1)):
                    if nx:
                        c0 = (bx + dx, base, bz - pz)
                        c1 = (bx + dx, base, bz + pz)
                    else:
                        c0 = (bx - px, base, bz + dz)
                        c1 = (bx + px, base, bz + dz)
                    c2 = (c1[0], base + 2.7, c1[2])
                    c3 = (c0[0], base + 2.7, c0[2])
                    add_flat_tri(post_mesh, c0, c1, c2, (nx, 0, nz))
                    add_flat_tri(post_mesh, c0, c2, c3, (nx, 0, nz))
                board_mesh = meshes.setdefault('region_photo_board', MeshData())
                bw, bh = 1.0, 0.72
                cs, sn = math.cos(yaw), math.sin(yaw)
                right = (cs, -sn)
                left = (-cs, sn)
                y0 = base + 2.4
                y1 = y0 + 2 * bh
                # two-sided board with explicit +normal; material doubleSided
                n = (sn, 0.0, cs)
                p0 = (bx + left[0] * bw, y0, bz + left[1] * bw)
                p1 = (bx + right[0] * bw, y0, bz + right[1] * bw)
                p2 = (bx + right[0] * bw, y1, bz + right[1] * bw)
                p3 = (bx + left[0] * bw, y1, bz + left[1] * bw)
                p1 = (bx + right[0] * bw, y0, bz + right[1] * bw)
                p2 = (bx + right[0] * bw, y1, bz + right[1] * bw)
                # choose winding so cross normal matches n
                uv = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
                tri1 = [(p0, uv[0]), (p1, uv[1]), (p2, uv[2])]
                tri2 = [(p0, uv[0]), (p2, uv[2]), (p3, uv[3])]
                for tri in (tri1, tri2):
                    back = face_normal(tri[0][0], tri[1][0], tri[2][0])
                    if back[0] * n[0] + back[2] * n[2] < 0:
                        tri = [tri[0], tri[2], tri[1]]
                        nn = (-back[0], -back[1], -back[2])
                    else:
                        nn = back
                    ids = [board_mesh.vertex(p, nn, u) for p, u in tri]
                    board_mesh.tri(*ids)

            extra_images = None
            node_names = None
            if (i, j) == SCHOOL_TILE:
                add_school_lod(meshes.setdefault('region_school_lod', MeshData()), site_base)
                extra_images = {'region_school_lod': lod_jpeg}
                node_names = {'region_school_lod': school_site.LOD_NODE}
            # drop empty meshes
            meshes = {k: m for k, m in meshes.items() if m.tri_count() > 0}
            terrain_jpeg = None
            sentinel_path = sentinel_dir / f'{i}_{j}.jpg'
            if sentinel_path.exists():
                terrain_jpeg = sentinel_path.read_bytes()
            glb_path = out / f'region-{i}_{j}.glb'
            write_glb(glb_path, meshes, terrain_jpeg=terrain_jpeg,
                      atlas_uri=atlas_uri if 'region_photo_board' in meshes else None,
                      extra_images=extra_images, node_names=node_names)
            triangles = sum(m.tri_count() for m in meshes.values())
            size = glb_path.stat().st_size
            bounds = [tile_x0, tile_z0, tile_x0 + TILE_M, tile_z0 + TILE_M]
            cid = f'r{i}_{j}'
            entry = {
                'id': cid,
                'glb': glb_path.name,
                'centre': [tile_x0 + TILE_M / 2.0, tile_z0 + TILE_M / 2.0],
                'bytes': size,
                'triangles': triangles,
                'bounds': bounds,
            }
            chunk_entries.append(entry)
            report_rows.append({
                'id': cid, 'bytes': size, 'triangles': triangles,
                'budget': {'tier': 'low', 'bytesMax': 2550000, 'trianglesMax': 102000,
                           'ok': size <= 2550000 and triangles <= 102000},
            })
        process = (j + 1) * GRID
        if j % 2 == 1 or j == GRID - 1:
            print(f'tiles row {j + 1}/{GRID} ({len(chunk_entries)} region tiles)', flush=True)

    # --- minimap: drawn from OSM, Microsoft footprints and photos (no satellite imagery) -----
    MINIMAP_PX = 8192
    MINIMAP_BG = (49, 60, 41)
    LAND_FILL = {
        'forest': (32, 47, 31), 'wood': (32, 47, 31), 'scrub': (44, 60, 38), 'heath': (64, 64, 44),
        'farmland': (72, 78, 50), 'meadow': (62, 74, 46), 'grass': (56, 70, 42),
        'pasture': (64, 76, 46), 'orchard': (48, 66, 38), 'cemetery': (58, 72, 54),
        'residential': (78, 76, 70), 'industrial': (92, 90, 86), 'commercial': (88, 86, 80),
        'retail': (88, 86, 80), 'quarry': (96, 90, 78), 'landfill': (92, 86, 74),
        'military': (70, 72, 58), 'railway': (82, 78, 70), 'construction': (90, 84, 74),
        'garages': (88, 84, 76), 'park': (48, 68, 40), 'garden': (52, 70, 42),
        'pitch': (60, 82, 48), 'playground': (72, 74, 56), 'sports_centre': (68, 74, 54),
        'nature_reserve': (38, 56, 34), 'wetland': (46, 66, 56),
    }
    LAND_ORDER = {'farmland': 0, 'meadow': 1, 'grass': 1, 'pasture': 1, 'wetland': 2,
                  'residential': 3, 'commercial': 3, 'retail': 3, 'industrial': 3, 'garages': 3,
                  'railway': 3, 'construction': 3, 'quarry': 3, 'landfill': 3, 'military': 3,
                  'park': 4, 'garden': 4, 'pitch': 5, 'playground': 5, 'sports_centre': 5,
                  'orchard': 5, 'cemetery': 5, 'scrub': 6, 'heath': 6, 'nature_reserve': 6,
                  'forest': 7, 'wood': 7}
    minimap = Image.new('RGB', (MINIMAP_PX, MINIMAP_PX), MINIMAP_BG)
    draw = ImageDraw.Draw(minimap, 'RGBA')
    ppm = MINIMAP_PX / (2 * HALF)

    def to_px(x, z):
        return ((x + HALF) * ppm, (z + HALF) * ppm)

    def draw_poly(poly, fill):
        if poly.is_empty:
            return
        rings = [poly] if poly.geom_type == 'Polygon' else [
            g for g in getattr(poly, 'geoms', []) if g.geom_type == 'Polygon']
        for part in rings:
            pts = [to_px(x, z) for x, z in part.exterior.coords[:-1]]
            if len(pts) >= 3:
                draw.polygon(pts, fill=fill)

    for kind, poly in sorted(land_polys, key=lambda item: LAND_ORDER.get(item[0], 2)):
        draw_poly(poly, LAND_FILL.get(kind, (66, 74, 50)) + (255,))
    for poly in forest_polys:
        draw_poly(poly, (32, 47, 31, 255))
    for poly in water_polys:
        draw_poly(poly, (38, 82, 108, 255))
    for line, width in water_lines:
        pts = [to_px(x, z) for x, z in line.coords]
        if len(pts) >= 2:
            draw.line(pts, fill=(38, 82, 108, 255), width=max(2, int(width * ppm)))

    road_px = {
        'motorway': (4, (242, 239, 228)), 'trunk': (4, (242, 239, 228)),
        'primary': (4, (236, 232, 220)), 'secondary': (3, (222, 218, 207)),
        'tertiary': (3, (216, 212, 202)), 'residential': (2, (196, 192, 182)),
        'unclassified': (2, (190, 186, 176)), 'living_street': (2, (190, 186, 176)),
        'service': (2, (158, 153, 143)), 'pedestrian': (2, (180, 176, 166)),
        'track': (1, (142, 128, 104)),
    }
    for rec in sorted(roads, key=lambda r: {'motorway': 0, 'trunk': 0, 'primary': 1, 'secondary': 2,
                                            'tertiary': 3}.get(r['kind'], 4)):
        width, col = road_px.get(rec['kind'], (1, (150, 145, 135)))
        pts = [to_px(x, z) for x, z in rec['pts'].coords]
        if len(pts) >= 2:
            draw.line(pts, fill=col + (255,), width=width)
    for line in rails:
        pts = [to_px(x, z) for x, z in line.coords]
        if len(pts) >= 2:
            draw.line(pts, fill=(118, 108, 94, 255), width=2)
    roof_px = {
        'region_roof_a': (104, 92, 78), 'region_roof_b': (98, 98, 92),
        'region_roof_c': (116, 84, 70), 'region_roof_d': (78, 94, 82),
    }
    for b in buildings:
        ring = b.get('ring') or b['corners']
        pts = [to_px(float(x), float(z)) for x, z in ring]
        if len(pts) >= 3:
            draw.polygon(pts, fill=roof_px.get(b.get('roof'), (108, 98, 83)) + (255,),
                         outline=(54, 50, 44, 180))
    for rec in photos:
        px, py = to_px(float(rec['x']), float(rec['z']))
        r = 7
        draw.ellipse((px - r, py - r, px + r, py + r), fill=(255, 214, 64, 255), outline=(40, 30, 10, 255), width=2)
        draw.rectangle((px - 3, py - 2, px + 3, py + 2), fill=(40, 30, 10, 255))
    minimap_path = out / 'minimap.jpg'
    minimap.save(minimap_path, quality=82, optimize=True, progressive=True)
    print(f'minimap {minimap.size} {minimap_path.stat().st_size/1e6:.1f} MB', flush=True)

    # --- region drive rows ----------------------------------------------------------------
    region_buildings_rows = []
    region_parts = []          # [row, four corners]: tight colliders of the winged buildings
    for b in buildings:
        region_parts += [[len(region_buildings_rows), *(round(v, 1) for p in part for v in p)]
                         for part in b.get('parts', ())]
        row = []
        for x, z in b['corners']:
            row.extend((round(x, 1), round(z, 1)))
        row.extend((round(b['base'], 2), round(b['top'], 2)))
        region_buildings_rows.append(row)
    region_buildings_rows.extend(school_site.collision_boxes(site_base))
    region_buildings_rows.extend(emb_rails)
    region_drive = {
        'regionTerrain': {
            'x0': -HALF, 'z0': -HALF, 'cell': CELL, 'n': CELLS,
            'heights': [[round(v, 2) for v in row] for row in H],
        },
        'regionBuildings': region_buildings_rows,
        'regionBuildingParts': region_parts,
        'regionFences': [[round(v, 1) for v in row] for row in village_fences],
        'regionRoads': region_roads,
        'regionBridges': region_bridges,
        'regionStreets': region_streets,
        'map': {'x0': -HALF, 'z0': -HALF, 'size': 2 * HALF, 'px': 8192},
    }
    (out / 'region-drive.json').write_text(json.dumps(region_drive, separators=(',', ':')), encoding='utf-8')
    print('region drive rows: buildings', len(region_buildings_rows), 'roads', len(region_roads), flush=True)

    # --- places, sources, chunks manifest -------------------------------------------------
    places = osm_places + photo_places + [{
        'id': school_site.HERO_ID, 'name': 'Школа, Високе', 'x': round(school_site.SITE_X, 1),
        'z': round(school_site.SITE_Z, 1), 'kind': 'school',
        'note': f'hero {school_site.HERO_ID}',
    }]
    (out / 'region-places.json').write_text(json.dumps(places, ensure_ascii=False, separators=(',', ':')),
                                           encoding='utf-8')
    manifest = {
        'chunks': chunk_entries,
        'report': report_rows,
        'totalBytes': sum(c['bytes'] for c in chunk_entries),
        'totalTriangles': sum(c['triangles'] for c in chunk_entries),
        'atlas': atlas_uri,
    }
    (out / 'region-chunks.json').write_text(json.dumps(manifest, separators=(',', ':')), encoding='utf-8')
    if OKH_INSTANCED_TREES:
        region_trees_doc = {
            'format': 'bell-trees', 'version': 1,
            'species': list(TREE_SPECIES), 'trees': region_trees,
        }
        (out / 'region-trees.json').write_text(
            json.dumps(region_trees_doc, separators=(',', ':')), encoding='utf-8')
        print(f'region instanced trees: {len(region_trees)}', flush=True)
    sources = {
        'format': 'bell-okhtyrka.region-sources',
        'version': 1,
        'halfM': HALF,
        'tileGrid': [GRID, GRID],
        'tileSizeM': TILE_M,
        'innerHalfM': INNER_HALF,
        'sources': [
            {'layer': 'osm', 'provider': 'OpenStreetMap contributors via Overpass API', 'license': 'ODbL 1.0',
             'url': 'https://www.openstreetmap.org/copyright',
             'used': 'roads, railways, waterways, water/forest/landuse polygons, POIs, place nodes, and the drawn minimap'},
            {'layer': 'microsoft_buildings', 'provider': 'Microsoft GlobalMLBuildingFootprints 2026-02-03',
             'license': 'CDLA Permissive 2.0',
             'url': 'https://github.com/microsoft/GlobalMLBuildingFootprints', 'used': f'{len(buildings)} outer footprints (terrain, minimap): OSM polygons snapped where mapped, Microsoft-only footprints locally aligned to OSM and culled from roads/water/seam'},
            {'layer': 'elevation', 'provider': 'AWS Terrain Tiles / Mapzen terrarium z13', 'license': 'CC-BY 4.0 / public domain',
             'url': 'https://registry.opendata.aws/terrain-tiles/', 'used': f'{CELLS}x{CELLS} DEM grid'},
            {'layer': 'sentinel2', 'provider': 'Copernicus Sentinel-2 L2A true-colour imagery (ESA); COGs via Element 84 Earth Search STAC on AWS Open Data',
             'license': 'Copernicus Sentinel Data Terms (free and open, attribution)',
             'url': 'https://dataspace.copernicus.eu/',
             'used': '512 px terrain texture crop per outer tile (no satellite imagery in the minimap: it is drawn from OSM, Microsoft footprints and photos)'},
            {'layer': 'geotagged_photos', 'provider': 'Wikimedia Commons geosearch + imageinfo', 'license': 'per photo',
             'url': 'https://commons.wikimedia.org/', 'used': f'{len(photos)} outer photos (boards, minimap, PHOTO-LICENSES.txt)'},
            {'layer': 'canopy_chm', 'provider': 'Meta & WRI High Resolution Canopy Height Map v2 (Tolan et al. 2024)',
             'license': 'CC BY 4.0', 'url': 'https://registry.opendata.aws/dataforgood-fb-forests/',
             'used': 'canopy heights drive instanced tree scale in trees.json where the crop covers the region; see CANOPY-CREDITS.txt'},
            {'layer': 'vysoke_school', 'provider': 'project-owned model (map/assets/region)',
             'license': 'project-owned model', 'url': 'https://github.com/vovche/city',
             'used': f'adapted as hero {school_site.HERO_ID}: exterior shell+yard, scale {school_site.SCALE}, '
                     f'yaw {school_site.SITE_YAW_DEG:.3f} deg, flattened campus pad, embedded LOD in tile r{SCHOOL_TILE[0]}_{SCHOOL_TILE[1]}'},
            {'layer': 'cadastre', 'provider': 'Public Cadastral Map of Ukraine WMS (m1.land.gov.ua), e.land.gov.ua',
             'license': 'public WMS', 'url': 'https://map.land.gov.ua/kadastrova-karta',
             'used': 'attempted: WMS/map timed out from the build host; e.land.gov.ua requires a cadastral number. '
                     'OSM landuse/forest/water polygons and Microsoft footprints serve as open proxy layers.'},
        ],
        'counts': {
            'osmElements': len(osm['elements']), 'roads': len(roads), 'rails': len(rails),
            'waterPolygons': len(water_polys), 'waterLines': len(water_lines),
            'forestPolygons': len(forest_polys), 'buildings': len(buildings),
            'osmBuildingsSnapped': len(osm_all),
            'microsoftBuildingsAligned': len(ms_polys),
            'microsoftBuildingsReplacedByOsm': len(covered_ms),
            'microsoftBuildingsShifted': ms_shifted,
            'microsoftShiftMedianM': round(float(statistics.median(shifts)), 2) if shifts else 0.0,
            'microsoftShiftMaxM': round(float(max(shifts)), 2) if shifts else 0.0,
            'microsoftFieldMedianM': round(float(np.median(field_mag)), 2),
            'microsoftFieldMaxM': round(float(field_mag.max()), 2),
            'buildingsDroppedConflicts': ms_dropped_conflict + osm_dropped_conflict,
            'trees': len(tree_points), 'photos': len(photos), 'tiles': len(chunk_entries),
        },
    }
    sentinel_meta_path = work / 'region-sentinel.json'
    if sentinel_meta_path.exists():
        sentinel_meta = json.loads(sentinel_meta_path.read_text(encoding='utf-8'))
        for entry in sources['sources']:
            if entry['layer'] == 'sentinel2':
                entry.update({
                    'scene': sentinel_meta.get('stacItem'),
                    'datetime': sentinel_meta.get('datetime'),
                    'attribution': sentinel_meta.get('attribution'),
                    'licenseUrl': sentinel_meta.get('licenseUrl'),
                })
    (out / 'region-sources.json').write_text(json.dumps(sources, ensure_ascii=False, indent=1) + '\n',
                                            encoding='utf-8')
    if (work / 'PHOTO-LICENSES.txt').exists():
        (out / 'PHOTO-LICENSES.txt').write_text((work / 'PHOTO-LICENSES.txt').read_text(encoding='utf-8'),
                                               encoding='utf-8')
    school_info = {
        'heroId': school_site.HERO_ID,
        'lodNode': school_site.LOD_NODE,
        'position': [round(school_site.SITE_X, 3), site_base, round(school_site.SITE_Z, 3)],
        'yaw': 0.0,
        'tile': f'r{SCHOOL_TILE[0]}_{SCHOOL_TILE[1]}',
        'scale': school_site.SCALE,
        'anchor': [school_site.ANCHOR_X, school_site.ANCHOR_Z],
        'yawDeg': school_site.SITE_YAW_DEG,
        'userCoord': {'lat': school_site.USER_LAT, 'lon': school_site.USER_LON},
        'osmWay': school_site.OSM_WAY_ID,
        'source': 'map/assets/region/heroes/school-vysoke.glb',
    }
    (out / 'region-school.json').write_text(json.dumps(school_info, ensure_ascii=False, indent=1) + '\n',
                                            encoding='utf-8')
    info = {
        'halfM': HALF, 'tileSizeM': TILE_M, 'grid': GRID, 'cellM': CELL, 'cells': CELLS,
        'terrain': H, 'minimap': 'minimap.jpg', 'minimapPx': minimap.width,
        'places': len(places), 'photos': len(photos), 'sources': sources['counts'],
    }
    (out / 'region-info.json').write_text(json.dumps(info, separators=(',', ':')), encoding='utf-8')
    print(f'done: {len(chunk_entries)} tiles, {manifest["totalTriangles"]} tris, '
          f'{manifest["totalBytes"]/1e6:.1f} MB in {time.time()-started:.1f}s', flush=True)


if __name__ == '__main__':
    main()
