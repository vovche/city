import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import embankments  # noqa: E402
import village_signs  # noqa: E402


def flat(x, z):
    return 10.0


def test_deck_is_two_metres_above_flat_fields_and_eases_to_the_ground():
    samples = embankments.profile([(0, 0), (600, 0)], flat, 2.0, taper_start=160.0)
    assert abs(samples[0][2] - 10.12) < 0.01
    assert abs(samples[-1][2] - 12.0) < 0.01
    assert max(abs(b[2] - a[2]) for a, b in zip(samples, samples[1:])) < 0.2


def test_deck_is_two_metres_above_water():
    samples = embankments.profile([(0, 0), (200, 0)], flat, 2.0, water=lambda x, z: 11.0)
    assert abs(samples[5][2] - 13.0) < 0.01


def test_rows_step_down_to_the_ground_and_triangles_face_up():
    samples = embankments.profile([(0, 0), (100, 0)], flat, 2.0)
    rows = embankments.drive_rows(samples, 4.0, flat)
    assert [round(row[0]) for row in rows[:3]] == [4, 5, 6]
    for part in embankments.triangles(samples, 4.0, flat):
        for a, b, c in part:
            assert (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]) >= 0


def test_chain_joins_ways_that_share_an_end():
    assert embankments.chain([[(0, 0), (1, 5)], [(9, 9), (1, 5)]]) == [[(0, 0), (1, 5), (9, 9)]]


def test_side_road_gets_a_ramp_up_to_the_deck():
    deck = embankments.profile([(0, 0), (200, 0)], flat, 2.0)
    ((road, samples),) = embankments.side_ramps([(7, [(96, 0), (96, 100)])], set(), [deck], flat)
    assert road == 7 and abs(samples[0][2] - 12.0) < 0.05 and samples[-1][2] < 10.6


def test_highway_has_shoulders_posts_and_a_rail_only_where_it_is_high():
    low = embankments.profile([(0, 0), (200, 0)], flat, 2.0)
    parts, boxes = embankments.highway(low, 4.5, 2.5, flat, lambda x, z: True)
    assert parts['shoulder'] and parts['white'] and not boxes
    high = embankments.profile([(0, 0), (200, 0)], flat, 3.5)
    _, boxes = embankments.highway(high, 4.5, 2.5, flat, lambda x, z: True)
    assert boxes and all(len(box) == 10 for box in boxes)


def test_platform_is_level_with_the_deck():
    deck = embankments.profile([(0, 0), (200, 0)], flat, 2.0)
    samples, half = embankments.platform(deck, (100, 10), 7.0)
    assert abs(samples[0][2] - 11.98) < 0.01 and half > 3 and samples[0][1] > 0


def test_sign_stands_before_the_turn_with_an_arrow_to_the_village():
    highway = [(x, 0) for x in range(0, 1001, 100)]
    side = [(500, 0), (500, 300)]
    turns = village_signs.turnoffs([highway, side], [('Село', 500, 320)], [highway])
    signs = village_signs.places([highway], turns)
    assert [(round(s[0]), s[5]) for s in signs] == [(300, 'right'), (700, 'left')]
