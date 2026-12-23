"""Integrate-gen review fixes: panel-tile gate and photo-tile script guards.

Plain python (also collectable by pytest):  python3 map/tests/test_okh_integrate.py
"""
import ast
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
sys.path.insert(0, str(HERE))
import build_block_photo_tiles as photo_tiles  # noqa: E402


def _extract(name, source_name='build_data.py'):
    """Compile one top-level function out of build_data.py (the script runs on import)."""
    tree = ast.parse(build_data.source() if source_name == 'build_data.py' else (HERE / source_name).read_text(encoding='utf-8'))
    node = next(n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name == name)
    module = ast.Module(body=[node], type_ignores=[])
    return compile(module, source_name, 'exec')


def test_panel_tile_gate():
    import json as _json
    import os as _os

    def resolve(env, staged, root):
        ns = {'os': _os, 'json': _json, 'ROOT': root}
        exec(_extract('resolve_panel_tile'), ns)
        old = _os.environ.get('OKHTYRKA_BLOCK_PHOTO_TILES')
        try:
            if env is None:
                _os.environ.pop('OKHTYRKA_BLOCK_PHOTO_TILES', None)
            else:
                _os.environ['OKHTYRKA_BLOCK_PHOTO_TILES'] = env
            return ns['resolve_panel_tile']()
        finally:
            if old is None:
                _os.environ.pop('OKHTYRKA_BLOCK_PHOTO_TILES', None)
            else:
                _os.environ['OKHTYRKA_BLOCK_PHOTO_TILES'] = old

    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        # Procedural staging, env off: the untouched 3x3 world.
        assert resolve(None, None, root) == (3.0, 3.0)
        (root / 'brick-textures-report.json').write_text(
            json.dumps({'panel_tile_m': [3.0, 3.0]}), encoding='utf-8')
        assert resolve('0', [3.0, 3.0], root) == (3.0, 3.0)
        # Photo staging + env 1: 6x6.
        (root / 'brick-textures-report.json').write_text(
            json.dumps({'panel_tile_m': [6.0, 6.0]}), encoding='utf-8')
        assert resolve('1', [6.0, 6.0], root) == (6.0, 6.0)
        # Photo staging without the env: the old silent mismatch is now loud.
        for env in (None, '0'):
            try:
                resolve(env, [6.0, 6.0], root)
                raise AssertionError(f'env={env!r} with photo staging must fail')
            except SystemExit:
                pass
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        # Env 1 without a staged photo report: loud, not a squeezed 6 m tile.
        try:
            resolve('1', None, root)
            raise AssertionError('env=1 without photo staging must fail')
        except SystemExit:
            pass
        # Any other env spelling is rejected instead of reading as "on" ('0' included above).
        try:
            resolve('yes', None, root)
            raise AssertionError("env='yes' must fail")
        except SystemExit:
            pass


def test_door_gaps_cover_every_door_and_downpipes_dodge_openings():
    ns = {}
    for name in ('edge_opening_gaps', 'door_gaps', 'plinth_spans', 'downpipe_positions'):
        exec(_extract(name), ns)
    length, base = 30.0, 100.0
    entry = {'openings': [(0, (i + 0.5) / 3, 1.6, base) for i in range(3)]
             + [(0, 0.25, 1.4, base + 3.0), (1, 0.5, 1.6, base)]}
    gaps = ns['door_gaps'](entry, 0, length, base)
    assert len(gaps) == 3, gaps  # doors 2..n included, other edge excluded
    for s0, s1 in ns['plinth_spans'](length, gaps):
        for door_s in (5.0, 15.0, 25.0):
            assert not (s0 < door_s < s1), (s0, s1, door_s)
    # Downpipes: nothing within any opening's half-width + clearance.
    all_gaps = ns['edge_opening_gaps'](entry, 0, length)
    spots = ns['downpipe_positions'](length, all_gaps)
    assert spots
    for s in spots:
        for _edge, t, w, _y in entry['openings']:
            if _edge == 0:
                assert abs(s - t * length) > w / 2 + 0.3, (s, t, w)
    # No openings: the preferred fractions stand.
    assert ns['downpipe_positions'](length, []) == [2.4, 15.0, 27.6]
    # Production wiring: one shared helper, no first-door-only break left.
    src = build_data.source()
    assert src.count('= door_gaps(entry') == 2
    assert src.count('door_s + width_open') == 1


def test_add_tree_targeted_caps_and_editor_bypass():
    import math as _math

    tree = ast.parse(build_data.source())
    wanted_funcs = {'add_tree', 'add_tree_tile_key', 'add_tree_pass_count'}
    wanted_assigns = {'ADD_TREE_TILE_CAP', 'STREET_TILE_CAP', 'GARDEN_TILE_CAP',
                      'YARD_TILE_CAP', 'ADD_TREE_PASS_CAPS', 'add_tree_tile_counts',
                      'add_tree_pass_counts', 'add_tree_rejected'}
    nodes = []
    for node in tree.body:
        if isinstance(node, ast.FunctionDef) and node.name in wanted_funcs:
            nodes.append(node)
        elif isinstance(node, ast.Assign) and any(
                isinstance(t, ast.Name) and t.id in wanted_assigns for t in node.targets):
            nodes.append(node)
    class _PropsKit:
        @staticmethod
        def add_trunk(*a, **k):
            return None
    ns = {'math': _math, 'tree_kind_counts': {}, 'tree_sites': [], 'props_kit': _PropsKit,
          'add_box': lambda *a, **k: None, 'add_cone': lambda *a, **k: None,
          'add_octa': lambda *a, **k: None, 'add_triangle': lambda *a, **k: None}
    exec(compile(ast.Module(body=nodes, type_ignores=[]), 'caps', 'exec'), ns)
    add_tree = ns['add_tree']

    # Garden cap binds per tile; street trees in the same tile are unaffected.
    for i in range(ns['GARDEN_TILE_CAP']):
        assert add_tree(i * 1.0, 0.0, 0.0, 1.0, 6, group='garden')
    assert not add_tree(500.0, 0.0, 0.0, 1.0, 6, group='garden')
    assert add_tree(500.0, 0.0, 0.0, 1.0, 4, group='street')
    # A different tile has its own garden budget.
    assert add_tree(1000.0, 0.0, 0.0, 1.0, 6, group='garden')
    # WT-112 editor trees bypass every cap, including a saturated pass and the backstop.
    assert add_tree(500.0, 0.0, 0.0, 1.0, 1, editor=True)
    assert ns['add_tree_rejected'].get('garden', 0) >= 1
    # Street pass is pre-checked before the expensive gates in the production loop.
    src = build_data.source()
    assert "add_tree_pass_count('street', x, z) >= STREET_TILE_CAP" in src
    assert "group='garden'" in src and "group='yard'" in src and "group='street'" in src

    # --- Every pass cap binds behaviourally at its exact boundary (values read from ns,
    # they are tuning, not contract). Fresh tiles per group: tile n spans [920n, 920n+919].
    assert ns['ADD_TREE_PASS_CAPS'] == {
        'street': ns['STREET_TILE_CAP'], 'garden': ns['GARDEN_TILE_CAP'],
        'yard': ns['YARD_TILE_CAP']}, ns['ADD_TREE_PASS_CAPS']

    def fill(group, x0, cap, kind):
        for i in range(cap):
            assert add_tree(x0 + i * 1.0, 0.0, 0.0, 1.0, kind, group=group), (group, i)
        # The (cap + 1)-th tree in the same tile is refused: the boundary is exact (>=).
        assert not add_tree(x0 + cap * 1.0, 0.0, 0.0, 1.0, kind, group=group), group

    fill('yard', 1840.0, ns['YARD_TILE_CAP'], 6)          # tile 2 (was: text-only assert)
    assert ns['add_tree_rejected'].get('yard', 0) >= 1
    fill('street', 2760.0, ns['STREET_TILE_CAP'], 4)      # tile 3
    assert ns['add_tree_rejected'].get('street', 0) >= 1

    # A refusal must not count the species (the increment sits after every cap check).
    before = dict(ns['tree_kind_counts'])
    assert not add_tree(600.0, 0.0, 0.0, 1.0, 6, group='garden')  # tile 0 garden saturated above
    assert ns['tree_kind_counts'] == before

    # Backstop: park/river trees (group=None) saturate the shared tile cap, then the
    # editor bypass still plants into the saturated tile.
    for i in range(ns['ADD_TREE_TILE_CAP']):
        assert add_tree(3680.0 + i * 1.0, 0.0, 0.0, 1.0, 1), i  # tile 4
    assert not add_tree(4100.0, 0.0, 0.0, 1.0, 1)
    assert ns['add_tree_rejected'].get('backstop', 0) >= 1
    assert add_tree(4100.0, 0.0, 0.0, 1.0, 1, editor=True)

    # Negative coordinates floor into negative tiles (the city sits mostly at x/z < 0):
    # tile -1 spans [-920, 0), so -920 and -1 share it, -921 falls into tile -2.
    key = ns['add_tree_tile_key']
    assert key(-1, 0) == key(-919.9, 0) == key(-920, 0) == (-1, 0)
    assert key(-921, 0) == (-2, 0)

    # The street pre-check runs before the blocked() gate (cheaper-cap-hit order), not merely
    # somewhere in the loop body.
    pre = src.index("add_tree_pass_count('street', x, z) >= STREET_TILE_CAP")
    gates = src.index("if blocked(x, z):\n                continue\n            if any(math.hypot(x - lx, z - lz) < 1.5 for lx, lz in lamp_sites):")
    assert pre < gates, (pre, gates)


def test_photo_normalise_black_crop():
    import numpy as np

    black = np.zeros((256, 256, 3), dtype=np.uint8)
    try:
        photo_tiles.normalise(black, 0.65)
        raise AssertionError('a solid-black crop must not divide by zero silently')
    except ValueError:
        pass


def test_photo_crop_boxes_stay_inside_the_sheet():
    photo_tiles.check_box(photo_tiles.SHEET_SIZE, (0, 0, 100, 100), 'ok')
    for box in ((-1, 0, 10, 10), (0, 0, 2721, 10), (0, 1520, 10, 1531), (10, 10, 10, 20)):
        try:
            photo_tiles.check_box(photo_tiles.SHEET_SIZE, box, 'bad')
            raise AssertionError(f'box {box} must be refused')
        except SystemExit:
            pass


def test_photo_gate_errors_fail_the_script():
    src = (HERE / 'build_block_photo_tiles.py').read_text(encoding='utf-8')
    assert 'photo tile gates failed' in src
    assert 'SHEET_SIZE' in src


def test_brick_textures_partial_photo_dir_fails():
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp) / 'out'
        photo_dir = Path(tmp) / 'empty-photo'
        photo_dir.mkdir()
        proc = subprocess.run(
            [sys.executable, str(HERE / 'build_brick_textures.py'),
             '--out', str(out), '--photo-dir', str(photo_dir)],
            capture_output=True, text=True, timeout=300)
        assert proc.returncode == 1, proc.stdout[-2000:] + proc.stderr[-2000:]
        report = json.loads((out / 'brick-textures-report.json').read_text(encoding='utf-8'))
        assert report['panel_tile_m'] == [3.0, 3.0]
        assert any('photo tile missing' in e for e in report['errors'])


if __name__ == '__main__':
    test_panel_tile_gate()
    test_door_gaps_cover_every_door_and_downpipes_dodge_openings()
    test_add_tree_targeted_caps_and_editor_bypass()
    test_photo_normalise_black_crop()
    test_photo_crop_boxes_stay_inside_the_sheet()
    test_photo_gate_errors_fail_the_script()
    test_brick_textures_partial_photo_dir_fails()
    print('okh-integrate: all probes passed')
