ROAD_WIDTH = {
    'motorway': 22, 'trunk': 21, 'primary': 18, 'secondary': 15, 'tertiary': 11,
    'residential': 7, 'unclassified': 7, 'service': 6, 'living_street': 7,
    'pedestrian': 6, 'footway': 3.0, 'path': 2.6, 'cycleway': 3.2, 'track': 4.0, 'steps': 3.0,
}
ROAD_MAT = {
    'motorway': 'road_major', 'trunk': 'road_major', 'primary': 'road_major',
    'secondary': 'road_minor', 'tertiary': 'road_minor', 'residential': 'road_minor',
    'unclassified': 'road_minor', 'service': 'road_service', 'living_street': 'road_minor',
    'pedestrian': 'road_service', 'footway': 'path', 'path': 'path', 'cycleway': 'path',
    'track': 'path', 'steps': 'path',
}
assert all(ROAD_MAT[_k] == _v for _k, _v in EDIT_ROAD_DEFAULT_SURFACE.items()), 'EDIT_ROAD_DEFAULT_SURFACE drifted from ROAD_MAT'

def road_material(tags, kind, pts):
    """Surface of an OSM road from its own tags and highway class (no photographic fallback)."""
    if tags.get('_material'):
        return tags['_material']
    if kind in ('footway', 'path', 'cycleway', 'steps', 'pedestrian'):
        return 'path'
    surface = str(tags.get('surface') or '').lower()
    if surface in ('dirt', 'earth', 'ground', 'grass', 'sand', 'mud', 'woodchips'):
        return 'road_dirt'
    if surface in ('gravel', 'compacted', 'pebblestone', 'fine_gravel'):
        return 'road_gravel'
    if surface in ('concrete', 'concrete:plates', 'paving_stones'):
        return 'road_concrete'
    if kind == 'track':
        return 'road_gravel' if surface in ('asphalt', 'paved', 'chipseal') else 'road_dirt'
    if kind == 'service':
        return 'road_service'
    return ROAD_MAT.get(kind, 'road_minor')

ROAD_LIFT = {
    'motorway': 0.20, 'trunk': 0.20, 'primary': 0.20, 'secondary': 0.17,
    'tertiary': 0.16, 'residential': 0.13, 'unclassified': 0.12, 'living_street': 0.12,
    'service': 0.10, 'pedestrian': 0.10, 'footway': 0.06, 'path': 0.05,
    'cycleway': 0.06, 'track': 0.05, 'steps': 0.05,
}
