"""The floor under the decks of the models (map/generator/hidden_floor.py)."""
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import hidden_floor  # noqa: E402

# A terrace 10 m long and 4 m wide at the height of 5 m.
TERRACE = np.array([[(0, 5, -2), (10, 5, -2), (10, 5, 2)], [(0, 5, -2), (10, 5, 2), (0, 5, 2)]], float)


def test_a_deck_under_its_terrace_keeps_the_whole_floor():
    assert hidden_floor.spans(TERRACE, (0, 4.97, 0), (10, 4.97, 0), 1.8) == [(0, 1, -1.8, 1.8)]


def test_what_sticks_out_over_the_edge_is_cut():
    pieces = hidden_floor.spans(TERRACE, (0, 4.97, 0), (20, 4.97, 0), 4.0)
    assert pieces == [(0, .5, -2, 2)]


def test_a_surface_far_above_or_below_hides_nothing():
    for level in (3.0, 6.0):
        assert hidden_floor.spans(TERRACE, (0, level, 0), (10, level, 0), 1.0) == []


def test_treads_a_step_away_still_count():
    assert len(hidden_floor.spans(TERRACE, (0, 4.8, 0), (10, 5.2, 0), 1.0)) == 1


def test_only_the_models_round_a_deck_are_asked():
    far = hidden_floor.bounded(TERRACE + (100, 0, 0))
    assert len(hidden_floor.around([hidden_floor.bounded(TERRACE), far], [(0, 4.97, 0), (10, 4.97, 0)], 1.0)) == 2
    assert len(hidden_floor.around([far], [(0, 4.97, 0), (10, 4.97, 0)], 1.0)) == 0
