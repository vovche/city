# --- squares of an old quarter ------------------------------------------------------------
# Quarters listed in `oldTown` of map/site.json. Other cities have none.
import old_streets

OLD_QUARTERS = [(Polygon(q['ring']), q.get('maxFloors', 3)) for q in city_site.OLD_TOWN]
OLD_ROUNDABOUT_M = 12.0      # ground beyond the ring road that belongs to its square
OLD_COBBLES = {'sett', 'cobblestone', 'unhewn_cobblestone'}


def in_old_quarter(pts):
    middle = LineString(pts).interpolate(0.5, normalized=True)
    return any(quarter.contains(middle) for quarter, _ in OLD_QUARTERS)


old_squares = []             # (polygon, cobbled)
if OLD_QUARTERS:
    for element in osm['elements']:
        tags = element.get('tags') or {}
        pts = way_points(element.get('geometry')) if element['type'] == 'way' else []
        if len(pts) < 4 or not in_old_quarter([xy(lon, lat) for lon, lat in pts]):
            continue
        ring = Polygon([xy(lon, lat) for lon, lat in pts]).buffer(0)
        if tags.get('junction') == 'roundabout':
            ring = ring.buffer(OLD_ROUNDABOUT_M)
            old_squares.append((ring, tags.get('surface') in OLD_COBBLES))
        elif tags.get('place') == 'square' or tags.get('area:highway') == 'pedestrian':
            old_squares.append((ring, tags.get('surface') in OLD_COBBLES))
        else:
            continue
        print('old square', element['id'], round(ring.area), 'm2, moved up to', round(
            old_streets.level_square(heights, ring, -HALF_X, -HALF_Z, cell_x, cell_z), 2), 'm', flush=True)
