# WT-129: no building of any source within RIVER_SETBACK_M of a river (operator's decision,
# 2026-12-11). Ponds are not rivers; fences, trees and grounds are not buildings.
import city_site
RIVER_SETBACK_M = city_site.RIVER['setbackM']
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
    'road_sett': 4.0, 'sidewalk_pavers': 2.4,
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
