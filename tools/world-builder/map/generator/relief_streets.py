"""Longitudinal profiles of the streets, and the ground laid on them. The grades are a guess."""
import heapq
import math

import numpy as np
import shapely
from shapely.geometry import LineString

import city_site
from relief_common import CELL, GRID, HALF, bilinear, smooth, ways

# Steepest grade of a street profile by its class.
GRADE = {'steps': 0.6, 'path': 0.32, 'footway': 0.32, 'cycleway': 0.2, 'track': 0.2,
         'pedestrian': 0.16, 'service': 0.16, 'residential': 0.14, 'living_street': 0.14,
         'unclassified': 0.14, 'tertiary': 0.12, 'secondary': 0.10, 'primary': 0.08}
BRIDGE_GRADE = 0.06
WALK = ('steps', 'path', 'footway', 'cycleway')
HALF_WIDTH = {'secondary': 7.0, 'tertiary': 6.0, 'pedestrian': 4.0, 'service': 4.0, 'track': 3.0}
STEP_M = 4.0
QUAY_M = 5.0


def bridge_ways():
    return {way for item in city_site.BRIDGES for way in item['wayIds']}


def street_graph(elements, h):
    nodes, index, edges, runs = [], {}, [], []
    bridges = bridge_ways()

    def node(p, key=None):
        if key is not None and key in index:
            return index[key]
        nodes.append(p)
        if key is not None:
            index[key] = len(nodes) - 1
        return len(nodes) - 1

    for way_id, tags, pts in ways(elements, 'highway'):
        kind = tags.get('_class', tags['highway'])    # a narrowed street keeps the grade of its class
        if tags.get('tunnel') not in (None, 'no') or kind not in GRADE or '_levels' in tags:
            continue
        crossing = way_id in bridges
        grade = BRIDGE_GRADE if crossing else GRADE[kind]
        chain = [node(pts[0], tuple(np.round(pts[0], 1)))]
        for a, b in zip(pts, pts[1:]):
            count = max(1, math.ceil(math.dist(a, b) / STEP_M))
            for k in range(1, count + 1):
                p = (a[0] + (b[0] - a[0]) * k / count, a[1] + (b[1] - a[1]) * k / count)
                chain.append(node(p, tuple(np.round(p, 1)) if k == count else None))
                edges.append((chain[-2], chain[-1], grade * math.dist(a, b) / count))
        runs.append({'id': way_id, 'kind': kind, 'nodes': chain, 'bridge': crossing,
                     'half': 1.5 if kind in WALK else HALF_WIDTH.get(tags['highway'], 5.0)})
    at = np.array(nodes)
    height = bilinear(h, at[:, 0], at[:, 1])
    held = np.zeros(len(at), bool)       # stands on the ground: takes part in the profile
    for run in runs:
        if not run['bridge']:
            held[run['nodes']] = True
        else:
            held[[run['nodes'][0], run['nodes'][-1]]] = True
    return at, height, held, edges, runs


def envelope(count, start, edges):
    """min over m of start[m] + the climb allowed on the way from m."""
    links = [[] for _ in range(count)]
    for a, b, climb in edges:
        links[a].append((b, climb))
        links[b].append((a, climb))
    best = start.copy()
    queue = [(v, i) for i, v in enumerate(best) if np.isfinite(v)]
    heapq.heapify(queue)
    while queue:
        value, i = heapq.heappop(queue)
        if value > best[i]:
            continue
        for j, climb in links[i]:
            if value + climb < best[j] - 1e-9:
                best[j] = value + climb
                heapq.heappush(queue, (best[j], j))
    return best


def street_profile(at, height, held, edges, runs):
    """Halfway between the highest and the lowest profile within the grades. A bridge's ends keep to
    the high ground: a deck from rim to rim must not start inside the softened edge of the canyon."""
    low = envelope(len(at), np.where(held, height, np.inf), edges)
    high = -envelope(len(at), np.where(held, -height, np.inf), edges)
    profile = (low + high) / 2
    ends = [i for run in runs if run['bridge'] and run['kind'] in ('primary', 'secondary') for i in (run['nodes'][0], run['nodes'][-1])]
    for i in ends:
        d = np.hypot(*(at - at[i]).T)
        near = 1 - smooth((d - 15) / 50)
        profile = np.maximum(profile, profile * (1 - near) + high * near)
    return profile


def lay_streets(h, axis, at, profile, runs, wet):
    """Ground under the streets on their profile, blended into the slopes beside them."""
    xx, zz = np.meshgrid(axis, axis)
    points = shapely.points(xx, zz)
    out = h
    for walk in (True, False):          # carriageways last: they win where both meet
        weight, total, reach_of = np.zeros(h.shape), np.zeros(h.shape), np.zeros(h.shape)
        for run in runs:
            if run['bridge'] or (run['kind'] in WALK) != walk:
                continue
            half = run['half']
            blend = 6.0 if walk else 11.0
            pts = at[run['nodes']]
            lo = np.maximum(((pts.min(axis=0) - half - blend + HALF) / CELL).astype(int), 0)
            hi = np.minimum(((pts.max(axis=0) + half + blend + HALF) / CELL).astype(int) + 2, GRID + 1)
            if (hi <= lo).any():
                continue
            part = np.s_[lo[1]:hi[1], lo[0]:hi[0]]
            line = LineString(pts)
            d = shapely.distance(points[part], line)
            w = 1 - smooth((d - half) / blend)
            near = w > 0
            along = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(pts, axis=0).T))))
            y = np.interp(shapely.line_locate_point(line, points[part][near]), along, profile[run['nodes']])
            weight[part][near] += w[near] ** 4
            total[part][near] += w[near] ** 4 * y
            reach_of[part] = np.maximum(reach_of[part], w)
        # A street on the very bank stands on a quay: its carriageway takes the edge of the channel.
        quay = (reach_of > 0.98) & (wet > -QUAY_M) & (not walk)
        hit = (weight > 0) & ((wet > 0.5) | quay)
        share = reach_of[hit]
        out = out.copy()
        out[hit] = out[hit] * (1 - share) + total[hit] / weight[hit] * share
    return out
