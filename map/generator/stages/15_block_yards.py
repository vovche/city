# --- apartment-block yard surfaces: parking aprons along the long facades + a driveway to the road
YARD_APRON_M = 4.8
YARD_DRIVE_HALF_M = 1.9
YARD_MIN_AREA_M2 = 24.0
YARD_LIFT = 0.035
yard_candidates = []
if block_polys:
    road_shapes = list(asphalt_parts) if asphalt_parts else []
    road_tree = STRtree(road_shapes) if road_shapes else None
    asphalt_mask = asphalt if asphalt is not None else Polygon()
    yard_building_obstacle = building_union.buffer(0.35)
    water_mask = (unary_union([body['poly'] for body in water_bodies])
                  if water_bodies else Polygon())
    for poly, _height in block_polys:
        if poly.area < 260.0:
            continue
        rect = poly.minimum_rotated_rectangle
        coords = list(rect.exterior.coords)[:-1]
        if len(coords) < 4:
            continue
        edges = [(coords[i], coords[(i + 1) % 4]) for i in range(4)]
        edges.sort(key=lambda e: math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), reverse=True)
        (ax, az), (bx, bz) = edges[0]
        length = math.hypot(bx - ax, bz - az)
        if length < 16.0:
            continue
        short_len = math.hypot(edges[2][1][0] - edges[2][0][0], edges[2][1][1] - edges[2][0][1])
        ux, uz = (bx - ax) / length, (bz - az) / length
        nx, nz = -uz, ux
        cx = sum(pt[0] for pt in coords) / 4.0
        cz = sum(pt[1] for pt in coords) / 4.0
        inset = 2.0
        half_l = length / 2.0 - inset
        aprons = []
        for side in (-1.0, 1.0):
            ox, oz = nx * side, nz * side
            inner = short_len / 2.0
            outer = inner + YARD_APRON_M
            aprons.append(Polygon([
                (cx - ux * half_l + ox * inner, cz - uz * half_l + oz * inner),
                (cx + ux * half_l + ox * inner, cz + uz * half_l + oz * inner),
                (cx + ux * half_l + ox * outer, cz + uz * half_l + oz * outer),
                (cx - ux * half_l + ox * outer, cz - uz * half_l + oz * outer),
            ]))
        corridor = None
        if road_tree is not None:
            road_shape = road_shapes[int(road_tree.nearest(poly))]
            p_block, p_road = nearest_points(poly.exterior, road_shape)
            corridor = LineString([p_block, p_road]).buffer(
                YARD_DRIVE_HALF_M, cap_style=2, join_style=2)
        shape = unary_union(aprons + ([corridor] if corridor is not None else []))
        shape = shape.intersection(poly.buffer(YARD_APRON_M + 10.0))
        shape = shape.difference(yard_building_obstacle).difference(asphalt_mask)
        if not water_mask.is_empty:
            shape = shape.difference(water_mask)
        for part in (shape.geoms if shape.geom_type == 'MultiPolygon' else [shape]):
            if not part.is_empty and part.area >= YARD_MIN_AREA_M2:
                yard_candidates.append(part)
if yard_candidates:
    merged_yards = unary_union(yard_candidates)
    yard_parts = list(merged_yards.geoms) if merged_yards.geom_type == 'MultiPolygon' else [merged_yards]
    yard_area = 0.0
    for part in yard_parts:
        if part.area >= YARD_MIN_AREA_M2:
            drape_polygon('yard_asphalt', part, YARD_LIFT)
            yard_area += part.area
    print('yard surfaces', len(yard_parts), 'polys area m2', round(yard_area), flush=True)
else:
    print('yard surfaces 0 polys', flush=True)

def add_box(material, cx, base, cz, sx, sy, sz, bottom=True, top=True):
    """Axis-aligned box; WT-73: trunks and posts skip the faces on the ground / inside a crown."""
    x0, x1 = cx - sx / 2, cx + sx / 2
    z0, z1 = cz - sz / 2, cz + sz / 2
    y0, y1 = base, base + sy
    if bottom:
        add_triangle(material, (x0, y0, z0), (x1, y0, z0), (x1, y0, z1))
        add_triangle(material, (x0, y0, z0), (x1, y0, z1), (x0, y0, z1))
    add_triangle(material, (x0, y0, z0), (x0, y1, z0), (x1, y1, z0))
    add_triangle(material, (x0, y0, z0), (x1, y1, z0), (x1, y0, z0))
    add_triangle(material, (x1, y0, z1), (x0, y0, z1), (x0, y1, z1))
    add_triangle(material, (x1, y0, z1), (x0, y1, z1), (x1, y1, z1))
    if top:
        add_triangle(material, (x0, y1, z0), (x1, y1, z0), (x1, y1, z1))
        add_triangle(material, (x0, y1, z0), (x1, y1, z1), (x0, y1, z1))
    add_triangle(material, (x0, y0, z0), (x0, y0, z1), (x0, y1, z1))
    add_triangle(material, (x0, y0, z0), (x0, y1, z1), (x0, y1, z0))
    add_triangle(material, (x1, y0, z1), (x1, y0, z0), (x1, y1, z0))
    add_triangle(material, (x1, y0, z1), (x1, y1, z0), (x1, y1, z1))

def add_cone(material, cx, base, cz, radius, height, sides=6, rotation=0.0, lean=(0.0, 0.0)):
    apex = (cx + lean[0], base + height, cz + lean[1])
    for i in range(sides):
        a = rotation + 2 * math.pi * i / sides
        b = rotation + 2 * math.pi * (i + 1) / sides
        p = (cx + radius * math.cos(a), base, cz + radius * math.sin(a))
        q = (cx + radius * math.cos(b), base, cz + radius * math.sin(b))
        add_triangle(material, p, q, apex)

def along_line(pts, spacing, offset):
    result = []
    distance = 0.0
    next_at = spacing * 0.5
    for i in range(len(pts) - 1):
        ax, az = pts[i]; bx, bz = pts[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 0.01:
            continue
        dx, dz = (bx - ax) / length, (bz - az) / length
        while next_at <= distance + length:
            t = next_at - distance
            x, z = ax + dx * t, az + dz * t
            result.append((x - dz * offset, z + dx * offset))
            next_at += spacing
        distance += length
    return result

markings = 0
lane_dashes = []
for kind, pts, width in road_segments:
    if kind not in MARKING_KINDS:
        continue
    for i in range(len(pts) - 1):
        ax, az = pts[i]; bx, bz = pts[i + 1]
        length = math.hypot(bx - ax, bz - az)
        if length < 4:
            continue
        dx, dz = (bx - ax) / length, (bz - az) / length
        step = 14.0
        for start in np.arange(1.5, length - 2.0, step):
            end = min(start + 4.2, length - 0.5)
            half = 0.11
            p1 = (ax + dx * start - dz * half, az + dz * start + dx * half)
            p2 = (ax + dx * start + dz * half, az + dz * start - dx * half)
            p3 = (ax + dx * end + dz * half, az + dz * end - dx * half)
            p4 = (ax + dx * end - dz * half, az + dz * end + dx * half)
            y = terrain_at((p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2, heights, cell_x, cell_z) + 0.32
            add_oriented('road_marking', (p1[0], y, p1[1]), (p2[0], y, p2[1]), (p3[0], y, p3[1]))
            add_oriented('road_marking', (p1[0], y, p1[1]), (p3[0], y, p3[1]), (p4[0], y, p4[1]))
            lane_dashes.append((Polygon([p1, p2, p3, p4]), groups['road_marking'][-2:]))
            markings += 1

MAIN_ROAD_KINDS = ('motorway', 'trunk', 'primary', 'secondary', 'tertiary')
LOCAL_ROAD_KINDS = ('residential', 'unclassified', 'living_street')
SIDEWALK_EXTRA = 2.2  # sidewalk width on main roads, m (1.6 m on local streets)

def way_side(rec, salt=0):
    """Deterministic +-1 side of a way (hash of the OSM id), stable across passes."""
    key = (int(rec.get('id') or 0) * 2654435761 + salt * 40503 + len(rec['pts']) * 97) & 0xffffffff
    key ^= key >> 15
    key = (key * 2246822519) & 0xffffffff
    return 1 if (key >> 17) & 1 else -1

def road_verge_offset(rec):
    """Distance from the centreline to a verge pole just behind the sidewalk."""
    extra = SIDEWALK_EXTRA if rec['kind'] in ('motorway', 'trunk', 'primary', 'secondary') else 1.6
    return rec.get('drawWidth', rec['width']) / 2 + extra + 0.35

# Street lamps: main streets are lit first (one arm every ~100 m), local streets
# keep a sparser ~150 m spacing; both passes are thinned evenly to a triangle cap.
lamp_sites = []
lamp_site_cells = {}

def gather_lamps(kinds, spacing, height, salt):
    found = []
    cells = {}
    for rec in way_records:
        if rec['kind'] not in kinds or len(rec['pts']) < 2:
            continue
        side = way_side(rec, salt)
        offset = side * road_verge_offset(rec)
        for x, z, tx, tz in props_kit.sample_offset_line(rec['pts'], spacing, offset):
            if blocked(x, z):
                continue
            cell = (int(x // 5), int(z // 5))
            if any(math.hypot(x - px, z - pz) < 10.0
                   for ix in (cell[0] - 1, cell[0], cell[0] + 1)
                   for iz in (cell[1] - 1, cell[1], cell[1] + 1)
                   for px, pz in cells.get((ix, iz), ())):
                continue
            cells.setdefault(cell, []).append((x, z))
            found.append((x, z, tx, tz, side, height))
    return found

def thin_even(items, cap):
    if len(items) <= cap:
        return items
    stride = len(items) / cap
    return [items[int(k * stride)] for k in range(cap)]

lamps = 0
lamp_candidates = (thin_even(gather_lamps(MAIN_ROAD_KINDS, 100, 6.8, 11), 600)
                   + thin_even(gather_lamps(LOCAL_ROAD_KINDS, 150, 6.0, 23), 300))
for x, z, tx, tz, side, height in lamp_candidates:
    base = terrain_at(x, z, heights, cell_x, cell_z)
    toward = (tz * side, -tx * side)
    props_kit.add_street_lamp(add_triangle, x, z, base, tx, tz, toward[0], toward[1], height=height)
    lamp_sites.append((x, z))
    lamp_site_cells.setdefault((int(x // 5), int(z // 5)), []).append((x, z))
    lamps += 1

trees = 0
def add_octa(material, cx, base, cz, rx, ry, cy):
    center = base + cy
    top = (cx, center + ry, cz)
    bottom = (cx, center - ry, cz)
    eq = [
        (cx + rx, center, cz), (cx, center, cz + rx),
        (cx - rx, center, cz), (cx, center, cz - rx),
    ]
    for i in range(4):
        add_triangle(material, eq[i], eq[(i + 1) % 4], top)
        add_triangle(material, bottom, eq[(i + 1) % 4], eq[i])
