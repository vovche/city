"""Heights of a city whose open terrain model is too coarse: cliffs, river bed, street shelves.

FABDEM has 30 m pixels, so a canyon wall comes out of it as a 30-degree slope. The drop is right,
its shape is not. Here the drop is gathered into a wall along every mapped `natural=cliff`, rivers
get a bed that never climbs downstream, and streets get a longitudinal profile a car can take.
What is not measured: the share of the drop that is a wall, the bed, the grades of the streets.

    python relief.py --work DIR      DIR/osm.json + DIR/dem30 -> DIR/relief.npz
"""
import argparse
import json
import math
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString

import city_site
import dem
import river_bank
from relief_common import CELL, GRID, HALF, M_LAT, M_LON, bilinear, running_mean, smooth, ways
from relief_pads import apply_pads
from relief_streets import lay_streets, street_graph, street_profile

CLIFF_REACH_M = 30.0     # the pixel of the terrain model: the drop is measured across this
CLIFF_SHARE = 0.7        # of that drop is wall, the rest stays slope
CLIFF_HALF_M = 4.5       # half the width of the wall in plan; less turns into stairs on the grid
CLIFF_TAPER_M = 15.0
RIVER_BELOW_M = 1.5      # water under the valley floor of the model
BANK_STREET_M, BANK_STREET_GRADE = 1.6, 0.5   # a street by the river over its water: a guess
RIVER_BED_M = 1.2
BROOK_M, BROOK_BED_M, POND_BED_M = 5.0, 0.35, 0.9    # a brook as wide as the generator draws it
CUT_M, CUT_REACH_M = 2.6, 5.5     # beside a path no ground stands over it, then it rises one in one
EDGE_BLEND_M = 60.0      # over this the city's ground runs into the coarse land around it
EDGE_MOST_M = 6.0        # a bigger difference is a valley: it stays, a rock face closes the gap


def ground(folder):
    """The terrain model on the city grid; its 30 m facets are softened by one binomial pass."""
    axis = np.linspace(-HALF, HALF, GRID + 1)
    lon, lat = city_site.LON0 + axis / M_LON, city_site.LAT0 - axis / M_LAT
    h = np.array([[dem.elevation(folder, a, b) for a in lon] for b in lat])
    kernel = np.array([1, 4, 6, 4, 1]) / 16
    for line in range(2):
        padded = np.pad(h, ((2, 2), (0, 0)), mode='edge')
        h = sum(w * padded[k:k + GRID + 1] for k, w in enumerate(kernel)).T
    return axis, h


def country(folder):
    """Heights of the land round the city, each the mean of its surroundings."""
    half, cell = city_site.FAR_HALF_M, city_site.FAR_CELL_M
    axis = np.arange(-half, half + 1, cell)
    third = cell / 3
    out = np.zeros((len(axis), len(axis)))
    for dx in (-third, 0, third):
        for dz in (-third, 0, third):
            lon = city_site.LON0 + (axis + dx) / M_LON
            lat = city_site.LAT0 - (axis + dz) / M_LAT
            out += [[dem.elevation(folder, a, b) for a in lon] for b in lat]
    return out / 9


def rim(far, at):
    """The far land along the edge of the city: the game draws it in steps of two cells."""
    half, step = city_site.FAR_HALF_M, 2 * city_site.FAR_CELL_M
    nodes = np.arange(-half, half + 1, step)
    k = [int(round((v + half) / city_site.FAR_CELL_M)) for v in (-HALF, HALF)]
    return {'north': np.interp(at, nodes, far[k[0], ::2]), 'south': np.interp(at, nodes, far[k[1], ::2]),
            'west': np.interp(at, nodes, far[::2, k[0]]), 'east': np.interp(at, nodes, far[::2, k[1]])}


def meet_country(h, axis, edges):
    """Lets the last metres of the city run into the far land where both are nearly level."""
    out = h.copy()
    reach = np.minimum(HALF - axis, HALF + axis)
    for side, (edge, own) in {'north': (edges['north'], h[0]), 'south': (edges['south'], h[-1]),
                              'west': (edges['west'], h[:, 0]), 'east': (edges['east'], h[:, -1])}.items():
        gap = edge - own
        gap = running_mean(gap * (1 - smooth((np.abs(gap) - EDGE_MOST_M / 2) / (EDGE_MOST_M / 2))), 4)
        far = {'north': HALF + axis, 'south': HALF - axis}.get(side)
        if far is not None:
            out += (1 - smooth(far / EDGE_BLEND_M))[:, None] * (gap * smooth(reach / EDGE_BLEND_M))[None, :]
        else:
            far = HALF + axis if side == 'west' else HALF - axis
            out += (1 - smooth(far / EDGE_BLEND_M))[None, :] * (gap * smooth(reach / EDGE_BLEND_M))[:, None]
    return out


def frame(line, step):
    """Stations along a line: distance, point, normal to the right of the direction."""
    s = np.linspace(0, line.length, max(2, int(round(line.length / step)) + 1))
    at = shapely.get_coordinates(shapely.line_interpolate_point(line, s))
    ahead = shapely.get_coordinates(shapely.line_interpolate_point(line, np.minimum(s + 4, line.length)))
    back = shapely.get_coordinates(shapely.line_interpolate_point(line, np.maximum(s - 4, 0)))
    t = ahead - back
    t /= np.maximum(np.hypot(t[:, 0], t[:, 1]), 1e-9)[:, None]
    return s, at, np.column_stack((-t[:, 1], t[:, 0]))


def add_cliffs(h, axis, elements):
    """OSM draws a cliff with the low side on the right."""
    xx, zz = np.meshgrid(axis, axis)
    nearest, change, walls = np.full(h.shape, np.inf), np.zeros(h.shape), []
    for way_id, tags, pts in ways(elements, 'natural', ('cliff',)):
        line = LineString(pts)
        if not line.intersects(shapely.box(-HALF, -HALF, HALF, HALF)):
            continue
        s, at, n = frame(line, 5.0)
        drop = bilinear(h, *(at - n * CLIFF_REACH_M).T) - bilinear(h, *(at + n * CLIFF_REACH_M).T)
        wall = np.clip(drop * CLIFF_SHARE, 0, None)
        if 'height' in tags:
            wall = np.minimum(wall, float(str(tags['height']).split()[0]))
        wall = running_mean(wall, 3) * smooth(np.minimum(s, line.length - s) / CLIFF_TAPER_M)
        points = shapely.points(xx, zz)
        d = shapely.distance(points, line)
        near = (d < CLIFF_REACH_M) & (d < nearest)
        k = np.minimum((shapely.line_locate_point(line, points[near]) / line.length * (len(s) - 1)).round().astype(int),
                       len(s) - 1)
        side = np.sign((xx[near] - at[k, 0]) * n[k, 0] + (zz[near] - at[k, 1]) * n[k, 1])
        across = side * d[near]
        step = 2 * smooth((across + CLIFF_HALF_M) / (2 * CLIFF_HALF_M)) - 1
        change[near] = -step * wall[k] / 2 * (1 - d[near] / CLIFF_REACH_M)
        nearest[near] = d[near]
        walls.append({'id': way_id, 'points': np.column_stack((at, n, wall))})
    return h + change, walls


def river_chains(elements):
    """Mapped rivers end to end, each point list running downstream."""
    parts = {i: pts for i, _, pts in ways(elements, 'waterway', ('river',))}
    ends = {tuple(np.round(p[-1], 1)): i for i, p in parts.items()}
    starts = [i for i, p in parts.items() if tuple(np.round(p[0], 1)) not in ends]
    by_start = {tuple(np.round(p[0], 1)): i for i, p in parts.items()}
    for first in sorted(starts):
        chain, at = [], first
        while at is not None and at not in chain:
            chain.append(at)
            at = by_start.get(tuple(np.round(parts[at][-1], 1)))
        yield [(i, parts[i]) for i in chain]
    for i, _, pts in ways(elements, 'waterway', ('stream',)):
        yield [(i, pts)]


def add_water(h, axis, elements):
    """({way id: water level at each of its points}, heights with beds, distance to the water, its level)."""
    xx, zz = np.meshgrid(axis, axis)
    levels, wet, level_near = {}, np.full(h.shape, np.inf), np.zeros(h.shape)
    out = h.copy()
    for chain in river_chains(elements):
        river = any(i == e['id'] and e['tags'].get('waterway') == 'river' for i, _ in chain for e in elements
                    if e['type'] == 'way' and 'tags' in e)
        width = city_site.RIVER['widthM'] if river else 5.0
        line = LineString([p for _, pts in chain for p in pts])
        inside = line.intersection(shapely.box(-HALF, -HALF, HALF, HALF))
        if inside.is_empty:
            continue
        s, at, n = frame(line, 5.0)
        known = np.abs(at).max(axis=1) < HALF
        # The lowest ground near the line: the mapped course and the model's valley differ by metres.
        low = np.min([bilinear(h, *(at + n * off).T) for off in (-10, -5, 0, 5, 10)], axis=0)
        low = np.where(known, low, np.nan)
        order = np.arange(len(s))
        low = np.interp(order, order[known], low[known])
        level = np.minimum.accumulate(running_mean(low, 8)) - (RIVER_BELOW_M if river else 0.8)
        for i, pts in chain:
            where = shapely.line_locate_point(line, shapely.points(pts))
            levels[i] = np.interp(where, s, level).tolist()
        points = shapely.points(xx, zz)
        d = shapely.distance(points, line) - width / 2
        rise = city_site.RIVER['channelM'] if river else 1.0
        reach = rise + (city_site.RIVER['bankRiseM'] if river else 8.0)
        near = d < reach
        here = np.interp(shapely.line_locate_point(line, points[near]), s, level)
        t = smooth((d[near] - rise) / (reach - rise))
        bed = here - RIVER_BED_M
        out[near] = np.minimum(out[near], bed + (np.maximum(h[near], bed) - bed) * t)
        closer = near.copy()
        closer[near] = d[near] < wet[near]
        level_near[closer] = here[closer[near]] if river else 0
        wet = np.minimum(wet, d)
    return levels, out, wet, level_near


def add_waters(h, axis, items):
    """Ponds and brooks of site.json, `waters`: a `ring` or `points` with a height of the water, or one at
    every point. Those are heights of the city map, so this runs when its lowest point is known."""
    xx, zz = np.meshgrid(axis, axis)
    points = shapely.points(xx, zz)
    for item in items:
        pond = 'ring' in item
        shape = shapely.Polygon(item['ring']) if pond else LineString(item['points'])
        d = shapely.distance(points, shape if not pond else shape.exterior)
        if pond:
            d = np.where(shapely.contains(shape, points), -d, d)
            level = np.full(h.shape, float(item['levels'][0]))
        else:
            reached = [shape.project(shapely.Point(p)) for p in item['points']]
            level = np.interp(shapely.line_locate_point(shape, points), reached, item['levels'])
            d = d - BROOK_M / 2
        deep = d < (-1.0 if pond else 1.2)
        h = np.where(deep, np.minimum(h, level - (POND_BED_M if pond else BROOK_BED_M)), h)
        # Its shore is dry, and climbs to the ground as it was.
        shore = ~deep & (d < 9)
        climb = np.maximum(d, 0) * 0.45
        h = np.where(shore, np.clip(h, level + 0.12, np.maximum(level + 0.25 + climb, level + 0.12)), h)
    return h


def cut_walks(h, axis, at, profile, runs, walks):
    """A path is dug into the slope: no cell of the ground stands over its bed. The streets keep theirs."""
    xx, zz = np.meshgrid(axis, axis)
    points = shapely.points(xx, zz)
    lines = [LineString(at[run['nodes']]).buffer(run['half'] + 1) for run in runs
             if not run['bridge'] and run['id'] not in walks]
    streets = shapely.union_all(lines) if lines else shapely.Polygon()
    out = h.copy()
    for run in runs:
        if run['id'] not in walks or run['bridge']:
            continue
        pts = at[run['nodes']]
        line, half = LineString(pts), walks[run['id']] / 2
        reach = half + CUT_REACH_M
        x0, z0, x1, z1 = line.bounds
        j0, j1 = (int(np.clip((v + HALF) / CELL + k, 0, GRID)) for v, k in ((z0 - reach, 0), (z1 + reach, 2)))
        i0, i1 = (int(np.clip((v + HALF) / CELL + k, 0, GRID)) for v, k in ((x0 - reach, 0), (x1 + reach, 2)))
        part = np.s_[j0:j1 + 1, i0:i1 + 1]
        d = shapely.distance(points[part], line)
        along = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))))
        y = np.interp(shapely.line_locate_point(line, points[part]), along, profile[run['nodes']])
        near = (d < reach) & ~shapely.intersects(streets, points[part])
        out[part] = np.where(near, np.minimum(out[part], y - 0.05 + np.maximum(d - half - CUT_M, 0)), out[part])
    return out


def raise_banks(h, wet, level):
    """The game stands the walker and the drawn bank on this profile: without it in the terrain a
    street by the water lies under the grass of the bank."""
    shore = (wet > 0.5) & (wet < river_bank.FADE_END_M) & (level != 0)
    out = h.copy()
    out[shore] = river_bank.bank_ground(h[shore], level[shore], wet[shore])
    return out


def on_the_bank(height, at, runs, wet, level):
    """Streets by the river run on its bank. The 30 m model sees the canyon wall there, and a street on
    that height would stand over the water on teeth of terrain."""
    i, j = (np.clip(np.round((at[:, k] + HALF) / CELL).astype(int), 0, GRID) for k in (0, 1))
    shore, water = wet[j, i], level[j, i]
    low = (water != 0) & (shore < river_bank.FADE_END_M)
    for run in runs:
        if run['bridge'] and run.get('id') not in city_site.LOW_BRIDGES:
            low[run['nodes']] = False
    cap = water + BANK_STREET_M + BANK_STREET_GRADE * np.maximum(shore, 0)
    return np.where(low, np.minimum(height, cap), height)


def build(work):
    elements = json.loads((work / 'osm.json').read_text(encoding='utf-8'))['elements']
    axis, open_data = ground(work / 'dem30')
    cliffs, walls = add_cliffs(open_data, axis, elements)
    levels, carved, wet, level = add_water(cliffs, axis, elements)
    at, height, held, links, runs = street_graph(elements, cliffs)
    height = on_the_bank(height, at, runs, wet, level)
    profile = street_profile(at, height, held, links, runs)
    laid = lay_streets(carved, axis, at, profile, runs, wet)
    walks = {e['id']: e['tags']['_widthM'] for e in elements if e.get('tags', {}).get('_walk')}
    final = raise_banks(cut_walks(laid, axis, at, profile, runs, walks), wet, level)
    far = country(work / 'dem30')
    edges = rim(far, axis)
    final = np.where(wet > 0.5, meet_country(final, axis, edges), final)
    base = float(final.min()) if city_site.BASE_M is None else city_site.BASE_M
    unpadded, final = final, apply_pads(final, axis, city_site.PADS, base)
    profile = profile - np.maximum(bilinear(unpadded - final, at[:, 0], at[:, 1]), 0)      # a pad takes the path down with it
    final = add_waters(final - base, axis, city_site.WATERS) + base
    levels.update({item['wayId']: [v + base for v in item['levels']] for item in city_site.WATERS})
    beds = {str(run['id']): np.column_stack((at[run['nodes']], profile[run['nodes']] - base)).round(2).tolist()
            for run in runs if run['id'] in walks and not run['bridge']}
    decks = {str(run['id']): [round(float(profile[run['nodes'][k]] - base), 3) for k in (0, -1)]
             for run in runs if run['bridge']}
    np.savez_compressed(
        work / 'relief.npz', heights=(final - base).round(3), base=base, open_data=open_data - base,
        far=(far - base).round(2), edges=np.array([edges[k] - base for k in ('north', 'south', 'west', 'east')]),
        meta=json.dumps({'levels': {str(i): [round(v - base, 3) for v in row] for i, row in levels.items()},
                         'decks': decks, 'walks': beds,
                         'walls': [{'id': w['id'], 'points': w['points'].round(3).tolist()} for w in walls]}))
    slope = np.degrees(np.arctan(np.hypot(*np.gradient(final, CELL))))
    print(f'relief {final.min():.1f}..{final.max():.1f} m, cliffs {len(walls)}, '
          f'cells over 55 degrees {(slope > 55).sum()}, over 30 {(slope > 30).sum()}')
    moved = np.abs(profile - height)[held]
    print(f'streets {len(runs)}, nodes moved over 1 m {(moved > 1).sum()} of {held.sum()}, most {moved.max():.1f} m')
    print('decks', decks)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--work', required=True, type=Path)
    build(parser.parse_args().work)
