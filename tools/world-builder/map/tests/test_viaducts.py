"""The rigid frame, a passage through an approach and the railings that site.json leaves out."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import viaducts

CANYON = lambda x, z: 40.0 if x < 60 or x > 320 else 2.0


def bridge(monkeypatch, ground, length, **item):
    monkeypatch.setattr(viaducts, 'ITEMS', {7: {'carriageM': 7, **item}})
    road = {'id': 7, 'kind': 'primary', 'pts': [(0, 0), (length, 0)]}
    record, = viaducts.records([road], ground, lambda kind, material: 0.1, {})
    return record


def triangles(record, ground):
    return np.array([tri for _, tri in viaducts.structure(record, ground)])


def test_frame_stands_on_the_ground_and_leaves_the_river_free(monkeypatch):
    record = bridge(monkeypatch, CANYON, 379, style='frame', legsM=[122, 291], columnsM=[40, 80, 340])
    mesh = triangles(record, CANYON)
    assert np.isfinite(mesh).all()
    assert mesh[:, :, 1].max() <= 40.1 and mesh[:, :, 1].min() < 2
    middle = mesh[(mesh[:, :, 0].min(axis=1) > 130) & (mesh[:, :, 0].max(axis=1) < 283)]
    assert len(middle) and middle[:, :, 1].min() > 34
    assert all(s[2] == pytest.approx(40.1) for s in record['samples'])


@pytest.mark.parametrize('passages, blocked', [([], True), ([{'at': [11, 0], 'widthM': 6}], False)])
def test_passage_through_an_approach(monkeypatch, passages, blocked):
    ground = lambda x, z: 30.0
    record = bridge(monkeypatch, ground, 186, style='steel', spans=7, spanM=19.5, passages=passages, endsM=[40, 40])
    mesh = triangles(record, ground)
    low = mesh[mesh[:, :, 1].min(axis=1) < 39]
    inside = (low[:, :, 0].min(axis=1) < 13.9) & (low[:, :, 0].max(axis=1) > 8.1)
    assert inside.any() == blocked


def test_railing_gaps_come_only_from_the_site(monkeypatch):
    plain = bridge(monkeypatch, CANYON, 30, style='beam')
    gap = bridge(monkeypatch, CANYON, 30, style='beam', railGaps=[[1, 25, 30]])
    pieces = range(len(plain['samples']) - 1)
    assert not any(viaducts.rail_gap(plain, i, side) for i in pieces for side in (1, -1))
    assert [i for i in pieces if viaducts.rail_gap(gap, i, 1)] == list(pieces)[-2:]
    assert not any(viaducts.rail_gap(gap, i, -1) for i in pieces)
