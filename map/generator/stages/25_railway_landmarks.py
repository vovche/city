# --- railway, station, trains, churches, bus stops, civic signs --------------
def add_gable(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    r0 = (cx - ux * half_len, y + rise, cz - uz * half_len)
    r1 = (cx + ux * half_len, y + rise, cz + uz * half_len)
    add_triangle(material, e0, e1, r1)
    add_triangle(material, e0, r1, r0)
    add_triangle(material, e2, e3, r0)
    add_triangle(material, e2, r0, r1)
    add_triangle(material, e0, r0, e3)
    add_triangle(material, e1, e2, r1)

def add_spire(material, cx, cz, y, ux, uz, half, height):
    wx, wz = -uz, ux
    b = [
        (cx - ux * half - wx * half, y, cz - uz * half - wz * half),
        (cx + ux * half - wx * half, y, cz + uz * half - wz * half),
        (cx + ux * half + wx * half, y, cz + uz * half + wz * half),
        (cx - ux * half + wx * half, y, cz - uz * half + wz * half),
    ]
    apex = (cx, y + height, cz)
    for i in range(4):
        add_triangle(material, b[i], b[(i + 1) % 4], apex)

def add_cross(material, x, z, y):
    add_box(material, x, y, z, 0.14, 1.45, 0.14)
    add_box(material, x, y + 0.95, z, 0.72, 0.14, 0.14)

def resample(line, step):
    length = line.length
    if length < 0.5:
        return []
    count = max(2, int(length / step) + 1)
    return [line.interpolate(length * i / (count - 1)) for i in range(count)]

# Railway tracks.
rail_length = 0.0
rail_ways = []
rail_way_ids = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'way' and tags.get('railway') in ('rail', 'light_rail', 'narrow_gauge'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) >= 2:
            rail_ways.append((tags, pts, LineString(pts)))
            rail_way_ids.append(element['id'])
for tags, pts, line in rail_ways:
    rail_length += line.length
    ballast = line.buffer(2.1, cap_style=2, join_style=2)
    for triangle in triangulate_geometry(ballast):
        a, b, c = triangle
        add_triangle('rail_ballast',
            (a[0], terrain_at(a[0], a[1], heights, cell_x, cell_z) + 0.12, a[1]),
            (b[0], terrain_at(b[0], b[1], heights, cell_x, cell_z) + 0.12, b[1]),
            (c[0], terrain_at(c[0], c[1], heights, cell_x, cell_z) + 0.12, c[1]))
    samples = resample(line, 5.0)
    for i in range(len(samples) - 1):
        p0 = samples[i]
        p1 = samples[i + 1]
        dx, dz = p1.x - p0.x, p1.y - p0.y
        length = math.hypot(dx, dz)
        if length < 0.01:
            continue
        ux, uz = dx / length, dz / length
        rx, rz = -uz, ux
        for side in (-0.76, 0.76):
            a = (p0.x + rx * (side - 0.05), terrain_at(p0.x, p0.y, heights, cell_x, cell_z) + 0.3, p0.y + rz * (side - 0.05))
            b = (p0.x + rx * (side + 0.05), terrain_at(p0.x, p0.y, heights, cell_x, cell_z) + 0.3, p0.y + rz * (side + 0.05))
            c = (p1.x + rx * (side + 0.05), terrain_at(p1.x, p1.y, heights, cell_x, cell_z) + 0.3, p1.y + rz * (side + 0.05))
            d = (p1.x + rx * (side - 0.05), terrain_at(p1.x, p1.y, heights, cell_x, cell_z) + 0.3, p1.y + rz * (side - 0.05))
            add_oriented('rail_metal', a, b, c)
            add_oriented('rail_metal', a, c, d)
    for i in range(0, len(samples), 1 if line.length < 200 else 1):
        p = samples[i]
        if i % 1 == 0:
            ux, uz = 1.0, 0.0
            if i + 1 < len(samples):
                dx, dz = samples[i + 1].x - p.x, samples[i + 1].y - p.y
                length = math.hypot(dx, dz) or 1.0
                ux, uz = dx / length, dz / length
            rx, rz = -uz, ux
            y = terrain_at(p.x, p.y, heights, cell_x, cell_z) + 0.21
            add_oriented('rail_sleeper',
                (p.x - ux * 1.3 - rx * 0.12, y, p.y - uz * 1.3 - rz * 0.12),
                (p.x - ux * 1.3 + rx * 0.12, y, p.y - uz * 1.3 + rz * 0.12),
                (p.x + ux * 1.3 + rx * 0.12, y, p.y + uz * 1.3 + rz * 0.12))
            add_oriented('rail_sleeper',
                (p.x - ux * 1.3 - rx * 0.12, y, p.y - uz * 1.3 - rz * 0.12),
                (p.x + ux * 1.3 + rx * 0.12, y, p.y + uz * 1.3 + rz * 0.12),
                (p.x + ux * 1.3 - rx * 0.12, y, p.y + uz * 1.3 - rz * 0.12))
print('railway', len(rail_ways), 'ways', round(rail_length), 'm', flush=True)
