# WT-110/WT-112: `edits.json` is an editor session (map/edits.md). Missing or empty file keeps the
# world as is. `buildings[]` entries carry dx/dz (shift of the centre, m), yaw (extra turn, radians,
# counter-clockwise seen from above, i.e. about +y), length/width (outline multipliers, 0.5..2.0),
# wall/roof materials or `remove`; ids are `osm/<way id>`, `infill/<n>` and `edit/<n>`.
# `added` buildings join the OSM pass as ways named by `_editId`, so a later session edits them too.
# `fences` and `trees` are drawn after the street pass. An unknown material fails the build: the
# editor offers the same lists, anything else is a broken session, not something to guess.
# WT-136: version 2 adds `roads[]`, `zones[]` and the tree ops `scatter`/`clear`. The session is
# `edits.json` next to this script, or the file named by `OKHTYRKA_EDITS`; an empty `OKHTYRKA_EDITS`
# (or a missing file) builds the world without a session.
EDIT_WALLS = ['house_brick_red', 'house_brick_white', 'school_blue', 'school_turquoise', 'building_house',
              'building_residential', 'building_apartments', 'building_commercial', 'building_industrial']
EDIT_ROOFS = ['roof_slate', 'roof_slate_dark', 'roof_red', 'roof_brown', 'roof_gray', 'roof_green',
              'roof_metal', 'roof_flat']
EDIT_FENCES = {fence[0]: fence for fence in [
    ('fence_wood', 'fence_wood_dark', 1.3, 'gate_wood'),
    ('fence_metal', 'fence_metal', 1.9, 'gate_metal'),
    ('fence_mesh', 'fence_mesh', 1.5, 'gate_metal'),
    ('fence_brick', 'fence_brick', 1.3, 'gate_wood'),
    ('fence_concrete', 'fence_concrete', 1.8, 'gate_metal'),
    ('fence_blue', 'fence_blue', 1.8, 'gate_metal'),
]}
EDIT_FENCE_POSTS = {'fence_wood': 0.09, 'fence_brick': 0.11, 'fence_concrete': 0.11, 'fence_blue': 0.07,
                    'fence_green': 0.06, 'fence_sheet': 0.07}
EDIT_TREES = ['spruce', 'oak', 'poplar', 'birch', 'linden']   # `add_tree` kinds 0..4
EDIT_SCALE = (0.5, 2.0)
EDIT_ROAD_KINDS = ['residential', 'tertiary', 'unclassified', 'living_street', 'pedestrian', 'service',
                   'track', 'footway']
EDIT_ROAD_SURFACES = ['road_major', 'road_minor', 'road_service', 'road_concrete', 'road_gravel', 'road_dirt',
                      'path']
# ROAD_MAT[kind] for the session kinds (ROAD_MAT is defined later; a check there keeps the copies equal).
EDIT_ROAD_DEFAULT_SURFACE = {
    'residential': 'road_minor', 'tertiary': 'road_minor', 'unclassified': 'road_minor',
    'living_street': 'road_minor', 'pedestrian': 'road_service', 'service': 'road_service',
    'track': 'path', 'footway': 'path'}
EDIT_ZONE_KINDS = ['none', 'parking', 'square', 'park']   # `private` waits for wave B3
# The landuse pass draws nothing for `amenity=parking`/`place=square`; the ground comes from the
# classification of `landuse` polygons. The tags are those of the traced lots in `map/sources/areas`
# (-200001 parking = landuse=industrial, -200002 square = landuse=commercial); `park` is OSM leisure=park.
EDIT_ZONE_TAGS = {'parking': {'landuse': 'industrial'}, 'square': {'landuse': 'commercial'},
                  'park': {'leisure': 'park'}}
EDIT_ROAD_SNAP_M = 4.0        # session road ends join an existing road end this close
EDIT_ROAD_MAX_N = 100000      # r/<n> and z/<n>: n <= 100000 keeps the way id ranges apart (edit/<n> starts at -3000001)
EDIT_ROAD_WAY_ID0 = 400000    # r/<n> -> way id -(400000 + n); missing-roads use -1.., missing-areas -200001..
EDIT_ZONE_WAY_ID0 = 500000    # z/<n> -> way id -(500000 + n)
EDIT_SCATTER_MIN_M = 3.0      # minimum spacing of scattered trees
EDIT_POLY_AREA_M2 = (25.0, 1.0e6)
building_edits = {}
edits_sha256 = None       # hash of the session bytes used (build_world.py checks the copy against it)
added_buildings = []      # (edit id, way id) in file order
edit_fences = []
edit_trees = []
edit_tree_scatters = []   # (id, ring, species index, perHa), sorted by id
edit_tree_clears = []     # (id, ring)
edit_roads_new = []       # (ref id, way id), sorted by n
edit_road_changes = {}    # way id -> {'kind'|'surface'|'fences'|'remove'}
edit_road_fences = {}     # way id of a new road -> [(fence type, weight)]
edit_zones = []           # {'id', 'kind', 'poly'}, sorted by n


def edit_fail(message):
    raise SystemExit(f'session edits: {message}')


def edit_json_object(pairs):
    """json object_pairs_hook: a repeated key is a broken session, never "last value wins"."""
    out = {}
    for key, value in pairs:
        if key in out:
            raise ValueError(f'duplicate key "{key}"')
        out[key] = value
    return out


def edit_fields(row, allowed, where):
    extra = row.keys() - allowed
    if extra:
        edit_fail(f'{where}: unknown fields {sorted(extra)}')
    for field, value in row.items():
        if value is None:
            edit_fail(f'{where}: {field} cannot be null')


def edit_material(value, allowed, field, where):
    if value is None:
        return None
    if not isinstance(value, str) or value not in allowed:
        edit_fail(f'{where}: {field} "{value}" is not in the palette')
    return value


def edit_number(value, field, where):
    if isinstance(value, bool) or not isinstance(value, (int, float)):
        edit_fail(f'{where}: {field} must be a number')
    try:
        finite = math.isfinite(value)
    except OverflowError:
        finite = False
    if not finite:
        edit_fail(f'{where}: {field} must be a number')
    return float(value)


def edit_points(raw, field, low, high, where):
    if not isinstance(raw, list) or not low <= len(raw) <= high:
        edit_fail(f'{where}: {field} must be a list of {low}..{high} [x, z] points')
    out = []
    for point in raw:
        if not isinstance(point, (list, tuple)) or len(point) != 2:
            edit_fail(f'{where}: every point of {field} must be [x, z]')
        out.append([edit_number(point[0], 'x', where), edit_number(point[1], 'z', where)])
    return out


def edit_polygon(raw, where):
    """Ring of a zone/scatter/clear polygon: 3..200 points, simple, 25 m2..1 km2."""
    if not isinstance(raw, list) or not 3 <= len(raw) <= 201:
        edit_fail(f'{where}: poly must be a list of 3..200 [x, z] points')
    ring = edit_points(raw, 'poly', 3, 201, where)
    if len(ring) > 3 and ring[0] == ring[-1]:
        ring.pop()   # a closing point equal to the first one is allowed
    if len(ring) > 200:
        edit_fail(f'{where}: poly must be a list of 3..200 [x, z] points')
    poly = Polygon(ring)
    if not poly.is_valid:
        edit_fail(f'{where}: poly must be a simple polygon (no self-intersection)')
    if not EDIT_POLY_AREA_M2[0] <= poly.area <= EDIT_POLY_AREA_M2[1]:
        edit_fail(f'{where}: poly area {poly.area:.1f} m2 is outside 25 m2..1 km2')
    return ring


def edit_section(edits, name):
    """A section of the session: absent = empty; otherwise a list of objects, else a refusal (no traceback)."""
    rows = edits.get(name, [])
    if not isinstance(rows, list) or not all(isinstance(row, dict) for row in rows):
        edit_fail(f'section "{name}" must be a list of objects')
    return rows


def edit_way_number(text):
    """Integer of a canonical decimal id part ("1001", "-5"); None for anything else (01001, +5, Arabic digits)."""
    if not isinstance(text, str) or not text.isascii():
        return None
    try:
        number = int(text)
    except ValueError:
        return None
    return number if str(number) == text else None


def edit_fence_mix(raw, where):
    """`fences` of a road: fence type -> weight >= 0, at least one > 0 (as in street-overrides.json)."""
    if not isinstance(raw, dict) or not raw:
        edit_fail(f'{where}: fences must be an object {{fence type: weight}}')
    mix = {}
    for name, weight in raw.items():
        if name not in EDIT_FENCES:
            edit_fail(f'{where}: fence type "{name}" is not one of {sorted(EDIT_FENCES)}')
        if edit_number(weight, f'fences.{name}', where) < 0:
            edit_fail(f'{where}: fence weight of "{name}" must be >= 0')
        if weight > 0:
            mix[name] = float(weight)   # weight 0 = never, as street-overrides.json drops it
    if not mix:
        edit_fail(f'{where}: fences needs at least one weight above 0')
    return sorted(mix.items())


def edit_ring_geometry(ring):
    """Closed lon/lat ring of a world-metre ring, for a synthetic OSM way."""
    out = [dict(zip(('lon', 'lat'), lonlat(x, z))) for x, z in ring]
    out.append(dict(out[0]))
    return out


def scatter_points(edit_id, ring, per_ha):
    """Deterministic points of a `scatter` entry: seed = crc32 of the id, dart throwing with a
    minimum spacing of EDIT_SCATTER_MIN_M, target count = area * perHa (obstacles are skipped later)."""
    poly = Polygon(ring)
    prepared = prep(poly)
    rng = random.Random(zlib.crc32(edit_id.encode('utf-8')))
    want = int(round(poly.area / 10000.0 * per_ha))
    minx, minz, maxx, maxz = poly.bounds
    cell = EDIT_SCATTER_MIN_M
    grid = {}
    out = []
    for _ in range(want * 40 + 40):
        if len(out) >= want:
            break
        x, z = round(rng.uniform(minx, maxx), 2), round(rng.uniform(minz, maxz), 2)
        if not prepared.contains(Point(x, z)):
            continue
        ix, iz = int(x // cell), int(z // cell)
        if any(math.hypot(x - qx, z - qz) < cell
               for jx in (ix - 1, ix, ix + 1) for jz in (iz - 1, iz, iz + 1)
               for qx, qz in grid.get((jx, jz), ())):
            continue
        grid.setdefault((ix, iz), []).append((x, z))
        out.append((x, z))
    return out


try:
    _edits_bytes = edits.session_bytes()
except ValueError as exc:
    edit_fail(exc)
if _edits_bytes is not None:
    edits_sha256 = hashlib.sha256(_edits_bytes).hexdigest()
    try:
        _edits = json.loads(_edits_bytes.decode('utf-8'), object_pairs_hook=edit_json_object)
    except (ValueError, RecursionError) as exc:
        edit_fail(f'invalid JSON: {exc}')
    if not isinstance(_edits, dict):
        edit_fail('expected a JSON object')
    edit_fields(_edits, {'format', 'version', 'base', 'buildings', 'added', 'fences', 'trees', 'roads', 'zones'}, 'session')
    if 'base' in _edits:
        _base = _edits['base']
        if not isinstance(_base, dict) or not isinstance(_base.get('worldHash'), str):
            edit_fail('base must contain a string worldHash')
        edit_fields(_base, {'worldHash'}, 'base')
    _version = _edits.get('version')
    if _edits.get('format') != 'bell-okhtyrka.edits' or type(_version) is not int or _version not in (1, 2):
        edit_fail('expected format "bell-okhtyrka.edits", version 1 or 2')
    _way_ids = {_el['id'] for _el in osm['elements'] if _el.get('type') == 'way'}
    if _version == 1:
        for _section in ('roads', 'zones'):
            if _section in _edits:
                edit_fail(f'section "{_section}" needs version 2')
    for _e in edit_section(_edits, 'buildings'):
        _id = _e.get('id')
        _where = f'building {_id}'
        if not isinstance(_id, str) or not _id:
            edit_fail(f'{_where}: expected a string id')
        _prefix, _, _suffix = _id.partition('/')
        _n = edit_way_number(_suffix)
        if _prefix not in ('osm', 'infill', 'edit') or _n is None or (_prefix != 'osm' and _n <= 0):
            edit_fail(f'{_where}: expected osm/<way id>, infill/<n> or edit/<n>')
        if _id in building_edits:
            edit_fail(f'duplicate id {_id}')
        if 'remove' in _e:
            if _e['remove'] is not True or set(_e) != {'id', 'remove'}:
                edit_fail(f'{_where}: remove must be true and the only field')
        else:
            edit_fields(_e, {'id', 'dx', 'dz', 'yaw', 'length', 'width', 'wall', 'roof'}, _where)
        edit_material(_e.get('wall'), EDIT_WALLS, 'wall', _where)
        edit_material(_e.get('roof'), EDIT_ROOFS, 'roof', _where)
        for _field in ('dx', 'dz', 'yaw', 'length', 'width'):
            if _field in _e:
                edit_number(_e[_field], _field, _where)
        building_edits[_e['id']] = _e
    _seen = set(building_edits)
    for _a in edit_section(_edits, 'added'):
        _id = _a.get('id')
        _where = f'added {_id}'
        edit_fields(_a, {'id', 'x', 'z', 'yaw', 'length', 'width', 'levels', 'wall', 'roof'}, _where)
        _n = edit_way_number(_id[5:]) if isinstance(_id, str) and _id.startswith('edit/') else None
        if _n is None or _n <= 0:
            edit_fail(f'{_where}: id must be edit/<n>')
        if _id in _seen:
            edit_fail(f'duplicate id {_id}')
        _seen.add(_id)
        _x = edit_number(_a.get('x'), 'x', _where)
        _z = edit_number(_a.get('z'), 'z', _where)
        _yaw = edit_number(_a.get('yaw', 0.0), 'yaw', _where)
        _l = edit_number(_a.get('length'), 'length', _where)
        _w = edit_number(_a.get('width'), 'width', _where)
        if not (4.0 <= _l <= 80.0 and 4.0 <= _w <= 80.0):
            edit_fail(f'{_where}: length and width must be 4..80 m')
        _levels = _a.get('levels', 1)
        if type(_levels) is not int or not 1 <= _levels <= 12:
            edit_fail(f'{_where}: levels must be an integer 1..12')
        _tags = {'building': 'house' if _levels <= 1 else 'yes', 'building:levels': str(_levels),
                 '_editId': _id, '_editKind': 'added'}
        if edit_material(_a.get('wall'), EDIT_WALLS, 'wall', _where):
            _tags['_wall'] = _a['wall']
        if edit_material(_a.get('roof'), EDIT_ROOFS, 'roof', _where):
            _tags['_roof'] = _a['roof']
        _c, _sn = math.cos(_yaw), math.sin(_yaw)
        _ring = []
        for _lx, _lz in ((-_l / 2, -_w / 2), (_l / 2, -_w / 2), (_l / 2, _w / 2), (-_l / 2, _w / 2)):
            _rx = _lx * _c + _lz * _sn
            _rz = -_lx * _sn + _lz * _c
            _lon, _lat = lonlat(_x + _rx, _z + _rz)
            _ring.append({'lon': _lon, 'lat': _lat})
        _ring.append(dict(_ring[0]))
        _way_id = -3000000 - _n
        if _way_id in _way_ids:
            edit_fail(f'{_where}: synthetic way id {_way_id} already exists')
        _way_ids.add(_way_id)
        osm['elements'].append({'type': 'way', 'id': _way_id, 'tags': _tags, 'geometry': _ring})
        added_buildings.append((_id, _way_id))
    for _f in edit_section(_edits, 'fences'):
        _where = f'fence {_f.get("id")}'
        edit_fields(_f, {'id', 'type', 'pts', 'height'}, _where)
        if not isinstance(_f.get('id'), str) or not _f['id'] or _f['id'] in _seen:
            edit_fail(f'{_where}: id must be a unique non-empty string')
        _seen.add(_f['id'])
        if not isinstance(_f.get('type'), str) or _f['type'] not in EDIT_FENCES:
            edit_fail(f'{_where}: type must be one of {sorted(EDIT_FENCES)}')
        _pts = edit_points(_f.get('pts'), 'pts', 2, 400, _where)
        if any(math.hypot(b[0] - a[0], b[1] - a[1]) < 0.3 for a, b in zip(_pts, _pts[1:])):
            edit_fail(f'{_where}: points closer than 0.3 m')
        edit_fences.append({'type': _f['type'], 'pts': _pts, 'height': max(0.5, min(
            3.0, edit_number(_f.get('height', EDIT_FENCES[_f['type']][2]), 'height', _where)))})
    _tree_fields = {
        'add': {'id', 'op', 'x', 'z', 'kind'},
        'clear': {'id', 'op', 'poly'},
        'scatter': {'id', 'op', 'poly', 'kind', 'perHa'},
    }
    for _t in edit_section(_edits, 'trees'):
        _where = f'tree {_t.get("id")}'
        _op = _t.get('op')
        if _op not in (('add', 'scatter', 'clear') if _version == 2 else ('add',)):
            edit_fail(f'{_where}: op must be one of ' + ('"add", "scatter", "clear"' if _version == 2 else '"add"'))
        edit_fields(_t, _tree_fields[_op] | ({'scale'} if _op == 'add' else set()), _where)
        if not isinstance(_t.get('id'), str) or not _t['id']:
            edit_fail(f'{_where}: {_op} needs an id')
        if _t['id'] in _seen:
            edit_fail(f'{_where}: duplicate id')
        _seen.add(_t['id'])
        if _op == 'add':
            if _t.get('kind') not in EDIT_TREES:
                edit_fail(f'{_where}: kind must be one of {EDIT_TREES}')
            edit_trees.append((edit_number(_t.get('x'), 'x', _where), edit_number(_t.get('z'), 'z', _where),
                               EDIT_TREES.index(_t['kind']),
                               *([max(0.4, min(3.0, edit_number(_t['scale'], 'scale', _where)))] if 'scale' in _t else [])))
            continue
        _ring = edit_polygon(_t.get('poly'), _where)
        if _op == 'clear':
            edit_tree_clears.append((_t['id'], _ring))
            continue
        if _t.get('kind') not in EDIT_TREES:
            edit_fail(f'{_where}: kind must be one of {EDIT_TREES}')
        if edit_number(_t.get('perHa'), 'perHa', _where) != int(_t['perHa']) or not 10 <= _t['perHa'] <= 400:
            edit_fail(f'{_where}: perHa must be an integer 10..400')
        edit_tree_scatters.append((_t['id'], _ring, EDIT_TREES.index(_t['kind']), int(_t['perHa'])))
    edit_tree_scatters.sort(key=lambda item: item[0])
    edit_tree_clears.sort(key=lambda item: item[0])

    # roads[]: `r/<n>` adds a way, `osm/<way id>` changes or removes an existing highway way.
    _highway_counts = {}
    for _el in osm['elements']:
        if _el.get('type') == 'way' and (_el.get('tags') or {}).get('highway'):
            _highway_counts[_el['id']] = _highway_counts.get(_el['id'], 0) + 1
    _road_ids = set()
    _new_roads = []
    for _r in edit_section(_edits, 'roads'):
        _id = _r.get('id')
        _where = f'road {_id}'
        if not isinstance(_id, str) or _id in _road_ids:
            edit_fail(f'{_where}: id must be a unique string')
        _road_ids.add(_id)
        if _id.startswith('r/'):
            _num = edit_way_number(_id[2:])
            if _num is None or not 1 <= _num <= EDIT_ROAD_MAX_N:
                edit_fail(f'{_where}: id must be r/<n> with n 1..{EDIT_ROAD_MAX_N}')
            if _r.get('kind') not in EDIT_ROAD_KINDS:
                edit_fail(f'{_where}: kind must be one of {EDIT_ROAD_KINDS}')
            if 'remove' in _r:
                edit_fail(f'{_where}: remove is for osm/<way id> only')
            edit_fields(_r, {'id', 'kind', 'pts', 'surface', 'name', 'fences'}, _where)
            _pts = edit_points(_r.get('pts'), 'pts', 2, 400, _where)
            if any(math.hypot(b[0] - a[0], b[1] - a[1]) < 1.0 for a, b in zip(_pts, _pts[1:])):
                edit_fail(f'{_where}: neighbouring points closer than 1 m')
            if 'surface' in _r and _r['surface'] not in EDIT_ROAD_SURFACES:
                edit_fail(f'{_where}: surface must be one of {EDIT_ROAD_SURFACES}')
            if 'name' in _r and (not isinstance(_r['name'], str) or len(_r['name']) > 80):
                edit_fail(f'{_where}: name must be a string of at most 80 characters')
            _mix = edit_fence_mix(_r['fences'], _where) if 'fences' in _r else None
            _new_roads.append((_num, _id, _r, _pts, _mix))
            continue
        _way = edit_way_number(_id[4:]) if _id.startswith('osm/') else None
        if _way is None:
            edit_fail(f'{_where}: id must be r/<n> or osm/<way id>')
        _count = _highway_counts.get(_way, 0)
        if _count == 0:
            edit_fail(f'{_where}: unknown way id (no highway way {_way})')
        if _count > 1:
            edit_fail(f'{_where}: ambiguous way id ({_count} highway ways have id {_way})')
        _change = {}
        if 'remove' in _r:
            if _r['remove'] is not True or set(_r) - {'id', 'remove'}:
                edit_fail(f'{_where}: remove must be true and the only field')
            _change['remove'] = True
        else:
            _extra = set(_r) - {'id', 'kind', 'surface', 'fences'}
            if _extra:
                edit_fail(f'{_where}: fields {sorted(_extra)} cannot change an existing road')
            if 'kind' in _r:
                if _r['kind'] not in EDIT_ROAD_KINDS:
                    edit_fail(f'{_where}: kind must be one of {EDIT_ROAD_KINDS}')
                _change['kind'] = _r['kind']
            if 'surface' in _r:
                if _r['surface'] not in EDIT_ROAD_SURFACES:
                    edit_fail(f'{_where}: surface must be one of {EDIT_ROAD_SURFACES}')
                _change['surface'] = _r['surface']
            if 'fences' in _r:
                _change['fences'] = edit_fence_mix(_r['fences'], _where)
        if not _change:
            edit_fail(f'{_where}: nothing to change (give kind, surface, fences or remove)')
        edit_road_changes[_way] = _change
    # New roads join the extract as ordinary highway ways; both ends snap to a mapped end <= 4 m away.
    _ends = []
    for _el in osm['elements']:
        if _el.get('type') == 'way' and (_el.get('tags') or {}).get('highway') \
                and not edit_road_changes.get(_el['id'], {}).get('remove'):
            _geo = way_points(_el.get('geometry'))
            if len(_geo) >= 2:
                _ends += [xy(*_geo[0]), xy(*_geo[-1])]
    for _n, _id, _r, _pts, _mix in sorted(_new_roads, key=lambda item: item[0]):
        _pts = [list(point) for point in _pts]
        for _k in (0, -1):
            _near = min(_ends, key=lambda e: math.hypot(e[0] - _pts[_k][0], e[1] - _pts[_k][1]), default=None)
            if _near is not None and math.hypot(_near[0] - _pts[_k][0], _near[1] - _pts[_k][1]) <= EDIT_ROAD_SNAP_M:
                _pts[_k] = [_near[0], _near[1]]
        if any(math.hypot(b[0] - a[0], b[1] - a[1]) < 1.0 for a, b in zip(_pts, _pts[1:])):
            edit_fail(f'road {_id}: after the end snap neighbouring points are closer than 1 m')
        _kind = _r['kind']
        _tags = {'highway': _kind, 'surface': 'asphalt', 'oneway': 'no', '_editId': _id,
                 '_material': _r.get('surface') or EDIT_ROAD_DEFAULT_SURFACE[_kind]}
        if _r.get('name'):
            _tags['name'] = _r['name']
        _way_id = -(EDIT_ROAD_WAY_ID0 + _n)
        if _way_id in _way_ids:
            edit_fail(f'road {_id}: synthetic way id {_way_id} already exists')
        _way_ids.add(_way_id)
        osm['elements'].append({
            'type': 'way', 'id': _way_id, 'tags': _tags,
            'geometry': [{'lon': lon, 'lat': lat} for lon, lat in (lonlat(x, z) for x, z in _pts)]})
        edit_roads_new.append((_id, _way_id))
        if _mix:
            edit_road_fences[_way_id] = _mix

    # zones[]: `none` feeds no-infill, the others join the landuse pass as OSM areas.
    _zone_ids = set()
    _zone_rows = []
    for _z in edit_section(_edits, 'zones'):
        _id = _z.get('id')
        _where = f'zone {_id}'
        if not isinstance(_id, str) or _id in _zone_ids:
            edit_fail(f'{_where}: id must be a unique string')
        _zone_ids.add(_id)
        _num = edit_way_number(_id[2:]) if _id.startswith('z/') else None
        if _num is None or not 1 <= _num <= EDIT_ROAD_MAX_N:
            edit_fail(f'{_where}: id must be z/<n> with n 1..{EDIT_ROAD_MAX_N}')
        if set(_z) - {'id', 'kind', 'poly'}:
            edit_fail(f'{_where}: unknown fields {sorted(set(_z) - {"id", "kind", "poly"})}')
        if _z.get('kind') == 'private':
            edit_fail(f'{_where}: kind "private" is not supported yet (planned for wave B3: infill with plot/fences)')
        if _z.get('kind') not in EDIT_ZONE_KINDS:
            edit_fail(f'{_where}: kind must be one of {EDIT_ZONE_KINDS}')
        _zone_rows.append((_num, _id, _z['kind'], edit_polygon(_z.get('poly'), _where)))
    _zone_rows.sort(key=lambda item: item[0])
    for _a, _b in ((a, b) for i, a in enumerate(_zone_rows) for b in _zone_rows[i + 1:]):
        if Polygon(_a[3]).intersection(Polygon(_b[3])).area > 1e-6:
            edit_fail(f'zone {_b[1]}: overlaps zone {_a[1]}')
    for _n, _id, _kind, _ring in _zone_rows:
        edit_zones.append({'id': _id, 'kind': _kind, 'poly': _ring})
        if _kind in EDIT_ZONE_TAGS:
            _way_id = -(EDIT_ZONE_WAY_ID0 + _n)
            if _way_id in _way_ids:
                edit_fail(f'zone {_id}: synthetic way id {_way_id} already exists')
            _way_ids.add(_way_id)
            osm['elements'].append({'type': 'way', 'id': _way_id,
                                    'tags': dict(EDIT_ZONE_TAGS[_kind], _editId=_id),
                                    'geometry': edit_ring_geometry(_ring)})
    print('edits', len(building_edits), 'added', len(added_buildings), 'fences', len(edit_fences),
          'trees', len(edit_trees), 'scatter', len(edit_tree_scatters), 'clear', len(edit_tree_clears),
          'roads new', len(edit_roads_new), 'changed', len(edit_road_changes), 'zones', len(edit_zones),
          flush=True)

def edit_is_removable(edit):
    return bool(edit.get('remove'))

def edit_scale(edit):
    """length/width multipliers of a session entry, clamped to EDIT_SCALE."""
    out = []
    for field in ('length', 'width'):
        value = edit.get(field)
        if value is None:
            out.append(1.0)
            continue
        value = edit_number(value, field, 'building ' + str(edit.get('id')))
        out.append(min(EDIT_SCALE[1], max(EDIT_SCALE[0], value)))
    return tuple(out)

def stretch_along_long_side(poly, sx, sz):
    """Scale the outline along the long and the short side of its own bounding box (about the centre):
    `length` stretches the long side of the outline, `width` the short one."""
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon':
        return affinity.scale(poly, xfact=sx, yfact=sz, origin='centroid')
    corners = list(rect.exterior.coords)[:-1]
    sides = [math.hypot(corners[(i + 1) % len(corners)][0] - corners[i][0],
                        corners[(i + 1) % len(corners)][1] - corners[i][1]) for i in range(len(corners))]
    i = sides.index(max(sides))
    degrees = math.degrees(math.atan2(corners[i][1] - corners[(i + 1) % len(corners)][1],
                                      corners[i][0] - corners[(i + 1) % len(corners)][0]))
    centre = poly.centroid
    flat = affinity.rotate(poly, degrees, origin=centre)
    flat = affinity.scale(flat, xfact=sx, yfact=sz, origin=centre)
    return affinity.rotate(flat, -degrees, origin=centre)

def apply_edit(poly, edit):
    """Stretch the outline by its length/width multipliers, then shift it by dx/dz and turn it by yaw
    about its centroid (+y axis, so counter-clockwise on the map where x is east and z is south)."""
    yaw = edit.get('yaw') or 0.0
    sx, sz = edit_scale(edit)
    if sx != 1.0 or sz != 1.0:
        poly = stretch_along_long_side(poly, sx, sz)
    c, s = math.cos(yaw), math.sin(yaw)
    ux, uz = turn_uxz(poly.centroid.x, poly.centroid.y, yaw)
    return affinity.affine_transform(poly, [c, s, -s, c, poly.centroid.x - ux + (edit.get('dx') or 0.0),
                                            poly.centroid.y - uz + (edit.get('dz') or 0.0)])

def turn_uxz(ux, uz, yaw):
    """`apply_edit` for a unit axis (no shift)."""
    c, s = math.cos(yaw), math.sin(yaw)
    return (ux * c + uz * s, -ux * s + uz * c)
