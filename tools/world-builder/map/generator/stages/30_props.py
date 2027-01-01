# --- realism props: yard cars, utility poles/wires, benches/bins, kiosks --------
# Everything here uses data already built above: block frontages with their door
# openings, private plots and fence segments, road ways, tree sites and schools.
tree_cell = {}
for _tx, _tz in tree_sites:
    tree_cell.setdefault((int(_tx // 4), int(_tz // 4)), []).append((_tx, _tz))

def near_tree(x, z, radius):
    reach = int(radius // 4) + 1
    cx0, cz0 = int(x // 4), int(z // 4)
    for ix in range(cx0 - reach, cx0 + reach + 1):
        for iz in range(cz0 - reach, cz0 + reach + 1):
            for px, pz in tree_cell.get((ix, iz), ()):
                if math.hypot(x - px, z - pz) < radius:
                    return True
    return False

fence_cell = {}
for (ax, az), (bx, bz) in fence_segments:
    for ix in range(int(min(ax, bx) // 6), int(max(ax, bx) // 6) + 1):
        for iz in range(int(min(az, bz) // 6), int(max(az, bz) // 6) + 1):
            fence_cell.setdefault((ix, iz), []).append((ax, az, bx, bz))

def fence_clear(x, z, radius=0.55):
    cx0, cz0 = int(x // 6), int(z // 6)
    for ix in (cx0 - 1, cx0, cx0 + 1):
        for iz in (cz0 - 1, cz0, cz0 + 1):
            for ax, az, bx, bz in fence_cell.get((ix, iz), ()):
                ex, ez = bx - ax, bz - az
                l2 = ex * ex + ez * ez
                if l2 < 1e-6:
                    continue
                t = max(0.0, min(1.0, ((x - ax) * ex + (z - az) * ez) / l2))
                if math.hypot(x - (ax + ex * t), z - (az + ez * t)) < radius:
                    return False
    return True

sports_blockers = []
if True:
    for _g in sources.entries('sports-grounds'):
        if _g.get('source') == 'assumption':
            continue
        _gx, _gz = _g['centre']
        _yaw = _g.get('yaw') or 0.0
        _gux, _guz = math.cos(_yaw), math.sin(_yaw)
        _gl, _gw = _g['length'] / 2 + 7.0, _g['width'] / 2 + 7.0
        sports_blockers.append(Polygon([
            (_gx + _gux * a - _guz * b, _gz + _guz * a + _gux * b)
            for a, b in ((-_gl, -_gw), (_gl, -_gw), (_gl, _gw), (-_gl, _gw))]))
sports_tree = STRtree(sports_blockers) if sports_blockers else None

def near_school(x, z, radius=85.0):
    return any(math.hypot(x - sx, z - sz) < radius for sx, sz, _ in schools)

def in_sports(x, z):
    if sports_tree is None:
        return False
    p = Point(x, z)
    return len(sports_tree.query(p.buffer(0.2), predicate='intersects')) > 0

def cell_near(cells, x, z, radius, step=5):
    reach = int(radius // step) + 1
    cx0, cz0 = int(x // step), int(z // step)
    for ix in range(cx0 - reach, cx0 + reach + 1):
        for iz in range(cz0 - reach, cz0 + reach + 1):
            for px, pz in cells.get((ix, iz), ()):
                if math.hypot(x - px, z - pz) < radius:
                    return True
    return False

def cell_add(cells, x, z, step=5):
    cells.setdefault((int(x // step), int(z // step)), []).append((x, z))

def rect_clear(cx, cz, ux, uz, half_l, half_w):
    """No asphalt and no building under a small rectangular footprint."""
    wx, wz = -uz, ux
    for a, b in ((0.0, 0.0), (half_l, half_w), (half_l, -half_w), (-half_l, half_w),
                 (-half_l, -half_w), (half_l, 0.0), (-half_l, 0.0)):
        px, pz = cx + ux * a + wx * b, cz + uz * a + wz * b
        p = Point(px, pz)
        if asphalt_guard is not None and asphalt_guard.contains(p):
            return False
        if building_guard is not None and building_guard.contains(p):
            return False
    return True

# 1. Parked cars in block yards: around apartment blocks, clear of walls, doors,
#    driveways, roads, trees, schools and sports grounds.
YARD_VARIANTS = CAR_VARIANTS
YARD_CAR_TILE_CAP = 20
YARD_CAR_CAP = 1200
yard_tile_counts = {}
yard_stats = {'blocks': 0, 'gate': 0, 'door': 0, 'tile': 0, 'clear': 0, 'tree_car': 0, 'special': 0, 'slope': 0}
yard_cars = 0
for entry in street_frontage:
    if entry['kind'] not in ('apartments', 'residential', 'dormitory') or entry['floors'] < 4:
        continue
    ring = entry['ring']
    base = entry['base']
    seed = int(entry.get('seed') or 0)
    if len(ring) < 4 or yard_cars >= YARD_CAR_CAP:
        continue
    ecx = sum(p[0] for p in ring) / len(ring)
    ecz = sum(p[1] for p in ring) / len(ring)
    doors = [(e, t, w) for (e, t, w, y0) in entry.get('openings', []) if y0 <= base + 0.4]
    if not doors:
        continue
    yard_stats['blocks'] += 1
    wanted = 2 + (seed % 2)
    placed_here = 0
    for edge_index in range(len(ring)):
        if placed_here >= wanted or yard_cars >= YARD_CAR_CAP:
            break
        a = ring[edge_index]
        b = ring[(edge_index + 1) % len(ring)]
        ex, ez = b[0] - a[0], b[1] - a[1]
        elen = math.hypot(ex, ez)
        if elen < 9.0:
            continue
        ux, uz = ex / elen, ez / elen
        nx, nz = -uz, ux
        if ((a[0] + b[0]) / 2 - ecx) * nx + ((a[1] + b[1]) / 2 - ecz) * nz < 0:
            nx, nz = -nx, -nz
        n_try = max(1, int(elen // 9))
        start = (seed + edge_index * 13) % n_try
        for step_i in range(n_try):
            if placed_here >= wanted or yard_cars >= YARD_CAR_CAP:
                break
            j = (start + step_i) % n_try
            t = (j + 0.5) / n_try
            h = (int(abs((a[0] + ex * t) * 31 + (a[1] + ez * t) * 17)) + edge_index * 7 + seed) & 0xffffffff
            h = (h * 2654435761) & 0xffffffff
            h ^= h >> 15
            if h % 100 >= 42:
                yard_stats['gate'] += 1
                continue
            along = (t - 0.5) * elen
            if any(de == edge_index and abs((dt - 0.5) * elen - along) < 4.8 for de, dt, _ in doors):
                yard_stats['door'] += 1
                continue
            dist_out = 5.3 + ((h >> 8) % 3) * 0.3
            px = a[0] + ex * t + nx * dist_out
            pz = a[1] + ez * t + nz * dist_out
            variant = YARD_VARIANTS[(h >> 5) % 4]
            clen, cwid, _ = CAR_SPECS[variant]
            cux, cuz = (ux, uz) if ((h >> 12) & 1) else (-ux, -uz)
            tile_key = (int((px + HALF_X) // 920), int((pz + HALF_Z) // 920))
            if yard_tile_counts.get(tile_key, 0) >= YARD_CAR_TILE_CAP:
                yard_stats['tile'] += 1
                continue
            if not car_footprint_clear(px, pz, cux, cuz, clen / 2, cwid / 2):
                yard_stats['clear'] += 1
                continue
            if near_tree(px, pz, 2.6) or car_near(px, pz, 5.2):
                yard_stats['tree_car'] += 1
                continue
            if river_limit is not None and river_limit.contains(Point(px, pz)):
                yard_stats['special'] += 1
                continue
            if near_school(px, pz) or in_sports(px, pz):
                yard_stats['special'] += 1
                continue
            if any(math.hypot(px - q[0], pz - q[1]) < 8.0 for q in bus_stop_sites):
                continue
            if any(math.hypot(px - q[0], pz - q[1]) < 9.0 for q in unique_crossings):
                continue
            cbase = terrain_at(px, pz, heights, cell_x, cell_z)
            slope = max(
                abs(terrain_at(px + cux * 1.8, pz + cuz * 1.8, heights, cell_x, cell_z) - cbase),
                abs(terrain_at(px - cux * 1.8, pz - cuz * 1.8, heights, cell_x, cell_z) - cbase),
                abs(terrain_at(px - cuz * 0.9, pz + cux * 0.9, heights, cell_x, cell_z) - cbase),
                abs(terrain_at(px + cuz * 0.9, pz - cux * 0.9, heights, cell_x, cell_z) - cbase))
            if slope > 0.6:
                yard_stats['slope'] += 1
                continue
            add_parked_car(px, pz, cux, cuz, cbase + 0.02, variant,
                           CAR_COLOURS[(h >> 16) % len(CAR_COLOURS)])
            drive_cars.append([round(px, 2), round(pz, 2), round(cux, 4), round(cuz, 4),
                               round(clen, 2), round(cwid, 2)])
            car_cells.setdefault((int(px // 5), int(pz // 5)), []).append((px, pz))
            yard_tile_counts[tile_key] = yard_tile_counts.get(tile_key, 0) + 1
            yard_cars += 1
            placed_here += 1
print('yard cars', yard_cars, yard_stats, 'top tiles', sorted(((v, k) for k, v in yard_tile_counts.items()), reverse=True)[:5], flush=True)

# 2. Utility poles every ~36 m along the drivable streets (concrete on main roads,
#    wooden in the private sector), two sagging wires per span, and service drops
#    from wooden poles to nearby private houses on the same side.
rail_guard = prep(unary_union([l.buffer(6.0) for _, _, l in rail_ways])) if rail_ways else None
roundabout_island_guard = prep(roundabout_island_mask)


def wire_crosses_island(ax, az, bx, bz):
    return roundabout_island_guard.intersects(LineString([(ax, az), (bx, bz)]))


PINS = ('pole_concrete', 'pole_wood', 'wire')
POLE_KINDS = set(MAIN_ROAD_KINDS) | set(LOCAL_ROAD_KINDS)
POLE_DROP_CAP = 2400
pole_sites = []
pole_cell = {}
pole_all_cell = {}
for _lx, _lz in lamp_sites:
    cell_add(pole_all_cell, _lx, _lz)
for _bx, _bz in bus_stop_sites:
    cell_add(pole_all_cell, _bx, _bz)
plot_cell = {}
for _pi, _plot in enumerate(private_plots):
    plot_cell.setdefault((int(_plot['cx'] // 20), int(_plot['cz'] // 20)), []).append(_pi)
used_drop_plots = set()
poles = {'concrete': 0, 'wood': 0, 'spans': 0, 'drops': 0}
# A pole of the street below does not come up through a path of the canyon or a foot bridge.
walk_guard = prep(unary_union(
    [walk.strip(0.4) for walk in canyon_walks]
    + [LineString([p[:2] for p in rec['samples']]).buffer(rec['half_w'] + 0.4) for rec in bridge_records]
)) if canyon_walks else None

for rec in way_records:
    kind = rec['kind']
    if kind not in POLE_KINDS or len(rec['pts']) < 2 or in_old_quarter(rec['pts']):
        continue
    main = kind in MAIN_ROAD_KINDS
    side = way_side(rec, 0)
    offset = side * road_verge_offset(rec)
    prev = None
    for x, z, tx, tz in props_kit.sample_offset_line(rec['pts'], 36.0, offset):
        x, z = gate_ways.step_aside(x, z, tx, tz, lambda px, pz: not blocked(px, pz)) or (x, z)
        ok = not gate_ways.taken(x, z)
        if not ok or blocked(x, z) or not off_asphalt(x, z) or bridge_surface.intersects(Point(x, z)):
            ok = False
        elif any(math.hypot(x - q[0], z - q[1]) < 7.5 for q in unique_crossings):
            ok = False
        elif rail_guard is not None and rail_guard.contains(Point(x, z)):
            ok = False
        elif not fence_clear(x, z, 0.55) or near_tree(x, z, 1.5):
            ok = False
        elif cell_near(pole_cell, x, z, 3.0):
            ok = False
        elif walk_guard is not None and walk_guard.contains(Point(x, z)):
            ok = False
        elif bare_front is not None and bare_front.contains(Point(x, z)):
            ok = False
        if not ok:
            prev = None
            continue
        pbase = terrain_at(x, z, heights, cell_x, cell_z)
        if main:
            height, r0, r1, material = 8.2, 0.14, 0.085, 'pole_concrete'
            poles['concrete'] += 1
        else:
            height, r0, r1, material = 7.4, 0.12, 0.075, 'pole_wood'
            poles['wood'] += 1
        props_kit.add_pole(add_triangle, x, z, pbase, height, r0, r1, material, sides=3)
        lx, lz = -tz, tx
        if not main and ((int((x + 1000) * 31 + (z + 1000) * 17)) & 1):
            arm_y = pbase + height - 0.52
            props_kit.add_crossarm(add_triangle, x, arm_y, z, tx, tz, 0.5, 0.09, 'pole_wood')
            attach = [(x + lx * 0.36, arm_y + 0.04, z + lz * 0.36),
                      (x - lx * 0.36, arm_y + 0.04, z - lz * 0.36)]
        else:
            attach = [(x + lx * 0.17, pbase + height - 0.10, z + lz * 0.17),
                      (x - lx * 0.17, pbase + height - 0.36, z - lz * 0.17)]
        if prev is not None:
            dist_span = math.hypot(x - prev[0], z - prev[1])
            wires = list(zip(prev[2], attach))
            if 10.0 < dist_span < 62.0 and not any(
                wire_crosses_island(ax, az, bx, bz) for (ax, _, az), (bx, _, bz) in wires
            ):
                for k, ((ax, ay, az), (bx, by, bz)) in enumerate(wires):
                    props_kit.add_ribbon(add_triangle, 'wire', ax, ay, az, bx, by, bz,
                                         segments=2, sag=0.52 + 0.08 * k, half_h=0.028)
                poles['spans'] += 1
        prev = (x, z, attach)
        pole_sites.append((x, z))
        cell_add(pole_cell, x, z)
        cell_add(pole_all_cell, x, z)
        # Service drop from a wooden pole to a nearby private house on the same side.
        if not main and poles['drops'] < POLE_DROP_CAP:
            out_x, out_z = lx * side, lz * side
            pseed = (int((x + 2000) * 23 + (z + 2000) * 41)) & 0x7fffffff
            if pseed % 100 < 38:
                best = None
                px0, pz0 = int(x // 20), int(z // 20)
                for ix in range(px0 - 2, px0 + 3):
                    for iz in range(pz0 - 2, pz0 + 3):
                        for pi in plot_cell.get((ix, iz), ()):
                            if pi in used_drop_plots:
                                continue
                            plot = private_plots[pi]
                            dx, dz = plot['cx'] - x, plot['cz'] - z
                            dist = math.hypot(dx, dz)
                            if dist < 8.0 or dist > 30.0:
                                continue
                            if dx * out_x + dz * out_z < 2.0:
                                continue
                            if best is None or dist < best[0]:
                                best = (dist, pi, plot, dx, dz)
                if best is not None:
                    dist, pi, plot, dx, dz = best
                    ux_, uz_ = dx / dist, dz / dist
                    ax = plot['cx'] - ux_ * 4.4
                    az = plot['cz'] - uz_ * 4.4
                    ay = plot.get('base', pbase) + 3.0
                    if wire_crosses_island(x, z, ax, az):
                        continue
                    props_kit.add_ribbon(add_triangle, 'wire', x, pbase + height - 0.35, z,
                                         ax, ay, az, segments=2, sag=0.32, half_h=0.02)
                    used_drop_plots.add(pi)
                    poles['drops'] += 1
print('utility poles', poles, flush=True)

# 3. Benches and litter bins beside apartment entrances.
BENCH_CAP, BIN_CAP = 1000, 750
benches = bins = 0
bench_cell = {}
bin_cell = {}
bench_sites = []
for entry in street_frontage:
    if entry['kind'] not in ('apartments', 'residential', 'dormitory') or entry['floors'] < 4:
        continue
    ring = entry['ring']
    base = entry['base']
    if len(ring) < 4:
        continue
    ecx = sum(p[0] for p in ring) / len(ring)
    ecz = sum(p[1] for p in ring) / len(ring)
    doors = [(e, t, w) for (e, t, w, y0) in entry.get('openings', []) if y0 <= base + 0.4]
    for edge_index, dt, dw in doors:
        if benches >= BENCH_CAP and bins >= BIN_CAP:
            break
        a = ring[edge_index]
        b = ring[(edge_index + 1) % len(ring)]
        ex, ez = b[0] - a[0], b[1] - a[1]
        elen = math.hypot(ex, ez)
        if elen < 5.0:
            continue
        ux, uz = ex / elen, ez / elen
        nx, nz = -uz, ux
        if ((a[0] + b[0]) / 2 - ecx) * nx + ((a[1] + b[1]) / 2 - ecz) * nz < 0:
            nx, nz = -nx, -nz
        door_x, door_z = a[0] + ex * dt, a[1] + ez * dt
        door_along = (dt - 0.5) * elen
        dh = (int(abs(door_x * 37 + door_z * 53)) + edge_index * 11) & 0xffffffff
        dh = (dh * 2654435761) & 0xffffffff
        dh ^= dh >> 15
        sign_b = 1 if (dh & 1) else -1
        s_ben = sign_b * (dw / 2 + 2.1)
        if abs(door_along + s_ben) + 0.9 > elen / 2 - 0.35:
            sign_b = -sign_b
            s_ben = sign_b * (dw / 2 + 2.1)
        if abs(door_along + s_ben) + 0.9 > elen / 2 - 0.35:
            s_ben = None
        if s_ben is not None and (dh >> 3) % 100 < 72 and benches < BENCH_CAP:
            bx = door_x + ux * s_ben + nx * 1.45
            bz = door_z + uz * s_ben + nz * 1.45
            # Backrest sits on the -w side, so w must point away from the wall.
            bux, buz = (-ux, -uz) if (-uz * nx + ux * nz) < 0 else (ux, uz)
            if (rect_clear(bx, bz, bux, buz, 0.95, 0.35)
                    and not near_tree(bx, bz, 1.3) and not car_near(bx, bz, 3.0)
                    and not cell_near(pole_all_cell, bx, bz, 1.5)
                    and not cell_near(bench_cell, bx, bz, 2.2)
                    and not cell_near(bin_cell, bx, bz, 1.2)):
                props_kit.add_bench(add_triangle, bx, bz, bux, buz,
                                    terrain_at(bx, bz, heights, cell_x, cell_z))
                bench_sites.append((bx, bz))
                cell_add(bench_cell, bx, bz)
                benches += 1
        if (dh >> 9) % 100 < 55 and bins < BIN_CAP:
            bin_sign = -sign_b
            s_bin = bin_sign * (dw / 2 + 1.05)
            if abs(door_along + s_bin) + 0.28 < elen / 2 - 0.3:
                qx_ = door_x + ux * s_bin + nx * 0.95
                qz_ = door_z + uz * s_bin + nz * 0.95
                if (rect_clear(qx_, qz_, ux, uz, 0.28, 0.28)
                        and not near_tree(qx_, qz_, 0.9) and not car_near(qx_, qz_, 2.6)
                        and not cell_near(pole_all_cell, qx_, qz_, 1.0)
                        and not cell_near(bench_cell, qx_, qz_, 1.1)
                        and not cell_near(bin_cell, qx_, qz_, 1.0)):
                    props_kit.add_bin(add_triangle, qx_, qz_,
                                      terrain_at(qx_, qz_, heights, cell_x, cell_z), ux, uz)
                    cell_add(bin_cell, qx_, qz_)
                    bins += 1
print('benches', benches, 'bins', bins, flush=True)

# 4. A few street kiosks: by shop frontages first, then on main-street verges.
KIOSK_CAP = 22
K_BODY = ('landmark_trim', 'awning_cream', 'awning_blue', 'awning_green')
K_SIGN = ('awning_red', 'awning_green', 'awning_blue', 'awning_cream')
K_ROOF = ('roof_flat', 'roof_metal', 'roof_gray')
kiosks = 0
kiosk_sites = []
kiosk_cell = {}

def try_kiosk(px, pz, ux, uz, kseed):
    global kiosks
    if kiosks >= KIOSK_CAP:
        return False
    if not rect_clear(px, pz, ux, uz, 1.4, 1.15):
        return False
    if near_tree(px, pz, 2.4) or car_near(px, pz, 3.6):
        return False
    if cell_near(pole_all_cell, px, pz, 2.6) or cell_near(bench_cell, px, pz, 2.2):
        return False
    if cell_near(bin_cell, px, pz, 1.8) or cell_near(kiosk_cell, px, pz, 12.0):
        return False
    if any(math.hypot(px - q[0], pz - q[1]) < 12.0 for q in unique_crossings):
        return False
    if river_limit is not None and river_limit.contains(Point(px, pz)):
        return False
    if near_school(px, pz) or in_sports(px, pz):
        return False
    wx, wz = -uz, ux
    kb = terrain_at(px, pz, heights, cell_x, cell_z)
    for a, b in ((1.25, 1.0), (1.25, -1.0), (-1.25, 1.0), (-1.25, -1.0)):
        if abs(terrain_at(px + ux * a + wx * b, pz + uz * a + wz * b, heights, cell_x, cell_z) - kb) > 0.6:
            return False
    props_kit.add_kiosk(add_triangle, px, pz, ux, uz, kb,
                        K_BODY[kseed % 4], K_ROOF[(kseed >> 2) % 3], K_SIGN[(kseed >> 4) % 4])
    kiosk_sites.append((px, pz))
    cell_add(kiosk_cell, px, pz)
    kiosks += 1
    return True

def orient_front(ux, uz, nx, nz):
    if -uz * nx + ux * nz < 0:
        return -ux, -uz
    return ux, uz

for entry in street_frontage:
    if kiosks >= 16 or entry['kind'] not in SHOP_KINDS or len(entry['ring']) < 3:
        continue
    if near_school(entry['cx'], entry['cz']):
        continue
    edge = frontage_edge(entry['ring'], entry['cx'], entry['cz'])
    if edge is None:
        continue
    dist, ax, az, ex, ez, nx, nz, elen, mx, mz, edge_index = edge
    if elen < 6.0 or dist > 40.0:
        continue
    kseed = (int(abs(mx * 29 + mz * 47)) + edge_index * 5) & 0xffffffff
    kseed = (kseed * 2654435761) & 0xffffffff
    kseed ^= kseed >> 15
    if kseed % 100 >= 48:
        continue
    off = ((kseed >> 5) % 5 - 2) * 0.6
    kx = mx + ex * off + nx * 4.3
    kz = mz + ez * off + nz * 4.3
    kux, kuz = orient_front(ex, ez, nx, nz)
    try_kiosk(kx, kz, kux, kuz, kseed)

if kiosks < 16:
    for rec in way_records:
        if kiosks >= 16 or rec['kind'] not in ('primary', 'secondary', 'tertiary') or len(rec['pts']) < 2:
            continue
        half = rec.get('drawWidth', rec['width']) / 2
        side = way_side(rec, 41)
        for x, z, tx, tz in props_kit.sample_offset_line(rec['pts'], 1300, side * (half + 2.6)):
            if kiosks >= 16:
                break
            kseed = (int(abs(x * 43 + z * 19)) * 2654435761) & 0xffffffff
            kseed ^= kseed >> 15
            kux, kuz = orient_front(tx, tz, side * tz, -side * tx)
            if try_kiosk(x, z, kux, kuz, kseed):
                pass
print('kiosks', kiosks, flush=True)
