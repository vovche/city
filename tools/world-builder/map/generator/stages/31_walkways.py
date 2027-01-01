# --- walkways of a canyon: paths on a level bed, stairs with steps and handrails (walkway_builder.py) ----
WALKWAY_CLEAR_M = 0.9        # room a trunk or a bush keeps from a narrow path, or its crown hides it
walkway_strips = []
if canyon_walks:
    import walkway_builder
    import walkway_rails
    material_colors.update(walkway_rails.COLORS)
    # A river bank is drawn above the bare ground (river_bank.py); its profile is in the terrain of relief.py.
    _walks = walkway_builder.Builder(add_triangle, mesh_height, walk_streets)
    for _record in bridge_records:           # the railing of a stair opens where a bridge begins
        _at = np.array([p[:3] for p in _record['samples']])
        _line = LineString(_at[:, :2])
        _walks.know(None, _line, _record['half_w'], [_line.project(Point(p)) for p in _at[:, :2]], _at[:, 2])
    _walks.build_all(canyon_walks)
    drive_bridges.extend(_walks.decks)
    drive_buildings.extend(_walks.solids)
    walkway_strips = [walk.strip(WALKWAY_CLEAR_M) for walk in canyon_walks]
    print('walkways', len(canyon_walks), 'stairs', sum(walk.steps for walk in canyon_walks),
          'decks', len(_walks.decks), 'solids', len(_walks.solids), flush=True)
