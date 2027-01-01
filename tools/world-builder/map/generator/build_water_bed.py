"""Writes `water-bed.bin` (water_bed.py): a bed under every water the map draws.

    python build_water_bed.py --inner inputs/osm.json --outer region-inputs/osm-region.json --out DIR

The water shapes repeat stages 06/12 inside the city square and build_region.py outside it. Depths
come from map/sources/water-depths: measured points where a map has them, estimates elsewhere.
"""
import argparse
import json
import math
import zlib
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, Polygon, box
from shapely.ops import linemerge, unary_union

import city_site
import sources
import water_bed as wb

LAT0, LON0 = city_site.LAT0, city_site.LON0
M_PER_LAT, M_PER_LON = 110574.0, 111320.0 * math.cos(math.radians(LAT0))
INNER_M, OUTER_M = city_site.HALF_M, 15640.0
MARGIN_M = 40.0             # geometry round a tile that its distances to the shore can see
SHORE_CAP_M = 30.0
EDGE_M = 3.5                # cells this far outside keep the bed from ending in a pit
FORD_RADIUS_M = 10.0
RIVER_REACH_MIN_M = 3.0


def xy(lon, lat):
    """The projection of the generator (stages/01_setup.py, build_region.py)."""
    return ((lon - LON0) * M_PER_LON, (LAT0 - lat) * M_PER_LAT)


def points_of(geometry):
    return [xy(p['lon'], p['lat']) for p in geometry or [] if 'lon' in p]


def polygons(geom):
    if geom is None or geom.is_empty:
        return []
    if geom.geom_type == 'Polygon':
        return [geom]
    return [p for g in getattr(geom, 'geoms', []) for p in polygons(g)]


def ring_polygon(pts):
    if len(pts) < 3:
        return []
    return polygons(shapely.make_valid(Polygon(pts)))


def relation_polygons(element):
    lines = [LineString(p) for m in element.get('members') or []
             if m.get('type') == 'way' and m.get('role') != 'inner'
             for p in [points_of(m.get('geometry'))] if len(p) > 1]
    holes = [LineString(p) for m in element.get('members') or []
             if m.get('type') == 'way' and m.get('role') == 'inner'
             for p in [points_of(m.get('geometry'))] if len(p) > 1]
    out = unary_union(list(shapely.polygonize(lines).geoms))
    if holes and not out.is_empty:
        out = out.difference(unary_union(list(shapely.polygonize(holes).geoms)))
    return polygons(out)


def is_water(tags):
    return tags.get('natural') in ('water', 'bay', 'strait') or tags.get('landuse') in ('reservoir', 'basin')


def read_water(path, inner):
    """([(polygon, tags)], [(line, width, tags)], [ford points]) of one extract, clipped."""
    elements = json.loads(Path(path).read_text(encoding='utf-8'))['elements']
    square = box(-INNER_M, -INNER_M, INNER_M, INNER_M)
    area = square if inner else box(-OUTER_M, -OUTER_M, OUTER_M, OUTER_M).difference(square)
    polys, lines, roads = [], [], []
    for e in elements:
        tags = e.get('tags') or {}
        name = tags.get('name:uk') or tags.get('name') or ''
        tags = {**tags, 'name': name}
        if e['type'] == 'way':
            pts = points_of(e.get('geometry'))
            if len(pts) < 2:
                continue
            ww = tags.get('waterway')
            if ww in ('river', 'stream', 'canal'):
                if inner:
                    width = 15.0 if name == 'Охтирка' else city_site.RIVER['widthM'] if ww == 'river' else 5.0
                else:
                    width = 15.0 if ww == 'river' else 8.0 if ww == 'canal' else 4.5
                lines.append((LineString(pts), width, tags))
            elif is_water(tags):
                polys += [(p, tags) for p in ring_polygon(pts) if p.area > (4.0 if inner else 150.0)]
            elif 'highway' in tags and tags.get('bridge') in (None, 'no') and 'tunnel' not in tags:
                roads.append(LineString(pts))
        elif e['type'] == 'relation' and not inner and tags.get('type') == 'multipolygon' and is_water(tags):
            polys += [(p, tags) for p in relation_polygons(e) if p.area > 150.0]
    polys = [(c, t) for p, t in polys for c in polygons(p.intersection(area))]
    cut = []
    for line, width, tags in lines:
        part = line.intersection(area)
        for g in getattr(part, 'geoms', [part]):
            if g.geom_type == 'LineString' and g.length > 2:
                cut.append((g, width, tags))
    wet = unary_union([line for line, _, _ in cut])
    crossing = shapely.get_coordinates(unary_union(roads).intersection(wet)) if roads else []
    return polys, cut, [tuple(c) for c in crossing]


class Body:
    """One water with one depth rule."""

    def __init__(self, geom, rule, rank):
        self.geom, self.rule, self.rank = geom, rule, rank


def lake_rule(tags, area_m2, rules):
    for rule in rules:
        if rule.get('lake') and rule['lake'] == tags.get('name'):
            return rule
    kind = tags.get('water')
    if kind == 'oxbow':
        cls = 'oxbow'
    elif kind in ('pond', 'reservoir', 'basin') or tags.get('landuse') in ('reservoir', 'basin'):
        cls = 'pond'
    else:
        cls = 'lake'
    fits = [r for r in rules if r.get('class') == cls and area_m2 / 1e4 <= r.get('upToHa', math.inf)]
    return min(fits, key=lambda r: r.get('upToHa', math.inf))


def build_bodies(polys, lines, rules):
    """Bodies of both extracts, with the merged course of every named river."""
    rivers = {name: r for r in rules if 'river' in r for name in r['river']}
    reservoirs = {}
    for rule in rules:
        if 'reservoirAt' in rule:
            at = Point(xy(rule['reservoirAt']['lon'], rule['reservoirAt']['lat']))
            best = min(range(len(polys)), key=lambda i: polys[i][0].distance(at))
            assert polys[best][0].distance(at) < 800, f"{rule['id']}: no water at its place"
            reservoirs[best] = rule
    named = {}
    for line, _, tags in lines:
        named.setdefault(tags['name'], []).append(line)
    courses = {name: linemerge(parts) if len(parts) > 1 else parts[0] for name, parts in named.items()}
    tree = shapely.STRtree([line for line, _, _ in lines])
    bodies = []
    for index, (poly, tags) in enumerate(polys):
        if index in reservoirs:
            bodies.append(Body(poly, reservoirs[index], 3))
            continue
        if tags.get('water') == 'river' or tags.get('waterway') == 'riverbank':
            met = {}
            for i in tree.query(poly, predicate='intersects'):
                line, _, t = lines[i]
                met[t['name']] = met.get(t['name'], 0.0) + line.intersection(poly).length
            name = max(sorted(met), key=met.get) if met else 'Ворскла'
            bodies.append(Body(poly, rivers.get(name, rivers['']), 1))
            continue
        if not tags.get('water') and not tags['name']:
            # an untagged water that the big river runs through is one of its wide reaches
            through = sum(lines[i][0].intersection(poly).length
                          for i in tree.query(poly, predicate='intersects')
                          if lines[i][2]['name'] == 'Ворскла')
            if through > max(60.0, math.sqrt(poly.area)):
                bodies.append(Body(poly, rivers['Ворскла'], 1))
                continue
        bodies.append(Body(poly, lake_rule(tags, poly.area, rules), 2))
    for line, width, tags in lines:
        body = Body(line.buffer(width / 2, cap_style='flat'), rivers.get(tags['name'], rivers['']), 0)
        body.width = width
        bodies.append(body)
    return bodies, courses


def snap_points(bodies, rules):
    """Measured points moved onto the nearest water of their river; (rule id -> [(x, z, depth)])."""
    snapped, report = {}, []
    for rule in rules:
        if not rule.get('points'):
            continue
        own = unary_union([b.geom for b in bodies if b.rule['id'] == rule['id']])
        for p in rule['points']:
            at = Point(xy(p['lon'], p['lat']))
            if own.is_empty or own.distance(at) > 2500:
                report.append({'rule': rule['id'], 'depth': p['depth'], 'applied': False})
                continue
            on = shapely.shortest_line(at, own).coords[-1]
            # the middle of the water, not its edge
            near = own.intersection(Point(on).buffer(40))
            middle = shapely.maximum_inscribed_circle(max(polygons(near), key=lambda g: g.area)).coords[0]
            snapped.setdefault(rule['id'], []).append((round(middle[0]), round(middle[1]), p['depth']))
            report.append({'rule': rule['id'], 'depth': p['depth'], 'applied': True,
                           'x': round(middle[0]), 'z': round(middle[1]),
                           'snapM': round(at.distance(Point(middle)))})
    return snapped, report


def body_depth(body, x, z, shore, courses, points):
    rule = body.rule
    top, mean = rule['max']['value'], rule['mean']['value']
    if 'river' in rule:
        name = next((n for n in rule['river'] if n in courses), rule['river'][0])
        seed = (zlib.crc32(rule['id'].encode()) % 1000) / 100.0
        along = shapely.line_locate_point(courses[name], shapely.points(x, z)) if name in courses \
            else x + z
        line_width = getattr(body, 'width', None)
        width = rule.get('periodWidthM', {}).get('value', line_width or 30.0)
        centre = wb.river_centre_depth(along, mean, top, rule['riffle']['value'], width, seed)
        centre = wb.with_points(centre, x, z, points.get(rule['id'], ()))
        reach = np.clip(2.5 * centre + 1.0, RIVER_REACH_MIN_M, None)
        if line_width:
            reach = np.minimum(reach, line_width / 2)
        return wb.profile(shore, centre, reach)
    radius = shapely.length(shapely.maximum_inscribed_circle(body.geom))
    reach = min(max(4.0, min(25.0, 0.65 * radius)), max(radius, 1.0))
    full = top * (0.9 + 0.1 * wb.noise(np.floor(x / 23.0), np.floor(z / 23.0)))
    if 'dam' in rule:
        dx, dz = xy(rule['dam']['lon'], rule['dam']['lat'])
        near = 1.0 - wb.smooth(np.hypot(x - dx, z - dz) / 900.0)
        full = full * (0.55 + 0.45 * near)
    return wb.profile(shore, full, reach)


def rasterise(bodies, courses, points, fords):
    side, span = wb.TILE_CELLS, wb.TILE_CELLS * wb.CELL_M
    geoms = [b.geom for b in bodies]
    tree = shapely.STRtree(geoms)
    wanted = set()
    for g in geoms:
        x0, z0, x1, z1 = g.bounds
        for tx in range(math.floor((x0 - EDGE_M) / span), math.floor((x1 + EDGE_M) / span) + 1):
            for tz in range(math.floor((z0 - EDGE_M) / span), math.floor((z1 + EDGE_M) / span) + 1):
                wanted.add((tx, tz))
    tiles, water_cells = {}, 0
    for tx, tz in sorted(wanted):
        frame = box(tx * span - MARGIN_M, tz * span - MARGIN_M,
                    (tx + 1) * span + MARGIN_M, (tz + 1) * span + MARGIN_M)
        near = sorted(tree.query(frame, predicate='intersects'))
        if not near:
            continue
        water = unary_union([shapely.clip_by_rect(geoms[i], *frame.bounds) for i in near])
        if water.is_empty:
            continue
        xs = (np.arange(side) + tx * side + 0.5) * wb.CELL_M
        zs = (np.arange(side) + tz * side + 0.5) * wb.CELL_M
        gx, gz = (a.ravel() for a in np.meshgrid(xs, zs))
        shapely.prepare(water)
        inside = shapely.contains_xy(water, gx, gz)
        depth = np.zeros(gx.shape)
        out = np.flatnonzero(~inside)
        if len(out):
            edge = out[shapely.dwithin(water, shapely.points(gx[out], gz[out]), EDGE_M)]
            depth[edge] = wb.MIN_DEPTH_M
        at = np.flatnonzero(inside)
        if len(at):
            boundary = water.boundary
            shapely.prepare(boundary)
            shore = np.minimum(shapely.distance(boundary, shapely.points(gx[at], gz[at])), SHORE_CAP_M)
            found = np.full(len(at), wb.MIN_DEPTH_M)
            rank = np.full(len(at), -1)
            # a lake or pond wins over a river polygon, and that over the river line in it
            for i in near:
                body = bodies[i]
                hit = np.flatnonzero(shapely.contains_xy(body.geom, gx[at], gz[at]))
                if not len(hit):
                    continue
                value = body_depth(body, gx[at][hit], gz[at][hit], shore[hit], courses, points)
                better = (body.rank > rank[hit]) | ((body.rank == rank[hit]) & (value > found[hit]))
                found[hit[better]] = value[better]
                rank[hit[better]] = body.rank
            depth[at] = np.maximum(found, wb.MIN_DEPTH_M)
            water_cells += len(at)
        # Hold each sounding at the four cell centres blended by the game. Fords still win.
        for readings in points.values():
            for px, pz, measured in readings:
                if frame.contains(Point(px, pz)):
                    depth[inside & (abs(gx - px) < wb.CELL_M) & (abs(gz - pz) < wb.CELL_M)] = measured
        for fx, fz in fords:
            if frame.contains(Point(fx, fz)):
                close = np.hypot(gx - fx, gz - fz) < FORD_RADIUS_M
                depth[close] = np.minimum(depth[close], wb.FORD_M)
        if depth.any():
            tiles[(tx, tz)] = wb.quantise(depth).reshape(side, side)
    return tiles, water_cells


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--inner', required=True)
    parser.add_argument('--outer', help='waters beyond the city square; a town without them ends there')
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    rules = sources.entries('water-depths')
    polys, lines, fords = read_water(args.inner, True)
    more_polys, more_lines, more_fords = read_water(args.outer, False) if args.outer else ([], [], [])
    bodies, courses = build_bodies(polys + more_polys, lines + more_lines, rules)
    points, report = snap_points(bodies, rules)
    tiles, cells = rasterise(bodies, courses, points, fords + more_fords)
    blob = wb.encode(tiles)
    Path(args.out, 'water-bed.bin').write_bytes(blob)
    for row in report:
        if row['applied']:
            row['grid'] = round(wb.depth_at(tiles, row['x'], row['z']), 3)
        print('measured', json.dumps(row, ensure_ascii=False))
    print(f'water bed: {len(bodies)} bodies, {len(tiles)} tiles, {cells} water cells, '
          f'{len(fords) + len(more_fords)} fords, {len(blob)} bytes')


if __name__ == '__main__':
    main()
