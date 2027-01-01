# --- bridges over water ------------------------------------------------------
BRIDGE_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street'}
water_union = unary_union([body['poly'] for body in water_bodies])
bridge_count = 0
bridge_seen = set()
bridge_records = []
crossing_centers = []

def mesh_height(x, z):
    """Height of the rendered terrain triangle under a point (not the bilinear cell)."""
    gx = (x + HALF_X) / cell_x
    gz = (z + HALF_Z) / cell_z
    ix = min(max(int(gx), 0), GRID - 1)
    iz = min(max(int(gz), 0), GRID - 1)
    u = min(max(gx - ix, 0), 1)
    v = min(max(gz - iz, 0), 1)
    h00 = heights[iz][ix]
    h10 = heights[iz][ix + 1]
    h01 = heights[iz + 1][ix]
    h11 = heights[iz + 1][ix + 1]
    if u >= v:
        return h00 + (h10 - h00) * u + (h11 - h10) * v
    return h00 + (h11 - h01) * u + (h01 - h00) * v

# WT-77: a drivable road whose end runs into water with no mapped continuation still gets a
# bridge. The line is continued straight across the water (plus a landing) as a virtual road
# that only feeds the bridge builder; it is not drawn and never reaches `driveRoads`.
# Only through roads: a residential lane ending at a pond or the river is a landing, not a bridge.
DEADEND_KINDS = {'primary', 'secondary', 'tertiary'}
DEADEND_REACH_M = 40.0
DEADEND_MAX_SPAN_M = 400.0
DEADEND_LANDING_M = 40.0
_water_prep = prep(water_union)

def _real_water_crossings():
    centers = []
    for rec in way_records:
        if rec['kind'] not in BRIDGE_KINDS or rec['width'] < 3 or len(rec['pts']) < 2:
            continue
        inter = LineString(rec['pts']).intersection(water_union)
        if inter.is_empty:
            continue
        parts = [inter] if inter.geom_type == 'LineString' else [g for g in getattr(inter, 'geoms', []) if g.geom_type == 'LineString']
        for g in parts:
            if g.length >= 1.5:
                c = g.interpolate(0.5, normalized=True)
                centers.append((c.x, c.y))
    return centers

def _dead_end_extensions():
    real = _real_water_crossings()
    found = []
    for rec in way_records:
        if rec['kind'] not in DEADEND_KINDS or rec['width'] < 3 or len(rec['pts']) < 2:
            continue
        for at_end in (True, False):
            pts = list(rec['pts']) if at_end else list(reversed(rec['pts']))
            tip = pts[-1]
            if _water_prep.contains(Point(tip)):
                continue
            # direction of the last ~12 m, so a tiny last segment cannot flip the heading
            back = next((p for p in reversed(pts[:-1]) if math.hypot(tip[0] - p[0], tip[1] - p[1]) >= 12.0), pts[0])
            length = math.hypot(tip[0] - back[0], tip[1] - back[1]) or 1.0
            dx, dz = (tip[0] - back[0]) / length, (tip[1] - back[1]) / length
            entry = exit_ = None
            d = 1.0
            while d <= DEADEND_REACH_M + DEADEND_MAX_SPAN_M:
                inside = _water_prep.contains(Point(tip[0] + dx * d, tip[1] + dz * d))
                if entry is None:
                    if d > DEADEND_REACH_M:
                        break
                    if inside:
                        entry = d
                elif not inside:
                    exit_ = d
                    break
                d += 1.0
            if entry is None or exit_ is None:
                continue
            mid = (tip[0] + dx * (entry + exit_) / 2, tip[1] + dz * (entry + exit_) / 2)
            if any(math.hypot(mid[0] - cx, mid[1] - cz) < 40.0 for cx, cz in real):
                continue  # a mapped way already bridges this water
            total = exit_ + DEADEND_LANDING_M
            ext = [(tip[0] + dx * s, tip[1] + dz * s) for s in range(5, int(total) + 5, 5)]
            found.append({'kind': rec['kind'], 'name': rec['name'], 'pts': pts + ext,
                          'width': rec['width'], 'virtual': True})
    return found

virtual_bridge_roads = []
virtual_bridge_roads = _dead_end_extensions() if not viaducts.WAYS else []
print('dead-end water approaches', len(virtual_bridge_roads),
      [(v['name'], v['kind'], [round(c) for c in v['pts'][-1]]) for v in virtual_bridge_roads], flush=True)

bridge_roads = near_segments.NearSegments((record, record['pts']) for record in way_records + virtual_bridge_roads
                            if record['kind'] in BRIDGE_KINDS)

def nearest_road_distance(x, z):
    hit = bridge_roads.nearest(x, z)
    return hit[0] if hit else 1e9

# Endpoint adjacency so a short OSM segment crossing the river can borrow the
# connected segments for a full-length approach ramp.
endpoint_map = {}
for index, record in enumerate(way_records):
    if record['kind'] not in BRIDGE_KINDS:
        continue
    for end in (0, -1):
        key = (round(record['pts'][end][0] * 2) / 2, round(record['pts'][end][1] * 2) / 2)
        endpoint_map.setdefault(key, []).append((index, end))

def endpoint_key(point):
    return (round(point[0] * 2) / 2, round(point[1] * 2) / 2)

def unit(dx, dz):
    length = math.hypot(dx, dz) or 1.0
    return dx / length, dz / length

def extend_path(record, max_extra=45.0):
    points = list(record['pts'])
    for at_start in (True, False):
        if len(points) < 2:
            break
        if at_start:
            joint = points[0]
            ox, oz = unit(points[0][0] - points[1][0], points[0][1] - points[1][1])
        else:
            joint = points[-1]
            ox, oz = unit(points[-1][0] - points[-2][0], points[-1][1] - points[-2][1])
        best = None
        for other_index, _ in endpoint_map.get(endpoint_key(joint), []):
            other = way_records[other_index]
            if other is record:
                continue
            cpts = other['pts']
            near_start = math.hypot(cpts[0][0] - joint[0], cpts[0][1] - joint[1]) < 1.0
            near_end = math.hypot(cpts[-1][0] - joint[0], cpts[-1][1] - joint[1]) < 1.0
            if near_start == near_end:
                continue
            oriented = list(cpts) if near_start else list(reversed(cpts))
            if len(oriented) < 2:
                continue
            cx, cz = unit(oriented[1][0] - oriented[0][0], oriented[1][1] - oriented[0][1])
            dot = cx * ox + cz * oz
            if dot < 0.2:
                continue
            score = dot + (0.6 if other.get('name') and other['name'] == record.get('name') else 0.0)
            if best is None or score > best[0]:
                best = (score, oriented)
        if best is not None:
            oriented = best[1]
            extension = [oriented[0]]
            travelled = 0.0
            for point in oriented[1:]:
                travelled += math.hypot(point[0] - extension[-1][0], point[1] - extension[-1][1])
                extension.append(point)
                if travelled >= max_extra:
                    break
            # A short side segment must not clip the ramp: continue straight along
            # its final tangent until the full approach length exists.
            if len(extension) >= 2:
                lx, lz = unit(extension[-1][0] - extension[-2][0], extension[-1][1] - extension[-2][1])
            else:
                lx, lz = ox, oz
            while travelled < max_extra:
                last = extension[-1]
                extension.append((last[0] + lx * 5.0, last[1] + lz * 5.0))
                travelled += 5.0
        else:
            extension = [(joint[0] + ox * d, joint[1] + oz * d) for d in (5, 10, 15, 20, 25, 30, 35, 40, 45)]
        if at_start:
            back = list(reversed(extension[1:]))
            points = back + points
        else:
            points = points + extension[1:]
    return points

def bridge_face(material, ax, az, ay, bx, bz, by, top_a, top_b):
    add_triangle(material, (ax, ay, az), (bx, by, bz), (bx, top_b, bz))
    add_triangle(material, (ax, ay, az), (bx, top_b, bz), (ax, top_a, az))

for rec in way_records + virtual_bridge_roads if not viaducts.WAYS else ():
    if rec['kind'] not in BRIDGE_KINDS or rec['width'] < 3 or rec.get('id') in embanked_ids:
        continue
    pts = rec['pts']
    if len(pts) < 2:
        continue
    line = LineString(pts)
    inter = line.intersection(water_union)
    if inter.is_empty:
        continue
    geoms = []
    if inter.geom_type == 'LineString':
        geoms = [inter]
    elif inter.geom_type in ('MultiLineString', 'GeometryCollection'):
        geoms = [g for g in inter.geoms if g.geom_type == 'LineString']
    for geom in geoms:
        if geom.length < 1.5:
            continue
        start = line.project(Point(geom.coords[0]))
        end = line.project(Point(geom.coords[-1]))
        if end < start:
            start, end = end, start
        center = (start + end) / 2
        span = end - start
        cp = line.interpolate(center)
        key = (round(cp.x / 10), round(cp.y / 10))
        if key in bridge_seen:
            continue
        body = None
        best = 1e9
        for candidate in water_bodies:
            d = candidate['poly'].distance(cp)
            if d < best:
                best = d
                body = candidate
        if body is None or best > 8:
            continue
        lift = road_surface_lift(rec['kind'], ROAD_MAT.get(rec['kind'], 'road_minor'))
        extended = extend_path(rec)
        ext_line = LineString(extended)
        s_center = ext_line.project(cp)
        pa = ext_line.interpolate(max(0, s_center - span / 2 - 8))
        pb = ext_line.interpolate(min(ext_line.length, s_center + span / 2 + 8))
        bank_a = mesh_height(pa.x, pa.y)
        bank_b = mesh_height(pb.x, pb.y)
        deck = max(bank_a, bank_b) + lift + 0.3
        hydro = body['level_at'](cp.x, cp.y)
        deck = max(deck, hydro + 2.2)
        half_water = span / 2 + 2.0
        # A river with the WT-133 channel has its steep bank right where the old ramp began to
        # follow the ground, and the step check failed on it (M36, M39, M40). There the ramp is
        # one S-curve from the deck to the ground height at its end, and the end is pushed out
        # until no step exceeds RAMP_STEP_M.
        channelled = bool(body['channel_half'])
        zone_half = span / 2 + 32.0
        if channelled:
            zone_half = max(zone_half, CHANNEL_M + RIVER_BANK_RISE_M + body['width'] / 2 + 3.0)
        samples = []
        for _attempt in range(12):
            s0 = max(0.0, s_center - zone_half)
            s1 = min(ext_line.length, s_center + zone_half)
            if s1 - s0 < 8:
                break
            end_a = ext_line.interpolate(s0)
            end_b = ext_line.interpolate(s1)
            ends = (mesh_height(end_a.x, end_a.y) + lift, mesh_height(end_b.x, end_b.y) + lift)
            # a side where the way ends earlier gets a shorter ramp, so its end still meets the road
            zones = (min(zone_half, max(half_water + 1.0, s_center - s0)),
                     min(zone_half, max(half_water + 1.0, s1 - s_center)))
            samples = []
            # Both landings are exact samples, even on short or non-river approaches.
            n_steps = math.ceil((s1 - s0) / 2.5)
            for k in range(n_steps + 1):
                s = s0 + (s1 - s0) * k / n_steps
                p = ext_line.interpolate(s)
                t = abs(s - s_center)
                edge = mesh_height(p.x, p.y) + lift
                side_zone = zones[0] if s < s_center else zones[1]
                if t <= half_water:
                    h = deck
                elif t >= side_zone:
                    h = edge
                else:
                    u = (t - half_water) / max(side_zone - half_water, 1.0)
                    smooth = u * u * (3 - 2 * u)
                    far = (ends[0] if s < s_center else ends[1]) if channelled else edge
                    h = deck * (1 - smooth) + far * smooth
                q0 = ext_line.interpolate(max(0.0, s - 0.5))
                q1 = ext_line.interpolate(min(ext_line.length, s + 0.5))
                tx, tz = q1.x - q0.x, q1.y - q0.y
                length = math.hypot(tx, tz) or 1.0
                tx, tz = tx / length, tz / length
                rx, rz = -tz, tx
                samples.append((p.x, p.y, h, rx, rz, t))
            if not channelled or len(samples) < 2:
                break
            if max(abs(samples[i][2] - samples[i - 1][2]) for i in range(1, len(samples))) <= RAMP_STEP_M:
                break
            zone_half += 10.0
        if s1 - s0 < 8:
            continue
        if len(samples) < 2:
            continue
        if any(nearest_road_distance(point[0], point[1]) > 3.0 for point in samples):
            # A dead-end or sharply turning way can cross the buffer without a drivable bridge.
            continue
        bridge_seen.add(key)
        drivable = rec['kind'] in road_trees.DRIVABLE
        carriage = bridge_deck.carriage_half(rec['width'], rec.get('drawWidth', rec['width']))
        half_w = bridge_deck.outer_half(carriage) if drivable else (rec['width'] + 0.6) / 2
        width = half_w * 2
        corridor = LineString([(p[0], p[1]) for p in samples]).buffer(half_w + 0.9, cap_style=2, join_style=2)
        crossing_centers.append((cp.x, cp.y))
        bridge_records.append({
            'samples': samples, 'width': width, 'half_w': half_w, 'span': span,
            'carriage': carriage, 'walk': bridge_deck.PAVEMENT_W_M, 'drivable': drivable,
            'body': body, 'hydro': hydro, 'deck': deck, 'lift': lift,
            'kind': rec['kind'], 'rec': rec, 'center': (cp.x, cp.y),
            'corridor': corridor, 'ext_line': ext_line, 's_center': s_center,
        })
        bridge_count += 1

if viaducts.WAYS:
    material_colors.update(viaducts.COLORS)
BRIDGE_END_M = 12
if canyon_walks:
    walk_streets = [LineString(rec['pts']).buffer(rec['drawWidth'] / 2, cap_style=2) for rec in way_records
                    if rec['kind'] in road_trees.DRIVABLE and rec['kind'] != 'track' and len(rec['pts']) > 1]
    for road in viaduct_roads:                 # a bridge meets paths only at its ends; the others run under it
        if road['kind'] in road_trees.DRIVABLE:
            ends = unary_union([Point(road['pts'][k]).buffer(BRIDGE_END_M) for k in (0, -1)])
            walk_streets.append(LineString(road['pts']).buffer(road['drawWidth'] / 2, cap_style=2).intersection(ends))
    walk_streets = unary_union(walk_streets)
    shapely.prepare(walk_streets)
    walkways.settle(canyon_walks, mesh_height, viaducts.known_ends(viaduct_roads), walk_streets)
bridge_records += viaducts.records(viaduct_roads, mesh_height, road_surface_lift, ROAD_MAT, canyon_walks)

# Remove the old road/sidewalk/markings under every deck and ramp. The bridge
# below is the only drivable surface there; no asphalt may remain on the riverbed.
import bridge_cut

bridge_surface = bridge_cut.footprint([r for r in bridge_records if not r.get('viaduct')])
for material in ('road_major', 'road_minor', 'road_service', 'road_concrete', 'road_gravel', 'road_dirt',
                 'road_sett', 'path', 'sidewalk', 'sidewalk_pavers', 'road_marking'):
    if material in groups:
        groups[material], clipped_uvs = bridge_cut.subtract(bridge_surface, groups[material], group_uvs.get(material))
        if clipped_uvs is not None:
            group_uvs[material] = clipped_uvs

road_through = road_openings.openings(
    [(r['kind'], r['pts'], r['drawWidth'] if 'drawWidth' in r else r['width'])
     for r in way_records + virtual_bridge_roads])
bridge_openings = collections.defaultdict(set)
drive_railings = []
for record in bridge_records:
    samples = record['samples']
    span = record['span']
    half_w = record['half_w']
    on_planks = record.get('style') in viaducts.foot_bridges.STYLES       # with a railing of their own
    deck_mat = viaducts.foot_bridges.deck_material(record) if on_planks else ROAD_MAT.get(record['kind'], 'road_minor')
    dress = record.get('item') or {}       # site.json: a deck of setts, iron that a model draws, lanterns
    cobbled = dress.get('deck') == 'sett'
    curb_high = bridge_deck.CURB_LOW_M if cobbled else bridge_deck.CURB_H_M
    if cobbled:
        deck_mat = 'road_sett'
        material_paints.update(OLD_PAINTS)
    deck_uv = polyline_uv([(sample[0], sample[1]) for sample in samples], 4.0, 4.0)
    for i in range(len(samples) - 1):
        ax, az, ah, arx, arz, at = samples[i]
        bx, bz, bh, brx, brz, bt = samples[i + 1]
        al = (ax + arx * half_w, ah, az + arz * half_w)
        ar = (ax - arx * half_w, ah, az - arz * half_w)
        bl = (bx + brx * half_w, bh, bz + brz * half_w)
        br = (bx - brx * half_w, bh, bz - brz * half_w)
        add_oriented(deck_mat, al, bl, br)
        add_oriented(deck_mat, al, br, ar)
        deck_tris = groups[deck_mat][-2:]
        du, dv = deck_uv(np.array([[pt[0] for pt in tri] for tri in deck_tris]),
                         np.array([[pt[2] for pt in tri] for tri in deck_tris]))
        if not on_planks:
            group_uvs[deck_mat][-2:] = [[(float(du[j, k]), float(dv[j, k])) for k in range(3)]
                                        for j in range(2)]
        for side in (1, -1):
            ex0, ez0 = ax + arx * side * half_w, az + arz * side * half_w
            ex1, ez1 = bx + brx * side * half_w, bz + brz * side * half_w
            ground0 = terrain_at(ex0, ez0, heights, cell_x, cell_z)
            ground1 = terrain_at(ex1, ez1, heights, cell_x, cell_z)
            over_water = at <= span / 2 + 2.0 or bt <= span / 2 + 2.0
            over_water = over_water or bool(record.get('viaduct'))
            thick = 0.12 if on_planks else 0.55
            bottom0 = ah - thick if over_water else min(ground0 + 0.05, ah - 0.2)
            bottom1 = bh - thick if over_water else min(ground1 + 0.05, bh - 0.2)
            if on_planks or ah - bottom0 > 0.12 or bh - bottom1 > 0.12:
                bridge_face(viaducts.foot_bridges.WOOD if on_planks else 'bridge_concrete', ex0, ez0, bottom0, ex1, ez1, bottom1, ah, bh)
            # pavement, curb and railing; a side road that joins the ramp goes through them
            sa, sb = samples[i], samples[i + 1]
            joins = not over_water and any(
                road_through(*[(s[0] + s[3] * side * off, s[1] + s[4] * side * off)
                               for s in (sa, sb)])
                for off in ((record['carriage'], half_w) if record['drivable'] else (half_w,)))
            joins = joins or walkways.joins(canyon_walks, [(s[0] + s[3] * side * half_w, s[1] + s[4] * side * half_w, s[2])
                                                           for s in (sa, sb)], mesh_height)
            joins = joins or not record.get('item', {}).get('rails', True)
            # A foot bridge mapped up to the middle of a street; one that passes high over it keeps its railing.
            joins = joins or (city_site.RAILS_OFF_STREETS and on_planks
                              and min(s[2] - mesh_height(s[0], s[1]) for s in (sa, sb)) < 1.0
                              and road_through(*[(s[0] + s[3] * side * half_w, s[1] + s[4] * side * half_w) for s in (sa, sb)]))
            # A bridge mapped up to the middle of the street it leaves: no curb across that street.
            joins = joins or (city_site.RAILS_OFF_STREETS and record['drivable'] and bool(record.get('viaduct'))
                              and min(s[2] - mesh_height(s[0], s[1]) for s in (sa, sb)) < 1.0
                              and road_through(*[(s[0] + s[3] * side * record['carriage'], s[1] + s[4] * side * record['carriage'])
                                                 for s in (sa, sb)]))
            joins = joins or viaducts.rail_gap(record, i, side)
            if record['drivable']:
                for tri in bridge_deck.pavement(sa, sb, side, record['carriage'], joins, record['walk']):
                    add_oriented('sidewalk_pavers' if cobbled else 'sidewalk', *tri)
            if joins:
                bridge_openings[(id(record), side)].add(i)
                continue
            carriage = record['carriage'] if record['drivable'] else (
                half_w - bridge_deck.CURB_W_M - record['walk'])
            embankment_rails.append(viaducts.foot_bridges.rail_box(sa, sb, side, half_w) if on_planks
                                    else bridge_deck.rail_box(sa, sb, side, carriage, record['walk']))
            if record['drivable']:
                triangles, barrier = bridge_deck.curb(sa, sb, side, carriage, curb_high)
                for tri in triangles:
                    add_triangle('bridge_concrete', *tri)
                embankment_rails.append(barrier)
        if record['kind'] in MARKING_KINDS and at <= span / 2 and not cobbled:
            if int((at / 9.0) * 2) % 2 == 0:
                for hw in (-0.08, 0.08):
                    tx, tz = unit(bx - ax, bz - az)
                    p0 = (ax + arx * hw + tx * 1.0, ah + 0.05, az + arz * hw + tz * 1.0)
                    p1 = (bx + brx * hw - tx * 1.0, bh + 0.05, bz + brz * hw - tz * 1.0)
                    p2 = (bx + brx * hw - tx * 1.0 + brx * 0.16, bh + 0.05, bz + brz * hw - tz * 1.0 + brz * 0.16)
                    add_oriented('road_marking', p0, p1, p2)
    if record.get('viaduct'):
        record['open'] = {side: bridge_openings[(id(record), side)] for side in (1, -1)}
        for material, triangle in viaducts.structure(record, mesh_height):
            add_triangle(material, *triangle)
    elif span > 5:
        for f in (0.25, 0.75):
            p = record['ext_line'].interpolate(record['s_center'] - span / 2 + span * f)
            add_box('bridge_pier', p.x, record['hydro'] - 1.2, p.y, 1.0,
                    max(0.5, record['deck'] - (record['hydro'] - 1.2) - 0.4), 1.2)
    for x, z, y, tx, tz, side in bridge_deck.lamp_places(samples, half_w, dress.get('lampsAtM', ()), record['walk']):
        old_streets.arm_lantern(add_triangle, x, z, y, tx, tz, side)
        lamp_sites.append((x, z))
        lamps += 1
    profile = []
    for p in samples:
        profile.extend([round(p[0], 2), round(p[1], 2), round(p[2] + 0.03, 2)])
    # Flat row: [halfWidth, x,z,h, x,z,h, ...] (the client samples this directly).
    drive_bridges.append([round(half_w, 2), *profile])
    for side in (1, -1):
        carriage = record['carriage'] if record['drivable'] else (
            record['half_w'] - bridge_deck.CURB_W_M - record['walk'])
        run = []
        for i, sample in enumerate(samples):
            if i < len(samples) - 1 and i not in bridge_openings[(id(record), side)]:
                run.append(sample)
                continue
            if run:
                if not on_planks and dress.get('iron') != 'model':
                    drive_railings.append(bridge_deck.rail_line(run + [sample], side, carriage, record['walk']))
                if record['drivable']:
                    drive_bridges.append(
                        bridge_deck.walk_row(run + [sample], side, record['carriage'], record['walk']))
                run = []

# Deterministic bridge checks: ramp ends meet the road, no steep steps, every
# water crossing has a bridge, the deck clears the water and sits on a road.
errors = []
for record in [r for r in bridge_records if not r.get('viaduct')]:
    samples = record['samples']
    for end in (samples[0], samples[-1]):
        edge = mesh_height(end[0], end[1]) + record['lift']
        if abs(end[2] - edge) > 0.01:
            errors.append(f"bridge {record['center']}: ramp end height {end[2]:.2f} != road {edge:.2f}")
    for i in range(1, len(samples)):
        if abs(samples[i][2] - samples[i - 1][2]) > 0.55:
            errors.append(f"bridge {record['center']}: step {abs(samples[i][2] - samples[i - 1][2]):.2f} m")
    flat = [p[2] for p in samples if p[5] <= record['span'] / 2 + 2]
    if flat and min(flat) < record['hydro'] + 1.0:
        errors.append(f"bridge {record['center']}: deck below water clearance")
    for end in (samples[0], samples[-1]):
        if nearest_road_distance(end[0], end[1]) > 3.0:
            errors.append(f"bridge {record['center']}: ramp end is off the road network")
    for sample in samples[::3]:
        if nearest_road_distance(sample[0], sample[1]) > 3.0:
            errors.append(f"bridge {record['center']}: deck sample is off the road network")
            break


for cx, cz in crossing_centers:
    if not any(math.hypot(cx - record['center'][0], cz - record['center'][1]) < 14 for record in bridge_records):
        errors.append(f"water crossing {cx:.0f},{cz:.0f} has no bridge")
if errors:
    for error in errors[:20]:
        print('BRIDGE ERROR', error, flush=True)
    raise SystemExit(f'{len(errors)} bridge validation error(s)')
print('bridges', bridge_count, 'validated', len(bridge_records),
      'pieces open for side roads', sum(map(len, bridge_openings.values())), flush=True)
