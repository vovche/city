# --- footbridges (map/sources/footbridges) ------------------------------------
# The deck, the gravel lanes down to it, a gas pipe beside it and the yards around. Walkers use
# the `drive_bridges` profile; cars are stopped at both ends by `drive_car_stops`.
import footbridge
import river_bank
import river_props

DECK_END_D_M = 2.0       # the deck reaches this far past the water on either bank
DECK_CROWN_M = 0.45      # middle of the deck above its ends
DECK_RAMP_M = 3.5
LANE_M = 27.0            # gravel approach beyond the deck, over the river's drawn bank
LANE_W_M = 3.6
WILLOW_SPECIES = 5       # the leaning willow of the river banks
LANE_STEP_M = 1.5
drive_car_stops = list(site_car_stops)


def _add_uv(material, a, b, c):
    """add_triangle that keeps one UV row per triangle in materials that already carry UVs."""
    uv = None
    if material in group_uvs and auto_uv_tile(material) is None:
        uv = [((p[0] + p[2]) / 2.0, p[1] / 2.0) for p in (a, b, c)]
    add_triangle(material, a, b, c, uv)


def _box_row(corners, low, high):
    return [round(v, 2) for p in corners for v in p] + [round(low, 2), round(high, 2)]


def _bar_row(a, b, thick, low, high):
    length = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
    rx, rz = -(b[1] - a[1]) / length * thick / 2, (b[0] - a[0]) / length * thick / 2
    return _box_row([(a[0] - rx, a[1] - rz), (b[0] - rx, b[1] - rz),
                     (b[0] + rx, b[1] + rz), (a[0] + rx, a[1] + rz)], low, high)


def _bank_height(x, z, lift=0.04):
    """The walkable surface by the river: the drawn bank or the bare ground."""
    ground = terrain_at(x, z, heights, cell_x, cell_z)
    water = water_by_id.get('merged-okhtyrka')
    if water is None:
        return ground + lift
    level = water['level_at'](x, z)
    d = water['poly'].exterior.distance(Point(x, z)) * (-1 if water['poly'].contains(Point(x, z)) else 1)
    return max(float(river_bank.mesh_y(ground, level, d)), ground + 0.1) + lift


def _lane_from(start, direction, way_ids):
    """The points of the road that leaves the footbridge at `start`, going away from it."""
    for rec in way_records:
        if rec['id'] in way_ids or rec['kind'] == 'footway':
            continue
        for pts in (rec['pts'], rec['pts'][::-1]):
            if math.hypot(pts[0][0] - start[0], pts[0][1] - start[1]) < 0.5:
                return list(pts)
    return [start, (start[0] + direction[0] * 40, start[1] + direction[1] * 40)]


for item in FOOTBRIDGES:
    own = [rec for rec in way_records if rec['id'] in item['wayIds']]
    a, b = own[0]['pts'][0], own[-1]['pts'][-1]
    ux, uz = unit(b[0] - a[0], b[1] - a[1])
    frame = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ux, uz)
    half = item['length'] / 2
    ends = [_bank_height(*footbridge.at(frame, s, 0)) + 0.03 for s in (-half, half)]

    def deck_height(s, ends=ends, half=half):
        base = ends[0] + (ends[1] - ends[0]) * (s + half) / (2 * half)
        u = min(1.0, max(0.0, (half - abs(s)) / DECK_RAMP_M))
        return base + DECK_CROWN_M * u * u * (3 - 2 * u)

    footbridge.deck(_add_uv, frame, item['length'], item['width'], deck_height)

    lanes = []
    for end, away, start in ((a, -1, -half), (b, 1, half)):
        line = LineString([end] + _lane_from(end, (ux * away, uz * away), item['wayIds'])[1:])
        first = footbridge.at(frame, start, 0)
        skip = line.project(Point(first))
        stations = [first] + [(p.x, p.y) for p in (line.interpolate(skip + LANE_STEP_M * i)
                              for i in range(1, int(LANE_M / LANE_STEP_M) + 1))]
        lanes.append(stations)
        rows = []
        for i, (x, z) in enumerate(stations):
            tx, tz = unit(stations[min(i + 1, len(stations) - 1)][0] - stations[max(i - 1, 0)][0],
                          stations[min(i + 1, len(stations) - 1)][1] - stations[max(i - 1, 0)][1])
            rows.append([(x - tz * o, _bank_height(x - tz * o, z + tx * o), z + tx * o)
                         for o in (-LANE_W_M / 2 * away, LANE_W_M / 2 * away)])
        for p, q in zip(rows, rows[1:]):
            add_oriented('road_gravel', p[0], q[0], q[1])
            add_oriented('road_gravel', p[0], q[1], p[1])

    profile = [(x, z, _bank_height(x, z)) for x, z in reversed(lanes[0][1:])]
    # Match every plank edge; a fixed span count cuts corners on the curved ramps.
    plank_count = int(item['length'] / footbridge.PLANK_M)
    profile += [(*footbridge.at(frame, s, 0), deck_height(s) + 0.02)
                for s in (-half + item['length'] * i / plank_count for i in range(plank_count + 1))]
    profile += [(x, z, _bank_height(x, z)) for x, z in lanes[1][1:]]
    drive_bridges.append([item['width'] / 2, *[round(v, 2) for p in profile for v in p]])

    outer = item['width'] / 2 + 0.25
    for side in (1, -1):
        embankment_rails.append(_bar_row(footbridge.at(frame, -half, side * outer),
                                         footbridge.at(frame, half, side * outer), 0.55,
                                         min(ends) - 0.5, max(ends) + DECK_CROWN_M + 1.2))
    for s in (-half - 0.9, half + 0.9):
        y = _bank_height(*footbridge.at(frame, s, 0))
        drive_car_stops.append(_bar_row(footbridge.at(frame, s, -3.5), footbridge.at(frame, s, 3.5),
                                        0.6, y - 0.5, y + 1.2))

    ground = lambda x, z: terrain_at(x, z, heights, cell_x, cell_z)
    if item.get('pipe'):
        spec = item['pipe']
        pipe_y = max(ends) + spec['height']
        footbridge.pipe(_add_uv, frame, spec['offset'], spec['reach'], pipe_y, _bank_height)
        for s in (-spec['reach'], -spec['reach'] + 1.0, 0.0, spec['reach'] - 1.0, spec['reach']):
            x, z = footbridge.at(frame, s, spec['offset'])
            embankment_rails.append(_bar_row((x - 0.3, z), (x + 0.3, z), 0.6, ground(x, z) - 0.5,
                                             pipe_y + 0.3))

    occupied = []
    for fence in item.get('fences', []):
        for p, q in zip(fence['points'], fence['points'][1:]):
            footbridge.sheet_fence(_add_uv, p, q, _bank_height(*p, lift=0), _bank_height(*q, lift=0),
                                   fence['height'], fence['material'], fence.get('cap'))
            low = min(_bank_height(*p), _bank_height(*q))
            embankment_rails.append(_bar_row(p, q, 0.55, low - 0.5, low + fence['height']))
            occupied.append(LineString([p, q]).buffer(1.0))
    for spec in item.get('houses', []):
        base = _bank_height(spec['x'], spec['z'], lift=0)
        corners = footbridge.house(_add_uv, spec, base)
        embankment_rails.append(_box_row(corners, base - 0.5, base + spec['walls'] + 2.0))
        occupied.append(Polygon(corners).buffer(1.5))
    for x, z in item.get('poles', []):
        y = _bank_height(x, z, lift=0)
        footbridge.post(_add_uv, 'tree_trunk', x, z, y - 0.3, y + 8.5, 0.24, frame)
        footbridge.post(_add_uv, 'tree_trunk', x, z, y + 8.1, y + 8.2, 1.0, frame)
        embankment_rails.append(_bar_row((x - 0.3, z), (x + 0.3, z), 0.6, y - 0.3, y + 8.5))
    for x, z, scale in item.get('willows', []):
        record_instanced_tree(x, _bank_height(x, z, lift=-0.1), z, scale, WILLOW_SPECIES)

    cards = river_props.Mesh(add_triangle, group_uvs)
    for s, v, width, height, cell in item.get('shrubs', []):
        x, z = footbridge.at(frame, s, v)
        import shoreline
        if shoreline.too_far(water_union, x, z):
            continue
        river_props.clump(cards, x, _bank_height(x, z, lift=0), z, width, height, cell,
                          river_props.h01(s, v) * math.pi, planes=3)

    # Nothing planted or laid out by the river pass on the lanes, the deck or the yards.
    for stations in lanes:
        road_segments.append(('footway', stations, LANE_W_M + 2.0))
    road_segments.append(('footway', [footbridge.at(frame, -half, 0), footbridge.at(frame, half, 0)],
                          item['width'] + 3.0))
    if occupied:
        building_union = unary_union([building_union, *occupied])
    print('footbridge', item['id'], 'deck', [round(e, 2) for e in ends], flush=True)
