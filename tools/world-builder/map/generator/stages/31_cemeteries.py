# --- cemeteries: brick perimeter wall and dense rows of typical Ukrainian graves ---
# The OSM landuse=cemetery polygons (Myronosytska around the chapel, and the other city
# cemeteries) carry lawn, trees and rows of graves inside a brick wall. Rows run along the
# polygon's long axis with narrow aisles every few rows/columns, as in a real cemetery:
# crosses (some with a little pitched roof), arched steles with photo plates, concrete slabs
# with a small cross, earth/concrete grave beds and occasional low painted-metal plot fences.
CEMETERY_WALL_H_M = 1.35
CEMETERY_WALL_STEP_M = 6.0
CEMETERY_ROW_M = 2.6
CEMETERY_PITCH_M = 1.65
CEMETERY_FILL = 0.68
CEMETERY_AISLE_ROW_EVERY = 5
CEMETERY_AISLE_COL_EVERY = 7
CEMETERY_KEEPOUT_M = 9.0
cemetery_graves = 0
cemetery_wall_panels = 0
# Flat low-cost grave materials (no textures: tiny props, one draw call per slot per tile).
material_colors['grave_stone'] = [0.50, 0.49, 0.45]
material_colors['grave_marble'] = [0.78, 0.77, 0.72]
material_colors['grave_granite'] = [0.035, 0.038, 0.045]
material_colors['grave_metal'] = [0.10, 0.11, 0.13]
material_colors['grave_green'] = [0.035, 0.10, 0.065]
material_colors['grave_photo'] = [0.012, 0.013, 0.016]
material_colors['grave_mound'] = [0.045, 0.060, 0.030]

def cemetery_hash(x, z, salt=0):
    n = (abs(int(round(x * 37.0))) * 73856093 + abs(int(round(z * 53.0))) * 19349663
         + salt * 83492791) & 0xffffffff
    n ^= n >> 13
    n = (n * 1274126177) & 0xffffffff
    n ^= n >> 16
    return n / 4294967295.0

def cemetery_quad(material, p0, p1, p2, p3):
    add_triangle(material, p0, p1, p2)
    add_triangle(material, p0, p2, p3)

cemetery_buildings = prep(building_footprints.buffer(CEMETERY_KEEPOUT_M)) if building_footprints is not None else None

no_graves = clearings.grave_free(city_site.CLEARINGS, SITES, [(pts, width) for _kind, pts, width in road_segments])
no_graves = no_graves and prep(no_graves)

for cemetery_poly in surface_polys['cemetery']:
    if cemetery_poly.is_empty:
        continue
    parts = ([cemetery_poly] if cemetery_poly.geom_type == 'Polygon'
             else [g for g in getattr(cemetery_poly, 'geoms', ()) if g.geom_type == 'Polygon'])
    for part in parts:
        if part.area < 300.0:
            continue
        # Brick perimeter wall, broken at roads/access paths and at the polygon boundary
        # crossings so the grounds stay enterable.
        for ring in [part.exterior, *part.interiors]:
            coords = list(ring.coords)
            for ia in range(len(coords) - 1):
                ax, az = coords[ia]
                bx, bz = coords[ia + 1]
                seg_len = math.hypot(bx - ax, bz - az)
                if seg_len < 0.8:
                    continue
                count = max(1, int(math.ceil(seg_len / CEMETERY_WALL_STEP_M)))
                for k in range(count):
                    t0, t1 = k / count, (k + 1) / count
                    x0 = ax + (bx - ax) * t0
                    z0 = az + (bz - az) * t0
                    x1 = ax + (bx - ax) * t1
                    z1 = az + (bz - az) * t1
                    mx, mz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
                    if abs(mx) >= HALF_X - 1 or abs(mz) >= HALF_Z - 1:
                        continue
                    if blocked(mx, mz) or (asphalt_guard is not None and asphalt_guard.contains(Point(mx, mz))):
                        continue
                    if nearest_road(mx, mz, max_dist=7.5) is not None:
                        continue
                    add_fence_panel('fence_brick', x0, z0, x1, z1, CEMETERY_WALL_H_M)
                    cemetery_wall_panels += 1
        inner = part.buffer(-3.2)
        if inner.is_empty:
            continue
        # Row direction = long side of the polygon's minimum bounding rectangle.
        rect = part.minimum_rotated_rectangle
        rc = list(rect.exterior.coords)[:-1] if rect.geom_type == 'Polygon' else []
        ux, uz = 1.0, 0.0
        if len(rc) == 4:
            best = max((math.hypot(rc[(i + 1) % 4][0] - rc[i][0],
                                   rc[(i + 1) % 4][1] - rc[i][1]), i) for i in range(4))
            if best[0] > 1.0:
                i = best[1]
                dx, dz = rc[(i + 1) % 4][0] - rc[i][0], rc[(i + 1) % 4][1] - rc[i][1]
                ln = math.hypot(dx, dz)
                ux, uz = dx / ln, dz / ln
        vx, vz = -uz, ux
        ext = list(inner.exterior.coords)
        us = [x * ux + z * uz for x, z in ext]
        vs = [x * vx + z * vz for x, z in ext]
        min_u, max_u, min_v, max_v = min(us), max(us), min(vs), max(vs)
        row_i = 0
        row = math.floor(min_v / CEMETERY_ROW_M) * CEMETERY_ROW_M
        while row < max_v:
            row_i += 1
            if row_i % CEMETERY_AISLE_ROW_EVERY == 0:  # transverse aisle
                row += CEMETERY_ROW_M
                continue
            col_i = 0
            col = math.floor(min_u / CEMETERY_PITCH_M) * CEMETERY_PITCH_M
            while col < max_u:
                col_i += 1
                if col_i % CEMETERY_AISLE_COL_EVERY == 0:  # longitudinal aisle
                    col += CEMETERY_PITCH_M
                    continue
                h = cemetery_hash(col, row, 31)
                if h >= CEMETERY_FILL:
                    col += CEMETERY_PITCH_M
                    continue
                ju = col + (cemetery_hash(col, row, 32) - 0.5) * 0.26
                jv = row + (cemetery_hash(col, row, 33) - 0.5) * 0.30
                px = ju * ux + jv * vx
                pz = ju * uz + jv * vz
                foot_x, foot_z = px + vx * 1.6, pz + vz * 1.6
                ok = (abs(px) < HALF_X - 2 and abs(pz) < HALF_Z - 2
                      and inner.contains(Point(px, pz))
                      and inner.contains(Point(foot_x, foot_z))
                      and not blocked(px, pz) and not blocked(foot_x, foot_z)
                      and not near_tree(px, pz, 1.15)
                      and not near_tree(px + vx * 0.8, pz + vz * 0.8, 1.05))
                if ok and cemetery_buildings is not None:
                    if (cemetery_buildings.contains(Point(px, pz))
                            or cemetery_buildings.contains(Point(foot_x, foot_z))):
                        ok = False
                if no_graves is not None and any(no_graves.contains(Point(px + vx * s, pz + vz * s)) for s in (0, 0.8, 1.6)):
                    ok = False
                if not ok:
                    col += CEMETERY_PITCH_M
                    continue
                b0 = terrain_at(px, pz, heights, cell_x, cell_z)
                b1 = terrain_at(px + vx * 0.8, pz + vz * 0.8, heights, cell_x, cell_z)
                b2 = terrain_at(foot_x, foot_z, heights, cell_x, cell_z)
                if max(b0, b1, b2) - min(b0, b1, b2) > 0.45:
                    col += CEMETERY_PITCH_M
                    continue
                base = max(b0, b1, b2) - 0.02

                def gp(uo, vo, y, _px=px, _pz=pz, _ux=ux, _uz=uz, _vx=vx, _vz=vz):
                    return (_px + _ux * uo + _vx * vo, y, _pz + _uz * uo + _vz * vo)

                def bed(material, lift):
                    y = base + lift
                    cemetery_quad(material, gp(-0.40, 0.10, y), gp(0.40, 0.10, y),
                                  gp(0.40, 1.64, y), gp(-0.40, 1.64, y))

                def cross(material, vo=0.0, top=1.28, bar_y=0.82, bar_h=0.14,
                          half=0.055, bar_half=0.34, roof=False):
                    y0 = base + 0.04
                    cemetery_quad(material, gp(-half, vo, y0), gp(half, vo, y0),
                                  gp(half, vo, base + top), gp(-half, vo, base + top))
                    cemetery_quad(material, gp(-bar_half, vo, base + bar_y),
                                  gp(bar_half, vo, base + bar_y),
                                  gp(bar_half, vo, base + bar_y + bar_h),
                                  gp(-bar_half, vo, base + bar_y + bar_h))
                    if roof:
                        ry = base + bar_y + bar_h + 0.05
                        r = bar_half + 0.06
                        depth = 0.22
                        cemetery_quad(material, gp(-r, vo, ry + 0.12), gp(r, vo, ry + 0.12),
                                      gp(r, vo + depth, ry - 0.04), gp(-r, vo + depth, ry - 0.04))
                        cemetery_quad(material, gp(-r, vo, ry + 0.12), gp(-r, vo - depth, ry - 0.04),
                                      gp(r, vo - depth, ry - 0.04), gp(r, vo, ry + 0.12))

                style = cemetery_hash(col, row, 41)
                h_mat = cemetery_hash(col, row, 42)
                h_bed = cemetery_hash(col, row, 43)
                if style < 0.38:
                    # Cross on an earth mound: painted metal, dark iron, or a stone cross.
                    mat = ('grave_green' if h_mat < 0.34 else
                           'grave_metal' if h_mat < 0.74 else 'grave_stone')
                    bed('grave_mound', 0.075)
                    cross(mat, roof=cemetery_hash(col, row, 44) < 0.18)
                    category = 'cross'
                elif style < 0.70:
                    # Arched headstone with dark photo/inscription plate on both faces.
                    mat = ('grave_granite' if h_mat < 0.30 else
                           'grave_marble' if h_mat < 0.62 else 'grave_stone')
                    bed('grave_mound' if h_bed < 0.55 else 'grave_stone', 0.075)
                    yb = base
                    # Rounded-arch headstone: seven-point outline fanned from the lower-left
                    # corner (5 triangles), with a dark photo/inscription plate on both faces.
                    arch = ((-0.30, 0.05), (0.30, 0.05), (0.30, 0.78), (0.21, 0.97),
                            (0.0, 1.08), (-0.21, 0.97), (-0.30, 0.78))
                    a0 = gp(arch[0][0], 0.0, yb + arch[0][1])
                    for ia in range(1, len(arch) - 1):
                        add_triangle(mat, a0,
                                     gp(arch[ia][0], 0.0, yb + arch[ia][1]),
                                     gp(arch[ia + 1][0], 0.0, yb + arch[ia + 1][1]))
                    for vo in (0.012, -0.012):
                        cemetery_quad('grave_photo', gp(-0.17, vo, yb + 0.37),
                                      gp(0.17, vo, yb + 0.37), gp(0.17, vo, yb + 0.72),
                                      gp(-0.17, vo, yb + 0.72))
                    category = 'stela'
                else:
                    # Low concrete/earth bed with a small cross, often inside a painted plot rail.
                    bed('grave_stone' if h_bed < 0.45 else 'grave_mound', 0.095)
                    cross('grave_metal' if h_mat < 0.5 else 'grave_stone',
                          vo=0.22, top=0.98, bar_y=0.60, bar_h=0.12,
                          half=0.045, bar_half=0.25)
                    category = 'slab'
                if cemetery_hash(col, row, 45) < 0.11:
                    rail_mat = 'grave_green' if h_mat < 0.65 else 'grave_metal'
                    ry0, ry1 = base + 0.03, base + 0.46
                    cemetery_quad(rail_mat, gp(-0.47, -0.02, ry0), gp(0.47, -0.02, ry0),
                                  gp(0.47, -0.02, ry1), gp(-0.47, -0.02, ry1))
                    cemetery_quad(rail_mat, gp(-0.47, 1.74, ry0), gp(0.47, 1.74, ry0),
                                  gp(0.47, 1.74, ry1), gp(-0.47, 1.74, ry1))
                    cemetery_quad(rail_mat, gp(-0.47, -0.02, ry0), gp(-0.47, 1.74, ry0),
                                  gp(-0.47, 1.74, ry1), gp(-0.47, -0.02, ry1))
                    cemetery_quad(rail_mat, gp(0.47, -0.02, ry0), gp(0.47, 1.74, ry0),
                                  gp(0.47, 1.74, ry1), gp(0.47, -0.02, ry1))
                cemetery_graves += 1
                col += CEMETERY_PITCH_M
            row += CEMETERY_ROW_M

print('cemeteries', len(surface_polys['cemetery']), 'wall panels', cemetery_wall_panels,
      'graves', cemetery_graves, flush=True)

if sign_face_uvs:
    group_uvs['sign_face'] = sign_face_uvs
if street_uvs:
    group_uvs['street_face'] = street_uvs

# Border colours for the client's horizon skirt, in the order of world.json `horizon.edge`: the
# ground material of the terrain triangle next to each border point, or the fallback colour
# where the imagery stays, smoothed once around so a single triangle does not flash.
HORIZON_STEPS = 70
def border_colour(side, k):
    f = k / HORIZON_STEPS
    if side == 0:
        ix, iz, half = min(int(2 * HALF_X * f / cell_x), GRID - 1), 0, 0
    elif side == 1:
        ix, iz, half = GRID - 1, min(int(2 * HALF_Z * f / cell_z), GRID - 1), 0
    elif side == 2:
        ix, iz, half = min(int(2 * HALF_X * (1 - f) / cell_x), GRID - 1), GRID - 1, 1
    else:
        ix, iz, half = 0, min(int(2 * HALF_Z * (1 - f) / cell_z), GRID - 1), 1
    m = int(candidate_of_slot[2 * (iz * GRID + ix) + half])
    if m < 0:
        return [0.035, 0.08, 0.025]
    named = material_colors.get(str(material_of[m]))
    if named:
        return list(named)
    if material_of[m] == 'green_forest':
        return [0.035, 0.08, 0.025]  # the forest ground of build_glb.py, lit like the terrain
    return [float(v) for v in srgb_to_linear(mean_colour[m])]
edge_colour = np.array([border_colour(side, k) for side in range(4) for k in range(HORIZON_STEPS)])
edge_colour = (np.roll(edge_colour, 1, 0) + 2 * edge_colour + np.roll(edge_colour, -1, 0)) / 4
