# --- parked cars along the kerb, reusing the kit recipe dimensions ------------
PARK_KINDS = {'residential', 'unclassified', 'living_street', 'service', 'secondary', 'tertiary'}
CAR_SPECS = props_kit.CAR_SPECS
CAR_COLOURS = ('car_white', 'car_silver', 'car_dark', 'car_red', 'car_blue', 'car_green',
               'car_beige', 'car_brown')
CAR_VARIANTS = ('lada', 'hatch', 'sedan', 'van')
PARKED_CAP = 3200


def add_parked_car(cx, cz, ux, uz, base, variant, colour):
    # Parametric low-poly body (props.py): sloped glass cabin, painted roof, tucked wheels, lamps.
    return props_kit.add_car(add_triangle, cx, cz, ux, uz, base, variant, colour)


def car_footprint_clear(cx, cz, ux, uz, half_l, half_w, margin_road=True):
    """Car rectangle stays off the asphalt and out of every building footprint."""
    wx, wz = -uz, ux
    probes = ((0.0, 0.0), (half_l, half_w), (half_l, -half_w), (-half_l, half_w), (-half_l, -half_w),
              (half_l, 0.0), (-half_l, 0.0), (0.0, half_w), (0.0, -half_w))
    for a, b in probes:
        px, pz = cx + ux * a + wx * b, cz + uz * a + wz * b
        point = Point(px, pz)
        if margin_road and asphalt_guard is not None and asphalt_guard.contains(point):
            return False
        if building_obstacle is not None and building_obstacle.contains(point):
            return False
        if building_guard is not None and building_guard.contains(point):
            return False
    return True


def car_near(cx, cz, radius):
    key = (int(cx // 5), int(cz // 5))
    reach = int(radius // 5) + 1
    for ix in range(key[0] - reach, key[0] + reach + 1):
        for iz in range(key[1] - reach, key[1] + reach + 1):
            for other in car_cells.get((ix, iz), ()):
                if math.hypot(cx - other[0], cz - other[1]) < radius:
                    return True
    return False


car_cells = {}
parked = 0
for way_index, rec in enumerate(way_records):
    if parked >= PARKED_CAP or rec['kind'] not in PARK_KINDS or rec['width'] < 4.5:
        continue
    pts = rec['pts']
    if len(pts) < 2:
        continue
    line = LineString(pts)
    length = line.length
    if length < 26:
        continue
    half_road = rec.get('drawWidth', rec['width']) / 2
    for k in range(max(1, int(length // 24))):
        if parked >= PARKED_CAP:
            break
        s_along = (k + 0.5) * length / max(1, int(length // 24))
        p = line.interpolate(s_along)
        q0 = line.interpolate(max(0.0, s_along - 1.0))
        q1 = line.interpolate(min(length, s_along + 1.0))
        tx, tz = q1.x - q0.x, q1.y - q0.y
        tlen = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tlen, tz / tlen
        rx, rz = -tz, tx
        for side in (1, -1):
            if parked >= PARKED_CAP:
                break
            seed = (way_index * 92821 + k * 68917 + (side + 2) * 31337) & 0x7fffffff
            # Density follows the player: the centre reads as a city, the outskirts stay quiet.
            distance_to_spawn = math.hypot(p.x - 573.9, p.y - 356.9)
            chance = 32 if distance_to_spawn < 1500 else (20 if distance_to_spawn < 3000 else 8)
            if seed % 100 >= chance:
                continue
            variant = CAR_VARIANTS[seed % len(CAR_VARIANTS)]
            length, width, _ = CAR_SPECS[variant]
            # Parked tight against the kerb, wholly outside the drawn asphalt (no lane blocked).
            offset = half_road + 0.34 + width / 2 + (seed % 4) * 0.03
            cx, cz = p.x + rx * side * offset, p.y + rz * side * offset
            if not car_footprint_clear(cx, cz, tx, tz, length / 2, width / 2):
                continue
            if river_limit is not None and river_limit.contains(Point(cx, cz)):
                continue
            if any(math.hypot(cx - q[0], cz - q[1]) < 12.0 for q in unique_crossings):
                continue
            if any(line.distance(Point(cx, cz)) < 6.0 for line in (rail[2] for rail in rail_ways)):
                continue
            if car_near(cx, cz, 5.0):
                continue
            base = terrain_at(cx, cz, heights, cell_x, cell_z)
            if abs(terrain_at(cx + tx * 2, cz + tz * 2, heights, cell_x, cell_z) - base) > 0.55:
                continue
            add_parked_car(cx, cz, tx, tz, base + 0.02, variant,
                           CAR_COLOURS[(seed // 4) % len(CAR_COLOURS)])
            drive_cars.append([round(cx, 2), round(cz, 2), round(tx, 4), round(tz, 4),
                               round(length, 2), round(width, 2)])
            car_cells.setdefault((int(cx // 5), int(cz // 5)), []).append((cx, cz))
            parked += 1
print('parked cars', parked, flush=True)

# WT-115: parking rows of `map/sources/areas` (lots OSM does not have). Car centres stand along a
# line every `spacing` metres, each turned along `facing`; `occupancy` per cent of them exist.
# Outside PARKED_CAP: the street cap is spent before it reaches the outskirts.
lot_cars = 0
_street_cars = len(drive_cars)
for _lot in _missing_areas_parking:
    (_ax, _az), (_bx, _bz) = _lot['centres']
    _len = math.hypot(_bx - _ax, _bz - _az)
    if _len < _lot['spacing']:
        continue
    _ux, _uz = (_bx - _ax) / _len, (_bz - _az) / _len
    _nx, _nz = _lot['facing']
    _fn = math.hypot(_nx, _nz) or 1.0
    _nx, _nz = _nx / _fn, _nz / _fn
    for _i in range(int(_len // _lot['spacing']) + 1):
        # multiply-xor mix: neighbouring bays must not share the low digits of the seed
        _h = (int(abs(_ax * 100 + _az * 100)) + _i * 0x9E3779B1) & 0xffffffff
        _seed = ((_h * 2654435761) ^ (_h >> 13)) & 0x7fffffff
        if _seed % 100 >= _lot['occupancy']:
            continue
        _s = min(_len, max(0.0, (_i + 0.5) * _lot['spacing']))
        _cx = _ax + _ux * _s
        _cz = _az + _uz * _s
        if blocked(_cx, _cz):
            continue
        # Street cars only: the bays of this row are 2.8 m apart by design.
        if any(math.hypot(_cx - _q[0], _cz - _q[1]) < 5.0 for _q in drive_cars[:_street_cars]):
            continue
        _variant = CAR_VARIANTS[_seed % len(CAR_VARIANTS)]
        add_parked_car(_cx, _cz, _nx, _nz, terrain_at(_cx, _cz, heights, cell_x, cell_z) + 0.02,
                       _variant, CAR_COLOURS[(_seed // 4) % len(CAR_COLOURS)])
        _l, _w, _ = CAR_SPECS[_variant]
        drive_cars.append([round(_cx, 2), round(_cz, 2), round(_nx, 4), round(_nz, 4),
                           round(_l, 2), round(_w, 2)])
        car_cells.setdefault((int(_cx // 5), int(_cz // 5)), []).append((_cx, _cz))
        lot_cars += 1
print('lot cars', lot_cars, flush=True)

# WT-118: canopies of `map/sources/areas` — a covered area on posts (a tent cafe). The roof is the
# outline cut into stripes along x, two colours in turn; a post every ~5.5 m just inside the edge;
# an optional kiosk against a wall, the only part a car collides with.
for _canopy in _missing_areas_canopies:
    _poly = Polygon(_canopy['poly']).buffer(0)
    if _poly.is_empty or _poly.geom_type != 'Polygon':
        print('canopy skipped', _canopy.get('id'), flush=True)
        continue
    _base = max(terrain_at(_vx, _vz, heights, cell_x, cell_z) for _vx, _vz in _poly.exterior.coords)
    _top = _base + float(_canopy['height'])
    _minx, _minz, _maxx, _maxz = _poly.bounds
    _stripe = float(_canopy['stripe'])
    _n = 0
    _x = _minx
    while _x < _maxx - 0.01:
        _piece = _poly.intersection(box(_x, _minz - 1, min(_x + _stripe, _maxx), _maxz + 1))
        _parts = list(_piece.geoms) if hasattr(_piece, 'geoms') else [_piece]
        for _g in _parts:
            if not _g.is_empty and _g.geom_type == 'Polygon' and _g.area > 0.2:
                flat_roof(_g, _top, _canopy['roof'][_n % len(_canopy['roof'])])
        _n += 1
        _x += _stripe
    _inner = _poly.buffer(-0.7)
    if not _inner.is_empty:
        _ring = (_inner.geoms[0] if hasattr(_inner, 'geoms') else _inner).exterior
        _count = max(3, int(math.ceil(_ring.length / 5.5)))
        for _k in range(_count):
            _pt = _ring.interpolate((_k + 0.5) * _ring.length / _count)
            _ground = terrain_at(_pt.x, _pt.y, heights, cell_x, cell_z)
            add_obox(_canopy['post']['material'], _pt.x, _pt.y, _ground - 0.3, _top,
                     1.0, 0.0, _canopy['post']['half'], _canopy['post']['half'], 'lr+-')
    _kiosk = _canopy.get('kiosk')
    if _kiosk:
        _kx, _kz = _kiosk['x'], _kiosk['z']
        _kbase = terrain_at(_kx, _kz, heights, cell_x, cell_z)
        _ux, _uz = _kiosk['axis']
        _ul = math.hypot(_ux, _uz) or 1.0
        _ux, _uz = _ux / _ul, _uz / _ul
        _hl, _hw, _kh = _kiosk['length'] / 2, _kiosk['width'] / 2, _kiosk['height']
        add_obox('landmark_trim', _kx, _kz, _kbase - 0.3, _kbase + _kh, _ux, _uz, _hl, _hw, OBOX_NO_BOTTOM)
        add_obox('roof_flat', _kx, _kz, _kbase + _kh, _kbase + _kh + 0.22, _ux, _uz, _hl + 0.25, _hw + 0.25,
                 OBOX_NO_BOTTOM)
        # Serving window on the street side (the +w face of the box).
        add_obox('landmark_glass', _kx, _kz, _kbase + 1.0, _kbase + 2.3, _ux, _uz, _hl * 0.55, _hw + 0.03, '+')
        _corners = [(_kx + _sx * _ux * _hl - _sz * _uz * _hw, _kz + _sx * _uz * _hl + _sz * _ux * _hw)
                    for _sx, _sz in ((1, 1), (-1, 1), (-1, -1), (1, -1))]
        drive_buildings.append([round(_v, 2) for _c in _corners for _v in _c]
                               + [round(_kbase, 2), round(_kbase + _kh + 0.22, 2)])
        building_ids.append(None)
    print('canopy', _canopy.get('id'), 'stripes', _n, 'area', round(_poly.area), flush=True)
