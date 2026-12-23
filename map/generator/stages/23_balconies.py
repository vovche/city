# --- Blocks-realism: parametric balconies, AC units and satellite dishes ------
# Every 5+ storey block gets vertical balcony columns on its long facades: one
# style per column (open rail, glazed PVC box, wood-clad, siding-clad), chosen
# by a stable hash so the same flat riser keeps its look floor to floor. AC
# units and satellite dishes sit beside some windows by hash.
BLOCK_BALCONY_SHARE = 0.29
BLOCK_AC_SHARE = 0.05
BLOCK_DISH_SHARE = 0.02
block_balconies = 0
block_acs = 0
block_dishes = 0


def block_face_out(cx, cz, ux, uz, nx, nz, pts):
    """Wall-frame (u along wall, d outward from wall, y) points -> world points."""
    return [(cx + ux * u + nx * d, y, cz + uz * u + nz * d) for u, d, y in pts]


def add_balcony_unit(style, cx, cz, ux, uz, nx, nz, y, half, depth, panel_mat):
    out = facing_faces(ux, uz, nx, nz)
    add_obox('balcony_slab', cx + nx * depth / 2, cz + nz * depth / 2,
             y - 0.12, y, ux, uz, half, depth / 2, 'tb' + out)

    def front(mat, d, y0, y1):
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(-half, d, y0), (half, d, y0), (half, d, y1), (-half, d, y1)]))

    def side(mat, s, d0, d1, y0, y1):
        u = s * half
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(u, d0, y0), (u, d1, y0), (u, d1, y1), (u, d0, y1)]))

    def lid(mat, y_top, d1):
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(-half, 0.0, y_top), (half, 0.0, y_top),
                      (half, d1, y_top), (-half, d1, y_top)]))

    if style == 'open':
        front('balcony_rail', depth, y + 0.02, y + 1.0)
        for s in (-1, 1):
            side('balcony_rail', s, 0.02, depth, y + 0.02, y + 1.0)
    elif style == 'glazed':
        front(panel_mat, depth, y, y + 0.90)
        for s in (-1, 1):
            side(panel_mat, s, 0.02, depth, y, y + 0.90)
        front('landmark_glass', depth - 0.01, y + 0.92, y + 2.02)
        for s in (-1, 1):
            side('landmark_glass', s, 0.02, depth, y + 0.92, y + 2.02)
        lid('facade_trim', y + 2.04, depth + 0.03)
    else:  # wood / siding clad box
        mat = 'balcony_wood' if style == 'wood' else panel_mat
        front(mat, depth, y, y + 2.02)
        for s in (-1, 1):
            side(mat, s, 0.02, depth, y, y + 2.02)
        lid(mat, y + 2.04, depth + 0.03)


def add_ac_unit(cx, cz, ux, uz, nx, nz, s, y0):
    """Wall air conditioner: white box (bottom + front + sides) and a dark grille."""
    out = facing_faces(ux, uz, nx, nz)
    half, h, depth = 0.31, 0.38, 0.26
    px, pz = cx + ux * s + nx * (depth / 2 + 0.02), cz + uz * s + nz * (depth / 2 + 0.02)
    add_obox('ac_white', px, pz, y0, y0 + h, ux, uz, half, depth / 2, 'b' + out + 'lr')
    add_quad_pts('grille', *block_face_out(cx + ux * s, cz + uz * s, ux, uz, nx, nz,
                 [(-half * 0.55, depth + 0.035, y0 + 0.07),
                  (half * 0.10, depth + 0.035, y0 + 0.07),
                  (half * 0.10, depth + 0.035, y0 + h - 0.07),
                  (-half * 0.55, depth + 0.035, y0 + h - 0.07)]))


def add_dish(cx, cz, ux, uz, nx, nz, s, yc, side):
    """Satellite dish: small white hexagon tilted off the wall toward the sun."""
    cxp, czp = cx + ux * s, cz + uz * s
    nx_d, nz_d = nx + ux * 0.35 * side, nz + uz * 0.35 * side
    nl = math.hypot(nx_d, nz_d) or 1.0
    nx_d, nz_d = nx_d / nl, nz_d / nl
    center = (cxp + nx * 0.10 + nx_d * 0.06, yc, czp + nz * 0.10 + nz_d * 0.06)
    e1x, e1z = -nz_d, nx_d
    e2x, e2y, e2z = -nx_d * 0.25, 1.0, -nz_d * 0.25
    el = math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z)
    e2x, e2y, e2z = e2x / el, e2y / el, e2z / el
    r = 0.30
    pts = []
    for k in range(6):
        ang = 2 * math.pi * k / 6 + 0.3
        ca, sa = math.cos(ang) * r, math.sin(ang) * r
        pts.append((center[0] + e1x * ca + e2x * sa, center[1] + e2y * sa,
                    center[2] + e1z * ca + e2z * sa))
    for k in range(6):
        add_triangle('ac_white', center, pts[k], pts[(k + 1) % 6])


for entry in street_frontage:
    style = entry.get('blockStyle')
    if not style:
        continue
    ring = entry['ring']
    base, eave, floors = entry['base'], entry['eave'], entry['floors']
    seed = int(entry.get('seed') or 0)
    cx, cz = entry['cx'], entry['cz']
    wall_tex = style.get('wallTexture') or ''
    is_panel = wall_tex.startswith('panel_gray')
    win_id = style.get('window') or ('window.triplet' if is_panel else 'window.double')
    wpar = KIT_ITEMS.get(win_id, {}).get('params', {})
    win_w = max(0.5, float(wpar.get('width_m', 1.1)))
    win_h = max(0.4, float(wpar.get('height_m', 1.3)))
    n_edges = len(ring)
    lengths = [math.hypot(ring[(i + 1) % n_edges][0] - ring[i][0],
                          ring[(i + 1) % n_edges][1] - ring[i][1]) for i in range(n_edges)]
    max_len = max(lengths) if lengths else 0.0
    for edge_index in range(n_edges):
        length = lengths[edge_index]
        if length < 8.0 or length < 0.72 * max_len:
            continue
        a, b = ring[edge_index], ring[(edge_index + 1) % n_edges]
        ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        nx, nz = -uz, ux
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if (mx - cx) * nx + (mz - cz) * nz < 0:
            nx, nz = -nx, -nz
        count = 1 if length <= 4.5 else max(1, int(length // 4.0))
        bay_w = length / count
        width = min(win_w, bay_w * 0.7)
        half = min(1.35, bay_w * 0.40)
        depth = 0.95 if floors >= 9 else 1.05
        # Balcony columns: one style per flat riser, chosen by hash.
        for bay in range(count):
            if hash_unit(seed, 1000 + edge_index * 37 + bay * 7) >= BLOCK_BALCONY_SHARE:
                continue
            s_off = ((bay + 0.5) / count - 0.5) * length
            bx, bz = mx + ux * s_off, mz + uz * s_off
            sr = hash_unit(seed, 2000 + edge_index * 41 + bay * 11)
            if is_panel:
                if sr < 0.34:
                    variant = 'glazed'
                    panel_mat = 'facade_trim' if sr < 0.15 else 'siding_beige'
                elif sr < 0.76:
                    variant = 'siding'
                    panel_mat = 'siding_white' if sr < 0.60 else 'siding_beige'
                else:
                    variant, panel_mat = 'open', 'facade_trim'
            else:
                if sr < 0.32:
                    variant, panel_mat = 'open', 'facade_trim'
                elif sr < 0.54:
                    variant = 'glazed'
                    panel_mat = 'facade_trim' if sr < 0.43 else 'siding_white'
                elif sr < 0.80:
                    variant, panel_mat = 'wood', 'balcony_wood'
                else:
                    variant = 'siding'
                    panel_mat = 'siding_white' if sr < 0.90 else 'siding_beige'
            for floor in range(1, floors):
                y = base + 3.0 * floor + 0.15
                if y + 2.05 > eave + 0.05:
                    break
                add_balcony_unit(variant, bx, bz, ux, uz, nx, nz, y, half, depth, panel_mat)
                block_balconies += 1
        # AC units and satellite dishes beside/below some windows.
        for floor in range(1, floors):
            y0 = base + 1.4 + floor * 3.0
            if y0 + win_h > eave - 0.4:
                break
            for bay in range(count):
                salt = edge_index * 613 + bay * 29 + floor * 7
                r = hash_unit(seed, 30000 + salt)
                s_off = ((bay + 0.5) / count - 0.5) * length
                if r < BLOCK_AC_SHARE:
                    side = 1 if hash_unit(seed, 31000 + salt) < 0.5 else -1
                    add_ac_unit(mx + ux * s_off, mz + uz * s_off, ux, uz, nx, nz,
                                side * width * 0.20, y0 - 0.62)
                    block_acs += 1
                elif r < BLOCK_AC_SHARE + BLOCK_DISH_SHARE:
                    side = 1 if hash_unit(seed, 32000 + salt) < 0.5 else -1
                    add_dish(mx + ux * s_off, mz + uz * s_off, ux, uz, nx, nz,
                             side * (width * 0.5 + 0.40), y0 + win_h * 0.55, side)
                    block_dishes += 1
print('block extra balconies', block_balconies, 'ac', block_acs,
      'dishes', block_dishes, flush=True)

# Crossings from OSM.
paint_asphalt = ('road_major', 'road_minor', 'road_service', 'asphalt_plain')
paint_blockers = ('road_dirt', 'road_gravel', 'road_concrete', 'path',
                  'sidewalk', 'shoulder_dirt', 'green_park', 'bridge_concrete')
paint_surfaces = []
for material in paint_asphalt + paint_blockers:
    for triangle in groups.get(material, ()):
        footprint = Polygon([point[::2] for point in triangle])
        if footprint.area < 1e-10:
            continue
        paint_surfaces.append((paint_plane(triangle), material in paint_asphalt, footprint))
paint_surface_tree = STRtree([surface[2] for surface in paint_surfaces])
crossing_points = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'node' and (tags.get('highway') == 'crossing' or 'crossing' in tags):
        crossing_points.append(xy(element['lon'], element['lat']))
    elif element['type'] == 'way' and (tags.get('footway') == 'crossing' or tags.get('highway') == 'crossing'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) >= 2:
            crossing_points.append(pts[len(pts) // 2])
unique_crossings = []
for point in crossing_points:
    if all(math.hypot(point[0] - q[0], point[1] - q[1]) > 8 for q in unique_crossings):
        unique_crossings.append(point)
crossing_footprints = []
for point in unique_crossings:
    hit = nearest_road(point[0], point[1], max_dist=18)
    if hit is None:
        continue
    _, rec, px, pz, dx, dz, _ = hit
    width = rec['width']
    crossing_footprints.append(add_zebra(px, pz, dx, dz, width))
    for sign in (1, -1):
        nx, nz = -dx * sign, -dz * sign
        rx, rz = -dz * sign, dx * sign
        sx = px - dx * sign * 3.6 + rx * (width / 2 + 1.1)
        sz = pz - dz * sign * 3.6 + rz * (width / 2 + 1.1)
        add_sign(sx, sz, nx, nz, 'crossing', 0.8)
print('crossings', stats['crossings'], flush=True)

# An approach dash can overlap a zebra and extend beyond the rendered road edge.
# Reclip those dashes as well, using only the pieces that survived bridge clearing.
crossing_tree = STRtree(crossing_footprints)
markings = groups.get('road_marking', [])
marking_ids = {id(triangle) for triangle in markings}
replaced = set()
for dash, triangles in lane_dashes:
    crossing_hits = crossing_tree.query(dash, predicate='dwithin', distance=4.2)
    if not len(crossing_hits):
        continue
    if not all(id(triangle) in marking_ids for triangle in triangles):
        continue
    surfaces = visible_paint_surfaces(dash)
    if dash.area - sum(piece.area for _, piece in surfaces) <= 1e-8:
        continue
    replaced.update(id(triangle) for triangle in triangles)
    crossing_area = unary_union([crossing_footprints[i] for i in crossing_hits])
    for plane, piece in surfaces:
        drape_road_paint(piece.difference(crossing_area), plane)
if replaced:
    retained = [(triangle, uv) for triangle, uv in zip(markings, group_uvs['road_marking'])
                if id(triangle) not in replaced]
    groups['road_marking'] = [triangle for triangle, _ in retained]
    group_uvs['road_marking'] = [uv for _, uv in retained]
print('crossing approach dashes clipped', len(replaced) // 2, flush=True)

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
