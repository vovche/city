"""Ground without plants and graves of the generator."""
import sys
from pathlib import Path

from shapely.geometry import Point

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import clearings

SITES = {'grave': {'clear': [[0, 0, 4, 0, 4, 4]], 'solids': [[10, 0, 11, 0, 11, 1, 10, 1, 0, 2]], 'decks': [[1, 20, 0, 5, 30, 0, 5]]}}


def test_no_clearings_change_nothing():
    assert clearings.shapes([], SITES) == []
    assert clearings.grave_free([], SITES, [([(0, 0), (9, 0)], 3)]) is None


def test_room_round_a_model():
    shape, = clearings.shapes([{'model': 'grave', 'roomM': 2}], SITES)
    assert all(shape.contains(Point(p)) for p in ((3, 1), (12.5, 0.5), (25, 2.9), (-1.5, 0)))
    assert not any(shape.contains(Point(p)) for p in ((7.5, 0.5), (25, 3.5), (15, 0)))


def test_graves_keep_off_paths():
    zone = clearings.grave_free([{'ring': [[50, 50], [60, 50], [60, 60], [50, 60]]}], SITES, [([(0, 0), (20, 0)], 3), ([(1, 1)], 3)])
    assert zone.contains(Point(10, 2)) and zone.contains(Point(55, 55))
    assert not zone.contains(Point(10, 2.2))
