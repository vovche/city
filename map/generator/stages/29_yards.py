# --- WT-134: yard buildings after refs/private-house ---------------------------
# Behind a generated house: a brick shed with a slate roof in a back corner, a woodshed against
# the back wall and, on some plots, a glazed greenhouse. Which plot has what is drawn from the
# plot seed (ASSUMPTION: the photographs show one yard; there is no per-plot source). A building
# is left out where its corners and centre are not clear ground. (a, b) are metres from the house
# centre along the street and toward it; the plot fence stands at |b| = 8 and |a| = 10.
YARD_SHARE = (('shed', 3),)    # plots out of ten: brick shed with a slate roof at the back
yard_counts = {name: 0 for name, _ in YARD_SHARE}

def yard_clear(points):
    return all(not blocked(x, z) for x, z in points)

def add_outbuilding(wall, roof, cx, cz, ux, uz, fx, fz, half_l, half_d, wall_h, rise, base, faces, door=None):
    """Low yard building: one quad per listed wall face and a gable roof with its ridge along u.
    `faces` is any of 'f+', 'f-' (toward / away from the street), 'u+', 'u-'; the 'u' faces carry
    the gable."""
    def p(a, b, y):
        return (cx + ux * a + fx * b, y, cz + uz * a + fz * b)
    y1 = base + wall_h
    for face in faces:
        side = 1 if face[1] == '+' else -1
        if face[0] == 'f':
            add_wall_quad(wall, cx + fx * side * half_d, cz + fz * side * half_d, ux, uz, fx * side, fz * side,
                          2 * half_l, base, y1)
        else:
            add_wall_quad(wall, cx + ux * side * half_l, cz + uz * side * half_l, fx, fz, ux * side, uz * side,
                          2 * half_d, base, y1, 0.0, rise)
    if door:
        add_wall_quad(door, cx + fx * half_d, cz + fz * half_d, ux, uz, fx, fz, 0.9, base, base + 1.9, 0.03)
    for side in (1, -1):
        e0 = p(-half_l - 0.15, side * (half_d + 0.15), y1)
        e1 = p(half_l + 0.15, side * (half_d + 0.15), y1)
        r0 = p(-half_l - 0.15, 0.0, y1 + rise)
        r1 = p(half_l + 0.15, 0.0, y1 + rise)
        add_oriented(roof, e0, e1, r1)
        add_oriented(roof, e0, r1, r0)

if HOUSE_YARD:
    for plot in private_plots:
        if not plot.get('simple'):
            continue
        seed = plot['seed']
        cx, cz, ux, uz = plot['cx'], plot['cz'], plot['ux'], plot['uz']
        fx, fz = plot['front']

        def at(a, b):
            return cx + ux * a + fx * b, cz + uz * a + fz * b
        for index, (name, share) in enumerate(YARD_SHARE):
            if (seed // (7 + index) + index * 3) % 10 >= share:
                continue
            if name == 'shed':
                a, b, half_l, half_d = 7.2, -6.2, 1.7, 1.3
            elif name == 'greenhouse':
                a, b, half_l, half_d = -4.5, -6.3, 2.0, 1.3
            else:
                a, b, half_l, half_d = -1.5, -5.05, 1.6, 0.95
            if (seed >> (index + 3)) % 2:
                a = -a
            points = [at(a, b)] + [at(a + da * half_l, b + db * half_d) for da in (-1, 1) for db in (-1, 1)]
            if not yard_clear(points):
                continue
            base = min(terrain_at(x, z, heights, cell_x, cell_z) for x, z in points) - 0.1

            def p(aa, bb, y):
                return (cx + ux * aa + fx * bb, y, cz + uz * aa + fz * bb)
            if name == 'shed':
                add_outbuilding('house_brick_white', 'roof_slate', *at(a, b), ux, uz, fx, fz, half_l, half_d,
                                2.1, 0.7, base, ('f+', 'u+', 'u-'), door='door_wood')
            elif name == 'greenhouse':
                add_outbuilding('window_greenhouse', 'window_greenhouse', *at(a, b), ux, uz, fx, fz,
                                half_l, half_d, 1.4, 0.6, base, ('f+', 'u+', 'u-'))
            else:
                # lean-to canopy off the back wall, firewood under it
                hi0, hi1 = p(a - half_l, -4.0, base + 2.15), p(a + half_l, -4.0, base + 2.15)
                lo0, lo1 = p(a - half_l, -6.0, base + 1.85), p(a + half_l, -6.0, base + 1.85)
                add_oriented('roof_slate', hi0, hi1, lo1)
                add_oriented('roof_slate', hi0, lo1, lo0)
                add_wall_quad('firewood', *at(a, -5.6), ux, uz, -fx, -fz, 2 * half_l - 0.3, base, base + 1.0)
                add_wall_quad('house_timber', *at(a - half_l, -5.0), fx, fz, -ux, -uz, 2.0, base, base + 1.85)
                add_wall_quad('house_timber', *at(a + half_l, -5.0), fx, fz, ux, uz, 2.0, base, base + 1.85)
            yard_counts[name] += 1
    print('yard buildings', yard_counts, flush=True)

# --- yard trees where the canopy height map shows greenery -------------------
yard_trees = 0
for plot in private_plots:
    if yard_trees >= 9000:
        break
    seed = plot['seed']
    if seed % 5 == 0:
        continue
    cx, cz = plot['cx'], plot['cz']
    ux, uz = plot['ux'], plot['uz']
    wx, wz = -uz, ux
    front = plot.get('front')
    wanted = 3 if seed % 7 == 0 else 2
    if front:
        spots = [
            (cx - front[0] * 6.8, cz - front[1] * 6.8),
            (cx + ux * 7.0, cz + uz * 7.0),
            (cx - ux * 7.0, cz - uz * 7.0),
            (cx + ux * 5.0 - front[0] * 4.0, cz + uz * 5.0 - front[1] * 4.0),
            (cx - ux * 5.0 - front[0] * 4.0, cz - uz * 5.0 - front[1] * 4.0),
        ]
    else:
        spots = [
            (cx - wx * 6.8, cz - wz * 6.8),
            (cx + wx * 6.8, cz + wz * 6.8),
            (cx + ux * 7.0, cz + uz * 7.0),
            (cx - ux * 7.0, cz - uz * 7.0),
        ]
    placed = 0
    for x, z in spots:
        if add_tree_pass_count('yard', x, z) >= YARD_TILE_CAP:
            continue
        if blocked(x, z):
            continue
        if green_share(x, z, 2.2) < 0.05:
            continue
        base = terrain_at(x, z, heights, cell_x, cell_z)
        kind = pick_tree_kind(x, z, YARD_KIND_WEIGHTS)
        scale = 0.95 + (((seed >> (placed * 3 + 1)) & 7) / 10.0)
        if not add_tree(x, z, base, scale, kind, group='yard'):
            continue
        placed += 1
        yard_trees += 1
        if placed >= wanted:
            break
print('yard trees', yard_trees, flush=True)

# --- garden/street greenery: fill real green patches with larger trees -------
garden_trees = 0
GARDEN_CAP = 7200
tree_cells = set()
for rec in way_records:
    if garden_trees >= GARDEN_CAP:
        break
    if rec['kind'] not in PRIVATE_STREETS or rec['width'] < 4 or len(rec['pts']) < 2:
        continue
    line = LineString(rec['pts'])
    length = line.length
    if length < 30:
        continue
    samples = max(1, int(length // 16.0))
    for k in range(samples):
        if garden_trees >= GARDEN_CAP:
            break
        p = line.interpolate((k + 0.5) * length / samples)
        q0 = line.interpolate(max(0.0, (k + 0.5) * length / samples - 1.0))
        q1 = line.interpolate(min(length, (k + 0.5) * length / samples + 1.0))
        tx, tz = q1.x - q0.x, q1.y - q0.y
        tlen = math.hypot(tx, tz) or 1.0
        tx, tz = tx / tlen, tz / tlen
        rx, rz = -tz, tx
        for side in (1, -1):
            for distance in (8.0, 14.0, 20.0, 26.0):
                x = p.x + rx * side * (rec['width'] / 2 + distance)
                z = p.y + rz * side * (rec['width'] / 2 + distance)
                key = (int(x // 3), int(z // 3))
                if key in tree_cells:
                    continue
                if add_tree_pass_count('garden', x, z) >= GARDEN_TILE_CAP:
                    continue
                if blocked(x, z):
                    continue
                if near_center(new_centers, x, z, 7.0) or near_center(plot_centers, x, z, 7.0):
                    continue
                if green_share(x, z, 3.0) < 0.08:
                    continue
                h = int(abs(x * 11.3 + z * 7.7 + side * 3)) & 7
                if h > 3:
                    continue
                tree_cells.add(key)
                base = terrain_at(x, z, heights, cell_x, cell_z)
                kind = pick_tree_kind(x, z, GARDEN_KIND_WEIGHTS)
                scale = 1.05 + h / 10.0
                if add_tree(x, z, base, scale, kind, group='garden'):
                    garden_trees += 1
print('garden trees', garden_trees, flush=True)

# --- courtyard trees: apartment/large buildings where the canopy map shows trees -
# more-trees: private yards had a pass, panel courtyards had none (on the canopy map of
# the centre they are the greenest spots). Big footprints only (area >= 260 m2: apartments,
# schools, industrial), candidates around the rotated rectangle, gated by canopy cover,
# roads/buildings/water via blocked() + forest_exclusions.
courtyard_trees = 0
COURTYARD_CAP = 2600
COURTYARD_TILE_CAP = 50
courtyard_cells = set()
courtyard_tile_counts = {}
for poly in building_polys:
    if courtyard_trees >= COURTYARD_CAP:
        break
    if poly.area < 260:
        continue
    cx, cz = poly.centroid.x, poly.centroid.y
    if near_center(plot_centers, cx, cz, 18.0):
        continue
    rect = list(poly.minimum_rotated_rectangle.exterior.coords)
    (ax, az), (bx, bz) = rect[0], rect[1]
    ux, uz = bx - ax, bz - az
    length = math.hypot(ux, uz) or 1.0
    ux, uz = ux / length, uz / length
    wx, wz = -uz, ux
    half_u = length / 2
    half_w = math.hypot(rect[1][0] - rect[2][0], rect[1][1] - rect[2][1]) / 2
    wanted = 2 + (int(abs(cx * 3.1 + cz * 7.7)) % 2)
    placed = 0
    spots = []
    for du, dw in ((half_u + 7, half_w + 6), (-half_u - 7, half_w + 6), (half_u + 7, -half_w - 6),
                   (-half_u - 7, -half_w - 6), (0, half_w + 7), (0, -half_w - 7),
                   (half_u + 8, 0), (-half_u - 8, 0)):
        spots.append((cx + ux * du + wx * dw, cz + uz * du + wz * dw))
    spots.sort(key=lambda p: (math.sin(p[0] * 12.9898 + p[1] * 78.233) * 43758.5453) % 1.0)
    for x, z in spots:
        if placed >= wanted or courtyard_trees >= COURTYARD_CAP:
            break
        x += ((int(abs(x * 5 + z * 3)) % 9) - 4) * 0.4
        z += ((int(abs(x * 7 + z * 5)) % 9) - 4) * 0.4
        cell = (int(x // 5), int(z // 5))
        # tree_cells (garden pass) keys are 3 m cells: look it up in its own grid.
        if cell in courtyard_cells or (int(x // 3), int(z // 3)) in tree_cells:
            continue
        tile_key = (int((x + HALF_X) // 920.0), int((z + HALF_Z) // 920.0))
        if courtyard_tile_counts.get(tile_key, 0) >= COURTYARD_TILE_CAP:
            continue
        if blocked(x, z) or shapely.intersects_xy(forest_exclusions, x, z):
            continue
        courtyard_cells.add(cell)
        base = terrain_at(x, z, heights, cell_x, cell_z)
        scale = 1.0 + ((int(abs(x * 11 + z * 7)) & 7) / 7) * 0.5
        if not add_tree(x, z, base, scale, pick_tree_kind(x, z, COURTYARD_KIND_WEIGHTS)):
            continue
        courtyard_tile_counts[tile_key] = courtyard_tile_counts.get(tile_key, 0) + 1
        placed += 1
        courtyard_trees += 1
print('courtyard trees', courtyard_trees, flush=True)
print('tree kinds', {TREE_KIND_NAMES.get(k, k): tree_kind_counts[k] for k in sorted(tree_kind_counts)}, flush=True)

# --- kit cottage props: a front fence and a backyard tree --------------------
if KIT_STAGE:
    kit_props = 0
    for cottage in kit_cottages:
        ring = cottage['ring']
        base = cottage['base']
        lengths = [math.hypot(ring[(i + 1) % len(ring)][0] - ring[i][0],
                              ring[(i + 1) % len(ring)][1] - ring[i][1]) for i in range(len(ring))]
        index = max(range(len(ring)), key=lambda item: lengths[item])
        a, b = ring[index], ring[(index + 1) % len(ring)]
        length = lengths[index]
        ux, uz = (b[0] - a[0]) / length, (b[1] - a[1]) / length
        nx, nz = -uz, ux
        offset = 2.8
        fa = (a[0] + nx * offset, a[1] + nz * offset)
        fb = (b[0] + nx * offset, b[1] + nz * offset)
        gate_half = 1.9
        mid = ((fa[0] + fb[0]) / 2, (fa[1] + fb[1]) / 2)
        ga = (mid[0] - ux * gate_half, mid[1] - uz * gate_half)
        gb = (mid[0] + ux * gate_half, mid[1] + uz * gate_half)
        add_fence_side(fa[0], fa[1], ga[0], ga[1], 'fence_wood', 'fence_wood_dark', 0.07, 1.25, post_step=2)
        add_fence_side(gb[0], gb[1], fb[0], fb[1], 'fence_wood', 'fence_wood_dark', 0.07, 1.25, post_step=2)
        add_fence_post('gate_wood', ga[0], ga[1], 1.5, 0.12)
        add_fence_post('gate_wood', gb[0], gb[1], 1.5, 0.12)
        add_fence_panel('gate_wood', ga[0], ga[1], mid[0], mid[1], 1.2)
        add_fence_panel('gate_wood', mid[0], mid[1], gb[0], gb[1], 1.2)
        # One tree behind the house, away from the fence side.
        cx = sum(point[0] for point in ring) / len(ring) - nx * 6.0
        cz = sum(point[1] for point in ring) / len(ring) - nz * 6.0
        if not blocked(cx, cz):
            add_tree(cx, cz, terrain_at(cx, cz, heights, cell_x, cell_z), 1.12,
                     pick_tree_kind(cx, cz, YARD_KIND_WEIGHTS), group='yard')
        kit_props += 1
    print('kit cottage props', kit_props, flush=True)

print('tree kinds final', {TREE_KIND_NAMES.get(k, k): tree_kind_counts[k] for k in sorted(tree_kind_counts)}, flush=True)
print('add_tree caps rejected', add_tree_rejected, flush=True)
for _group in ('street', 'garden', 'yard'):
    _per_tile = [(_n, _tile) for (_g, _tile), _n in add_tree_pass_counts.items() if _g == _group]
    _per_tile.sort(reverse=True)
    print('add_tree pass', _group, 'top tiles', _per_tile[:5], flush=True)
