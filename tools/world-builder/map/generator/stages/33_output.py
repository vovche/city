# Collider rows of the new Microsoft houses go last, their ids after every existing one.
if microsoft_additions_ids:
    _ms_rows = [drive_buildings[_i] for _i in microsoft_additions_row_indices]
    _ms_row_set = set(microsoft_additions_row_indices)
    drive_buildings[:] = [row for _i, row in enumerate(drive_buildings)
                          if _i not in _ms_row_set] + _ms_rows
    building_ids.extend([None] * (len(drive_buildings) - len(microsoft_additions_ids)
                                   - len(building_ids)))
    building_ids.extend(microsoft_additions_ids)
    print(f'Microsoft additions moved to end: {len(microsoft_additions_ids)} rows, '
          f'buildingIds now {len(building_ids)}', flush=True)

out = {
    'origin': {'lat': LAT0, 'lon': LON0, 'base': base},
    'bounds': {'halfX': HALF_X, 'halfZ': HALF_Z},
    'terrain': {'grid': GRID, 'cellX': cell_x, 'cellZ': cell_z, 'heights': heights},
    'nb3Ranges': site_ranges,
    'groups': [
        {'material': name, 'triangles': tris, **({'uvs': group_uvs[name]} if name in group_uvs else {})}
        for name, tris in groups.items()
    ],
    'materialColors': material_colors,
    'horizonEdge': {'steps': HORIZON_STEPS,
                    'colour': [[round(float(c), 4) for c in rgb] for rgb in edge_colour]},
    'editsSha256': edits_sha256,   # WT-136: sha256 of the session bytes used, None without a session
    'driveBuildings': drive_buildings,
    # Rows appended after the building passes (porches, garages, …) are not editable buildings.
    'infillRegistry': infill_ids.REGISTRY,
    'buildingIds': building_ids + [None] * (len(drive_buildings) - len(building_ids)),
    'riverSkipped': river_skipped, 'riverSetbackM': RIVER_SETBACK_M,
    'buildingAddresses': [building_addresses.get(i) for i in building_ids]
    + [None] * (len(drive_buildings) - len(building_ids)),
    'driveCars': drive_cars,
    # [kind, points, id]: id is `osm/<way id>`, `r/<n>` for a session road or None (WT-136).
    'driveRoads': [
        [rec['kind'], [[round(x, 1), round(z, 1)] for x, z in rec['pts']], road_ref(rec['id'])]
        for rec in way_records + viaduct_roads if rec['kind'] in DRIVE_KINDS and len(rec['pts']) >= 2
    ],
    'driveStreets': drive_streets,
    **({'roadWidths': {road_ref(rec['id']): rec['width'] for rec in way_records}} if city_site.RELIEF else {}),
    # The game keeps the one-way streets of Okhtyrka itself (street-facts.ts).
    **({} if city_site.OKHTYRKA else {'driveOneWay': {
        **traffic_ways.one_way_rows(osm['elements'], road_ref), 'carriageways': viaducts.carriageways(road_ref)}}),
    'driveBumps': drive_bumps,
    'driveRails': embankment_rails,
    'driveBridges': drive_bridges,
    'driveRailings': drive_railings,
    'driveSupports': drive_supports,
    'signalHeads': signal_heads,
    'driveCarStops': drive_car_stops,
    'crossings': crossings_manifest,
    'riverBanks': river_banks,
}
# Tight convex collider parts for concave footprints.  Microsoft houses do not go
# through append_drive_building, so their rings are recovered from the measured files by building id.
_patched_footprints = {}
for _name in ('microsoft-additions.json',) if MICROSOFT else ():
    _path = MEASURED / _name
    for _ident, _record in json.loads(_path.read_text(encoding='utf-8')).items():
        _poly = Polygon([xy(lon, lat) for lon, lat in _record['ring']])
        if not _poly.is_valid:
            _poly = _poly.buffer(0)
        if _poly.geom_type == 'Polygon' and not _poly.is_empty:
            _patched_footprints[_ident] = _poly

drive_building_parts = []
drive_building_footprints = []
for _index, _row in enumerate(out['driveBuildings']):
    if len(_row) < 10:
        continue
    _footprint = drive_row_footprints.get(id(_row))
    if _footprint is None:
        _bid = out['buildingIds'][_index] if _index < len(out['buildingIds']) else None
        if isinstance(_bid, str):
            _footprint = _patched_footprints.get(_bid)
    if _footprint is None:
        continue
    _parts = building_parts.decompose_footprint(
        _footprint, building_parts.TIGHT_RATIO if city_site.RELIEF else building_parts.FILL_RATIO)
    if not _parts:
        continue
    for _part in _parts:
        drive_building_parts.append([_index] + _part)
    _ring = [(round(x, 2), round(z, 2)) for x, z in list(_footprint.exterior.coords)[:-1]]
    drive_building_footprints.append([_index] + [v for point in _ring for v in point])
(ROOT / 'building-footprints.json').write_text(
    json.dumps(drive_building_footprints, separators=(',', ':')))

out['driveBuildingParts'] = drive_building_parts
(ROOT / 'data.json').write_text(json.dumps(out, separators=(',', ':')))
_off_road = road_trees.drop_from_rows(instanced_trees, tree_row_ranges, road_trees.corridors(
    road_segments + [(v['kind'], v['pts'], v['width']) for v in virtual_bridge_roads])
    + road_trees.deck_strips(drive_bridges))
print('trees taken off the roadway', _off_road, flush=True)
_paths = (road_trees.walkways(groups.get('path', []) + groups.get('sidewalk', []) + groups.get('sidewalk_pavers', []))
          + walkway_strips)
_aside = road_trees.move_off_walkways(
    instanced_trees, tree_row_ranges, _paths,
    road_trees.corridors(road_segments) + road_trees.deck_strips(drive_bridges)
    + [poly.buffer(1.0) for poly in building_polys],
    lambda x, z: terrain_at(x, z, heights, cell_x, cell_z))
print('trees moved off paths and pavements %d, dropped %d' % _aside, flush=True)
# A trunk stands neither in a gate nor between a driver and the face of a sign.
SIGN_SIGHT_M, SIGN_SIGHT_HALF_M = 14.0, 1.5
_sight = [LineString([(x, z), (x + nx * SIGN_SIGHT_M, z + nz * SIGN_SIGHT_M)]).buffer(SIGN_SIGHT_HALF_M)
          for x, z, nx, nz, _kind in sign_records]
_at = [(row[0], row[2]) for row in instanced_trees]
_in_the_way = [a or b for a, b in zip(gate_ways.mask(_at), road_trees.on_carriageway(_at, _sight))]
print('trees taken out of gates and off signs', road_trees.drop_mask(instanced_trees, tree_row_ranges, _in_the_way),
      flush=True)
import shoreline
_off_water = road_trees.drop_mask(instanced_trees, tree_row_ranges,
                                 shoreline.submerged_trees(instanced_trees, water_union))
print('trees removed from open water', _off_water, flush=True)
if city_site.RELIEF:
    import model_trees
    _models = {r['id']: r['model'] for r in [*ASSET_RECORDS.values(), *SITE_RECORDS]}
    print('trees removed from under models', road_trees.drop_mask(instanced_trees, tree_row_ranges, model_trees.under(
        instanced_trees, [(_models[p['id']], p) for p in asset_placements])), flush=True)
canopy_stats = {'total': len(instanced_trees), 'used': 0, 'fallback': len(instanced_trees)}
if instanced_trees:
    canopy_chm = fetch_meta_canopy.load_canopy(CANOPY_CHM_PATH)
    if canopy_chm is not None:
        canopy_stats = fetch_meta_canopy.apply_canopy_heights(instanced_trees, canopy_chm)
        _crowns = canopy_stats.pop('heights', [])
        if _crowns:
            canopy_stats['height_mean_m'] = round(sum(_crowns) / len(_crowns), 2)
            canopy_stats['height_min_m'] = round(min(_crowns), 2)
            canopy_stats['height_max_m'] = round(max(_crowns), 2)
    print('canopy trees', canopy_stats, 'chm', str(CANOPY_CHM_PATH), flush=True)
for _tree in city_site.TREES:   # their height is given, so they come after the canopy model
    _species = TREE_SPECIES.index(_tree['species'])
    record_instanced_tree(_tree['x'], terrain_at(_tree['x'], _tree['z'], heights, cell_x, cell_z) - 0.1, _tree['z'],
                          _tree['heightM'] / TREE_SPECIES_BASE_HEIGHT_M[_species], _species, session=True)
trees_doc = {
    'format': 'bell-trees',
    'version': 1,
    'species': list(TREE_SPECIES),
    'trees': instanced_trees,
    'sites': tree_row_ranges,
}
if not validate_trees_doc(trees_doc):
    raise SystemExit('trees.json failed schema validation: '
                     + '; '.join(trees_doc_errors(trees_doc)[:5]))
(ROOT / 'trees.json').write_text(json.dumps(trees_doc, separators=(',', ':')))
assets.write_placements(ROOT / 'assets.json', asset_placements)
print('data bytes', (ROOT / 'data.json').stat().st_size, 'groups', {k: len(v) for k, v in groups.items()})
print('instanced trees', len(instanced_trees), flush=True)
print('session tree clear: generator trees removed', tree_clear_stats['cleared'], 'in', len(edit_tree_clears), 'zone(s)', flush=True)


# The Knezha cinema sign stays in the generator (street-name atlas cell); its dark board is in the asset.
_knezha = next((p for p in asset_placements if p['id'] == 'knezha-cinema'), None)
if _knezha is not None:
    _c, _s = math.cos(_knezha['yaw']), math.sin(_knezha['yaw'])
    # asset-local centre (0, 7.95, -19.4449), normal -z (WT-83 report)
    add_street_quad(_knezha['x'] + _s * 19.4449, _knezha['z'] - _c * 19.4449,
                    _s, -_c, 'КНЕЖА', _knezha['y'] + 7.95, width=8.6, height=1.6)
