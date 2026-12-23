# --- river valley: banks, meadow, shore plants, willows/alders, paths and furniture --------
# (river worker 'river'; see river_valley.py — one procedural pass over the OSM river bodies)
river_banks = river_valley.build({
    'work': ROOT, 'heights': heights, 'cell_x': cell_x, 'cell_z': cell_z,
    'terrain_at': terrain_at, 'half_x': HALF_X, 'half_z': HALF_Z,
    'water_bodies': water_bodies, 'add_triangle': add_triangle, 'group_uvs': group_uvs,
    'road_segments': road_segments, 'drive_kinds': drive_kinds,
    'bridge_records': bridge_records, 'building_union': building_union,
    'surface_polys': surface_polys, 'mapped_forest': mapped_forest,
    'tree_cleared': tree_cleared,   # WT-136: session `clear` zones reach the bank willows/alders
}, instanced_trees=instanced_trees if OKH_INSTANCED_TREES else None,
    instanced_only=OKH_INSTANCED_TREES)

uv_mismatch = [name for name in groups
               if auto_uv_tile(name) is not None and len(group_uvs.get(name, [])) != len(groups[name])]
if uv_mismatch:
    raise SystemExit(f'ground UV buffer mismatch: {uv_mismatch}')
