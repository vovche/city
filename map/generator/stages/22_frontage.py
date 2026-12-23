# --- street frontage: balconies and shop awnings on the road-facing wall ------
BALCONY_KINDS = {'apartments', 'residential'}
SHOP_KINDS = {'commercial', 'retail', 'shop', 'office', 'kiosk'}
AWNING_MATS = ('awning_red', 'awning_green', 'awning_blue', 'awning_cream')
PLINTH_MATS = ('facade_trim', 'landmark_stone')


def frontage_edge(ring, cx, cz):
    """Longest street-facing wall edge; outward normal and ring edge index included."""
    best = None
    count = len(ring)
    for index in range(count):
        ax, az = ring[index]
        bx, bz = ring[(index + 1) % count]
        ex, ez = bx - ax, bz - az
        length2 = ex * ex + ez * ez
        if length2 < 64.0:
            continue
        mx, mz = (ax + bx) / 2, (az + bz) / 2
        hit = nearest_road(mx, mz, max_dist=60)
        if hit is None or hit[0] > 45:
            continue
        dist = hit[0]
        length = math.sqrt(length2)
        # Balconies and shopfronts belong to the long street facade, not the nearest
        # gable end: prefer length first, distance second.
        key = (round(length, 1), -round(dist, 1))
        if best is None or key > best[0]:
            ux, uz = ex / length, ez / length
            nx, nz = -uz, ux
            if (mx - cx) * nx + (mz - cz) * nz < 0:
                nx, nz = -nx, -nz
            best = (key, dist, ax, az, ux, uz, nx, nz, length, mx, mz, index)
    return None if best is None else best[1:]


def add_balcony(cx, cz, ux, uz, nx, nz, y, half=1.2, depth=1.05,
                kind='open', board_mat='balcony_board'):
    px, pz = cx + nx * depth / 2, cz + nz * depth / 2
    # WT-73: slab = top, underside and the outer edge; every rail is one plane per side
    # instead of a 12-triangle box.
    out = facing_faces(ux, uz, nx, nz)
    add_obox('balcony_slab', px, pz, y - 0.14, y, ux, uz, half, depth / 2, 'tb' + out)
    if kind == 'glazed':
        # Enclosed balcony: one glass plane at the slab edge instead of the rail.
        add_obox('landmark_glass', cx + nx * depth, cz + nz * depth, y, y + 1.02,
                 ux, uz, half, 0.03, out)
        add_obox('facade_trim', cx + nx * depth, cz + nz * depth, y + 1.02, y + 1.12,
                 ux, uz, half, 0.045, out)
    elif kind == 'boarded':
        # Boarded-in balcony: a solid painted front panel (reference sheets show
        # pale, blue-grey and wood-brown infills side by side in one strip).
        add_obox(board_mat, cx + nx * depth, cz + nz * depth, y, y + 1.0,
                 ux, uz, half, 0.04, out)
    else:
        add_obox('balcony_rail', cx + nx * depth, cz + nz * depth, y, y + 1.0, ux, uz, half, 0.045, '+-')
    for side in (-1, 1):
        add_obox('balcony_rail', cx + ux * side * half + nx * depth / 2,
                 cz + uz * side * half + nz * depth / 2, y, y + 1.0, nx, nz, depth / 2, 0.045, '+-')


def storefront_rand(seed, salt):
    """Stable 0..1 jitter so rebuilding the world keeps every shopfront identical."""
    value = (int(seed) * 2654435761 + salt * 40503 + 0x9E3779B9) & 0xFFFFFFFF
    value ^= value >> 15
    value = (value * 2246822519) & 0xFFFFFFFF
    return (value % 10007) / 10007.0


def opening_clear(openings, edge_index, length, t, base):
    """False when a ground-floor kit opening sits too close to a shopfront slot."""
    for open_edge, t_open, width_open, y_open in openings:
        if open_edge != edge_index or y_open > base + 3.0:
            continue
        if abs(t - t_open) * length <= 1.0 + width_open / 2 + 0.5:
            return False
    return True


def storefront_anchor(entry, edge_index, length, base):
    """Pick a free 25%/75% slot for the window+door group, with 40/60 reserves.

    The pair is 4.5 m wide including the awning, so the anchor is clamped away from
    the corners; the actual window/door centres are checked against kit openings.
    """
    openings = entry.get('openings') or []
    seed = int(entry.get('seed') or 0)
    window_side = 1 if seed & 2 else -1
    offsets = (window_side, -window_side)
    margin = 2.28  # half of the 4.5 m awning plus a hair
    low, high = margin / length, 1.0 - margin / length
    preferred = [0.22 + 0.06 * storefront_rand(seed, 1),
                 0.72 + 0.06 * storefront_rand(seed, 2), 0.4, 0.6]
    # Then sweep the frontage in 25 cm steps: dense kit rhythms often leave a free
    # 4.5 m gap somewhere other than the regular quarter points.
    sweep = [0.08 + 0.84 * index / 30 for index in range(31)]
    for slot in preferred + sweep:
        anchor = min(max(slot, low), high)
        if all(opening_clear(openings, edge_index, length,
                             anchor + offset / length, base)
               for offset in offsets):
            return anchor, window_side
    return None


def edge_opening_gaps(entry, edge_index, length, y_max=None, pad=0.20):
    """Along-edge [s0, s1] intervals of every opening on one edge (ALL of them).

    openings are (edge, t, width, y) with t along the edge; y_max keeps only the
    ground-level ones (entrances) when set.
    """
    gaps = []
    for open_edge, t_open, width_open, y_open in entry.get('openings') or []:
        if open_edge != edge_index or (y_max is not None and y_open > y_max):
            continue
        door_s = t_open * length
        gaps.append((door_s - width_open / 2 - pad, door_s + width_open / 2 + pad))
    return gaps


def door_gaps(entry, edge_index, length, base):
    """Entrance gaps on this edge: every door, not just the first (multi-door blocks)."""
    return edge_opening_gaps(entry, edge_index, length, y_max=base + 1.0)


def downpipe_positions(length, gaps, preferred_ts=(0.08, 0.5, 0.92), clearance=0.25):
    """Downpipe spots (m along the edge) near the preferred fractions but off openings.

    The preferred spot moves to the nearest point of a gap-free span; a spot that would
    duplicate a pipe already placed closer than 0.4 m is dropped.
    """
    spans = plinth_spans(length, [(g0 - clearance, g1 + clearance) for g0, g1 in gaps])
    positions = []
    for t in preferred_ts:
        s = t * length
        best, best_dist = None, None
        for s0, s1 in spans:
            if s1 - s0 < 0.4:
                continue
            cand = min(max(s, s0), s1)
            if best_dist is None or abs(cand - s) < best_dist:
                best, best_dist = cand, abs(cand - s)
        if best is None or any(abs(best - p) < 0.4 for p in positions):
            continue
        positions.append(best)
    return positions


def plinth_spans(length, gaps):
    """Split [0, length] around door gaps; overlapping gaps merge naturally."""
    spans = [(0.0, length)]
    for gap0, gap1 in sorted(gaps):
        gap0, gap1 = max(0.0, gap0), min(length, gap1)
        if gap1 <= gap0:
            continue
        next_spans = []
        for start, end in spans:
            if gap1 <= start or gap0 >= end:
                next_spans.append((start, end))
            else:
                if gap0 > start:
                    next_spans.append((start, gap0))
                if gap1 < end:
                    next_spans.append((gap1, end))
        spans = next_spans
    return spans


balconies = 0
awnings = 0
sills = 0
plinths = 0
storefronts = 0
shop_doors = 0
skipped_conflicts = 0
for entry in street_frontage:
    ring = entry['ring']
    edge = frontage_edge(ring, entry['cx'], entry['cz'])
    if edge is None:
        continue
    dist, ax, az, ux, uz, nx, nz, length, mx, mz, edge_index = edge
    if length < 5 or dist > 45:
        continue
    floors = entry['floors']
    base = entry['base']
    seed = int(entry.get('seed') or 0)
    if entry['kind'] in BALCONY_KINDS and floors >= 4 and not entry.get('blockStyle'):
        # Blocks-realism: the reference facades carry balconies in vertical
        # strips, one per entrance section, and every strip mixes open,
        # glazed and boarded units floor by floor (deterministic per seed)
        # instead of a uniform open-rail grid over every bay.
        nsec = max(2, int(round(length / 11.0)))
        board_mats = ('balcony_board', 'facade_trim', 'door_wood')
        for section in range(nsec):
            layout = storefront_rand(seed, 200 + section)
            if layout < 0.20:
                continue  # plain section: windows only, no balcony strip
            half = 1.5 if layout >= 0.80 else 1.2
            depth = 0.8 if floors >= 9 else 1.05
            offset = (-length / 2 + (section + 0.5) * (length / nsec)
                      + (storefront_rand(seed, 100 + section) - 0.5) * 2.0)
            # On short facades the jitter could push the strip past the corner.
            edge_bound = max(0.0, length / 2 - half)
            offset = min(max(offset, -edge_bound), edge_bound)
            for floor in range(1, floors):
                y = base + 3.0 * floor + 0.15
                if y > entry['eave'] - 1.4:
                    break
                roll = storefront_rand(seed, 300 + section * 31 + floor * 7)
                if roll < 0.18:
                    continue  # missing unit in the strip
                if roll < 0.52:
                    kind = 'glazed'
                    board_mat = board_mats[0]
                    bhalf = half
                elif roll < 0.72:
                    kind = 'boarded'
                    board_mat = board_mats[int(
                        storefront_rand(seed, 400 + section * 31 + floor * 7) * 3) % 3]
                    bhalf = half
                else:
                    kind = 'open'
                    board_mat = board_mats[0]
                    bhalf = half
                add_balcony(mx + ux * offset, mz + uz * offset, ux, uz, nx, nz, y,
                            half=bhalf, depth=depth, kind=kind, board_mat=board_mat)
                balconies += 1
    if entry['kind'] in SHOP_KINDS and dist <= 32:
        color = AWNING_MATS[seed % len(AWNING_MATS)]
        for slot in (-0.28, 0.0, 0.28):
            offset = length * slot
            px, pz = mx + ux * offset + nx * 1.1, mz + uz * offset + nz * 1.1
            add_obox(color, px, pz, base + 2.75, base + 2.9, ux, uz, min(2.2, length * 0.12), 0.55,
                     'tb' + facing_faces(ux, uz, nx, nz))
            add_obox('shop_sign', mx + ux * offset + nx * 0.08, mz + uz * offset + nz * 0.08,
                     base + 3.05, base + 3.55, ux, uz, min(1.8, length * 0.10), 0.06,
                     facing_faces(ux, uz, nx, nz))
            awnings += 1
    central = dist <= 35 and math.hypot(entry['cx'] - 573.9, entry['cz'] - 356.9) <= 2500
    if central:
        # The shopfront stands on the ground at this edge, not on the footprint minimum.
        end_x, end_z = ring[(edge_index + 1) % len(ring)]
        front_base = min(terrain_at(ax, az, heights, cell_x, cell_z),
                         terrain_at(end_x, end_z, heights, cell_x, cell_z))
        tall_block = entry['kind'] in BALCONY_KINDS and floors >= 4
        has_awning = entry['kind'] in SHOP_KINDS and dist <= 32
        # Resolve the shopfront before the plinth so the band can break around both
        # the kit entrance and the new shop door.
        shopfront = None
        if (length >= 9 and entry['eave'] - base >= 4.0
                and not tall_block and not has_awning):
            resolved = storefront_anchor(entry, edge_index, length, base)
            if resolved is None:
                skipped_conflicts += 1
            else:
                anchor, window_side = resolved
                shopfront = (anchor, window_side,
                             2.0 + 0.4 * storefront_rand(seed, 3),
                             2.1 + 0.2 * storefront_rand(seed, 4))
        # Real kit doors on this edge (all of them: a multi-door block's later
        # entrances must break the plinth band too, not just the first).
        gaps = door_gaps(entry, edge_index, length, base)
        if shopfront is not None:
            shop_door_s = shopfront[0] * length - shopfront[1] * 1.0
            gaps.append((shop_door_s - 0.85, shop_door_s + 0.85))
        plinth_mat = PLINTH_MATS[seed % len(PLINTH_MATS)]
        for s0, s1 in plinth_spans(length, gaps):
            span = s1 - s0
            if span < 0.4:
                continue
            scx = ax + ux * (s0 + span / 2)
            scz = az + uz * (s0 + span / 2)
            add_obox(plinth_mat, scx + nx * 0.06, scz + nz * 0.06,
                     front_base - 0.05, front_base + 0.85, ux, uz, span / 2, 0.06,
                     't' + facing_faces(ux, uz, nx, nz))
        plinths += 1
        if shopfront is not None:
            anchor, window_side, shop_w, shop_h = shopfront
            shop_color = AWNING_MATS[seed % len(AWNING_MATS)]
            center_s = anchor * length
            cx0, cz0 = ax + ux * center_s, az + uz * center_s
            door_s = center_s - window_side * 1.0
            window_s = center_s + window_side * 1.0
            # One display window, 2.0-2.4 m wide and 2.1-2.3 m tall.
            # Inline the frame/glass: add_window is defined later in the landmark block.
            wy0 = front_base + 0.85
            # WT-73: trim and glass are single street-facing planes.
            out = facing_faces(ux, uz, nx, nz)
            add_obox('landmark_trim', ax + ux * window_s + nx * 0.05,
                     az + uz * window_s + nz * 0.05, wy0, wy0 + shop_h,
                     ux, uz, shop_w / 2 + 0.05, 0.045, out)
            add_obox('landmark_glass', ax + ux * window_s + nx * 0.09,
                     az + uz * window_s + nz * 0.09, wy0 + 0.12,
                     wy0 + shop_h - 0.12, ux, uz, shop_w / 2 - 0.08, 0.035, out)
            # Glazed shop door with a 0.05 m threshold and a 1.4 x 0.28 x 0.16 step.
            dy0 = front_base + 0.05
            add_obox('landmark_trim', ax + ux * door_s + nx * 0.05,
                     az + uz * door_s + nz * 0.05, dy0, dy0 + 2.8,
                     ux, uz, 0.70, 0.045, out)
            add_obox('landmark_glass', ax + ux * door_s + nx * 0.09,
                     az + uz * door_s + nz * 0.09, dy0 + 0.10, dy0 + 2.70,
                     ux, uz, 0.57, 0.035, out)
            add_obox(plinth_mat, ax + ux * door_s + nx * 0.14,
                     az + uz * door_s + nz * 0.14, dy0 - 0.16, dy0,
                     ux, uz, 0.70, 0.14, 't' + out)
            # One 4.5 m awning over the pair, two thin brackets, one 3.0 x 0.5 m sign.
            add_obox(shop_color, cx0 + nx * 0.30, cz0 + nz * 0.30,
                     front_base + 3.0, front_base + 3.15, ux, uz, 2.25, 0.275, 'tb' + out)
            for side in (-1, 1):
                add_obox('balcony_rail', cx0 + ux * side * 2.20 + nx * 0.29,
                         cz0 + uz * side * 2.20 + nz * 0.29,
                         front_base + 2.86, front_base + 3.0, ux, uz, 0.05, 0.26, 'lr')
            add_obox('shop_sign', cx0 + nx * 0.08, cz0 + nz * 0.08,
                     front_base + 3.35, front_base + 3.85, ux, uz, 1.5, 0.06, out)
            storefronts += 1
            shop_doors += 1
        # A cornice and window sills read as a built street even when the atlas wall is flat.
        add_obox('facade_trim', mx + nx * 0.10, mz + nz * 0.10,
                 entry['eave'] - 0.34, entry['eave'] + 0.04, ux, uz, length / 2, 0.16,
                 'tb' + facing_faces(ux, uz, nx, nz))
        count = max(1, int(length // 4.0))
        for floor in range(1, floors):
            y0 = base + 1.4 + floor * 3.0
            if y0 + 1.2 > entry['eave'] - 0.4:
                break
            for item in range(count):
                t = (item + 0.5) / count
                # Position along the chosen edge from its first corner.
                px = ax + ux * (t * length) + nx * 0.09
                pz = az + uz * (t * length) + nz * 0.09
                # Sill: street face and underside; nobody sees the top or the 0.24 m ends.
                add_obox('facade_trim', px, pz, y0 - 0.14, y0, ux, uz, 0.58, 0.12,
                         'b' + facing_faces(ux, uz, nx, nz))
                sills += 1
    if entry['kind'] in BALCONY_KINDS and floors >= 4:
        # Blocks-realism: every tall block gets the yellow gas main along its
        # plinth and downpipes at the section joints; non-central blocks also
        # grow the dark plinth band here (central ones already got theirs).
        end_x, end_z = ring[(edge_index + 1) % len(ring)]
        front_base = min(terrain_at(ax, az, heights, cell_x, cell_z),
                         terrain_at(end_x, end_z, heights, cell_x, cell_z))
        out = facing_faces(ux, uz, nx, nz)
        gaps = door_gaps(entry, edge_index, length, base)
        if not central:
            for s0, s1 in plinth_spans(length, gaps):
                span = s1 - s0
                if span < 0.4:
                    continue
                scx = ax + ux * (s0 + span / 2)
                scz = az + uz * (s0 + span / 2)
                add_obox('block_plinth', scx + nx * 0.05, scz + nz * 0.05,
                         front_base - 0.05, front_base + 0.9, ux, uz, span / 2, 0.05,
                         't' + out)
            plinths += 1
        # The gas main breaks around the entrances like the plinth does: one segment
        # per door-free span instead of a band across every doorway.
        for s0, s1 in plinth_spans(length, gaps):
            span = s1 - s0
            if span < 0.8:
                continue
            sc = s0 + span / 2
            add_obox('gas_pipe', ax + ux * sc + nx * 0.10, az + uz * sc + nz * 0.10,
                     front_base + 1.0, front_base + 1.12, ux, uz,
                     max(0.2, span / 2 - 0.3), 0.05, out + 't')
        # Downpipes dodge every opening (doors and windows), not just the doors:
        # at odd door counts t=0.5 is a doorway, at even counts a window bay.
        all_gaps = edge_opening_gaps(entry, edge_index, length)
        for s in downpipe_positions(length, all_gaps):
            add_obox('fence_metal', ax + ux * s + nx * 0.09,
                     az + uz * s + nz * 0.09,
                     front_base, entry['eave'] - 0.35, ux, uz, 0.05, 0.05, out)
print('street frontage balconies', balconies, 'awnings', awnings, 'sills', sills,
      'plinths', plinths, 'storefronts', storefronts, 'shop_doors', shop_doors,
      'skipped_conflicts', skipped_conflicts, flush=True)
