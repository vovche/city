LANDUSE_MAT = {
    'forest': 'green_forest', 'grass': 'green_grass', 'meadow': 'green_grass', 'cemetery': 'green_cemetery',
    'residential': 'ground_residential', 'industrial': 'ground_industrial', 'retail': 'ground_residential',
    'commercial': 'ground_residential', 'farmland': 'green_grass',
}
land = 0
# WT-130: a sports ground from `map/sources/sports-grounds` draws its own surface (pitch, track, court);
# the flat green polygon would cover the track.
SPORTS_GROUND_IDS = {g['id'] for g in sources.entries('sports-grounds') if g.get('surface')}
KNOWN_WATERS = [item['wayId'] for item in city_site.WATERS]
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'way' or not any(k in tags for k in ('landuse', 'leisure', 'natural')):
        continue
    if f"osm:{element['id']}" in SPORTS_GROUND_IDS:
        continue
    if tags.get('natural') == 'water':
        material = 'water'
    elif 'landuse' in tags:
        material = LANDUSE_MAT.get(tags['landuse'], 'green_grass')
    elif tags.get('leisure') in ('park', 'garden', 'pitch', 'playground', 'sports_centre'):
        material = 'green_park'
    else:
        continue
    poly = polygon_from(way_points(element.get('geometry')))
    if not poly:
        continue
    if material == 'ground_residential':
        residential_polys.append(poly)
    if tags.get('landuse') == 'farmland':
        farmland_polys.append(poly)
    elif tags.get('landuse') in ('meadow', 'grass'):
        surface_polys['grass'].append(poly)
    elif tags.get('landuse') == 'cemetery':
        surface_polys['cemetery'].append(poly)
    elif tags.get('leisure') in ('park', 'garden') and 'landuse' not in tags:
        surface_polys['park'].append(poly)
    if material == 'ground_industrial' or tags.get('landuse') in (
            'railway', 'construction', 'brownfield', 'quarry', 'landfill', 'garages', 'military'):
        urban_land_polys.append(poly)
    if material in ('green_forest', 'green_park', 'green_grass', 'green_cemetery'):
        green_polys.append((material, poly))
    if material == 'water' and element['id'] in KNOWN_WATERS:
        continue
    if material != 'water':
        land += 1
        continue
    body = water_by_id.get(element['id'])
    for triangle in triangulate_geometry(poly):
        a, b, c = triangle
        add_triangle(material,
            (a[0], body['level_at'](a[0], a[1]) + 0.02 if body is not None else terrain_at(a[0], a[1], heights, cell_x, cell_z) + 0.25, a[1]),
            (b[0], body['level_at'](b[0], b[1]) + 0.02 if body is not None else terrain_at(b[0], b[1], heights, cell_x, cell_z) + 0.25, b[1]),
            (c[0], body['level_at'](c[0], c[1]) + 0.02 if body is not None else terrain_at(c[0], c[1], heights, cell_x, cell_z) + 0.25, c[1]))
    land += 1
print('land/water', land, flush=True)

# rivers as buffered lines
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'way' or 'waterway' not in tags or tags.get('waterway') not in ('river', 'stream', 'canal'):
        continue
    if element['id'] in okhtyrka_ids or element['id'] in KNOWN_WATERS:
        continue
    pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
    if len(pts) < 2:
        continue
    width = city_site.RIVER['widthM'] if tags['waterway'] == 'river' else tags.get('_widthM', 5)
    try:
        poly = LineString(pts).buffer(width / 2, cap_style=2, join_style=2)
        if not city_site.OKHTYRKA:      # Okhtyrka's package is cut by the game
            poly = poly.intersection(box(-HALF_X, -HALF_Z, HALF_X, HALF_Z))
        body = water_by_id.get(element['id'])
        for triangle in triangulate_geometry(poly):
            a, b, c = triangle
            add_triangle('water',
                (a[0], body['level_at'](a[0], a[1]) + 0.02 if body is not None else terrain_at(a[0], a[1], heights, cell_x, cell_z) + 0.25, a[1]),
                (b[0], body['level_at'](b[0], b[1]) + 0.02 if body is not None else terrain_at(b[0], b[1], heights, cell_x, cell_z) + 0.25, b[1]),
                (c[0], body['level_at'](c[0], c[1]) + 0.02 if body is not None else terrain_at(c[0], c[1], heights, cell_x, cell_z) + 0.25, c[1]))
    except Exception:
        pass

if merged_river is not None:
    for triangle in triangulate_geometry(merged_river['poly']):
        a, b, c = triangle
        add_triangle('water',
            (a[0], merged_river['level_at'](a[0], a[1]) + 0.02, a[1]),
            (b[0], merged_river['level_at'](b[0], b[1]) + 0.02, b[1]),
            (c[0], merged_river['level_at'](c[0], c[1]) + 0.02, c[1]))

# A pond and its brooks are one plate with common corners: the game tells a river from a still pond with
# duckweed by the shape of the plate (water-kinds.ts).
_plates = []
for item in sorted(city_site.WATERS, key=lambda item: 'ring' not in item):
    body = water_by_id[item['wayId']]
    poly = body['poly']
    for k, (other, other_body) in enumerate(_plates):
        poly = poly.difference(other)
        _plates[k] = shapely.snap(other, poly, 0.05), other_body
    _plates.append((poly, body))
for poly, body in _plates:
    for triangle in triangulate_geometry(poly):
        add_triangle('water', *[(x, body['level_at'](x, z) + 0.02, z) for x, z in triangle])
