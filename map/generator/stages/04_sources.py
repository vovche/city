# --- build -------------------------------------------------------------------
print('terrain…', flush=True)
heights, cell_x, cell_z, base = build_terrain()
print('base elevation', base, 'relief', max(max(r) for r in heights), flush=True)

# --- water bodies and the river valley ---------------------------------------
# The DEM is flat in the floodplain, so the OSM water network carves a shallow valley:
# the terrain drops to the water over a bank and the water itself is a flat surface.
osm = json.loads(OSM.read_text())

# WT-77: roads missing from the OSM extract live in `map/sources/roads` (traced from the operator view
# imagery) and join the extract as ordinary highway ways, so asphalt, shoulders, markings,
# bridges and `driveRoads` treat them exactly like mapped ones.
MISSING_SNAP_M = 4.0
_missing_roads = sources.entries('roads')
if _missing_roads:
    _ends = []
    for _el in osm['elements']:
        if _el.get('type') == 'way' and (_el.get('tags') or {}).get('highway'):
            _geo = way_points(_el.get('geometry'))
            if len(_geo) >= 2:
                _ends += [xy(*_geo[0]), xy(*_geo[-1])]
    for _road in _missing_roads:
        _pts = [tuple(point) for point in _road['points']]
        _near = min(_ends, key=lambda e: math.hypot(e[0] - _pts[0][0], e[1] - _pts[0][1]), default=None)
        if _near is not None and math.hypot(_near[0] - _pts[0][0], _near[1] - _pts[0][1]) <= MISSING_SNAP_M:
            _pts[0] = _near  # close the gap so the new road starts exactly on the mapped end
        _tags = {'highway': _road['kind'], 'surface': 'asphalt', 'oneway': 'no', '_material': _road.get('material')}
        if _road.get('name'):
            _tags['name'] = _road['name']
        osm['elements'].append({
            'type': 'way', 'id': _road['osmId'], 'tags': _tags,
            'geometry': [{'lon': lon, 'lat': lat} for lon, lat in (lonlat(x, z) for x, z in _pts)],
        })
    print('missing roads added', len(_missing_roads), flush=True)

# WT-91: buildings absent from the OSM extract live in `map/sources/buildings` (lon/lat footprints,
# negative ids) and join it as ordinary building ways, so footprints, colliders and assets treat
# them exactly like mapped ones.
_missing_buildings = sources.entries('buildings')
for _building in _missing_buildings:
    osm['elements'].append({'type': 'way', 'id': _building['id'], 'tags': _building.get('tags') or {},
                            'geometry': _building['geometry']})
print('missing buildings added', len(_missing_buildings), flush=True)

# WT-112: ground areas missing from the OSM extract (parking lots, yards) live in
# `map/sources/areas`, traced from the operator view; they join the landuse pass like any OSM area.
_missing_areas = sources.entries('areas')
for _area in _missing_areas:
    osm['elements'].append({'type': 'way', 'id': _area['id'], 'tags': _area.get('tags') or {},
                            'geometry': _area['geometry']})
print('missing areas added', len(_missing_areas), flush=True)
_missing_areas_parking = sources.entries('parking')
_missing_areas_canopies = sources.entries('canopies')
