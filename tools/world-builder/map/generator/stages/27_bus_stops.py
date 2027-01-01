# Bus shelters (roof, glass, posts, bench) and a sign at every mapped stop, plus
# synthetic stops along the main streets where OSM has none (4 mapped nodes only).
drive_supports = []
bus_stops = 0
bus_stop_sites = []

def bus_shelter_clear(sx, sz, ux, uz):
    if not car_footprint_clear(sx, sz, ux, uz, 1.95, 0.88):
        return False
    if river_limit is not None and river_limit.contains(Point(sx, sz)):
        return False
    return True

def sign_beside_front(sx, sz, dx, dz, face_x, face_z):
    """No shelter before a `furniture: false` front: only the sign, at the nearest end of it."""
    global bus_stops
    for k in range(1, 30):
        for way in (1, -1):
            x, z = sx + dx * way * k, sz + dz * way * k
            if (not bare_front.contains(Point(x, z)) and off_asphalt(x, z)
                    and not (building_guard is not None and building_guard.contains(Point(x, z)))):
                add_sign(x, z, face_x, face_z, 'bus', 0.8)
                bus_stop_sites.append((x, z))
                bus_stops += 1
                return True
    return False

def place_bus_stop(qx, qz, dx, dz, side, rec, with_sign=True):
    global bus_stops
    half_road = rec.get('drawWidth', rec['width']) / 2
    rx, rz = -dz, dx
    sx, sz = qx + rx * side * (half_road + 1.55), qz + rz * side * (half_road + 1.55)
    ux, uz = dx * side, dz * side
    # The raised highway gets its stops from plan-street, on platforms at its own height.
    if any(math.hypot(sx - n[0], sz - n[1]) < 16.0 for deck in embankment_decks for n in deck):
        return False
    if bare_front is not None and bare_front.contains(Point(sx, sz)):
        return sign_beside_front(sx, sz, dx, dz, -rx * side, -rz * side)
    if not bus_shelter_clear(sx, sz, ux, uz):
        return False
    if any(math.hypot(sx - q[0], sz - q[1]) < 14.0 for q in unique_crossings):
        return False
    base = terrain_at(sx, sz, heights, cell_x, cell_z)
    props_kit.add_bus_stop(add_triangle, sx, sz, ux, uz, base)
    # The shelter bench faces the road (-w); game yaw zero looks down -Z.
    drive_supports.append(dict(key=f'shelter:{bus_stops}', kind='backed', x=sx - uz * 0.34,
                               y=base + 0.46, z=sz + ux * 0.34, yaw=math.atan2(-uz, ux),
                               width=2.30, depth=0.34))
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
