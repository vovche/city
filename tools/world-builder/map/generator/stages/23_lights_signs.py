import city_site
# Traffic lights from OSM.
import priority_signs
import road_furniture
import signal_sites

# Use the same polygons as the draped meshes, including divided and crossing streets.
signal_roads = STRtree([piece[2] for piece in road_pieces])
signal_points = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'node' and tags.get('highway') == 'traffic_signals':
        signal_points.append(xy(element['lon'], element['lat']))
for point in signal_points:
    for _, dx, dz, width in signal_directions(point[0], point[1]):
        for sign in (1, -1):
            tx, tz = dx * sign, dz * sign
            try:
                sx, sz = signal_sites.roadside(point, tx, tz, width, signal_roads, building_guard, water_union)
            except ValueError as error:
                if city_site.OKHTYRKA:      # there every signal has been given its place
                    raise
                print('signal left out:', error, flush=True)
                continue
            add_traffic_light(sx, sz, -tx, -tz)
print('signals', stats['lights'], flush=True)

# Priority signs of every junction with a main road: before its edge, on the right, facing the drivers.
_one_way = {element['id'] for element in osm['elements']
            if element['type'] == 'way' and str((element.get('tags') or {}).get('oneway', '')) == 'yes'}
for record in way_records:
    record['oneway'] = record['id'] in _one_way
priority = {}
for wanted in priority_signs.plan(way_records, signal_points):
    record = way_records[wanted['road']]
    pts, idx, step, side = record['pts'], wanted['idx'], wanted['step'], sign_side(record)
    if wanted['kind'] == 'no_entry':   # for those who would drive away from the junction
        places = []
        for more in priority_signs.MORE_BACK_M:
            px, pz, dx, dz = road_furniture.along(pts, idx, step, wanted['back'] + more)
            places.append((px - dz * side, pz + dx * side, -dx, -dz))
    else:
        places = priority_signs.places(way_records, wanted, side)
    place = next((spot for spot in places if off_carriageway(spot[0], spot[1])), None)
    if place is None or any(row[4] == wanted['kind'] and math.dist(row[:2], place[:2]) < 15
                            and row[2] * place[2] + row[3] * place[3] > 0.7 for row in sign_records):
        continue   # another carriageway lies on every place, or the next junction has said it already
    if not add_sign(*place, wanted['kind'], 0.8 if wanted['kind'] == 'no_entry' else 0.9):
        continue
    if wanted['plate'] == 'ring':
        add_sign_plate(*place, 'ring', size=0.7)
    elif wanted['plate']:
        add_sign_plate(*place, *wanted['plate'])
    priority[wanted['kind']] = priority.get(wanted['kind'], 0) + 1
print('priority signs', priority, flush=True)

# Street-name sign jobs at named intersections; fences or posts are chosen later.
node_ways = {}
for wi, rec in enumerate(way_records):
    if rec['kind'] not in DRIVE_KINDS:
        continue
    for x, z in rec['pts']:
        key = (round(x * 2) / 2, round(z * 2) / 2)
        node_ways.setdefault(key, set()).add(wi)
street_jobs = []
PLATE_CORNER_M = 4.0   # from the edge of the crossing street to the plate
street_junction_seen = []
for (x, z), indices in sorted(node_ways.items()):
    if len(indices) < 2:
        continue
    ways = [way_records[i] for i in indices]
    names = []
    for way in ways:
        if way.get('name') and way['name'] not in names:
            names.append(way['name'])
    if len(names) < 2:
        continue
    if any(math.hypot(x - sx, z - sz) < 18 for sx, sz in street_junction_seen):
        continue
    street_junction_seen.append((x, z))
    for street_name in names:
        way = next(w for w in ways if w.get('name') == street_name)
        pts = way['pts']
        idx = min(range(len(pts)), key=lambda i: (pts[i][0] - x) ** 2 + (pts[i][1] - z) ** 2)
        if math.hypot(pts[idx][0] - x, pts[idx][1] - z) > 1.2:
            continue
        # Behind a corner, facing the street. Every corner of the junction is a candidate; the one with
        # a fence or a wall to hang the plate on wins (28_street_names.py).
        back = max(w['drawWidth'] for w in ways) / 2 + PLATE_CORNER_M
        corners = []
        for step in (1, -1):
            if not 0 <= idx + step < len(pts):
                continue
            px, pz, dx, dz = road_furniture.along(pts, idx, step, back)
            for side in (1, -1):
                rx, rz = -dz * side, dx * side
                corners.append({
                    'x': px + rx * (way['drawWidth'] / 2 + 2.0), 'z': pz + rz * (way['drawWidth'] / 2 + 2.0),
                    'nx': -rx, 'nz': -rz, 'name': street_name,
                })
        street_jobs.append(corners)
print('street signs', len(street_jobs), flush=True)

# 50 km/h at primary/secondary entrances to the city.
entrances = 0
for rec in way_records:
    if rec['kind'] not in ('primary', 'secondary') or entrances >= 8:
        continue
    edge = min((HALF_X - abs(x) for x, z in rec['pts']), default=HALF_X)
    if edge > 160:
        continue
    # From the end at the edge of the map 30 m into the town, along the road itself.
    ends = (0, len(rec['pts']) - 1)
    idx = min(ends, key=lambda i: min(HALF_X - abs(rec['pts'][i][0]), HALF_Z - abs(rec['pts'][i][1])))
    step = 1 if idx == 0 else -1
    px, pz, dx, dz = road_furniture.along(rec['pts'], idx, step, 30.0)
    add_sign(px - dz * sign_side(rec), pz + dx * sign_side(rec), -dx, -dz, '50', 0.8)
    entrances += 1
print('entrance signs', entrances, flush=True)

# Schools and kindergartens: children signs, 30 km/h and speed bumps on adjacent streets.
schools = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if tags.get('amenity') not in ('school', 'kindergarten', 'college'):
        continue
    center = None
    if element['type'] == 'node':
        center = xy(element['lon'], element['lat'])
    else:
        poly = polygon_from(way_points(element.get('geometry')))
        if poly is not None and not poly.is_empty:
            center = (poly.centroid.x, poly.centroid.y)
    if center is None:
        continue
    if all(math.hypot(center[0] - sx, center[1] - sz) > 80 for sx, sz, _ in schools):
        schools.append((center[0], center[1], tags.get('name') or 'school'))
print('schools', len(schools), [name for _, _, name in schools], flush=True)

for sx, sz, school_name in schools:
    candidates = []
    for rec in way_records:
        if rec['kind'] not in DRIVE_KINDS or rec['width'] < 7:
            continue
        hit = nearest_road(sx, sz, records=[rec], max_dist=200)
        if hit is not None:
            candidates.append(hit)
    candidates.sort(key=lambda item: item[0])
    used = set()
    chosen = []
    for hit in candidates:
        key = (hit[1]['name'] or '', hit[1]['kind'], hit[1]['width'])
        if key in used:
            continue
        used.add(key)
        chosen.append(hit)
        if len(chosen) >= 2:
            break
    for _, rec, px, pz, dx, dz, _ in chosen:
        width = rec['width']
        for sign in (1, -1):
            for distance, kind, size in ((38, 'children', 0.9), (58, '30', 0.8)):
                # Along the bends of the street, and only while it goes on.
                place = road_furniture.first_clear(lambda more: road_furniture.before(
                    rec['pts'], (px, pz), (dx * sign, dz * sign), distance + more, sign_side(rec)), off_carriageway,
                    lambda spot: road_furniture.has_room(spot, sign_records))
                # Outside Okhtyrka a sign that is still on the asphalt is left out.
                if place is not None and (city_site.OKHTYRKA or off_carriageway(*place[:2])):
                    add_sign(*place, kind, size)
            add_speed_bump(px - dx * sign * 7.0, pz - dz * sign * 7.0, dx, dz, width)
print('school furniture signs', stats['signs'], 'bumps', stats['bumps'], flush=True)
