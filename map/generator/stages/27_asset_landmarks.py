# --- asset landmarks ------------------------------------------------------------
# Every unique building is an asset (docs/assets.md): the model lives in assets/<kind>/<id>/,
# the generator only records the placement; map/generator/assets.py merge adds it to the world GLB.
# The model's +x is the east-pointing long axis of the OSM footprint (altar side for churches).
def church_axes(ux, uz):
    """East-pointing long axis (e) and its left normal (n); altar side is +e."""
    if ux < -1e-6 or (abs(ux) <= 1e-6 and uz < 0):
        ux, uz = -ux, -uz
    return ux, uz, -uz, ux

asset_placements = []

def build_asset(record):
    def builder(cx, cz, ux, uz, hl, hw, base):
        ex, ez, _, _ = church_axes(ux, uz)
        asset_placements.append(assets.resolve_placement(record, cx, base, cz, ex, ez))
        return base + record['driveTop']
    return builder


LANDMARK_BUILDERS = {_osm_id: build_asset(_record) for _osm_id, _record in ASSET_RECORDS.items()}

# Daylight review: the minimum-terrain base buries long landmarks on a slope (the district
# administration showed only its roof line). The central assets listed here model a deep stone
# socle below y = 0; they are lifted onto the highest ground under their model footprint and the
# socle reaches the low side. Every other asset keeps the minimum-terrain base.
LANDMARK_LIFT_IDS = ('administration', 'culture-house', 'bus-station', 'college', 'corner-house', 'district-school',
                     'gymnasium', 'kindergarten-kalynka', 'lyceum-1', 'merchant-house-green', 'merchant-house-grey',
                     'officers-assembly', 'planetarium', 'power-house', 'trade-row')
LANDMARK_SOCLE_MIN = 1.0      # m of socle a listed model must carry below y = 0
LANDMARK_LIFT_EMBED = 0.25    # m the lifted base stays below the highest ground
LANDMARK_SOCLE_CLEAR = 0.3    # m the socle bottom stays below the lowest ground
LANDMARK_LIFT_GRID = 12       # samples per model axis (rendered terrain triangles)


def asset_model_bounds(record):
    doc, _ = assets.read_glb(record['model'].read_bytes())
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            acc = doc['accessors'][prim['attributes']['POSITION']]
            lo = [min(a, b) for a, b in zip(lo, acc['min'])]
            hi = [max(a, b) for a, b in zip(hi, acc['max'])]
    return lo, hi


def landmark_lift(record, cx, cz, ux, uz, base):
    """(model base, collider base) for an asset landmark; both equal `base` unless lifted."""
    if record['id'] not in LANDMARK_LIFT_IDS:
        return base, base
    assert record['placement']['anchor'] == 'osm-centroid', record['id']
    lo, hi = asset_model_bounds(record)
    assert lo[1] <= -LANDMARK_SOCLE_MIN, (record['id'], lo[1])
    ex, ez, _, _ = church_axes(ux, uz)
    yaw = math.atan2(ez, ex) + record['placement']['yaw']
    c, s = math.cos(yaw), math.sin(yaw)
    ground = []
    for i in range(LANDMARK_LIFT_GRID + 1):
        for j in range(LANDMARK_LIFT_GRID + 1):
            lx = lo[0] + (hi[0] - lo[0]) * i / LANDMARK_LIFT_GRID
            lz = lo[2] + (hi[2] - lo[2]) * j / LANDMARK_LIFT_GRID
            ground.append(terrain_at(cx + c * lx - s * lz, cz + s * lx + c * lz, heights, cell_x, cell_z))
    low = min(min(ground), base)
    # Never lift so far that the socle bottom clears the lowest ground.
    lifted = min(max(ground) - LANDMARK_LIFT_EMBED, low + (-lo[1]) - LANDMARK_SOCLE_CLEAR)
    if lifted <= base:
        return base, base
    print('landmark lifted', record['id'], 'base', round(base, 2), '->', round(lifted, 2),
          'ground', round(low, 2), '..', round(max(ground), 2), flush=True)
    return lifted, low

# Every landmark is an asset; nothing bespoke is generated here.
_placed_site_assets = set()
for landmark_id, poly, base_h in landmark_pending:
    frame = landmark_frame(poly)
    builder = LANDMARK_BUILDERS.get(landmark_id)
    if frame is None or builder is None:
        continue
    if ASSET_RECORDS[landmark_id]['placement']['anchor'] == 'site':
        # A multi-polygon relation (school No. 5) has several footprint rings but one
        # site-anchored model: place it once, with the first (outer) ring's ground height.
        if landmark_id in _placed_site_assets:
            continue
        _placed_site_assets.add(landmark_id)
    cx, cz, ux, uz, hl, hw = frame
    if landmark_id not in ASSET_KEEP_ROW_IDS:
        # The collider row keeps its foot on the lowest ground, its top follows the lift.
        model_base, base_h = landmark_lift(ASSET_RECORDS[landmark_id], cx, cz, ux, uz, base_h)
    else:
        model_base = base_h
    top = builder(cx, cz, ux, uz, hl, hw, model_base)
    if landmark_id in ASSET_KEEP_ROW_IDS:
        continue  # drive row already appended in the main building pass (keepBuildingRow)
    corners = list(poly.minimum_rotated_rectangle.exterior.coords)[:-1]
    append_drive_building(
        [round(v, 2) for pair in corners[:4] for v in pair]
        + [round(base_h, 2), round(top, 2)], poly)
print('landmarks', len(landmark_pending), flush=True)

# Bus shelters (roof, glass, posts, bench) and a sign at every mapped stop, plus
# synthetic stops along the main streets where OSM has none (4 mapped nodes only).
bus_stops = 0
bus_stop_sites = []

def bus_shelter_clear(sx, sz, ux, uz):
    if not car_footprint_clear(sx, sz, ux, uz, 1.95, 0.88):
        return False
    if river_limit is not None and river_limit.contains(Point(sx, sz)):
        return False
    return True

def place_bus_stop(qx, qz, dx, dz, side, rec, with_sign=True):
    global bus_stops
    half_road = rec.get('drawWidth', rec['width']) / 2
    rx, rz = -dz, dx
    sx, sz = qx + rx * side * (half_road + 1.55), qz + rz * side * (half_road + 1.55)
    ux, uz = dx * side, dz * side
    if not bus_shelter_clear(sx, sz, ux, uz):
        return False
    if any(math.hypot(sx - q[0], sz - q[1]) < 14.0 for q in unique_crossings):
        return False
    base = terrain_at(sx, sz, heights, cell_x, cell_z)
    props_kit.add_bus_stop(add_triangle, sx, sz, ux, uz, base)
    if with_sign:
        gx, gz = sx + dx * 2.3, sz + dz * 2.3
        if off_asphalt(gx, gz) and (building_guard is None or not building_guard.contains(Point(gx, gz))):
            add_sign(gx, gz, -rx * side, -rz * side, 'bus', 0.8)
        else:
            add_sign(sx, sz, -rx * side, -rz * side, 'bus', 0.8)
    bus_stop_sites.append((sx, sz))
    bus_stops += 1
    return True

for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'node' or tags.get('highway') != 'bus_stop':
        continue
    px, pz = xy(element['lon'], element['lat'])
    hit = nearest_road(px, pz, max_dist=40)
    if hit is None:
        continue
    _, rec, qx, qz, dx, dz, _ = hit
    rx, rz = -dz, dx
    side = 1 if (px - qx) * rx + (pz - qz) * rz >= 0 else -1
    place_bus_stop(qx, qz, dx, dz, side, rec)

synthetic_stops = []
for rec in way_records:
    if rec['kind'] not in ('primary', 'secondary', 'tertiary') or len(rec['pts']) < 2:
        continue
    if LineString(rec['pts']).length < 900:
        continue
    for k, (x, z, tx, tz) in enumerate(props_kit.sample_offset_line(rec['pts'], 650, 0.0)):
        side = 1 if (int(rec.get('id') or 0) + k * 7) % 2 == 0 else -1
        synthetic_stops.append((x, z, tx, tz, side, rec))
synthetic_stops = thin_even(synthetic_stops, 64)
synthetic_placed = 0
for x, z, tx, tz, side, rec in synthetic_stops:
    if any(math.hypot(x - q[0], z - q[1]) < 170.0 for q in bus_stop_sites):
        continue
    if place_bus_stop(x, z, tx, tz, side, rec):
        synthetic_placed += 1
print('bus stops', bus_stops, 'synthetic', synthetic_placed, flush=True)

# Civic signposts: one generic icon per typical amenity.
CIVIC = {
    'hospital': 'hospital', 'clinic': 'hospital', 'police': 'police', 'fire_station': 'fire',
    'bank': 'bank', 'pharmacy': 'pharmacy', 'cafe': 'cafe', 'restaurant': 'cafe',
    'bus_station': 'bus', 'station': 'station',
}
civic = 0
for element in osm['elements']:
    tags = element.get('tags') or {}
    kind = CIVIC.get(tags.get('amenity'))
    if kind is None:
        continue
    if element['type'] == 'node':
        px, pz = xy(element['lon'], element['lat'])
    else:
        poly = polygon_from(way_points(element.get('geometry')))
        if poly is None:
            continue
        px, pz = poly.centroid.x, poly.centroid.y
    hit = nearest_road(px, pz, max_dist=80)
    if hit is None:
        continue
    _, rec, qx, qz, dx, dz, _ = hit
    rx, rz = -dz, dx
    side = 1 if (px - qx) * rx + (pz - qz) * rz >= 0 else -1
    sx = qx + rx * side * (rec['width'] / 2 + 1.1)
    sz = qz + rz * side * (rec['width'] / 2 + 1.1)
    add_sign(sx, sz, -rx * side, -rz * side, kind, 0.7)
    civic += 1
print('civic signs', civic, flush=True)
