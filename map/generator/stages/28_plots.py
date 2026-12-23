# --- private plots: fences, gates and house numbers --------------------------
FENCE_TYPES = [
    ('fence_wood', 'fence_wood_dark', 1.3, 'gate_wood'),
    ('fence_metal', 'fence_metal', 1.9, 'gate_metal'),
    ('fence_mesh', 'fence_green', 1.5, 'gate_green'),
    ('fence_brick', 'fence_brick', 1.3, 'gate_wood'),
    ('fence_concrete', 'fence_concrete', 1.8, 'gate_metal'),
    # WT-134, after refs/private-house: a green metal picket fence on a low concrete plinth with
    # solid green sheet gates (the photographed yard), a green corrugated sheet fence (the
    # neighbour in the same photo and the lane), both in the operator's "painted fence" green.
    ('fence_green', 'fence_green', 1.5, 'gate_green'),
    ('fence_sheet', 'fence_sheet', 1.9, 'gate_green'),
    # Painted blue boards: the third paint colour of the lane fences, by plot hash.
    ('fence_blue', 'fence_blue', 1.4, 'gate_green'),
]

# Street front: capital fence; between neighbours: a cheaper shared one.
# WT-134: the street-front mix after the references (green picket, sheet, wooden picket, mesh on
# a green frame; brick and concrete columns are the rare rest). ASSUMPTION: the shares are read off
# two photographs of one lane; the generator has no per-street source for them.
FRONT_FENCE_MIX = (
    ('fence_green', 24), ('fence_blue', 10), ('fence_wood', 19), ('fence_sheet', 20),
    ('fence_mesh', 16), ('fence_brick', 6), ('fence_concrete', 5),
)
FRONT_FENCES = [next(fence for fence in FENCE_TYPES if fence[0] == name) for name, _ in FRONT_FENCE_MIX]
CAPITAL_FENCES = FRONT_FENCES
# Concrete footing under the pickets and the mesh, metres; sheet fences stand on the ground.
# WT-134: a post inside a run of opaque sheeting or concrete shows nothing; the gate pillars stay.
OPAQUE_FENCES = {'fence_sheet', 'fence_concrete', 'fence_brick'}
FENCE_PLINTH = {'fence_green': 0.3}   # concrete footing only under the green picket fence
SIMPLE_FENCE = FENCE_TYPES[0]

# Fence atlas strips (house_textures.py: 512 x 640, 5 strips of 128 px: boards, sheet, mesh,
# brick, concrete). Panels and posts of these materials are drawn with the atlas UVs; the flat
# materials of the same names stay for the non-plot fences, sports grounds and building trim.
# Strip index in fence-atlas.png (house_textures.FENCE_STRIP_ORDER) and the u tile length in
# metres. Every fence and gate is one material `fence_tex`: the strip rides in the v range, so a
# tile draws the whole fence kit in one primitive.
FENCE_STRIPS = {
    'fence_green': (0, 1.2), 'fence_blue': (1, 1.2), 'fence_wood': (2, 1.2), 'fence_wood_dark': (3, 1.2),
    'fence_sheet': (4, 1.2), 'gate_green': (4, 1.2), 'gate_metal': (5, 1.2),
    'fence_mesh': (6, 0.9), 'fence_brick': (7, 1.5), 'fence_concrete': (8, 1.6),
    'gate_wood': (3, 1.2),
}
FENCE_TEX = 'fence_tex'
FENCE_PANEL_TEX = {name: FENCE_TEX for name in FENCE_STRIPS}
FENCE_POST_TEX = {name: FENCE_TEX for name in (
    'fence_green', 'fence_blue', 'fence_wood', 'fence_wood_dark', 'fence_brick', 'fence_sheet',
    'fence_concrete', 'gate_green', 'gate_wood', 'gate_metal')}
FENCE_STRIP_PX = 128
FENCE_ATLAS_H = 1152


def fence_strip_v(material):
    strip = FENCE_STRIPS[material][0]
    hi = 1.0 - strip * FENCE_STRIP_PX / FENCE_ATLAS_H
    lo = 1.0 - (strip + 1) * FENCE_STRIP_PX / FENCE_ATLAS_H
    pad = 2.0 / FENCE_ATLAS_H
    return lo + pad, hi - pad


def pick_fence_from_mix(pick, mix):
    total = sum(weight for _, weight in mix)
    pick %= total
    for name, weight in mix:
        pick -= weight
        if pick < 0:
            return next(fence for fence in FENCE_TYPES if fence[0] == name)
    return FENCE_TYPES[0]


def front_fence_type(plot):
    return pick_fence_from_mix(plot['seed'], FRONT_FENCE_MIX)


# WT-106: street-front fence of a plot facing an overridden street: deterministic weighted pick.
def street_fence_type(plot, rec):
    mix = [(panel, max(1, round(weight * 1000))) for panel, weight in STREET_FENCE_MIX.get(rec['id'], ())] \
        if rec is not None else []
    if not mix:
        return None
    pick = int(hashlib.sha256(f"{plot['cx']:.1f}:{plot['cz']:.1f}:{rec['id']}".encode()).hexdigest(), 16)
    pick %= sum(weight for _, weight in mix)
    for panel, weight in mix:
        pick -= weight
        if pick < 0:
            return next(fence for fence in FENCE_TYPES if fence[0] == panel)
    return FENCE_TYPES[0]
shared_fence_keys = set()

def fence_key(a, b):
    cell = 0.75
    pa = (round(a[0] / cell), round(a[1] / cell))
    pb = (round(b[0] / cell), round(b[1] / cell))
    return tuple(sorted((pa, pb)))

def add_shared_side(x1, z1, x2, z2, panel, post, post_half, height):
    key = fence_key((x1, z1), (x2, z2))
    if key in shared_fence_keys:
        return
    shared_fence_keys.add(key)
    add_fence_side(x1, z1, x2, z2, panel, post, post_half, height, post_step=3)

def add_shared_boundary(x1, z1, x2, z2):
    """Side or back boundary between plots: the fence kit (texture, posts, a hash-picked type
    and height), one panel per side split only where the ground bows, so neighbours share it."""
    key = fence_key((x1, z1), (x2, z2))
    if key in shared_fence_keys:
        return
    shared_fence_keys.add(key)
    pick = int(hashlib.sha256(f'{x1:.1f}:{z1:.1f}:{x2:.1f}:{z2:.1f}'.encode()).hexdigest()[:8], 16)
    panel, post, base_h, _gate = pick_fence_from_mix(pick, FRONT_FENCE_MIX)
    post_half = 0.11 if panel == 'fence_brick' else 0.065
    plinth = 0.0   # side/back panels stand on the ground; the front fence keeps its footing
    height = base_h * (0.84 + 0.22 * house_hash(pick, 3))
    length = math.hypot(x2 - x1, z2 - z1)
    if length < 0.7:
        return
    mx, mz = (x1 + x2) / 2, (z1 + z2) / 2
    chord = (terrain_at(x1, z1, heights, cell_x, cell_z) + terrain_at(x2, z2, heights, cell_x, cell_z)) / 2
    if length > 6.0 and abs(terrain_at(mx, mz, heights, cell_x, cell_z) - chord) > 0.35:
        add_fence_panel(panel, x1, z1, mx, mz, height, plinth)
        add_fence_panel(panel, mx, mz, x2, z2, height, plinth)
        add_fence_post(post, mx, mz, height + 0.08, post_half)
    else:
        add_fence_panel(panel, x1, z1, x2, z2, height, plinth)
    # No corner posts here: the front fence posts stand at the street corners, and the back
    # panels meet on the plot line without one (keeps the dense tile under the tri budget).

def add_fence_panel(material, x1, z1, x2, z2, height, plinth=0.0):
    y1 = terrain_at(x1, z1, heights, cell_x, cell_z) + 0.04
    y2 = terrain_at(x2, z2, heights, cell_x, cell_z) + 0.04
    if plinth:
        # WT-134: a concrete footing; the panel starts on top of it.
        add_triangle('fence_plinth', (x1, y1 - 0.3, z1), (x2, y2 - 0.3, z2), (x2, y2 + plinth, z2))
        add_triangle('fence_plinth', (x1, y1 - 0.3, z1), (x2, y2 + plinth, z2), (x1, y1 + plinth, z1))
    tex = FENCE_PANEL_TEX.get(material)
    if tex:
        strip, tile_u = FENCE_STRIPS[material]
        v0, v1 = fence_strip_v(material)
        length = math.hypot(x2 - x1, z2 - z1)
        u1 = length / tile_u
        p0 = (x1, y1 + plinth, z1)
        p1 = (x2, y2 + plinth, z2)
        p2 = (x2, y2 + height, z2)
        p3 = (x1, y1 + height, z1)
        add_triangle_uv(tex, p0, p1, p2, ((0.0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, p0, p2, p3, ((0.0, v0), (u1, v1), (0.0, v1)))
    else:
        add_triangle(material, (x1, y1 + plinth, z1), (x2, y2 + plinth, z2), (x2, y2 + height, z2))
        add_triangle(material, (x1, y1 + plinth, z1), (x2, y2 + height, z2), (x1, y1 + height, z1))

placed_fence_posts = set()


def add_fence_post(material, x, z, height, half=0.07):
    # WT-73: a corner shared by two sides, or a side end next to a gate, gets one post.
    key = (round(x / 0.25), round(z / 0.25))   # one post per corner, whichever fence claims it
    if key in placed_fence_posts:
        return
    placed_fence_posts.add(key)
    y = terrain_at(x, z, heights, cell_x, cell_z) + 0.05
    tex = FENCE_POST_TEX.get(material)
    if tex:
        strip, tile_u = FENCE_STRIPS[material]
        v0, v1 = fence_strip_v(material)
        u0 = 0.02 if strip == 0 else 0.0
        u1 = u0 + max(0.05, 2 * half) / tile_u
        add_triangle_uv(tex, (x - half, y, z), (x + half, y, z), (x + half, y + height, z),
                        ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, (x - half, y, z), (x + half, y + height, z), (x - half, y + height, z),
                        ((u0, v0), (u1, v1), (u0, v1)))
        add_triangle_uv(tex, (x, y, z - half), (x, y, z + half), (x, y + height, z + half),
                        ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv(tex, (x, y, z - half), (x, y + height, z + half), (x, y + height, z - half),
                        ((u0, v0), (u1, v1), (u0, v1)))
    else:
        add_triangle(material, (x - half, y, z), (x + half, y, z), (x + half, y + height, z))
        add_triangle(material, (x - half, y, z), (x + half, y + height, z), (x - half, y + height, z))
        add_triangle(material, (x, y, z - half), (x, y, z + half), (x, y + height, z + half))
        add_triangle(material, (x, y, z - half), (x, y + height, z + half), (x, y + height, z - half))

FENCE_SPAN = 8.5        # WT-73: panel length; longer spans keep dense near tiles under the low budget
FENCE_FLAT_TOL = 0.12   # a span splits in two where the ground bows more than this


def add_fence_side(x1, z1, x2, z2, panel_material, post_material, post_half, height, post_step=1,
                  plinth=None):
    plinth = plinth or 0.0
    """Fence run: one flat panel per ~5 m span, a post at span starts and at the end.

    `post_step` keeps its old meaning in 2.6 m units, so a sparse shared fence stays
    sparse. A span whose ground deviates from the straight chord by more than
    FENCE_FLAT_TOL is cut into two panels so the fence still hugs the slope.
    """
    length = math.hypot(x2 - x1, z2 - z1)
    if length < 0.7:
        return
    count = max(1, int(math.ceil(length / FENCE_SPAN)))
    post_every = 2 if post_step <= 2 else int(math.ceil(post_step / 2.0))
    for i in range(count):
        t0 = i / count
        t1 = (i + 1) / count
        ax = x1 + (x2 - x1) * t0
        az = z1 + (z2 - z1) * t0
        bx = x1 + (x2 - x1) * t1
        bz = z1 + (z2 - z1) * t1
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        chord = (terrain_at(ax, az, heights, cell_x, cell_z) + terrain_at(bx, bz, heights, cell_x, cell_z)) / 2
        if abs(terrain_at(mx, mz, heights, cell_x, cell_z) - chord) > FENCE_FLAT_TOL and length / count > 2.6:
            add_fence_panel(panel_material, ax, az, mx, mz, height, plinth)
            add_fence_panel(panel_material, mx, mz, bx, bz, height, plinth)
        else:
            add_fence_panel(panel_material, ax, az, bx, bz, height, plinth)
        if i % post_every == 0 and panel_material not in OPAQUE_FENCES:
            add_fence_post(post_material, ax, az, height + 0.08, post_half)
    if panel_material not in OPAQUE_FENCES:
        add_fence_post(post_material, x2, z2, height + 0.08, post_half)


# WT-112: fences drawn in the editor session (map/edits.md); same panels and posts as the plots.
for _fence in edit_fences:
    _panel, _post, _height, _gate = EDIT_FENCES[_fence['type']]
    _half = EDIT_FENCE_POSTS.get(_panel, 0.07)
    _pts = _fence['pts']
    for _a, _b in zip(_pts, _pts[1:]):
        add_fence_side(_a[0], _a[1], _b[0], _b[1], _panel, _post, _half, _fence['height'], post_step=2)

def crossing_ground(x, z):
    return terrain_at(x, z, heights, cell_x, cell_z)


def add_crossing_deck(road, rail_samples, cx, cz, dx, dz, half_width, motor):
    # Use the same chord and interpolated height as the exported rail heads.
    chord = min(zip(rail_samples, rail_samples[1:]),
                key=lambda pair: LineString(pair).distance(Point(cx, cz)))
    a, b = chord
    length = a.distance(b)
    ux, uz = (b.x - a.x) / length, (b.y - a.y) / length
    rx, rz = -uz, ux
    along = dx * rx + dz * rz
    if abs(along) < 0.25:
        return None
    first_y, last_y = crossing_ground(a.x, a.y), crossing_ground(b.x, b.y)
    road_lift = ROAD_LIFT.get(road['kind'], 0.10)

    def vertex(offset, side, ramp=False):
        distance = (offset - side * (-dz * rx + dx * rz)) / along
        x = cx + dx * distance - dz * side
        z = cz + dz * distance + dx * side
        t = ((x - a.x) * ux + (z - a.y) * uz) / length
        y = first_y + t * (last_y - first_y) + 0.30
        return x, crossing_ground(x, z) + road_lift + 0.035 if ramp else y, z

    crossing_deck_footprints.append(Polygon([
        vertex(offset, side)[::2]
        for offset, side in ((-2.35, -half_width), (-2.35, half_width),
                             (2.35, half_width), (2.35, -half_width))
    ]))
    # Clearance for the rail heads and flangeways also prevents quantized coplanar faces.
    for start, end, material in ((-2.35, -1.05, 'road_concrete'), (-1.05, -0.87, 'road_concrete'),
                                 (-0.65, -0.012, 'road_concrete'), (0.012, 0.65, 'road_concrete'),
                                 (0.87, 1.05, 'road_concrete'), (1.05, 2.35, 'road_concrete')):
        p = vertex(start, -half_width, abs(start) > 2)
        q = vertex(start, half_width, abs(start) > 2)
        r = vertex(end, half_width, abs(end) > 2)
        s = vertex(end, -half_width, abs(end) > 2)
        add_oriented(material, p, q, r)
        add_oriented(material, p, r, s)
    if motor:
        profile = [half_width - 0.60]
        for offset in (-2.35, -1.05, 1.05, 2.35):
            x, y, z = vertex(offset, 0, abs(offset) > 2)
            profile.extend(round(v, 3) for v in (x, z, y))
        drive_bridges.append(profile)
    return cx, cz, abs(1.05 / along)


def add_crossing_signal(x, z, nx, nz, multi):
    base = crossing_ground(x, z)
    add_box('traffic_pole', x, base - 0.08, z, 0.14, 3.83, 0.14)
    add_box('traffic_body', x, base + 3.39, z, 0.26, 0.28, 0.26)
    for y in ([3.84, 4.02] if multi else [3.84]):
        for slope in (-1, 1):
            for step in range(-2, 3):
                add_vertical_quad('house_brick_white', x + nz * step * 0.13,
                                  z - nx * step * 0.13, nx, nz, 0.13, 0.12,
                                  base + y + slope * step * 0.09, 0.09)
    for side in (-1, 1):
        lx, lz = x + nz * side * 0.24, z - nx * side * 0.24
        add_obox('traffic_body', lx, lz, base + 2.87, base + 3.23, nx, nz, 0.11, 0.17)
        add_obox('traffic_body', lx + nx * 0.12, lz + nz * 0.12,
                 base + 3.15, base + 3.23, nx, nz, 0.16, 0.15)
    # The red lamp heads are client meshes (crossings.json) so they can flash.
    return dict(x=round(x, 3), z=round(z, 3), y=round(base + 3.03, 3),
                angle=round(math.atan2(nx, nz), 4))


def add_crossing_barrier(x, z):
    base = crossing_ground(x, z)
    for band in range(5):
        add_box(('house_brick_red', 'house_brick_white')[band % 2],
                x, base - 0.05 + band * 0.24, z, 0.35, 0.24, 0.35)
    add_box('traffic_body', x, base + 0.72, z, 0.28, 0.43, 0.48)
    # The striped arm is a client mesh hinged on top of the counterweight (crossings.json).
    return base + 1.15


def add_crossing_fences(cx, cz, ux, uz):
    for side in (-1, 1):
        for end in (-1, 1):
            x, z = cx - uz * side * 2.4, cz + ux * side * 2.4
            edge = LineString([(x, z), (x + ux * end * 26, z + uz * end * 26)])
            for span in shapely.get_parts(edge.difference(crossing_clearance)):
                if span.length < 1:
                    continue
                ax, az = span.coords[0]
                bx, bz = span.coords[-1]
                add_fence_side(ax, az, bx, bz, 'fence_mesh', 'fence_metal', 0.07, 1.1)
                corners = [(px - uz * off, pz + ux * off)
                           for px, pz, off in ((ax, az, -0.27), (bx, bz, -0.27),
                                               (bx, bz, 0.27), (ax, az, 0.27))]
                ground = [crossing_ground(px, pz) for px, pz in corners]
                drive_buildings.append([round(v, 3) for p in corners for v in p] +
                                       [round(min(ground), 3), round(max(ground) + 1.1, 3)])


def crossing_approach_site(road, cx, cz, ax, az, distance, edge, lowest=0.0, sign=False):
    # A junction or footway can occupy the nominal roadside spot: slide along the approach
    # (forward first, then back, never closer than `lowest` to the crossing) and step the
    # setback outward until the pole stands on a free verge, clear of every roadway,
    # sidewalk, footway and neighbouring prop.
    line = LineString(road['pts'])
    start = line.project(Point(cx, cz))
    before = line.interpolate(max(0, start - 0.5))
    after = line.interpolate(min(line.length, start + 0.5))
    direction = 1 if (after.x - before.x) * ax + (after.y - before.y) * az > 0 else -1
    for shift in (0, 1.5, -1.5, 3, -3, 5, 7, 9, -4.5, -6, 11, 13, 16):
        target = distance + shift
        if target < lowest:
            continue
        station = start + direction * target
        if 0.5 < station < line.length - 0.5:
            p = line.interpolate(station)
            a, b = line.interpolate(station - 0.5), line.interpolate(station + 0.5)
            length = a.distance(b)
            px, pz = p.x, p.y
            ux, uz = (b.x - a.x) * direction / length, (b.y - a.y) * direction / length
            rec = road
        else:
            hit = nearest_road(cx + ax * target, cz + az * target,
                               {road['kind']}, max_dist=14, records=crossing_roads)
            if hit is None:
                continue
            _, rec, px, pz, ux, uz, _ = hit
            reached = (px - cx) * ax + (pz - cz) * az
            dot = ux * ax + uz * az
            if abs(reached - target) > min(8, target * 0.25) or abs(dot) < 0.65:
                continue
            if dot < 0:
                ux, uz = -ux, -uz
        for setback in (3.1, 4.0, 5.0, 6.0, 7.5, 9.0):
            margin = rec['width'] / 2 + setback
            x, z = px + uz * margin * edge, pz - ux * margin * edge
            if abs(x) < HALF_X and abs(z) < HALF_Z and not crossing_clearance.covers(Point(x, z)):
                if crossing_sidewalk_clearance.covers(Point(x, z)):
                    continue
                if all(math.hypot(x - qx, z - qz) >= 0.9 for qx, qz in crossing_prop_positions):
                    if sign and any(abs(sx - x) < 2.0 and abs(sz - z) < 2.0 for sx, sz in sign_positions):
                        continue
                    return x, z, ux, uz
    return None


def add_crossing_approaches(road, cx, cz, dx, dz, rail_extent, multi, dynamic):
    props = dict(signs=0, barriers=0, signals=0, markers=0)
    road_line = LineString(road['pts'])
    for side in (-1, 1):
        approach_x, approach_z = side * dx, side * dz
        for distance, prop in ((rail_extent + 5, 'barrier'), (rail_extent + 8, 'signal'),
                               (rail_extent + 2, 'stop'), (12, 'marker'), (19, 'marker'),
                               (26, 'marker'), (50, 'rail_approach_1'),
                               (100, 'rail_approach_2'), (150, 'rail_approach_3')):
            for edge in ((-1, 1) if prop == 'marker' else (1,)):
                is_sign = prop in ('stop', 'rail_approach_1', 'rail_approach_2', 'rail_approach_3')
                lowest = rail_extent + 1.2 if prop == 'stop' else 0.0
                site = crossing_approach_site(road, cx, cz, approach_x, approach_z, distance, edge,
                                              lowest, is_sign)
                if site is None and prop == 'stop':
                    # Last resort: the left verge still faces the approaching driver.
                    site = crossing_approach_site(road, cx, cz, approach_x, approach_z, distance,
                                                  -edge, lowest, True)
                    if site is not None:
                        print('  crossing stop on left verge, side', side, flush=True)
                if site is None:
                    print('  crossing prop skipped', prop, 'side', side, 'distance', round(distance, 1),
                          'no clear verge', flush=True)
                    continue
                x, z, ux, uz = site
                crossing_prop_positions.append((x, z))
                print('  crossing prop', prop, 'side', side, round(x, 2), round(z, 2), flush=True)
                if prop == 'barrier':
                    hinge = add_crossing_barrier(x, z)
                    props['barriers'] += 1
                    # Lowered, the arm points at the road centreline and closes the
                    # approaching (right-hand) lane.
                    ax, az = -uz * edge, ux * edge
                    reach = road_line.distance(Point(x, z))
                    dynamic['barriers'].append(dict(
                        x=round(x, 3), z=round(z, 3), y=round(hinge, 3),
                        angle=round(math.atan2(ax, az), 4),
                        length=round(min(9.0, max(3.0, reach - 0.3)), 2), side=side))
                elif prop == 'signal':
                    signal = add_crossing_signal(x, z, ux, uz, multi)
                    signal['side'] = side
                    dynamic['signals'].append(signal)
                    props['signals'] += 1
                elif prop == 'marker':
                    base = crossing_ground(x, z)
                    props['markers'] += 1
                    for band in range(3):
                        add_box(('house_brick_white', 'traffic_body')[band % 2],
                                x, base - 0.03 + band * 0.26, z, 0.14, 0.26, 0.14)
                else:
                    old_count = stats['signs']
                    add_sign(x, z, ux, uz, prop, 0.9)
                    props['signs'] += stats['signs'] - old_count
                    if prop == 'stop':
                        props['stops'] = props.get('stops', 0) + stats['signs'] - old_count
    return props


def build_rail_crossings():
    counts = dict(level_crossing=0, crossing=0, outside=0, duplicate=0, unmatched=0)
    nodes = [e for e in osm['elements'] if e['type'] == 'node'
             and (e.get('tags') or {}).get('railway') in ('level_crossing', 'crossing')]
    pending = []
    for element in sorted(nodes, key=lambda e: (e['tags']['railway'] != 'level_crossing', e['id'])):
        kind = element['tags']['railway']
        point = xy(element['lon'], element['lat'])
        if abs(point[0]) >= HALF_X or abs(point[1]) >= HALF_Z:
            counts['outside'] += 1
            print('rail crossing outside', element['id'], kind, point, flush=True)
            continue
        pending.append((element['id'], kind, Point(point)))

    placed = []
    for osm_id, kind, point in pending:
        motor = kind == 'level_crossing'
        if any(point.distance(other) <= 30 for other in placed):
            counts['duplicate'] += 1
            print('rail crossing duplicate', osm_id, kind, flush=True)
            continue
        kinds = crossing_drive_kinds if motor else {'footway', 'path', 'pedestrian', 'steps', 'cycleway'}
        road_hit = nearest_road(point.x, point.y, kinds, max_dist=6, records=crossing_roads)
        if motor and road_hit:
            road = road_hit[1]
            line = LineString(road['pts'])
            station = line.project(point)
            if min(station, line.length - station) < 1:
                connected = [rec for rec in crossing_roads if rec is not road
                             and rec['kind'] in crossing_drive_kinds]
                if nearest_road(point.x, point.y, kinds, max_dist=1, records=connected) is None:
                    counts['unmatched'] += 1
                    print('rail crossing unmatched', osm_id, kind, (point.x, point.y),
                          'drivable road ends at rail', flush=True)
                    continue
        decks = []
        if road_hit:
            _, road, px, pz, dx, dz, _ = road_hit
            road_line = LineString(road['pts'])
            # Neighboring tracks in a cluster get individual flangeways.
            for _, _, line in rail_ways:
                if line.distance(point) > 31:
                    continue
                samples = resample(line, 5.0)
                if len(samples) < 2:
                    continue
                hits = shapely.get_parts(road_line.intersection(LineString(samples)))
                for hit in hits:
                    if hit.geom_type != 'Point' or hit.distance(point) > 30:
                        continue
                    if any(hit.distance(Point(x, z)) < 0.8 for x, z, _ in decks):
                        continue
                    local_road = nearest_road(hit.x, hit.y, kinds, max_dist=1, records=[road])
                    _, _, _, _, hx, hz, _ = local_road
                    deck = add_crossing_deck(road, samples, hit.x, hit.y, hx, hz,
                                             (road['width'] + 1) / 2 if motor else 1.15, motor)
                    if deck:
                        decks.append(deck)
        if not decks:
            counts['unmatched'] += 1
            print('rail crossing unmatched', osm_id, kind, (point.x, point.y),
                  'road' if not road_hit else 'track geometry', flush=True)
            continue
        placed.append(point)
        counts[kind] += 1
        cx, cz, _ = min(decks, key=lambda deck: Point(deck[:2]).distance(point))
        if motor:
            extent = max(abs((x - cx) * dx + (z - cz) * dz) + edge for x, z, edge in decks)
            rail_hit = nearest_rail((cx, cz))
            add_crossing_fences(cx, cz, rail_hit[3], rail_hit[4])
            dynamic = dict(id=str(osm_id), name=road['name'] or road['kind'],
                           centre=[round(cx, 3), round(cz, 3)],
                           y=round(crossing_ground(cx, cz), 3),
                           road=[round(dx, 4), round(dz, 4)],
                           rail=[round(rail_hit[3], 4), round(rail_hit[4], 4)],
                           halfLength=round(extent, 2), halfWidth=round((road['width'] + 1) / 2, 2),
                           tracks=len(decks), barriers=[], signals=[])
            props = add_crossing_approaches(road, cx, cz, dx, dz, extent, len(decks) > 1, dynamic)
            dynamic_crossings.append(dynamic)
        else:
            props = {}
        print('rail crossing placed', osm_id, kind, road['name'] or road['kind'],
              'center', round(cx, 2), round(cz, 2), 'direction', round(dx, 4), round(dz, 4),
              'ground', round(crossing_ground(cx, cz), 2), 'tracks', len(decks), props, flush=True)
    print('rail crossings', counts, flush=True)


crossing_drive_kinds = (drive_kinds | {'motorway', 'trunk'}) - {'pedestrian'}
crossing_roads = [rec for rec in way_records
                  if rec['kind'] in crossing_drive_kinds | {'footway', 'path', 'pedestrian', 'steps', 'cycleway'}]
crossing_clearance = unary_union([
    LineString(rec['pts']).buffer(rec['width'] / 2 + 1.6)
    for rec in crossing_roads
])
# Sidewalks run 2.2 m (major roads) or 1.6 m beyond the asphalt; keep poles off them.
crossing_sidewalk_clearance = unary_union([
    LineString(rec['pts']).buffer(rec['width'] / 2 + (
        2.4 if rec['kind'] in ('motorway', 'trunk', 'primary', 'secondary') else 1.8))
    for rec in crossing_roads
])
crossing_prop_positions = []
crossing_deck_footprints = []
dynamic_crossings = []
build_rail_crossings()


def rail_manifest():
    # Rail-head polylines (y = terrain + 0.3, as the rendered rails) for the client train.
    bounds = shapely.box(-HALF_X + 1, -HALF_Z + 1, HALF_X - 1, HALF_Z - 1)
    rails = []
    for way_id, (tags, pts, line) in zip(rail_way_ids, rail_ways):
        parts = [part for part in shapely.get_parts(line.intersection(bounds))
                 if part.geom_type == 'LineString' and part.length >= 5]
        for index, part in enumerate(parts):
            dense = shapely.segmentize(part, 20.0)
            rails.append(dict(
                id=str(way_id) if len(parts) == 1 else f'{way_id}-{index}',
                points=[[round(x, 1), round(terrain_at(x, z, heights, cell_x, cell_z) + 0.3, 2), round(z, 1)]
                        for x, z in dense.coords]))
    return rails


crossings_manifest = {
    'format': 'bell-okhtyrka-crossings',
    'version': 1,
    # Each signal carries two red lamps, offset sideways and forward from its pole.
    'lamp': {'lateral': 0.24, 'forward': 0.125, 'radius': 0.115},
    'crossings': dynamic_crossings,
    'rails': rail_manifest(),
}
print('crossings manifest', len(dynamic_crossings), 'crossings',
      len(crossings_manifest['rails']), 'rails',
      sum(len(c['barriers']) for c in dynamic_crossings), 'barriers',
      sum(len(c['signals']) for c in dynamic_crossings), 'signals', flush=True)

# Keep the existing lane markings off the raised concrete and out of the flangeways.
crossing_deck_mask = prep(unary_union(crossing_deck_footprints).buffer(0.15))
if 'road_marking' in groups:
    markings = groups['road_marking']
    marking_uvs = group_uvs.get('road_marking')
    kept_markings = []
    kept_marking_uvs = []
    for index, triangle in enumerate(markings):
        if crossing_deck_mask.intersects(Polygon([p[::2] for p in triangle])):
            continue
        kept_markings.append(triangle)
        if marking_uvs is not None:
            kept_marking_uvs.append(marking_uvs[index])
    groups['road_marking'] = kept_markings
    if marking_uvs is not None:
        group_uvs['road_marking'] = kept_marking_uvs
    print('road marking triangles removed at rail crossings',
          len(markings) - len(kept_markings), flush=True)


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
street_on_fence = 0
street_on_building = 0
street_on_post = 0
for job in street_jobs:
    best = None
    for a, b in fence_segments:
        ax, az = a
        bx, bz = b
        ex, ez = bx - ax, bz - az
        length2 = ex * ex + ez * ez
        if length2 < 1e-6:
            continue
        t = max(0.0, min(1.0, ((job['x'] - ax) * ex + (job['z'] - az) * ez) / length2))
        px, pz = ax + ex * t, az + ez * t
        distance = math.hypot(job['x'] - px, job['z'] - pz)
        if best is None or distance < best[0]:
            best = (distance, px, pz)
    if best is not None and best[0] < 30.0:
        fence_base = terrain_at(best[1], best[2], heights, cell_x, cell_z)
        add_street_quad(best[1], best[2], job['nx'], job['nz'], job['name'], fence_base + 1.45)
        street_on_fence += 1
        continue
    # No plot fence within 20 m: hang the plate on the nearest building wall at the corner.
    wall = None
    job_point = Point(job['x'], job['z'])
    for poly in building_polys:
        if poly.area < 15.0:
            continue
        minx, minz, maxx, maxz = poly.bounds
        if job['x'] < minx - 30 or job['x'] > maxx + 30 or job['z'] < minz - 30 or job['z'] > maxz + 30:
            continue
        coords = list(poly.exterior.coords)[:-1]
        for index, a in enumerate(coords):
            b = coords[(index + 1) % len(coords)]
            ax, az = a
            bx, bz = b
            ex, ez = bx - ax, bz - az
            length2 = ex * ex + ez * ez
            if length2 < 1e-6:
                continue
            t = max(0.0, min(1.0, ((job['x'] - ax) * ex + (job['z'] - az) * ez) / length2))
            px, pz = ax + ex * t, az + ez * t
            distance = math.hypot(job['x'] - px, job['z'] - pz)
            if wall is None or distance < wall[0]:
                wall = (distance, px, pz)
    if wall is not None and wall[0] < 45.0:
        _, px, pz = wall
        nx, nz = job['x'] - px, job['z'] - pz
        length = math.hypot(nx, nz) or 1.0
        nx, nz = nx / length, nz / length
        wall_base = terrain_at(px, pz, heights, cell_x, cell_z)
        add_street_quad(px + nx * 0.06, pz + nz * 0.06, nx, nz, job['name'], wall_base + 2.35)
        street_on_building += 1
        continue
    # Last resort: a short corner fence return, never a bare pole.
    base = terrain_at(job['x'], job['z'], heights, cell_x, cell_z)
    along = (job['nz'], -job['nx'])
    ax = job['x'] - along[0] * 1.1
    az = job['z'] - along[1] * 1.1
    bx = job['x'] + along[0] * 1.1
    bz = job['z'] + along[1] * 1.1
    add_fence_side(ax, az, bx, bz, 'fence_metal', 'fence_metal', 0.06, 1.5)
    add_street_quad(job['x'], job['z'], job['nx'], job['nz'], job['name'], base + 1.45)
    street_on_post += 1
print('street sign mounts: fence', street_on_fence, 'building', street_on_building, 'return', street_on_post, flush=True)
print('front fences', fenced_plots, 'incl.', len(detailed_plots), 'detailed plots;', len(private_plots), 'private plots total', flush=True)
