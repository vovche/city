# Churches: a tower, spire and cross on every church footprint; a small generic
# church for place-of-worship nodes that have no mapped building.
church_sites = []
church_site_ids = {}
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['id'] in LANDMARK_IDS:
        continue
    if tags.get('amenity') != 'place_of_worship' and tags.get('building') not in ('church', 'chapel', 'cathedral'):
        continue
    poly = None
    point = None
    if element['type'] == 'node':
        point = xy(element['lon'], element['lat'])
    else:
        poly = polygon_from(way_points(element.get('geometry')))
        if poly is not None:
            point = (poly.centroid.x, poly.centroid.y)
    if point is None:
        continue
    if any(math.hypot(point[0] - sx, point[1] - sz) < 25 for sx, sz, _ in church_sites):
        continue
    church_sites.append((point[0], point[1], poly))
    church_site_ids[(point[0], point[1])] = element['id']

for cx, cz, poly in church_sites:
    if poly is not None:
        rect = poly.minimum_rotated_rectangle
        corners = list(rect.exterior.coords)[:-1] if rect.geom_type == 'Polygon' else []
        if len(corners) >= 4:
            ax, az = corners[0]
            bx, bz = corners[1]
            dx, dz = bx - ax, bz - az
            length = math.hypot(dx, dz) or 1.0
            ux, uz = dx / length, dz / length
            rect_long = max(math.hypot(corners[i][0] - corners[(i + 1) % 4][0], corners[i][1] - corners[(i + 1) % 4][1]) for i in range(4))
            tower_x = cx + ux * (rect_long / 2 - 2.4)
            tower_z = cz + uz * (rect_long / 2 - 2.4)
            base = terrain_at(tower_x, tower_z, heights, cell_x, cell_z)
            # WT-75: Uspenska (way/398592579) has no photo, so keep the plain tower but modest.
            tower_h, spire_h = (9.0, 3.2) if church_site_ids.get((cx, cz)) == 398592579 else (11.0, 5.5)
            add_obox('church_wall', tower_x, tower_z, base, base + tower_h, ux, uz, 2.2, 2.2)
            add_spire('church_roof', tower_x, tower_z, base + tower_h, ux, uz, 2.35, spire_h)
            add_cross('church_gold', tower_x, tower_z, base + tower_h + spire_h + 0.1)
            continue
    base = terrain_at(cx, cz, heights, cell_x, cell_z)
    hit = nearest_road(cx, cz, max_dist=80)
    ux, uz = (1.0, 0.0) if hit is None else (hit[4], hit[5])
    nave_x, nave_z = cx - ux * 3.0, cz - uz * 3.0
    add_obox('church_wall', nave_x, nave_z, base, base + 6.5, ux, uz, 7.0, 3.8)
    add_gable('church_roof', nave_x, nave_z, base + 6.5, ux, uz, 7.2, 3.9, 2.8)
    tower_x, tower_z = cx + ux * 6.0, cz + uz * 6.0
    add_obox('church_wall', tower_x, tower_z, base, base + 12, ux, uz, 2.3, 2.3)
    add_spire('church_roof', tower_x, tower_z, base + 12, ux, uz, 2.45, 5.8)
    add_cross('church_gold', tower_x, tower_z, base + 17.9)
print('churches', len(church_sites), flush=True)

# Landmark footprint frame: centroid, long-axis unit vector and half sizes of the OSM minimum rectangle.
def landmark_frame(poly):
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon':
        return None
    corners = list(rect.exterior.coords)[:-1]
    if len(corners) != 4:
        return None
    sides = [math.hypot(corners[(i + 1) % 4][0] - corners[i][0],
                        corners[(i + 1) % 4][1] - corners[i][1]) for i in range(4)]
    index = max(range(4), key=lambda i: sides[i])
    length = sides[index]
    width = min(sides)
    if length < 6 or width < 3:
        return None
    ax, az = corners[index]
    bx, bz = corners[(index + 1) % 4]
    ux, uz = (bx - ax) / length, (bz - az) / length
    c = poly.centroid
    return c.x, c.y, ux, uz, length / 2, width / 2
