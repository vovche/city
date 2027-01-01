"""Footbridge spans, side entrances and the paths that meet them."""
import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import foot_bridges
import viaducts
import walkway_builder
import walkway_rails
import walkways


def bridge(monkeypatch, style, **options):
    item = {'style': style, 'endsM': [5, 5], **options}
    monkeypatch.setattr(viaducts, 'ITEMS', {7: item})
    road = {'id': 7, 'kind': 'footway', 'pts': [(0, 0), (30, 0)]}
    record, = viaducts.records([road], lambda x, z: 1, lambda kind, material: 0.1, {})
    return record


def triangles(record):
    frame = lambda s: (s, 0, 1, 0)
    return np.array([tri for _, tri in foot_bridges.structure(record, frame, lambda x, z: 0)])


@pytest.mark.parametrize('style', foot_bridges.STYLES)
def test_structure_stays_within_the_span(monkeypatch, style):
    mesh = triangles(bridge(monkeypatch, style))
    assert len(mesh) and mesh.shape[1:] == (3, 3)
    assert np.isfinite(mesh).all()
    assert mesh[:, :, 0].min() >= -1 and mesh[:, :, 0].max() <= 31


def test_planks_without_a_handrail(monkeypatch):
    assert len(triangles(bridge(monkeypatch, 'planks'))) and not len(triangles(bridge(monkeypatch, 'planks', rails=False)))


def test_sag_below_the_line_between_landings(monkeypatch):
    record = bridge(monkeypatch, 'hanging', endsM=[6, 10], sagM=1.5)
    assert [foot_bridges.sag(record['item'], t) for t in (0, 0.5, 1)] == [0, 1.5, 0]
    samples = record['samples']
    assert [samples[k][2] for k in (0, len(samples) // 2, -1)] == pytest.approx([6, 6.5, 10])


def rail_sections(mesh, side):
    x, y, z = mesh.transpose(2, 0, 1)
    rail = x[((side * z > 0) & (y > 5.7) & (abs(z) < 1.26)).all(axis=1)]
    return {s for s in range(1, 30, 2) if ((rail.min(axis=1) <= s) & (rail.max(axis=1) >= s)).any()}


def check_opening(monkeypatch, style, sections, missing):
    record = bridge(monkeypatch, style)
    full = set(range(1, 30, 2))
    before = triangles(record)
    assert rail_sections(before, 1) == rail_sections(before, -1) == full
    record['open'] = {1: sections}
    after = triangles(record)
    assert rail_sections(after, -1) == full
    assert rail_sections(after, 1) == full - missing


@pytest.mark.parametrize('style', foot_bridges.STYLES)
def test_only_the_requested_side_opens(monkeypatch, style):
    check_opening(monkeypatch, style, [4], {11})


@pytest.mark.parametrize('style', foot_bridges.STYLES)
def test_adjacent_openings_make_one_gap(monkeypatch, style):
    check_opening(monkeypatch, style, range(4, 8), set(range(11, 20, 2)))


@pytest.mark.parametrize('distance, levels, expected', [(0, [2, 7], True), (0, [7, 2], False), (6, [7, 7], False)])
def test_join_at_the_height_of_the_edge(distance, levels, expected):
    edge = [(0, 0, 7), (4, 0, 7)]
    walk = walkways.Walk(1, {'highway': 'path', '_levels': levels}, [(2, 10), (2, distance)])
    assert walkways.joins([walk], edge, lambda x, z: 0) is expected


@pytest.mark.parametrize('direction', [-1, 1])
def test_level_treads_on_steep_and_gentle_slopes(direction):
    levels = direction * walkways.RISER_M * np.array([0, 12, 14])
    walk = walkways.Walk(1, {'highway': 'steps', '_levels': levels.tolist()}, [(0, 0), (2, 0), (10, 0)])
    top = []
    def add(material, *tri):
        if material == walkway_rails.PAVED['stone'][0]:
            top.append(tri)

    builder = walkway_builder.Builder(add, lambda x, z: -5)
    s, h = builder.build(walk)
    starts, ends, heights = np.array(walkways.treads(walk, s, h)).T
    assert starts[0] == 0 and ends[-1] == 10 and (ends > starts).all()
    assert starts[1:] == pytest.approx(ends[:-1])
    assert heights == pytest.approx(direction * walkways.RISER_M * np.arange(15))
    assert starts[12] < 2 < ends[12]
    assert top and all(a[1] == b[1] == c[1] for a, b, c in top)
    assert sorted({a[1] for a, _, _ in top}) == pytest.approx(sorted(heights))


def test_no_post_is_left_where_the_railing_ends_before_a_street(monkeypatch):
    record = bridge(monkeypatch, 'planks')
    last = len(record['samples']) - 2
    record['open'] = {1: [last - 1, last]}
    mesh = triangles(record)
    one, other = (mesh[((side * mesh[:, :, 2]) > 0).all(axis=1)][:, :, 0].max() for side in (1, -1))
    assert one == pytest.approx(24, abs=0.1) and other == pytest.approx(30, abs=0.1)     # with a post of its own at the end
    posts = mesh[(np.ptp(mesh[:, :, 1], axis=1) > 1) & (mesh[:, :, 2] > 0).all(axis=1)]
    assert posts[:, :, 0].max() == pytest.approx(one, abs=0.1)


def test_the_frame_of_a_hanging_bridge_stands_where_its_ropes_begin(monkeypatch):
    record = bridge(monkeypatch, 'hanging')
    feet = lambda side: sorted({round(float(t[:, 0].mean()), 0) for t in triangles(record) if t[:, 1].min() < 0 and side * t[0, 2] > 0})
    assert feet(1) == feet(-1) == [1, 29]
    record['open'] = {1: [0, 1]}
    assert feet(1) == [5, 29] and feet(-1) == [1, 29]


@pytest.mark.parametrize('ask, planks, high, street, opened', [
    (True, True, 0.2, True, True), (False, True, 0.2, True, False), (True, False, 0.2, True, False),
    (True, True, 5.0, True, False), (True, True, 0.2, False, False)])
def test_railing_stays_off_the_asphalt_of_a_street(ask, planks, high, street, opened):
    from types import SimpleNamespace
    text = (Path(__file__).resolve().parents[1] / 'generator/stages/20_bridges.py').read_text(encoding='utf-8')
    rule = text[text.index('(city_site.RAILS_OFF_STREETS'):]
    rule = rule[:rule.index('for s in (sa, sb)]))') + len('for s in (sa, sb)]))')]
    scope = {'city_site': SimpleNamespace(RAILS_OFF_STREETS=ask), 'on_planks': planks, 'mesh_height': lambda x, z: 10.0,
             'sa': (0, 0, 10 + high, 0, 1, 0), 'sb': (2, 0, 10 + high, 0, 1, 0), 'side': 1, 'half_w': 0.75,
             'road_through': lambda a, b: street}
    assert bool(eval(rule, scope)) is opened
