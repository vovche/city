# Traffic lights from OSM.
signal_points = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'node' and tags.get('highway') == 'traffic_signals':
        signal_points.append(xy(element['lon'], element['lat']))
for point in signal_points:
    for _, dx, dz, width in signal_directions(point[0], point[1]):
        for sign in (1, -1):
            tx, tz = dx * sign, dz * sign
            rx, rz = -tz, tx
            add_traffic_light(
                point[0] - tx * 3.0 + rx * (width / 2 + 1.15),
                point[1] - tz * 3.0 + rz * (width / 2 + 1.15),
                -tx, -tz,
            )
print('signals', stats['lights'], flush=True)

# Priority signs on the minor approach of primary/secondary junctions.
node_ways = {}
for wi, rec in enumerate(way_records):
    if rec['kind'] not in DRIVE_KINDS:
        continue
    for x, z in rec['pts']:
        key = (round(x * 2) / 2, round(z * 2) / 2)
        node_ways.setdefault(key, set()).add(wi)
seen_junctions = []
signal_xy = signal_points
priority = 0
for (x, z), indices in sorted(node_ways.items()):
    if len(indices) < 2 or priority >= 150:
        continue
    if any(math.hypot(x - sx, z - sz) < 30 for sx, sz in signal_xy):
        continue
    if any(math.hypot(x - jx, z - jz) < 18 for jx, jz in seen_junctions):
        continue
    records = [way_records[i] for i in indices]
    major = min(CLASS_RANK.get(r['kind'], 9) for r in records)
    if major > 1:  # only primary/secondary junctions
        continue
    minors = [r for r in records if CLASS_RANK.get(r['kind'], 9) > major]
    if not minors:
        continue
    seen_junctions.append((x, z))
    for rec in minors:
        pts = rec['pts']
        idx = min(range(len(pts)), key=lambda i: (pts[i][0] - x) ** 2 + (pts[i][1] - z) ** 2)
        if math.hypot(pts[idx][0] - x, pts[idx][1] - z) > 1.2:
            continue
        for neighbor in (idx - 1, idx + 1):
            if not (0 <= neighbor < len(pts)):
                continue
            nx, nz = pts[neighbor]
            dx, dz = x - nx, z - nz
            length = math.hypot(dx, dz)
            if length < 1.0:
                continue
            dx, dz = dx / length, dz / length
            rx, rz = -dz, dx
            add_sign(
                x - dx * 8.0 + rx * (rec['width'] / 2 + 1.1),
                z - dz * 8.0 + rz * (rec['width'] / 2 + 1.1),
                -dx, -dz, 'give_way', 0.9,
            )
            priority += 1
            if priority >= 150:
                break
        if priority >= 150:
            break
print('priority signs', priority, flush=True)

# Street-name sign jobs at named intersections; fences or posts are chosen later.
street_jobs = []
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
        neighbours = [pts[i] for i in (idx - 1, idx + 1) if 0 <= i < len(pts)]
        if not neighbours:
            continue
        dx = sum(px for px, pz in neighbours) / len(neighbours) - x
        dz = sum(pz for px, pz in neighbours) / len(neighbours) - z
        length = math.hypot(dx, dz) or 1.0
        dx, dz = dx / length, dz / length
        rx, rz = -dz, dx
        street_jobs.append({
            'x': x - dz * 1.5 + rx * (way['width'] / 2 + 2.0),
            'z': z + dx * 1.5 + rz * (way['width'] / 2 + 2.0),
            'nx': rx, 'nz': rz, 'name': street_name,
        })
print('street signs', len(street_jobs), flush=True)

# 50 km/h at primary/secondary entrances to the city.
entrances = 0
for rec in way_records:
    if rec['kind'] not in ('primary', 'secondary') or entrances >= 8:
        continue
    edge = min((HALF_X - abs(x) for x, z in rec['pts']), default=HALF_X)
    if edge > 160:
        continue
    # point closest to the edge, then move 30 m inward
    px, pz = min(rec['pts'], key=lambda p: min(HALF_X - abs(p[0]), HALF_Z - abs(p[1])))
    length = math.hypot(px, pz)
    if length < 1e-3:
        continue
    ix, iz = -px / length, -pz / length
    sx, sz = px + ix * 30, pz + iz * 30
    rx, rz = -iz, ix
    add_sign(sx + rx * (rec['width'] / 2 + 1.1), sz + rz * (rec['width'] / 2 + 1.1), -ix, -iz, '50', 0.8)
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
            rx, rz = -dz * sign, dx * sign
            nx, nz = -dx * sign, -dz * sign
            side = width / 2 + 1.1
            for distance, kind, size in ((38, 'children', 0.9), (58, '30', 0.8)):
                add_sign(
                    px - dx * sign * distance + rx * side,
                    pz - dz * sign * distance + rz * side,
                    nx, nz, kind, size,
                )
            add_speed_bump(px - dx * sign * 7.0, pz - dz * sign * 7.0, dx, dz, width)
print('school furniture signs', stats['signs'], 'bumps', stats['bumps'], flush=True)
