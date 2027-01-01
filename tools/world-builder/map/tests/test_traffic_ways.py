"""One-way streets of drive.json."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import traffic_ways


def way(way_id, **tags):
    return {'type': 'way', 'id': way_id, 'tags': tags}


def test_one_way_streets_and_pieces_of_a_ring_are_listed():
    elements = [
        way(1, highway='tertiary', oneway='yes'),
        way(2, highway='secondary', junction='roundabout'),
        way(3, highway='residential', oneway='no'),
        way(4, highway='residential'),
        way(5, railway='rail', oneway='yes'),
        {'type': 'node', 'id': 6, 'tags': {'highway': 'crossing', 'oneway': 'yes'}},
        {'type': 'way', 'id': 7},
    ]
    assert traffic_ways.one_way_rows(elements, 'osm/{}'.format) == {
        'oneWay': ['osm/1', 'osm/2'], 'roundabouts': ['osm/2']}
