# --- WT-134: private house types after the operator's references ---------------
# refs/private-house: real photographs of one yard and one lane in Okhtyrka, and generated type
# sheets. Photos show roofs, not wall materials, so no house gets its type from a source: the shares
# below are an ASSUMPTION read off the lane photograph (silicate with red trim and red brick are
# the houses it shows), not a measured fact about any street.
PRIVATE_TYPES = (
    # name, wall, trim, roof, share of a hundred
    ('silicate-trim', 'house_brick_white', 'house_trim_red', 'hip', 45),
    ('red-brick', 'house_brick_red', None, 'hip', 25),
    ('white-blue', 'house_brick_white', 'house_trim_blue', 'gable', 15),
    ('modern-2000s', 'house_brick_white', 'house_trim_red', 'gable', 15),
)
# How much of the reference detail is drawn. Each step costs triangles on every one of ~6 100
# houses and the dense tile (4,7), pure private sector, had 720 triangles left under
# `--budget low`; the room is made by the trims marked WT-134 below (chimney, fence posts, trunks):
#   0  shape and colour only: hip roof, palette;
#   1  + cornice band, window surrounds, gas pipe on the street wall;
#   2  + corner pilasters on the street wall, gabled dormer.
HOUSE_DETAIL = 2
HOUSE_GAS_PIPE = False   # the yellow band along the street wall: drawn, too thin to pay for
# Drawn and measured, off by default: no room in the dense tile (WT-134, "Ціна").
HOUSE_VERANDA = False   # glazed veranda on the yard side
HOUSE_YARD = False      # optional back-yard brick sheds (YARD_SHARE); kept off: tile 3_9 has no tri room under low
RIDGE_MIN_M = 0.5           # a hip ridge shorter than this is not drawn (10 x 8 m houses get a real ridge)
HOUSE_PLINTH_M = 0.55        # concrete plinth under the walls (was 0.25 m)

def private_house_type(seed, wall=None):
    pick = seed % sum(kind[4] for kind in PRIVATE_TYPES)
    for kind in PRIVATE_TYPES:
        pick -= kind[4]
        if pick < 0:
            break
    return {'name': kind[0], 'wall': wall or kind[1], 'trim': kind[2], 'roof': kind[3]}

ROOF_TEXTURES = ('roof_slate_tex', 'roof_metal_red', 'roof_metal_brown', 'roof_metal_green', 'roof_metal_blue')
# Roof tile size in metres (across the eave, up the slope); ribs in the textures follow the slope.
ROOF_TILE_M = {
    'roof_slate_tex': (1.16, 1.0),
    'roof_metal_red': (1.05, 1.05), 'roof_metal_brown': (1.05, 1.05),
    'roof_metal_green': (1.05, 1.05), 'roof_metal_blue': (1.05, 1.05),
}


def house_hash(seed, salt=0):
    """Deterministic hash in 0..1 for the per-house variation (roof colour, props, fences)."""
    x = ((int(seed) & 0xffffffff) ^ (salt * 0x9e3779b1)) & 0xffffffff
    x = (x * 0x85ebca6b) & 0xffffffff
    x ^= x >> 13
    x = (x * 0xc2b2ae35) & 0xffffffff
    x ^= x >> 16
    return (x & 0xffffff) / float(0x1000000)


def roof_finish(seed, roof_mat):
    """(roof plane material, ridge cap material) after the roof palette pick and the building hash.

    Grey slate houses become corrugated asbestos slate, a quarter of them painted metal tile in
    a colour picked by the hash; red / brown / green roofs pick the matching metal tile.
    """
    h = house_hash(seed, 1)
    if roof_mat in ('roof_slate', 'roof_slate_dark', 'roof_gray'):
        if h < 0.28:
            metal = ('roof_metal_red', 'roof_metal_brown', 'roof_metal_green', 'roof_metal_blue')[
                int(house_hash(seed, 2) * 3.999)]
            return metal, 'roof_ridge'
        return 'roof_slate_tex', 'roof_slate_dark'
    if roof_mat == 'roof_red':
        return 'roof_metal_red', 'roof_ridge'
    if roof_mat == 'roof_brown':
        return 'roof_metal_brown', 'roof_ridge'
    if roof_mat == 'roof_green':
        return 'roof_metal_green', 'roof_ridge'
    if roof_mat == 'roof_metal':
        return ('roof_metal_blue' if h < 0.5 else 'roof_metal_brown'), 'roof_ridge'
    if roof_mat in ROOF_TEXTURES:
        return roof_mat, ('roof_slate_dark' if roof_mat == 'roof_slate_tex' else 'roof_ridge')
    if roof_mat.startswith('roof_') and roof_mat != 'roof_flat':
        return 'roof_slate_tex', 'roof_slate_dark'
    return roof_mat, roof_mat


def add_roof_quad(material, e0, e1, r1, r0, ue0, ue1, slope_len):
    """Textured roof plane (metres UV): eave e0->e1, ridge r0->r1 with matching order."""
    if material in ROOF_TILE_M:
        tu, tv = ROOF_TILE_M[material]
        v1 = slope_len / tv
        add_triangle_uv(material, e0, e1, r1, ((ue0 / tu, 0.0), (ue1 / tu, 0.0), (ue1 / tu, v1)))
        add_triangle_uv(material, e0, r1, r0, ((ue0 / tu, 0.0), (ue1 / tu, v1), (ue0 / tu, v1)))
    else:
        add_triangle(material, e0, e1, r1)
        add_triangle(material, e0, r1, r0)


def add_wall_quad(material, x, z, tx, tz, nx, nz, length, y0, y1, offset=0.0, peak=0.0):
    """Vertical quad centred at (x, z), running along (tx, tz), facing (nx, nz)."""
    px, pz = x + nx * offset, z + nz * offset
    ax, az = px - tx * length / 2, pz - tz * length / 2
    bx, bz = px + tx * length / 2, pz + tz * length / 2
    p0, p1, p2, p3 = (ax, y0, az), (bx, y0, bz), (bx, y1, bz), (ax, y1, az)
    if -tz * nx + tx * nz >= 0:
        add_triangle(material, p0, p1, p2)
        add_triangle(material, p0, p2, p3)
    else:
        add_triangle(material, p0, p2, p1)
        add_triangle(material, p0, p3, p2)
    if peak > 0.0:
        # a gable over the quad: the middle of its top edge lifted by `peak`
        top = ((p2[0] + p3[0]) / 2, y1 + peak, (p2[2] + p3[2]) / 2)
        if -tz * nx + tx * nz >= 0:
            add_triangle(material, p3, p2, top)
        else:
            add_triangle(material, p2, p3, top)

def add_cross_box(material, cx, cz, y0, y1, ux, uz, half):
    """WT-134: a chimney as two crossed quads, 4 triangles for the old box's 10. The top of a
    chimney is not in view from the street, so the missing cap does not show. Tree trunks keep
    their boxes on purpose: under budget pressure the tiler thins box props (tree_) to a fifth,
    and flat quads do not thin."""
    wx, wz = -uz, ux
    add_wall_quad(material, cx, cz, ux, uz, wx, wz, 2 * half, y0, y1)
    add_wall_quad(material, cx, cz, wx, wz, ux, uz, 2 * half, y0, y1)

def add_chimney(cx, cz, y0, y1, ux, uz, half=0.4):
    """Brick chimney: crossed quads (4 tris); the concrete cap is omitted to save dense-tile tris."""
    add_cross_box('chimney_brick', cx, cz, y0, y1, ux, uz, half)


def add_roof_props(cx, cz, ux, uz, hl, hw, y_eave, y_ridge, seed, side=None):
    """A satellite dish or TV antenna on the roof of about a fifth of the houses, by hash."""
    h = house_hash(seed, 7)
    if h > 0.14:
        return
    wx, wz = -uz, ux
    if side and side[0] * wx + side[1] * wz < 0:
        wx, wz = -wx, -wz
    rise = y_ridge - y_eave
    along = (house_hash(seed, 8) - 0.5) * 0.7 * hl
    b = 0.40 * hw
    y = y_eave + rise * (1.0 - b / hw)
    px = cx + ux * along + wx * b
    pz = cz + uz * along + wz * b
    if h < 0.13:
        # satellite dish: tilted disc quad 0.55 m across, on a short mast
        cxx, cyy, czz = px + wx * 0.26, y + 0.48, pz + wz * 0.26
        rx, rz = ux * 0.27, uz * 0.27
        ux2, uz2 = wx * 0.20, wz * 0.20
        q0 = (cxx - rx - ux2, cyy - 0.27, czz - rz - uz2)
        q1 = (cxx + rx - ux2, cyy - 0.27, czz + rz - uz2)
        q2 = (cxx + rx + ux2, cyy + 0.27, czz + rz + uz2)
        q3 = (cxx - rx + ux2, cyy + 0.27, czz - rz + uz2)
        add_triangle('metal_antenna', q0, q1, q2)
        add_triangle('metal_antenna', q0, q2, q3)
        add_wall_quad('metal_antenna', px + wx * 0.26, pz + wz * 0.26, ux, uz, wx, wz, 0.04, y, y + 0.52)
    else:
        # TV antenna: mast (two crossed quads) and a horizontal boom
        add_wall_quad('metal_antenna', px, pz, ux, uz, wx, wz, 0.04, y, y + 1.7)
        add_wall_quad('metal_antenna', px, pz, wx, wz, ux, uz, 0.04, y + 0.55, y + 1.65)
        bx0, bz0 = px - ux * 0.68, pz - uz * 0.68
        bx1, bz1 = px + ux * 0.68, pz + uz * 0.68
        b0 = (bx0 - wx * 0.03, y + 1.45, bz0 - wz * 0.03)
        b1 = (bx1 - wx * 0.03, y + 1.45, bz1 - wz * 0.03)
        b2 = (bx1 + wx * 0.03, y + 1.45, bz1 + wz * 0.03)
        b3 = (bx0 + wx * 0.03, y + 1.45, bz0 + wz * 0.03)
        add_triangle('metal_antenna', b0, b1, b2)
        add_triangle('metal_antenna', b0, b2, b3)


def add_house_path(x1, z1, x2, z2, width=0.85):
    """Gravel path quad from the wicket to the house door, laid just above the terrain."""
    dx, dz = x2 - x1, z2 - z1
    length = math.hypot(dx, dz) or 1.0
    tx, tz = dx / length, dz / length
    half = width / 2
    def pt(x, z, side):
        px, pz = x - tz * side * half, z + tx * side * half
        return (px, terrain_at(px, pz, heights, cell_x, cell_z) + 0.09, pz)
    a0, a1 = pt(x1, z1, -1), pt(x1, z1, 1)
    b0, b1 = pt(x2, z2, -1), pt(x2, z2, 1)
    add_triangle('house_path', a0, a1, b1)
    add_triangle('house_path', a0, b1, b0)


def add_hip_roof(material, cx, cz, ux, uz, hl, hw, y_eave, y_ridge):
    """Hip roof over a box of half sizes hl (along u) and hw (along w); the ridge runs along the
    longer side and is |hl - hw| long. Returns the half ridge length. UVs in metres when textured."""
    if hw > hl:
        ux, uz, hl, hw = -uz, ux, hw, hl
    wx, wz = -uz, ux
    r = hl - hw
    if r < RIDGE_MIN_M:
        # WT-134: a 10 x 8 m house gets a ridge just long enough to cost two more triangles
        # everywhere, far tiles included; below this it is a pyramid.
        r = 0.0
    rise = y_ridge - y_eave
    tile = ROOF_TILE_M.get(material)
    slope = math.hypot(hw, rise)

    def p(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)

    def uv(a, b, t):
        if tile is None:
            return None
        return (a / tile[0], t * slope / tile[1])

    def end_uv(b, t):
        if tile is None:
            return None
        return (b / tile[0], t * slope / tile[1])

    def tri(p0, p1, p2, uv0, uv1, uv2):
        if uv0 is not None:
            add_triangle_uv(material, p0, p1, p2, (uv0, uv1, uv2))
        else:
            add_triangle(material, p0, p1, p2)

    e0, e1 = p(-hl, -hw, y_eave), p(hl, -hw, y_eave)
    r0, r1 = p(-r, 0.0, y_ridge), p(r, 0.0, y_ridge)
    tri(e0, e1, r1, uv(-hl, -hw, 0.0), uv(hl, -hw, 0.0), uv(r, 0.0, 1.0))
    tri(e0, r1, r0, uv(-hl, -hw, 0.0), uv(r, 0.0, 1.0), uv(-r, 0.0, 1.0))
    e0, e1 = p(hl, hw, y_eave), p(-hl, hw, y_eave)
    tri(e0, e1, r0, uv(hl, hw, 0.0), uv(-hl, hw, 0.0), uv(-r, 0.0, 1.0))
    tri(e0, r0, r1, uv(hl, hw, 0.0), uv(-r, 0.0, 1.0), uv(r, 0.0, 1.0))
    if r == 0:
        eslope = math.hypot(hl, rise)
        def euv(b, t):
            return None if tile is None else (b / tile[0], t * eslope / tile[1])
        a, b = p(hl, hw, y_eave), p(hl, -hw, y_eave)
        top = p(0, 0, y_ridge)
        tri(a, b, top, euv(hw, 0.0), euv(-hw, 0.0), euv(0.0, 1.0))
        c, d = p(-hl, -hw, y_eave), p(-hl, hw, y_eave)
        tri(c, d, top, euv(-hw, 0.0), euv(hw, 0.0), euv(0.0, 1.0))
    else:
        a, b = p(hl, hw, y_eave), p(hl, -hw, y_eave)
        tri(a, b, r1, end_uv(hw, 0.0), end_uv(-hw, 0.0), end_uv(0.0, 1.0))
        c, d = p(-hl, -hw, y_eave), p(-hl, hw, y_eave)
        tri(c, d, r0, end_uv(-hw, 0.0), end_uv(hw, 0.0), end_uv(0.0, 1.0))
    return r


def add_house_trim(trim, cx, cz, ux, uz, hl, hw, y0, y1, detail=None, front=None):
    """Decoration of a box house after the references, on what the street sees (WT-134: every quad
    is ~6 100 triangles city-wide): the cornice band on both long walls, and at detail 2 a pilaster
    on the street wall at each corner. `front` is (nx, nz) of the street wall; without it the
    pilasters are drawn on both ends of the +w wall."""
    detail = HOUSE_DETAIL if detail is None else detail
    if not trim or detail < 1:
        return
    fx, fz = front if front else (-uz, ux)
    wx, wz = -uz, ux
    for side in (-1, 1):
        add_wall_quad(trim, cx + wx * side * hw, cz + wz * side * hw, ux, uz, wx * side, wz * side,
                      2 * hl + 0.08, y1 - 0.45, y1 + 0.02, 0.03)
    if detail >= 2:
        ends = (-1, 1) if front else (1,)
        along = (wx, wz) if front else (ux, uz)
        for end in ends:
            off = end * (hl - 0.27) if front else end * (hw - 0.27)
            add_wall_quad(trim, cx + ux * off + fx * hw, cz + uz * off + fz * hw, along[0], along[1],
                          fx, fz, 0.54, y0 - 0.02, y1 + 0.02, 0.035)

def add_house_dormer(cx, cz, ux, uz, nx, nz, hw, y_eave, y_ridge, width=2.2):
    """Gabled dormer on the roof slope facing (nx, nz); `hw` is that slope's half width."""
    tx, tz = -nz, nx
    rise = y_ridge - y_eave
    s1 = hw * 0.55                                  # front face, metres in from the ridge line
    yb = y_eave + rise * (1.0 - s1 / hw)            # the main slope under the front face
    yd = min(yb + 0.9, y_ridge - 0.05)              # dormer eave
    apex = yd + 0.7
    fx, fz = cx + nx * s1, cz + nz * s1
    add_wall_quad('house_timber', fx, fz, tx, tz, nx, nz, width, yb - 0.2, yd)
    a = (fx - tx * width / 2, yd, fz - tz * width / 2)
    b = (fx + tx * width / 2, yd, fz + tz * width / 2)
    top = (fx, apex, fz)
    if -tz * nx + tx * nz >= 0:
        add_triangle('house_timber', a, b, top)
    else:
        add_triangle('house_timber', b, a, top)
    add_wall_quad('window_glass', fx, fz, tx, tz, nx, nz, 0.5, yd + 0.1, apex - 0.2, 0.03)
    ridge_back = (cx, y_ridge, cz)
    for side in (-1, 1):
        ex, ez = fx + tx * side * width / 2, fz + tz * side * width / 2
        # the eave runs back level until it meets the main slope
        back = (yd - yb) * hw / rise
        bx, bz = ex - nx * back, ez - nz * back
        eave_front = (ex, yd, ez)
        eave_back = (bx, yd, bz)
        if side > 0:
            add_triangle('house_trim_roof', eave_front, eave_back, ridge_back)
            add_triangle('house_trim_roof', eave_front, ridge_back, top)
            add_triangle('house_timber', (ex, yb - 0.2, ez), eave_front, eave_back)
        else:
            add_triangle('house_trim_roof', eave_back, eave_front, ridge_back)
            add_triangle('house_trim_roof', ridge_back, eave_front, top)
            add_triangle('house_timber', eave_front, (ex, yb - 0.2, ez), eave_back)
