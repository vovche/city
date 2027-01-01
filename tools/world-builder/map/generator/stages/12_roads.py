# D6: roads of one class but different surfaces lay in one plane and flickered (dirt/major at
# (221.0, 1246.2), gap 0.000). The surface adds a tie-break below the 1 cm step between classes,
# so a harder / more important surface always lies above the softer one it crosses.
ROAD_SURFACE_LIFT = {
    'path': 0.000, 'sidewalk_pavers': 0.001, 'road_sett': 0.007, 'road_dirt': 0.002, 'road_gravel': 0.004, 'road_concrete': 0.005,
    'road_service': 0.006, 'road_minor': 0.008, 'road_major': 0.009,
}


def road_surface_lift(kind, material):
    """Height above the terrain of the drawn road: class lift + the surface tie-break."""
    return ROAD_LIFT.get(kind, 0.10) + ROAD_SURFACE_LIFT.get(material, 0.0)


LANE_M = 3.5
SIDEWALK_KINDS = {'motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'residential',
                  'unclassified', 'living_street'}
MEDIAN_M = 2.6


def _midline(pa, pb):
    """Midpoints of two parallel polylines: for every vertex of `pa`, the nearest point on `pb`."""
    pb_line = LineString(pb)
    out = []
    for px, pz in pa:
        q = pb_line.interpolate(pb_line.project(Point(px, pz)))
        out.append(((px + q.x) / 2, (pz + q.y) / 2))
    return out


def _offset(pts, distance, side):
    line = LineString(pts).parallel_offset(distance, side)
    if line.is_empty:
        return None
    if line.geom_type == 'MultiLineString':
        line = max(line.geoms, key=lambda part: part.length)
    return [(x, z) for x, z in line.coords]


def divided_road_overrides(elements):
    """WT-74: OSM draws a divided street as two one-way ways, often only ~4 m apart.

    Such a pair is rendered as two real `lanes`-wide carriageways offset from the common midline,
    leaving `MEDIAN_M` for a planted median. Returns ({way id: (points, width)}, [midline points]).
    """
    candidates = []
    for element in elements:
        tags = element.get('tags') or {}
        if element['type'] != 'way' or tags.get('highway') not in SIDEWALK_KINDS:
            continue
        if str(tags.get('oneway', '')) != 'yes':
            continue
        name = (tags.get('name') or '').strip()
        if not name:
            continue
        pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
        if len(pts) < 2:
            continue
        candidates.append({'id': element['id'], 'name': name, 'kind': tags['highway'],
                           'pts': pts, 'lanes': tags.get('lanes')})
    grouped = {}
    for candidate in candidates:
        grouped.setdefault((candidate['name'], candidate['kind']), []).append(candidate)
    overrides, medians = {}, []
    for key in sorted(grouped):
        halves = grouped[key]
        if len(halves) != 2:
            continue
        first, second = halves
        line_a, line_b = LineString(first['pts']), LineString(second['pts'])
        if line_a.centroid.distance(line_b.centroid) > 14:
            continue
        lanes = 2
        for half in halves:
            try:
                lanes = max(1, min(4, int(str(half['lanes'] or 2).split(';')[0])))
            except ValueError:
                pass
        width = lanes * LANE_M
        mid = _midline(first['pts'], second['pts'])
        offset = MEDIAN_M / 2 + width / 2
        left = _offset(mid, offset, 'left')
        right = _offset(mid, offset, 'right')
        if not left or not right:
            continue
        overrides[first['id']] = (left, width)
        overrides[second['id']] = (right, width)
        medians.append(mid)
    return overrides, medians


layout_segments = []
divided_overrides, divided_medians = divided_road_overrides(osm['elements'])
print('divided roads', len(divided_medians), 'medians', flush=True)


def road_width(tags, kind, width):
    """WT-74: a tagged `lanes` wins on the main roads, so a 2-lane carriageway is not 15 m wide."""
    if kind not in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary'):
        return width
    raw = str(tags.get('lanes', '')).split(';')[0].strip()
    try:
        lanes = int(raw)
    except ValueError:
        return width
    if not 1 <= lanes <= 8:
        return width
    return min(max(lanes * LANE_M, 5.0), width)


import viaducts
import walkways
canyon_walks = walkways.read(osm['elements'], xy, RELIEF.get('walks'))
viaduct_roads = []   # ways on high bridges: nothing of them lies on the ground

import street_class

# Main road, street or lane: `street_class` says it from the name, the length and the room between the
# mapped houses. A lane without a surface of its own in OSM or map/sources/streets is packed earth.
street_classes = street_class.classify(
    [{'id': el['id'], 'kind': el['tags']['highway'], 'name': (el['tags'].get('name') or '').strip(),
      'pts': [xy(lon, lat) for lon, lat in way_points(el.get('geometry'))]}
     for el in osm['elements'] if el['type'] == 'way' and 'highway' in (el.get('tags') or {})],
    [poly for poly in building_polys if poly.area > 20])
for _way_id, _choice in STREET_CHOICES.items():
    if _way_id in street_classes and _choice.get('class'):
        street_classes[_way_id].update({'class': _choice['class'], 'why': 'source'})


def street_surface(element, kind, pts):
    """`road_material`, except that a lane nobody describes is earth; an old quarter is paved."""
    tags = element.get('tags') or {}
    lane = street_classes.get(element['id'], {}).get('class') == 'lane'
    if lane and not in_old_quarter(pts) and not tags.get('_material') and not tags.get('surface'):
        return 'road_dirt'
    return road_material(tags, kind, pts)


roads = 0
road_ends = []
road_pieces = []   # (material, lift, plan polygon, road UV fn or None): draped after the loop, see D6
for element in osm['elements']:
    tags = element.get('tags') or {}
    if 'highway' not in tags or element['type'] != 'way':
        continue
    kind = tags['highway']
    lift = ROAD_LIFT.get(kind, 0.10)
    layout_width = ROAD_WIDTH.get(kind, 5)   # class width: what infill and drive use
    if '_widthM' in tags:                    # a city whose houses leave less room than the class
        layout_width = min(layout_width, tags['_widthM'])
    width = road_width(tags, kind, layout_width)
    pts = [xy(lon, lat) for lon, lat in way_points(element.get('geometry'))]
    material = street_surface(element, kind, pts)
    if len(pts) < 2:
        continue
    material = old_quarter_road(material, tags, pts)
    if element['id'] in viaducts.WAYS:
        viaduct_roads.append({'kind': kind, 'id': element['id'], 'name': (tags.get('name') or '').strip(),
                              'pts': pts, 'width': layout_width, 'drawWidth': width})
        layout_segments.append((kind, pts, layout_width))
        continue
    draw_pts, draw_width = divided_overrides.get(element['id'], (pts, width))
    try:
        line = LineString(draw_pts).simplify(0.6)
        road_segments.append((kind, draw_pts, draw_width))
        # Layout keeps the OSM centreline and the class width: infill houses and drive roads were
        # tuned on those, and re-rolling them because a street got narrower would reshape the city.
        layout_segments.append((kind, pts, layout_width))
        name = (tags.get('name') or '').strip()
        # Street records and junctions keep the OSM centreline; only the asphalt is offset.
        way_records.append({'kind': kind, 'id': element['id'], 'name': name, 'pts': pts,
                            'width': layout_width, 'drawWidth': draw_width, 'surface': material,
                            'class': street_classes.get(element['id'], {}).get('class')})
        if name and kind in ('motorway', 'trunk', 'primary', 'secondary', 'tertiary',
                             'residential', 'unclassified', 'living_street', 'pedestrian'):
            named_line = LineString(pts).simplify(2.0)
            coords = [[round(px, 1), round(pz, 1)] for px, pz in named_line.coords]
            if len(coords) >= 2:
                drive_streets.append([name, coords])
        if tags.get('_walk'):                # built on its own bed: 31_walkways.py
            continue
        poly = line.buffer(draw_width / 2, cap_style=2, join_style=2)
        if poly.is_empty:
            continue
        road_uv = (polyline_uv(draw_pts, 4.0, 4.0)
                   if material in ('road_major', 'road_minor', 'road_service', 'road_sett') else None)
        road_pieces.append((material, road_surface_lift(kind, material), poly, road_uv))
        road_ends.append((draw_pts[0], draw_pts[-1], draw_width / 2))
        roads += 1
    except Exception:
        continue


def drape_road_pieces(pieces):
    """D6: drape road polygons; where two surfaces of one class overlap, the higher one wins the plan.

    The 2-9 mm surface tie-break of `road_surface_lift` is below what a 24-bit depth buffer resolves a
    hundred metres out, so the lower surface is also cut out under the higher one: no plan overlap, no flicker.
    Classes are >= 1 cm apart and keep their lift step.
    """
    tree = STRtree([piece[2] for piece in pieces])
    cut = 0
    for material, lift, poly, road_uv in pieces:
        for raw in tree.query(poly, predicate='intersects'):
            other_material, other_lift, other, _ = pieces[int(raw)]
            if other_material == material or not 0 < other_lift - lift < 0.0095:
                continue
            poly = poly.difference(other)
            cut += 1
            if poly.is_empty:
                break
        drape_polygon(material, poly, lift, road_uv if not poly.is_empty else None)
    return cut


import road_joins
road_pieces.extend(list(road_joins.joined_pieces(road_pieces, road_ends)))
print('road surface overlaps cut', drape_road_pieces(road_pieces), flush=True)
print('roads', roads, flush=True)
