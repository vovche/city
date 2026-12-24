"""Unit tests for the instanced-tree export (`trees.json`) contract.

Run: python map/tests/test_instanced_trees.py
No files outside a temporary directory; deterministic; no network.
"""
import ast
import json
import math
import sys
import tempfile
from pathlib import Path

import numpy as np
from shapely.geometry import LineString, Point

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
sys.path.insert(0, str(HERE))


def _build_data_ns(*names):
    """Compile selected top-level defs/assignments out of build_data.py (a script, not a module)."""
    tree = ast.parse(build_data.source())
    wanted = set(names)
    nodes = []
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name in wanted:
            nodes.append(node)
        elif isinstance(node, ast.Assign):
            targets = {t.id for t in node.targets if isinstance(t, ast.Name)}
            if targets & wanted:
                nodes.append(node)
    ns = {'math': math, 'json': json}
    exec(compile(ast.Module(body=nodes, type_ignores=[]), 'build_data.py', 'exec'), ns)
    return ns


def test_tree_kind_to_species_mapping():
    ns = _build_data_ns('TREE_KIND_TO_SPECIES', 'tree_kind_to_species')
    fn = ns['tree_kind_to_species']
    expected = {0: 0, 1: 1, 2: 2, 3: 3, 4: 4, 5: 0, 6: 4, 7: 1}
    for kind in range(8):
        assert fn(kind) == expected[kind], (kind, fn(kind))
    # Unknown / legacy kinds fall back to linden (4), matching add_tree's else branch.
    assert fn(8) == 4 and fn(-1) == 4 and fn(None) == 4


def test_instanced_tree_yaw_is_deterministic():
    ns = _build_data_ns('instanced_tree_yaw')
    yaw = ns['instanced_tree_yaw']
    samples = [(0.0, 0.0), (123.45, -678.9), (-4600.0, 4600.0), (1e-6, -1e-6), (573.9, 356.9)]
    values = []
    for x, z in samples:
        value = yaw(x, z)
        assert math.isfinite(value) and 0.0 <= value < math.tau, (x, z, value)
        assert value == yaw(x, z)
        values.append(value)
    assert len(set(round(v, 9) for v in values)) > 1
    assert yaw(123.45, -678.9) == values[1]


def test_record_instanced_tree_and_schema_validation():
    ns = _build_data_ns('instanced_tree_yaw', 'instanced_trees', 'tree_cleared', 'record_instanced_tree',
                        'TREE_SPECIES', 'trees_doc_errors', 'validate_trees_doc')
    ns['tree_clear_zone'] = None
    record = ns['record_instanced_tree']
    record(10.5, 2.25, -4.0, 1.2, 3)
    row = ns['instanced_trees'][-1]
    assert row[:5] == [10.5, 2.25, -4.0, 1.2, 3]
    assert abs(row[5] - ns['instanced_tree_yaw'](10.5, -4.0)) < 1e-12
    record(0.0, 1.0, 0.0, 0.9, 5, yaw=1.25)
    assert ns['instanced_trees'][-1][5] == 1.25

    validate = ns['validate_trees_doc']
    errors = ns['trees_doc_errors']
    doc = {
        'format': 'bell-trees',
        'version': 1,
        'species': list(ns['TREE_SPECIES']),
        'trees': [row, [0.0, 1.0, 0.0, 0.9, 5, 1.25]],
    }
    assert validate(doc) and errors(doc) == []
    bad_docs = [
        [],                                                                   # root
        {**doc, 'format': 'other'},
        {**doc, 'version': 2},
        {**doc, 'species': ['spruce']},
        {**doc, 'trees': 'nope'},
        {**doc, 'trees': [[1, 2, 3]]},                                        # row length
        {**doc, 'trees': [[1, 2, float('nan'), 1, 0, 0.1]]},                  # non-finite
        {**doc, 'trees': [[1, 2, 3, 0, 0, 0.1]]},                             # scale
        {**doc, 'trees': [[1, 2, 3, 1, 6, 0.1]]},                             # species idx
        {**doc, 'trees': [[1, 2, 3, 1, 0, math.tau]]},                        # yaw range
    ]
    for bad in bad_docs:
        assert not validate(bad) and errors(bad), bad


def test_row_ranges_tell_kinds_of_place_apart():
    ns = _build_data_ns('instanced_trees', 'tree_row_ranges', 'note_tree_rows')
    rows, note = ns['instanced_trees'], ns['note_tree_rows']
    rows.extend([[0.0] * 6] * 5)
    assert note('edge', 2) == 5
    rows.extend([[0.0] * 6] * 3)
    assert note('wood', 5) == 8
    assert ns['tree_row_ranges'] == {'edge': [2, 5], 'wood': [5, 8]}


def _valley_input(out, *, trees=None):
    half, grid = 4600.0, 28
    cell = 2 * half / grid
    heights = [[10.0] * (grid + 1) for _ in range(grid + 1)]
    pts = [(-600.0 + i * 1.5, -20.0) for i in range(800)]
    line = LineString(pts)
    body = {'id': 'merged-okhtyrka', 'poly': line.buffer(7.5), 'kind': 'river', 'width': 15.0,
            'pts': pts, 'level_at': lambda x, z: 10.0 + (x + 600) * 0.0005}
    groups, uvs = {}, {}

    def add_triangle(mat, a, b, c, uv=None):
        groups.setdefault(mat, []).append((a, b, c))
        if uv is not None:
            uvs.setdefault(mat, []).append([tuple(p) for p in uv])

    def terrain_at(x, z, *rest):
        gx, gz = (x + half) / cell, (z + half) / cell
        ix = min(max(int(gx), 0), grid - 1)
        iz = min(max(int(gz), 0), grid - 1)
        fx, fz = min(max(gx - ix, 0), 1), min(max(gz - iz, 0), 1)
        h00, h10, h01, h11 = heights[iz][ix], heights[iz][ix + 1], heights[iz + 1][ix], heights[iz + 1][ix + 1]
        return h00 + (h10 - h00) * fx + (h11 - h10) * fz if fz <= fx else h00 + (h01 - h00) * fz + (h11 - h01) * fx

    road = [('residential', [(20, -500), (20, 500)], 7.0),
            ('residential', [(-40, -500), (-40, 500)], 7.0)]
    inp = {
        'work': out, 'heights': heights, 'cell_x': cell, 'cell_z': cell, 'terrain_at': terrain_at,
        'half_x': half, 'half_z': half, 'water_bodies': [body], 'add_triangle': add_triangle,
        'group_uvs': uvs, 'road_segments': road,
        'drive_kinds': {'primary', 'secondary', 'tertiary', 'residential', 'unclassified',
                        'living_street', 'pedestrian', 'service'},
        'bridge_records': [{'corridor': LineString([(20, -500), (20, 500)]).buffer(5.0)}],
        'building_union': Point(1e8, 1e8).buffer(1), 'surface_polys': {'park': []},
        'mapped_forest': Point(1e8, 1e8).buffer(1),
    }
    return inp, groups, uvs


def test_river_valley_instanced_export():
    import river_valley
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        trees = []
        inp, groups, _uvs = _valley_input(out)
        banks = river_valley.build(inp, instanced_trees=trees, instanced_only=True)
        manifest = json.loads((out / 'river-valley.json').read_text(encoding='utf-8'))
        assert len(banks) == 1 and manifest['format'] == 1
        assert manifest['stats']['willows'] + manifest['stats']['alders'] > 0
        assert trees, 'river willows/alders should be exported to instanced_trees'
        for row in trees:
            assert len(row) == 6
            x, base, z, scale, species_idx, yaw = row
            assert all(isinstance(v, (int, float)) and math.isfinite(v) for v in (x, base, z, scale, yaw))
            assert species_idx == 5 and scale > 0
            assert 0.0 <= yaw < math.tau
            assert abs(yaw - river_valley.instanced_tree_yaw(x, z)) < 1e-12
        # GLB keeps the non-tree river content and drops only the willow/alder cards + trunks.
        assert 'tree_trunk' not in groups or not groups['tree_trunk']
        for mat in ('water', 'ground_wet_bank', 'river_atlas'):
            assert groups.get(mat), f'missing non-tree river geometry {mat}'


def test_region_tree_rows_and_build_data_canopy_wiring():
    import fetch_meta_canopy as fmc
    import build_region
    pts = [(100.0, 200.0, 50.0, 13.0, 3.0, 'region_tree_a'),
           (-100.0, -200.0, 40.0, 10.2, 2.5, 'region_tree_b')]
    rows = build_region.region_tree_rows(pts)
    assert len(rows) == 2
    for row, (x, z, base, height, _r, material) in zip(rows, pts):
        species = 0 if material == 'region_tree_a' else 1
        assert row[0] == x and row[1] == base and row[2] == z
        assert row[4] == species
        assert abs(row[3] - height / fmc.TREE_SPECIES_BASE_HEIGHT_M[species]) < 1e-12
        assert abs(row[5] - build_region.instanced_tree_yaw(x, z)) < 1e-12
        assert 0.0 <= row[5] < math.tau
    ns = _build_data_ns('TREE_SPECIES', 'trees_doc_errors', 'validate_trees_doc')
    doc = {'format': 'bell-trees', 'version': 1,
           'species': list(ns['TREE_SPECIES']), 'trees': rows}
    assert ns['validate_trees_doc'](doc) and ns['trees_doc_errors'](doc) == []

    src = build_data.source()
    assert 'import fetch_meta_canopy' in src
    assert 'fetch_meta_canopy.apply_canopy_heights(instanced_trees' in src
    tree = ast.parse(src)
    node = next(n for n in tree.body if isinstance(n, ast.FunctionDef)
                and n.name == 'canopy_tree_species')
    env = {'math': math}
    exec(compile(ast.Module(body=[node], type_ignores=[]), 'build_data.py', 'exec'), env)
    pick = env['canopy_tree_species']
    samples = [(0.0, 0.0), (123.4, -567.8), (-4600.0, 4600.0), (573.9, 356.9),
               (20.0, 30.0), (-2502.9, -153.4), (100.0, 200.0)]
    picked = [pick(x, z) for x, z in samples]
    assert all(v in (0, 1, 3) for v in picked)
    assert picked == [pick(x, z) for x, z in samples]
    assert len(set(picked)) > 1


if __name__ == '__main__':
    test_tree_kind_to_species_mapping()
    test_instanced_tree_yaw_is_deterministic()
    test_record_instanced_tree_and_schema_validation()
    test_row_ranges_tell_kinds_of_place_apart()
    test_river_valley_instanced_export()
    test_region_tree_rows_and_build_data_canopy_wiring()
    print('test_instanced_trees: OK')
