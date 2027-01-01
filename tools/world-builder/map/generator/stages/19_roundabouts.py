# Roundabout aprons: fill the wedge gaps between the ring road and its approaches.
roundabout_islands = []
for element in osm['elements']:
    tags = element.get('tags') or {}
    if element['type'] != 'way' or tags.get('junction') != 'roundabout':
        continue
    pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
    if len(pts) < 5:
        continue
    cx = sum(x for x, z in pts) / len(pts)
    cz = sum(z for x, z in pts) / len(pts)
    radius = sum(math.hypot(x - cx, z - cz) for x, z in pts) / len(pts)
    width = ROAD_WIDTH.get(tags.get('highway'), 15)
    inner = max(2.0, radius - width / 2)
    outer = radius + width / 2 + 14.0
    island = Point(cx, cz).buffer(inner)
    roundabout_islands.append(island)
    apron = Point(cx, cz).buffer(outer).difference(island)
    material = 'road_sett' if any(cobbled and square.contains(Point(cx, cz)) for square, cobbled in old_squares) else 'asphalt_plain'
    # 6 mm above the road surface (0.209 for a major road) keeps the apron stable at distance.
    drape_polygon(material, apron, 0.215)
roundabout_island_mask = unary_union(roundabout_islands)
print('roundabout aprons filled', flush=True)
