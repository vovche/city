"""OKH-G1 regression probes (D1 + D24): plain python, no pytest.

    python3 map/tests/test_okh_g1.py [rebuilt-work-dir]

With a work dir holding a rebuilt `assets.json` it also checks every active asset of the registry
against the placements. Under pytest set OKHTYRKA_WORK to such a dir; without it that check skips.
"""
import json
import os
import re
import sys
import tempfile
from collections import Counter
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'generator'
sys.path.insert(0, str(HERE))
import build_data  # noqa: E402
sys.path.insert(0, str(HERE))
import assets  # noqa: E402

LANDMARKS = {398592609, 398592211, 180934747}


def test_river_setback_exempts_landmarks():
    src = build_data.source()
    start = src.index('# WT-129: checked after the edit')
    block = src[start:start + 900]
    m = re.search(r"if (.*?river_limit\.intersects\(poly\)\)?):", block, re.S)
    assert m, 'river setback condition not found'
    assert "not in LANDMARK_IDS" in m.group(1), m.group(1)


def test_landmark_ids_are_the_three_vanished():
    ids = {r['osmId'] for r in assets.load_assets()}
    assert LANDMARKS <= ids


def test_gate_red_when_one_asset_missing():
    records = assets.load_assets()
    placed = [r['id'] for r in records]
    assert assets.missing_placements(records, placed) == []
    assert assets.missing_placements(records, placed[1:]) == [placed[0]]


def test_suspended_asset_is_not_required():
    records = assets.load_assets()
    suspended = dict(records[0], suspended=True)
    assert assets.missing_placements([suspended], []) == []


def check_rebuilt_data(work):
    records = assets.load_assets()
    expected = [r['id'] for r in records]
    assert len(expected) == len(set(expected)), Counter(expected).most_common(2)
    placed = json.loads((Path(work) / 'assets.json').read_text())['assets']
    placed_ids = [p['id'] for p in placed]
    duplicates = sorted(k for k, n in Counter(placed_ids).items() if n > 1)
    assert not duplicates, f'duplicate placements: {duplicates}'
    missing = sorted(set(expected) - set(placed_ids))
    unexpected = sorted(set(placed_ids) - set(expected))
    assert not missing and not unexpected, f'missing {missing}, unexpected {unexpected}'
    assert len(placed_ids) == len(expected)
    assert assets.missing_placements(records, placed_ids) == []
    assert assets.missing_placements(records, placed_ids[1:]) == [placed_ids[0]]


def test_rebuilt_data():
    work = os.environ.get('OKHTYRKA_WORK')
    if not work:
        import pytest
        pytest.skip('OKHTYRKA_WORK is not set to a rebuilt directory')
    check_rebuilt_data(work)


if __name__ == '__main__':
    for name, fn in list(globals().items()):
        if name.startswith('test_') and name != 'test_rebuilt_data':
            fn()
            print('ok', name)
    if len(sys.argv) > 1:
        check_rebuilt_data(sys.argv[1])
        print('ok test_rebuilt_data')
