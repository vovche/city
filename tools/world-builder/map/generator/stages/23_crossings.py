# Crossings from OSM.
SIGN_ASIDE_M = 1.1   # from the drawn edge of the asphalt to the post
CROSSING_SIGN_BACK_M = (3.6, 5.5, 8.0, 11.0)   # farther from the zebra while the place is on asphalt


def sign_side(record):
    return record['drawWidth'] / 2 + SIGN_ASIDE_M


paint_asphalt = ('road_major', 'road_minor', 'road_service', 'road_sett', 'asphalt_plain')
paint_blockers = ('road_dirt', 'road_gravel', 'road_concrete', 'path',
                  'sidewalk', 'shoulder_dirt', 'green_park', 'bridge_concrete', 'sidewalk_pavers')
paint_surfaces = []
for material in paint_asphalt + paint_blockers:
    for triangle in groups.get(material, ()):
        footprint = Polygon([point[::2] for point in triangle])
        if footprint.area < 1e-10:
            continue
        paint_surfaces.append((paint_plane(triangle), material in paint_asphalt, footprint))
paint_surface_tree = STRtree([surface[2] for surface in paint_surfaces])
crossing_points = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] == 'node' and (tags.get('highway') == 'crossing' or 'crossing' in tags):
        crossing_points.append(xy(element['lon'], element['lat']))
    elif element['type'] == 'way' and (tags.get('footway') == 'crossing' or tags.get('highway') == 'crossing'):
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) >= 2:
            crossing_points.append(pts[len(pts) // 2])
unique_crossings = []
for point in crossing_points:
    if all(math.hypot(point[0] - q[0], point[1] - q[1]) > 8 for q in unique_crossings):
        unique_crossings.append(point)
crossing_footprints = []
BARE_GROUND = [Polygon(item['ring']) for item in city_site.BARE]
for point in unique_crossings:
    hit = nearest_road(point[0], point[1], max_dist=18)
    if hit is None:
        continue
    _, rec, px, pz, dx, dz, _ = hit
    width = rec['width']
    crossing_footprints.append(add_zebra(px, pz, dx, dz, width))
    for sign in (1, -1):
        nx, nz = -dx * sign, -dz * sign
        rx, rz = -dz * sign, dx * sign
        side = sign_side(rec)
        places = [(px - dx * sign * back + rx * side, pz - dz * sign * back + rz * side)
                  for back in CROSSING_SIGN_BACK_M]
        place = next((spot for spot in places if off_asphalt(*spot)), None)
        if place is not None and not any(bare.contains(Point(*place)) for bare in BARE_GROUND):
            add_sign(*place, nx, nz, 'crossing', 0.8)
print('crossings', stats['crossings'], flush=True)

# An approach dash can overlap a zebra and extend beyond the rendered road edge.
# Reclip those dashes as well, using only the pieces that survived bridge clearing.
crossing_tree = STRtree(crossing_footprints)
markings = groups.get('road_marking', [])
marking_ids = {id(triangle) for triangle in markings}
replaced = set()
for dash, triangles in lane_dashes:
    crossing_hits = crossing_tree.query(dash, predicate='dwithin', distance=4.2)
    if not len(crossing_hits):
        continue
    if not all(id(triangle) in marking_ids for triangle in triangles):
        continue
    surfaces = visible_paint_surfaces(dash)
    if dash.area - sum(piece.area for _, piece in surfaces) <= 1e-8:
        continue
    replaced.update(id(triangle) for triangle in triangles)
    crossing_area = unary_union([crossing_footprints[i] for i in crossing_hits])
    for plane, piece in surfaces:
        drape_road_paint(piece.difference(crossing_area), plane)
if replaced:
    retained = [(triangle, uv) for triangle, uv in zip(markings, group_uvs['road_marking'])
                if id(triangle) not in replaced]
    groups['road_marking'] = [triangle for triangle, _ in retained]
    group_uvs['road_marking'] = [uv for _, uv in retained]
print('crossing approach dashes clipped', len(replaced) // 2, flush=True)
