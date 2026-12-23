# WT-129: no building of any source within RIVER_SETBACK_M of a river (operator's decision,
# 2026-12-11). Ponds are not rivers; fences, trees and grounds are not buildings.
RIVER_SETBACK_M = 50.0
river_union = unary_union([body['poly'] for body in water_bodies if body['kind'] == 'river'])
river_limit = river_union.buffer(RIVER_SETBACK_M)
river_skipped = {}

groups = {}
site_ranges = {}
group_uvs = {}

# World-space UV tiles (metres). Street surfaces sample a tile aligned to the road frame,
# ground zones and green polygons a 24 m detail tile. Every triangle of these materials gets
# UVs at creation; drape_polygon's uv_fn overrides them with a road-aligned pair.
AUTO_UV_TILE_M = {
    'road_major': 4.0, 'road_minor': 4.0, 'road_service': 4.0, 'asphalt_plain': 4.0,
    'yard_asphalt': 4.0, 'sidewalk': 2.4, 'shoulder_dirt': 2.4,
    'road_dirt': 2.4, 'road_gravel': 2.4, 'path': 2.4, 'road_marking': 4.0,
}

def auto_uv_tile(material):
    if material in AUTO_UV_TILE_M:
        return AUTO_UV_TILE_M[material]
    if material.startswith('ground_') or material.startswith('green_'):
        return 24.0
    return None

def add_triangle(material, a, b, c, uv=None):
    groups.setdefault(material, []).append((a, b, c))
    if uv is not None:
        # Explicit UVs (river valley props/ribbon) replace the automatic world-space pair.
        group_uvs.setdefault(material, []).append([tuple(p) for p in uv])
        return
    scale = auto_uv_tile(material)
    if scale is not None:
        group_uvs.setdefault(material, []).append(
            [(p[0] / scale, p[2] / scale) for p in (a, b, c)])

def terrain_uv(x, z):
    return ((x + HALF_X) / (2 * HALF_X), (z + HALF_Z) / (2 * HALF_Z))

# terrain grid, three shades by slope so the valley and hills read without shadows
def terrain_material(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx = uy * vz - uz * vy
    ny = uz * vx - ux * vz
    nz = ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
    slope = abs(ny) / length
    if slope > 0.998:
        return 'terrain'
    if slope > 0.975:
        return 'terrain_slope'
    return 'terrain_steep'

for iz in range(GRID):
    for ix in range(GRID):
        x0 = -HALF_X + ix * cell_x; x1 = x0 + cell_x
        z0 = -HALF_Z + iz * cell_z; z1 = z0 + cell_z
        h00 = heights[iz][ix]; h10 = heights[iz][ix + 1]
        h01 = heights[iz + 1][ix]; h11 = heights[iz + 1][ix + 1]
        a = (x0, h00, z0); b = (x1, h10, z0); c = (x1, h11, z1)
        d = (x0, h01, z1)
        # The base terrain triangles start in the `terrain*` groups and are reclassified into
        # ground materials by stage 18 from OSM land use and the tree-canopy height map.
        material1 = terrain_material(a, b, c)
        material2 = terrain_material(a, c, d)
        uvs1 = [terrain_uv(p[0], p[2]) for p in (a, b, c)]
        uvs2 = [terrain_uv(p[0], p[2]) for p in (a, c, d)]
        add_triangle(material1, a, b, c)
        group_uvs.setdefault(material1, []).append(uvs1)
        add_triangle(material2, a, c, d)
        group_uvs.setdefault(material2, []).append(uvs2)

# Terrain cell index for draping roads and sidewalks exactly on the terrain planes.
cell_boxes = []
for iz in range(GRID):
    z0 = -HALF_Z + iz * cell_z
    z1 = z0 + cell_z
    for ix in range(GRID):
        x0 = -HALF_X + ix * cell_x
        cell_boxes.append(box(x0, z0, x0 + cell_x, z1))
cell_tree = STRtree(cell_boxes)

def drape_polygon(material, poly, lift, uv_fn=None):
    """Clip a flat polygon by the terrain triangles and lift every piece onto its plane.

    uv_fn(xs, zs) -> (u, v) takes world coordinate arrays and overrides the automatic world UV
    (used for road-frame and sidewalk-edge UVs).
    """
    if poly.is_empty:
        return
    collected = [] if uv_fn is not None else None
    for raw_index in cell_tree.query(poly, predicate='intersects'):
        cell_index = int(raw_index)
        ix = cell_index % GRID
        iz = cell_index // GRID
        x0 = -HALF_X + ix * cell_x
        x1 = x0 + cell_x
        z0 = -HALF_Z + iz * cell_z
        z1 = z0 + cell_z
        h00 = heights[iz][ix]
        h10 = heights[iz][ix + 1]
        h01 = heights[iz + 1][ix]
        h11 = heights[iz + 1][ix + 1]
        triangles = (
            (Polygon([(x0, z0), (x1, z0), (x1, z1)]), 'a'),
            (Polygon([(x0, z0), (x1, z1), (x0, z1)]), 'b'),
        )
        for terrain_triangle, kind in triangles:
            piece = poly.intersection(terrain_triangle)
            if piece.is_empty:
                continue
            for triangle in triangulate_geometry(piece):
                points = []
                for px, pz in triangle:
                    u = (px - x0) / cell_x
                    v = (pz - z0) / cell_z
                    if kind == 'a':
                        h = h00 + (h10 - h00) * u + (h11 - h10) * v
                    else:
                        h = h00 + (h11 - h01) * u + (h01 - h00) * v
                    points.append((px, h + lift, pz))
                if collected is not None:
                    collected.append(points)
                else:
                    add_triangle(material, points[0], points[1], points[2])
    if collected:
        arr = np.asarray(collected, dtype=np.float64)
        u, v = uv_fn(arr[:, :, 0], arr[:, :, 2])
        g = groups.setdefault(material, [])
        gu = group_uvs.setdefault(material, [])
        for k, tri in enumerate(collected):
            g.append((tri[0], tri[1], tri[2]))
            gu.append([(float(u[k, j]), float(v[k, j])) for j in range(3)])


def polyline_uv(pts, along_m, lateral_m, centre_shift=0.0):
    """UVs in a road frame: u = distance along the centreline / along_m,
    v = signed lateral offset / lateral_m. With `centre_shift` = half width, v becomes
    the distance outside the polyline edge (0 at the kerb; sidewalk kerb band)."""
    seg = np.asarray(pts, dtype=np.float64)
    if len(seg) < 2:
        seg = np.array([[0.0, 0.0], [0.0, 0.0]])
    a, b = seg[:-1], seg[1:]
    d = b - a
    len2 = np.maximum((d ** 2).sum(axis=1), 1e-12)
    seg_len = np.sqrt(len2)
    cum = np.concatenate([[0.0], np.cumsum(seg_len)])

    def fn(xs, zs):
        xs = np.asarray(xs, dtype=np.float64)
        zs = np.asarray(zs, dtype=np.float64)
        px, pz = xs[..., None], zs[..., None]
        t = np.clip(((px - a[:, 0]) * d[:, 0] + (pz - a[:, 1]) * d[:, 1]) / len2, 0.0, 1.0)
        dist2 = (px - (a[:, 0] + t * d[:, 0])) ** 2 + (pz - (a[:, 1] + t * d[:, 1])) ** 2
        k = np.argmin(dist2, axis=-1)
        tt = np.take_along_axis(t, k[..., None], axis=-1)[..., 0]
        d2 = np.take_along_axis(dist2, k[..., None], axis=-1)[..., 0]
        along = cum[k] + tt * seg_len[k]
        cross = (xs - a[k, 0]) * d[k, 1] - (zs - a[k, 1]) * d[k, 0]
        lat = np.where(cross < 0, -1.0, 1.0) * np.sqrt(np.maximum(d2, 0.0))
        if centre_shift:
            lat = np.maximum(np.abs(lat) - centre_shift, 0.0)
        return along / along_m, lat / lateral_m

    return fn

OBOX_ALL = 'tblr+-'
OBOX_NO_BOTTOM = 'tlr+-'


def facing_faces(ux, uz, nx, nz):
    """Side-face tag ('+' or '-') of an `add_obox` along (ux, uz) that looks along (nx, nz)."""
    return '+' if (-uz * nx + ux * nz) >= 0 else '-'


def add_obox(material, cx, cz, y0, y1, ux, uz, half_len, half_wid, faces=OBOX_ALL):
    """Oriented box. `faces` picks the rendered faces (WT-73: hidden faces are not emitted).

    't' top, 'b' bottom, 'l'/'r' the -u/+u end caps, '-'/'+' the side faces at -w/+w,
    where w = (-uz, ux). The default keeps the full 12-triangle box.
    """
    wx, wz = -uz, ux
    def corner(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    b0 = corner(-half_len, -half_wid, y0)
    b1 = corner(-half_len, half_wid, y0)
    b2 = corner(half_len, -half_wid, y0)
    b3 = corner(half_len, half_wid, y0)
    t0 = corner(-half_len, -half_wid, y1)
    t1 = corner(-half_len, half_wid, y1)
    t2 = corner(half_len, -half_wid, y1)
    t3 = corner(half_len, half_wid, y1)
    if 'b' in faces:
        add_triangle(material, b0, b2, b1)
        add_triangle(material, b1, b2, b3)
    if 't' in faces:
        add_triangle(material, t0, t1, t2)
        add_triangle(material, t1, t3, t2)
    for tag, p0, p1, q0, q1 in (('l', b0, b1, t0, t1), ('r', b2, b3, t2, t3),
                                ('-', b0, b2, t0, t2), ('+', b1, b3, t1, t3)):
        if tag in faces:
            add_triangle(material, p0, p1, q1)
            add_triangle(material, p0, q1, q0)


HOUSE_L = 10.0
HOUSE_W = 8.0
HOUSE_WALL_H = 3.0
HOUSE_RISE = 2.2
HOUSE_FOUNDATION = 0.35

def ring_concave(coords):
    """True when the footprint has a reflex corner (L-shape or courtyard notch)."""
    signs = []
    for index in range(len(coords)):
        ax, az = coords[index - 1]
        bx, bz = coords[index]
        cx, cz = coords[(index + 1) % len(coords)]
        cross = (bx - ax) * (cz - bz) - (bz - az) * (cx - bx)
        if abs(cross) > 1e-6:
            signs.append(cross > 0)
    return bool(signs) and any(sign != signs[0] for sign in signs)

def is_private_house(poly, kind, height, tags):
    if kind not in ('yes', 'house', 'detached'):
        return False
    area = poly.area
    if not (35.0 <= area <= 150.0) or height > 6.5:
        return False
    levels = tags.get('building:levels')
    if levels:
        try:
            if float(str(levels).split(';')[0]) > 1.2:
                return False
        except Exception:
            pass
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon':
        return False
    corners = list(rect.exterior.coords)[:-1]
    if len(corners) != 4:
        return False
    sides = [math.hypot(corners[i][0] - corners[(i + 1) % 4][0], corners[i][1] - corners[(i + 1) % 4][1]) for i in range(4)]
    return max(sides) <= 16.0 and min(sides) <= 11.0

def house_window(x, z, ux, uz, side, width, height, y0, y1):
    wx, wz = -uz, ux
    fx = x + wx * side * 0.035
    fz = z + wz * side * 0.035
    out = '+' if side > 0 else '-'
    # WT-73: frame and glass are one outward plane each (was two 12-triangle boxes).
    add_obox('window_frame', fx, fz, y0 - 0.08, y1 + 0.08, ux, uz, width / 2 + 0.08, 0.045, out)
    gx = x + wx * side * 0.08
    gz = z + wz * side * 0.08
    add_obox('window_glass', gx, gz, y0, y1, ux, uz, width / 2, 0.03, out)

def house_door(x, z, ux, uz, side, width, height, y0):
    wx, wz = -uz, ux
    fx = x + wx * side * 0.04
    fz = z + wz * side * 0.04
    out = '+' if side > 0 else '-'
    add_obox('window_frame', fx, fz, y0 - 0.06, y0 + height + 0.06, ux, uz, width / 2 + 0.08, 0.05, out)
    gx = x + wx * side * 0.1
    gz = z + wz * side * 0.1
    add_obox('door_wood', gx, gz, y0, y0 + height, ux, uz, width / 2, 0.035, out)
    # small step
    add_obox('foundation', gx, gz, y0 - 0.18, y0, ux, uz, width / 2 + 0.25, 0.35, OBOX_NO_BOTTOM)

def add_private_house(poly, base_h, seed, tags):
    rect = poly.minimum_rotated_rectangle
    corners = list(rect.exterior.coords)[:-1]
    p0, p1, p2, p3 = corners[:4]
    side_a = math.hypot(p1[0] - p0[0], p1[1] - p0[1])
    side_b = math.hypot(p2[0] - p1[0], p2[1] - p1[1])
    if side_a >= side_b:
        ux, uz = p1[0] - p0[0], p1[1] - p0[1]
    else:
        ux, uz = p2[0] - p1[0], p2[1] - p1[1]
    length = math.hypot(ux, uz) or 1.0
    ux, uz = ux / length, uz / length
    number = ''.join(ch for ch in str(tags.get('addr:housenumber') or '') if ch.isdigit())
    if not number:
        number = str(seed % 120 + 1)
    # WT-109: the house keeps the OSM outline's own length and width; a fixed 10 x 8 m box drew
    # 105 houses over their carriageways.
    house_l = max(side_a, side_b)
    house_w = min(side_a, side_b)
    add_private_house_at(rect.centroid.x, rect.centroid.y, ux, uz, base_h, seed, number, house_l, house_w,
                         tags.get('_wall'), tags.get('_roof') or 'roof_slate')

def add_private_house_at(cx, cz, ux, uz, base_h, seed, number, house_l=HOUSE_L, house_w=HOUSE_W, wall=None,
                         roof='roof_slate'):
    wx, wz = -uz, ux
    # WT-134: wall, trim and roof shape come from the type table (PRIVATE_TYPES).
    kind = private_house_type(seed, wall)
    brick, trim = kind['wall'], kind['trim']
    roof_plane, roof_cap = roof_finish(seed, roof)
    y0 = base_h + HOUSE_FOUNDATION
    y1 = y0 + HOUSE_WALL_H
    hl, hw = house_l / 2, house_w / 2            # half length (along u) and half width (along w)
    add_obox('foundation', cx, cz, base_h, y0, ux, uz, hl + 0.15, hw + 0.15, OBOX_NO_BOTTOM)
    # Walls: the foundation ledge carries the bottom and the roof covers the top.
    add_obox(brick, cx, cz, y0, y1, ux, uz, hl, hw, 'lr+-')
    # Long-side windows: two groups of three.
    for side in (-1, 1):
        for along in (-0.3 * house_l, 0.0, 0.3 * house_l):
            house_window(cx + ux * along + wx * side * hw, cz + uz * along + wz * side * hw,
                         ux, uz, side, 1.05, 1.3, y0 + 1.15, y0 + 2.45)
    # Door on the front short side; the door plane runs along w.
    door_x = cx + ux * (hl + 0.04)
    door_z = cz + uz * (hl + 0.04)
    # The door plane looks along +u, which is the -w' face of this (wx, wz) box.
    add_obox('window_frame', door_x, door_z, y0 - 0.06, y0 + 2.11, wx, wz, 0.55, 0.05, '-')
    add_obox('door_wood', door_x + ux * 0.07, door_z + uz * 0.07, y0, y0 + 2.05, wx, wz, 0.48, 0.04, '-')
    add_obox('foundation', door_x + ux * 0.35, door_z + uz * 0.35, y0 - 0.18, y0, wx, wz, 0.7, 0.42,
             OBOX_NO_BOTTOM)
    add_house_trim(trim, cx, cz, ux, uz, hl, hw, y0, y1)
    # Gable roof, ridge along u, slate slopes with bricks on the gable ends.
    rl = hl + 0.4
    rw = hw + 0.45
    ridge_y = y1 + HOUSE_RISE
    if kind['roof'] == 'hip':
        add_hip_roof(roof_plane, cx, cz, ux, uz, hl + 0.4, hw + 0.45, y1, ridge_y)
        ch_base, ch_x, ch_z = ridge_y - 0.6, cx, cz
    else:
        eave_l = (cx - ux * rl - wx * rw, y1, cz - uz * rl - wz * rw)
        eave_l2 = (cx + ux * rl - wx * rw, y1, cz + uz * rl - wz * rw)
        eave_r = (cx + ux * rl + wx * rw, y1, cz + uz * rl + wz * rw)
        eave_r2 = (cx - ux * rl + wx * rw, y1, cz - uz * rl + wz * rw)
        ridge_a = (cx - ux * rl, ridge_y, cz - uz * rl)
        ridge_b = (cx + ux * rl, ridge_y, cz + uz * rl)
        slope_len = math.hypot(rw, ridge_y - y1)
        add_roof_quad(roof_plane, eave_l, eave_l2, ridge_b, ridge_a, -rl, rl, slope_len)
        add_roof_quad(roof_plane, eave_r, eave_r2, ridge_a, ridge_b, rl, -rl, slope_len)
        add_obox(roof_cap, cx, cz, ridge_y - 0.06, ridge_y + 0.05, ux, uz, rl, 0.13, OBOX_NO_BOTTOM)
        # gable walls
        wall_l0 = (cx - ux * hl - wx * hw, y1, cz - uz * hl - wz * hw)
        wall_l1 = (cx - ux * hl + wx * hw, y1, cz - uz * hl + wz * hw)
        wall_r0 = (cx + ux * hl - wx * hw, y1, cz + uz * hl - wz * hw)
        wall_r1 = (cx + ux * hl + wx * hw, y1, cz + uz * hl + wz * hw)
        add_triangle(brick, wall_l0, wall_l1, (cx - ux * hl, ridge_y, cz - uz * hl))
        add_triangle(brick, wall_r0, wall_r1, (cx + ux * hl, ridge_y, cz + uz * hl))
        # Chimney on the rear slope.
        ch_x = cx - ux * 0.2 * house_l + wx * 0.14 * house_w
        ch_z = cz - uz * 0.2 * house_l + wz * 0.14 * house_w
        ch_base = y1 + HOUSE_RISE * (1.0 - 0.14 * house_w / rw) - 0.2
    add_chimney(ch_x, ch_z, ch_base, ch_base + 1.5, ux, uz, 0.4)
    add_roof_props(cx, cz, ux, uz, hl + 0.4, hw + 0.45, y1, ridge_y, seed,
                   (wx, wz) if kind['roof'] != 'hip' else None)
    # Porch roof over the front door.
    porch_x = cx + ux * (hl + 0.8)
    porch_z = cz + uz * (hl + 0.8)
    add_obox(roof_cap, porch_x, porch_z, y1 - 0.5, y1 - 0.38, ux, uz, 0.7, 1.35)
    for side in (-1, 1):
        add_obox('foundation', porch_x + wx * side * 1.2, porch_z + wz * side * 1.2,
                 y0, y1 - 0.5, ux, uz, 0.06, 0.06, 'lr+-')
    model_top = y1 + HOUSE_RISE + 0.4
    corners4 = [
        (cx + ux * hl + wx * hw, cz + uz * hl + wz * hw),
        (cx - ux * hl + wx * hw, cz - uz * hl + wz * hw),
        (cx - ux * hl - wx * hw, cz - uz * hl - wz * hw),
        (cx + ux * hl - wx * hw, cz + uz * hl - wz * hw),
    ]
    drive_buildings.append(
        [round(v, 2) for pair in corners4 for v in pair] + [round(base_h, 2), round(model_top, 2)])
    private_plots.append({
        'cx': cx, 'cz': cz, 'ux': ux, 'uz': uz, 'number': number,
        'seed': seed, 'base': base_h,
        'door': (cx + ux * (hl + 0.5), cz + uz * (hl + 0.5)),
    })


def add_microsoft_house(poly, base, roof_material, seed):
    # The outline comes from the source. Heights and roof profile are model assumptions.
    kind = private_house_type(seed, None)
    ring = list(shapely.orient_polygons(poly, exterior_cw=True).exterior.coords)
    top = base + HOUSE_PLINTH_M + HOUSE_WALL_H
    for (ax, az), (bx, bz) in zip(ring, ring[1:]):
        low_a, low_b = (ax, base - 0.3, az), (bx, base - 0.3, bz)
        high_a, high_b = (ax, top, az), (bx, top, bz)
        add_triangle(kind['wall'], low_a, low_b, high_b)
        add_triangle(kind['wall'], low_a, high_b, high_a)
    flat_roof(poly, top, roof_material)
    # Existing drive/editor contract uses one oriented rectangle per building.
    corners = list(poly.minimum_rotated_rectangle.exterior.coords)[:-1]
    drive_buildings.append([round(v, 2) for point in corners for v in point]
                           + [round(base, 2), round(top, 2)])

def add_simple_house_at(cx, cz, ux, uz, base_h, seed, number, front, roof_mat='roof_slate', wall=None,
                         house_l=HOUSE_L, house_w=HOUSE_W, edited=False):
    """Cheap frontage house: long wall to the street, roof from the house type and a deterministic pick.

    The standard 10 x 8 m house takes its walls from the facade atlas (WT-134)."""
    wx, wz = -uz, ux
    fx, fz = front
    # WT-134: wall, trim and roof shape come from the type table (PRIVATE_TYPES).
    kind = private_house_type(seed, wall)
    brick, trim = kind['wall'], kind['trim']
    roof_plane, roof_cap = roof_finish(seed, roof_mat)
    # WT-134: a generated house of the standard size without a wall edit is drawn from the facade
    # atlas; an edited or non-standard one keeps the plain walls below.
    textured = wall is None and abs(house_l - HOUSE_L) < 1e-6 and abs(house_w - HOUSE_W) < 1e-6
    dormer = HOUSE_DETAIL >= 2 and seed % 10 < 3
    veranda = HOUSE_VERANDA and seed % 9 < 4
    site = None
    if kind['name'] == 'silicate-trim':
        site = nb3_sites.house_tag(cx, base_h, cz, front, kind=kind, roof=roof_plane, standard=textured,
                                   edited=edited, dormer=dormer, veranda=veranda, sample=house_hash(seed, 73))
    if site:
        before = {name: len(tris) for name, tris in groups.items()}
    y0 = base_h + HOUSE_PLINTH_M
    y1 = y0 + HOUSE_WALL_H
    if textured:
        # The atlas wall runs from 0.3 m below the ground to the eave, so there is no skirt.
        y_bot = base_h - 0.3
        add_facade_wall(cx + fx * house_w / 2, cz + fz * house_w / 2, ux, uz, fx, fz, y_bot, y1, kind['name'], 0)
        add_facade_wall(cx - fx * house_w / 2, cz - fz * house_w / 2, ux, uz, -fx, -fz, y_bot, y1, kind['name'], 1)
        add_facade_wall(cx + ux * house_l / 2, cz + uz * house_l / 2, wx, wz, ux, uz, y_bot, y1, kind['name'], 2)
        add_facade_wall(cx - ux * house_l / 2, cz - uz * house_l / 2, wx, wz, -ux, -uz, y_bot, y1, kind['name'], 2)
    # Open-bottom concrete plinth (8 tris instead of a full box); its own material so far tiles
    # drop it (WT-134: the wall stands on the terrain there as before).
    sfx0, sfz0 = cx - ux * (house_l / 2 + 0.12), cz - uz * (house_l / 2 + 0.12)
    sfx1, sfz1 = cx + ux * (house_l / 2 + 0.12), cz + uz * (house_l / 2 + 0.12)
    sy = base_h - 0.3
    for side in (() if textured else (-1.0, 1.0)):
        ax = sfx0 + wx * side * (house_w / 2 + 0.12)
        az = sfz0 + wz * side * (house_w / 2 + 0.12)
        bx = sfx1 + wx * side * (house_w / 2 + 0.12)
        bz = sfz1 + wz * side * (house_w / 2 + 0.12)
        add_triangle('house_plinth', (ax, sy, az), (bx, sy, bz), (bx, y0, bz))
        add_triangle('house_plinth', (ax, sy, az), (bx, y0, bz), (ax, y0, az))
    if not textured:
        add_obox(brick, cx, cz, y0, y1, ux, uz, house_l / 2, house_w / 2, 'lr+-')

    def flat_window(along, normal, width=0.55):
        nx, nz = normal
        px = cx + ux * along + nx * (house_w / 2 + 0.045)
        pz = cz + uz * along + nz * (house_w / 2 + 0.045)
        p0 = (px - ux * width, y0 + 1.10, pz - uz * width)
        p1 = (px + ux * width, y0 + 1.10, pz + uz * width)
        p2 = (px + ux * width, y0 + 2.30, pz + uz * width)
        p3 = (px - ux * width, y0 + 2.30, pz - uz * width)
        if nx * wx + nz * wz >= 0:
            add_triangle('window_glass', p0, p1, p2)
            add_triangle('window_glass', p0, p2, p3)
        else:
            add_triangle('window_glass', p0, p2, p1)
            add_triangle('window_glass', p0, p3, p2)
        if trim and HOUSE_DETAIL >= 1 and normal == front:
            # A band of the trim brick shows round the pane: lintel, sill and jambs in one quad.
            add_wall_quad(trim, cx + ux * along + nx * (house_w / 2), cz + uz * along + nz * (house_w / 2),
                          ux, uz, nx, nz, 2 * width + 0.3, y0 + 0.95, y0 + 2.45, 0.02)

    # Door on the street wall, with two windows on its right.
    door_x = cx + fx * (house_w / 2 + 0.05) - ux * 1.7
    door_z = cz + fz * (house_w / 2 + 0.05) - uz * 1.7
    d0 = (door_x - ux * 0.48, y0, door_z - uz * 0.48)
    d1 = (door_x + ux * 0.48, y0, door_z + uz * 0.48)
    d2 = (door_x + ux * 0.48, y0 + 2.05, door_z + uz * 0.48)
    d3 = (door_x - ux * 0.48, y0 + 2.05, door_z - uz * 0.48)
    if not textured:
        if fx * wx + fz * wz >= 0:
            add_triangle('door_wood', d0, d1, d2)
            add_triangle('door_wood', d0, d2, d3)
        else:
            add_triangle('door_wood', d0, d2, d1)
            add_triangle('door_wood', d0, d3, d2)
        for along in (1.1, 3.0):
            flat_window(along, front)
        for along in (-2.2, 2.2):
            flat_window(along, (-fx, -fz))

    # Roof after the house type, ridge along the street; colour comes from the infill pick.
    hl = house_l / 2 + 0.35
    hw = house_w / 2 + 0.4
    ridge_y = y1 + HOUSE_RISE
    if not textured:
        add_house_trim(trim, cx, cz, ux, uz, house_l / 2, house_w / 2, y0, y1, front=(fx, fz))
    if kind['roof'] == 'hip':
        add_hip_roof(roof_plane, cx, cz, ux, uz, hl, hw, y1, ridge_y)
        if dormer:      # a dormer on three houses in ten
            add_house_dormer(cx, cz, ux, uz, fx, fz, hw, y1, ridge_y)
    else:
        eave_l = (cx - ux * hl - wx * hw, y1, cz - uz * hl - wz * hw)
        eave_l2 = (cx + ux * hl - wx * hw, y1, cz + uz * hl - wz * hw)
        eave_r = (cx + ux * hl + wx * hw, y1, cz + uz * hl + wz * hw)
        eave_r2 = (cx - ux * hl + wx * hw, y1, cz - uz * hl + wz * hw)
        ridge_a = (cx - ux * hl, ridge_y, cz - uz * hl)
        ridge_b = (cx + ux * hl, ridge_y, cz + uz * hl)
        slope_len = math.hypot(hw, ridge_y - y1)
        add_roof_quad(roof_plane, eave_l, eave_l2, ridge_b, ridge_a, -hl, hl, slope_len)
        add_roof_quad(roof_plane, eave_r, eave_r2, ridge_a, ridge_b, hl, -hl, slope_len)
        add_triangle(brick, (cx - ux * (house_l / 2) - wx * (house_w / 2), y1, cz - uz * (house_l / 2) - wz * (house_w / 2)),
                     (cx - ux * (house_l / 2) + wx * (house_w / 2), y1, cz - uz * (house_l / 2) + wz * (house_w / 2)),
                     (cx - ux * (house_l / 2), ridge_y, cz - uz * (house_l / 2)))
        add_triangle(brick, (cx + ux * (house_l / 2) - wx * (house_w / 2), y1, cz + uz * (house_l / 2) - wz * (house_w / 2)),
                     (cx + ux * (house_l / 2) + wx * (house_w / 2), y1, cz + uz * (house_l / 2) + wz * (house_w / 2)),
                     (cx + ux * (house_l / 2), ridge_y, cz + uz * (house_l / 2)))
    if kind['roof'] == 'hip':
        # The chimney stands on the ridge, as in the photographs.
        add_chimney(cx, cz, ridge_y - 0.6, ridge_y + 1.15, ux, uz, 0.32)
    else:
        add_chimney(cx - ux * 2.0 + wx * 1.1, cz - uz * 2.0 + wz * 1.1,
                    y1 + 0.6, ridge_y + 0.75, ux, uz, 0.35)
    add_roof_props(cx, cz, ux, uz, hl, hw, y1, ridge_y, seed, (fx, fz))
    # Porch canopy over the street door on six houses in ten, and an eave gutter on four in ten.
    hc = house_hash(seed, 11)
    front_x, front_z = cx + fx * (house_w / 2), cz + fz * (house_w / 2)
    if hc < 0.60:
        dxw, dzw = front_x - ux * 1.7, front_z - uz * 1.7
        c0 = (dxw - ux * 0.85 + fx * 0.02, y0 + 2.56, dzw - uz * 0.85 + fz * 0.02)
        c1 = (dxw + ux * 0.85 + fx * 0.02, y0 + 2.56, dzw + uz * 0.85 + fz * 0.02)
        c2 = (dxw + ux * 0.85 + fx * 0.86, y0 + 2.30, dzw + uz * 0.85 + fz * 0.86)
        c3 = (dxw - ux * 0.85 + fx * 0.86, y0 + 2.30, dzw - uz * 0.85 + fz * 0.86)
        add_triangle(roof_cap, c0, c1, c2)
        add_triangle(roof_cap, c0, c2, c3)
    if house_hash(seed, 12) < 0.20:
        add_wall_quad('metal_trim', front_x + fx * 0.08, front_z + fz * 0.08, ux, uz, fx, fz,
                      house_l + 0.5, y1 - 0.16, y1 - 0.03)
    if HOUSE_GAS_PIPE:
        add_gas_pipe(cx, cz, ux, uz, fx, fz, house_l / 2, house_w / 2, y0, y1)
    if veranda:
        # Glazed veranda on the yard side.
        vcx, vcz = cx - fx * (house_w / 2 + 1.0) + ux * house_l * 0.22, cz - fz * (house_w / 2 + 1.0) + uz * house_l * 0.22
        bx, bz = -fx, -fz
        add_wall_quad(brick, vcx, vcz, ux, uz, bx, bz, 3.6, y0, y0 + 0.9, 1.0)
        add_wall_quad('window_glass', vcx, vcz, ux, uz, bx, bz, 3.6, y0 + 0.9, y0 + 2.25, 1.0)
        for side in (-1, 1):
            add_wall_quad(brick, vcx + ux * side * 1.8, vcz + uz * side * 1.8, bx, bz, ux * side, uz * side,
                          2.0, y0, y0 + 2.25, 0.0)
        add_oriented('roof_slate_dark', (vcx - ux * 1.9 + bx * 1.05, y0 + 2.6, vcz - uz * 1.9 + bz * 1.05),
                     (vcx + ux * 1.9 + bx * 1.05, y0 + 2.6, vcz + uz * 1.9 + bz * 1.05),
                     (vcx + ux * 1.9 - bx * 1.05, y0 + 2.35, vcz + uz * 1.9 - bz * 1.05))
        add_oriented('roof_slate_dark', (vcx - ux * 1.9 + bx * 1.05, y0 + 2.6, vcz - uz * 1.9 + bz * 1.05),
                     (vcx + ux * 1.9 - bx * 1.05, y0 + 2.35, vcz + uz * 1.9 - bz * 1.05),
                     (vcx - ux * 1.9 - bx * 1.05, y0 + 2.35, vcz - uz * 1.9 - bz * 1.05))
    if site:
        nb3_sites.record(site_ranges, site, groups, before)
    model_top = ridge_y + (0.7 if dormer and kind['roof'] == 'hip' else 0.1)
    corners4 = [
        (cx + ux * house_l / 2 + wx * house_w / 2, cz + uz * house_l / 2 + wz * house_w / 2),
        (cx - ux * house_l / 2 + wx * house_w / 2, cz - uz * house_l / 2 + wz * house_w / 2),
        (cx - ux * house_l / 2 - wx * house_w / 2, cz - uz * house_l / 2 - wz * house_w / 2),
        (cx + ux * house_l / 2 - wx * house_w / 2, cz + uz * house_l / 2 - wz * house_w / 2),
    ]
    drive_buildings.append(
        [round(v, 2) for pair in corners4 for v in pair] + [round(base_h, 2), round(model_top, 2)])
    private_plots.append({
        'cx': cx, 'cz': cz, 'ux': ux, 'uz': uz, 'number': number,
        'seed': seed, 'base': base_h, 'simple': True, 'front': (fx, fz),
        'door': (door_x + fx * 0.35, door_z + fz * 0.35),
    })
