"""The walkways of the canyon: which mapped ways they are, and what the map leaves out of them.

A path, a stair or a track belongs to the canyon by the share of it that runs near the river or along a
cliff. Such ways get tags of their own, and the generator builds them (generator/walkways.py):

    _walk    'yes'
    _widthM  the mapped width, or the usual one of the kind
    _rail    'pipe', 'bars', 'parapet', 'balustrade' or 'none', on both sides or with '-left', '-right',
             '-valley' (where the slope goes down); a stair without `handrail` on the map gets a pipe
    _levels  heights of its points, where it is built clear of the ground

`walks` of site.json takes ways in by id, wherever they are, and changes them: any tag, and `points` [[x, z], …] or [[x, z, height], …].
A way with `highway` there is one the map does not have.
"""
import re

import numpy as np
import shapely

KINDS = {'path': 1.4, 'footway': 1.8, 'track': 2.6, 'steps': 2.0}
NARROW_M, WIDE_M = 1.2, 3.0
RIVER_M, CLIFF_M, SHARE = 75.0, 28.0, 0.35
SHORTEST_M = 1.5
SHORE_M = 0.8            # between the water and the edge of a path
STEP_M = 4.0


def _lines(elements, key, value, xy):
    return shapely.union_all([shapely.LineString([xy(p) for p in e['geometry']]) for e in elements
                              if e['type'] == 'way' and e['tags'].get(key) == value and len(e['geometry']) > 1])


def _width(tags, kind):
    given = re.match(r'\s*(\d+(?:[.,]\d+)?)', str(tags.get('width', '')))
    width = float(given[1].replace(',', '.')) if given else KINDS[kind]
    return min(max(width, NARROW_M), WIDE_M)


def ashore(points, river, half, reach):
    """The line of a path that the map draws in the water moves to the nearer bank. One that crosses the
    river (a ford) stays."""
    line = shapely.LineString(points)
    keep = half + reach + SHORE_M
    if line.crosses(river) or not line.dwithin(river, keep):
        return points, 0.0
    fine = shapely.get_coordinates(shapely.segmentize(line, STEP_M))
    at = shapely.points(fine)
    near = shapely.get_coordinates(shapely.get_point(shapely.shortest_line(river, at), 0))
    away = fine - near
    far = np.maximum(np.hypot(*away.T), 1e-6)
    push = np.maximum(keep - far, 0)
    # A path that ends at the water ends there.
    push[[0, -1]] = 0
    moved = fine + away / far[:, None] * push[:, None]
    return [tuple(p) for p in moved], float(push.max())


def fords(points, bed):
    """[(from, to)] metres along a path that crosses the river without a bridge."""
    line = shapely.LineString(points)
    if not line.crosses(bed) or bed.contains(shapely.Point(points[0])) or bed.contains(shapely.Point(points[-1])):
        return []
    parts = line.intersection(bed)
    return [sorted(round(line.project(shapely.Point(p)), 1) for p in (part.coords[0], part.coords[-1]))
            for part in getattr(parts, 'geoms', [parts]) if part.length > 6]


def mark(elements, xy, geo, site):
    """Tags the walkways of the canyon in place."""
    river, cliffs = _lines(elements, 'waterway', 'river', xy), _lines(elements, 'natural', 'cliff', xy)
    zone = shapely.union(river.buffer(RIVER_M), cliffs.buffer(CLIFF_M))
    bed = river.buffer(site['river']['widthM'] / 2 + SHORE_M)
    known = {int(i): change for i, change in site.get('walks', {}).items()}
    bridges = {way for item in site['bridges'] for way in item['wayIds']}
    # A stair the map leaves out has an id of its own and names its kind.
    elements += [{'type': 'way', 'id': i, 'tags': {'highway': c['highway']}, 'geometry': [geo(*p[:2]) for p in c['points']]}
                 for i, c in known.items() if 'highway' in c]
    count, metres, moved = {}, 0.0, 0
    for e in elements:
        tags = e['tags']
        kind = tags.get('highway')
        if e['type'] != 'way' or kind not in KINDS or e['id'] in bridges or len(e['geometry']) < 2:
            continue
        change = known.get(e['id'], {})
        if e['id'] not in known and (tags.get('footway') in ('sidewalk', 'crossing') or tags.get('tunnel') not in (None, 'no')):
            continue
        points = change.get('points') or [xy(p) for p in e['geometry']]
        line = shapely.LineString([p[:2] for p in points])
        near = e['id'] in known or line.intersection(zone).length >= SHARE * line.length
        if line.length < SHORTEST_M or not near or change.get('skip'):
            continue
        width = _width(tags, kind)
        if 'points' in change:
            e['geometry'] = [geo(*p[:2]) for p in points]
            if len(points[0]) > 2:
                tags['_levels'] = [p[2] for p in points]
        else:
            points, far = ashore(points, river, site['river']['widthM'] / 2, width / 2)
            if far > 0.05:
                moved += 1
                e['geometry'] = [geo(*p) for p in points]
        ford = fords([p[:2] for p in points], bed)
        if ford and '_levels' not in tags:
            tags['_fords'] = ford
        given = tags.get('handrail')
        rail = 'none' if kind != 'steps' or given == 'no' else 'pipe'
        tags.update({'_walk': 'yes', '_widthM': width, '_rail': rail})
        tags.update({k: v for k, v in change.items() if k not in ('points', 'note')})
        count[kind] = count.get(kind, 0) + 1
        metres += shapely.LineString([p[:2] for p in points]).length
    print(f'canyon walkways: {count}, {metres:.0f} m, {moved} moved out of the river')
