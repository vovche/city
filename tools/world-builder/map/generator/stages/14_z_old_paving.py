# --- paving and lamps of an old quarter ----------------------------------------------------
# A square is paved from house to house around its lawns; lanterns stand along its streets.
OLD_LAMP_SPACING_M = 34.0
OLD_SQUARE_REACH_M = 9.0      # the mapped edge of a square stops short of the houses
if old_squares:
    _green = [polygon_from(way_points(e.get('geometry'))) for e in osm['elements'] if e['type'] == 'way'
              and ((e.get('tags') or {}).get('leisure') in ('park', 'garden', 'playground')
                   or (e.get('tags') or {}).get('landuse') == 'grass')]
    _taken = unary_union([asphalt, *(p for p in paved_sidewalks), *building_polys, *(p for p in _green if p is not None)])
    _done = None
    for _poly, _cobbled in old_squares:
        _poly = _poly.buffer(OLD_SQUARE_REACH_M, join_style=2)
        _free = _poly.difference(_taken if _done is None else _done.union(_taken)).buffer(-0.02)
        _name = 'road_sett' if _cobbled else 'sidewalk_pavers'
        material_paints[_name] = OLD_PAINTS[_name]
        drape_polygon(_name, _free, 0.07)
        _done = _poly if _done is None else _done.union(_poly)
    print('old squares paved', round(_done.difference(_taken).area), 'm2', flush=True)
