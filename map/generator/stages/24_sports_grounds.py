# --- sports grounds: pitches, courts, tracks, outdoor gyms (WT-130) -------------------
# Everything real comes from `map/sources/sports-grounds` (OSM outlines and operator observations);
# this block only builds what the file lists. School-yard courts are marked `assumption`:
# the generator picks free flat ground inside the school outline.
SPORTS_SURFACES = {'grass': 'green_grass', 'dirt': 'path', 'hard': 'asphalt_plain'}
TRACK_MATERIAL = 'road_concrete'   # a light-grey concrete ring; `path` merged with the dirt around it
LINE_MATERIAL = 'road_marking'
LINE_W = 0.12
sports_stats = {'grounds': 0, 'assumed': 0, 'unplaced': 0}


def sports_quad(material, cx, cz, ux, uz, half_len, half_wid, lift=0.07, cell=4.0):
    """Flat marking/surface quad that follows the terrain (a grid of cells, each at its ground height)."""
    wx, wz = -uz, ux
    na, nb = max(1, math.ceil(half_len * 2 / cell)), max(1, math.ceil(half_wid * 2 / cell))
    for ia in range(na):
        a0 = -half_len + 2 * half_len * ia / na
        a1 = -half_len + 2 * half_len * (ia + 1) / na
        for ib in range(nb):
            b0 = -half_wid + 2 * half_wid * ib / nb
            b1 = -half_wid + 2 * half_wid * (ib + 1) / nb
            corners = []
            for a, b in ((a0, b0), (a1, b0), (a1, b1), (a0, b1)):
                x, z = cx + ux * a + wx * b, cz + uz * a + wz * b
                corners.append((x, terrain_at(x, z, heights, cell_x, cell_z) + lift, z))
            add_oriented(material, corners[0], corners[1], corners[2])
            add_oriented(material, corners[0], corners[2], corners[3])


def sports_obstacle(cx, cz, ux, uz, half_len, half_wid, height):
    """Collision row for the parts a car must not drive through (goals, hoop poles)."""
    wx, wz = -uz, ux
    corners = [(cx + ux * a + wx * b, cz + uz * a + wz * b)
               for a, b in ((-half_len, -half_wid), (half_len, -half_wid), (half_len, half_wid), (-half_len, half_wid))]
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    drive_buildings.append([round(v, 2) for pair in corners for v in pair] + [round(base, 2), round(base + height, 2)])


def sports_pitch(cx, cz, ux, uz, ground_l, ground_w, surface):
    """Football pitch with markings and goals, fitted inside the ground."""
    scale = min(1.0, (ground_l - 4) / 96.0, (ground_w - 4) / 58.0)
    hl, hw = 48.0 * scale, 29.0 * scale
    wx, wz = -uz, ux
    sports_quad(SPORTS_SURFACES[surface], cx, cz, ux, uz, hl + 1.2, hw + 1.2, lift=0.05)
    if surface == 'grass':
        for a0, b0, a1, b1 in ((-hl, -hw, hl, -hw), (-hl, hw, hl, hw), (-hl, -hw, -hl, hw),
                               (hl, -hw, hl, hw), (0, -hw, 0, hw)):
            mx, mz = (a0 + a1) / 2, (b0 + b1) / 2
            sports_quad(LINE_MATERIAL, cx + ux * mx + wx * mz, cz + uz * mx + wz * mz, ux, uz,
                        max(abs(a1 - a0) / 2, LINE_W), max(abs(b1 - b0) / 2, LINE_W), lift=0.11, cell=2.0)
        radius = 9.15 * scale
        for i in range(24):
            t0, t1 = 2 * math.pi * i / 24, 2 * math.pi * (i + 1) / 24
            ax, az = cx + ux * radius * math.cos(t0) + wx * radius * math.sin(t0), cz + uz * radius * math.cos(t0) + wz * radius * math.sin(t0)
            bx, bz = cx + ux * radius * math.cos(t1) + wx * radius * math.sin(t1), cz + uz * radius * math.cos(t1) + wz * radius * math.sin(t1)
            mx, mz = (ax + bx) / 2, (az + bz) / 2
            chord = math.hypot(bx - ax, bz - az)
            if chord > 1e-3:
                sports_quad(LINE_MATERIAL, mx, mz, (bx - ax) / chord, (bz - az) / chord, chord / 2, LINE_W, lift=0.11, cell=1.0)
    for sign in (1, -1):
        sports_goal(cx + ux * hl * sign, cz + uz * hl * sign, ux * sign, uz, 7.32 * scale)


def sports_goal(cx, cz, ux, uz, width):
    """Goal mouth on the line, net box 1.6 m deep behind it."""
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    height = 2.44
    wx, wz = -uz, ux
    for side in (1, -1):
        add_obox('fence_metal', cx + wx * width / 2 * side, cz + wz * width / 2 * side, base, base + height,
                 ux, uz, 0.06, 0.06)
    add_obox('fence_metal', cx + ux * 0.06, cz + uz * 0.06, base + height - 0.06, base + height + 0.06, ux, uz, 0.06, width / 2 + 0.06)
    add_obox('fence_mesh', cx + ux * 0.85, cz + uz * 0.85, base, base + height, ux, uz, 0.8, width / 2,
             faces=OBOX_NO_BOTTOM)
    sports_obstacle(cx + ux * 0.85, cz + uz * 0.85, ux, uz, 0.85, width / 2, height)


def sports_track(cx, cz, ux, uz, half_len, half_wid, width=5.0):
    """Running ring: two straights per side, semicircles at both ends; inner and outer edge lines."""
    # one straight per side
    wx, wz = -uz, ux
    for side in (1, -1):
        off = side * (half_wid + width / 2)
        sports_quad(TRACK_MATERIAL, cx + wx * off, cz + wz * off, ux, uz, half_len, width / 2, lift=0.045)
    segments = 10
    for end in (1, -1):
        ex, ez = cx + ux * half_len * end, cz + uz * half_len * end
        for i in range(segments):
            t0, t1 = -math.pi / 2 + math.pi * i / segments, -math.pi / 2 + math.pi * (i + 1) / segments
            r0, r1 = half_wid, half_wid + width
            a = (ex + ux * math.cos(t0) * end * r0 + wx * math.sin(t0) * r0, ez + uz * math.cos(t0) * end * r0 + wz * math.sin(t0) * r0)
            b = (ex + ux * math.cos(t1) * end * r0 + wx * math.sin(t1) * r0, ez + uz * math.cos(t1) * end * r0 + wz * math.sin(t1) * r0)
            c = (ex + ux * math.cos(t1) * end * r1 + wx * math.sin(t1) * r1, ez + uz * math.cos(t1) * end * r1 + wz * math.sin(t1) * r1)
            d = (ex + ux * math.cos(t0) * end * r1 + wx * math.sin(t0) * r1, ez + uz * math.cos(t0) * end * r1 + wz * math.sin(t0) * r1)
            mid = ((a[0] + c[0]) / 2, (a[1] + c[1]) / 2)
            chord = math.hypot(b[0] - a[0], b[1] - a[1])
            if chord > 1e-3:
                dirx, dirz = (b[0] - a[0]) / chord, (b[1] - a[1]) / chord
                sports_quad(TRACK_MATERIAL, mid[0], mid[1], dirx, dirz, chord / 2 + 0.05, width / 2, lift=0.045, cell=2.0)
        for radius in (half_wid, half_wid + width):
            for i in range(segments * 2):
                t0, t1 = -math.pi / 2 + math.pi * i / (segments * 2), -math.pi / 2 + math.pi * (i + 1) / (segments * 2)
                a = (ex + ux * math.cos(t0) * end * radius + wx * math.sin(t0) * radius, ez + uz * math.cos(t0) * end * radius + wz * math.sin(t0) * radius)
                b = (ex + ux * math.cos(t1) * end * radius + wx * math.sin(t1) * radius, ez + uz * math.cos(t1) * end * radius + wz * math.sin(t1) * radius)
                chord = math.hypot(b[0] - a[0], b[1] - a[1])
                if chord > 1e-3:
                    sports_quad(LINE_MATERIAL, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / chord, (b[1] - a[1]) / chord,
                                chord / 2, LINE_W / 2, lift=0.1, cell=1.0)


def sports_court(cx, cz, ux, uz, ground_l, ground_w, surface):
    """Basketball court 28 x 15 m: surface, outline, centre line, two keys, two hoops."""
    scale = min(1.0, (ground_l - 2) / 30.0, (ground_w - 2) / 17.0)
    hl, hw = 14.0 * scale, 7.5 * scale
    wx, wz = -uz, ux
    sports_quad(SPORTS_SURFACES[surface], cx, cz, ux, uz, hl + 1.0, hw + 1.0, lift=0.05)
    for a0, b0, a1, b1 in ((-hl, -hw, hl, -hw), (-hl, hw, hl, hw), (-hl, -hw, -hl, hw),
                           (hl, -hw, hl, hw), (0, -hw, 0, hw)):
        mx, mz = (a0 + a1) / 2, (b0 + b1) / 2
        sports_quad(LINE_MATERIAL, cx + ux * mx + wx * mz, cz + uz * mx + wz * mz, ux, uz,
                    max(abs(a1 - a0) / 2, LINE_W), max(abs(b1 - b0) / 2, LINE_W), lift=0.1, cell=2.0)
    for end in (1, -1):
        # key: 5.8 m from the end line, 4.9 m wide (two side lines and the free-throw line)
        for side in (1, -1):
            sports_quad(LINE_MATERIAL, cx + ux * (hl - 2.9) * end + wx * 2.45 * side, cz + uz * (hl - 2.9) * end + wz * 2.45 * side,
                        ux, uz, 2.9, LINE_W, lift=0.1, cell=2.0)
        sports_quad(LINE_MATERIAL, cx + ux * (hl - 5.8) * end, cz + uz * (hl - 5.8) * end, ux, uz, LINE_W, 2.45, lift=0.1, cell=2.0)
        base = terrain_at(cx + ux * (hl + 1.2) * end, cz + uz * (hl + 1.2) * end, heights, cell_x, cell_z)
        px, pz = cx + ux * (hl + 1.2) * end, cz + uz * (hl + 1.2) * end
        add_obox('lamp_pole', px, pz, base, base + 3.6, ux, uz, 0.1, 0.1)
        add_vertical_quad('plate_blue', px - ux * 1.2 * end, pz - uz * 1.2 * end, ux * end, uz * end, 1.8, 1.05, base + 3.05)
        add_obox('fence_metal', px - ux * 0.6 * end, pz - uz * 0.6 * end, base + 2.9, base + 3.05, ux, uz, 0.3, 0.225)
        sports_obstacle(px, pz, ux, uz, 0.3, 0.3, 3.6)


def sports_gym(cx, cz, ux, uz):
    """Five outdoor trainers along one line: bench, parallel bars, pull-up bar, two incline benches."""
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    wx, wz = -uz, ux
    for i, kind in enumerate(('bench', 'bars', 'pullup', 'incline', 'incline')):
        px, pz = cx + ux * (i * 2.2 - 4.4), cz + uz * (i * 2.2 - 4.4)
        b = terrain_at(px, pz, heights, cell_x, cell_z)
        if kind == 'bench':
            add_obox('fence_metal', px, pz, b, b + 0.45, ux, uz, 0.9, 0.22)
        elif kind == 'bars':
            for side in (1, -1):
                add_obox('fence_metal', px + wx * 0.3 * side, pz + wz * 0.3 * side, b + 1.1, b + 1.2, ux, uz, 1.2, 0.03)
                for end in (1, -1):
                    add_obox('fence_metal', px + wx * 0.3 * side + ux * 1.0 * end, pz + wz * 0.3 * side + uz * 1.0 * end, b, b + 1.1, ux, uz, 0.04, 0.04)
        elif kind == 'pullup':
            for end in (1, -1):
                add_obox('fence_metal', px + ux * 0.8 * end, pz + uz * 0.8 * end, b, b + 2.3, ux, uz, 0.04, 0.04)
            add_obox('fence_metal', px, pz, b + 2.2, b + 2.28, ux, uz, 0.84, 0.02)
        else:
            add_obox('fence_wood', px, pz, b, b + 0.5, ux, uz, 0.9, 0.25)
            add_obox('fence_wood', px + ux * 0.75, pz + uz * 0.75, b + 0.5, b + 1.0, ux, uz, 0.3, 0.25)
        sports_obstacle(px, pz, ux, uz, 1.2, 0.4, 2.3)


def sports_fence(cx, cz, ux, uz, half_len, half_wid, height=1.1):
    """Low mesh fence round the ground, one quad per 2.5 m."""
    wx, wz = -uz, ux
    edges = (((-half_len, -half_wid), (half_len, -half_wid)), ((half_len, -half_wid), (half_len, half_wid)),
             ((half_len, half_wid), (-half_len, half_wid)), ((-half_len, half_wid), (-half_len, -half_wid)))
    for (a0, b0), (a1, b1) in edges:
        length = math.hypot(a1 - a0, b1 - b0)
        steps = max(1, math.ceil(length / 2.5))
        dx, dz = (a1 - a0) / length, (b1 - b0) / length
        for i in range(steps):
            t = (i + 0.5) / steps
            x, z = cx + ux * (a0 + (a1 - a0) * t) + wx * (b0 + (b1 - b0) * t), cz + uz * (a0 + (a1 - a0) * t) + wz * (b0 + (b1 - b0) * t)
            base = terrain_at(x, z, heights, cell_x, cell_z)
            add_vertical_quad('fence_mesh', x, z, -dz, dx, length / steps, height, base + height / 2)


def sports_build_ground(ground):
    cx, cz = ground['centre']
    yaw = ground.get('yaw') or 0.0
    ux, uz = math.cos(yaw), math.sin(yaw)
    surface = ground.get('surface')
    parts = ground.get('parts') or []
    if surface and 'track' not in parts:   # a stadium has the ring for its surface, not a lawn rectangle
        sports_quad(SPORTS_SURFACES[surface], cx, cz, ux, uz, ground['length'] / 2 - 0.5, ground['width'] / 2 - 0.5, lift=0.04)
    hl, hw = ground['length'] / 2, ground['width'] / 2
    if 'pitch' in parts and surface:
        inner_l, inner_w = (hl - 9.5, hw - 9.5) if 'track' in parts else (hl, hw)
        sports_pitch(cx, cz, ux, uz, inner_l * 2, inner_w * 2, surface)
    if 'track' in parts:
        scale = min(1.0, (2 * hl - 4) / 96.0, (2 * hw - 4) / 58.0)
        phl, phw = 48.0 * scale, 29.0 * scale
        sports_track(cx, cz, ux, uz, phl, phw + 3.0)
    if 'court' in parts and surface:
        sports_court(cx, cz, ux, uz, ground['length'], ground['width'], surface)
    if 'fence' in parts:
        sports_fence(cx, cz, ux, uz, hl, hw)
    sports_stats['grounds'] += 1


def sports_place_school(ground):
    """Assumption entry: put a basketball court and a gym on free flat ground inside the school outline."""
    way_id = int(ground['within'].split(':')[1])
    campus = None
    for element in osm['elements']:
        if element['type'] == 'way' and element['id'] == way_id and element.get('geometry'):
            campus = polygon_from(way_points(element['geometry']))
            break
    if campus is None or campus.is_empty:
        sports_stats['unplaced'] += 1
        return
    taken = unary_union(building_polys).buffer(2.0) if building_polys else None
    roads = unary_union([LineString(rec['pts']).buffer(rec['width'] / 2 + 2.5)
                         for rec in way_records if rec['kind'] in DRIVE_KINDS and len(rec['pts']) >= 2])
    rect = campus.minimum_rotated_rectangle
    coords = list(rect.exterior.coords)
    edge = math.hypot(coords[1][0] - coords[0][0], coords[1][1] - coords[0][1])
    yaw = math.atan2(coords[1][1] - coords[0][1], coords[1][0] - coords[0][0]) if edge >= math.hypot(coords[2][0] - coords[1][0], coords[2][1] - coords[1][1]) \
        else math.atan2(coords[2][1] - coords[1][1], coords[2][0] - coords[1][0])
    ux, uz = math.cos(yaw), math.sin(yaw)
    need_l, need_w = 34.0, 19.0      # court 30 x 17 + gym strip 4 m along the long side
    ccx, ccz = campus.centroid.x, campus.centroid.y
    best = None
    step = 3.0
    minx, minz, maxx, maxz = campus.bounds
    reach = int(math.hypot(maxx - minx, maxz - minz) / 2 / step) + 1
    for ia in range(-reach, reach + 1):
        for ib in range(-reach, reach + 1):
            x, z = ccx + ux * ia * step + -uz * ib * step, ccz + uz * ia * step + ux * ib * step
            spot = Polygon([(x + ux * p + -uz * q, z + uz * p + ux * q)
                            for p, q in ((-need_l / 2, -need_w / 2), (need_l / 2, -need_w / 2), (need_l / 2, need_w / 2), (-need_l / 2, need_w / 2))])
            if not campus.contains(spot) or (taken is not None and taken.intersects(spot)) or roads.intersects(spot) \
                    or river_limit.intersects(spot):
                continue
            score = math.hypot(x - ccx, z - ccz)
            if best is None or score < best[0]:
                best = (score, x, z)
    if best is None:
        sports_stats['unplaced'] += 1
        print('sports: no free ground in', ground['id'], flush=True)
        return
    _, x, z = best
    parts = ground['parts']
    if 'basketball' in parts:
        sports_court(x, z, ux, uz, 30.0, 17.0, 'hard')
    if 'gym' in parts:
        sports_gym(x - uz * 10.5, z + ux * 10.5, ux, uz)
    sports_stats['assumed'] += 1
    sports_stats['grounds'] += 1

if True:
    for _ground in sources.entries('sports-grounds'):
        if _ground['source'] == 'assumption':
            sports_place_school(_ground)
        else:
            sports_build_ground(_ground)
    print('sports grounds', sports_stats, flush=True)
print('furniture totals', stats, flush=True)
