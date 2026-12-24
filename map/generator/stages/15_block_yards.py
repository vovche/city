# --- apartment-block yard surfaces: parking aprons along the long facades + a driveway to the road
YARD_APRON_M = 4.8
YARD_DRIVE_HALF_M = 1.9
YARD_MIN_AREA_M2 = 24.0
YARD_LIFT = 0.035
yard_candidates = []
if block_polys:
    road_shapes = list(asphalt_parts) if asphalt_parts else []
    road_tree = STRtree(road_shapes) if road_shapes else None
    asphalt_mask = asphalt if asphalt is not None else Polygon()
    yard_building_obstacle = building_union.buffer(0.35)
    water_mask = (unary_union([body['poly'] for body in water_bodies])
                  if water_bodies else Polygon())
    for poly, _height in block_polys:
        if poly.area < 260.0:
            continue
        rect = poly.minimum_rotated_rectangle
        coords = list(rect.exterior.coords)[:-1]
        if len(coords) < 4:
            continue
        edges = [(coords[i], coords[(i + 1) % 4]) for i in range(4)]
        edges.sort(key=lambda e: math.hypot(e[1][0] - e[0][0], e[1][1] - e[0][1]), reverse=True)
        (ax, az), (bx, bz) = edges[0]
        length = math.hypot(bx - ax, bz - az)
        if length < 16.0:
            continue
        short_len = math.hypot(edges[2][1][0] - edges[2][0][0], edges[2][1][1] - edges[2][0][1])
        ux, uz = (bx - ax) / length, (bz - az) / length
        nx, nz = -uz, ux
        cx = sum(pt[0] for pt in coords) / 4.0
        cz = sum(pt[1] for pt in coords) / 4.0
        inset = 2.0
        half_l = length / 2.0 - inset
        aprons = []
        for side in (-1.0, 1.0):
            ox, oz = nx * side, nz * side
            inner = short_len / 2.0
            outer = inner + YARD_APRON_M
            aprons.append(Polygon([
                (cx - ux * half_l + ox * inner, cz - uz * half_l + oz * inner),
                (cx + ux * half_l + ox * inner, cz + uz * half_l + oz * inner),
                (cx + ux * half_l + ox * outer, cz + uz * half_l + oz * outer),
                (cx - ux * half_l + ox * outer, cz - uz * half_l + oz * outer),
            ]))
        corridor = None
        if road_tree is not None:
            road_shape = road_shapes[int(road_tree.nearest(poly))]
            p_block, p_road = nearest_points(poly.exterior, road_shape)
            corridor = LineString([p_block, p_road]).buffer(
                YARD_DRIVE_HALF_M, cap_style=2, join_style=2)
        shape = unary_union(aprons + ([corridor] if corridor is not None else []))
        shape = shape.intersection(poly.buffer(YARD_APRON_M + 10.0))
        shape = shape.difference(yard_building_obstacle).difference(asphalt_mask)
        if not water_mask.is_empty:
            shape = shape.difference(water_mask)
        for part in (shape.geoms if shape.geom_type == 'MultiPolygon' else [shape]):
            if not part.is_empty and part.area >= YARD_MIN_AREA_M2:
                yard_candidates.append(part)
if yard_candidates:
    merged_yards = unary_union(yard_candidates)
    yard_parts = list(merged_yards.geoms) if merged_yards.geom_type == 'MultiPolygon' else [merged_yards]
    yard_area = 0.0
    for part in yard_parts:
        if part.area >= YARD_MIN_AREA_M2:
            drape_polygon('yard_asphalt', part, YARD_LIFT)
            yard_area += part.area
    print('yard surfaces', len(yard_parts), 'polys area m2', round(yard_area), flush=True)
else:
    print('yard surfaces 0 polys', flush=True)
