def crossing_ground(x, z):
    return terrain_at(x, z, heights, cell_x, cell_z)


def add_crossing_deck(road, rail_samples, cx, cz, dx, dz, half_width, motor):
    # Use the same chord and interpolated height as the exported rail heads.
    chord = min(zip(rail_samples, rail_samples[1:]),
                key=lambda pair: LineString(pair).distance(Point(cx, cz)))
    a, b = chord
    length = a.distance(b)
    ux, uz = (b.x - a.x) / length, (b.y - a.y) / length
    rx, rz = -uz, ux
    along = dx * rx + dz * rz
    if abs(along) < 0.25:
        return None
    first_y, last_y = crossing_ground(a.x, a.y), crossing_ground(b.x, b.y)
    road_lift = ROAD_LIFT.get(road['kind'], 0.10)

    def vertex(offset, side, ramp=False):
        distance = (offset - side * (-dz * rx + dx * rz)) / along
        x = cx + dx * distance - dz * side
        z = cz + dz * distance + dx * side
        t = ((x - a.x) * ux + (z - a.y) * uz) / length
        y = first_y + t * (last_y - first_y) + 0.30
        return x, crossing_ground(x, z) + road_lift + 0.035 if ramp else y, z

    crossing_deck_footprints.append(Polygon([
        vertex(offset, side)[::2]
        for offset, side in ((-2.35, -half_width), (-2.35, half_width),
                             (2.35, half_width), (2.35, -half_width))
    ]))
    # Clearance for the rail heads and flangeways also prevents quantized coplanar faces.
    for start, end, material in ((-2.35, -1.05, 'road_concrete'), (-1.05, -0.87, 'road_concrete'),
                                 (-0.65, -0.012, 'road_concrete'), (0.012, 0.65, 'road_concrete'),
                                 (0.87, 1.05, 'road_concrete'), (1.05, 2.35, 'road_concrete')):
        p = vertex(start, -half_width, abs(start) > 2)
        q = vertex(start, half_width, abs(start) > 2)
        r = vertex(end, half_width, abs(end) > 2)
        s = vertex(end, -half_width, abs(end) > 2)
        add_oriented(material, p, q, r)
        add_oriented(material, p, r, s)
    if motor:
        profile = [half_width - 0.60]
        for offset in (-2.35, -1.05, 1.05, 2.35):
            x, y, z = vertex(offset, 0, abs(offset) > 2)
            profile.extend(round(v, 3) for v in (x, z, y))
        drive_bridges.append(profile)
    return cx, cz, abs(1.05 / along)


def add_crossing_signal(x, z, nx, nz, multi):
    base = crossing_ground(x, z)
    add_box('traffic_pole', x, base - 0.08, z, 0.14, 3.83, 0.14)
    add_box('traffic_body', x, base + 3.39, z, 0.26, 0.28, 0.26)
    for y in ([3.84, 4.02] if multi else [3.84]):
        for slope in (-1, 1):
            for step in range(-2, 3):
                add_vertical_quad('house_brick_white', x + nz * step * 0.13,
                                  z - nx * step * 0.13, nx, nz, 0.13, 0.12,
                                  base + y + slope * step * 0.09, 0.09)
    for side in (-1, 1):
        lx, lz = x + nz * side * 0.24, z - nx * side * 0.24
        add_obox('traffic_body', lx, lz, base + 2.87, base + 3.23, nx, nz, 0.11, 0.17)
        add_obox('traffic_body', lx + nx * 0.12, lz + nz * 0.12,
                 base + 3.15, base + 3.23, nx, nz, 0.16, 0.15)
    # The red lamp heads are client meshes (crossings.json) so they can flash.
    return dict(x=round(x, 3), z=round(z, 3), y=round(base + 3.03, 3),
                angle=round(math.atan2(nx, nz), 4))


def add_crossing_barrier(x, z):
    base = crossing_ground(x, z)
    for band in range(5):
        add_box(('house_brick_red', 'house_brick_white')[band % 2],
                x, base - 0.05 + band * 0.24, z, 0.35, 0.24, 0.35)
    add_box('traffic_body', x, base + 0.72, z, 0.28, 0.43, 0.48)
    # The striped arm is a client mesh hinged on top of the counterweight (crossings.json).
    return base + 1.15


def add_crossing_fences(cx, cz, ux, uz):
    for side in (-1, 1):
        for end in (-1, 1):
            x, z = cx - uz * side * 2.4, cz + ux * side * 2.4
            edge = LineString([(x, z), (x + ux * end * 26, z + uz * end * 26)])
            for span in shapely.get_parts(edge.difference(crossing_clearance)):
                if span.length < 1:
                    continue
                ax, az = span.coords[0]
                bx, bz = span.coords[-1]
                add_fence_side(ax, az, bx, bz, 'fence_mesh', 'fence_metal', 0.07, 1.1)
                corners = [(px - uz * off, pz + ux * off)
                           for px, pz, off in ((ax, az, -0.27), (bx, bz, -0.27),
                                               (bx, bz, 0.27), (ax, az, 0.27))]
                ground = [crossing_ground(px, pz) for px, pz in corners]
                drive_buildings.append([round(v, 3) for p in corners for v in p] +
                                       [round(min(ground), 3), round(max(ground) + 1.1, 3)])


def crossing_approach_site(road, cx, cz, ax, az, distance, edge, lowest=0.0, sign=False):
    # A junction or footway can occupy the nominal roadside spot: slide along the approach
    # (forward first, then back, never closer than `lowest` to the crossing) and step the
    # setback outward until the pole stands on a free verge, clear of every roadway,
    # sidewalk, footway and neighbouring prop.
    line = LineString(road['pts'])
    start = line.project(Point(cx, cz))
    before = line.interpolate(max(0, start - 0.5))
    after = line.interpolate(min(line.length, start + 0.5))
    direction = 1 if (after.x - before.x) * ax + (after.y - before.y) * az > 0 else -1
    for shift in (0, 1.5, -1.5, 3, -3, 5, 7, 9, -4.5, -6, 11, 13, 16):
        target = distance + shift
        if target < lowest:
            continue
        station = start + direction * target
        if 0.5 < station < line.length - 0.5:
            p = line.interpolate(station)
            a, b = line.interpolate(station - 0.5), line.interpolate(station + 0.5)
            length = a.distance(b)
            px, pz = p.x, p.y
            ux, uz = (b.x - a.x) * direction / length, (b.y - a.y) * direction / length
            rec = road
        else:
            hit = nearest_road(cx + ax * target, cz + az * target,
                               {road['kind']}, max_dist=14, records=crossing_roads)
            if hit is None:
                continue
            _, rec, px, pz, ux, uz, _ = hit
            reached = (px - cx) * ax + (pz - cz) * az
            dot = ux * ax + uz * az
            if abs(reached - target) > min(8, target * 0.25) or abs(dot) < 0.65:
                continue
            if dot < 0:
                ux, uz = -ux, -uz
        for setback in (3.1, 4.0, 5.0, 6.0, 7.5, 9.0):
            margin = rec['width'] / 2 + setback
            x, z = px + uz * margin * edge, pz - ux * margin * edge
            if abs(x) < HALF_X and abs(z) < HALF_Z and not crossing_clearance.covers(Point(x, z)):
                if crossing_sidewalk_clearance.covers(Point(x, z)):
                    continue
                if all(math.hypot(x - qx, z - qz) >= 0.9 for qx, qz in crossing_prop_positions):
                    if sign and any(abs(sx - x) < 2.0 and abs(sz - z) < 2.0 for sx, sz in sign_positions):
                        continue
                    return x, z, ux, uz
    return None


def add_crossing_approaches(road, cx, cz, dx, dz, rail_extent, multi, dynamic):
    props = dict(signs=0, barriers=0, signals=0, markers=0)
    road_line = LineString(road['pts'])
    for side in (-1, 1):
        approach_x, approach_z = side * dx, side * dz
        for distance, prop in ((rail_extent + 5, 'barrier'), (rail_extent + 8, 'signal'),
                               (rail_extent + 2, 'stop'), (12, 'marker'), (19, 'marker'),
                               (26, 'marker'), (50, 'rail_approach_1'),
                               (100, 'rail_approach_2'), (150, 'rail_approach_3')):
            for edge in ((-1, 1) if prop == 'marker' else (1,)):
                is_sign = prop in ('stop', 'rail_approach_1', 'rail_approach_2', 'rail_approach_3')
                lowest = rail_extent + 1.2 if prop == 'stop' else 0.0
                site = crossing_approach_site(road, cx, cz, approach_x, approach_z, distance, edge,
                                              lowest, is_sign)
                if site is None and prop == 'stop':
                    # Last resort: the left verge still faces the approaching driver.
                    site = crossing_approach_site(road, cx, cz, approach_x, approach_z, distance,
                                                  -edge, lowest, True)
                    if site is not None:
                        print('  crossing stop on left verge, side', side, flush=True)
                if site is None:
                    print('  crossing prop skipped', prop, 'side', side, 'distance', round(distance, 1),
                          'no clear verge', flush=True)
                    continue
                x, z, ux, uz = site
                crossing_prop_positions.append((x, z))
                print('  crossing prop', prop, 'side', side, round(x, 2), round(z, 2), flush=True)
                if prop == 'barrier':
                    hinge = add_crossing_barrier(x, z)
                    props['barriers'] += 1
                    # Lowered, the arm points at the road centreline and closes the
                    # approaching (right-hand) lane.
                    ax, az = -uz * edge, ux * edge
                    reach = road_line.distance(Point(x, z))
                    dynamic['barriers'].append(dict(
                        x=round(x, 3), z=round(z, 3), y=round(hinge, 3),
                        angle=round(math.atan2(ax, az), 4),
                        length=round(min(9.0, max(3.0, reach - 0.3)), 2), side=side))
                elif prop == 'signal':
                    signal = add_crossing_signal(x, z, ux, uz, multi)
                    signal['side'] = side
                    dynamic['signals'].append(signal)
                    props['signals'] += 1
                elif prop == 'marker':
                    base = crossing_ground(x, z)
                    props['markers'] += 1
                    for band in range(3):
                        add_box(('house_brick_white', 'traffic_body')[band % 2],
                                x, base - 0.03 + band * 0.26, z, 0.14, 0.26, 0.14)
                else:
                    old_count = stats['signs']
                    add_sign(x, z, ux, uz, prop, 0.9)
                    props['signs'] += stats['signs'] - old_count
                    if prop == 'stop':
                        props['stops'] = props.get('stops', 0) + stats['signs'] - old_count
    return props


def build_rail_crossings():
    counts = dict(level_crossing=0, crossing=0, outside=0, duplicate=0, unmatched=0)
    nodes = [e for e in osm['elements'] if e['type'] == 'node'
             and (e.get('tags') or {}).get('railway') in ('level_crossing', 'crossing')]
    pending = []
    for element in sorted(nodes, key=lambda e: (e['tags']['railway'] != 'level_crossing', e['id'])):
        kind = element['tags']['railway']
        point = xy(element['lon'], element['lat'])
        if abs(point[0]) >= HALF_X or abs(point[1]) >= HALF_Z:
            counts['outside'] += 1
            print('rail crossing outside', element['id'], kind, point, flush=True)
            continue
        pending.append((element['id'], kind, Point(point)))

    placed = []
    for osm_id, kind, point in pending:
        motor = kind == 'level_crossing'
        if any(point.distance(other) <= 30 for other in placed):
            counts['duplicate'] += 1
            print('rail crossing duplicate', osm_id, kind, flush=True)
            continue
        kinds = crossing_drive_kinds if motor else {'footway', 'path', 'pedestrian', 'steps', 'cycleway'}
        road_hit = nearest_road(point.x, point.y, kinds, max_dist=6, records=crossing_roads)
        if motor and road_hit:
            road = road_hit[1]
            line = LineString(road['pts'])
            station = line.project(point)
            if min(station, line.length - station) < 1:
                connected = [rec for rec in crossing_roads if rec is not road
                             and rec['kind'] in crossing_drive_kinds]
                if nearest_road(point.x, point.y, kinds, max_dist=1, records=connected) is None:
                    counts['unmatched'] += 1
                    print('rail crossing unmatched', osm_id, kind, (point.x, point.y),
                          'drivable road ends at rail', flush=True)
                    continue
        decks = []
        if road_hit:
            _, road, px, pz, dx, dz, _ = road_hit
            road_line = LineString(road['pts'])
            # Neighboring tracks in a cluster get individual flangeways.
            for _, _, line in rail_ways:
                if line.distance(point) > 31:
                    continue
                samples = resample(line, 5.0)
                if len(samples) < 2:
                    continue
                hits = shapely.get_parts(road_line.intersection(LineString(samples)))
                for hit in hits:
                    if hit.geom_type != 'Point' or hit.distance(point) > 30:
                        continue
                    if any(hit.distance(Point(x, z)) < 0.8 for x, z, _ in decks):
                        continue
                    local_road = nearest_road(hit.x, hit.y, kinds, max_dist=1, records=[road])
                    _, _, _, _, hx, hz, _ = local_road
                    deck = add_crossing_deck(road, samples, hit.x, hit.y, hx, hz,
                                             (road['width'] + 1) / 2 if motor else 1.15, motor)
                    if deck:
                        decks.append(deck)
        if not decks:
            counts['unmatched'] += 1
            print('rail crossing unmatched', osm_id, kind, (point.x, point.y),
                  'road' if not road_hit else 'track geometry', flush=True)
            continue
        placed.append(point)
        counts[kind] += 1
        cx, cz, _ = min(decks, key=lambda deck: Point(deck[:2]).distance(point))
        if motor:
            extent = max(abs((x - cx) * dx + (z - cz) * dz) + edge for x, z, edge in decks)
            rail_hit = nearest_rail((cx, cz))
            add_crossing_fences(cx, cz, rail_hit[3], rail_hit[4])
            dynamic = dict(id=str(osm_id), name=road['name'] or road['kind'],
                           centre=[round(cx, 3), round(cz, 3)],
                           y=round(crossing_ground(cx, cz), 3),
                           road=[round(dx, 4), round(dz, 4)],
                           rail=[round(rail_hit[3], 4), round(rail_hit[4], 4)],
                           halfLength=round(extent, 2), halfWidth=round((road['width'] + 1) / 2, 2),
                           tracks=len(decks), barriers=[], signals=[])
            props = add_crossing_approaches(road, cx, cz, dx, dz, extent, len(decks) > 1, dynamic)
            dynamic_crossings.append(dynamic)
        else:
            props = {}
        print('rail crossing placed', osm_id, kind, road['name'] or road['kind'],
              'center', round(cx, 2), round(cz, 2), 'direction', round(dx, 4), round(dz, 4),
              'ground', round(crossing_ground(cx, cz), 2), 'tracks', len(decks), props, flush=True)
    print('rail crossings', counts, flush=True)


crossing_drive_kinds = (drive_kinds | {'motorway', 'trunk'}) - {'pedestrian'}
crossing_roads = [rec for rec in way_records
                  if rec['kind'] in crossing_drive_kinds | {'footway', 'path', 'pedestrian', 'steps', 'cycleway'}]
crossing_clearance = unary_union([
    LineString(rec['pts']).buffer(rec['width'] / 2 + 1.6)
    for rec in crossing_roads
])
# Sidewalks run 2.2 m (major roads) or 1.6 m beyond the asphalt; keep poles off them.
crossing_sidewalk_clearance = unary_union([
    LineString(rec['pts']).buffer(rec['width'] / 2 + (
        2.4 if rec['kind'] in ('motorway', 'trunk', 'primary', 'secondary') else 1.8))
    for rec in crossing_roads
])
crossing_prop_positions = []
crossing_deck_footprints = []
dynamic_crossings = []
build_rail_crossings()


def rail_manifest():
    # Rail-head polylines (y = terrain + 0.3, as the rendered rails) for the client train.
    bounds = shapely.box(-HALF_X + 1, -HALF_Z + 1, HALF_X - 1, HALF_Z - 1)
    rails = []
    for way_id, (tags, pts, line) in zip(rail_way_ids, rail_ways):
        parts = [part for part in shapely.get_parts(line.intersection(bounds))
                 if part.geom_type == 'LineString' and part.length >= 5]
        for index, part in enumerate(parts):
            dense = shapely.segmentize(part, 20.0)
            rails.append(dict(
                id=str(way_id) if len(parts) == 1 else f'{way_id}-{index}',
                points=[[round(x, 1), round(terrain_at(x, z, heights, cell_x, cell_z) + 0.3, 2), round(z, 1)]
                        for x, z in dense.coords]))
    return rails


crossings_manifest = {
    'format': 'bell-okhtyrka-crossings',
    'version': 1,
    # Each signal carries two red lamps, offset sideways and forward from its pole.
    'lamp': {'lateral': 0.24, 'forward': 0.125, 'radius': 0.115},
    'crossings': dynamic_crossings,
    'rails': rail_manifest(),
}
print('crossings manifest', len(dynamic_crossings), 'crossings',
      len(crossings_manifest['rails']), 'rails',
      sum(len(c['barriers']) for c in dynamic_crossings), 'barriers',
      sum(len(c['signals']) for c in dynamic_crossings), 'signals', flush=True)

# Keep the existing lane markings off the raised concrete and out of the flangeways.
crossing_deck_mask = prep(unary_union(crossing_deck_footprints).buffer(0.15))
if 'road_marking' in groups:
    markings = groups['road_marking']
    marking_uvs = group_uvs.get('road_marking')
    kept_markings = []
    kept_marking_uvs = []
    for index, triangle in enumerate(markings):
        if crossing_deck_mask.intersects(Polygon([p[::2] for p in triangle])):
            continue
        kept_markings.append(triangle)
        if marking_uvs is not None:
            kept_marking_uvs.append(marking_uvs[index])
    groups['road_marking'] = kept_markings
    if marking_uvs is not None:
        group_uvs['road_marking'] = kept_marking_uvs
    print('road marking triangles removed at rail crossings',
          len(markings) - len(kept_markings), flush=True)
