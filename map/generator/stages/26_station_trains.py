# Station and trains.
station_point = None
for element in osm['elements']:
    tags = element.get('tags') or {}
    if tags.get('railway') in ('station', 'halt') or tags.get('building') == 'train_station' or tags.get('public_transport') == 'station':
        if element['type'] == 'node':
            station_point = xy(element['lon'], element['lat'])
        else:
            poly = polygon_from(way_points(element.get('geometry')))
            if poly is not None:
                station_point = (poly.centroid.x, poly.centroid.y)
        if station_point is not None:
            break

def nearest_rail(point):
    best = None
    for tags, pts, line in rail_ways:
        s = line.project(Point(point[0], point[1]))
        p = line.interpolate(s)
        d = math.hypot(p.x - point[0], p.y - point[1])
        if best is None or d < best[0]:
            q0 = line.interpolate(max(0, s - 1))
            q1 = line.interpolate(min(line.length, s + 1))
            dx, dz = q1.x - q0.x, q1.y - q0.y
            length = math.hypot(dx, dz) or 1.0
            best = (d, line, s, dx / length, dz / length)
    return best

def add_train_car(line, s, kind):
    p = line.interpolate(s)
    q0 = line.interpolate(max(0, s - 2))
    q1 = line.interpolate(min(line.length, s + 2))
    dx, dz = q1.x - q0.x, q1.y - q0.y
    length = math.hypot(dx, dz) or 1.0
    ux, uz = dx / length, dz / length
    rx, rz = -uz, ux
    rail = terrain_at(p.x, p.y, heights, cell_x, cell_z) + 0.3
    body = 'train_freight' if kind == 'freight' else ('train_loco' if kind == 'loco' else 'train_body')
    half = 6.6 if kind != 'loco' else 6.0
    y0, y1 = rail + 0.55, rail + 3.2
    add_obox(body, p.x, p.y, y0, y1, ux, uz, half, 1.38)
    add_obox('train_roof', p.x, p.y, y1, y1 + 0.24, ux, uz, half - 0.2, 1.3)
    for side in (-1, 1):
        add_obox('train_window', p.x + rx * side * 1.4, p.y + rz * side * 1.4, rail + 2.15, rail + 2.6, ux, uz, half - 1.0, 0.03)
        add_obox('train_stripe', p.x + rx * side * 1.4, p.y + rz * side * 1.4, rail + 1.35, rail + 1.55, ux, uz, half - 0.6, 0.03)
        if kind != 'freight':
            for door in (-half / 2, half / 2):
                add_obox('train_window', p.x + rx * side * 1.4 + ux * door, p.y + rz * side * 1.4 + uz * door, rail + 0.65, rail + 2.65, ux, uz, 0.4, 0.035)
    if kind == 'loco':
        add_obox('train_window', p.x - ux * (half - 0.6), p.y - uz * (half - 0.6), rail + 2.4, rail + 2.8, ux, uz, 0.4, 1.25)
    for bogie in (-3.8, 3.8):
        add_obox('train_wheel', p.x + ux * bogie, p.y + uz * bogie, rail + 0.12, rail + 0.55, ux, uz, 1.25, 1.05)

if station_point is not None:
    hit = nearest_rail(station_point)
    if hit is not None:
        distance, line, s, tx, tz = hit
        p = line.interpolate(s)
        rx, rz = -tz, tx
        side = 1 if (station_point[0] - p.x) * rx + (station_point[1] - p.y) * rz >= 0 else -1
        rail_y = terrain_at(p.x, p.y, heights, cell_x, cell_z)
        pcx, pcz = p.x + rx * side * 4.2, p.y + rz * side * 4.2
        add_obox('station_concrete', pcx, pcz, rail_y + 0.1, rail_y + 0.45, tx, tz, 35.0, 2.0)
        add_obox('station_roof', pcx, pcz, rail_y + 3.3, rail_y + 3.45, tx, tz, 20.0, 1.8)
        for column in (-18, -6, 6, 18):
            add_obox('station_concrete', pcx + tx * column + rx * side * 1.3,
                     pcz + tz * column + rz * side * 1.3, rail_y + 0.45, rail_y + 3.3, tx, tz, 0.1, 0.1)
        add_sign(pcx - rx * side * 1.4, pcz - rz * side * 1.4, -rx * side, -rz * side, 'station', 1.0)
        for idx in range(4):
            add_train_car(line, s + 5 + (idx - 1.5) * 14.8, 'loco' if idx == 0 else 'body')
        if line.length > s + 140:
            for idx in range(3):
                add_train_car(line, s + 140 + idx * 15.5, 'freight')
        print('station', round(station_point[0]), round(station_point[1]), 'side', side, flush=True)
