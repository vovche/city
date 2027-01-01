"""Pavements, curbs and the railing of a bridge (map/generator/bridge_deck.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import bridge_deck  # noqa: E402

A, B = (0.0, 0.0, 10.0, 0.0, 1.0), (2.5, 0.0, 10.0, 0.0, 1.0)


def heights(tris):
    return [p[1] for tri in tris for p in tri]


def test_both_sides_have_a_curb_a_raised_pavement_and_a_place_for_the_railing():
    carriage = bridge_deck.carriage_half(15.0, 7.0)
    assert carriage == 5.7 and bridge_deck.carriage_half(7.0, 7.0) == 3.7
    for side in (1, -1):
        walk = bridge_deck.pavement(A, B, side, carriage)
        assert set(heights(walk)) == {10.2}
        assert all(side * p[2] >= carriage for tri in walk for p in tri)
        curb, curb_box = bridge_deck.curb(A, B, side, carriage)
        assert max(heights(curb)) == 10.3 and len(curb_box) == 10
        line = bridge_deck.rail_line([A, B], side, carriage)
        assert line[1] == line[4] == 10.2 and side * line[2] > carriage
        assert len(bridge_deck.rail_box(A, B, side, carriage)) == 10
    row = bridge_deck.walk_row([A, B], 1, carriage)
    assert row[3] == 10.23 and len(row) == 7


def test_where_a_side_road_crosses_the_pavement_is_level_with_the_road():
    assert set(heights(bridge_deck.pavement(A, B, 1, 3.7, flush=True))) == {10.02}


def test_a_low_curb_keeps_its_collider():
    curb, box = bridge_deck.curb(A, B, 1, 3.7, bridge_deck.CURB_LOW_M)
    assert max(heights(curb)) == 10 + bridge_deck.CURB_LOW_M
    assert box == bridge_deck.curb(A, B, 1, 3.7)[1]


def test_lanterns_stand_in_pairs_on_the_pavements():
    places = list(bridge_deck.lamp_places([A, B], 4.6, (1.0, 99.0)))      # the second lies past the bridge
    assert [(x, round(z, 2), y) for x, z, y, *_ in places] == [(1.0, 4.3, 10.2), (1.0, -4.3, 10.2)]
    assert [(tx, side) for *_, tx, _, side in places] == [(1.0, 1), (1.0, -1)]


def test_a_narrow_pavement_widens_the_carriageway_and_keeps_the_edge_of_the_deck():
    assert abs(bridge_deck.outer_half(3.2, 1.1) - bridge_deck.outer_half(2.5)) < 1e-9
    walk = bridge_deck.pavement(A, B, 1, 3.2, walk=1.1)
    assert {round(p[2], 2) for tri in walk for p in tri} == {3.5, 4.6}
    assert bridge_deck.rail_line([A, B], 1, 3.2, 1.1) == bridge_deck.rail_line([A, B], 1, 2.5)
    row = bridge_deck.walk_row([A, B], 1, 3.2, 1.1)
    assert (row[0], row[2]) == (0.7, 4.05)
    # The post leaves room for a walker between itself and the curb.
    x, z, *_ = next(bridge_deck.lamp_places([A, B], 4.6, (1.0,), 1.1))
    assert z - 0.11 - 3.5 > 0.76
