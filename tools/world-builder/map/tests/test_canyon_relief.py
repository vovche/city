"""Water, street heights and paths cut into the canyon."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import relief

AXIS = np.arange(-20, 21)
POND = {'ring': [(-5, -5), (5, -5), (5, 5), (-5, 5)], 'levels': [4]}
BROOK = {'points': [(-8, 0), (8, 0)], 'levels': [6, 2]}


def hill():
    return np.full((len(AXIS), len(AXIS)), 15.0)


def test_empty_waters_leave_the_ground_alone():
    assert np.array_equal(relief.add_waters(hill(), AXIS, []), hill())


def test_pond_has_a_dry_bank():
    h = hill()
    h[26, 20] = 0
    out = relief.add_waters(h, AXIS, [POND])
    assert (out[17:24, 17:24] < 4).all()
    assert out[26, 20] > 4
    assert out[0, 0] == 15


def test_brook_runs_downhill_between_dry_banks():
    h = hill()
    h[24, :] = 0
    out = relief.add_waters(h, AXIS, [BROOK])
    bed = out[20, 12:29]
    water = np.linspace(6, 2, 17)
    assert (bed < water).all() and (np.diff(bed) < 0).all()
    assert bed + relief.BROOK_BED_M == pytest.approx(water)
    assert (out[24, 12:29] > water).all()
    assert out[0, 0] == 15


@pytest.fixture
def grid(monkeypatch):
    monkeypatch.setattr(relief, 'HALF', 20)
    monkeypatch.setattr(relief, 'CELL', 1)
    monkeypatch.setattr(relief, 'GRID', 40)


def test_cut_follows_the_profile_except_under_a_crossing_street(grid):
    at = np.array([[-10, 0], [10, 0], [0, -10], [0, 10]])
    runs = [{'id': 1, 'nodes': [0, 1], 'half': 1.4, 'bridge': False},
            {'id': 2, 'nodes': [2, 3], 'half': 1, 'bridge': False}]
    h = hill()
    h[20, 13] = 1
    out = relief.cut_walks(h, AXIS, at, np.array([3, 7, 15, 15]), runs, {1: 2.8})
    x, z = np.meshgrid(AXIS, AXIS)
    distance = np.hypot(np.maximum(abs(x) - 10, 0), z)
    street = abs(x) <= 2
    cut = (distance <= 1.4 + relief.CUT_M) & ~street
    profile = np.interp(x, [-10, 10], [3, 7])
    assert (out[cut] <= profile[cut]).all()
    assert np.array_equal(out[street], h[street])
    assert out[20, 13] == 1


def test_bank_caps_streets_and_low_bridges_only(grid, monkeypatch):
    monkeypatch.setattr(relief.city_site, 'LOW_BRIDGES', {2})
    at = np.array([(x, 3) for x in range(6)])
    runs = [{'id': 1, 'nodes': [0], 'bridge': True}, {'id': 2, 'nodes': [1], 'bridge': True},
            {'id': 3, 'nodes': [2, 3, 4, 5], 'bridge': False}]
    wet, level = np.ones_like(hill()), hill()
    wet[23, 24] = relief.river_bank.FADE_END_M + 1
    level[23, 25] = 0
    heights = np.array([30, 30, 30, 16, 30, 30])
    out = relief.on_the_bank(heights, at, runs, wet, level)
    cap = 15 + relief.BANK_STREET_M + relief.BANK_STREET_GRADE
    assert out == pytest.approx([30, cap, cap, 16, 30, 30])
