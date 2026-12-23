# WT-106: `map/sources/streets` pins what OSM tags cannot tell: the road surface of listed OSM
# ways (`_material`) and the weighted street-front fence mix of the plots that face them.
_street_overrides = sources.entries('streets')
STREET_FENCE_MIX = {}
if _street_overrides:
    _street_way_ids = {}
    for _street in _street_overrides:
        _street_way_ids.update(dict.fromkeys(_street['wayIds'], _street.get('surface')))
        _mix = {name: float(weight) for name, weight in (_street.get('fences') or {}).items() if weight > 0}
        if _mix:
            for _way_id in _street['wayIds']:
                STREET_FENCE_MIX[_way_id] = sorted(_mix.items())
    for _el in osm['elements']:
        if _el.get('id') in _street_way_ids and 'highway' in (_el.get('tags') or {}):
            if _street_way_ids[_el['id']]:
                _el['tags']['_material'] = _street_way_ids[_el['id']]
    print('street overrides', len(_street_way_ids), flush=True)


def apply_road_edits(elements, changes, fence_mix):
    """WT-136: session changes of existing roads, applied after `map/sources/streets` so the session
    wins field by field. `remove` drops the way before every pass; `fences` replaces the whole mix."""
    ways = {el['id']: el for el in elements
            if el.get('type') == 'way' and 'highway' in (el.get('tags') or {})}
    dropped = set()
    for way_id in sorted(changes):
        change, el = changes[way_id], ways[way_id]
        if change.get('remove'):
            dropped.add(way_id)
            fence_mix.pop(way_id, None)
            continue
        if 'kind' in change:
            el['tags']['highway'] = change['kind']
        if 'surface' in change:
            el['tags']['_material'] = change['surface']
        if 'fences' in change:
            fence_mix[way_id] = list(change['fences'])
    elements[:] = [el for el in elements if not (el.get('type') == 'way' and el.get('id') in dropped
                                                 and 'highway' in (el.get('tags') or {}))]
    return len(changes) - len(dropped), len(dropped)

STREET_FENCE_MIX.update(edit_road_fences)
_roads_changed, _roads_removed = apply_road_edits(osm['elements'], edit_road_changes, STREET_FENCE_MIX)
print('session roads: new', len(edit_roads_new), 'changed', _roads_changed, 'removed', _roads_removed, flush=True)

base_heights = [row[:] for row in heights]
water_bodies = []
water_by_id = {}

def terrain_base(x, z):
    return terrain_at(x, z, base_heights, cell_x, cell_z)

def add_lake_body(element_id, poly, kind, width):
    if poly is None or poly.is_empty:
        return None
    coords = list(poly.exterior.coords)[:-1]
    step = max(1, len(coords) // 32)
    values = [terrain_base(x, z) for x, z in coords[::step]]
    bank = statistics.median(values) if values else 0.0
    level = bank - 4.0
    bed = level - 1.2
    body = {
        'id': element_id, 'poly': poly, 'kind': kind, 'width': width,
        'level_at': lambda x, z: level, 'bed_at': lambda x, z: bed,
        'channel_half': 0.0, 'bank_width': max(20.0, width * 2.2),
    }
    water_bodies.append(body)
    water_by_id[element_id] = body
    return body

CHANNEL_M = 22.0                     # from the water's edge: the ground under the whole river stays low
RIVER_BANK_RISE_M = 24.0             # 22 + 24 = 46 m
RIVER_CHANNEL_DEPTH_M = 1.0         # the channel floor below the water level
RAMP_STEP_M = 0.5                    # river-bridge ramp: largest step between samples (check: 0.55)

def add_river_body(element_id, pts, kind, width, depth=None):
    if len(pts) < 2:
        return None
    depth = (4.0 if kind == 'river' else 2.0) if depth is None else depth
    raw = [terrain_base(x, z) - depth for x, z in pts]
    levels = []
    for i in range(len(raw)):
        a = max(0, i - 2)
        b = min(len(raw), i + 3)
        levels.append(sum(raw[a:b]) / (b - a))
    line = LineString(pts)
    cumulative = [0.0]
    for i in range(len(pts) - 1):
        cumulative.append(cumulative[-1] + math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]))

    def level_at(x, z):
        s = line.project(Point(x, z))
        i = bisect.bisect_right(cumulative, s) - 1
        i = max(0, min(i, len(pts) - 2))
        length = cumulative[i + 1] - cumulative[i]
        t = 0.0 if length < 1e-6 else (s - cumulative[i]) / length
        return levels[i] * (1 - t) + levels[i + 1] * t

    poly = line.buffer(width / 2, cap_style=2, join_style=2)
    # The terrain grid (33 m) is coarser than a river (15 m): a thin line often passes no vertex
    # at all, so the ground between the vertices stayed just above the water and hid it in
    # broken stretches. Rivers get a channel: every vertex within CHANNEL_M of the water's edge
    # is cut below the water level, and the bank rises from there to the original ground over
    # RIVER_BANK_RISE_M. Both are measured from the water's edge and stay inside the 50 m band
    # that is free of buildings (WT-129). A building's base is read from terrain vertices up to
    # a cell beyond its outline, so the zone still has to stop short of the band: 28 m of rise
    # sank the culture house 0.35 m (M41, parity limit 0.3), a wider one 1.3 m (M35, M37, M38).
    # Streams and ponds keep the old profile.
    channel_half = CHANNEL_M if kind == 'river' else 0.0
    body = {
        'id': element_id, 'poly': poly, 'kind': kind, 'width': width, 'pts': list(pts),
        'level_at': level_at, 'bed_at': lambda x, z: level_at(x, z) - 1.2,
        'channel_half': channel_half,
        'bank_width': channel_half + RIVER_BANK_RISE_M if channel_half else max(20.0, width * 2.2),
    }
    water_bodies.append(body)
    water_by_id[element_id] = body
    return body

okhtyrka_segments = []
okhtyrka_ids = set()
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'way':
        continue
    if tags.get('natural') == 'water':
        poly = polygon_from(way_points(element.get('geometry')))
        if poly is not None:
            add_lake_body(element['id'], poly, 'lake', 18.0)
    elif tags.get('waterway') in ('river', 'stream', 'canal'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) < 2:
            continue
        if tags.get('name') == 'Охтирка':
            okhtyrka_segments.append((element['id'], pts))
            okhtyrka_ids.add(element['id'])
            continue
        width = 14.0 if tags['waterway'] == 'river' else 5.0
        add_river_body(element['id'], pts, 'river' if tags['waterway'] == 'river' else 'stream', width)

# The Okhtyrka river is split by culverts and short OSM ways; merge the whole chain
# (east dam -> Vorskla) into one body with a single continuous water profile.
merged_river = None
if okhtyrka_segments:
    remaining = list(okhtyrka_segments)
    start_index = max(range(len(remaining)), key=lambda idx: max(p[0] for p in remaining[idx][1]))
    _, pts = remaining.pop(start_index)
    if pts[0][0] < pts[-1][0]:
        pts = pts[::-1]
    chain = list(pts)
    while remaining:
        end = chain[-1]
        choice = None
        for idx, (_, candidate) in enumerate(remaining):
            d0 = math.hypot(candidate[0][0] - end[0], candidate[0][1] - end[1])
            d1 = math.hypot(candidate[-1][0] - end[0], candidate[-1][1] - end[1])
            distance = min(d0, d1)
            if distance <= 60.0 and (choice is None or distance < choice[0]):
                choice = (distance, idx, d0 > d1)
        if choice is None:
            break
        _, idx, reverse = choice
        _, segment = remaining.pop(idx)
        segment = segment[::-1] if reverse else segment
        if math.hypot(segment[0][0] - chain[-1][0], segment[0][1] - chain[-1][1]) < 0.5:
            segment = segment[1:]
        chain.extend(segment)
    try:
        clipped = LineString(chain).intersection(
            box(-HALF_X - 30, -HALF_Z - 30, HALF_X + 30, HALF_Z + 30)
        )
        parts = list(clipped.geoms) if hasattr(clipped, 'geoms') else [clipped]
        parts = [part for part in parts if part.geom_type == 'LineString' and part.length > 20]
        if parts:
            river_line = max(parts, key=lambda part: part.length)
            merged_river = add_river_body('merged-okhtyrka', list(river_line.coords), 'river', 15.0, depth=2.4)
    except Exception:
        merged_river = None
    if merged_river is not None:
        for element_id in okhtyrka_ids:
            water_by_id[element_id] = merged_river

grid_x = np.linspace(-HALF_X, HALF_X, GRID + 1)
grid_z = np.linspace(-HALF_Z, HALF_Z, GRID + 1)
for body in water_bodies:
    minx, minz, maxx, maxz = body['poly'].bounds
    bw = body['bank_width']
    ix0 = max(0, int((minx - bw + HALF_X) / cell_x))
    ix1 = min(GRID, int((maxx + bw + HALF_X) / cell_x) + 1)
    iz0 = max(0, int((minz - bw + HALF_Z) / cell_z))
    iz1 = min(GRID, int((maxz + bw + HALF_Z) / cell_z) + 1)
    if ix1 <= ix0 or iz1 <= iz0:
        continue
    xs = grid_x[ix0:ix1 + 1]
    zs = grid_z[iz0:iz1 + 1]
    xx, zz = np.meshgrid(xs, zs)
    points = shapely.points(xx.ravel(), zz.ravel())
    inside = shapely.contains_xy(body['poly'], xx.ravel(), zz.ravel()).reshape(xx.shape)
    distance = shapely.distance(body['poly'].exterior, points).reshape(xx.shape)
    for iz in range(iz0, iz1 + 1):
        row = heights[iz]
        for ix in range(ix0, ix1 + 1):
            level = body['level_at'](xx[iz - iz0, ix - ix0], zz[iz - iz0, ix - ix0])
            if inside[iz - iz0, ix - ix0]:
                target = level - 1.2
            else:
                d = distance[iz - iz0, ix - ix0]
                if d >= bw:
                    continue
                # the old bank profile, unchanged: level at the water's edge, the original ground
                # at old_bw (20 m, or 2.2 widths)
                old_bw = max(20.0, body['width'] * 2.2)
                t = min(1.0, d / old_bw)
                old_lowering = row[ix] - (level + (row[ix] - level) * (t * t * (3 - 2 * t)))
                lowering = old_lowering
                if body['channel_half']:
                    reach = bw - body['channel_half']
                    t = max(0.0, (d - body['channel_half']) / reach)
                    foot = level - RIVER_CHANNEL_DEPTH_M
                    channel_lowering = (row[ix] - foot) * (1.0 - t * t * (3 - 2 * t))
                    lowering = max(lowering, channel_lowering)
                target = row[ix] - lowering
            if target < row[ix]:
                row[ix] = target
print('water bodies', len(water_bodies), 'carved', len(water_by_id), flush=True)
