# --- Blocks-realism: parametric balconies, AC units and satellite dishes ------
# Every 5+ storey block gets vertical balcony columns on its long facades: one
# style per column (open rail, glazed PVC box, wood-clad, siding-clad), chosen
# by a stable hash so the same flat riser keeps its look floor to floor. AC
# units and satellite dishes sit beside some windows by hash.
BLOCK_BALCONY_SHARE = 0.29
BLOCK_AC_SHARE = 0.05
BLOCK_DISH_SHARE = 0.02
block_balconies = 0
block_acs = 0
block_dishes = 0


def block_face_out(cx, cz, ux, uz, nx, nz, pts):
    """Wall-frame (u along wall, d outward from wall, y) points -> world points."""
    return [(cx + ux * u + nx * d, y, cz + uz * u + nz * d) for u, d, y in pts]


def add_balcony_unit(style, cx, cz, ux, uz, nx, nz, y, half, depth, panel_mat):
    out = facing_faces(ux, uz, nx, nz)
    add_obox('balcony_slab', cx + nx * depth / 2, cz + nz * depth / 2,
             y - 0.12, y, ux, uz, half, depth / 2, 'tb' + out)

    def front(mat, d, y0, y1):
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(-half, d, y0), (half, d, y0), (half, d, y1), (-half, d, y1)]))

    def side(mat, s, d0, d1, y0, y1):
        u = s * half
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(u, d0, y0), (u, d1, y0), (u, d1, y1), (u, d0, y1)]))

    def lid(mat, y_top, d1):
        add_quad_pts(mat, *block_face_out(cx, cz, ux, uz, nx, nz,
                     [(-half, 0.0, y_top), (half, 0.0, y_top),
                      (half, d1, y_top), (-half, d1, y_top)]))

    if style == 'open':
        front('balcony_rail', depth, y + 0.02, y + 1.0)
        for s in (-1, 1):
            side('balcony_rail', s, 0.02, depth, y + 0.02, y + 1.0)
    elif style == 'glazed':
        front(panel_mat, depth, y, y + 0.90)
        for s in (-1, 1):
            side(panel_mat, s, 0.02, depth, y, y + 0.90)
        front('landmark_glass', depth - 0.01, y + 0.92, y + 2.02)
        for s in (-1, 1):
            side('landmark_glass', s, 0.02, depth, y + 0.92, y + 2.02)
        lid('facade_trim', y + 2.04, depth + 0.03)
    else:  # wood / siding clad box
        mat = 'balcony_wood' if style == 'wood' else panel_mat
        front(mat, depth, y, y + 2.02)
        for s in (-1, 1):
            side(mat, s, 0.02, depth, y, y + 2.02)
        lid(mat, y + 2.04, depth + 0.03)


def add_ac_unit(cx, cz, ux, uz, nx, nz, s, y0):
    """Wall air conditioner: white box (bottom + front + sides) and a dark grille."""
    out = facing_faces(ux, uz, nx, nz)
    half, h, depth = 0.31, 0.38, 0.26
    px, pz = cx + ux * s + nx * (depth / 2 + 0.02), cz + uz * s + nz * (depth / 2 + 0.02)
    add_obox('ac_white', px, pz, y0, y0 + h, ux, uz, half, depth / 2, 'b' + out + 'lr')
    add_quad_pts('grille', *block_face_out(cx + ux * s, cz + uz * s, ux, uz, nx, nz,
                 [(-half * 0.55, depth + 0.035, y0 + 0.07),
                  (half * 0.10, depth + 0.035, y0 + 0.07),
                  (half * 0.10, depth + 0.035, y0 + h - 0.07),
                  (-half * 0.55, depth + 0.035, y0 + h - 0.07)]))


def add_dish(cx, cz, ux, uz, nx, nz, s, yc, side):
    """Satellite dish: small white hexagon tilted off the wall toward the sun."""
    cxp, czp = cx + ux * s, cz + uz * s
    nx_d, nz_d = nx + ux * 0.35 * side, nz + uz * 0.35 * side
    nl = math.hypot(nx_d, nz_d) or 1.0
    nx_d, nz_d = nx_d / nl, nz_d / nl
    center = (cxp + nx * 0.10 + nx_d * 0.06, yc, czp + nz * 0.10 + nz_d * 0.06)
    e1x, e1z = -nz_d, nx_d
    e2x, e2y, e2z = -nx_d * 0.25, 1.0, -nz_d * 0.25
    el = math.sqrt(e2x * e2x + e2y * e2y + e2z * e2z)
    e2x, e2y, e2z = e2x / el, e2y / el, e2z / el
    r = 0.30
    pts = []
    for k in range(6):
        ang = 2 * math.pi * k / 6 + 0.3
        ca, sa = math.cos(ang) * r, math.sin(ang) * r
        pts.append((center[0] + e1x * ca + e2x * sa, center[1] + e2y * sa,
                    center[2] + e1z * ca + e2z * sa))
    for k in range(6):
        add_triangle('ac_white', center, pts[k], pts[(k + 1) % 6])


for entry in street_frontage:
    style = entry.get('blockStyle')
    if not style:
        continue
    ring = entry['ring']
    base, eave, floors = entry['base'], entry['eave'], entry['floors']
    seed = int(entry.get('seed') or 0)
    cx, cz = entry['cx'], entry['cz']
    wall_tex = style.get('wallTexture') or ''
    is_panel = wall_tex.startswith('panel_gray')
    win_id = style.get('window') or ('window.triplet' if is_panel else 'window.double')
    wpar = KIT_ITEMS.get(win_id, {}).get('params', {})
    win_w = max(0.5, float(wpar.get('width_m', 1.1)))
    win_h = max(0.4, float(wpar.get('height_m', 1.3)))
    n_edges = len(ring)
    lengths = [math.hypot(ring[(i + 1) % n_edges][0] - ring[i][0],
                          ring[(i + 1) % n_edges][1] - ring[i][1]) for i in range(n_edges)]
    max_len = max(lengths) if lengths else 0.0
    for edge_index in range(n_edges):
        length = lengths[edge_index]
        if length < 8.0 or length < 0.72 * max_len:
            continue
        a, b = ring[edge_index], ring[(edge_index + 1) % n_edges]
        ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        nx, nz = -uz, ux
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if (mx - cx) * nx + (mz - cz) * nz < 0:
            nx, nz = -nx, -nz
        count = 1 if length <= 4.5 else max(1, int(length // 4.0))
        bay_w = length / count
        width = min(win_w, bay_w * 0.7)
        half = min(1.35, bay_w * 0.40)
        depth = 0.95 if floors >= 9 else 1.05
        # Balcony columns: one style per flat riser, chosen by hash.
        for bay in range(count):
            if hash_unit(seed, 1000 + edge_index * 37 + bay * 7) >= BLOCK_BALCONY_SHARE:
                continue
            s_off = ((bay + 0.5) / count - 0.5) * length
            bx, bz = mx + ux * s_off, mz + uz * s_off
            sr = hash_unit(seed, 2000 + edge_index * 41 + bay * 11)
            if is_panel:
                if sr < 0.34:
                    variant = 'glazed'
                    panel_mat = 'facade_trim' if sr < 0.15 else 'siding_beige'
                elif sr < 0.76:
                    variant = 'siding'
                    panel_mat = 'siding_white' if sr < 0.60 else 'siding_beige'
                else:
                    variant, panel_mat = 'open', 'facade_trim'
            else:
                if sr < 0.32:
                    variant, panel_mat = 'open', 'facade_trim'
                elif sr < 0.54:
                    variant = 'glazed'
                    panel_mat = 'facade_trim' if sr < 0.43 else 'siding_white'
                elif sr < 0.80:
                    variant, panel_mat = 'wood', 'balcony_wood'
                else:
                    variant = 'siding'
                    panel_mat = 'siding_white' if sr < 0.90 else 'siding_beige'
            for floor in range(1, floors):
                y = base + 3.0 * floor + 0.15
                if y + 2.05 > eave + 0.05:
                    break
                add_balcony_unit(variant, bx, bz, ux, uz, nx, nz, y, half, depth, panel_mat)
                block_balconies += 1
        # AC units and satellite dishes beside/below some windows.
        for floor in range(1, floors):
            y0 = base + 1.4 + floor * 3.0
            if y0 + win_h > eave - 0.4:
                break
            for bay in range(count):
                salt = edge_index * 613 + bay * 29 + floor * 7
                r = hash_unit(seed, 30000 + salt)
                s_off = ((bay + 0.5) / count - 0.5) * length
                if r < BLOCK_AC_SHARE:
                    side = 1 if hash_unit(seed, 31000 + salt) < 0.5 else -1
                    add_ac_unit(mx + ux * s_off, mz + uz * s_off, ux, uz, nx, nz,
                                side * width * 0.20, y0 - 0.62)
                    block_acs += 1
                elif r < BLOCK_AC_SHARE + BLOCK_DISH_SHARE:
                    side = 1 if hash_unit(seed, 32000 + salt) < 0.5 else -1
                    add_dish(mx + ux * s_off, mz + uz * s_off, ux, uz, nx, nz,
                             side * (width * 0.5 + 0.40), y0 + win_h * 0.55, side)
                    block_dishes += 1
print('block extra balconies', block_balconies, 'ac', block_acs,
      'dishes', block_dishes, flush=True)
