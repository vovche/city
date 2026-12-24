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
