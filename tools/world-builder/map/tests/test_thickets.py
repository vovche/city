"""Bushes from photographs (thickets.py) and streets on the bank of a river (relief.py)."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import relief
import thickets


def test_bushes_stay_in_their_strip_and_between_their_heights():
    strip = {'line': [[0, 0], [200, 0]], 'reach': 6, 'spacingM': 3, 'heightM': [1.2, 3]}
    rows = list(thickets.places([strip], [], False))
    assert len(rows) > 60 and rows == list(thickets.places([strip], [], False))
    assert all(0 <= x <= 200 and abs(z) <= 6 and 1.2 <= tall <= 3 for x, z, tall in rows)


def test_cliffs_get_bushes_above_and_below_but_not_on_the_face():
    wall = {'points': [[x, 0.0, 0.0, 1.0, 12.0] for x in range(0, 200, 5)]}
    rows = list(thickets.places([], [wall], True))
    assert any(z < 0 for _, z, _ in rows) and any(z > 0 for _, z, _ in rows)
    assert all(not -3 < z < 5 for _, z, _ in rows)
    low = {'points': [[x, 0.0, 0.0, 1.0, 2.0] for x in range(0, 200, 5)]}
    assert not list(thickets.places([], [low], True)) and not list(thickets.places([], [wall], False))


def test_streets_by_the_water_keep_to_the_bank_and_bridges_do_not():
    size = relief.GRID + 1
    wet, level = np.full((size, size), 100.0), np.zeros((size, size))
    wet[10, 10:12], level[10, 10:12] = 4.0, 7.0
    at = np.array([[k * relief.CELL - relief.HALF, 10 * relief.CELL - relief.HALF] for k in (10, 11, 40)])
    runs = [{'bridge': False, 'nodes': [0, 2]}, {'bridge': True, 'nodes': [1]}]
    out = relief.on_the_bank(np.array([20.0, 20.0, 20.0]), at, runs, wet, level)
    assert out[0] == 7 + relief.BANK_STREET_M + 4 * relief.BANK_STREET_GRADE and list(out[1:]) == [20, 20]
