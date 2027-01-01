"""Inputs of the Kamianets-Podilskyi map out of the raw downloads.

    python prepare.py --osm RAW.json --fabdem N48E026_FABDEM_V1-2.tif --world world/cities/kamianets

RAW.json: Overpass, everything with tags in 48.655,26.545,48.695,26.605, `out geom`.
Changes to OpenStreetMap are listed here and nowhere else; what they add is a guess, not a survey.
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
import shapely
import tifffile
from PIL import Image

import canyon_ways
from streets import clear_streets, fit_streets

# Old Town: the loop of the canyon, in map metres. Houses there are mapped without storeys.
OLD_TOWN = ((-390, -470), (-150, -560), (60, -470), (200, -330), (215, 60), (175, 420), (20, 640),
            (-190, 760), (-330, 620), (-420, 330), (-420, 60), (-440, -200))
NEW_PLAN = ((300, -720), (1110, -720), (1110, 640), (300, 640))
# The brook over the canyon wall is part of a model (assets/sights/canyon-waterfall).
MODELLED = {343681946}
# Footways drawn beside a bridge's carriageway: the deck has pavements of its own.
DECK_FOOTWAYS = {343681953, 343681954, 1041745185, 1223138086}
# Post office No. 10 is in this house: it ends 5 m before the edge of the square, inside the strip without houses.
EDGE_HOUSES = {693022238}
# Bodies of 7 m hide a tower that stands lower on a slope; a plan in the shape of a cross has a gable over every arm.
CHURCH_BODY_M = {795716046: '5.5'}
CROSS_CHURCHES = {274499797}
SCALE = 0.01
# The first square of the map. Past it lie quarters of private houses, nearly all mapped without storeys.
FIRST_M = 1380
PLACES = ('shop', 'amenity', 'office', 'craft', 'tourism', 'healthcare', 'leisure')


def inside(point, ring):
    x, y = point
    hit = False
    for (ax, ay), (bx, by) in zip(ring, ring[1:] + ring[:1]):
        if (ay > y) != (by > y) and x < (bx - ax) * (y - ay) / (by - ay) + ax:
            hit = not hit
    return hit


def area(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))) / 2


def cut(element, pts, half, geo):
    """The parts of a way inside the square: nothing of a street, a line or a yard hangs outside."""
    if max(max(abs(x), abs(z)) for x, z in pts) <= half:
        return [element]
    ring = len(pts) > 3 and pts[0] == pts[-1] and not {'highway', 'waterway', 'railway', 'power'} & set(element['tags'])
    shape = shapely.make_valid(shapely.Polygon(pts)) if ring else shapely.LineString(pts)
    shape = shape.intersection(shapely.box(-half, -half, half, half))
    parts = [g for g in getattr(shape, 'geoms', [shape]) if g.geom_type == ('Polygon' if ring else 'LineString')]
    # The longest part keeps the id of the way.
    return [{**element, 'id': element['id'] if k == 0 else element['id'] * 10 + k,
             'geometry': [geo(*p) for p in (part.exterior.coords if ring else part.coords)]}
            for k, part in enumerate(sorted(parts, key=lambda g: -g.length)) if part.length > 2]


def old_walls(tags):
    """Towers and gates of the walls and the castle: stone without the windows of a house. Their
    own models come later; heights that are not mapped are a guess."""
    if 'building' in tags and (tags.get('tower:type') == 'defensive' or tags.get('historic') in ('city_gate', 'castle')):
        tags.update({'_stone': 'yes', '_wall': 'far_stone_rubble__989284', '_roof': 'roof_brown', 'height': tags.get('height') or '11'})


def guess_storeys(tags, ring, way_id):
    """Storeys for houses OSM draws without them: low in the Old Town, higher on the New Plan."""
    if tags.get('building') != 'yes' or 'building:levels' in tags or 'height' in tags:
        return
    centre = tuple(sum(p[k] for p in ring) / len(ring) for k in (0, 1))
    size = area(ring)
    if size < 90:
        return
    if inside(centre, OLD_TOWN):
        levels = 3 if size > 420 or way_id % 5 == 0 else 2
    elif inside(centre, NEW_PLAN) and size > 160:
        levels = 3 if size > 500 or way_id % 4 == 0 else 2
    else:
        return
    tags.update({'building:levels': str(levels), '_guessedLevels': 'yes'})


def low_houses(elements, xy, posts):
    """One storey for the small nameless houses past the first square, less for sheds and gatehouses: without
    storeys the generator draws walls of 5.5 m. A house with a shop or an office stays: its board hangs higher."""
    places = shapely.STRtree([shapely.Point(xy(e)) for e in elements if e['type'] == 'node' and any(k in e['tags'] for k in PLACES)])
    low = 0
    for e in elements:
        tags = e['tags']
        if e['type'] != 'way' or tags.get('building') not in ('yes', 'house') or f"way/{e['id']}" in posts \
                or any(k in tags for k in ('building:levels', 'height', 'name', 'historic', *PLACES)):
            continue
        ring = [xy(p) for p in e['geometry']]
        if len(ring) < 4 or max(abs(sum(p[k] for p in ring[:-1]) / (len(ring) - 1)) for k in (0, 1)) < FIRST_M:
            continue
        shape, size = shapely.Polygon(ring), area(ring[:-1])
        if size > 300 or len(places.query(shape, predicate='dwithin', distance=6)):
            continue
        tags.update({'building:levels': '1', '_guessedLevels': 'yes'})
        if size < 35:
            tags['height'] = '2.8'
        low += 1
    return low


def low_churches(elements, xy):
    """A body of 7 m for the churches past the first square that nobody has measured: the usual 14 m hide their own tower."""
    for e in elements:
        tags = e['tags']
        if e['type'] == 'way' and tags.get('building') == 'church' and 'height' not in tags and 'building:levels' not in tags \
                and max(abs(v) for v in xy(e['geometry'][0])) > FIRST_M:
            tags['height'] = CHURCH_BODY_M.get(e['id'], '7')
            if e['id'] in CROSS_CHURCHES:
                tags['_roofWings'] = 'yes'
            yield e['id']


def numbers_on_points(elements, xy):
    """A private house takes the number that the map keeps on a point inside it."""
    points = [(shapely.Point(xy(e)), e['tags']) for e in elements if e['type'] == 'node' and 'addr:housenumber' in e['tags']]
    tree = shapely.STRtree([p for p, _ in points])
    for e in elements:
        tags = e['tags']
        if e['type'] != 'way' or tags.get('building') not in ('yes', 'house', 'detached') or 'addr:housenumber' in tags:
            continue
        house = shapely.Polygon([xy(p) for p in e['geometry']])
        found = {points[i][1]['addr:housenumber'] for i in tree.query(house, predicate='contains')}
        if house.area <= 150 and len(found) == 1:
            tags['addr:housenumber'] = found.pop()
            yield e['id']


def prepare_osm(path, site, posts=()):
    m_lon = 111320.0 * math.cos(math.radians(site['lat0']))
    half = site['halfM']
    geo = lambda x, z: {'lat': round(site['lat0'] - z / 110574.0, 7), 'lon': round(site['lon0'] + x / m_lon, 7)}
    xy = lambda p: ((p['lon'] - site['lon0']) * m_lon, (site['lat0'] - p['lat']) * 110574.0)
    waters = {item['wayId']: item for item in site.get('waters', [])}
    kept, guessed = [], 0
    for e in json.loads(path.read_text(encoding='utf-8'))['elements']:
        tags = e.get('tags')
        if not tags or 'military' in tags or tags.get('landuse') == 'military' or e['id'] in DECK_FOOTWAYS | MODELLED:
            continue
        known = waters.get(e['id'])
        if known:                    # a pond or a brook whose level is known: `waters` of site.json
            # Drawn wider than it is: the ground of its shore covers the rest (relief.add_waters). A pond
            # that a brook runs through has the bed of a river.
            line = known.get('points') or shapely.get_coordinates(shapely.Polygon(known['ring']).buffer(3).exterior)
            e = {**e, 'geometry': [geo(*p) for p in line]}
            tags = e['tags'] = {'waterway': 'stream', '_widthM': 10} if 'points' in known else {'natural': 'water', 'water': 'river'}
        # Fountains, wells and basins: the generator would sink every water polygon four metres.
        if not known and tags.get('natural') == 'water' or 'tunnel' in tags and 'waterway' in tags:
            continue
        if e['type'] == 'node':
            pts = [xy(e)]
        elif e['type'] == 'way':
            pts = [xy(p) for p in e.get('geometry', []) if p]
        else:
            pts = [xy(p) for m in e.get('members', []) for p in m.get('geometry', []) if p]
        if not any(abs(x) < half and abs(z) < half for x, z in pts):
            continue
        if 'building' in tags:
            # A house across the edge of the square would hang over nothing.
            if any(max(abs(x), abs(z)) > half - (5 if e['id'] in EDGE_HOUSES else 6) for x, z in pts):
                continue
            if e['type'] == 'way':
                old_walls(tags)
                guess_storeys(tags, pts[:-1], e['id'])
                guessed += '_guessedLevels' in tags
        for key in ('nodes', 'bounds'):
            e.pop(key, None)
        kept += cut(e, pts, half, geo) if e['type'] == 'way' and len(pts) > 1 else [e]
    clear_streets(kept, xy, geo)
    fit_streets(kept, xy)
    canyon_ways.mark(kept, xy, geo, site)
    low = low_houses(kept, xy, posts)
    print('low churches', *low_churches(kept, xy))
    print('numbers from points', *numbers_on_points(kept, xy))
    print(f'osm: {len(kept)} elements, storeys guessed for {guessed} houses, {low} low ones')
    return {'license': 'OpenStreetMap contributors, ODbL 1.0', 'snapshot': site['osmSnapshot'], 'elements': kept}


def prepare_dem(path, site, out):
    with tifffile.TiffFile(path) as tif:
        page = tif.pages[0]
        dlon, dlat, _ = page.tags['ModelPixelScaleTag'].value
        _, _, _, lon, lat, _ = page.tags['ModelTiepointTag'].value
        data = page.asarray()
        if tif.geotiff_metadata.get('GTRasterTypeGeoKey', 1) != 2:
            lon, lat = lon + dlon / 2, lat - dlat / 2
    reach = site['farHalfM'] + 200
    d_lat, d_lon = reach / 110574.0, reach / (111320.0 * math.cos(math.radians(site['lat0'])))
    x0, x1 = int((site['lon0'] - d_lon - lon) / dlon), int((site['lon0'] + d_lon - lon) / dlon) + 2
    y0, y1 = int((lat - site['lat0'] - d_lat) / dlat), int((lat - site['lat0'] + d_lat) / dlat) + 2
    if x0 < 0 or y0 < 0 or y1 > data.shape[0] or x1 > data.shape[1]:
        raise SystemExit(f'the tile ends before the far land does: {x0}, {y0}, {x1}, {y1} of {data.shape}')
    crop = data[y0:y1, x0:x1].astype(np.float64)
    offset = math.floor(crop.min())
    out.mkdir(parents=True, exist_ok=True)
    Image.fromarray(np.round((crop - offset) / SCALE).astype(np.uint16)).save(out / 'dem30.png', optimize=True)
    (out / 'dem30.json').write_text(json.dumps({
        'source': 'FABDEM V1-2 (Fathom, University of Bristol), CC BY-NC-SA 4.0',
        'url': 'https://doi.org/10.5523/bris.s5hqmjcdj8yo2ibzi9b4ew3sn',
        'lon0': lon + x0 * dlon, 'lat0': lat - y0 * dlat, 'dlon': dlon, 'dlat': dlat,
        'scale': SCALE, 'offset': offset}, indent=2) + '\n', encoding='utf-8')
    print(f'dem: {crop.shape}, {crop.min():.1f}..{crop.max():.1f} m')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    for name in ('--osm', '--fabdem', '--world'):
        parser.add_argument(name, required=True, type=Path)
    args = parser.parse_args()
    place = args.world / 'map'
    settings = json.loads((place / 'site.json').read_text(encoding='utf-8'))
    offices = json.loads((place / 'post-offices.json').read_text(encoding='utf-8'))
    posts = {row['house'] for rows in offices.values() for row in rows if 'house' in row}
    prepare_dem(args.fabdem, settings, place / 'inputs/dem30')
    (place / 'inputs/osm.json').write_text(
        json.dumps(prepare_osm(args.osm, settings, posts), ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
