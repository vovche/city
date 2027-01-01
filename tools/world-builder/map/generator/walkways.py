"""Paths and stairs on the slopes of a canyon: level across, on their own bed, stairs with steps.

A way tagged `_walk` in osm.json is built here and not draped over the terrain, whose cells of several
metres would tilt it and hide half of it. The bed lies on the highest ground under its width; its lower
edge is held by earth or by stone. `_levels` gives the heights of a way that is built clear of the ground,
`_rail` its handrail, `_look` the way it is held up. This file says where a way runs and how high;
walkway_builder.py makes its triangles, walkway_rails.py its railings.
"""
import math

import numpy as np
import shapely

STATION_M = 0.5
LIFT_M = 0.09            # over the terrain: the drawn grass of a river bank lies 3.5 cm above it
RISER_M = 0.16
JOIN_M, JOIN_HIGH_M = 1.0, 1.8
STEEPEST_PATH, STEEPEST_STAIR = 0.5, 0.6      # a walker slides off a slope of 32 degrees (onfoot.ts)
HUMP_M = 0.6
BED_OVER_M = 0.6         # the smoothed profile of relief.py may lift a way this far off the slope
SURFACES = {'paving_stones': 'stone', 'paved': 'stone', 'sett': 'stone', 'cobblestone': 'stone', 'concrete': 'concrete',
            'concrete:plates': 'concrete', 'asphalt': 'concrete', 'metal': 'metal', 'wood': 'wood'}


class Walk:
    """One way: its line, width and what it is made of."""

    def __init__(self, way_id, tags, points):
        self.id, self.kind, self.points = way_id, tags['highway'], points
        self.half = tags.get('_widthM', 1.6) / 2
        self.rail = tags.get('_rail', 'none')
        self.levels = tags.get('_levels')
        self.look = tags.get('_look', 'solid')
        self.steps = self.kind == 'steps'
        named = SURFACES.get(tags.get('surface'))
        self.paving = named or ('stone' if self.steps else None)
        self.line = shapely.LineString(points)
        count = str(tags.get('step_count', ''))
        self.count = int(count) if count.isdecimal() else None
        self.fords = tags.get('_fords', [])      # [(from, to)] metres along it that lie in the river
        self.bed = self.profile = None

    def strip(self, more=0.0):
        return self.line.buffer(self.half + more, cap_style='flat')


def read(elements, xy, beds=None):
    """`beds`: {way id: [[x, z, height], ...]}, the profiles that relief.py dug into the slopes."""
    out = []
    for e in elements:
        tags = e.get('tags') or {}
        if e['type'] == 'way' and tags.get('_walk'):
            points = [xy(p['lon'], p['lat']) for p in e['geometry']]
            out.append(Walk(e['id'], tags, points))
            out[-1].bed = (beds or {}).get(str(e['id']))
    return out


def joins(walks, edge, ground):
    """Whether a walkway comes to the edge [(x, z, height), …] of a bridge, where its railing must open."""
    side, height = shapely.LineString([p[:2] for p in edge]), sum(p[2] for p in edge) / len(edge)
    for walk in walks:
        if not side.dwithin(walk.line, JOIN_M):
            continue
        at = walk.line.project(shapely.shortest_line(walk.line, side).interpolate(0))
        if walk.profile is None:
            settle([walk], ground, {})
        y = np.interp(at, *walk.profile)
        if abs(y - height) < JOIN_HIGH_M:
            return True
    return False


def running(values, half, how):
    padded = np.pad(values, half, mode='edge')
    return how(np.lib.stride_tricks.sliding_window_view(padded, 2 * half + 1), axis=-1)


def stations(walk):
    """(distances, points, right-hand normals); a corner gets the mean of its two directions."""
    line = walk.line
    corners = [line.project(shapely.Point(p)) for p in walk.points[1:-1]]
    s = np.unique(np.round(np.concatenate((np.linspace(0, line.length, max(2, math.ceil(line.length / STATION_M) + 1)),
                                           corners)), 3))
    s = s[np.concatenate(([True], np.diff(s) > 0.02))]
    at = shapely.get_coordinates(shapely.line_interpolate_point(line, s))
    reach = 0.6
    ahead = shapely.get_coordinates(shapely.line_interpolate_point(line, np.minimum(s + reach, line.length)))
    back = shapely.get_coordinates(shapely.line_interpolate_point(line, np.maximum(s - reach, 0)))
    t = ahead - back
    t /= np.maximum(np.hypot(*t.T), 1e-6)[:, None]
    return s, at, np.column_stack((-t[:, 1], t[:, 0]))


def heights(walk, s, at, normal, ground):
    """The bed of the way at its stations."""
    if walk.levels:
        known = [walk.line.project(shapely.Point(p)) for p in walk.points]
        return np.interp(s, known, walk.levels)
    over = np.max([[ground(*(p + n * off)) for p, n in zip(at, normal)]
                   for off in np.linspace(-walk.half, walk.half, 5)], axis=0)
    if len(s) < 4:
        return over + LIFT_M
    if walk.bed:
        rows = np.array(walk.bed)
        along = np.concatenate(([0.0], np.cumsum(np.hypot(*np.diff(rows[:, :2], axis=0).T))))
        over = np.maximum(over, np.minimum(np.interp(s, along, rows[:, 2]), over + BED_OVER_M))
    wide = 6 if walk.steps else 3
    h = running(running(over, 1, np.max), min(wide, len(s) - 1), np.mean)
    hump = h.max() - max(h[0], h[-1])
    if walk.steps and hump < HUMP_M:     # a stair does not go down on its way up
        up = h[-1] >= h[0]
        h = np.maximum.accumulate(h) if up else np.maximum.accumulate(h[::-1])[::-1]
    h = np.maximum(h, over)
    h[[0, -1]] = over[[0, -1]]           # it begins and ends on the ground of its neighbours
    wet = np.zeros(len(s), bool)
    for a, b in walk.fords:
        wet |= (s > a) & (s < b)
    # Where the ground drops faster than a person walks, the way comes down on an earthen ramp.
    climb = STEEPEST_STAIR if walk.steps else STEEPEST_PATH
    h = np.max(np.where(wet, -np.inf, h)[None, :] - climb * np.abs(s[:, None] - s[None, :]), axis=1)
    return np.where(wet, over, h) + LIFT_M


def node(p):
    return round(p[0], 1), round(p[1], 1)


def off_streets(walk, ground, streets):
    """A way that begins in a street climbs from its edge: the street keeps its own surface."""
    s, at, _ = stations(walk)
    h = walk.profile[1]
    inside = shapely.intersects_xy(streets, *at.T)
    if walk.levels or not inside.any():
        return
    low = np.array([ground(*p) for p in at]) + LIFT_M
    climb = STEEPEST_STAIR if walk.steps else STEEPEST_PATH
    cap = np.min(low[inside][None, :] + climb * np.abs(s[:, None] - s[inside][None, :]), axis=1)
    walk.profile = s, np.maximum(np.minimum(h, cap), low)


def settle(walks, ground, fixed, streets=None):
    """One height for every point where ways meet, kept in `profile` of each. `fixed`: {node: height}
    of the bridges whose ends are known; a way with `_levels` keeps its own. `streets`: their outline."""
    for walk in walks:
        s, at, normal = stations(walk)
        walk.profile = s, heights(walk, s, at, normal, ground)
    meet = {}
    for walk in walks:
        for p in walk.points:
            meet.setdefault(node(p), []).append((walk, walk.line.project(shapely.Point(p))))
    meet = {key: found for key, found in meet.items() if len(found) > 1 or key in fixed}
    known = dict(fixed)
    for key, found in meet.items():
        for walk, at in found:
            if walk.levels and key not in known:
                known[key] = float(np.interp(at, *walk.profile))
    for _ in range(4):                   # a raised end may raise the next crossing
        for key, found in meet.items():
            y = known.get(key, max(float(np.interp(at, *walk.profile)) for walk, at in found))
            for walk, at in found:
                if walk.levels:
                    continue
                s, h = walk.profile
                climb = STEEPEST_STAIR if walk.steps else STEEPEST_PATH
                h = np.maximum(h, y - climb * np.abs(s - at))
                h[np.abs(s - at) < 0.05] = y
                walk.profile = s, h
    if streets is not None:
        for walk in walks:
            off_streets(walk, ground, streets)


def height_at(walks, p):
    """Where a way with a settled profile begins, ends or bends at p; None without one."""
    found = [float(np.interp(walk.line.project(shapely.Point(p)), *walk.profile)) for walk in walks
             if any(node(q) == node(p) for q in walk.points)]
    return max(found, default=None)


def treads(walk, s, h):
    """[(from, to, height)] of the level pieces of a stair."""
    riser = RISER_M
    if walk.count and walk.count * RISER_M < abs(h[-1] - h[0]) * 0.7:
        return None                      # a ramp with a few steps in it
    y = (h - h[0]) / riser
    out, level, start = [], 0, s[0]
    for k in range(1, len(s)):           # a step stands where the slope is halfway between two treads
        while abs(y[k] - level) > 0.5:
            way = 1 if y[k] > level else -1
            share = (level + 0.5 * way - y[k - 1]) / (y[k] - y[k - 1])
            edge = s[k - 1] + (s[k] - s[k - 1]) * min(max(share, 0.0), 1.0)
            out.append((start, edge, h[0] + level * riser))
            level, start = level + way, edge
    out.append((start, s[-1], h[0] + level * riser))
    return [t for t in out if t[1] - t[0] > 1e-6]
