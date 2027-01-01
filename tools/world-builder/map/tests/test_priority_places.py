"""Priority signs: where they may stand, and how the audit of the streets recognises them."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import priority_signs
import road_furniture
import street_audit


def arm(pts, kind='give_way'):
    road = {'kind': 'residential', 'name': 'side', 'drawWidth': 7.0, 'width': 7.0, 'pts': pts}
    return road, {'kind': kind, 'road': 0, 'idx': 0, 'step': 1, 'back': 12.0, 'node': (0.0, 0.0)}


def test_give_way_goes_on_back_to_the_end_of_the_reach_of_the_junction():
    road, sign = arm([(0.0, 0.0), (100.0, 0.0)])
    spots = list(priority_signs.places([road], sign, 4.6))
    assert [spot[0] for spot in spots[:6]] == [12.0, 15.0, 18.0, 22.0, 26.0, 31.0]
    assert spots[6][0] == 31.25
    assert all(math.dist(spot[:2], sign['node']) < priority_signs.REACH_M for spot in spots)
    assert math.dist(spots[-1][:2], sign['node']) > priority_signs.REACH_M - 0.5
    assert len(list(priority_signs.places([road], dict(sign, kind='main'), 4.6))) == len(priority_signs.MORE_BACK_M)


def test_a_school_sign_leaves_the_asphalt_and_is_never_lost():
    spot_at = lambda more: (more, 0.0, -1.0, 0.0)
    free = lambda x, z: True
    room = lambda spot: True
    assert road_furniture.first_clear(spot_at, lambda x, z: x >= 5, room)[0] == 6.0
    assert road_furniture.first_clear(spot_at, lambda x, z: x >= 5, lambda spot: spot[0] != 6)[0] == 10.0
    assert road_furniture.first_clear(spot_at, free, lambda spot: False)[0] == 0.0   # nothing to leave
    assert road_furniture.first_clear(spot_at, lambda x, z: False, room)[0] == 0.0   # nowhere to go
    assert road_furniture.first_clear(lambda more: None, free, room) is None


def test_a_moved_sign_does_not_hide_one_that_faces_the_same_way():
    spot = (0.0, 0.0, -1.0, 0.0)
    assert not road_furniture.has_room(spot, [(2.1, 0.4, -1.0, 0.0, 'main')])
    assert road_furniture.has_room(spot, [(2.1, 0.4, 1.0, 0.0, 'main')])
    assert not road_furniture.has_room(spot, [(1.0, 1.0, 1.0, 0.0, 'main')])
    assert road_furniture.has_room(spot, [(6.0, 0.0, -1.0, 0.0, 'main')])


def layout(side, signs):
    """A main road west-east and a street that leaves it southwards along `side`."""
    main = {'kind': 'primary', 'name': 'main', 'width': 10.0, 'pts': [(-60.0, 0.0), (0.0, 0.0), (60.0, 0.0)]}
    minor = {'kind': 'residential', 'name': 'side', 'width': 7.0, 'pts': side}
    roads = [dict(row, id=row['name'], surface='road_minor', oneway=False, walk='none') | {'class': 'street'}
             for row in (main, minor)]
    empty = ('plots', 'plates', 'lamps', 'poles', 'gateBenches', 'signals', 'dashes', 'cars', 'trees', 'rivers')
    return {'roads': roads, 'signs': signs, **{key: [] for key in empty}}


def missing(rows):
    return sum(row['rule'] == 'priority-missing' for row in rows)


def test_the_audit_follows_the_bend_of_an_arm():
    # A short slanted stub at the junction, then straight south.
    side = [(0.0, 0.0), (4.0, 2.0), (4.0, 60.0)]
    sign = [-0.6, 20.0, 0.0, 1.0, 'give_way']
    assert missing(street_audit.audit(layout(side, [sign]))) == 0
    assert missing(street_audit.audit(layout(side, []))) == 1
    turned = [*sign[:2], 0.0, -1.0, 'give_way']
    assert missing(street_audit.audit(layout(side, [turned]))) == 1


def test_a_centre_line_of_the_greater_road_goes_through_a_junction():
    roads = [{'kind': 'primary', 'name': 'main', 'pts': [(-50.0, 0.0), (50.0, 0.0)]},
             {'kind': 'tertiary', 'name': 'side', 'pts': [(0.0, 0.0), (0.0, 50.0)]}]
    assert street_audit.runs_through(roads, 2.0, 0.0) is True
    assert street_audit.runs_through(roads, 20.0, 0.0) is True
    assert street_audit.runs_through(roads, 0.0, 3.0) is False
    assert street_audit.runs_through([roads[0], dict(roads[1], kind='primary')], 5.0, 0.0) is False
