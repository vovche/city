"""Streets that keep off the houses: OSM draws many of them along a wall or through a corner.

The houses stay where they are mapped. The axis of the street moves off the wall, no further than
SHIFT_M, and the street is as wide as the houses beside it allow.
"""
import numpy as np
import shapely

# Layout widths of the generator (stages/11_road_classes.py), widest class first.
CLASS_WIDTH = {'primary': 18, 'secondary': 15, 'tertiary': 11, 'residential': 7, 'unclassified': 7,
               'living_street': 7, 'service': 6, 'pedestrian': 6}
KERB_M = 0.4
COTTAGE_M2 = 200
NARROWEST_M = 3.2
CLEAR_M = 2.3            # the axis stays this far from a wall where there is room
SHIFT_M = 4.5
STEP_M = 3.0
REACH_M = 15.0           # the bend round a corner begins this far from it


def lines(e):
    return [e['geometry']] if e['type'] == 'way' else [m['geometry'] for m in e.get('members', []) if m.get('geometry')]


def houses(elements, xy):
    out = []
    for e in elements:
        if 'building' not in e['tags'] or e['type'] == 'node':
            continue
        for g in lines(e):
            if len(g) > 3:
                shape = shapely.make_valid(shapely.Polygon([xy(p) for p in g]))
                # The generator draws a small house as the rectangle round it.
                out.append(shape.minimum_rotated_rectangle if shape.area < COTTAGE_M2 else shape)
    return np.array(out)


def is_street(e):
    tags = e['tags']
    return (e['type'] == 'way' and tags.get('highway') in CLASS_WIDTH and tags.get('bridge') != 'yes'
            and tags.get('tunnel') != 'building_passage' and tags.get('area') != 'yes')


def add_points(line, tree, found):
    """The points of a street, closer together where a house is in its way."""
    out = [line[0]]
    for a, b in zip(line, line[1:]):
        piece = shapely.LineString([a, b])
        count = max(1, int(np.ceil(piece.length / STEP_M)))
        if count > 1 and len(tree.query(piece, 'dwithin', CLEAR_M + REACH_M)):
            inner = shapely.get_coordinates(shapely.line_interpolate_point(piece, np.arange(1, count) / count, normalized=True))
            near = shapely.dwithin(found, shapely.points(inner), REACH_M) if found is not None else np.zeros(len(inner), bool)
            out += [tuple(p) for p in inner[near]]
        out.append(b)
    return out


def push(points, walls, tree):
    """How far and where every point has to go to stand CLEAR_M from the houses."""
    out = np.zeros((len(points), 2))
    at = shapely.points(points)
    i, k = tree.query(at, 'dwithin', CLEAR_M)
    if len(i):
        near = shapely.get_coordinates(shapely.get_point(shapely.shortest_line(walls[k].tolist(), at[i]), 0))
        within = shapely.contains(walls[k].tolist(), at[i])
        if within.any():
            edge = shapely.boundary(walls[k][within].tolist())
            near[within] = shapely.get_coordinates(shapely.get_point(shapely.shortest_line(edge, at[i][within]), 0))
        away = points[i] - near
        far = np.hypot(*away.T)
        unit = away / np.maximum(far, 1e-6)[:, None]
        np.add.at(out, i, unit * np.where(within, -(CLEAR_M + far), CLEAR_M - far)[:, None])
    return out


def clear_streets(elements, xy, geo):
    """Moves the axes off the houses. Ways and signs that share a point move together."""
    walls = houses(elements, xy)
    tree = shapely.STRtree(walls)
    streets = [e for e in elements if is_street(e)]
    axes = {id(e): [xy(p) for p in e['geometry']] for e in streets}
    hit = [shapely.LineString(p) for p in axes.values()]
    i, k = tree.query(hit, 'dwithin', CLEAR_M)
    spots = [shapely.intersection(hit[a], shapely.buffer(walls[b], CLEAR_M)) for a, b in zip(i, k)]
    if not spots:
        return
    found = shapely.union_all(spots)
    shapely.prepare(found)
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    index, points, links, chains = {}, [], [], {}
    for e in streets:
        chain = []
        for p in add_points(axes[id(e)], tree, found):
            if key(p) not in index:
                index[key(p)] = len(points)
                points.append(p)
            chain.append(index[key(p)])
        chains[id(e)] = chain
        links += [(a, b) for a, b in zip(chain, chain[1:]) if a != b]
    start, links = np.array(points), np.array(links)
    # The ends of an archway and of a bridge are held: what they lead to does not move.
    fixed = {key(xy(p)) for e in elements if e['type'] == 'way' and 'highway' in e['tags'] and not is_street(e)
             and (e['tags'].get('bridge') == 'yes' or e['tags'].get('tunnel') == 'building_passage') for p in e['geometry']}
    held = np.array([key(p) in fixed for p in points])
    free = shapely.dwithin(found, shapely.points(start), REACH_M) & ~held
    moved = np.zeros_like(start)
    degree = np.bincount(links.ravel(), minlength=len(start))[:, None]
    for turn in range(160):
        moved += 0.5 * push(start + moved, walls, tree)
        if turn < 150:
            total = np.zeros_like(moved)
            np.add.at(total, links[:, 0], moved[links[:, 1]])
            np.add.at(total, links[:, 1], moved[links[:, 0]])
            moved = 0.75 * moved + 0.25 * total / np.maximum(degree, 1)
        moved *= np.minimum(1, SHIFT_M / np.maximum(np.hypot(*moved.T), 1e-9))[:, None]
        moved[~free] = 0
    now = start + moved
    shift = np.hypot(*moved.T)
    for e in streets:
        if (shift[chains[id(e)]] > 0.05).any():
            e['geometry'] = [geo(*now[j]) for j in chains[id(e)]]
    for e in elements:
        if e['type'] == 'node' and key(xy(e)) in index:
            e.update(geo(*now[index[key(xy(e))]]))
        elif e['type'] == 'way' and 'highway' in e['tags'] and not is_street(e):
            e['geometry'] = [geo(*now[index[key(xy(p))]]) if shift[index.get(key(xy(p)), 0)] > 0.05 and key(xy(p)) in index
                             else p for p in e['geometry']]
    print(f'streets moved off the houses: {(shift > 0.3).sum()} points, most {shift.max():.1f} m')


def fit_streets(elements, xy):
    """Streets no wider than the houses beside them allow. The generator goes by class, and a class
    here says how important a street is, not how wide: Троїцька is a secondary road eight metres wide."""
    tree, narrowed = shapely.STRtree(houses(elements, xy)), 0
    for e in elements:
        tags = e['tags']
        kind = tags.get('highway')
        if e['type'] != 'way' or kind not in CLASS_WIDTH or tags.get('bridge') == 'yes':
            continue
        line = shapely.LineString([xy(p) for p in e['geometry']])
        margin = min(7.0, line.length / 4)       # a corner house belongs to the crossing
        at = shapely.line_interpolate_point(line, np.arange(margin, line.length - margin + 0.01, 3.0))
        near = tree.query_nearest(at, return_distance=True, all_matches=False)[1]
        closest = tree.query_nearest(line, return_distance=True, all_matches=False)[1][0]
        room = 2 * float(np.percentile(near, 3)) - 2 * KERB_M
        if closest > 0:                          # 0: the street runs into an archway
            room = min(room, 2 * float(closest))
        if room >= CLASS_WIDTH[kind]:
            continue
        narrowed += 1
        if kind in ('primary', 'secondary', 'tertiary'):
            tags['_class'] = kind
            tags['highway'] = 'tertiary' if room >= CLASS_WIDTH['tertiary'] else 'residential' if room >= 5.5 else 'living_street'
        if room < CLASS_WIDTH[tags['highway']]:
            tags['_widthM'] = round(max(room - 0.05, NARROWEST_M), 1)
    print(f'streets narrowed to the room between the houses: {narrowed}')
