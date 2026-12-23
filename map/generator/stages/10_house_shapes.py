# WT-134: the walls of the generated 10 x 8 m houses carry build_house_facades.py's atlas: the
# plinth, brick courses, pilasters, cornice, windows, door and gas pipe are texels, not triangles.
# The atlas script owns the layout and the type list; this only reads them.
import build_house_facades as facades
assert tuple(kind[0] for kind in PRIVATE_TYPES) == tuple(kind[0] for kind in facades.TYPES), \
    'PRIVATE_TYPES and build_house_facades.TYPES name the same house types in the same order'
FACADE_ROW_H = facades.GUTTER + int(facades.WALL_H_M * facades.PX_M)

def add_facade_wall(cx, cz, tx, tz, nx, nz, y_bot, y_top, house_type, wall):
    """One house wall on the atlas: centred on (cx, cz), running along (tx, tz), facing (nx, nz)."""
    row = next(i for i, kind in enumerate(PRIVATE_TYPES) if kind[0] == house_type)
    w_px, h_px = int(facades.WALLS_M[wall] * facades.PX_M), int(facades.WALL_H_M * facades.PX_M)
    x0, y0 = facades.cell_origin(row, wall)
    img_w, img_h = facades.ATLAS_W, facades.ATLAS_H
    # D14: u runs left to right as seen from outside, whichever way the tangent points.
    u0, u1 = facades.u_span(tx, tz, nx, nz, (x0 + 0.5) / img_w, (x0 + w_px - 0.5) / img_w)
    v1, v0 = 1.0 - (y0 + 0.5) / img_h, 1.0 - (y0 + h_px - 0.5) / img_h
    half = 0.5 * facades.WALLS_M[wall]
    p0 = (cx - tx * half, y_bot, cz - tz * half)
    p1 = (cx + tx * half, y_bot, cz + tz * half)
    p2 = (cx + tx * half, y_top, cz + tz * half)
    p3 = (cx - tx * half, y_top, cz - tz * half)
    if -tz * nx + tx * nz >= 0:
        add_triangle_uv('house_facade_tex', p0, p1, p2, ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv('house_facade_tex', p0, p2, p3, ((u0, v0), (u1, v1), (u0, v1)))
    else:
        add_triangle_uv('house_facade_tex', p0, p2, p1, ((u0, v0), (u1, v1), (u1, v0)))
        add_triangle_uv('house_facade_tex', p0, p3, p2, ((u0, v0), (u0, v1), (u1, v1)))

def add_gas_pipe(cx, cz, ux, uz, fx, fz, half_len, half_wid, y0, y1):
    """The yellow gas pipe of the references: a band along the street wall under the cornice."""
    px, pz = cx + fx * (half_wid + 0.11), cz + fz * (half_wid + 0.11)
    add_wall_quad('gas_pipe', px, pz, ux, uz, fx, fz, 2 * half_len - 0.4, y1 - 0.42, y1 - 0.34)

BUILDING_HEIGHT = {
    'apartments': 12.0, 'residential': 7.0, 'house': 4.5, 'detached': 4.5, 'garage': 2.6,
    'garages': 2.6, 'school': 9.0, 'university': 9.0, 'hospital': 9.0, 'industrial': 8.0,
    'warehouse': 7.0, 'commercial': 6.5, 'retail': 6.0, 'church': 14.0, 'cathedral': 16.0,
    'kindergarten': 5.0, 'office': 9.0, 'service': 4.0, 'shed': 2.6, 'roof': 1.5,
}
BUILDING_MAT = {
    'apartments': 'building_apartments', 'residential': 'building_residential',
    'house': 'building_house', 'detached': 'building_house', 'garage': 'building_garage',
    'garages': 'building_garage', 'school': 'building_school', 'university': 'building_school',
    'hospital': 'building_school', 'industrial': 'building_industrial', 'warehouse': 'building_industrial',
    'commercial': 'building_commercial', 'retail': 'building_commercial', 'church': 'building_church',
    'cathedral': 'building_church', 'kindergarten': 'building_school', 'office': 'building_commercial',
    'service': 'building_default', 'shed': 'building_garage', 'roof': 'building_default',
}


FLAT_KINDS = {'apartments', 'industrial', 'warehouse', 'commercial', 'retail', 'office', 'garage',
              'garages', 'school', 'university', 'hospital', 'service', 'shed', 'roof'}
GABLE_KINDS = {'house', 'detached', 'residential', 'cabin', 'farm', 'barn', 'church', 'cathedral'}
ROOF_MATERIALS = ('roof_red', 'roof_brown', 'roof_gray', 'roof_green')

def parse_height(tags, kind):
    value = tags.get('height')
    if value:
        try:
            return max(2.4, float(str(value).lower().replace('m', '').split(';')[0].strip()))
        except Exception:
            pass
    levels = tags.get('building:levels')
    if levels:
        try:
            return max(2.4, float(str(levels).split(';')[0]) * 3.0 + 0.4)
        except Exception:
            pass
    return BUILDING_HEIGHT.get(kind, 5.5)

def add_oriented(material, a, b, c, upward=True):
    cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (cross < 0) == upward:
        b, c = c, b
    add_triangle(material, a, b, c)

def flat_roof(poly, height, material):
    for triangle in triangulate(poly):
        add_oriented(material, (triangle[0][0], height, triangle[0][1]),
                     (triangle[1][0], height, triangle[1][1]),
                     (triangle[2][0], height, triangle[2][1]))

def pyramid_roof(poly, height, rise, material):
    apex = (poly.centroid.x, height + rise, poly.centroid.y)
    coords = list(poly.exterior.coords)[:-1]
    for i in range(len(coords)):
        ax, az = coords[i]; bx, bz = coords[(i + 1) % len(coords)]
        add_oriented(material, (ax, height, az), (bx, height, bz), apex)

def gable_roof(poly, height, rise, roof_material, wall_material, seed):
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon':
        pyramid_roof(poly, height, rise, roof_material)
        return
    pts = list(rect.exterior.coords)[:-1]
    if len(pts) != 4:
        pyramid_roof(poly, height, rise, roof_material)
        return
    edges = []
    for i in range(4):
        ax, az = pts[i]; bx, bz = pts[(i + 1) % 4]
        edges.append((math.hypot(bx - ax, bz - az), i))
    edges.sort(reverse=True)
    i = edges[0][1]
    a, b = pts[i], pts[(i + 1) % 4]
    c, d = pts[(i + 2) % 4], pts[(i + 3) % 4]
    top = height + rise
    r1 = ((b[0] + c[0]) / 2, top, (b[1] + c[1]) / 2)
    r2 = ((d[0] + a[0]) / 2, top, (d[1] + a[1]) / 2)
    ea = (a[0], height, a[1]); eb = (b[0], height, b[1])
    ec = (c[0], height, c[1]); ed = (d[0], height, d[1])
    if seed % 2:
        r1, r2 = r2, r1
    # two roof planes
    add_oriented(roof_material, ea, eb, r1)
    add_oriented(roof_material, ea, r1, r2)
    add_oriented(roof_material, ec, ed, r2)
    add_oriented(roof_material, ec, r2, r1)
    # gable end walls
    add_triangle(wall_material, eb, ec, r1)
    add_triangle(wall_material, ed, ea, r2)


def kit_cell(kit_id):
    slot = KIT_SLOTS.get(kit_id)
    if slot is None:
        return (0.02, 0.02, 0.98, 0.98)
    col, row = slot % 8, slot // 8
    x, y = col * 256, row * 256
    return ((x + 8.5) / 2048, 1 - (y + 247.5) / 2048,
            (x + 247.5) / 2048, 1 - (y + 8.5) / 2048)


def add_triangle_uv(material, a, b, c, uvs):
    groups.setdefault(material, []).append((a, b, c))
    group_uvs.setdefault(material, []).append(list(uvs))


def add_kit_wall(a, b, base, eave, cell):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    if length < 1e-6:
        return
    ux, uz = dx / length, dz / length
    height = max(0.1, eave - base)
    span = 239.0 / 8.0
    sections = max(1, int(math.ceil(length / span)))
    u0, v0, u1, v1 = cell
    for index in range(sections):
        t0, t1 = index / sections, (index + 1) / sections
        ax, az = a[0] + dx * t0, a[1] + dz * t0
        bx, bz = a[0] + dx * t1, a[1] + dz * t1
        du = min(u1 - u0, length / sections * 8.0 / 2048.0)
        dv = min(v1 - v0, height * 8.0 / 2048.0)
        p0 = (ax, base, az)
        p1 = (bx, base, bz)
        p2 = (bx, eave, bz)
        p3 = (ax, eave, az)
        add_triangle_uv('kit_atlas', p0, p1, p2,
                        ((u0, v0), (u0 + du, v0), (u0 + du, v0 + dv)))
        add_triangle_uv('kit_atlas', p0, p2, p3,
                        ((u0, v0), (u0 + du, v0 + dv), (u0, v0 + dv)))


def add_solid_wall(a, b, base, eave, material):
    """Wall quad in one flat material colour (WT-68 painted schools).

    Two triangles, like `add_kit_wall`, but no atlas cell: the whole facade is the
    material's colour, which is what a plastered school needs.
    """
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    if length < 1e-6:
        return
    p0 = (a[0], base, a[1])
    p1 = (b[0], base, b[1])
    p2 = (b[0], eave, b[1])
    p3 = (a[0], eave, a[1])
    add_triangle(material, p0, p1, p2)
    add_triangle(material, p0, p2, p3)


def add_outward_quad(material, a, b, y0, y1):
    """Vertical quad a->b between y0 and y1, emitted in both windings.

    Used for the small block details (parapet railing, fire ladder, patched
    blind-end panels) whose outward side depends on the ring winding; four
    triangles guarantee the strip reads from the street either way.
    """
    p0 = (a[0], y0, a[1]); p1 = (b[0], y0, b[1])
    p2 = (b[0], y1, b[1]); p3 = (a[0], y1, a[1])
    add_triangle(material, p0, p1, p2)
    add_triangle(material, p0, p2, p3)
    add_triangle(material, p1, p0, p2)
    add_triangle(material, p2, p0, p3)


def add_tiled_wall(a, b, base, eave, material, tile_w, tile_h):
    """Wall quad with the tile UVs of a brick/panel texture (WT-65 typology).

    `u` runs along the wall in tile widths, `v` follows the world height in tile
    heights, so a 2.4 x 1.2 m brick tile repeats at real size. Long walls are cut
    into ~6 m sections: every triangle stays short for the terrain sun pass and
    the fog gradient, and the UV seam is invisible inside a repeated texture.
    """
    dx, dz = b[0] - a[0], b[1] - a[1]
    length = math.hypot(dx, dz)
    if length < 1e-6:
        return
    tile_w = max(0.05, float(tile_w))
    tile_h = max(0.05, float(tile_h))
    sections = max(1, int(math.ceil(length / 6.0)))
    for index in range(sections):
        t0, t1 = index / sections, (index + 1) / sections
        ax, az = a[0] + dx * t0, a[1] + dz * t0
        bx, bz = a[0] + dx * t1, a[1] + dz * t1
        p0 = (ax, base, az)
        p1 = (bx, base, bz)
        p2 = (bx, eave, bz)
        p3 = (ax, eave, az)
        u0, u1 = length * t0 / tile_w, length * t1 / tile_w
        v0, v1 = base / tile_h, eave / tile_h
        add_triangle_uv(material, p0, p1, p2, ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(material, p0, p2, p3, ((u0, v0), (u1, v1), (u0, v1)))


def add_kit_opening(a, b, t, width, y0, height, cell):
    length = math.hypot(b[0] - a[0], b[1] - a[1])
    if length < 1e-6:
        return
    ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
    nx, nz = -uz, ux
    cx = a[0] + (b[0] - a[0]) * t + nx * 0.06
    cz = a[1] + (b[1] - a[1]) * t + nz * 0.06
    p0 = (cx - ux * width / 2, y0, cz - uz * width / 2)
    p1 = (cx + ux * width / 2, y0, cz + uz * width / 2)
    p2 = (cx + ux * width / 2, y0 + height, cz + uz * width / 2)
    p3 = (cx - ux * width / 2, y0 + height, cz - uz * width / 2)
    u0, v0, u1, v1 = cell
    # WT-73: `kit_atlas` is double-sided (build_glb), so one quad is enough; the reversed
    # copy was a second pair of triangles in the same place.
    add_triangle_uv('kit_atlas', p0, p1, p2, ((u0, v0), (u1, v0), (u1, v1)))
    add_triangle_uv('kit_atlas', p0, p2, p3, ((u0, v0), (u1, v1), (u0, v1)))


def add_kit_gable(ring, base, eave, ridge, roof_mat, wall_cell, wall_tex=None,
                  wall_tile=(2.4, 1.2), wall_material=None):
    lengths = [math.hypot(ring[(i + 1) % len(ring)][0] - ring[i][0],
                          ring[(i + 1) % len(ring)][1] - ring[i][1]) for i in range(len(ring))]
    index = max(range(len(ring)), key=lambda item: lengths[item])
    a, b = ring[index], ring[(index + 1) % len(ring)]
    c, d = ring[(index + 2) % len(ring)], ring[(index + 3) % len(ring)]
    r1 = ((b[0] + c[0]) / 2, ridge, (b[1] + c[1]) / 2)
    r2 = ((d[0] + a[0]) / 2, ridge, (d[1] + a[1]) / 2)
    ea = (a[0], eave, a[1]); eb = (b[0], eave, b[1])
    ec = (c[0], eave, c[1]); ed = (d[0], eave, d[1])
    # Two roof planes, both windings so the staging view is never blank.
    # (q, p, r) and (p, r, q) are the same reversed triangle, so two windings are enough.
    for p, q, r in ((ea, eb, r1), (ea, r1, r2), (ec, ed, r2), (ec, r2, r1)):
        add_triangle(roof_mat, p, q, r)
        add_triangle(roof_mat, q, p, r)
    u0, v0, u1, v1 = wall_cell
    if wall_material:
        # WT-68: gable ends of a painted school share the solid wall colour.
        for p, q, r in ((eb, ec, r1), (ed, ea, r2)):
            add_triangle(wall_material, p, q, r)
            add_triangle(wall_material, q, p, r)
        return
    if wall_tex:
        # Gable ends share the brick/panel tile of the walls, in metres.
        tile_w = max(0.05, float(wall_tile[0]))
        tile_h = max(0.05, float(wall_tile[1]))
        rise = max(0.1, ridge - eave)
        for p, q, r in ((eb, ec, r1), (ed, ea, r2)):
            u = math.hypot(q[0] - p[0], q[2] - p[2]) / tile_w
            v = rise / tile_h
            add_triangle_uv(wall_tex, p, q, r,
                            ((0.0, 0.0), (u, 0.0), (u / 2.0, v)))
            add_triangle_uv(wall_tex, q, p, r,
                            ((u, 0.0), (0.0, 0.0), (u / 2.0, v)))
        return
    # D16: metric UVs like `add_kit_wall` (8 px/m), one uniform scale so the cell is never
    # stretched; it only shrinks when the gable would not fit inside the cell's 239 px.
    rise = max(0.1, ridge - eave)
    for p, q, r in ((eb, ec, r1), (ed, ea, r2)):
        base_len = max(0.1, math.hypot(q[0] - p[0], q[2] - p[2]))
        fit = min(1.0, (u1 - u0) / (base_len * 8.0 / 2048.0), (v1 - v0) / (rise * 8.0 / 2048.0))
        du = base_len * 8.0 / 2048.0 * fit
        dv = rise * 8.0 / 2048.0 * fit
        add_triangle_uv('kit_atlas', p, q, r,
                        ((u0, v0), (u0 + du, v0), (u0 + du / 2.0, v0 + dv)))


def hash_unit(seed, salt):
    """Stable 0..1 hash for per-building block details (balconies, roof clutter)."""
    value = (int(seed) * 2654435761 + int(salt) * 40503 + 0x9E3779B9) & 0xFFFFFFFF
    value ^= value >> 15
    value = (value * 2246822519) & 0xFFFFFFFF
    return (value % 10007) / 10007.0


def add_quad_pts(material, p0, p1, p2, p3):
    """One quad (two triangles); the block materials are double-sided in the GLB."""
    add_triangle(material, p0, p1, p2)
    add_triangle(material, p0, p2, p3)


def add_kit_building(poly, record, openings=None, footing=None):
    """Kit massing: atlas walls/openings, clean roof, collision.

    `openings` collects `(edge_index, t, width, y0)` for every window/door that is
    painted on the atlas, so later street props (shopfronts, plinth gaps) can keep
    clear of the real facade rhythm instead of guessing edge fractions.
    """
    ring = record.get('wallRingXZ') or []
    if len(ring) < 4:
        return
    # `footing` (footprint_base) stands a central building up to GRADE_PLINTH_M above its lowest
    # ground: (wall base, collider row base, wall foot). The collider keeps the old foot.
    if footing is None:
        base = surface_height(poly, heights, cell_x, cell_z)
        row_base, foot = base, base - 0.4
    else:
        base, row_base, foot = footing
    eave = base + float(record.get('eaveY', 3.0))
    ridge = base + float(record.get('ridgeY', record.get('eaveY', 3.0)))
    if ridge < eave + 0.3:
        ridge = eave + 0.3

    kit_ids = record.get('kitIds') or []
    facade_id = next((kit for kit in kit_ids if kit.startswith('facade.')), None)
    shell_id = next((kit for kit in kit_ids if kit.startswith('shell.')), None)
    roof_id = next((kit for kit in kit_ids if kit.startswith('roof.')), None)
    window_id = next((kit for kit in kit_ids if kit.startswith('window.')), None)
    door_id = next((kit for kit in kit_ids if kit.startswith('door.')), None)
    if KIT_STAGE and shell_id == 'shell.cottage':
        kit_cottages.append({'ring': ring, 'base': base, 'eave': eave, 'record': record})
    wall_cell = kit_cell(facade_id or shell_id)
    window_cell = kit_cell(window_id)
    door_cell = kit_cell(door_id)
    roof_kind = record.get('roofKind') or 'flat'
    roof_mat = record.get('roofMat') or {'gable': 'roof_slate', 'l-gable': 'roof_slate',
                                         'hip': 'roof_gray'}.get(roof_kind, 'roof_flat')
    window_params = KIT_ITEMS.get(window_id, {}).get('params', {})
    door_params = KIT_ITEMS.get(door_id, {}).get('params', {})
    window_w = max(0.5, float(window_params.get('width_m', 1.0)))
    window_h = max(0.4, float(window_params.get('height_m', 1.2)))
    door_w = max(0.7, float(door_params.get('width_m', 1.0)))
    door_h = max(1.5, float(door_params.get('height_m', 2.05)))
    # WT-65: a brick/panel texture replaces the atlas wall cells; windows and
    # doors stay on the atlas so the facade rhythm is unchanged. WT-68: a solid
    # `wallMaterial` (painted plaster) skips both the atlas and the texture.
    wall_tex = record.get('wallTexture')
    wall_material = record.get('wallMaterial')
    wall_tile = record.get('wallTile') or (2.4, 1.2)
    if not (isinstance(wall_tile, (list, tuple)) and len(wall_tile) >= 2):
        wall_tile = (2.4, 1.2)

    lengths = [math.hypot(ring[(i + 1) % len(ring)][0] - ring[i][0],
                          ring[(i + 1) % len(ring)][1] - ring[i][1]) for i in range(len(ring))]
    rcx = sum(p[0] for p in ring) / len(ring)
    rcz = sum(p[1] for p in ring) / len(ring)
    for index in range(len(ring)):
        a, b = ring[index], ring[(index + 1) % len(ring)]
        # WT-135: continue the existing plinth treatment with a coping band.
        # Split the wall vertically to avoid coplanar surfaces.
        top = eave
        if record.get('parapet') or record.get('blockChimneys'):
            top -= 0.28
            add_solid_wall(a, b, top, eave + (0.55 if record.get('parapet') else 0),
                           'facade_trim' if (wall_tex or '').startswith('panel_gray_tex')
                           else 'chimney_brick')
            if record.get('parapet') and record.get('blockDetail'):
                # Reference panels carry a thin railing on the parapet; one dark
                # strip per edge (4 triangles) reads as its shadow line.
                add_outward_quad('balcony_rail', a, b, eave + 0.55, eave + 1.0)
                # Light concrete coping on top of the parapet: two upward quads per
                # edge read as the bright cap line from the street and from the air.
                edge_len = lengths[index]
                if edge_len > 1e-6:
                    ux, uz = (b[0] - a[0]) / edge_len, (b[1] - a[1]) / edge_len
                    nx, nz = -uz, ux
                    mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
                    if (mx - rcx) * nx + (mz - rcz) * nz < 0:
                        nx, nz = -nx, -nz
                    cy = eave + 0.56
                    ao = (a[0] + nx * 0.04, cy, a[1] + nz * 0.04)
                    bo = (b[0] + nx * 0.04, cy, b[1] + nz * 0.04)
                    ai = (a[0] - nx * 0.30, cy, a[1] - nz * 0.30)
                    bi = (b[0] - nx * 0.30, cy, b[1] - nz * 0.30)
                    add_oriented('facade_trim', ao, bo, bi)
                    add_oriented('facade_trim', ao, bi, ai)
        # A lifted wall reaches GRADE_FOOT_M below the lowest ground; plaster and brick walls
        # simply run down (world-anchored UVs), an atlas wall keeps its cell and gets a
        # concrete footing strip below.
        if wall_material:
            add_solid_wall(a, b, foot, top, wall_material)
        elif wall_tex:
            add_tiled_wall(a, b, foot, top, wall_tex, wall_tile[0], wall_tile[1])
        else:
            add_kit_wall(a, b, base - 0.4, eave, wall_cell)
            if foot < base - 0.4:
                add_outward_quad('foundation', a, b, foot, base - 0.4)

    if roof_kind == 'gable' and len(ring) == 4:
        add_kit_gable(ring, base, eave, ridge, roof_mat, wall_cell, wall_tex, wall_tile,
                      wall_material)
    elif roof_kind in ('gable', 'l-gable'):
        # A rectangular gable over a concave/L footprint would bridge the notch and hang
        # over the street; fall back to a hip fan that follows the actual wall ring.
        if ring_concave(ring):
            pyramid_roof(poly, eave, max(0.6, ridge - eave), roof_mat)
        else:
            gable_roof(poly, eave, max(0.6, ridge - eave), roof_mat,
                       wall_material or 'building_default', int(record.get('seed') or 0))
    elif record.get('blockChimneys'):
        # Use the wall edges themselves so a slightly skewed rectangle stays sealed.
        i = lengths.index(max(lengths))
        a, b, c, d = [ring[(i + j) % len(ring)] for j in range(4)]
        ux, uz = (b[0]-a[0])/lengths[i], (b[1]-a[1])/lengths[i]
        if len(ring) == 4 and poly.equals(poly.convex_hull):
            def peak(u, v):
                return ((u[0]+v[0]+2*poly.centroid.x)/4, ridge,
                        (u[1]+v[1]+2*poly.centroid.y)/4)
            left, right = peak(a, d), peak(b, c)
            A, B, C, D = [(x, eave, z) for x, z in (a, b, c, d)]
            for face in [(A,B,right), (A,right,left), (B,C,right),
                         (C,D,left), (C,left,right), (D,A,left)]:
                add_oriented(roof_mat, *face)
            # Blocks-realism: reference brick blocks carry 3-5 stacks spread
            # along the ridge, not one at each end.
            ridge_len = math.hypot(right[0] - left[0], right[2] - left[2])
            stacks = max(2, min(5, int(round(ridge_len / 16.0)) + 1))
            vents = [tuple(left[k] + (right[k] - left[k]) * i / max(1, stacks - 1)
                           for k in range(3)) for i in range(stacks)]
        else:
            # A centroid fan can span a courtyard. Subdivide each ear with
            # shared heights on internal edges and keep boundary vertices low.
            def slope_point(x, z):
                distance = poly.boundary.distance(Point(x, z))
                return (x, eave + min(ridge - eave, 0.35 * distance), z)

            for triangle in triangulate(poly):
                centre = Polygon(triangle).centroid
                peak_point = slope_point(centre.x, centre.y)
                for k, (x, z) in enumerate(triangle):
                    nx, nz = triangle[(k + 1) % 3]
                    mid = slope_point((x + nx) / 2, (z + nz) / 2)
                    add_oriented(roof_mat, (x, eave, z), mid, peak_point)
                    add_oriented(roof_mat, mid, (nx, eave, nz), peak_point)
            pt = poly.representative_point()
            vents = [slope_point(pt.x, pt.y)]
        for x, y, z in vents:
            if poly.contains(Point(x, z)):
                add_obox('chimney_brick', x, z, eave, y+0.9, ux, uz, 0.42, 0.27,
                         OBOX_NO_BOTTOM)
    elif roof_kind == 'hip':
        pyramid_roof(poly, eave, max(0.6, ridge - eave), roof_mat)
    else:
        flat_roof(poly, eave, roof_mat)
        if record.get('blockDetail') and record.get('parapet'):
            # Reference panel/silicate blocks: stair/lift machine rooms, vent shafts,
            # brick stacks and TV antennas chosen by building hash (panel9 reference).
            i = lengths.index(max(lengths))
            a, b = ring[i], ring[(i + 1) % len(ring)]
            if lengths[i] > 1e-6:
                ux, uz = (b[0] - a[0]) / lengths[i], (b[1] - a[1]) / lengths[i]
                seed = int(record.get('seed') or 0)
                inset = poly.buffer(-2.6)
                if not inset.is_empty:
                    anchor = inset.representative_point()
                    span = max(0.0, lengths[i] / 2 - 5.0)

                    def roof_slot(frac, side=0.0):
                        s = span * frac
                        return (anchor.x + ux * s - uz * side,
                                anchor.y + uz * s + ux * side)

                    def on_roof(x, z):
                        return inset.contains(Point(x, z))

                    # 1-2 stair/lift machine rooms with a dark flat cap.
                    n_rooms = 2 if hash_unit(seed, 31) < 0.50 and span > 4.0 else 1
                    for k in range(n_rooms):
                        frac = ((-0.52, 0.52)[k] if n_rooms == 2
                                else (hash_unit(seed, 33) - 0.5) * 1.0)
                        side = (hash_unit(seed, 37 + k) - 0.5) * 2.0
                        rx, rz = roof_slot(frac, side)
                        if not on_roof(rx, rz):
                            rx, rz = anchor.x, anchor.y
                        rl = 1.7 + 0.9 * hash_unit(seed, 41 + k)
                        rw = 1.25 + 0.55 * hash_unit(seed, 47 + k)
                        rh = 2.15 + 0.55 * hash_unit(seed, 53 + k)
                        add_obox('station_concrete', rx, rz, eave, eave + rh, ux, uz,
                                 rl, rw, 'lr+-')
                        add_obox('roof_cap', rx, rz, eave + rh, eave + rh + 0.16,
                                 ux, uz, rl + 0.18, rw + 0.18, OBOX_ALL)
                    # Brick vent stacks and concrete vent boxes at both ends.
                    for k in range(2):
                        vx, vz = roof_slot(0.88 if k == 0 else -0.86,
                                           (hash_unit(seed, 67 + k) - 0.5) * 2.0)
                        if not on_roof(vx, vz):
                            continue
                        if k == 0 or hash_unit(seed, 71) < 0.6:
                            add_obox('chimney_brick', vx, vz, eave, eave + 1.35,
                                     ux, uz, 0.38, 0.28, OBOX_NO_BOTTOM)
                        else:
                            add_obox('station_concrete', vx, vz, eave, eave + 0.92,
                                     ux, uz, 0.62, 0.44, OBOX_NO_BOTTOM)
                    # 1-3 TV antennas: thin pole plus three cross bars.
                    n_ant = 1 + int(hash_unit(seed, 81) * 2.4)
                    for k in range(n_ant):
                        frac = -0.78 + 1.56 * hash_unit(seed, 83 + k * 3)
                        side = (hash_unit(seed, 85 + k * 3) - 0.5) * 2.0
                        ax, az = roof_slot(frac, side)
                        if not on_roof(ax, az):
                            continue
                        top = eave + 2.3 + 1.0 * hash_unit(seed, 87 + k * 3)
                        hw = 0.05
                        for y0, y1, w in ((eave, top, hw),):
                            add_quad_pts('fence_metal',
                                     (ax - ux * w, y0, az - uz * w),
                                     (ax + ux * w, y0, az + uz * w),
                                     (ax + ux * w, y1, az + uz * w),
                                     (ax - ux * w, y1, az - uz * w))
                        for dy, bar in ((-0.02, 0.62), (-0.34, 0.86)):
                            by = top + dy
                            add_quad_pts('fence_metal',
                                     (ax - ux * bar, by, az - uz * bar),
                                     (ax + ux * bar, by, az + uz * bar),
                                     (ax + ux * bar, by + 0.07, az + uz * bar),
                                     (ax - ux * bar, by + 0.07, az - uz * bar))

    longest = max(range(len(ring)), key=lambda item: lengths[item])
    floors = max(1, int(record.get('floors') or math.floor((eave - base) / 3.0)))
    # Blocks-realism: Soviet blocks have one entrance per section (~16 m),
    # blind gable ends, and a canopy over every entrance (reference sheets).
    block_detail = bool(record.get('blockDetail'))
    longest_len = lengths[longest]
    if block_detail and longest_len >= 3.0:
        n_doors = max(1, min(6, int(round(longest_len / 16.0))))
        door_ts = [(i + 0.5) / n_doors for i in range(n_doors)]
    else:
        door_ts = [0.12]
    for edge_index in range(len(ring)):
        a, b = ring[edge_index], ring[(edge_index + 1) % len(ring)]
        length = lengths[edge_index]
        if length < 3.0:
            continue
        if block_detail and edge_index != longest and length < 0.5 * longest_len:
            continue  # blind end wall: no windows, as in every reference sheet
        # Short frontages get one centred window instead of a cramped row.
        count = 1 if length <= 4.5 else max(1, int(length // 4.0))
        width = min(window_w, length / count * 0.7)
        for floor in range(floors):
            y0 = base + 1.4 + floor * 3.0
            if y0 + window_h > eave - 0.4:
                break
            for item in range(count):
                t = (item + 0.5) / count
                if edge_index == longest and floor == 0 and (
                        any(abs(t - dt) * length < door_w / 2 + 0.9 for dt in door_ts)
                        if block_detail else abs(t - 0.15) < 0.16):
                    continue
                add_kit_opening(a, b, t, width, y0, window_h, window_cell)
                if openings is not None:
                    openings.append((edge_index, t, width, y0))
    if lengths[longest] >= 3.0:
        a, b = ring[longest], ring[(longest + 1) % len(ring)]
        width = min(door_w, lengths[longest] * 0.8)
        height = min(door_h, eave - base - 0.3)
        for dt in door_ts:
            add_kit_opening(a, b, dt, width, base + 0.05, height, door_cell)
            if openings is not None:
                openings.append((longest, dt, width, base + 0.05))
        if block_detail:
            ux, uz = (b[0] - a[0]) / longest_len, (b[1] - a[1]) / longest_len
            nx, nz = -uz, ux
            rcx = sum(p[0] for p in ring) / len(ring)
            rcz = sum(p[1] for p in ring) / len(ring)
            mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            if (mx - rcx) * nx + (mz - rcz) * nz < 0:
                nx, nz = -nx, -nz
            out = facing_faces(ux, uz, nx, nz)
            for dt in door_ts:
                dx = a[0] + (b[0] - a[0]) * dt
                dz = a[1] + (b[1] - a[1]) * dt
                add_obox('balcony_slab', dx + nx * 0.55, dz + nz * 0.55,
                         base + 2.5, base + 2.64, ux, uz,
                         min(door_w / 2 + 0.35, longest_len * 0.2), 0.55, 'tb' + out)
                for side in (-1, 1):
                    add_obox('fence_metal', dx + ux * side * (door_w / 2 + 0.3) + nx * 1.0,
                             dz + uz * side * (door_w / 2 + 0.3) + nz * 1.0,
                             base, base + 2.5, ux, uz, 0.04, 0.04, '+-lr')
    if block_detail and (wall_tex or '').startswith('panel_gray_tex'):
        # Panel blocks: a fire ladder climbs one blind end, and patched-over
        # panel rectangles break up the other (reference sheet 2, bottom-left).
        rcx = sum(p[0] for p in ring) / len(ring)
        rcz = sum(p[1] for p in ring) / len(ring)
        ends = [i for i in range(len(ring))
                if i != longest and 6.0 <= lengths[i] < 0.5 * longest_len]
        for position, edge_index in enumerate(ends):
            a, b = ring[edge_index], ring[(edge_index + 1) % len(ring)]
            length = lengths[edge_index]
            ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
            nx, nz = -uz, ux
            mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
            if (mx - rcx) * nx + (mz - rcz) * nz < 0:
                nx, nz = -nx, -nz
            wall_h = eave - base
            p0 = (a[0] + (b[0] - a[0]) * 0.18 + nx * 0.04,
                  a[1] + (b[1] - a[1]) * 0.18 + nz * 0.04)
            p1 = (a[0] + (b[0] - a[0]) * 0.62 + nx * 0.04,
                  a[1] + (b[1] - a[1]) * 0.62 + nz * 0.04)
            add_outward_quad('panel_patch', p0, p1,
                             base + wall_h * 0.38, base + wall_h * 0.82)
            if position == 0:
                cx = a[0] + (b[0] - a[0]) * 0.82 + nx * 0.16
                cz = a[1] + (b[1] - a[1]) * 0.82 + nz * 0.16
                for side in (-1, 1):
                    sx = cx - ux * side * 0.20
                    sz = cz - uz * side * 0.20
                    add_outward_quad('fence_metal',
                                     (sx - ux * 0.035, sz - uz * 0.035),
                                     (sx + ux * 0.035, sz + uz * 0.035),
                                     base + 0.9, eave + 0.4)
                rung = base + 1.2
                while rung < eave:
                    add_outward_quad('fence_metal',
                                     (cx - ux * 0.24, cz - uz * 0.24),
                                     (cx + ux * 0.24, cz + uz * 0.24),
                                     rung, rung + 0.07)
                    rung += 0.85

    rect = poly.minimum_rotated_rectangle
    if rect.geom_type == 'Polygon':
        corners = list(rect.exterior.coords)[:-1]
        if len(corners) >= 4:
            append_drive_building(
                [round(v, 2) for pair in corners[:4] for v in pair]
                + [round(row_base, 2), round(ridge, 2)], poly)
