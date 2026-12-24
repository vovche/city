def add_digit_quad(x, z, nx, nz, digit, size, y):
    cell = f'digit{digit}'
    u0, u1, v0, v1 = _sign_box(cell)
    rx, rz = nz, -nx
    width = size * 0.55
    half_w = width / 2
    half_h = size / 2
    bl = (x - rx * half_w, y - half_h, z - rz * half_w)
    br = (x + rx * half_w, y - half_h, z + rz * half_w)
    tr = (x + rx * half_w, y + half_h, z + rz * half_w)
    tl = (x - rx * half_w, y + half_h, z - rz * half_w)
    add_triangle('sign_face', bl, br, tr)
    add_triangle('sign_face', bl, tr, tl)
    sign_face_uvs.extend([
        [(u0, v0), (u1, v0), (u1, v1)],
        [(u0, v0), (u1, v1), (u0, v1)],
    ])

def add_number_plate(x, z, nx, nz, number, y):
    rx, rz = nz, -nx
    # Four times the old plate: 2.24 m wide, 0.76 m high, so numbers read from the street.
    add_obox('plate_blue', x, z, y - 0.38, y + 0.38, rx, rz, 1.12, 0.035, '+')  # w = (nx, nz)
    digits = [int(ch) for ch in number if ch.isdigit()][-4:]
    if not digits:
        digits = [1]
    size = 0.64
    step = size * 0.72
    start = -(len(digits) - 1) * step / 2
    for index, digit in enumerate(digits):
        px = x + rx * (start + index * step) + nx * 0.05
        pz = z + rz * (start + index * step) + nz * 0.05
        add_digit_quad(px, pz, nx, nz, digit, size, y)

fenced_plots = 0
detailed_plots = [plot for plot in private_plots if not plot.get('simple')]
fence_segments = []
GATE_HALF = 1.45      # half width of the vehicle gate opening, metres
WICKET_W = 0.95       # pedestrian wicket beside the gate
for plot in private_plots:
    cx, cz = plot['cx'], plot['cz']
    ux, uz = plot['ux'], plot['uz']
    if plot.get('simple'):
        # Front fence along the street, with a vehicle gate in line with the door and a wicket
        # beside it, the kit type and height picked by the plot hash.
        fxd, fzd = plot.get('front') or (-ux, -uz)
        _hit = nearest_road(cx, cz, max_dist=40) if STREET_FENCE_MIX else None
        fence_type = street_fence_type(plot, _hit[1] if _hit else None) or front_fence_type(plot)
        panel, post, base_h, gate = fence_type
        post_half = 0.13 if panel == 'fence_brick' else 0.07
        plinth = FENCE_PLINTH.get(panel, 0.0)
        height = base_h * (0.86 + 0.24 * house_hash(plot['seed'], 31))
        gate_h = 1.82 + 0.10 * house_hash(plot['seed'], 32)
        wicket_h = gate_h - 0.42
        half_along = 10.0
        fence_d = 8.0
        fa = (cx + fxd * fence_d + ux * half_along, cz + fzd * fence_d + uz * half_along)
        fb = (cx + fxd * fence_d - ux * half_along, cz + fzd * fence_d - uz * half_along)
        gate_c = (cx + fxd * fence_d - ux * 1.7, cz + fzd * fence_d - uz * 1.7)
        ga = (gate_c[0] - ux * GATE_HALF, gate_c[1] - uz * GATE_HALF)
        gb = (gate_c[0] + ux * GATE_HALF, gate_c[1] + uz * GATE_HALF)
        wb = (gb[0] + ux * WICKET_W, gb[1] + uz * WICKET_W)
        _step = 4 if panel == 'fence_wood' else 2     # WT-134: a wooden picket's post every second span
        add_fence_post(post, ga[0], ga[1], gate_h + 0.15, 0.15)
        add_fence_post(post, gb[0], gb[1], gate_h + 0.15, 0.15)
        add_fence_post(post, wb[0], wb[1], gate_h + 0.05, 0.12)
        add_fence_side(fa[0], fa[1], ga[0], ga[1], panel, post, post_half, height, post_step=_step,
                       plinth=plinth)
        add_fence_side(wb[0], wb[1], fb[0], fb[1], panel, post, post_half, height, post_step=_step,
                       plinth=plinth)
        add_fence_panel(gate, ga[0], ga[1], gate_c[0], gate_c[1], gate_h)
        add_fence_panel(gate, gate_c[0], gate_c[1], gb[0], gb[1], gate_h)
        add_fence_panel(panel, gb[0], gb[1], wb[0], wb[1], wicket_h)
        # Infill plots keep the street front and gate; side/back boundaries are open yards,
        # which keeps the dense centre tile (5_5) under the low triangle budget. Detailed OSM
        # plots still draw their shared side boundaries below.
        door = plot.get('door')
        if door and house_hash(plot['seed'], 41) < 0.72:
            add_house_path((gb[0] + wb[0]) / 2, (gb[1] + wb[1]) / 2, door[0], door[1])
        plate_base = terrain_at(ga[0] + fxd * 0.14, ga[1] + fzd * 0.14, heights, cell_x, cell_z)
        add_number_plate(ga[0] + fxd * 0.14, ga[1] + fzd * 0.14, fxd, fzd, plot['number'], plate_base + 1.45)
        fence_segments.extend([(fa, fb), (fa, ga), (gb, fb)])
        fenced_plots += 1
        continue
    wx, wz = -uz, ux
    half_l, half_w = 10.0, 8.0
    hit = nearest_road(cx, cz, max_dist=80)
    if hit is not None:
        _, rec, qx, qz, dx, dz, _ = hit
        road_width = rec['width']
        normals = [(ux, uz), (-ux, -uz), (wx, wz), (-wx, -wz)]
        front = max(normals, key=lambda n: (qx - cx) * n[0] + (qz - cz) * n[1])
        front_dot = (qx - cx) * front[0] + (qz - cz) * front[1]
        along = (front[1], -front[0])
        is_u = abs(front[0] * ux + front[1] * uz) > 0.5
        half_axis = half_l if is_u else half_w
        house_half = 5.0 if is_u else 4.0
        front_half = min(half_axis, front_dot - road_width / 2 - 0.8)
        if front_half < house_half + 0.8:
            # Too tight for a front yard: keep the number on the house wall.
            bx = cx + ux * (HOUSE_L / 2 + 0.15)
            bz = cz + uz * (HOUSE_L / 2 + 0.15)
            plate_base = terrain_at(bx, bz, heights, cell_x, cell_z)
            add_number_plate(bx, bz, ux, uz, plot['number'], plate_base + 1.45)
            continue
        half_along = half_w if is_u else half_l
        half_back = half_l if is_u else half_w
    else:
        front = (ux, uz)
        along = (uz, -ux)
        front_half = half_l
        half_along = half_w
        half_back = half_l
    fa = (cx + front[0] * front_half + along[0] * half_along, cz + front[1] * front_half + along[1] * half_along)
    fb = (cx + front[0] * front_half - along[0] * half_along, cz + front[1] * front_half - along[1] * half_along)
    ba = (cx - front[0] * half_back + along[0] * half_along, cz - front[1] * half_back + along[1] * half_along)
    bb = (cx - front[0] * half_back - along[0] * half_along, cz - front[1] * half_back - along[1] * half_along)
    fence_segments.extend([(fa, fb), (ba, bb), (fa, ba), (fb, bb)])
    fence_type = street_fence_type(plot, hit[1] if hit else None) or front_fence_type(plot)
    panel, post, base_h, gate = fence_type
    post_half = 0.13 if panel == 'fence_brick' else 0.07
    plinth = FENCE_PLINTH.get(panel, 0.0)
    height = base_h * (0.86 + 0.24 * house_hash(plot['seed'], 31))
    gate_h = 1.82 + 0.10 * house_hash(plot['seed'], 32)
    wicket_h = gate_h - 0.42
    fmx = (fa[0] + fb[0]) / 2
    fmz = (fa[1] + fb[1]) / 2
    gate_half = GATE_HALF
    gax, gaz = fmx - along[0] * gate_half, fmz - along[1] * gate_half
    gbx, gbz = fmx + along[0] * gate_half, fmz + along[1] * gate_half
    wax, waz = gbx + along[0] * WICKET_W, gbz + along[1] * WICKET_W
    _step = 2 if panel == 'fence_wood' else 1     # WT-134: a wooden picket's post every second span
    add_fence_post(post, gax, gaz, gate_h + 0.15, 0.15)
    add_fence_post(post, gbx, gbz, gate_h + 0.15, 0.15)
    add_fence_post(post, wax, waz, gate_h + 0.05, 0.12)
    add_fence_side(fa[0], fa[1], gax, gaz, panel, post, post_half, height, post_step=_step, plinth=plinth)
    add_fence_side(wax, waz, fb[0], fb[1], panel, post, post_half, height, post_step=_step, plinth=plinth)
    # Detailed plots keep the street front and gate; side/back boundaries stay open yards
    # so the dense centre tile fits the low triangle budget.
    add_fence_panel(gate, gax, gaz, fmx, fmz, gate_h)
    add_fence_panel(gate, fmx, fmz, gbx, gbz, gate_h)
    add_fence_panel(panel, gbx, gbz, wax, waz, wicket_h)
    door = plot.get('door')
    if door and house_hash(plot['seed'], 41) < 0.72:
        add_house_path((gbx + wax) / 2, (gbz + waz) / 2, door[0], door[1])
    px = gbx + front[0] * 0.14
    pz = gbz + front[1] * 0.14
    plate_base = terrain_at(px, pz, heights, cell_x, cell_z)
    add_number_plate(px, pz, front[0], front[1], plot['number'], plate_base + 1.45)
    fenced_plots += 1
