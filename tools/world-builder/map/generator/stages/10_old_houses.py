# --- old town houses ----------------------------------------------------------
# Quarters listed in `oldTown` of map/site.json: plastered stone houses in rows (old_houses.py) in
# place of the blocks and cottages of a Soviet town. Other cities have no such quarters.
import old_houses

OLD_NOT_HOUSES = {'church', 'cathedral', 'chapel', 'ruins', 'greenhouse', 'garage', 'garages', 'roof', 'industrial'}
OLD_STREETS = {'primary', 'secondary', 'tertiary', 'residential', 'unclassified', 'living_street', 'pedestrian', 'service'}
OLD_STREET_M = 24.0
OLD_PAVEMENT_M = 14.0        # a footway this close to the middle of a street is its pavement
OLD_MIN_AREA = 28.0          # smaller ones are booths and sheds
old_houses_built = 0
_old_streets = _old_neighbours = None
if OLD_QUARTERS:
    _old_ways = [e for e in osm['elements']
              if e['type'] == 'way' and (e.get('tags') or {}).get('highway') in OLD_STREETS and len(e.get('geometry') or ()) > 1]
    _old_streets = old_streets.street_tree([way_points(e['geometry']) for e in _old_ways], xy)
    _old_central = [e['tags'].get('surface') in ('sett', 'cobblestone', 'paving_stones')
                    or e['tags']['highway'] in ('pedestrian', 'living_street') for e in _old_ways]
    _shapes = [(e['id'], polygon_from(way_points(e.get('geometry')))) for e in osm['elements']
               if e['type'] == 'way' and 'building' in (e.get('tags') or {})]
    _shapes = [(i, p) for i, p in _shapes if p is not None]
    _old_neighbours = STRtree([p for _, p in _shapes])


def old_row_colours():
    """One pass in id order keeps even a chain of repainted neighbours distinct."""
    colours, avoid = {}, {}
    for number, poly in sorted(_shapes, key=lambda pair: pair[0]):
        if not any(q.contains(poly.representative_point()) for q, _ in OLD_QUARTERS):
            continue
        earlier = set()
        for index in _old_neighbours.query(poly.buffer(.7)):
            other, shape = _shapes[index]
            if other in colours and poly.distance(shape) <= .7:
                earlier.add(colours[other])
        avoid[number] = earlier
        colours[number] = old_houses.wall_colour(number, earlier)
    return avoid


if OLD_QUARTERS:
    _old_avoid = old_row_colours()


def add_old_house(poly, element, tags, kind):
    """Draws a house of an old quarter; False when the building is none."""
    global old_houses_built
    if poly.geom_type != 'Polygon' or poly.area < 4 or kind in OLD_NOT_HOUSES or '_stone' in tags \
            or tags.get('amenity') == 'place_of_worship':
        return False
    limit = next((most for quarter, most in OLD_QUARTERS if quarter.contains(poly.representative_point())), None)
    if limit is None:
        return False
    levels = None
    if '_guessedLevels' not in tags and tags.get('building:levels'):
        levels = max(1, round(float(str(tags['building:levels']).split(';')[0])))
        if levels > limit:
            return False
    ring = [(round(x, 2), round(z, 2)) for x, z in list(poly.exterior.coords)[:-1]]
    beside = [q for q in _old_neighbours.geometries.take(_old_neighbours.query(poly.buffer(1.0)))
              if q.intersection(poly).area < 0.5 * poly.area]

    def outside(a, b, metres):
        length = math.dist(a, b)
        return Point((a[0] + b[0]) / 2 - (b[1] - a[1]) / length * metres, (a[1] + b[1]) / 2 + (b[0] - a[0]) / length * metres)

    def shared(a, b):
        return any(q.distance(outside(a, b, 0.4)) < 0.3 for q in beside)

    def street(a, b):
        point = outside(a, b, 0.5)
        near = _old_streets.query_nearest(point, max_distance=OLD_STREET_M)
        if not len(near):
            return 0
        to = nearest_points(_old_streets.geometries[near[0]], point)[0]
        # The street lies before the wall, not beside or behind the house.
        ahead = outside(a, b, 1.5)
        dx, dz = ahead.x - point.x, ahead.y - point.y
        return int(dx * (to.x - point.x) + dz * (to.y - point.y) > 0.45 * math.hypot(to.x - point.x, to.y - point.y))

    long = max(math.dist(a, b) for a, b in zip(ring, ring[1:] + ring[:1]))
    mesh = old_houses.Flat()
    near = _old_streets.query_nearest(poly, max_distance=OLD_STREET_M)
    central = any(_old_central[i] for i in near)
    spec = old_houses.guess(element['id'], poly.area, long, levels, avoid=_old_avoid.get(element['id'], ()), central=central)
    if poly.area < OLD_MIN_AREA:
        spec.update(floors=[2.7], chimneys=0, socle=0.15, cornice=0.15, arch=0.0)
    spec['peeling'] = city_site.OLD_TOWN_LOOKS.get('peeling')
    foot, floor, eave, top = old_houses.house(
        mesh, ring, spec, lambda x, z: terrain_at(x, z, heights, cell_x, cell_z), street, shared)
    for name, rows in mesh.groups.items():
        # The scan of a wall in a tile follows the map: such faces carry no coordinates.
        # Panes of `landmark_glass` get their frames from the shader.
        surface, _, paint = name.partition('__')
        name = '__'.join(p for p in (city_site.OLD_TOWN_LOOKS.get(surface, surface), paint) if p)
        flat = 'landmark_glass' if name.startswith('glass') else name if name.startswith('metal') else f'far_{name}'
        if '__' in flat:
            material_paints[flat] = name.rsplit('__', 1)[1]
        for tri in rows:
            add_triangle(flat, *tri)
    corners = list(poly.minimum_rotated_rectangle.exterior.coords)[:-1]
    append_drive_building([round(v, 2) for pair in corners[:4] for v in pair] + [round(foot + 0.8, 2), round(eave, 2)], poly)
    old_houses_built += 1
    return True


material_paints = {}
OLD_PAINTS = {'road_sett': '6f6b64', 'sidewalk_pavers': '8f7268'}


def old_pavement(tags, pts):
    """A footway without a recorded surface along a street, not a trail in the canyon."""
    middle = LineString(pts).interpolate(0.5, normalized=True)
    return tags.get('highway') == 'footway' and not tags.get('surface') and len(
        _old_streets.query_nearest(middle, max_distance=OLD_PAVEMENT_M)) > 0


def old_quarter_road(material, tags, pts):
    """The streets of an old quarter keep the cobbles that OpenStreetMap records; its paths are paved."""
    if material in ('path', 'road_concrete') and tags.get('highway') != 'steps' and in_old_quarter(pts) and (
            tags.get('surface') in ('paving_stones', 'concrete', 'asphalt', *OLD_COBBLES)
            or old_pavement(tags, pts)
            or any(square.contains(LineString(pts).interpolate(0.5, normalized=True)) for square, _ in old_squares)):
        material_paints['sidewalk_pavers'] = OLD_PAINTS['sidewalk_pavers']
        return 'sidewalk_pavers'
    if tags.get('surface') not in OLD_COBBLES or not material.startswith('road_') or not in_old_quarter(pts):
        return material
    material_paints['road_sett'] = OLD_PAINTS['road_sett']
    return 'road_sett'


def old_quarter_sidewalk(pts):
    if not in_old_quarter(pts):
        return 'sidewalk'
    material_paints['sidewalk_pavers'] = OLD_PAINTS['sidewalk_pavers']
    return 'sidewalk_pavers'
