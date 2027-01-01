"""Package the Okhtyrka GLB as a Bell world (world.json; world.glb goes to a separate gates directory)."""
import hashlib
import json
import math
import os
import shutil
import struct
from pathlib import Path

from PIL import Image, ImageDraw

import city_site
import edits
import sources

ROOT = Path(os.environ.get('OKHTYRKA_WORK', '/tmp/okhtyrka'))
OUT = Path(os.environ['OKHTYRKA_OUT'])
SPAWN_X = float(os.environ.get('OKHTYRKA_SPAWN_X', city_site.SPAWN[0]))
SPAWN_Z = float(os.environ.get('OKHTYRKA_SPAWN_Z', city_site.SPAWN[1]))
SPAWN_YAW = float(os.environ.get('OKHTYRKA_SPAWN_YAW', city_site.SPAWN[2]))

data = json.loads((ROOT / 'data.json').read_text())
heights = data['terrain']['heights']
grid = data['terrain']['grid']
cell_x = data['terrain']['cellX']
cell_z = data['terrain']['cellZ']
half_x = data['bounds']['halfX']
half_z = data['bounds']['halfZ']

def at(x, z):
    gx = (x + half_x) / cell_x
    gz = (z + half_z) / cell_z
    ix = min(max(int(gx), 0), grid - 1)
    iz = min(max(int(gz), 0), grid - 1)
    fx = min(max(gx - ix, 0), 1)
    fz = min(max(gz - iz, 0), 1)
    # D5: height of the rendered terrain triangle (same diagonal as build_data.terrain_at).
    h00, h10 = heights[iz][ix], heights[iz][ix + 1]
    h01, h11 = heights[iz + 1][ix], heights[iz + 1][ix + 1]
    if fz <= fx:
        return h00 + fx * (h10 - h00) + fz * (h11 - h10)
    return h00 + fz * (h01 - h00) + fx * (h11 - h01)

# --- no building on a carriageway (WT-108) -----------------------------------------------
# Roads are the one layer that OSM and the traced map agree on, so a building footprint that meets a
# drivable corridor is a placement bug. The only way past is a named entry in road-exceptions.json.
ROAD_CLASS_WIDTH = {
    'motorway': 22, 'trunk': 21, 'primary': 18, 'secondary': 15, 'tertiary': 11,
    'residential': 7, 'unclassified': 7, 'service': 6, 'living_street': 7, 'pedestrian': 6,
}


def _seg_seg_dist(p1, p2, p3, p4):
    def dot(a, b):
        return a[0] * b[0] + a[1] * b[1]
    def sub(a, b):
        return (a[0] - b[0], a[1] - b[1])
    def point_seg(p, a, b):
        ab = sub(b, a)
        t = dot(sub(p, a), ab) / max(dot(ab, ab), 1e-12)
        t = min(max(t, 0.0), 1.0)
        q = (a[0] + ab[0] * t, a[1] + ab[1] * t)
        return math.hypot(p[0] - q[0], p[1] - q[1])
    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
    d1, d2 = cross(p3, p4, p1), cross(p3, p4, p2)
    d3, d4 = cross(p1, p2, p3), cross(p1, p2, p4)
    if ((d1 > 0) != (d2 > 0)) and ((d3 > 0) != (d4 > 0)) and d1 and d2 and d3 and d4:
        return 0.0
    return min(point_seg(p1, p3, p4), point_seg(p2, p3, p4), point_seg(p3, p1, p2), point_seg(p4, p1, p2))


def _inside(p, poly):
    x, y = p
    hit = False
    for k in range(len(poly)):
        a, b = poly[k], poly[(k + 1) % len(poly)]
        if (a[1] > y) != (b[1] > y) and x < (b[0] - a[0]) * (y - a[1]) / ((b[1] - a[1]) or 1e-12) + a[0]:
            hit = not hit
    return hit


def buildings_on_roads(data):
    """[(cx, cz, kind, name, reach, width)]: footprints that meet a carriageway and have no exception."""
    allowed = sources.entries('road-exceptions')
    streets = data.get('driveStreets', [])
    hits = []
    ids = data.get('buildingIds') or []
    for _i, row in enumerate(data.get('driveBuildings', [])):
        poly = [(row[k], row[k + 1]) for k in (0, 2, 4, 6)]
        cx, cz = sum(p[0] for p in poly) / 4, sum(p[1] for p in poly) / 4
        if any(math.hypot(cx - e['x'], cz - e['z']) <= e['radius'] for e in allowed):
            continue
        xs, zs = [p[0] for p in poly], [p[1] for p in poly]
        for road in data.get('driveRoads', []):
            kind, pts = road[0], road[1]   # rows are [kind, points] or, since WT-136, [kind, points, id]
            half = data.get('roadWidths', {}).get(road[2] if len(road) > 2 else None, ROAD_CLASS_WIDTH.get(kind, 5)) / 2
            if (max(q[0] for q in pts) < min(xs) - half or min(q[0] for q in pts) > max(xs) + half
                    or max(q[1] for q in pts) < min(zs) - half or min(q[1] for q in pts) > max(zs) + half):
                continue
            reach = min([_seg_seg_dist(poly[k], poly[(k + 1) % 4], pts[i], pts[i + 1])
                         for k in range(4) for i in range(len(pts) - 1)]
                        + [0.0 if _inside(q, poly) else math.hypot(q[0] - cx, q[1] - cz) * 0 + math.inf for q in pts])
            if reach < half:
                name = ''
                best = math.inf
                for s_name, s_pts in streets:
                    d = min(math.hypot(q[0] - cx, q[1] - cz) for q in s_pts)
                    if d < best:
                        best, name = d, s_name
                # WT-110: the guard sees the edited footprint; name the building for the editor.
                hits.append((round(cx, 1), round(cz, 1), kind, name, round(half - reach, 1), int(half * 2),
                             ids[_i] if _i < len(ids) and ids[_i] else '-'))
                break
    return hits


_road_hits = buildings_on_roads(data)
if _road_hits:
    print(f'buildings on carriageways: {len(_road_hits)} (no entry in map/sources/road-exceptions)', flush=True)
    for _cx, _cz, _kind, _name, _reach, _width, _id in _road_hits[:60]:
        print(f'  ({_cx}, {_cz})  {_id}  {_kind} {_width} m  "{_name}"  reaches {_reach} m into the carriageway', flush=True)
    # An old town has houses on the kerb and over the street: there the list is for reading.
    if not city_site.RELIEF:
        raise SystemExit(f'{len(_road_hits)} buildings stand on a carriageway; move them or list them in '
                         'map/sources/road-exceptions/ with a reason')

glb = (ROOT / 'okhtyrka.glb').read_bytes()
length = struct.unpack_from('<I', glb, 12)[0]
gltf = json.loads(glb[20 : 20 + length].decode().rstrip(' \0'))
triangles = 0
for mesh in gltf.get('meshes', []):
    for primitive in mesh.get('primitives', []):
        accessor = (
            gltf['accessors'][primitive['indices']]
            if 'indices' in primitive
            else gltf['accessors'][primitive['attributes']['POSITION']]
        )
        triangles += accessor['count'] // 3

# A coarse walkable floor grid: the city is viewed mostly from a free camera, but the spawn is usable.
N = 24
floors = []
for iz in range(N):
    for ix in range(N):
        x0 = -half_x + 2 * half_x * ix / N
        x1 = -half_x + 2 * half_x * (ix + 1) / N
        z0 = -half_z + 2 * half_z * iz / N
        z1 = -half_z + 2 * half_z * (iz + 1) / N
        floors.append({
            'x0': x0, 'x1': x1, 'z0': z0, 'z1': z1,
            'heights': [at(x0, z0), at(x1, z0), at(x0, z1), at(x1, z1)],
        })

# Named landmarks: a stable `world.json` contract for the HUD and the minimap's coloured
# footprints. Coordinates are local build_data metres, the OSM way ids match LANDMARK_IDS.
# `kind` selects the minimap colour: civic yellow, churches burgundy, station blue, culture green.
LANDMARK_PLACES = [
    {'id': 398592609, 'name': 'Районна адміністрація', 'x': 426.6, 'z': 304.9, 'kind': 'admin'},
    {'id': 495860515, 'name': 'Краєзнавчий музей', 'x': 421.8, 'z': 763.4, 'kind': 'museum'},
    {'id': 185421592, 'name': 'Покровський собор', 'x': 236.5, 'z': 1309.8, 'kind': 'cathedral'},
    {'id': 199422465, 'name': 'Церква Різдва Христова', 'x': 263.9, 'z': 1347.4, 'kind': 'church'},
    {'id': 443081834, 'name': 'Спасо-Преображенська церква', 'x': 371.7, 'z': 1120.6, 'kind': 'church'},
    {'id': 492121738, 'name': 'Введенська церква-дзвіниця', 'x': 174.9, 'z': 1295.4, 'kind': 'church'},
    {'id': 199414336, 'name': "Юр'ївська церква", 'x': -220.0, 'z': 505.3, 'kind': 'church'},
    {'id': 958856647, 'name': 'Мироносицька церква', 'x': 2280.0, 'z': 1656.9, 'kind': 'church'},
    {'id': 809597847, 'name': 'Церква Архангела Михаїла', 'x': 1599.2, 'z': -2701.4, 'kind': 'church'},
    {'id': 1458716005, 'name': 'Вокзал Охтирка', 'x': 2097.3, 'z': -632.7, 'kind': 'station'},
    {'id': 488774765, 'name': 'Готель «Нафтовик»', 'x': 138.6, 'z': 1366.0, 'kind': 'hotel'},
    {'id': 189512027, 'name': 'УкрПошта', 'x': 583.2, 'z': 413.2, 'kind': 'post'},
    {'id': 398592211, 'name': 'Кінотеатр «Кнежа»', 'x': 286.2, 'z': 453.8, 'kind': 'cinema'},
    {'id': 443081839, 'name': 'Дитяча бібліотека', 'x': 586.7, 'z': 121.6, 'kind': 'library'},
    {'id': 446587998, 'name': 'Районний будинок культури', 'x': 480.7, 'z': 723.5, 'kind': 'culture'},
    {'id': 443081838, 'name': 'Планетарій', 'x': 533.5, 'z': 130.9, 'kind': 'sight'},
    {'id': 398592909, 'name': 'Гімназія', 'x': 559.2, 'z': 174.8, 'kind': 'school'},
    {'id': 184779915, 'name': 'Ліцей №1', 'x': 726.5, 'z': 296.4, 'kind': 'school'},
    {'id': 189512012, 'name': 'Охтирський коледж', 'x': 581.6, 'z': -622.6, 'kind': 'school'},
    {'id': 200155713, 'name': 'Автостанція', 'x': 845.7, 'z': 1195.2, 'kind': 'bus'},
    {'id': 495860532, 'name': 'Стара електростанція з вежами', 'x': 458.7, 'z': 616.5, 'kind': 'sight'},
    {'id': 495860511, 'name': 'Старовинні крамниці', 'x': 390.0, 'z': 835.6, 'kind': 'sight'},
    {'id': -100010, 'name': 'Нафтова качалка', 'x': 107.0, 'z': 1403.0, 'kind': 'sight'},
    {'id': -100011, 'name': 'Трактор «Універсал»', 'x': 584.0, 'z': -597.6, 'kind': 'sight'},
]
if city_site.PLACES is not None:
    LANDMARK_PLACES = city_site.PLACES
LANDMARK_COLORS = {
    'admin': (234, 190, 76), 'museum': (234, 190, 76), 'post': (234, 190, 76),
    'cathedral': (146, 50, 60), 'church': (146, 50, 60),
    'station': (70, 124, 204), 'bus': (70, 124, 204),
    'school': (234, 190, 76), 'sight': (222, 128, 62),
    'hotel': (88, 158, 102), 'cinema': (88, 158, 102),
    'library': (88, 158, 102), 'culture': (88, 158, 102),
}

# Ground beyond the terrain edge, for the client's horizon skirt: the terrain height along the
# border, `steps` points a side, north edge west to east, then the east, south and west edges.
HORIZON_STEPS = data.get('horizonEdge', {}).get('steps', 70)
def perimeter(side, f):
    if side == 0:
        return (-half_x + 2 * half_x * f, -half_z)
    if side == 1:
        return (half_x, -half_z + 2 * half_z * f)
    if side == 2:
        return (half_x - 2 * half_x * f, half_z)
    return (-half_x, half_z - 2 * half_z * f)

# drive.json appends rails after the building checks. Keep every rail unselectable in the editor.
rails = data.get('driveRails', [])
world = {
    'format': 'bell-world', 'version': 1, 'units': 'm',
    'source': {'repo': 'city', 'commit': f'osm-{city_site.ID}', 'dirty': True, 'exporter': f'osm-{city_site.ID}@0.1'},
    'bounds': {
        'min': [-half_x - 20, 0, -half_z - 20],
        'max': [half_x + 20, max(max(row) for row in heights) + 80, half_z + 20],
    },
    'player': {'radius': 0.35, 'height': 1.6, 'stepHeight': 0.5},
    'spawn': {'x': SPAWN_X, 'y': round(at(SPAWN_X, SPAWN_Z), 2), 'z': SPAWN_Z, 'yaw': SPAWN_YAW},
    'places': LANDMARK_PLACES, 'rooms': [], 'doors': [],
    'colliders': {'floors': floors, 'boxes': [], 'shot': []},
    'horizon': {'halfX': half_x, 'halfZ': half_z, 'steps': HORIZON_STEPS,
                'edge': [round(at(*perimeter(side, k / HORIZON_STEPS)), 2)
                         for side in range(4) for k in range(HORIZON_STEPS)],
                # linear RGB next to every height, when the generator measured it
                'colour': data.get('horizonEdge', {}).get('colour')},
    # WT-110: editable buildings, parallel to `driveBuildings` in drive.json (null = not a building).
    **({'infillRegistry': data['infillRegistry']} if 'infillRegistry' in data else {}),
    'buildingIds': data.get('buildingIds', []) + [None] * len(rails),
    'buildingAddresses': data.get('buildingAddresses', []) + [None] * len(rails),
    'nav': {'nodes': [], 'edges': []},
    'render': {
        'glb': 'world.glb',  # name only: the file is not shipped in the client package (OKH-G3)
        'nodes': len(gltf.get('nodes', [])),
        'meshes': len(gltf.get('meshes', [])),
        'triangles': triangles,
        'chunks': [],
    },
}

# `edits.applied.json` is the session this package was built with (the editor diffs its live session
# against it); no session, no file. build_data.py recorded the hash of the bytes it used, and map/edits
# may have changed since: refuse before the first write, so no half-updated package is left.
_edits_bytes = edits.session_bytes()
_edits_recorded = data.get('editsSha256')
if _edits_recorded != (hashlib.sha256(_edits_bytes).hexdigest() if _edits_bytes is not None else None):
    raise SystemExit('edits.applied.json: map/edits is not the session build_data.py used; rerun the data step')

OUT.mkdir(parents=True, exist_ok=True)
(OUT / 'world.json').write_text(json.dumps(world, indent=1) + '\n')
if _edits_bytes is not None:
    (OUT / 'edits.applied.json').write_bytes(_edits_bytes)
else:
    (OUT / 'edits.applied.json').unlink(missing_ok=True)
# OKH-G3 (D36): the 250 MB world.glb is an input for the tiler and the gates, not part of the client package
# (deploy rsyncs OUT whole). It goes to a sibling directory; the tiler is run with --input <GATES_OUT>/world.glb.
GATES_OUT = Path(os.environ.get('OKHTYRKA_GATES_OUT', str(OUT.parent / (OUT.name + '-gates'))))
GATES_OUT.mkdir(parents=True, exist_ok=True)
(GATES_OUT / 'world.glb').write_bytes(glb)
(OUT / 'world.glb').unlink(missing_ok=True)
# A content-derived suffix busts caches whenever the geometry changes; the client
# keeps only the first 24 characters of this string.
world_version = f'osm-{city_site.ID}-' + hashlib.sha256(glb).hexdigest()[:10]
(OUT / 'world.version').write_text(world_version + '\n')
# River valley overlay (river_valley.py): the walkable ground includes the raised bank profile,
# so on-foot collision in drive.json matches the drawn bank; the full valley manifest is copied
# next to it as river-valley.json for the client walker / anyone needing banks & shallow water.
river_banks = data.get('riverBanks')
if river_banks:
    import numpy as np
    import river_bank
    xs = -half_x + np.arange(grid + 1) * cell_x
    zs = -half_z + np.arange(grid + 1) * cell_z
    walk_heights = river_bank.apply_banks(xs[None, :], zs[:, None], np.asarray(heights, float), river_banks)
    heights_walk = [[round(float(v), 2) for v in row] for row in walk_heights]
else:
    heights_walk = [[round(h, 2) for h in row] for row in heights]

# Free-drive surface for the Okhtyrka experiment: terrain heights, building OBBs, spawn.
bridges = data.get('driveBridges', [])
for row in bridges:
    if len(row) > 1 and isinstance(row[1], (list, tuple)):
        raise SystemExit('driveBridges rows must be flat: [halfWidth, x,z,h, ...]')
drive = {
    'spawn': {'x': SPAWN_X, 'z': SPAWN_Z, 'yaw': SPAWN_YAW},
    'terrain': {
        'x0': -half_x, 'z0': -half_z, 'cell': cell_x, 'n': grid,
        'heights': heights_walk,
    },
    # Guard rails collide like boxes but are no buildings: they stay out of every check above.
    'buildings': data.get('driveBuildings', []) + rails,
    # Tight convex quads `[buildingIndex, x0,z0, ...]` for concave buildings; absent in old packages.
    'buildingParts': data.get('driveBuildingParts', []),
    'cars': data.get('driveCars', []),
    'roads': [[road[0], road[1]] for road in data.get('driveRoads', [])],
    # WT-136: parallel to `roads`: `osm/<way id>`, `r/<n>` (session road) or null.
    'roadIds': [road[2] if len(road) > 2 else None for road in data.get('driveRoads', [])],
    **data.get('driveOneWay', {}),
    'streets': data.get('driveStreets', []),
    'bumps': data.get('driveBumps', []),
    'bridges': bridges,
    'railings': data.get('driveRailings', []),
    'supports': data.get('driveSupports', []),
    **({'signalHeads': data['signalHeads']} if 'signalHeads' in data else {}),
    'carStops': data.get('driveCarStops', []),
}
(OUT / 'drive.json').write_text(json.dumps(drive, separators=(',', ':')))
_valley = ROOT / 'river-valley.json'
if _valley.exists():
    _doc = json.loads(_valley.read_text(encoding='utf-8'))
    _doc['world'] = world_version
    (OUT / 'river-valley.json').write_text(json.dumps(_doc, separators=(',', ':')), encoding='utf-8')
# Instanced trees (build_data.py): copy next to data.json to the package when present.
_trees = ROOT / 'trees.json'
if _trees.exists():
    shutil.copyfile(_trees, OUT / 'trees.json')
    _credits = Path(__file__).with_name('CANOPY-CREDITS.txt')
    if _credits.exists():
        shutil.copyfile(_credits, OUT / 'CANOPY-CREDITS.txt')
# Dynamic level crossings: barrier arms, flashing lamps and rail polylines for the client train.
crossings = data.get('crossings')
if not crossings or city_site.OKHTYRKA and not (crossings.get('crossings') and crossings.get('rails')):
    raise SystemExit('data.json has no crossings manifest')
(OUT / 'crossings.json').write_text(json.dumps(crossings, separators=(',', ':'), ensure_ascii=False))

# --- minimap ---------------------------------------------------------------
MAP_SIZE = 2048
MAP_BG = (49, 60, 41)
MAP_COLORS = {
    'water': (38, 82, 108),
    'building': (108, 98, 83),
    'roof': (114, 103, 88),
    'sidewalk': (92, 88, 80),
    'path': (121, 108, 86),
    'road_service': (138, 132, 121),
    'road_minor': (168, 162, 148),
    'road_major': (199, 193, 177),
    'road_gravel': (176, 160, 130),
    'road_dirt': (140, 116, 88),
    'road_concrete': (190, 187, 178),
    'road_sett': (176, 168, 152),
    'sidewalk_pavers': (104, 88, 80),
    'rail_ballast': (110, 100, 86),
    'station_concrete': (170, 166, 156),
    'train_body': (60, 110, 70),
    'train_loco': (150, 60, 50),
    'train_freight': (120, 90, 60),
    'house_brick_red': (150, 82, 60),
    'house_brick_white': (190, 184, 168),
    'roof_slate': (88, 90, 92),
    'fence_wood': (128, 104, 76),
    'fence_metal': (116, 120, 124),
    'fence_mesh': (72, 78, 80),
    'fence_brick': (142, 82, 64),
    'fence_concrete': (150, 146, 138),
    'gate_wood': (108, 82, 54),
    'gate_metal': (100, 104, 108),
    'house_facade_tex': (213, 207, 194),
    'house_trim_red': (166, 94, 70),
    'house_trim_roof': (90, 92, 95),
    'house_plinth': (107, 105, 97),
    'fence_plinth': (107, 105, 97),
    'fence_green': (52, 107, 85),
    'gate_green': (52, 107, 85),
    'fence_sheet': (45, 92, 70),
}
map_img = Image.new('RGB', (MAP_SIZE, MAP_SIZE), MAP_BG)
map_draw = ImageDraw.Draw(map_img)

def map_px(x, z):
    return (
        (x + half_x) / (2 * half_x) * (MAP_SIZE - 1),
        (z + half_z) / (2 * half_z) * (MAP_SIZE - 1),
    )

def draw_material(material, color):
    group = next((g for g in data['groups'] if g['material'] == material), None)
    if group is None:
        return
    for (ax, ay, az), (bx, by, bz), (cx, cy, cz) in group['triangles']:
        map_draw.polygon([map_px(ax, az), map_px(bx, bz), map_px(cx, cz)], fill=color)

# Ground fill matches the outer region minimap palette, so the city square blends into the
# drawn region instead of sitting as a dark tile with a hard edge.
GROUND_MAP_COLORS = {
    'green_forest': (32, 47, 31), 'green_cemetery': (58, 72, 54),
    'green_park': (48, 68, 40), 'green_grass': (56, 70, 42),
    'ground_field_0': (66, 74, 46), 'ground_field_1': (72, 78, 50),
    'ground_field_2': (80, 82, 52), 'ground_field_3': (92, 88, 58),
    'ground_grass_0': (50, 62, 41), 'ground_grass_1': (56, 68, 44), 'ground_grass_2': (60, 72, 46),
    'ground_residential': (76, 77, 66), 'ground_industrial': (88, 86, 78),
}
for material in data['groups']:
    name = material['material']
    if name in GROUND_MAP_COLORS:
        draw_material(name, GROUND_MAP_COLORS[name])
draw_material('water', MAP_COLORS['water'])
for material in data['groups']:
    name = material['material']
    if name.startswith('building_') or name.startswith('house_brick'):
        draw_material(name, MAP_COLORS.get(name, MAP_COLORS['building']))
for material in data['groups']:
    name = material['material']
    if name.startswith('roof_'):
        draw_material(name, MAP_COLORS['roof'])
for material in ('sidewalk', 'sidewalk_pavers', 'path', 'road_service', 'road_sett', 'road_minor', 'road_major',
                 'road_gravel', 'road_dirt', 'road_concrete',
                 'rail_ballast', 'station_concrete', 'train_body', 'train_loco', 'train_freight',
                 'fence_wood', 'fence_metal', 'fence_mesh', 'fence_brick', 'fence_concrete',
                 'gate_wood', 'gate_metal'):
    draw_material(material, MAP_COLORS[material])
# Roads and landmarks go on top of the triangle map drawn from the generated city geometry
# (no photographic base). Roads stay light grey and thin, so the landmark colours read.
ROAD_STYLE = {
    'primary': (4, (242, 239, 228)),
    'secondary': (3, (226, 223, 213)),
    'tertiary': (3, (226, 223, 213)),
    'residential': (2, (198, 196, 187)),
    'unclassified': (2, (198, 196, 187)),
    'living_street': (2, (198, 196, 187)),
    'pedestrian': (2, (198, 196, 187)),
}
roads_drawn = 0
for kind in ('pedestrian', 'living_street', 'unclassified', 'residential',
             'tertiary', 'secondary', 'primary'):
    width, color = ROAD_STYLE[kind]
    for road_kind, pts, *_ in data.get('driveRoads', []):
        if road_kind != kind or len(pts) < 2:
            continue
        map_draw.line([map_px(x, z) for x, z in pts], fill=color, width=width, joint='curve')
        roads_drawn += 1

def draw_group_area(material, color, min_area):
    group = next((g for g in data['groups'] if g['material'] == material), None)
    if group is None:
        return 0
    drawn = 0
    for (ax, ay, az), (bx, by, bz), (cx, cy, cz) in group['triangles']:
        pa, pb, pc = map_px(ax, az), map_px(bx, bz), map_px(cx, cz)
        area = abs((pb[0] - pa[0]) * (pc[1] - pa[1]) - (pc[0] - pa[0]) * (pb[1] - pa[1])) / 2
        if area >= min_area:
            map_draw.polygon([pa, pb, pc], fill=color)
            drawn += 1
    return drawn

# The station platform and canopy are separate from the station building itself.
draw_group_area('station_concrete', (108, 148, 192), 6)

def landmark_footprint(x, z, max_dist=30.0):
    best = None
    for row in data.get('driveBuildings', []):
        if len(row) < 10:
            continue
        cx = (row[0] + row[2] + row[4] + row[6]) / 4
        cz = (row[1] + row[3] + row[5] + row[7]) / 4
        dist = math.hypot(cx - x, cz - z)
        if dist <= max_dist and (best is None or dist < best[0]):
            best = (dist, row)
    return best[1] if best else None

landmarks_drawn = 0
for place in LANDMARK_PLACES:
    row = landmark_footprint(place['x'], place['z'])
    if row is None:
        continue
    corners = [map_px(row[i], row[i + 1]) for i in (0, 2, 4, 6)]
    # A dark outline separates large roofs from the ground; on the narrow post office and
    # library footprints it would eat the only fill rows, so those stay solid colour.
    span = min(max(c[0] for c in corners) - min(c[0] for c in corners),
               max(c[1] for c in corners) - min(c[1] for c in corners))
    map_draw.polygon(corners, fill=LANDMARK_COLORS[place['kind']],
                     outline=(26, 26, 24) if span > 6 else None)
    landmarks_drawn += 1

map_img.save(OUT / 'minimap.png', optimize=True)

print(json.dumps({'out': str(OUT), 'triangles': triangles, 'spawn': world['spawn'],
                  'floors': len(floors), 'driveBuildings': len(drive['buildings']),
                  'roads': roads_drawn, 'places': len(LANDMARK_PLACES),
                  'landmarks': landmarks_drawn}))
