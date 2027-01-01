def paint_plane(triangle):
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = triangle
    det = (bx - ax) * (cz - az) - (bz - az) * (cx - ax)
    slope_x = ((by - ay) * (cz - az) - (cy - ay) * (bz - az)) / det
    slope_z = ((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / det
    return tuple(round(v, 9) for v in (slope_x, slope_z, ay - slope_x * ax - slope_z * az))


def higher_paint_surface(overlap, plane, other_plane):
    sx, sz, h = (b - a for a, b in zip(plane, other_plane))
    x0, z0, x1, z1 = overlap.bounds
    if min(sx * x0, sx * x1) + min(sz * z0, sz * z1) + h >= 0:
        return overlap
    if max(sx * x0, sx * x1) + max(sz * z0, sz * z1) + h <= 0:
        return Polygon()
    # Clip to the side of the intersection line where the other plane is higher.
    norm = math.hypot(sx, sz)
    nx, nz = sx / norm, sz / norm
    mx, mz = (x0 + x1) / 2, (z0 + z1) / 2
    dist = (sx * mx + sz * mz + h) / norm
    bx, bz = mx - dist * nx, mz - dist * nz
    radius = 2 * math.hypot(x1 - x0, z1 - z0)
    tx, tz = -nz * radius, nx * radius
    dx, dz = nx * radius, nz * radius
    return overlap.intersection(Polygon([
        (bx - tx, bz - tz), (bx + tx, bz + tz),
        (bx + tx + dx, bz + tz + dz), (bx - tx + dx, bz - tz + dz),
    ]))


def paint_overlap(a, b):
    try:
        return a.intersection(b)
    except shapely.errors.GEOSException:   # slivers of steep cells can break the exact overlay
        return shapely.intersection(shapely.make_valid(a), shapely.make_valid(b), grid_size=1e-4)


def visible_paint_surfaces(area):
    area = area.difference(roundabout_island_mask)
    by_surface = {}
    for index in paint_surface_tree.query(area, predicate='intersects'):
        plane, accepts_paint, footprint = paint_surfaces[index]
        by_surface.setdefault((plane, accepts_paint), []).append(footprint)
    patches = [(plane, accepts_paint, area.intersection(unary_union(footprints)))
               for (plane, accepts_paint), footprints in by_surface.items()]
    surfaces = []
    for plane, accepts_paint, visible in patches:
        if not accepts_paint:
            continue
        for other_plane, other_accepts_paint, footprint in patches:
            if plane == other_plane and other_accepts_paint:
                continue
            overlap = paint_overlap(visible, footprint)
            if overlap.area > 0:
                visible = visible.difference(higher_paint_surface(overlap, plane, other_plane))
        if visible.area > 0:
            surfaces.append((plane, visible))
    return surfaces


def drape_road_paint(piece, plane):
    sx, sz, h = plane
    for triangle in triangulate_geometry(piece):
        points = [(x, sx * x + sz * z + h + 0.012, z) for x, z in triangle]
        add_oriented('road_marking', *points)


def add_zebra(cx, cz, dx, dz, width):
    rx, rz = -dz, dx
    half_length = 2.1
    hx, hz = dx * half_length, dz * half_length

    def stripe_bounds(px, pz, w):
        return Polygon([
            (px - hx - rx * w, pz - hz - rz * w),
            (px + hx - rx * w, pz + hz - rz * w),
            (px + hx + rx * w, pz + hz + rz * w),
            (px - hx + rx * w, pz - hz + rz * w),
        ])

    crossing = stripe_bounds(cx, cz, width / 2)
    surfaces = visible_paint_surfaces(crossing)
    count = max(3, int(width / 1.05))
    step = width / count
    painted = False
    for i in range(count):
        off = -width / 2 + step * (i + 0.5)
        px, pz = cx + rx * off, cz + rz * off
        stripe = stripe_bounds(px, pz, min(0.26, step * 0.3))
        for plane, footprint in surfaces:
            piece = stripe.intersection(footprint)
            if piece.area > 0:
                drape_road_paint(piece, plane)
                painted = True
    stats['crossings'] += int(painted)
    return crossing

def add_speed_bump(cx, cz, dx, dz, width):
    if any(quarter.contains(Point(cx, cz)) for quarter, _ in OLD_QUARTERS):
        return
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    rx, rz = -dz, dx
    half_len = 1.65
    half_w = max(2.4, width / 2 - 0.55)
    # Yellow base top, then black bands across the width.
    a = (cx - dx * half_len - rx * half_w, base + 0.235, cz - dz * half_len - rz * half_w)
    b = (cx + dx * half_len - rx * half_w, base + 0.235, cz + dz * half_len - rz * half_w)
    c = (cx + dx * half_len + rx * half_w, base + 0.235, cz + dz * half_len + rz * half_w)
    d = (cx - dx * half_len + rx * half_w, base + 0.235, cz - dz * half_len + rz * half_w)
    add_oriented('bump_yellow', a, b, c)
    add_oriented('bump_yellow', a, c, d)
    bands = max(2, int((half_w * 2) / 0.9))
    for i in range(0, bands, 2):
        off0 = -half_w + (half_w * 2) * i / bands
        off1 = -half_w + (half_w * 2) * (i + 1) / bands
        p0 = (cx - dx * half_len + rx * off0, base + 0.24, cz - dz * half_len + rz * off0)
        p1 = (cx + dx * half_len + rx * off0, base + 0.24, cz + dz * half_len + rz * off0)
        p2 = (cx + dx * half_len + rx * off1, base + 0.24, cz + dz * half_len + rz * off1)
        p3 = (cx - dx * half_len + rx * off1, base + 0.24, cz - dz * half_len + rz * off1)
        add_oriented('bump_black', p0, p1, p2)
        add_oriented('bump_black', p0, p2, p3)
    add_vertical_quad('bump_black', cx - dx * half_len, cz - dz * half_len, -dx, -dz, half_w * 2, 0.12, base + 0.175)
    add_vertical_quad('bump_black', cx + dx * half_len, cz + dz * half_len, dx, dz, half_w * 2, 0.12, base + 0.175)
    drive_bumps.append([round(cx, 2), round(cz, 2), round(half_len, 2), round(half_w, 2), round(math.atan2(dz, dx), 4)])
    stats['bumps'] += 1

SESSION_ROAD_REFS = {way_id: ref for ref, way_id in edit_roads_new}


def road_ref(way_id):
    """Contract id of a highway way for `drive.json roadIds` (WT-136)."""
    if way_id in SESSION_ROAD_REFS:
        return SESSION_ROAD_REFS[way_id]
    return f'osm/{way_id}' if isinstance(way_id, int) else None


DRIVE_KINDS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian'}
CLASS_RANK = {'primary': 0, 'secondary': 1, 'tertiary': 2, 'residential': 3, 'unclassified': 4, 'living_street': 5, 'pedestrian': 6}

_road_index = {}

def nearest_road(x, z, kinds=DRIVE_KINDS, max_dist=250.0, records=None):
    """(distance, record, px, pz, ex, ez, segment) of the nearest road of these kinds, or None."""
    if records is not None:
        lines = ((rec, rec['pts']) for rec in records if rec['kind'] in kinds)
        return near_segments.nearest_of(near_segments.segments(lines), x, z, max_dist)
    wanted = frozenset(kinds)
    if wanted not in _road_index:
        _road_index[wanted] = near_segments.NearSegments((rec, rec['pts']) for rec in way_records if rec['kind'] in wanted)
    return _road_index[wanted].nearest(x, z, max_dist)


def nearest_named_road(x, z, substring, max_dist=250.0):
    """Nearest road whose OSM name contains `substring` (WT-65 landmark aiming).

    Returns the same tuple as `nearest_road`: `(distance, record, px, pz, ex, ez,
    segment)`. Unnamed ways never match and the comparison ignores case, so
    `'Незалежності'` finds `вулиця Незалежності`, never a lane or a yard path.
    """
    needle = (substring or '').strip().lower()
    if not needle:
        return None
    matches = [rec for rec in way_records if needle in (rec.get('name') or '').lower()]
    if not matches:
        return None
    return nearest_road(x, z, max_dist=max_dist, records=matches)
