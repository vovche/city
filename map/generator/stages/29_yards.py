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
