"""Ground levelled by hand (relief_pads.py) and models that stand by themselves (assets.py)."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import assets
from relief_pads import apply_pads

AXIS = np.linspace(-50, 50, 21)
SQUARE = [[-20, -20], [20, -20], [20, 20], [-20, 20]]


def hill():
    return np.full((21, 21), 10.0)


def test_level_and_inset():
    out = apply_pads(hill(), AXIS, [{'ring': SQUARE, 'inset': 6, 'from': [0, 0, 3]}], 2)
    assert out[10, 10] == 5 and out[10, 6] == 10 and out[0, 0] == 10


def test_slope_runs_between_its_ends():
    out = apply_pads(hill(), AXIS, [{'ring': SQUARE, 'from': [-10, 0, 0], 'to': [10, 0, 8]}], 0)
    assert out[10, 7] == 0 and out[10, 10] == pytest.approx(4) and out[10, 13] == 8


def test_most_only_lowers():
    pads = [{'line': [[-40, 0], [40, 0]], 'reach': 6, 'most': 12}, {'line': [[-40, 0], [40, 0]], 'reach': 6, 'most': 7}]
    out = apply_pads(hill(), AXIS, pads, 0)
    assert out[10, 10] == 7 and out[13, 10] == 10
    assert (apply_pads(hill(), AXIS, pads[:1], 0) == 10).all()
    assert (apply_pads(hill(), AXIS, [], 0) == 10).all()


def test_surface_and_line_with_heights():
    flat = {'ring': SQUARE, 'points': [[-20, -20, 2], [20, -20, 2], [20, 20, 6], [-20, 20, 6]]}
    out = apply_pads(hill(), AXIS, [flat], 0)
    assert out[10, 10] == pytest.approx(4) and out[8, 10] == pytest.approx(3) and out[0, 0] == 10
    line = {'line': [[-40, 0, 4], [40, 0, 12]], 'reach': 6, 'cap': True}
    out = apply_pads(hill(), AXIS, [line], 0)
    assert out[10, 6] == pytest.approx(6) and out[11, 6] == pytest.approx(6)
    assert out[10, 17] == 10 and out[13, 6] == 10          # it only lowers, and only within reach


def test_site_height_wins_over_the_ground():
    place = {'anchor': 'site', 'x': 1, 'z': 2, 'yaw': 0}
    assert assets.resolve_placement({'id': 'a', 'placement': place}, 0, 7, 0, 1, 0)['y'] == 7
    assert assets.resolve_placement({'id': 'a', 'placement': {**place, 'y': 0.0}}, 0, 7, 0, 1, 0)['y'] == 0


@pytest.mark.parametrize('site', [{'solids': [[0] * 9]}, {'solids': [[0] * 8 + [5, 4]]}, {'decks': [[1, 0, 0, 0]]}])
def test_bad_site_is_refused(tmp_path, site):
    def fail(reason, _detail=''):
        raise assets.AssetError(reason)
    path = tmp_path / 'site.json'
    path.write_text(json.dumps(site), encoding='utf-8')
    with pytest.raises(assets.AssetError):
        assets.load_site(path, fail)
