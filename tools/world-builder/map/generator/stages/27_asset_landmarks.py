# --- asset landmarks ------------------------------------------------------------
# Every unique building is an asset (docs/assets.md): the model lives in assets/<kind>/<id>/,
# the generator only records the placement; map/generator/assets.py merge adds it to the world GLB.
# The model's +x is the east-pointing long axis of the OSM footprint (altar side for churches).
def church_axes(ux, uz):
    """East-pointing long axis (e) and its left normal (n); altar side is +e."""
    if ux < -1e-6 or (abs(ux) <= 1e-6 and uz < 0):
        ux, uz = -ux, -uz
    return ux, uz, -uz, ux

asset_placements = []

def build_asset(record):
    def builder(cx, cz, ux, uz, hl, hw, base):
        ex, ez, _, _ = church_axes(ux, uz)
        asset_placements.append(assets.resolve_placement(record, cx, base, cz, ex, ez))
        return base + record['driveTop']
    return builder


LANDMARK_BUILDERS = {_osm_id: build_asset(_record) for _osm_id, _record in ASSET_RECORDS.items()}

# Daylight review: the minimum-terrain base buries long landmarks on a slope (the district
# administration showed only its roof line). The central assets listed here model a deep stone
# socle below y = 0; they are lifted onto the highest ground under their model footprint and the
# socle reaches the low side. Every other asset keeps the minimum-terrain base.
LANDMARK_LIFT_IDS = ('administration', 'culture-house', 'bus-station', 'college', 'corner-house', 'district-school',
                     'gymnasium', 'kindergarten-kalynka', 'lyceum-1', 'merchant-house-green', 'merchant-house-grey',
                     'officers-assembly', 'planetarium', 'power-house', 'trade-row')
LANDMARK_SOCLE_MIN = 1.0      # m of socle a listed model must carry below y = 0
LANDMARK_LIFT_EMBED = 0.25    # m the lifted base stays below the highest ground
LANDMARK_SOCLE_CLEAR = 0.3    # m the socle bottom stays below the lowest ground
LANDMARK_LIFT_GRID = 12       # samples per model axis (rendered terrain triangles)


def asset_model_bounds(record):
    doc, _ = assets.read_glb(record['model'].read_bytes())
    lo, hi = [math.inf] * 3, [-math.inf] * 3
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            acc = doc['accessors'][prim['attributes']['POSITION']]
            lo = [min(a, b) for a, b in zip(lo, acc['min'])]
            hi = [max(a, b) for a, b in zip(hi, acc['max'])]
    return lo, hi


def landmark_lift(record, cx, cz, ux, uz, base):
    """(model base, collider base) for an asset landmark; both equal `base` unless lifted."""
    if record['id'] not in LANDMARK_LIFT_IDS:
        return base, base
    assert record['placement']['anchor'] == 'osm-centroid', record['id']
    lo, hi = asset_model_bounds(record)
    assert lo[1] <= -LANDMARK_SOCLE_MIN, (record['id'], lo[1])
    ex, ez, _, _ = church_axes(ux, uz)
    yaw = math.atan2(ez, ex) + record['placement']['yaw']
    c, s = math.cos(yaw), math.sin(yaw)
    ground = []
    for i in range(LANDMARK_LIFT_GRID + 1):
        for j in range(LANDMARK_LIFT_GRID + 1):
            lx = lo[0] + (hi[0] - lo[0]) * i / LANDMARK_LIFT_GRID
            lz = lo[2] + (hi[2] - lo[2]) * j / LANDMARK_LIFT_GRID
            ground.append(terrain_at(cx + c * lx - s * lz, cz + s * lx + c * lz, heights, cell_x, cell_z))
    low = min(min(ground), base)
    # Never lift so far that the socle bottom clears the lowest ground.
    lifted = min(max(ground) - LANDMARK_LIFT_EMBED, low + (-lo[1]) - LANDMARK_SOCLE_CLEAR)
    if lifted <= base:
        return base, base
    print('landmark lifted', record['id'], 'base', round(base, 2), '->', round(lifted, 2),
          'ground', round(low, 2), '..', round(max(ground), 2), flush=True)
    return lifted, low

# Every landmark is an asset; nothing bespoke is generated here.
_placed_site_assets = set()
for landmark_id, poly, base_h in landmark_pending:
    frame = landmark_frame(poly)
    builder = LANDMARK_BUILDERS.get(landmark_id)
    if frame is None or builder is None:
        continue
    if ASSET_RECORDS[landmark_id]['placement']['anchor'] == 'site':
        # A multi-polygon relation (school No. 5) has several footprint rings but one
        # site-anchored model: place it once, with the first (outer) ring's ground height.
        if landmark_id in _placed_site_assets:
            continue
        _placed_site_assets.add(landmark_id)
    cx, cz, ux, uz, hl, hw = frame
    if landmark_id not in ASSET_KEEP_ROW_IDS:
        # The collider row keeps its foot on the lowest ground, its top follows the lift.
        model_base, base_h = landmark_lift(ASSET_RECORDS[landmark_id], cx, cz, ux, uz, base_h)
    else:
        model_base = base_h
    top = builder(cx, cz, ux, uz, hl, hw, model_base)
    if landmark_id in ASSET_KEEP_ROW_IDS:
        continue  # drive row already appended in the main building pass (keepBuildingRow)
    corners = list(poly.minimum_rotated_rectangle.exterior.coords)[:-1]
    append_drive_building(
        [round(v, 2) for pair in corners[:4] for v in pair]
        + [round(base_h, 2), round(top, 2)], poly)
site_car_stops = []
for _record in SITE_RECORDS:
    asset_placements.append(assets.resolve_placement(_record, 0, 0, 0, 1, 0))
    _site = _record['site'] or {}
    # The last value: this row stops nobody above its top or below its foot.
    drive_buildings.extend(row + [1] for row in _site.get('solids', []))
    drive_bridges.extend(_site.get('decks', []))
    site_car_stops.extend(_site.get('carStops', []))
# The game loads a model apart from the map and looks for the ground in the map alone. A floor hidden
# just under every deck, stair and terrace of the models lets feet find them; who walks below a deck
# asks for the ground under it. Where no model lies over the deck there is no floor: it would be seen.
HIDDEN_FLOOR_M = 0.03
_surfaces = hidden_floor.surfaces([(_r, assets.resolve_placement(_r, 0, 0, 0, 1, 0)) for _r in SITE_RECORDS])
for _record in SITE_RECORDS:
    _floor = hidden_floor.material(_record)
    for _half, *_line in (_record['site'] or {}).get('decks', ()):
        _points = [(_line[_k], _line[_k + 2] - HIDDEN_FLOOR_M, _line[_k + 1]) for _k in range(0, len(_line), 3)]
        _near = hidden_floor.around(_surfaces, _points, _half)
        _before = None
        for (_ax, _ay, _az), (_bx, _by, _bz) in zip(_points, _points[1:]):
            _run = math.hypot(_bx - _ax, _bz - _az)
            if _run < 1e-3:
                continue
            _nx, _nz = -(_bz - _az) / _run * _half, (_bx - _ax) / _run * _half
            material_colors[_floor] = hidden_floor.COLORS[_floor]
            for _t0, _t1, _s0, _s1 in hidden_floor.spans(_near, (_ax, _ay, _az), (_bx, _by, _bz), _half):
                _a, _b, _c, _d = ((_ax + (_bx - _ax) * _t + _nx * _s / _half, _ay + (_by - _ay) * _t,
                                   _az + (_bz - _az) * _t + _nz * _s / _half)
                                  for _t, _s in ((_t0, _s1), (_t0, _s0), (_t1, _s0), (_t1, _s1)))
                add_triangle(_floor, _a, _c, _b)
                add_triangle(_floor, _a, _d, _c)
            # The outer corner of a bend: the game rounds it, the strips alone leave it open.
            for _side in (1, -1) if _before else ():
                _p, _q = ((_ax + _side * _mx, _ay, _az + _side * _mz) for _mx, _mz in (_before, (_nx, _nz)))
                _up = (_p[2] - _az) * (_q[0] - _ax) - (_p[0] - _ax) * (_q[2] - _az)
                _mid = [np.array([(_ax + _p[0] + _q[0]) / 3]), np.array([_ay]), np.array([(_az + _p[2] + _q[2]) / 3])]
                if abs(_up) > 1e-3 and hidden_floor.covered(_near, *_mid)[0]:
                    add_triangle(_floor, (_ax, _ay, _az), *((_p, _q) if _up > 0 else (_q, _p)))
            _before = _nx, _nz
print('landmarks', len(landmark_pending), 'on sites of their own', len(SITE_RECORDS), flush=True)
