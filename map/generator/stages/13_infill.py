# --- private-sector infill: finish the frontage on every residential street --
PRIVATE_STREETS = {'residential', 'unclassified', 'living_street'}
MAIN_STREETS = {'primary', 'secondary', 'tertiary'}
building_centers = {}
def _center_key(x, z):
    return (int(x // 25), int(z // 25))

for poly in building_polys:
    c = poly.centroid
    building_centers.setdefault(_center_key(c.x, c.y), []).append((c.x, c.y))
plot_centers = {}
for plot in private_plots:
    plot_centers.setdefault(_center_key(plot['cx'], plot['cz']), []).append((plot['cx'], plot['cz']))
new_centers = {}

def near_center(grid, x, z, radius):
    kx, kz = _center_key(x, z)
    cells = int(math.ceil(radius / 25.0))
    for ix in range(kx - cells, kx + cells + 1):
        for iz in range(kz - cells, kz + cells + 1):
            for cx, cz in grid.get((ix, iz), ()):
                if math.hypot(cx - x, cz - z) <= radius:
                    return True
    return False

building_union = unary_union(building_polys)
building_obstacle_infill = prep(building_union.buffer(1.6)) if not building_union.is_empty else None
road_union_infill = unary_union([
    LineString(pts).buffer(width / 2 + 1.4, cap_style=2, join_style=2)
    for kind, pts, width in layout_segments if len(pts) >= 2
])
road_obstacle_infill = prep(road_union_infill) if not road_union_infill.is_empty else None

water_union_infill = unary_union([body['poly'] for body in water_bodies]) if water_bodies else None
water_obstacle_infill = prep(water_union_infill) if water_union_infill is not None else None
green_union_infill = unary_union([
    poly for material, poly in green_polys if material in ('green_forest', 'green_park', 'green_grass')
]) if green_polys else None
green_obstacle_infill = prep(green_union_infill) if green_union_infill is not None else None
residential_union = unary_union(residential_polys) if residential_polys else None
residential_mask = prep(residential_union) if residential_union is not None else None
# Town edge: streets stay built only near mapped buildings, never inside forests.
town_union = unary_union([poly.buffer(220.0) for poly in building_polys])
town_mask = prep(town_union)
rail_parts = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'way' and tags.get('railway') in ('rail', 'light_rail', 'narrow_gauge'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) >= 2:
            rail_parts.append(LineString(pts).buffer(4.0, cap_style=2, join_style=2))
rail_obstacle_infill = prep(unary_union(rail_parts)) if rail_parts else None
# WT-90: `map/sources/no-infill` lists grounds (world metres) where private-sector infill must not build.
# Missing or empty file leaves the infill unchanged.
no_infill_zones = sources.entries('no-infill')
# WT-136: only `none` session zones feed no-infill (the contract: `parking`/`square`/`park` change the ground).
no_infill_zones = no_infill_zones + [{'id': zone['id'], 'poly': zone['poly']}
                                     for zone in edit_zones if zone['kind'] == 'none']
no_infill_obstacle = (prep(unary_union([Polygon(zone['poly']) for zone in no_infill_zones]))
                      if no_infill_zones else None)
# A zone with `everyHouse` is known to be empty: footprints found on pictures from the air go as well.
known_empty = [Polygon(zone['poly']) for zone in no_infill_zones if zone.get('everyHouse')]
known_empty_ground = prep(unary_union(known_empty)) if known_empty else None
no_infill_rejected = 0

# Real Microsoft footprints are placed after the generated houses, but they must not lose to
# them: reserve their footprints first, so the infill candidate search avoids every real house.
microsoft_add_records = {}
microsoft_additions_obstacle = None
if MICROSOFT:
    microsoft_add_records = json.loads((MEASURED / 'microsoft-additions.json').read_text())
    _ms_add_polys = []
    for _rec in microsoft_add_records.values():
        _poly = Polygon([xy(lon, lat) for lon, lat in _rec['ring']])
        if not _poly.is_valid:
            _poly = _poly.buffer(0)
        if not _poly.is_empty:
            _ms_add_polys.append(_poly)
    microsoft_additions_obstacle = prep(unary_union(_ms_add_polys)) if _ms_add_polys else None

infill_sites = infill_ids.InfillIds(infill_ids.load_base())
infill_houses = 0
infill_house_rows = []   # WT-136: drive rows of the infill houses (scatter skips them)
INFILL_CAP = 16000


def infill_roof_material(cx, cz, ux, uz):
    """Deterministic roof palette pick for a generated infill house (no photographic sampling)."""
    r = (math.sin(cx * 12.9898 + cz * 78.233 + ux * 3.1 - uz * 5.7) * 43758.5453) % 1.0
    if r < 0.42:
        return 'roof_slate'
    if r < 0.62:
        return 'roof_brown'
    if r < 0.78:
        return 'roof_red'
    if r < 0.90:
        return 'roof_gray'
    return 'roof_metal'

def infill_house_poly(cx, cz, ux, uz, spacing=20.0):
    wx, wz = -uz, ux
    corners = [
        (cx - ux * 5.0 - wx * 4.0, cz - uz * 5.0 - wz * 4.0),
        (cx + ux * 5.0 - wx * 4.0, cz + uz * 5.0 - wz * 4.0),
        (cx + ux * 5.0 + wx * 4.0, cz + uz * 5.0 + wz * 4.0),
        (cx - ux * 5.0 + wx * 4.0, cz - uz * 5.0 + wz * 4.0),
    ]
    poly = Polygon(corners)
    if building_obstacle_infill and building_obstacle_infill.intersects(poly):
        return None
    if microsoft_additions_obstacle is not None and microsoft_additions_obstacle.intersects(poly):
        return None
    if road_obstacle_infill and road_obstacle_infill.intersects(poly):
        return None
    if water_obstacle_infill and water_obstacle_infill.intersects(poly):
        return None
    if river_limit.intersects(poly):
        return None
    if rail_obstacle_infill and rail_obstacle_infill.intersects(poly.buffer(1.0)):
        return None
    if green_obstacle_infill and green_obstacle_infill.intersects(poly):
        return None
    if near_center(building_centers, cx, cz, 17.0):
        return None
    if near_center(plot_centers, cx, cz, 19.0):
        return None
    if near_center(new_centers, cx, cz, spacing):
        return None
    if no_infill_obstacle is not None and no_infill_obstacle.intersects(poly):
        return 'no-infill'
    return corners

for way_index, rec in enumerate(way_records):
    if infill_houses >= INFILL_CAP:
        break
    if rec['kind'] not in (PRIVATE_STREETS | MAIN_STREETS) or rec['width'] < 4 or len(rec['pts']) < 2:
        continue
    line = LineString(rec['pts'])
    length = line.length
    if length < 22:
        continue
    spacing = 20.0 if rec['kind'] in PRIVATE_STREETS else 24.0
    samples = max(1, int(length // spacing))
    for k in range(samples):
        if infill_houses >= INFILL_CAP:
            break
        s = (k + 0.5) * length / samples
        p = line.interpolate(s)
        # Keep frontage density near the old measured share (~47%) without photographic data:
        # one deterministic decision per sample station along the street; short streets keep
        # their single station.
        if samples > 1:
            gate = (math.sin(p.x * 0.137 + p.y * 0.173 + rec['id'] * 0.31) * 43758.5453) % 1.0
            if gate >= 0.475:
                continue
        q0 = line.interpolate(max(0.0, s - 1.0))
        q1 = line.interpolate(min(length, s + 1.0))
        tx, tz = q1.x - q0.x, q1.y - q0.y
        tlen = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tlen, tz / tlen
        rx, rz = -tz, tx
        for side in (1, -1):
            if infill_houses >= INFILL_CAP:
                break
            offset = rec['width'] / 2 + 9.5
            bx = p.x + rx * side * offset
            bz = p.y + rz * side * offset
            in_residential = residential_mask is not None and residential_mask.contains(Point(bx, bz))
            if not (in_residential or town_mask.contains(Point(bx, bz))):
                continue
            chosen = None
            # Nearest clear frontage plot first; then along the street and further back.
            for along, extra in ((0.0, 0.0), (-8.0, 0.0), (8.0, 0.0),
                                 (0.0, 2.5), (-8.0, 2.5), (8.0, 2.5),
                                 (0.0, 5.0), (-8.0, 5.0), (8.0, 5.0),
                                 (0.0, 7.5), (-8.0, 7.5), (8.0, 7.5)):
                cx = p.x + tx * along + rx * side * (offset + extra)
                cz = p.y + tz * along + rz * side * (offset + extra)
                corners = infill_house_poly(cx, cz, tx, tz)
                if corners == 'no-infill':
                    # WT-90: a buildable plot blocked by a no-infill zone counts once.
                    no_infill_rejected += 1
                    continue
                if corners is None:
                    continue
                chosen = (cx, cz, corners)
                break
            if chosen is None:
                continue
            cx, cz, corners = chosen
            roof_mat = infill_roof_material(cx, cz, tx, tz)
            base = min(terrain_at(px, pz, heights, cell_x, cell_z) for px, pz in corners)
            seed = (int(abs(cx * 13.1 + cz * 7.7 + side * 37)) & 0xffff)
            number = str(seed % 120 + 1)
            front = (-rx * side, -rz * side)
            site_id = infill_sites.claim(rec['id'], side, cx, cz)
            edit = building_edits.get(site_id)
            _origin = (cx, cz)
            if edit is not None:
                if edit_is_removable(edit):
                    print('edit: removed', site_id, flush=True)
                    # Keep the original exclusion radius: a later sample must not respawn this house.
                    new_centers.setdefault(_center_key(*_origin), []).append(_origin)
                    continue
                yaw = edit.get('yaw') or 0.0
                house_tx, house_tz = turn_uxz(tx, tz, yaw)
                front = turn_uxz(front[0], front[1], yaw)
                moved = apply_edit(Polygon(corners), edit)
                # WT-112: the house goes where its edited outline is (E1 dropped the shift here).
                cx, cz = moved.centroid.x, moved.centroid.y
                base = min(terrain_at(px, pz, heights, cell_x, cell_z) for px, pz in moved.exterior.coords)
                print('edits: moved', site_id, flush=True)
                add_simple_house_at(cx, cz, house_tx, house_tz, base, seed, number, front, edit.get('roof') or roof_mat,
                                    edit.get('wall'), HOUSE_L * edit_scale(edit)[0], HOUSE_W * edit_scale(edit)[1], True)
            else:
                add_simple_house_at(cx, cz, tx, tz, base, seed, number, front, roof_mat)
            building_ids.append(site_id)
            infill_house_rows.append(drive_buildings[-1])   # WT-136: the footprint row of this house
            plot = private_plots[-1]
            plot['edit_id'] = site_id
            plot['street_name'] = rec.get('name')
            plot['street_key'] = (rec.get('name') or f'way{way_index}', side, way_index)
            plot['street_s'] = s
            new_centers.setdefault(_center_key(*_origin), []).append(_origin)
            infill_houses += 1

infill_sites.validate(building_edits, other_edit_targets)
_legacy_sites = infill_sites.claimed.intersection(infill_sites.legacy.values())
print('infill registry', infill_ids.REGISTRY['base'], 'matched', len(_legacy_sites),
      'absent', len(infill_sites.legacy) - len(_legacy_sites),
      'new', len(infill_sites.claimed) - len(_legacy_sites), flush=True)

# Street-based odd/even numbering for infill plots, instead of random numbers.
number_groups = {}
for plot in private_plots:
    if 'street_key' in plot:
        number_groups.setdefault(plot['street_key'], []).append(plot)
for key, plots in number_groups.items():
    plots.sort(key=lambda item: item.get('street_s', 0.0))
    start = 1 if key[1] > 0 else 2
    for index, plot in enumerate(plots):
        plot['number'] = str(start + index * 2)
        # WT-114: the infill house gets the street it faces and the number of its plot.
        if plot.get('edit_id') and plot.get('street_name'):
            building_addresses[plot['edit_id']] = f"{plot['street_name']} {plot['number']}"
print('private infill houses', infill_houses, flush=True)

# New houses from the Microsoft footprints, ids `ms/<hash>`. Their geometry is made right after the
# infill, so later passes (forest, fences) see them; the collider rows move to the end of
# `drive_buildings` just before the output, which keeps every earlier building index in place.
# A house that meets a road, water or another collider is skipped and counted.
microsoft_additions_applied = 0
microsoft_additions_rejected = {}
microsoft_additions_ids = []
microsoft_additions_row_indices = []
if MICROSOFT:
    ms_add_records = microsoft_add_records
    ms_add_road_surface = STRtree([part[2] for part in road_pieces])
    ms_add_colliders = [Polygon(list(zip(row[:8:2], row[1:8:2]))) for row in drive_buildings]
    ms_add_tree = STRtree(ms_add_colliders) if ms_add_colliders else None
    ms_add_water = globals().get('water_obstacle_infill')
    ms_add_cells = {}

    def _ms_add_cell_keys(geom):
        minx, miny, maxx, maxy = geom.bounds
        for _ix in range(int(minx // 25.0), int(maxx // 25.0) + 1):
            for _iy in range(int(miny // 25.0), int(maxy // 25.0) + 1):
                yield (_ix, _iy)

    for ms_add_id, ms_add_record in ms_add_records.items():
        ms_add_poly = Polygon([xy(lon, lat) for lon, lat in ms_add_record['ring']])
        ms_add_mrr = ms_add_poly.minimum_rotated_rectangle
        ms_add_reason = None
        if ms_add_poly.intersects(river_limit):
            ms_add_reason = 'river_setback'
        elif (len(ms_add_road_surface.query(ms_add_mrr, predicate='intersects'))
              or len(ms_add_road_surface.query(ms_add_poly, predicate='intersects'))):
            ms_add_reason = 'road_surface'
        elif ms_add_water is not None and ms_add_water.intersects(ms_add_poly):
            ms_add_reason = 'water'
        elif known_empty_ground is not None and known_empty_ground.intersects(ms_add_poly):
            ms_add_reason = 'known_empty_ground'
        else:
            if ms_add_tree is not None:
                for _i in ms_add_tree.query(ms_add_mrr, predicate='intersects'):
                    if ms_add_mrr.intersection(ms_add_colliders[int(_i)]).area > 0.1:
                        ms_add_reason = 'collider_overlap_existing'
                        break
            if ms_add_reason is None:
                _seen = set()
                for _cell in _ms_add_cell_keys(ms_add_mrr):
                    for _other_mrr in ms_add_cells.get(_cell, ()):
                        if id(_other_mrr) in _seen:
                            continue
                        _seen.add(id(_other_mrr))
                        if ms_add_mrr.intersection(_other_mrr).area > 0.1:
                            ms_add_reason = 'collider_overlap_added'
                            break
                    if ms_add_reason:
                        break
        if ms_add_reason:
            microsoft_additions_rejected[ms_add_reason] = \
                microsoft_additions_rejected.get(ms_add_reason, 0) + 1
            print('Microsoft addition rejected:', ms_add_id, ms_add_reason, flush=True)
            continue
        ms_add_base = surface_height(ms_add_poly, heights, cell_x, cell_z)
        ms_add_seed = int(ms_add_id.split('/')[1][:8], 16)
        add_microsoft_house(ms_add_poly, ms_add_base, 'roof_slate', ms_add_seed)
        microsoft_additions_ids.append(ms_add_id)
        microsoft_additions_row_indices.append(len(drive_buildings) - 1)
        microsoft_additions_applied += 1
        for _cell in _ms_add_cell_keys(ms_add_mrr):
            ms_add_cells.setdefault(_cell, []).append(ms_add_mrr)
    print(f'Microsoft additions applied: {microsoft_additions_applied} '
          f'rejected: {json.dumps(microsoft_additions_rejected, sort_keys=True)}', flush=True)

if no_infill_zones:
    print('no-infill zones', len(no_infill_zones), 'rejected', no_infill_rejected, flush=True)
