# --- trees where the canopy height map shows crowns -----------------------------------------
# A town whose green slopes nobody has mapped as woods: a tree under every top of the measured
# canopy. The species are a guess, the places and the heights (33_output.py) are not.
import thickets

MEASURED_TREE_MIN_M = 4.0
MEASURED_BUSH_MIN_M = 1.6   # lower crowns are thickets: the game grows bushes on them
BUSH_CELLS = 2              # one bush at most per square of so many cells of the canopy map
if city_site.CANOPY_TREES:
    _chm = fetch_meta_canopy.load_canopy(CANOPY_CHM_PATH, required=True)
    _h, _step = np.asarray(_chm['chm'], float), _chm['step']
    _padded = np.pad(_h, 1)
    _top = _h >= MEASURED_TREE_MIN_M
    for _dj in (0, 1, 2):
        for _di in (0, 1, 2):
            _top &= _h >= _padded[_dj:_dj + _h.shape[0], _di:_di + _h.shape[1]]
    _j, _i = np.nonzero(_top)
    _xs, _zs = _chm['x0'] + (_i + 0.5) * _step, _chm['z0'] + (_j + 0.5) * _step
    _water = unary_union([body['poly'] for body in water_bodies])
    _decks = [LineString(r['pts']).buffer(r['width'] / 2 + 3) for r in viaduct_roads]
    _bare = [Polygon(item['ring']) for item in city_site.BARE]
    _taken = unary_union([road_union_infill, building_union.buffer(1.5), _water.buffer(1.0), *_decks, *_bare])
    shapely.prepare(_water)
    shapely.prepare(_taken)
    _free = ((np.maximum(np.abs(_xs), np.abs(_zs)) < HALF_X - 4)
             & ~shapely.intersects_xy(_taken, _xs, _zs))
    _tall = _h[_j, _i]
    _cells = {}
    for _row in instanced_trees:
        _cells.setdefault((int(_row[0] // 8), int(_row[2] // 8)), []).append((_row[0], _row[2]))
    _before = len(instanced_trees)
    for _k in np.lexsort((_xs, _zs, -_tall)):
        if not _free[_k]:
            continue
        _x, _z = float(_xs[_k]), float(_zs[_k])
        _room = min(7.5, max(4.0, 0.42 * _tall[_k]))
        _ci, _cj = int(_x // 8), int(_z // 8)
        if any(math.hypot(_x - a, _z - b) < _room for di in (-1, 0, 1) for dj in (-1, 0, 1)
               for a, b in _cells.get((_ci + di, _cj + dj), ())):
            continue
        # Willows by the water, else the broadleaves of a warm limestone slope.
        _pick = (int(_x * 7.3) * 73856093 ^ int(_z * 5.9) * 19349663) % 100
        _wet = shapely.dwithin(_water, Point(_x, _z), 14)
        _species = 5 if _wet and _pick < 60 else 4 if _pick < 38 else 1 if _pick < 68 else 3 if _pick < 88 else 2
        if record_instanced_tree(_x, terrain_at(_x, _z, heights, cell_x, cell_z) - 0.1, _z, 1.0, _species):
            _cells.setdefault((_ci, _cj), []).append((_x, _z))
    print('measured trees', len(instanced_trees) - _before, 'of', len(_xs), 'tops', flush=True)
    # Young trees come before the bushes: each kind of place is one run of rows.
    _thickets = [row for row in thickets.places(city_site.THICKETS, RELIEF['walls'], city_site.CLIFF_THICKETS)
                 if max(abs(row[0]), abs(row[1])) < HALF_X - 4 and not shapely.intersects_xy(_taken, row[0], row[1])]

    def plant_thicket(rows, room, species):
        for x, z, tall in rows:
            ci, cj = int(x // 8), int(z // 8)
            if any(math.hypot(x - a, z - b) < room for di in (-1, 0, 1) for dj in (-1, 0, 1)
                   for a, b in _cells.get((ci + di, cj + dj), ())):
                continue
            ground = terrain_at(x, z, heights, cell_x, cell_z) - 0.1
            if record_instanced_tree(x, ground, z, tall / 10.2, species(x, z)):
                _cells.setdefault((ci, cj), []).append((x, z))
    plant_thicket([t for t in _thickets if t[2] >= thickets.TREE_M], 3.6, lambda x, z: 1 if int(x * 7) % 3 else 4)
    _before = len(instanced_trees)
    _low = np.where((_h >= MEASURED_BUSH_MIN_M) & (_h < MEASURED_TREE_MIN_M), _h, 0.0)
    for _j0 in range(0, _h.shape[0] - 1, BUSH_CELLS):
        for _i0 in np.nonzero(_low[_j0:_j0 + BUSH_CELLS].max(axis=0).reshape(-1, BUSH_CELLS).max(axis=1))[0]:
            _block = _low[_j0:_j0 + BUSH_CELLS, _i0 * BUSH_CELLS:(_i0 + 1) * BUSH_CELLS]
            _dj, _di = np.unravel_index(int(_block.argmax()), _block.shape)
            _x = float(_chm['x0'] + (_i0 * BUSH_CELLS + _di + 0.5) * _step)
            _z = float(_chm['z0'] + (_j0 + _dj + 0.5) * _step)
            if max(abs(_x), abs(_z)) > HALF_X - 4 or shapely.intersects_xy(_taken, _x, _z):
                continue
            _ci, _cj = int(_x // 8), int(_z // 8)
            if any(math.hypot(_x - a, _z - b) < 2.5 for di in (-1, 0, 1) for dj in (-1, 0, 1)
                   for a, b in _cells.get((_ci + di, _cj + dj), ())):
                continue
            record_instanced_tree(_x, terrain_at(_x, _z, heights, cell_x, cell_z) - 0.1, _z,
                                  float(_block.max()) / 10.2, 1)
    plant_thicket([t for t in _thickets if t[2] < thickets.TREE_M], 1.9, lambda x, z: 1)
    for _record in SITE_RECORDS:                         # bushes that belong to a model
        for _x, _z, _tall in (_record['site'] or {}).get('bushes', ()):
            record_instanced_tree(_x, terrain_at(_x, _z, heights, cell_x, cell_z) - 0.1, _z, _tall / 10.2, 1, session=True)
    note_tree_rows('bush', _before)
    print('measured bushes', len(instanced_trees) - _before, flush=True)
