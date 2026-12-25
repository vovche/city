"""A parapet leaves room for the roads that join a bridge (map/generator/road_openings.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))

import road_openings  # noqa: E402

DECK = ('secondary', [(0.0, 0.0), (100.0, 0.0)], 15.0)
SIDE = ('residential', [(50.0, 0.0), (50.0, 40.0)], 7.0)
PATH = ('footway', [(20.0, 0.0), (20.0, 40.0)], 3.0)


def test_the_edge_opens_for_a_road_that_turns_off_and_for_nothing_else():
    crosses = road_openings.openings([DECK, SIDE, PATH])
    assert crosses((48.0, 7.8), (50.5, 7.8))
    assert not crosses((70.0, 7.8), (72.5, 7.8))
    assert not crosses((19.0, 7.8), (21.5, 7.8))
    # a wider continuation of the deck's own way reaches the edge and runs along it
    assert not road_openings.openings([('secondary', DECK[1], 18.0)])((70.0, 7.8), (72.5, 7.8))
