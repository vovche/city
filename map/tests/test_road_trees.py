"""No tree stands on a roadway (map/generator/road_trees.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import road_trees  # noqa: E402

ROADS = [('residential', [(0.0, 0.0), (100.0, 0.0)], 7.0), ('footway', [(0.0, 20.0), (100.0, 20.0)], 3.0)]


def test_a_tree_on_the_asphalt_goes_and_one_beside_it_or_on_a_footway_stays():
    hit = road_trees.on_carriageway([(50, 0), (50, 3.8), (50, 4.5), (50, 20)], road_trees.corridors(ROADS))
    assert hit == [True, True, False, False]


def test_the_row_ranges_follow_the_rows():
    rows = [[10, 0, 10], [20, 0, 0], [30, 0, 10], [40, 0, 0], [50, 0, 10]]
    ranges = {'woods': [0, 3], 'banks': [3, 5]}
    assert road_trees.drop_from_rows(rows, ranges, road_trees.corridors(ROADS)) == 2
    assert [row[0] for row in rows] == [10, 30, 50]
    assert ranges == {'woods': [0, 2], 'banks': [2, 3]}


def test_a_tree_on_a_path_steps_aside_onto_free_ground_or_goes():
    path = [((0, 0, 9), (100, 0, 9), (100, 0, 11)), ((0, 0, 9), (100, 0, 11), (0, 0, 11))]
    strips = road_trees.walkways(path)
    rows = [[10, 0, 10], [20, 0, 30], [30, 0, 10]]
    ranges = {'woods': [0, 3]}
    assert road_trees.move_off_walkways(rows, ranges, strips, [], lambda x, z: 5.0) == (2, 0)
    assert rows[1] == [20, 0, 30]
    assert rows[0][1] == 5.0 and not any(road_trees.on_carriageway([(rows[0][0], rows[0][2])], strips))
    boxed = [[10, 0, 10]]
    everywhere = road_trees.walkways([((-99, 0, -99), (999, 0, -99), (10, 0, 999))])
    assert road_trees.move_off_walkways(boxed, {}, strips, everywhere, lambda x, z: 0) == (0, 1)
    assert boxed == []
