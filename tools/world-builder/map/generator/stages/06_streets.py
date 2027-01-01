# WT-106: `map/sources/streets` pins what OSM tags cannot tell: the road surface of listed OSM
# ways (`_material`) and the weighted street-front fence mix of the plots that face them.
_street_overrides = sources.entries('streets')
STREET_FENCE_MIX = {}
STREET_PAVEMENT = {way: street['pavement'] for street in _street_overrides if 'pavement' in street for way in street['wayIds']}
STREET_CHOICES = {}   # way id → the entry of map/sources/streets that names it
if _street_overrides:
    _street_way_ids = {}
    for _street in _street_overrides:
        _street_way_ids.update(dict.fromkeys(_street['wayIds'], _street.get('surface')))
        STREET_CHOICES.update(dict.fromkeys(_street['wayIds'], _street))
        _mix = {name: float(weight) for name, weight in (_street.get('fences') or {}).items() if weight > 0}
        if _mix:
            for _way_id in _street['wayIds']:
                STREET_FENCE_MIX[_way_id] = sorted(_mix.items())
    for _el in osm['elements']:
        if _el.get('id') in _street_way_ids and 'highway' in (_el.get('tags') or {}):
            if _street_way_ids[_el['id']]:
                _el['tags']['_material'] = _street_way_ids[_el['id']]
    print('street overrides', len(_street_way_ids), flush=True)


# A footbridge replaces the road bridge of its way: no car route, no road deck
# (31_footbridges.py builds what stands there).
FOOTBRIDGES = sources.entries('footbridges')
_footway_ids = {way_id for item in FOOTBRIDGES for way_id in item['wayIds']}
for _el in osm['elements']:
    if _el.get('id') in _footway_ids and 'highway' in (_el.get('tags') or {}):
        _el['tags']['highway'] = 'footway'


def apply_road_edits(elements, changes, fence_mix):
    """WT-136: session changes of existing roads, applied after `map/sources/streets` so the session
    wins field by field. `remove` drops the way before every pass; `fences` replaces the whole mix."""
    ways = {el['id']: el for el in elements
            if el.get('type') == 'way' and 'highway' in (el.get('tags') or {})}
    dropped = set()
    for way_id in sorted(changes):
        change, el = changes[way_id], ways[way_id]
        if change.get('remove'):
            dropped.add(way_id)
            fence_mix.pop(way_id, None)
            continue
        if 'kind' in change:
            el['tags']['highway'] = change['kind']
        if 'surface' in change:
            el['tags']['_material'] = change['surface']
        if 'fences' in change:
            fence_mix[way_id] = list(change['fences'])
    elements[:] = [el for el in elements if not (el.get('type') == 'way' and el.get('id') in dropped
                                                 and 'highway' in (el.get('tags') or {}))]
    return len(changes) - len(dropped), len(dropped)

STREET_FENCE_MIX.update(edit_road_fences)
_roads_changed, _roads_removed = apply_road_edits(osm['elements'], edit_road_changes, STREET_FENCE_MIX)
print('session roads: new', len(edit_roads_new), 'changed', _roads_changed, 'removed', _roads_removed, flush=True)
