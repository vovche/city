"""WT-110/WT-112/WT-136 probes for `edits.json` (docs/edits.md, E1 + E2 + v2): plain python, no pytest, no full build.

    python map/tests/test_edits.py [package/world.json]

Runs the loader and geometry helpers taken from `build_data.py` and the WT-108 road guard taken from
`build_world.py` against small fixtures; with a package's `world.json` path it also checks the `buildingIds`
contract of a real build.
"""
import ast
import hashlib
import json
import math
import os
import random
import subprocess
import sys
import tempfile
import types
import zlib
from pathlib import Path

from shapely.geometry import Point, Polygon
from shapely.prepared import prep

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
import edits  # noqa: E402
import infill_ids  # noqa: E402


def load_defs(filename, names, namespace):
    """Execute only the named module-level defs of a generator script (it is not importable)."""
    text = build_data.source() if filename == 'build_data.py' else (HERE / filename).read_text(encoding='utf-8')
    tree = ast.parse(text)
    nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in names]
    assert len(nodes) == len(names), (filename, [n.name for n in nodes])
    exec(compile(ast.Module(body=nodes, type_ignores=[]), filename, 'exec'), namespace)
    return namespace


def xy_fixture(lon, lat):
    return ((lon - 34.8868923) * 70000.0, (50.3115386 - lat) * 110574.0)


def lonlat_fixture(x, z):
    return (34.8868923 + x / 70000.0, 50.3115386 - z / 110574.0)


def way_points_fixture(geometry):
    return [(p['lon'], p['lat']) for p in geometry or [] if 'lon' in p]


def highway_way(way_id, kind, pts):
    return {'type': 'way', 'id': way_id, 'tags': {'highway': kind},
            'geometry': [{'lon': lon, 'lat': lat} for lon, lat in (lonlat_fixture(x, z) for x, z in pts)]}


def load_edits(text, elements=None, env=None):
    """The loader block of `build_data.py` (WT-110, WT-136), pointed at a temporary directory.

    `elements` is the OSM extract the session meets; `env` is the value of `OKHTYRKA_EDITS`
    (None = the file with `text`)."""
    src = (HERE / 'stages/05_session_edits.py').read_text(encoding='utf-8')
    saved = os.environ.pop('OKHTYRKA_EDITS', None)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            session = Path(tmp) / 'session.json'
            if text is not None:
                session.write_text(text, encoding='utf-8')
            os.environ['OKHTYRKA_EDITS'] = str(session) if env is None else env
            ns = {'Path': Path, 'hashlib': hashlib, 'json': json, 'math': math, 'os': os, 'random': random, 'zlib': zlib,
                  'Polygon': Polygon, 'Point': Point, 'prep': prep,
                  '__file__': str(Path(tmp) / 'build_data.py'),
                  'osm': {'elements': list(elements or [])},
                  'affinity': __import__('shapely.affinity', fromlist=['affinity']),
                  'edits': edits, 'lonlat': lonlat_fixture, 'xy': xy_fixture, 'way_points': way_points_fixture}
            exec(compile(src, '05_session_edits.py', 'exec'), ns)
            return ns
    finally:
        os.environ.pop('OKHTYRKA_EDITS', None)
        if saved is not None:
            os.environ['OKHTYRKA_EDITS'] = saved


def road_guard(data):
    """`build_world.py` up to the GLB read (the WT-108 guard), with no exceptions file."""
    src = (HERE / 'build_world.py').read_text(encoding='utf-8')
    start, end = src.index('ROAD_CLASS_WIDTH = {'), src.index('_road_hits = buildings_on_roads(data)')
    ns = {'data': data, 'json': json, 'math': math, 'sources': types.SimpleNamespace(entries=lambda kind: [])}
    exec(compile(src[start:end], 'build_world.py[guard]', 'exec'), ns)
    return ns['buildings_on_roads'](data)


def square(cx, cz, half=4.0):
    return Polygon([(cx - half, cz - half), (cx + half, cz - half), (cx + half, cz + half), (cx - half, cz + half)])


V2_HEAD = '{"format": "bell-okhtyrka.edits", "version": 2'
SQUARE_30 = [[0, 0], [30, 0], [30, 30], [0, 30]]


def probes_v2(check):
    """WT-136: roads[], zones[], trees scatter/clear, `roadIds`, `edits.applied.json`."""
    ways = [highway_way(1001, 'residential', [(0, 0), (100, 0)]),
            highway_way(1002, 'tertiary', [(100, 0), (200, 0)]),
            highway_way(-1, 'service', [(500, 500), (560, 500)])]

    def doc(**sections):
        return json.dumps(dict({'format': 'bell-okhtyrka.edits', 'version': 2}, **sections))

    def load(text, **kw):
        return load_edits(text, ways, **kw)

    def refused(label, text, fragment=None, elements=None):
        try:
            load_edits(text, ways if elements is None else elements)
            check(label, False, 'accepted')
        except SystemExit as exc:
            message = str(exc)
            check(label, fragment is None or fragment in message, message.split(': ', 1)[-1][:90])

    example = (HERE.parent / 'tests/edits.example.json').read_text(encoding='utf-8')
    got = load_edits(example, [highway_way(182494127, 'residential', [(1694, 640), (1700, 650)]),
                               highway_way(269388973, 'residential', [(2081, 760), (2107, 768)]),
                               highway_way(300642130, 'service', [(748, 933), (732, 1029)])])
    check('example v2: every section loads (road, 2 road changes, 4 zones, scatter, clear)',
          len(got['edit_roads_new']) == 1 and set(got['edit_road_changes']) == {182494127, 269388973}
          and [z['kind'] for z in got['edit_zones']] == ['none', 'parking', 'square', 'park']
          and len(got['edit_tree_scatters']) == 1 and len(got['edit_tree_clears']) == 1 and len(got['edit_trees']) == 1)

    # versions: 1 and 2 load, 3 does not; a v1 file keeps its world and may not carry v2 sections
    check('v2: a file without v2 sections is the same world as v1',
          load(doc())['osm']['elements'] == ways and load(doc())['building_edits'] == {})
    refused('v2: version 3 refused', '{"format": "bell-okhtyrka.edits", "version": 3}', 'version 1 or 2')
    refused('v2: roads in a v1 file refused', '{"format": "bell-okhtyrka.edits", "version": 1, "roads": []}', 'needs version 2')
    refused('v2: scatter in a v1 file refused', '{"format": "bell-okhtyrka.edits", "version": 1, "trees": ['
            '{"id": "t/1", "op": "scatter", "poly": [[0,0],[30,0],[30,30]], "kind": "oak", "perHa": 50}]}', 'op must be')

    # env var: replaces edits.json; empty value or a missing file = no session
    check('env: OKHTYRKA_EDITS="" ignores edits.json', load(doc(trees=[{"id": "t/1", "op": "add", "x": 1, "z": 1, "kind": "oak"}]),
          env='')['edit_trees'] == [])
    with tempfile.TemporaryDirectory() as tmp:
        other = Path(tmp) / 'session.json'
        other.write_text(doc(trees=[{"id": "t/9", "op": "add", "x": 2, "z": 3, "kind": "birch"}]), encoding='utf-8')
        check('env: OKHTYRKA_EDITS=<path> replaces edits.json',
              load(doc(trees=[{"id": "t/1", "op": "add", "x": 1, "z": 1, "kind": "oak"}]), env=str(other))['edit_trees']
              == [(2.0, 3.0, 3)])
        check('env: a missing file means no session', load(None, env=str(Path(tmp) / 'absent.json'))['edit_trees'] == [])

    # new roads
    road = {"id": "r/2", "kind": "residential", "pts": [[2.0, 1.0], [50.0, 40.0], [198.0, 3.0]], "surface": "road_gravel",
            "name": "Новий провулок", "fences": {"fence_wood": 3, "fence_metal": 1}}
    ns = load(doc(roads=[road, {"id": "r/1", "kind": "footway", "pts": [[300, 300], [310, 300]]}]))
    added = [e for e in ns['osm']['elements'] if e['id'] < -400000]
    by_way = {e['id']: e for e in added}
    check('roads: new roads are highway ways with ids from -400001 (no clash with -1.. or -200001..)',
          sorted(by_way) == [-400002, -400001] and all(e['tags']['highway'] and e['type'] == 'way' for e in added)
          and ns['edit_roads_new'] == [('r/1', -400001), ('r/2', -400002)])
    first = by_way[-400002]
    check('roads: surface, name and the session id become tags', first['tags']['_material'] == 'road_gravel'
          and first['tags']['name'] == 'Новий провулок' and first['tags']['_editId'] == 'r/2')
    check('roads: no surface -> the ROAD_MAT default of the kind', by_way[-400001]['tags']['_material'] == 'path')
    for kind, surface in (('pedestrian', 'road_service'), ('living_street', 'road_minor'), ('track', 'path')):
        got = load(doc(roads=[{"id": "r/1", "kind": kind, "pts": [[300, 300], [310, 300]]}]))['osm']['elements'][-1]
        check(f'roads: default surface of {kind}', got['tags']['_material'] == surface)
    pts = [xy_fixture(g['lon'], g['lat']) for g in first['geometry']]
    check('roads: both ends within 4 m snap to the mapped ends (1001 start, 1002 end)',
          abs(pts[0][0]) < 1e-6 and abs(pts[0][1]) < 1e-6 and abs(pts[-1][0] - 200) < 1e-6 and abs(pts[-1][1]) < 1e-6
          and len(pts) == 3 and abs(pts[1][0] - 50) < 1e-6, str([tuple(round(v, 2) for v in q) for q in pts]))
    far = load(doc(roads=[{"id": "r/1", "kind": "residential", "pts": [[0, 6], [50, 40]]}]))['osm']['elements'][-1]
    check('roads: an end 6 m from a mapped end does not snap',
          abs(xy_fixture(far['geometry'][0]['lon'], far['geometry'][0]['lat'])[1] - 6) < 1e-6)
    gone = load(doc(roads=[{"id": "osm/1001", "remove": True}, {"id": "r/1", "kind": "residential", "pts": [[2, 1], [50, 40]]}]))
    near_end = xy_fixture(gone['osm']['elements'][-1]['geometry'][0]['lon'], gone['osm']['elements'][-1]['geometry'][0]['lat'])
    check('roads: a removed way is not a snap target', abs(near_end[0] - 2) < 1e-6 and abs(near_end[1] - 1) < 1e-6)
    check('roads: fence mix of a new road is kept per way id, sorted',
          ns['edit_road_fences'] == {-400002: [('fence_metal', 1.0), ('fence_wood', 3.0)]})
    same = load(doc(roads=[road]))
    check('roads: same file -> same elements', json.dumps(same['osm']['elements'], sort_keys=True)
          == json.dumps(load(doc(roads=[road]))['osm']['elements'], sort_keys=True))

    # changes of existing ways, including a missing-roads way with a negative id
    ns = load(doc(roads=[{"id": "osm/1002", "kind": "tertiary", "surface": "road_minor", "fences": {"fence_brick": 1}},
                         {"id": "osm/-1", "kind": "service"}, {"id": "osm/1001", "remove": True}]))
    check('roads: changes are keyed by way id and carry only the given fields',
          ns['edit_road_changes'] == {1002: {'kind': 'tertiary', 'surface': 'road_minor', 'fences': [('fence_brick', 1.0)]},
                                      -1: {'kind': 'service'}, 1001: {'remove': True}})
    d = load_defs('build_data.py', {'apply_road_edits'}, {})
    elements = json.loads(json.dumps(ways)) + [{'type': 'node', 'id': 1001, 'tags': {}}]
    elements[1]['tags']['_material'] = 'road_dirt'     # a street-overrides surface the session beats
    mix = {1002: [('fence_wood', 1.0)], 1001: [('fence_wood', 1.0)], 5: [('fence_mesh', 1.0)]}
    changed, removed = d['apply_road_edits'](elements, ns['edit_road_changes'], mix)
    way = {e['id']: e for e in elements if e['type'] == 'way'}
    check('apply: session wins over the street override, field by field',
          way[1002]['tags']['_material'] == 'road_minor' and way[1002]['tags']['highway'] == 'tertiary'
          and mix[1002] == [('fence_brick', 1.0)] and mix[5] == [('fence_mesh', 1.0)])
    check('apply: remove drops the way (not a node with the same id) and its fence mix',
          1001 not in way and any(e['type'] == 'node' and e['id'] == 1001 for e in elements) and 1001 not in mix
          and (changed, removed) == (2, 1) and way[-1]['tags']['highway'] == 'service')

    # road refusals, each names the entry id
    ok_pts = [[300, 300], [310, 300]]
    refused('roads: unknown class refused', doc(roads=[{"id": "r/1", "kind": "motorway", "pts": ok_pts}]), 'r/1')
    refused('roads: unknown surface refused', doc(roads=[{"id": "r/1", "kind": "residential", "pts": ok_pts, "surface": "lava"}]), 'surface')
    refused('roads: a class change to an unknown class refused', doc(roads=[{"id": "osm/1001", "kind": "primary"}]), 'osm/1001')
    refused('roads: an unknown surface on an existing road refused', doc(roads=[{"id": "osm/1001", "surface": "gold"}]), 'osm/1001')
    refused('roads: unknown way id refused', doc(roads=[{"id": "osm/999999", "kind": "service"}]), 'unknown way id')
    refused('roads: remove with other fields refused', doc(roads=[{"id": "osm/1001", "remove": True, "kind": "service"}]), 'osm/1001')
    refused('roads: remove=false with a change is not a remove', doc(roads=[{"id": "osm/1001", "remove": False, "kind": "service"}]), 'osm/1001')
    refused('roads: remove on a new road refused', doc(roads=[{"id": "r/1", "remove": True, "kind": "service", "pts": ok_pts}]), 'r/1')
    refused('roads: pts and name cannot change an existing road', doc(roads=[{"id": "osm/1001", "pts": ok_pts}]), 'osm/1001')
    refused('roads: duplicate id refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts},
                                                      {"id": "r/1", "kind": "service", "pts": ok_pts}]), 'r/1')
    refused('roads: bad id refused', doc(roads=[{"id": "road/1", "kind": "service", "pts": ok_pts}]), 'road/1')
    refused('roads: one point refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": [[1, 1]]}]), '2..400')
    refused('roads: 401 points refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": [[i * 2, 0] for i in range(401)]}]), '2..400')
    refused('roads: points closer than 1 m refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": [[0, 0], [0.5, 0]]}]), '1 m')
    refused('roads: name over 80 characters refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts, "name": "я" * 81}]), 'name')
    refused('roads: unknown fence type refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts, "fences": {"fence_gold": 1}}]), 'fence_gold')
    refused('roads: all-zero fence weights refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts, "fences": {"fence_wood": 0}}]), 'above 0')
    refused('roads: negative fence weight refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts, "fences": {"fence_wood": -1, "fence_metal": 2}}]), '>= 0')

    # zones
    zones = [{"id": "z/1", "kind": "none", "poly": SQUARE_30},
             {"id": "z/2", "kind": "parking", "poly": [[40, 0], [70, 0], [70, 30], [40, 30]]},
             {"id": "z/3", "kind": "square", "poly": [[80, 0], [110, 0], [110, 30], [80, 30]]},
             {"id": "z/4", "kind": "park", "poly": [[120, 0], [150, 0], [150, 30], [120, 30]]}]
    ns = load(doc(zones=zones))
    areas = {e['id']: e for e in ns['osm']['elements'] if e['id'] <= -500000}
    check('zones: none feeds no-infill only; parking/square/park become landuse ways',
          [z['id'] for z in ns['edit_zones']] == ['z/1', 'z/2', 'z/3', 'z/4'] and sorted(areas) == [-500004, -500003, -500002]
          and areas[-500002]['tags']['landuse'] == 'industrial' and areas[-500003]['tags']['landuse'] == 'commercial'
          and areas[-500004]['tags'] == {'leisure': 'park', '_editId': 'z/4'})
    ring = areas[-500002]['geometry']
    check('zones: the way ring is closed and in lon/lat', ring[0] == ring[-1] and len(ring) == 5)
    refused('zones: private refused with the B3 note', doc(zones=[{"id": "z/1", "kind": "private", "poly": SQUARE_30}]), 'B3')
    refused('zones: unknown kind refused', doc(zones=[{"id": "z/1", "kind": "lake", "poly": SQUARE_30}]), 'z/1')
    refused('zones: self-intersecting polygon refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": [[0, 0], [30, 30], [30, 0], [0, 30]]}]), 'simple polygon')
    refused('zones: overlapping zones refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30},
                                                          {"id": "z/2", "kind": "none", "poly": [[20, 20], [50, 20], [50, 50], [20, 50]]}]), 'overlaps zone z/1')
    check('zones: touching zones are fine', len(load(doc(zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30},
          {"id": "z/2", "kind": "none", "poly": [[30, 0], [60, 0], [60, 30], [30, 30]]}]))['edit_zones']) == 2)
    refused('zones: two points refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": [[0, 0], [30, 0]]}]), '3..200')
    big = [[400 * math.cos(i / 201 * math.tau), 400 * math.sin(i / 201 * math.tau)] for i in range(201)]
    refused('zones: 201 points refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": big}]), '3..200')
    check('zones: 200 points accepted', len(load(doc(zones=[{"id": "z/1", "kind": "park", "poly": big[:200]}]))['edit_zones']) == 1)
    refused('zones: 20 m2 refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": [[0, 0], [5, 0], [5, 4], [0, 4]]}]), 'area')
    refused('zones: over 1 km2 refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": [[0, 0], [1100, 0], [1100, 1000], [0, 1000]]}]), 'area')
    check('zones: 25 m2 accepted', len(load(doc(zones=[{"id": "z/1", "kind": "park", "poly": [[0, 0], [5, 0], [5, 5], [0, 5]]}]))['edit_zones']) == 1)
    refused('zones: duplicate id refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30},
                                                      {"id": "z/1", "kind": "none", "poly": [[40, 0], [70, 0], [70, 30]]}]), 'z/1')
    refused('zones: bad id refused', doc(zones=[{"id": "zone", "kind": "park", "poly": SQUARE_30}]), 'z/<n>')

    # trees: scatter / clear
    scat = {"id": "t/2", "op": "scatter", "poly": [[0, 0], [100, 0], [100, 100], [0, 100]], "kind": "linden", "perHa": 120}
    ns = load(doc(trees=[scat, {"id": "t/3", "op": "clear", "poly": SQUARE_30}]))
    check('trees: scatter and clear are read (species index, ring)', ns['edit_tree_scatters'] == [
        ('t/2', [[0.0, 0.0], [100.0, 0.0], [100.0, 100.0], [0.0, 100.0]], 4, 120)]
          and [c[0] for c in ns['edit_tree_clears']] == ['t/3'])
    refused('trees: perHa 9 refused', doc(trees=[dict(scat, perHa=9)]), 'perHa')
    refused('trees: perHa 401 refused', doc(trees=[dict(scat, perHa=401)]), 'perHa')
    refused('trees: fractional perHa refused', doc(trees=[dict(scat, perHa=50.5)]), 'perHa')
    check('trees: perHa 10 and 400 accepted', all(len(load(doc(trees=[dict(scat, perHa=v)]))['edit_tree_scatters']) == 1 for v in (10, 400)))
    refused('trees: unknown species refused', doc(trees=[dict(scat, kind='palm')]), 'kind')
    refused('trees: scatter without id refused', doc(trees=[{k: v for k, v in scat.items() if k != 'id'}]), 'needs an id')
    refused('trees: duplicate tree id refused', doc(trees=[scat, dict(scat)]), 't/2')
    refused('trees: clear with a self-crossing polygon refused', doc(trees=[{"id": "t/3", "op": "clear", "poly": [[0, 0], [30, 30], [30, 0], [0, 30]]}]), 'simple polygon')
    refused('trees: unknown op refused', doc(trees=[{"id": "t/3", "op": "burn", "poly": SQUARE_30}]), 'op must be')
    check('trees: scatter/clear polygons may overlap each other and zones',
          len(load(doc(trees=[scat, dict(scat, id='t/4')], zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30}]))['edit_tree_scatters']) == 2)

    sp = ns['scatter_points']
    ring100 = ns['edit_tree_scatters'][0][1]
    one = sp('t/2', ring100, 120)
    check('scatter: same id -> same points', one == sp('t/2', ring100, 120) and len(one) > 0)
    check('scatter: another id -> other points', sp('t/7', ring100, 120) != one)
    check('scatter: seed is crc32 of the id', sp('t/2', ring100, 120) == load(doc(trees=[scat]))['scatter_points']('t/2', ring100, 120))
    check('scatter: 1 ha at 120/ha gives ~120 trees', 110 <= len(one) <= 120, str(len(one)))
    spacing = min(math.hypot(a[0] - b[0], a[1] - b[1]) for i, a in enumerate(one) for b in one[i + 1:])
    check('scatter: spacing >= 3 m, all points inside', spacing >= 3.0 - 1e-6 and all(0 <= x <= 100 and 0 <= z <= 100 for x, z in one),
          f'min spacing {spacing:.2f} m')
    check('scatter: a 400/ha dense field keeps the 3 m spacing', all(
        math.hypot(a[0] - b[0], a[1] - b[1]) >= 3.0 - 1e-6 for i, a in enumerate(sp('t/5', ring100, 400)) for b in sp('t/5', ring100, 400)[i + 1:]))
    tri = sp('t/2', [[0.0, 0.0], [100.0, 0.0], [0.0, 100.0]], 200)
    check('scatter: respects a triangle', all(x + z <= 100.0 for x, z in tri))

    # clear: the shared filter, record_instanced_tree and add_tree
    inst = []
    c = {'math': math, 'Point': Point, 'instanced_trees': inst, 'tree_clear_stats': {'cleared': 0},
         'tree_clear_zone': prep(Polygon(SQUARE_30)), 'instanced_tree_yaw': lambda x, z: 0.0}
    load_defs('build_data.py', {'tree_cleared', 'record_instanced_tree'}, c)
    check('clear: a generator tree inside the polygon is dropped', c['record_instanced_tree'](10, 0, 10, 1.0, 1) is False and inst == [])
    check('clear: a generator tree outside stays', c['record_instanced_tree'](40, 0, 10, 1.0, 1) is True and len(inst) == 1)
    check('clear: a session tree inside stays (add, scatter)', c['record_instanced_tree'](10, 0, 10, 1.0, 1, session=True) is True and len(inst) == 2)
    check('clear: the dropped trees are counted', c['tree_clear_stats']['cleared'] == 1)
    tiles, passes, kinds, sites = {}, {}, {}, []
    a = {'math': math, 'OKH_INSTANCED_TREES': True, 'tree_cleared': c['tree_cleared'],
         'record_instanced_tree': c['record_instanced_tree'], 'tree_kind_to_species': lambda k: 4,
         'add_tree_tile_key': lambda x, z: (0, 0), 'ADD_TREE_TILE_CAP': 420, 'ADD_TREE_PASS_CAPS': {'street': 1},
         'add_tree_pass_count': lambda g, x, z: passes.get((g, (0, 0)), 0), 'add_tree_tile_counts': tiles,
         'add_tree_pass_counts': passes, 'add_tree_rejected': {}, 'tree_kind_counts': kinds, 'tree_sites': sites}
    load_defs('build_data.py', {'add_tree'}, a)
    before = len(inst)
    check('clear: add_tree drops a yard/street tree inside, no cap and no site taken',
          a['add_tree'](10, 10, 0, 1.0, 1, group='street') is False and passes == {} and tiles == {} and sites == [] and len(inst) == before)
    check('clear: add_tree plants outside the polygon', a['add_tree'](50, 10, 0, 1.0, 1, group='street') is True and len(inst) == before + 1 and len(sites) == 1)
    check('clear: add_tree(editor=True) inside the polygon is a session tree and stays',
          a['add_tree'](12, 12, 0, 1.0, 1, editor=True) is True and len(inst) == before + 2)

    # WT-136 review fixes
    # fence weight 0 means never, as in street-overrides.json: the type leaves the mix
    zero = load(doc(roads=[{"id": "osm/1001", "fences": {"fence_wood": 1, "fence_metal": 0}},
                           {"id": "r/1", "kind": "service", "pts": ok_pts, "fences": {"fence_brick": 2, "fence_mesh": 0}}]))
    check('fences: a weight-0 type is dropped from the mix (existing and new road)',
          zero['edit_road_changes'][1001]['fences'] == [('fence_wood', 1.0)] and zero['edit_road_fences'] == {-400001: [('fence_brick', 2.0)]})
    d = load_defs('build_data.py', {'street_fence_type'}, {'hashlib': hashlib, 'STREET_FENCE_MIX': {1001: zero['edit_road_changes'][1001]['fences']},
                  'FENCE_TYPES': [('fence_wood', 'a', 1.3, 'g'), ('fence_metal', 'b', 1.9, 'g')]})
    picks = {d['street_fence_type']({'cx': i * 0.7, 'cz': (i * 13) % 997}, {'id': 1001})[0] for i in range(2000)}
    check('fences: street_fence_type never picks the weight-0 type', picks == {'fence_wood'}, str(picks))

    # ids are canonical, bounded; sections are lists of objects
    refused('ids: osm/01001 refused (no second spelling of a way)', doc(roads=[{"id": "osm/01001", "remove": True}]), 'osm/01001')
    refused('ids: Arabic-Indic digits refused', doc(roads=[{"id": "osm/\u0661\u0660\u0660\u0661", "remove": True}]), 'osm/')
    refused('ids: osm/+1001 refused', doc(roads=[{"id": "osm/+1001", "remove": True}]), 'osm/')
    refused('ids: osm/-0 refused', doc(roads=[{"id": "osm/-0", "remove": True}]), 'osm/')
    refused('ids: r/01 refused', doc(roads=[{"id": "r/01", "kind": "service", "pts": ok_pts}]), 'r/<n>')
    refused('ids: r/100001 refused (would reach the z/ range)', doc(roads=[{"id": "r/100001", "kind": "service", "pts": ok_pts}]), 'r/<n>')
    check('ids: r/100000 accepted', load(doc(roads=[{"id": "r/100000", "kind": "service", "pts": ok_pts}]))['edit_roads_new'] == [('r/100000', -500000)])
    refused('ids: z/100001 refused', doc(zones=[{"id": "z/100001", "kind": "park", "poly": SQUARE_30}]), 'z/<n>')
    refused('sections: roads as an object refused, no traceback', '{"format": "bell-okhtyrka.edits", "version": 2, "roads": {}}', 'roads')
    refused('sections: a road entry that is a string refused', doc(roads=["r/1"]), 'roads')
    refused('sections: zones that is not a list refused', '{"format": "bell-okhtyrka.edits", "version": 2, "zones": 5}', 'zones')
    refused('sections: a tree entry that is a number refused', doc(trees=[3]), 'trees')
    refused('sections: v1 buildings as an object refused', '{"format": "bell-okhtyrka.edits", "version": 1, "buildings": {}}', 'buildings')

    check('ids: z/100000 accepted', load(doc(zones=[{'id': 'z/100000', 'kind': 'park', 'poly': SQUARE_30}]))['edit_zones'][0]['id'] == 'z/100000')
    refused('trees: unknown species on clear', doc(trees=[{'id': 't/3', 'op': 'clear', 'poly': SQUARE_30, 'kind': 'typo'}]), 't/3')
    refused('trees: extra field on scatter', doc(trees=[dict(scat, x=2)]), 't/2')
    refused('trees: add cannot carry a polygon', doc(trees=[dict(scat, op='add', x=0, z=0)]), 't/2')
    for key in ('name', 'surface', 'fences'):
        refused(f'roads: null {key}', doc(roads=[{'id': 'r/7', 'kind': 'service', 'pts': ok_pts, key: None}]), 'r/7')
    refused('building: null material', doc(buildings=[{'id': 'infill/1', 'wall': None}]), 'infill/1')
    refused('building: unknown key', doc(buildings=[{'id': 'osm/1', 'color': 'red'}]), 'osm/1')
    refused('building: invalid deletion', doc(buildings=[{'id': 'osm/1', 'remove': 'yes'}]), 'osm/1')
    refused('building: duplicate spelling', doc(added=[dict(id='edit/01', x=0, z=0, length=9, width=9)]), 'edit/01')
    refused('fences: malformed point', doc(fences=[dict(id='f/4', type='fence_wood', pts=[[], [1, 1]])]), 'f/4')
    refused('fences: invalid type', doc(fences=[dict(id='f/4', type=[])]), 'f/4')
    refused('building: invalid id type', doc(buildings=[{'id': ['osm/2']}]), 'osm/2')
    refused('building: huge number', doc(buildings=[dict(id='osm/42', dx=10**400)]), 'osm/42')
    refused('session: unknown section', doc(raods=[]), 'raods')
    refused('session: null base', doc(base=None), 'base')
    for raw in ('[]', 'null', 'true', '42', '"str"', '{'):
        refused(f'session: not a JSON object: {raw}', raw, 'invalid JSON' if raw == '{' else 'expected a JSON object')
    refused('session: duplicate key at the root is refused',
            '{"format":"bell-okhtyrka.edits","version":2,"buildings":null,"buildings":[]}',
            'duplicate key "buildings"')
    refused('session: duplicate key inside a record is refused',
            '{"format":"bell-okhtyrka.edits","version":2,"trees":['
            '{"id":"t/1","id":"t/2","op":"add","x":0,"z":0,"kind":"oak"}]}',
            'duplicate key "id"')
    refused('session: version 1.0 is not an integer version',
            '{"format":"bell-okhtyrka.edits","version":1.0}', 'version 1 or 2')
    refused('roads: duplicate highway way id is an ambiguous target',
            doc(roads=[{"id": "osm/1001", "kind": "service"}]),
            'ambiguous way id', [highway_way(1001, 'residential', [(0, 0), (100, 0)]),
                                 highway_way(1001, 'residential', [(100, 0), (200, 0)])])
    refused('roads: a new road cannot collide with an existing synthetic way id',
            doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts}]),
            'synthetic way id -400001', ways + [dict(highway_way(-400001, 'service', [(300, 300), (310, 300)]))])
    refused('zones: a zone cannot collide with an existing synthetic way id',
            doc(zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30}]),
            'synthetic way id -500001', ways + [dict(highway_way(-500001, 'service', [(300, 300), (310, 300)]))])

    # empty or unknown fields, ends that snap together
    refused('roads: an osm/ entry with no field refused', doc(roads=[{"id": "osm/1001"}]), 'nothing to change')
    refused('roads: unknown field on a new road refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": ok_pts, "width": 9}]), 'width')
    refused('zones: unknown field on a zone refused', doc(zones=[{"id": "z/1", "kind": "park", "poly": SQUARE_30, "bridge": True}]), 'bridge')
    refused('roads: both ends snapping onto the same mapped end refused', doc(roads=[{"id": "r/1", "kind": "service", "pts": [[0, 2], [0, -2]]}]), 'snap')

    # the session hash that build_world.py checks
    text = doc(trees=[{"id": "t/1", "op": "add", "x": 1, "z": 1, "kind": "oak"}])
    check('session: edits_sha256 is the hash of the bytes used, None without a session',
          load(text)['edits_sha256'] == hashlib.sha256(text.encode('utf-8')).hexdigest() and load(None)['edits_sha256'] is None)

    # a scatter point inside an infill house, a road or water is skipped
    house = Polygon([(10, 10), (20, 10), (20, 18), (10, 18)])
    sb = load_defs('build_data.py', {'scatter_site_blocked'}, {
        'Point': Point, 'blocked': lambda x, z: x < 0, 'infill_house_obstacle': prep(house.buffer(0.4)),
        'water_obstacle_infill': prep(square(100, 100, 5)), 'rail_obstacle_infill': None})['scatter_site_blocked']
    check('scatter: skips an infill house, a road/building, water; keeps open ground',
          sb(15, 14) and sb(-3, 50) and sb(100, 100) and sb(9.8, 14) and not sb(30, 14) and not sb(15, 30))

    # river willows and alders obey `clear` (river_valley.py makes its own point trees)
    import river_valley as rv
    empty = prep(Polygon())
    clear_zone = prep(Polygon([(-10, -30), (2000, -30), (2000, 30), (-10, 30)]))
    counts = {}
    for label, cleared in (('without clear', None), ('with clear', lambda x, z: clear_zone.contains(Point(x, z)))):
        trees, stats, placed = [], {'willows': 0, 'alders': 0}, {}
        ctx = {'road_p': empty, 'bridge_p': empty, 'building_p': empty, 'props': (), 'terr': lambda x, z: 10.0,
               'instanced_trees': trees, 'instanced_only': True, 'tree_cleared': cleared}
        for st in range(0, 4000, 8):
            rv._plant_trees(None, {'seed': 0.0}, {'s': float(st), 'x': float(st), 'z': 0.0, 'nx': 0.0, 'nz': 1.0,
                                                  'half_w': 10.0, 'level': 9.0}, ctx, stats, placed)
        counts[label] = (len(trees), sum(1 for t in trees if t[0] <= 2000))
    check('river: willows/alders inside a clear polygon are not planted, the rest stays',
          counts['without clear'][1] > 20 and counts['with clear'][1] == 0
          and counts['with clear'][0] == counts['without clear'][0] - counts['without clear'][1], str(counts))

    # roadIds
    ref = load_defs('build_data.py', {'road_ref'}, {'SESSION_ROAD_REFS': {-400001: 'r/1'}})['road_ref']
    check('roadIds: osm/<id>, osm/<negative missing id>, r/<n>, None', [ref(1001), ref(-1), ref(-400001), ref(None)]
          == ['osm/1001', 'osm/-1', 'r/1', None])
    test_world_probe()


def probe_infill(check):
    """Run the real infill loop: nearest clear frontage candidate, deterministic roof, edits."""
    from types import SimpleNamespace
    from shapely.geometry import LineString
    from shapely.ops import unary_union

    src = build_data.source()
    start = src.index('# --- private-sector infill:')
    end = src.index('# --- sidewalks, markings, lamps, trees', start)
    loop = compile(src[start:end], 'build_data.py[infill]', 'exec')
    apply_roads = load_defs('build_data.py', {'apply_road_edits'}, {})['apply_road_edits']
    a, b = 'infill/1', 'infill/2'
    rows = [[1, 101, 1, 12000, 13000], [2, 102, 1, 112000, 13000]]
    zone = {'id': 'z/1', 'kind': 'none', 'poly': [[0, 5], [24, 5], [24, 25], [0, 25]]}
    ways = [highway_way(101, 'residential', [(0, 0), (24, 0)]),
            highway_way(102, 'residential', [(100, 0), (124, 0)])]

    def run(edits=(), *, exclude=None, reverse=False, version=2, opposite=False, result=None):
        # A sits on way 101, B on way 102, or on the other side of 101 in the yaw case.
        doc = dict(format='bell-okhtyrka.edits', version=version, buildings=edits)
        if exclude == 'none':
            doc['zones'] = [zone]
        if exclude == 'road':
            doc['roads'] = [{'id': 'osm/101', 'remove': True}]
        ns = load_edits(json.dumps(doc), ways[:1] if opposite else ways)
        apply_roads(ns['osm']['elements'], ns['edit_road_changes'], {})
        records = [dict(id=w['id'], pts=[xy_fixture(*pt) for pt in way_points_fixture(w['geometry'])],
                        width=7, kind=w['tags']['highway'])
                   for w in ns['osm']['elements'] if 'highway' in w['tags']]
        base = [rows[0], [2, 101, -1, 12000, -13000]] if opposite else rows
        houses = [] if result is None else result

        def emit(x, z, tx, tz, height, seed, number, front, material, wall=None, *args):
            houses.append((round(x, 4), round(z, 4), round(tx, 4), round(tz, 4),
                           round(front[0], 4), round(front[1], 4), material, wall))
            ns['drive_buildings'].append([])
            ns['private_plots'].append({})

        with tempfile.TemporaryDirectory() as tmp:
            here = Path(tmp)
            ns.update(MEASURED=here, sources=SimpleNamespace(entries=lambda kind: []), infill_ids=SimpleNamespace(
                InfillIds=infill_ids.InfillIds, load_base=lambda: base, REGISTRY=infill_ids.REGISTRY),
                unary_union=unary_union, LineString=LineString, building_polys=[], private_plots=[],
                layout_segments=[], water_bodies=[], green_polys=[], residential_polys=[square(50, 0 if opposite else 100, 100)],
                river_limit=square(-100, -100), way_records=records[::-1] if reverse else records,
                other_edit_targets=set(), building_ids=[], drive_buildings=[], building_addresses={},
                heights=None, cell_x=1, cell_z=1, terrain_at=lambda *args: 0, MICROSOFT=False,
                add_simple_house_at=emit, HOUSE_L=10, HOUSE_W=8)
            exec(loop, ns)
        ids = ns['building_ids']
        assert len(ids) == len(set(ids)), ids
        assert ids == [plot['edit_id'] for plot in ns['private_plots']]
        return dict(zip(ids, houses, strict=True))

    # Candidate is the nearest clear spot 9.5 m + half width from the street centreline.
    plain_a = (12, 13, 1, 0, 0, -1)
    plain_b = (112, 13, 1, 0, 0, -1)
    base = run()
    check('infill: v1 removal leaves B intact',
          run([dict(id=a, remove=True)], version=1) == {b: base[b]})
    check('infill: placement is deterministic and independent of way order', run(reverse=True) == base)
    check('infill: houses stand by the street on the correct side',
          base[a][:6] == plain_a and base[b][:6] == plain_b, str(base))
    opposite = run(opposite=True)
    check('infill: opposite-side house flips to the other side',
          opposite[b][:6] == (12, -13, 1, 0, 0, 1), str(opposite[b]))
    check('infill: yaw on one side does not move the other side', run([dict(id=a, yaw=1)], opposite=True)[b] == opposite[b])
    edit_b = [dict(id=b, dx=2, dz=1, wall='house_brick_red', roof='roof_red')]
    edited_b = {b: (114, 14, 1, 0, 0, -1, 'roof_red', 'house_brick_red')}
    v1_b, v2_b = run(edit_b, version=1), run(edit_b)
    check('infill: v1 B edit gives the same result as v2', v1_b == v2_b == {**base, **edited_b}, f'{v1_b} vs {v2_b}')
    for cause in ('none', 'road'):
        check(f'infill: {cause} removes A, not B', run(exclude=cause) == {b: base[b]})
        check(f'infill: {cause} keeps B edits on repeat', run(edit_b, exclude=cause) == run(edit_b, exclude=cause)
              == edited_b)
        check(f'infill: {cause} keeps B removal', run([dict(id=b, remove=True)], exclude=cause) == {})
        for field, value in [('remove', True), ('dx', 5), ('roof', 'roof_red')]:
            seen = []
            try:
                run([{'id': a, field: value}], exclude=cause, result=seen)
            except SystemExit as exc:
                check(f'infill: {cause} + {field} of absent A fails by id; B untouched',
                      a in str(exc) and seen == [base[b]])
            else:
                check(f'infill: {cause} + {field} of absent A refused', False)

    base_ids = infill_ids.InfillIds(infill_ids.load_base())
    check('infill: M53 registry keeps all 5266 legacy sites', len(base_ids.legacy) == 5266)
    extra = base_ids.claim(-400001, 1, -0.5, 4)
    check('infill: new sites are repeatable, signed and separated by side and mm',
          len({extra, base_ids.claim(400001, 1, -0.5, 4), base_ids.claim(-400001, -1, -0.5, 4),
               base_ids.claim(-400001, 1, -0.501, 4)}) == 4 and extra not in base_ids.legacy.values()
          and infill_ids.InfillIds([]).claim(-400001, 1, -0.5, 4) == extra)
    long_loaded = load_edits(json.dumps({'format': 'bell-okhtyrka.edits', 'version': 2,
                                         'buildings': [{'id': extra, 'dx': 1}]}), ways)
    check('ids: long new infill id remains an opaque string past JS safe integers',
          extra in long_loaded['building_edits'] and isinstance(extra, str) and int(extra[7:]) > 2 ** 53)
    for label, fn, target in [
        ('duplicate candidate', lambda: base_ids.claim(-400001, 1, -0.50001, 4), extra),
        ('duplicate base anchor', lambda: infill_ids.InfillIds([rows[0], [2, *rows[0][1:]]]), b),
        ('unresolved source', lambda: base_ids.validate({'osm/1': {}}, set()), 'osm/1'),
    ]:
        try:
            fn()
            check('infill: reject ' + label, False)
        except SystemExit as exc:
            check('infill: reject ' + label, target in str(exc))


def test_world_probe():
    """`build_world.py` on a tiny fixture package: `roadIds` parallel to `roads`, `edits.applied.json`."""
    def check(label, ok, detail=''):
        assert ok, f'{label} {detail}'

    script = HERE / 'build_world.py'
    rows = [['residential', [[0.0, 0.0], [40.0, 0.0]], 'osm/1'], ['service', [[0.0, 10.0], [40.0, 10.0]], 'r/2'],
            ['tertiary', [[0.0, 20.0], [40.0, 20.0]], None]]
    old_rows = [row[:2] for row in rows]
    long_id = infill_ids.new_id(-400001, 1, -500, 4000)

    def run(tmp, rows_, env, sha='unrecorded'):
        root, out = Path(tmp) / 'work', Path(tmp) / 'out'
        root.mkdir(exist_ok=True)
        data = {'terrain': {'heights': [[0.0] * 3 for _ in range(3)], 'grid': 2, 'cellX': 50.0, 'cellZ': 50.0},
                'bounds': {'halfX': 50.0, 'halfZ': 50.0},
                'driveBuildings': [[-20, -20, -15, -20, -15, -15, -20, -15, 0, 6]],
                'driveRails': [[0, 0, 2, 0, 2, 0.3, 0, 0.3, 0, 1]],
                'buildingIds': [long_id], 'buildingAddresses': ['Test 1'],
                'driveRoads': rows_, 'driveStreets': [], 'driveBumps': [], 'driveBridges': [], 'driveCars': [], 'groups': [],
                'crossings': {'crossings': [{}], 'rails': [[]]}}
        if sha != 'unrecorded':
            data['editsSha256'] = sha
            data['infillRegistry'] = infill_ids.REGISTRY
        (root / 'data.json').write_text(json.dumps(data), encoding='utf-8')
        import struct
        body = json.dumps({'asset': {'version': '2.0'}, 'meshes': []}).encode()
        body += b' ' * (-len(body) % 4)
        (root / 'okhtyrka.glb').write_bytes(struct.pack('<III', 0x46546C67, 2, 28 + len(body))
                                            + struct.pack('<II', len(body), 0x4E4F534A) + body)
        environ = {k: v for k, v in os.environ.items() if k != 'OKHTYRKA_EDITS'}
        environ.update(OKHTYRKA_WORK=str(root), OKHTYRKA_OUT=str(out), OKHTYRKA_GATES_OUT=str(Path(tmp) / 'gates'))
        environ.update(env)
        done = subprocess.run([sys.executable, str(script)], env=environ, capture_output=True, text=True, timeout=300)
        return done, out

    with tempfile.TemporaryDirectory() as tmp:
        session = Path(tmp) / 'session.json'
        session.write_bytes('{"format": "bell-okhtyrka.edits", "version": 2,\n "buildings": []}\n'.encode('utf-8'))
        sha = hashlib.sha256(session.read_bytes()).hexdigest()
        done, out = run(tmp, rows, {'OKHTYRKA_EDITS': str(session)}, sha)
        drive = json.loads((out / 'drive.json').read_text(encoding='utf-8')) if done.returncode == 0 else {}
        check('build_world: roadIds parallel to roads', done.returncode == 0 and drive.get('roadIds') == ['osm/1', 'r/2', None]
              and len(drive['roads']) == len(drive['roadIds']) and all(len(r) == 2 for r in drive['roads']), done.stderr[-200:])
        check('build_world: edits.applied.json is a byte copy of the session',
              (out / 'edits.applied.json').read_bytes() == session.read_bytes())
        world_out = (out / 'world.json').read_text()
        check('build_world: forwards the registry version and digest',
              json.loads(world_out)['infillRegistry'] == infill_ids.REGISTRY)
        check('build_world: long string buildingIds are emitted verbatim',
              json.loads(world_out)['buildingIds'] == [long_id, None] and f'"{long_id}"' in world_out)
        check('build_world: rails collide but have no building id or address',
              len(drive['buildings']) == 2 and json.loads(world_out)['buildingAddresses'] == ['Test 1', None])
        before = {name: (out / name).read_bytes() for name in ('world.json', 'edits.applied.json')}
        done, out = run(tmp, rows, {'OKHTYRKA_EDITS': str(session)}, '0' * 64)
        check('build_world: a session that changed after build_data.py is refused', done.returncode != 0
              and 'not the session build_data.py used' in done.stderr, done.stderr[-200:])
        check('build_world: a refused session leaves the previous outputs untouched',
              all((out / name).read_bytes() == content for name, content in before.items()))
        done, out = run(tmp, rows, {'OKHTYRKA_EDITS': str(session)}, None)
        check('build_world: data built without a session refuses a session file', done.returncode != 0, done.stderr[-200:])
        done, out = run(tmp, old_rows, {'OKHTYRKA_EDITS': ''})
        drive = json.loads((out / 'drive.json').read_text(encoding='utf-8'))
        check('build_world: no session -> the old edits.applied.json is removed',
              done.returncode == 0 and not (out / 'edits.applied.json').exists())
        check('build_world: rows without ids (older data.json) give null roadIds', drive['roadIds'] == [None, None, None])


def main():
    g = load_defs('build_data.py', {'apply_edit', 'turn_uxz', 'edit_is_removable', 'edit_scale', 'stretch_along_long_side', 'edit_number'}, {'math': math, 'affinity': __import__('shapely.affinity', fromlist=['affinity'])})
    apply_edit, turn_uxz, edit_is_removable = g['apply_edit'], g['turn_uxz'], g['edit_is_removable']
    edit_scale, stretch = g['edit_scale'], g['stretch_along_long_side']
    affinity = g['affinity']
    g['EDIT_SCALE'] = (0.5, 2.0)
    g['edit_number'] = g['edit_number']
    failed = []

    def check(name, ok, detail=''):
        print(('ok   ' if ok else 'FAIL ') + name + (f'  {detail}' if detail else ''))
        if not ok:
            failed.append(name)

    def near(a, b, tol=1e-9):
        return all(abs(x - y) <= tol for x, y in zip(a, b))

    # WT-134: projected roof area must cover the footprint exactly once.
    faces, walls, boxes = [], [], []

    def ignore(*args, **kwargs):
        pass

    house = load_defs('build_data.py', {'add_hip_roof', 'add_simple_house_at', 'add_roof_quad'}, dict(
        HOUSE_L=10, HOUSE_W=8, HOUSE_WALL_H=3, HOUSE_PLINTH_M=0.55, HOUSE_RISE=2.2,
        HOUSE_DETAIL=0, HOUSE_GAS_PIPE=False, HOUSE_VERANDA=False, RIDGE_MIN_M=1.5,
        drive_buildings=[], private_plots=[], add_house_trim=ignore, add_cross_box=ignore,
        roof_finish=lambda seed, roof_mat: ('roof_slate', 'roof_slate_dark'),   # fixture: plain slate, no hash tint
        ROOF_TILE_M={},
        math=math,
        add_chimney=ignore, add_roof_props=ignore, add_gas_pipe=ignore, add_oriented=ignore, add_wall_quad=ignore,
        house_hash=lambda seed, salt: 0.5, add_house_dormer=ignore, flat_window=ignore,
        add_triangle=lambda mat, *points: faces.append((mat, points)),
        add_facade_wall=lambda *args: walls.append(args), add_obox=lambda *args: boxes.append(args)))
    for kind, edited in [('hip', False), ('gable', True)]:
        faces.clear()
        walls.clear()
        house['private_house_type'] = lambda seed, wall: dict(
            name='test', wall=wall or 'house_brick_white', trim=None, roof=kind)
        house['add_simple_house_at'](0, 0, 1, 0, 0, 5, 1, (0, 1),
                                     wall='house_brick_red' if edited else None)
        area = sum(Polygon([(x, z) for x, _, z in points]).area
                   for mat, points in faces if mat == 'roof_slate')
        check(f'{kind}: one complete roof', abs(area - 10.7 * 8.8) < 1e-6)
        if edited:
            check('edited walls bypass atlas', not walls and boxes[0][0] == 'house_brick_red')
        else:
            check('standard house uses four atlas walls', len(walls) == 4)

    # WT-135: exercise roof geometry independently of the city-kit registry.
    boxes.clear()
    kit = load_defs('build_data.py', {'add_kit_building', 'hash_unit', 'facing_faces'}, dict(
        math=math, Point=Point, Polygon=Polygon,
        KIT_STAGE=False, KIT_ITEMS={}, heights=None, cell_x=0, cell_z=0, drive_buildings=[],
        append_drive_building=ignore,
        surface_height=lambda *args: 0, kit_cell=ignore, add_kit_opening=ignore,
        add_tiled_wall=ignore, add_solid_wall=ignore, flat_roof=ignore,
        OBOX_NO_BOTTOM='open', OBOX_ALL='all', add_quad_pts=ignore, add_outward_quad=ignore,
        add_obox=lambda *args: boxes.append(args),
        add_oriented=lambda mat, *points: faces.append((mat, points))))
    ring = [(0, 0), (50, 0), (50, 12), (0, 12)]
    record = dict(wallRingXZ=ring, eaveY=15, ridgeY=17, wallTexture='brick_red_tex')
    faces.clear()
    kit['add_kit_building'](Polygon(ring), dict(record, roofKind='hip', blockChimneys=True))
    check('block: six roof triangles and three stacks across the 25 m ridge',
          len(faces) == 6 and [(b[0], b[1], b[2]) for b in boxes] ==
          [('chimney_brick', x, 6) for x in (12.5, 25, 37.5)])
    boxes.clear()
    kit['add_kit_building'](Polygon(ring), dict(record, roofKind='flat', parapet=True, blockDetail=True))
    rooms = [b for b in boxes if b[0] == 'station_concrete' and b[4] - b[3] >= 2]
    caps = [b for b in boxes if b[0] == 'roof_cap']
    check('block: lift rooms sit on the slab, each with a matching cap',
          len(rooms) == len(caps) == 2 and
          all(r[3] == 15 and r[1:3] == cap[1:3] and r[4] == cap[3] for r, cap in zip(rooms, caps)), str(rooms))

    # A U-shaped block has its centroid in the courtyard.
    import mapbox_earcut
    import numpy as np
    kit.update(np=np, mapbox_earcut=mapbox_earcut)
    load_defs('build_data.py', {'triangulate'}, kit)
    courtyard = [(0, 0), (40, 0), (40, 30), (32, 30), (32, 8), (8, 8), (8, 30), (0, 30)]
    footprint = Polygon(courtyard)
    faces.clear()
    boxes.clear()
    kit['add_kit_building'](footprint, dict(record, wallRingXZ=courtyard, roofKind='hip',
                                            blockChimneys=True))
    slopes = [Polygon([(x, z) for x, _, z in points]) for _, points in faces]
    check('block: slopes stay inside the U and cover it once',
          all(footprint.covers(t) for t in slopes)
          and abs(sum(t.area for t in slopes) - footprint.area) < 1e-6)
    check('block: chimney inside the U', len(boxes) == 1 and footprint.contains(Point(*boxes[0][1:3])))

    # shift
    p = apply_edit(square(100, 200), {'dx': 3.5, 'dz': -2.0})
    check('shift: centroid moved by dx/dz', near((p.centroid.x, p.centroid.y), (103.5, 198.0), 1e-9))
    check('shift: area and rounding-free shape kept', abs(p.area - 64.0) < 1e-9 and p.hausdorff_distance(square(103.5, 198.0)) < 1e-9)
    # turn: +y axis, so east goes north (z decreases) = counter-clockwise on the map
    check('turn: east axis by +90 deg goes north', near(turn_uxz(1.0, 0.0, math.pi / 2), (0.0, -1.0)))
    check('turn: south axis by +90 deg goes east', near(turn_uxz(0.0, 1.0, math.pi / 2), (1.0, 0.0)))
    check('turn: unit length kept', abs(math.hypot(*turn_uxz(0.6, 0.8, 0.7)) - 1.0) < 1e-12)
    q = apply_edit(square(100, 200), {'yaw': math.pi / 2})
    check('turn: outline turns about its centroid, area kept',
          near((q.centroid.x, q.centroid.y), (100, 200)) and abs(q.area - 64) < 1e-9
          and q.hausdorff_distance(square(100, 200)) < 1e-9)
    # an east-long rectangle has its long side north after +90 deg
    r = apply_edit(Polygon([(-6, -2), (6, -2), (6, 2), (-6, 2)]), {'yaw': math.pi / 2})
    minx, miny, maxx, maxy = r.bounds
    check('turn: long side east -> north', abs((maxx - minx) - 4) < 1e-9 and abs((maxy - miny) - 12) < 1e-9)
    # combined: turn then shift (order independent for the shift of the centroid)
    c = apply_edit(square(100, 200), {'dx': 3, 'dz': 4, 'yaw': 1.1})
    check('shift+turn: centroid = old + (dx, dz)', near((c.centroid.x, c.centroid.y), (103, 204)))
    far = apply_edit(square(5000, 3000), {'yaw': 0.4})
    check('turn: a far outline stays on its centroid', near((far.centroid.x, far.centroid.y), (5000, 3000)))
    check('missing fields mean no change', apply_edit(square(1, 1), {'yaw': 0, 'dx': 0}).equals(square(1, 1))
          and apply_edit(square(1, 1), {}).equals(square(1, 1)))
    check('remove flag', edit_is_removable({'remove': True}) and not edit_is_removable({}) and not edit_is_removable({'remove': False}))

    # E2: length/width stretch the outline about its centre, along its own long/short side
    st = apply_edit(Polygon([(94, 198), (106, 198), (106, 202), (94, 202)]), {'length': 1.5, 'width': 0.5})
    minx, miny, maxx, maxy = st.bounds
    check('stretch: 12x4 -> 18x2 about the centre',
          abs((maxx - minx) - 18) < 1e-9 and abs((maxy - miny) - 2) < 1e-9 and near((st.centroid.x, st.centroid.y), (100, 200), 1e-9))
    turned = stretch(Polygon([(98, 194), (102, 194), (102, 206), (98, 206)]), 1.5, 1.0)   # long side along z
    minx, miny, maxx, maxy = turned.bounds
    check('stretch: a north-long outline grows along z',
          abs((maxx - minx) - 4) < 1e-9 and abs((maxy - miny) - 18) < 1e-9 and near((turned.centroid.x, turned.centroid.y), (100, 200), 1e-9))
    skewed = stretch(affinity.rotate(Polygon([(94, 198), (106, 198), (106, 202), (94, 202)]), 30, origin=(100, 200)), 1.5, 1.0)
    check('stretch: a tilted outline keeps its centre and tilt', near((skewed.centroid.x, skewed.centroid.y), (100, 200), 1e-9)
          and abs(skewed.area - 72) < 1e-6, f'area {skewed.area:.3f}')
    check('stretch: clamped to 0.5..2.0', edit_scale({'length': 9, 'width': 0.1}) == (2.0, 0.5)
          and edit_scale({'id': 'osm/1'}) == (1.0, 1.0))
    check('stretch: missing fields keep the outline', apply_edit(square(1, 1), {'length': 1.0, 'width': 1.0}).equals(square(1, 1)))

    # loader: absent, empty, bad format, deterministic content
    check('loader: absent file -> no edits', load_edits(None)['building_edits'] == {})
    check('loader: empty session -> no edits',
          load_edits('{"format": "bell-okhtyrka.edits", "version": 1, "buildings": []}')['building_edits'] == {})
    e2 = ('{"format": "bell-okhtyrka.edits", "version": 1, "buildings": [], "added": ['
          '{"id": "edit/1", "x": 700, "z": 900, "yaw": 0, "length": 12, "width": 9, "levels": 1, "wall": "house_brick_red", "roof": "roof_red"}], '
          '"fences": [{"id": "f/1", "pts": [[701, 905], [720, 905]], "type": "fence_wood", "height": 1.3}], '
          '"trees": [{"id": "t/1", "op": "add", "x": 705, "z": 910, "kind": "birch"}]}')
    loaded = load_edits(e2)
    el = loaded['osm']['elements']
    check('loader: added building becomes an editable way with session materials',
          len(el) == 1 and el[0]['type'] == 'way' and el[0]['tags']['_editId'] == 'edit/1' and el[0]['id'] == -3000001
          and el[0]['tags']['_wall'] == 'house_brick_red' and el[0]['tags']['_roof'] == 'roof_red' and el[0]['tags']['building'] == 'house')
    lons = [pt['lon'] for pt in el[0]['geometry']]
    lats = [pt['lat'] for pt in el[0]['geometry']]
    check('loader: added outline is 12 x 9 m at x,z', abs((max(lons) - min(lons)) * 70000.0 - 12) < 1e-6
          and abs((max(lats) - min(lats)) * 110574.0 - 9) < 1e-6)
    check('loader: fence and tree read with defaults', loaded['edit_fences'] == [
        {'type': 'fence_wood', 'pts': [[701.0, 905.0], [720.0, 905.0]], 'height': 1.3}] and loaded['edit_trees'] == [(705.0, 910.0, 3)])
    check('loader: same E2 file -> same elements', json.dumps(load_edits(e2)['osm'], sort_keys=True) == json.dumps(loaded['osm'], sort_keys=True))

    def refused(label, text):
        try:
            load_edits(text)
            check(label, False, 'accepted')
        except SystemExit as exc:
            check(label, True, str(exc).split(': ', 1)[-1][:60])

    head = '{"format": "bell-okhtyrka.edits", "version": 1'
    refused('loader: unknown wall refused', head + ', "buildings": [{"id": "osm/1", "wall": "neon_pink"}]}')
    refused('loader: unknown roof refused', head + ', "buildings": [{"id": "osm/1", "roof": "roof_gold"}]}')
    refused('loader: unknown fence type refused', head + ', "fences": [{"id": "f/1", "type": "fence_lava", "pts": [[0, 0], [1, 0]]}]}')
    refused('loader: unknown tree kind refused', head + ', "trees": [{"id": "t/1", "op": "add", "x": 1, "z": 1, "kind": "palm"}]}')
    refused('loader: non-numeric shift refused', head + ', "buildings": [{"id": "osm/1", "dx": "3"}]}')
    refused('loader: duplicate id refused', head + ', "buildings": [{"id": "osm/1"}, {"id": "osm/1"}]}')
    refused('loader: added without size refused', head + ', "added": [{"id": "edit/1", "x": 1, "z": 1}]}')
    refused('loader: fence with one point refused', head + ', "fences": [{"id": "f/1", "type": "fence_wood", "pts": [[0, 0]]}]}')
    session = ('{"format": "bell-okhtyrka.edits", "version": 1, "buildings": ['
               '{"id": "infill/531", "remove": true}, {"id": "osm/123456", "dx": 3.5, "dz": -2, "yaw": 0.25}]}')
    loaded = load_edits(session)['building_edits']
    check('loader: same file -> same edits', loaded == load_edits(session)['building_edits']
          and set(loaded) == {'infill/531', 'osm/123456'} and loaded['osm/123456']['dx'] == 3.5)
    try:
        load_edits('{"format": "something.else", "version": 1}')
        check('loader: foreign format refused', False)
    except SystemExit:
        check('loader: foreign format refused', True)
    example = json.loads((HERE.parent / 'tests/edits.example.json').read_text(encoding='utf-8'))
    # WT-136: the example is a v2 file; this v1 check runs on its v1 part (version 1, add-only trees).
    v1_part = {k: v for k, v in example.items() if k not in ('roads', 'zones')}
    v1_part.update(version=1, trees=[t for t in example['trees'] if t['op'] == 'add'])
    check('example file loads', set(load_edits(json.dumps(v1_part))['building_edits']) == {'osm/184779854', 'infill/531'}
          and len(load_edits(json.dumps(v1_part))['osm']['elements']) == 1
          and load_edits(json.dumps(v1_part))['edit_fences'] and load_edits(json.dumps(v1_part))['edit_trees'])

    probes_v2(check)
    probe_infill(check)

    # road guard sees the result and names the building
    road = [['residential', [[0.0, 0.0], [200.0, 0.0]]]]
    on_road = {'driveBuildings': [[96, -4, 104, -4, 104, 4, 96, 4, 0, 3], [96, 20, 104, 20, 104, 28, 96, 28, 0, 3]],
               'buildingIds': ['osm/1', 'osm/2'], 'driveRoads': road, 'driveStreets': []}
    hits = road_guard(on_road)
    check('guard: footprint on the carriageway is reported with its id',
          len(hits) == 1 and hits[0][-1] == 'osm/1', str(hits))
    on_road['buildingIds'] = [None, 'osm/2']
    check('guard: rows without id are reported as "-"', road_guard(on_road)[0][-1] == '-')
    moved = apply_edit(square(100, 0), {'dz': 18.0})
    xs = list(moved.exterior.coords)[:4]
    on_road['buildingIds'] = ['osm/1', 'osm/2']
    on_road['driveBuildings'][0] = [round(v, 2) for x, z in xs for v in (x, z)] + [0, 3]
    check('guard: shifted footprint clears the carriageway', road_guard(on_road) == [])
    on_road['driveBuildings'].pop(0)
    on_road['buildingIds'].pop(0)
    check('guard: removed footprint is gone', road_guard(on_road) == [])

    # Street furniture: a zebra and a speed bump on an east-going road (dx, dz = 1, 0).
    quads = []
    ns = {'math': math, 'stats': {'crossings': 0, 'bumps': 0}, 'drive_bumps': [],
          'terrain_at': lambda *a: 10.0,
          'heights': None, 'cell_x': None, 'cell_z': None,
          'add_oriented': lambda m, a, b, c: quads.append((m, a, b, c)),
          'add_vertical_quad': lambda *a, **k: None}
    f = load_defs('build_data.py', {'add_zebra', 'add_speed_bump'}, ns)
    # A surface-based crossing needs a paintable road. Terrain-based stripes use terrain_at above.
    if 'drape_road_paint' in f['add_zebra'].__code__.co_names:
        ns.update(Polygon=Polygon, np=np, mapbox_earcut=mapbox_earcut,
                  visible_paint_surfaces=lambda area: [((0, 0, 10), area)])
        load_defs('build_data.py', {'drape_road_paint', 'triangulate_geometry',
                                    'geometry_parts', 'triangulate'}, ns)
    f['add_zebra'](0.0, 0.0, 1.0, 0.0, 7.0)
    f['add_speed_bump'](30.0, 0.0, 1.0, 0.0, 7.0)
    zebra = [q for q in quads if q[0] == 'road_marking']
    yellow = [q for q in quads if q[0] == 'bump_yellow']
    def span(quad):
        xs = [v[0] for v in quad[1:]]; zs = [v[2] for v in quad[1:]]
        return max(xs) - min(xs), max(zs) - min(zs)
    stripe = [span(q) for q in zebra]
    bump = [span(q) for q in yellow]
    check('furniture: every zebra stripe runs along the road (4.2 m x 0.52 m)',
          len(zebra) >= 6 and all(4.1 < a < 4.3 and 0.5 < b < 0.55 for a, b in stripe), str(stripe[:2]))
    check('furniture: zebra spans the carriageway across the road',
          max(v[2] for q in zebra for v in q[1:]) - min(v[2] for q in zebra for v in q[1:]) > 6.0)
    check('furniture: speed bump lies across the road (3.3 m along it, carriageway wide)',
          len(bump) == 2 and all(3.2 < a < 3.4 and b > 5.5 for a, b in bump), str(bump[:1]))
    check('furniture: speed bump row: long half across the road, angle along the road',
          ns['drive_bumps'][0][2:] == [1.65, 2.95, 0.0], str(ns['drive_bumps']))

    # real build, optional
    if len(sys.argv) > 1:
        # `buildingIds` lives in world.json, the rows in drive.json of the same package.
        world_path = Path(sys.argv[1])
        drive_path = world_path.with_name('drive.json')
        world = json.loads(world_path.read_text(encoding='utf-8'))
        drive = json.loads(drive_path.read_text(encoding='utf-8'))
        rows, ids = drive['buildings'], world.get('buildingIds')
        named = [i for i in ids if i]
        infill = sorted(int(i.split('/')[1]) for i in named if i.startswith('infill/'))
        osm = [i for i in named if i.startswith('osm/')]
        check('data: buildingIds parallel to driveBuildings', len(ids) == len(rows), f'{len(ids)} / {len(rows)}')
        check('data: infill ids are 1..n without gaps', infill == list(range(1, len(infill) + 1)), f'n={len(infill)}')
        check('data: ids unique, osm/ and infill/ only', len(set(named)) == len(named) and len(named) == len(infill) + len(osm),
              f'osm={len(osm)} infill={len(infill)} unnamed={len(ids) - len(named)}')
        left = {i for i in osm if int(i.split('/')[1]) < 0}
        addresses = world.get('buildingAddresses')
        check('data: buildingAddresses parallel to the rows', isinstance(addresses, list) and len(addresses) == len(rows),
              f'{len(addresses) if isinstance(addresses, list) else None} / {len(rows)}')
        check('data: only named buildings carry an address', isinstance(addresses, list) and all(a is None or (ids[k] and isinstance(a, str)) for k, a in enumerate(addresses)))
        print(f'     missing-buildings contours named: {len(left)}')

    print('FAILED' if failed else 'all probes passed', failed or '')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main())
