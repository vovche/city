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
    digits = list(number)[:5] if city_site.ONLY_KNOWN_NUMBERS else [int(ch) for ch in number if ch.isdigit()][-4:]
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
SIGN_BEFORE_GATE_M = 12.0   # a road sign this near before the front moves the gate aside
SIGN_FREE_M = 0.6
YARD_MIN = 0.8        # a front fence stands at least this far from the house, metres
yard_obstacles = fence_runs.Obstacles(fence_obstacles.shapes + paved_sidewalks)


def plot_front(plot):
    """The front fence of a plot before anything is drawn: its ends, its gate (vehicle gate and
    wicket, from `gate_a` to `gate_b`), kit type and share of the kit height, both picked by the
    plot hash. The gate moves along the front off a road or a wall, then the whole front moves
    towards the house, off the sidewalk too (`ground`); where the gate fits nowhere, `gated` is
    false and the fence stands without it. None: no room for a front yard."""
    cx, cz = plot['cx'], plot['cz']
    ux, uz = plot['ux'], plot['uz']
    if plot.get('simple'):
        # Along the street, with the vehicle gate in line with the door.
        out = plot.get('front') or (-ux, -uz)
        along, front_half, half_along, gate_mid = (ux, uz), 8.0, 10.0, -1.7
        nearest = HOUSE_W / 2 + YARD_MIN
        hit = nearest_road(cx, cz, max_dist=40) if STREET_FENCE_MIX else None
    else:
        wx, wz = -uz, ux
        half_l, half_w = 10.0, 8.0
        out, front_half, half_along, gate_mid = (ux, uz), half_l, half_w, 0.0
        nearest = HOUSE_L / 2 + YARD_MIN
        hit = nearest_road(cx, cz, max_dist=80)
        if hit is not None:
            _, rec, qx, qz, *_ = hit
            out = max([(ux, uz), (-ux, -uz), (wx, wz), (-wx, -wz)],
                      key=lambda n: (qx - cx) * n[0] + (qz - cz) * n[1])
            is_u = abs(out[0] * ux + out[1] * uz) > 0.5
            front_dot = (qx - cx) * out[0] + (qz - cz) * out[1]
            front_half = min(half_l if is_u else half_w, front_dot - rec['width'] / 2 - 0.8)
            half_along = half_w if is_u else half_l
            nearest = (HOUSE_L if is_u else HOUSE_W) / 2 + YARD_MIN
            if front_half < nearest:
                return None
        along = (out[1], -out[0])

    def at(s, half=None):
        half = front_half if half is None else half
        return (cx + out[0] * half + along[0] * s, cz + out[1] * half + along[1] * s)

    # Every half metre towards the house: the free pieces of the front, and from `a` the start of the
    # gate on them, as near to its own place as it fits.
    most, start = 0.0, None
    for step in range(int((front_half - nearest) / 0.5) + 1):
        half = front_half - 0.5 * step
        ground = yard_obstacles if step else fence_obstacles
        pieces = ground.clear(at(half_along, half), at(-half_along, half))
        middle = at(0.0, half)
        signs = [spot for spot in sign_positions
                 if 0 < (spot[0] - middle[0]) * out[0] + (spot[1] - middle[1]) * out[1] < SIGN_BEFORE_GATE_M
                 and abs((spot[0] - middle[0]) * along[0] + (spot[1] - middle[1]) * along[1]) < half_along + 1]
        # Beside a road sign when there is room for it, else where the fence alone allows.
        for free in ([fence_runs.without(pieces, signs, SIGN_FREE_M)] if signs else []) + [pieces]:
            start = fence_runs.place_opening(free, at(half_along, half), 2 * GATE_HALF + WICKET_W,
                                             half_along - (gate_mid + GATE_HALF + WICKET_W))
            if start is not None:
                break
        length = sum(math.dist(a, b) for a, b in pieces)
        if start is not None or length > most + 0.1:
            most, best = length, (half, ground)
        if start is not None:
            gate_mid = half_along - start - GATE_HALF - WICKET_W
            break
    if not most:
        return None
    front_half, ground = best
    mx, mz = at(0.0)
    front = {'cx': mx, 'cz': mz, 'out': out, 'a': at(half_along), 'b': at(-half_along),
             'ground': ground, 'gated': start is not None,
             'gate_a': at(gate_mid + GATE_HALF + WICKET_W), 'wicket': at(gate_mid + GATE_HALF),
             'gate_mid': at(gate_mid), 'gate_b': at(gate_mid - GATE_HALF),
             'kit': street_fence_type(plot, hit[1] if hit else None) or front_fence_type(plot),
             'height': 0.86 + 0.24 * house_hash(plot['seed'], 31)}
    return front


plot_fronts = [plot_front(plot) for plot in private_plots]
_fronts = [front for front in plot_fronts if front]
shared_corners = fence_runs.share_corners(
    _fronts,
    fence_runs.Obstacles([LineString(rec['pts']) for rec in way_records if len(rec['pts']) >= 2]))
# Neighbours with the same fence go on at one height: the top has no step at their corner.
_changed = True
while _changed:
    _changed = False
    for _i, _j in shared_corners:
        _one, _two = _fronts[_i], _fronts[_j]
        if _one['kit'] is _two['kit'] and _one['height'] != _two['height']:
            _one['height'] = _two['height'] = min(_one['height'], _two['height'])
            _changed = True
for plot, front in zip(private_plots, plot_fronts):
    cx, cz = plot['cx'], plot['cz']
    ux, uz = plot['ux'], plot['uz']
    if front is None or not front['gated']:
        # No gate to carry the number: keep it on the house wall.
        if plot.get('simple') and plot.get('door'):
            nx, nz = plot.get('front') or (-ux, -uz)
            bx, bz = plot['door'][0] - nx * 0.2 + ux * 1.9, plot['door'][1] - nz * 0.2 + uz * 1.9
        else:
            nx, nz = ux, uz
            bx, bz = cx + ux * (HOUSE_L / 2 + 0.15), cz + uz * (HOUSE_L / 2 + 0.15)
        if plot['number']:
            plate_base = terrain_at(bx, bz, heights, cell_x, cell_z)
            add_number_plate(bx, bz, nx, nz, plot['number'], plate_base + 1.45)
    if front is None:
        continue
    panel, post, base_h, gate = front['kit']
    post_half = 0.13 if panel == 'fence_brick' else 0.07
    plinth = FENCE_PLINTH.get(panel, 0.0)
    height = base_h * front['height']
    # WT-134: a wooden picket's post every second span
    _step = (4 if panel == 'fence_wood' else 2) if plot.get('simple') else (2 if panel == 'fence_wood' else 1)
    if not front['gated']:
        fence_segments.extend(add_fence_run(front['ground'], front['a'], front['b'], panel, post, post_half, height,
                                            post_step=_step, plinth=plinth))
        fenced_plots += 1
        continue
    gate_h = 1.82 + 0.10 * house_hash(plot['seed'], 32)
    wicket_h = gate_h - 0.42
    ga, gm, gb, wb = front['gate_b'], front['gate_mid'], front['wicket'], front['gate_a']
    add_fence_post(post, ga[0], ga[1], gate_h + 0.15, 0.15)
    add_fence_post(post, gb[0], gb[1], gate_h + 0.15, 0.15)
    add_fence_post(post, wb[0], wb[1], gate_h + 0.05, 0.12)
    # The fence stops at the gate on both sides. Side and back boundaries stay open yards, which
    # keeps the dense centre tile (5_5) under the low triangle budget.
    for end, gate_end in ((front['a'], wb), (front['b'], ga)):
        fence_segments.extend(add_fence_run(front['ground'], end, gate_end, panel, post, post_half, height,
                                            post_step=_step, plinth=plinth))
    fence_segments.append((ga, wb))
    # A sheet gate has a drawing, and its wicket is of the same sheet with the same drawing.
    sheet = gate in gate_patterns.SHEETS
    drawing = gate_patterns.pattern_of(house_hash(plot['seed'], 33)) if sheet else 0
    add_fence_panel(gate, ga[0], ga[1], gm[0], gm[1], gate_h, pattern=drawing)
    add_fence_panel(gate, gm[0], gm[1], gb[0], gb[1], gate_h, pattern=drawing)
    add_fence_panel(gate if sheet else panel, gb[0], gb[1], wb[0], wb[1], wicket_h, pattern=drawing)
    door = plot.get('door')
    if door and house_hash(plot['seed'], 41) < 0.72:
        add_house_path((gb[0] + wb[0]) / 2, (gb[1] + wb[1]) / 2, door[0], door[1])
    nx, nz = front['out']
    px, pz = ga if plot.get('simple') else gb
    px, pz = px + nx * 0.14, pz + nz * 0.14
    if plot['number']:
        plate_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_number_plate(px, pz, nx, nz, plot['number'], plate_base + 1.45)
    fenced_plots += 1
print('front fences share', len(shared_corners), 'corners', flush=True)
