# --- raised roads (map/sources/embankments) ----------------------------------
# Before the bridges: an embankment is solid, so its ways get no water bridge.
import embankment_build
import embankments

embanked_ids = set()
embankment_decks = []
embankment_rails = []
EMBANKMENT_MATERIALS = {'asphalt': 'road_major', 'shoulder': 'road_gravel', 'slope': 'ground_grass_1',
                        'line': 'road_marking', 'white': 'road_marking', 'black': 'sign_pole',
                        'rail': 'bridge_concrete'}


def _water_level(x, z):
    point = Point(x, z)
    levels = [body['level_at'](x, z) for body in water_bodies
              if body['poly'].distance(point) < embankments.FIELD_REACH_M]
    return max(levels) if levels else None


def _embankment_ground(x, z):
    return terrain_at(x, z, heights, cell_x, cell_z)


def _inside_city(x, z):
    return abs(x) <= HALF_X and abs(z) <= HALF_Z


def _add_embankment(parts):
    for part, tris in parts.items():
        material = EMBANKMENT_MATERIALS[part]
        for tri in tris:
            if part == 'slope':
                add_triangle(material, *tri, uv=ground_uvs(tri))
            elif part in ('asphalt', 'shoulder'):
                add_triangle(material, *tri, uv=[(p[0] / 4.0, p[2] / 4.0) for p in tri])
            else:
                add_triangle(material, *tri)


_ways = {el['id']: [xy(lon, lat) for lon, lat in way_points(el.get('geometry'))]
         for el in osm['elements'] if el.get('type') == 'way' and 'highway' in (el.get('tags') or {})}
_entries = sources.entries('embankments')
for entry in _entries:
    embanked_ids.update(entry['wayIds'] + entry.get('lanes', []))
_other_roads = [r for r in way_records if r['kind'] != 'path' and r['id'] not in embanked_ids]
for entry in _entries:
    _parts, _rows, _boxes, _decks = embankment_build.build(
        entry, _ways, [p for r in _other_roads for p in r['pts']], _embankment_ground,
        _inside_city, _water_level)
    _add_embankment(_parts)
    drive_bridges.extend(_rows)
    embankment_rails.extend(_boxes)
    embankment_decks.extend(_decks)
_ramps = embankments.side_ramps([(r['id'], r['pts']) for r in _other_roads], embanked_ids,
                                embankment_decks, _embankment_ground)
for _, samples in _ramps:
    if _inside_city(samples[0][0], samples[0][1]):
        _deck, _slope, _ = embankments.triangles(samples, 2.6, _embankment_ground)
        _add_embankment({'shoulder': _deck, 'slope': _slope})
        drive_bridges.extend(embankments.drive_rows(samples, 2.6, _embankment_ground))
print('embankments', len(embankment_decks), 'side ramps', len(_ramps), 'rails', len(embankment_rails), flush=True)
