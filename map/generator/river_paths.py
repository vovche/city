"""Riverside footpath network, footbridges, fishing piers, benches, bins and park lamps.

Paths follow the valley centreline at 5.5..15.5 m from the water edge (wandering, both sides),
drape on the same bank profile as the valley overlay, break at buildings, ponds and bridges and
join the nearest street edge with a short curved connector. Placement is deterministic per
station (hash), so the whole network is one procedural pass with no per-spot data.
"""
import math

from shapely.geometry import LineString, Point
from shapely.ops import nearest_points

import river_props as rp
import river_bank

PATH_WIDTH_M = 1.8
PATH_LIFT_M = 0.040          # above the valley overlay (overlay is terrain/bank + 0.035)
PATH_STEP_M = 4.0
CONNECT_MAX_M = 55.0


def _offset_point(sample, side, offset):
    x, z, nx, nz = sample['x'], sample['z'], sample['nx'], sample['nz']
    return x + side * nx * offset, z + side * nz * offset


def _ribbon(mesh, material, pts, half_w, uv_scale=2.6):
    """Draped ribbon through pts = [(x, y, z, nx, nz), ...]; UV u along, v across."""
    s = 0.0
    prev = None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        seg = math.hypot(b[0] - a[0], b[2] - a[2])
        if prev is not None:
            s = prev
        u0, u1 = s / uv_scale, (s + seg) / uv_scale
        v0, v1 = 0.0, (2 * half_w) / uv_scale
        al = (a[0] - a[3] * half_w, a[1], a[2] - a[4] * half_w)
        ar = (a[0] + a[3] * half_w, a[1], a[2] + a[4] * half_w)
        bl = (b[0] - b[3] * half_w, b[1], b[2] - b[4] * half_w)
        br = (b[0] + b[3] * half_w, b[1], b[2] + b[4] * half_w)
        mesh.tri(material, al, ar, br, ((u0, v0), (u0, v1), (u1, v1)))
        mesh.tri(material, al, br, bl, ((u0, v0), (u1, v1), (u1, v0)))
        prev = s + seg
        s = prev


def _road_edge_point(point, road_geom):
    """Closest point on the drivable road cover to `point`."""
    q = nearest_points(point, road_geom)[1]
    return q.x, q.y


def _path_entry(sample, side, d_p, ground_at, terrain_at):
    px, pz = _offset_point(sample, side, sample['half_w'] + d_p)
    y = float(ground_at(px, pz)) + 0.035 + PATH_LIFT_M
    return dict(x=px, z=pz, y=y, nx=sample['nx'], nz=sample['nz'], tx=sample['tx'], tz=sample['tz'],
                s=sample['s'], d=d_p, side=side)


def _valid(point, ctx, ignore=()):
    if ctx['road_p'].contains(point):
        return 'road' if 'road' not in ignore else None
    if ctx['bridge_p'].contains(point):
        return 'bridge'
    if ctx['water_p'].contains(point):
        return 'water'
    if ctx['building_p'].contains(point):
        return 'building'
    return None


def build_body_paths(ctx, mesh, body, samples, side, phase):
    """Returns entries per sample (dict or None) for one river side, drawing path ribbons/connectors."""
    entries = [None] * len(samples)
    invalid = [''] * len(samples)
    for i in range(0, len(samples), 2):
        smp = samples[i]
        if not smp['near']:
            continue
        s = smp['s']
        d_p = 9.0 + 3.0 * math.sin(s / 61.0 + phase) + 1.8 * math.sin(s / 21.0 + 2.1 * phase)
        d_p = min(15.0, max(5.8, d_p))
        ex, ez = _offset_point(smp, side, smp['half_w'] + d_p)
        pt = Point(ex, ez)
        why = _valid(pt, ctx)
        if why is not None:
            invalid[i] = why
            continue
        entries[i] = _path_entry(smp, side, d_p, ctx['ground_at'], ctx['terrain_at'])
    if not any(entries):
        return entries
    material = 'path_river_gravel' if rp.h01(body['seed'], side, 3.7) < 0.5 else 'path_river_dirt'
    runs, run = [], []

    def flush(reason='end'):
        nonlocal run
        if len(run) >= 2:
            runs.append((material, run, reason))
        run = []

    gap = []
    for i in range(0, len(entries), 2):
        e = entries[i]
        if e is not None:
            if run and gap:
                # short street crossing: bridge a small all-road gap so the path meets both kerbs
                if len(gap) <= 2 and all(r == 'road' for r in gap) and \
                        math.hypot(e['x'] - run[-1]['x'], e['z'] - run[-1]['z']) <= 21.0:
                    run.append(e)
                else:
                    flush('gap')
                    run = [e]
            elif not run:
                run = [e]
            else:
                run.append(e)
            gap = []
        elif run:
            gap.append(invalid[i] or 'far')
            if invalid[i] in ('water', 'building', 'bridge'):
                flush(invalid[i])
                gap = []
    flush('end')

    # draw runs and connect open ends to the nearest street edge
    for mat, pts, reason in runs:
        if len(pts) < 2:
            continue
        ribbon_pts = []
        for e in pts:
            ribbon_pts.append((e['x'], e['y'], e['z'], e['nx'], e['nz']))
        _ribbon(mesh, mat, ribbon_pts, PATH_WIDTH_M / 2)
        ctx['stats']['path_segments'] += len(pts) - 1
        ctx['manifest']['paths'].append({
            'body': body['id'], 'side': side, 'material': mat.replace('path_river_', ''),
            'widthM': PATH_WIDTH_M,
            'points': [[round(e['x'], 1), round(e['z'], 1)] for e in pts],
        })
        for end in (pts[0], pts[-1]):
            _try_connector(ctx, mesh, mat, end)
        # street crossings bridged in the loop above: also record where the path touches a road
        if reason == 'gap':
            pass
    return entries


def _try_connector(ctx, mesh, material, end):
    """Join a run end to the nearest street edge when it is not already on it (<= 55 m)."""
    p = Point(end['x'], end['z'])
    gap = p.distance(ctx['road_geom'])
    if gap < 0.4 or gap > CONNECT_MAX_M:
        return
    qx, qz = _road_edge_point(p, ctx['road_geom'])
    # leave a 0.3 m margin so the connector meets the kerb instead of poking into the asphalt
    dx, dz = qx - end['x'], qz - end['z']
    dist = math.hypot(dx, dz)
    if dist < 0.6:
        return
    # quadratic bezier with a gentle sideways bow
    mx, mz = (end['x'] + qx) / 2, (end['z'] + qz) / 2
    nx, nz = -dz / dist, dx / dist
    bow = (rp.h01(end['x'], end['z'], 4.3) - 0.5) * min(6.0, dist * 0.25)
    cx, cz = mx + nx * bow, mz + nz * bow
    steps = 4
    line_pts = []
    for k in range(steps + 1):
        t = k / steps
        x = (1 - t) ** 2 * end['x'] + 2 * (1 - t) * t * cx + t * t * qx
        z = (1 - t) ** 2 * end['z'] + 2 * (1 - t) * t * cz + t * t * qz
        line_pts.append((x, z))
    # trim the tail that would enter the road cover
    trimmed = [line_pts[0]]
    for x, z in line_pts[1:]:
        if ctx['road_p'].contains(Point(x, z)):
            break
        if ctx['water_p'].contains(Point(x, z)) or ctx['building_p'].contains(Point(x, z)):
            return
        trimmed.append((x, z))
    if len(trimmed) < 2:
        return
    ribbon = []
    prev_n = None
    for k, (x, z) in enumerate(trimmed):
        if k == 0:
            nx, nz = end['nx'], end['nz']
        else:
            j0, j1 = trimmed[max(0, k - 1)], trimmed[min(len(trimmed) - 1, k + 1)]
            dx2, dz2 = j1[0] - j0[0], j1[1] - j0[1]
            ln = math.hypot(dx2, dz2) or 1.0
            nx, nz = -dz2 / ln, dx2 / ln
        y = float(ctx['ground_at'](x, z)) + 0.035 + PATH_LIFT_M - 0.005 * (len(trimmed) - 1 - k)
        ribbon.append((x, y, z, nx, nz))
    _ribbon(mesh, material, ribbon, PATH_WIDTH_M / 2 - 0.1)
    ctx['stats']['connectors'] += 1


def _near_prop(ctx, x, z, radius):
    props = ctx.get('props')
    if not props:
        return False
    r2 = radius * radius
    return any((x - px) ** 2 + (z - pz) ** 2 < r2 for px, pz in props)


def _add_prop(ctx, x, z):
    ctx.setdefault('props', []).append((x, z))


def place_props(ctx, mesh, body, samples, path_by_side):
    """Footbridges, piers, benches + bins and lamps chosen deterministically along the paths."""
    if body['id'] != 'merged-okhtyrka' and rp.h01(body['seed'], 9.1) < 0.35:
        return      # keep furniture in the city valley mostly; outlying rivers get paths only
    L = len(samples)
    last_bridge = -1e9
    last_pier = [-1e9, -1e9]
    last_bench = -1e9
    last_lamp = -1e9
    for i, smp in enumerate(samples):
        if not smp['near']:
            continue
        s = smp['s']
        # --- footbridge across the river between the two bank paths ------------------------
        if s - last_bridge > 560.0 and 4 < i < L - 4:
            e_l = _pick(path_by_side[1], i)
            e_r = _pick(path_by_side[-1], i)
            if e_l and e_r and not ctx['bridge_p'].contains(Point(smp['x'], smp['z'])):
                ax, az = _offset_point(smp, 1, smp['half_w'] + 5.2)
                bx, bz = _offset_point(smp, -1, smp['half_w'] + 5.2)
                ay = float(ctx['ground_at'](ax, az)) + river_bank.LIFT
                by = float(ctx['ground_at'](bx, bz)) + river_bank.LIFT
                near_bridge = ctx['bridge_near_p'].contains(Point(smp['x'], smp['z']))
                if abs(ay - by) < 1.4 and rp.h01(body['seed'], s, 1.9) < 0.45 and not near_bridge and \
                        not _near_prop(ctx, ax, az, 22.0) and not _near_prop(ctx, bx, bz, 22.0):
                    if _footbridge_ok(ctx, ax, az, bx, bz):
                        if rp.footbridge(mesh, ax, az, ay, bx, bz, by, s):
                            ctx['manifest']['footbridges'].append({
                                'body': body['id'], 'a': [round(ax, 1), round(az, 1)],
                                'b': [round(bx, 1), round(bz, 1)], 'deckY': round(max(ay, by) + 0.22, 2)})
                            for e, ex, ez, ey in ((e_l, ax, az, ay), (e_r, bx, bz, by)):
                                _spur(ctx, mesh, e, ex, ez, ey, 'path_river_gravel')
                            _add_prop(ctx, ax, az)
                            _add_prop(ctx, bx, bz)
                            _add_prop(ctx, (ax + bx) * 0.5, (az + bz) * 0.5)
                            last_bridge = s
                            ctx['stats']['footbridges'] += 1
        # --- fishing pier on one side ------------------------------------------------------
        for side in (1, -1):
            if s - last_pier[0 if side > 0 else 1] < 760.0 or i < 3 or i > L - 4:
                continue
            e = _pick(path_by_side[side], i)
            if not e or rp.h01(body['seed'], s, 4.4 + side) > 0.62:
                continue
            sx, sz = _offset_point(smp, side, smp['half_w'] + 1.3)
            p = Point(sx, sz)
            if ctx['bridge_p'].contains(p) or ctx['bridge_near_p'].contains(p) or ctx['road_p'].contains(p) or \
                    ctx['building_p'].contains(p) or _near_prop(ctx, sx, sz, 18.0):
                continue
            sy = float(ctx['ground_at'](sx, sz)) + river_bank.LIFT + 0.02
            wx, wz = -side * smp['nx'], -side * smp['nz']
            rp.pier(mesh, sx, sy, sz, wx, wz, smp['tx'], smp['tz'], smp['level'], s)
            _spur(ctx, mesh, e, sx, sz, sy, e['material'] if 'material' in e else 'path_river_dirt')
            ctx['manifest']['piers'].append({'body': body['id'], 'x': round(sx, 1), 'z': round(sz, 1),
                                             'y': round(sy + 0.32, 2), 'yaw': round(math.atan2(wz, wx), 3)})
            _add_prop(ctx, sx, sz)
            _add_prop(ctx, sx + wx * 2.2, sz + wz * 2.2)
            last_pier[0 if side > 0 else 1] = s
            ctx['stats']['piers'] += 1
        # --- benches + bins every ~190 m, alternating sides --------------------------------
        if s - last_bench > 265.0 and rp.h01(body['seed'], s, 6.2) < 0.72:
            side = 1 if int(s / 265.0) % 2 == 0 else -1
            e = _pick(path_by_side[side], i)
            if e and e['d'] > 5.2:
                bx, bz = _offset_point(smp, side, smp['half_w'] + e['d'] - 1.55)
                p = Point(bx, bz)
                if not (ctx['bridge_p'].contains(p) or ctx['road_p'].contains(p) or
                        ctx['building_p'].contains(p) or ctx['water_p'].contains(p)) and \
                        not _near_prop(ctx, bx, bz, 13.0):
                    by = float(ctx['ground_at'](bx, bz)) + river_bank.LIFT + 0.02
                    fx, fz = -side * smp['nx'], -side * smp['nz']          # bench faces the river
                    yaw = math.atan2(-fx, fz)
                    rp.bench(mesh, bx, by, bz, yaw, s)
                    ux, uz = math.cos(yaw), math.sin(yaw)
                    binx, binz = bx + ux * 1.22, bz + uz * 1.22
                    if not ctx['water_p'].contains(Point(binx, binz)):
                        rp.bin_box(mesh, binx, float(ctx['ground_at'](binx, binz)) + river_bank.LIFT + 0.02, binz, yaw)
                    ctx['manifest']['benches'].append({'body': body['id'], 'x': round(bx, 1), 'z': round(bz, 1),
                                                       'yaw': round(yaw, 3)})
                    _add_prop(ctx, bx, bz)
                    if not ctx['water_p'].contains(Point(binx, binz)):
                        _add_prop(ctx, binx, binz)
                    last_bench = s
                    ctx['stats']['benches'] += 1
        # --- park lamps in the city part (Okhtyrka merged river, ~1.5 km around the centre) --
        if body['id'] == 'merged-okhtyrka' and s - last_lamp > 120.0 and \
                rp.h01(body['seed'], s, 8.8) < 0.75 and \
                (smp['x'] - 600.0) ** 2 + (smp['z'] - 450.0) ** 2 < 1500.0 ** 2:
            side = 1 if int(s / 120.0) % 2 == 0 else -1
            e = _pick(path_by_side[side], i)
            if e:
                lx, lz = _offset_point(smp, side, smp['half_w'] + e['d'] - 1.15)
                p = Point(lx, lz)
                if not (ctx['bridge_p'].contains(p) or ctx['road_p'].contains(p) or
                        ctx['building_p'].contains(p) or ctx['water_p'].contains(p)) and \
                        not _near_prop(ctx, lx, lz, 11.0):
                    ly = float(ctx['ground_at'](lx, lz)) + river_bank.LIFT + 0.02
                    dx, dz = side * smp['nx'], side * smp['nz']      # arm points toward the path
                    rp.lamp(mesh, lx, ly, lz, math.atan2(dz, dx))
                    ctx['manifest']['lamps'].append({'x': round(lx, 1), 'z': round(lz, 1), 'y': round(ly, 2)})
                    _add_prop(ctx, lx, lz)
                    last_lamp = s
                    ctx['stats']['lamps'] += 1


def _pick(entries, i):
    for k in (0, 1, -1):
        j = i + k
        if 0 <= j < len(entries) and entries[j] is not None:
            return entries[j]
    return None


def _footbridge_ok(ctx, ax, az, bx, bz):
    line = LineString([(ax, az), (bx, bz)])
    # endpoints must be on dry bank and the span may not run into a road bridge
    for t in (0.0, 0.25, 0.5, 0.75, 1.0):
        p = line.interpolate(t, normalized=True)
        if ctx['bridge_p'].contains(p) or ctx['building_p'].contains(p):
            return False
    return True


def _spur(ctx, mesh, e, tx, tz, ty, material):
    """Short strip linking a path point to a bridge/pier landing."""
    dx, dz = tx - e['x'], tz - e['z']
    dist = math.hypot(dx, dz)
    if dist < 0.5 or dist > 14.0:
        return
    nx, nz = -dz / dist, dx / dist
    ey = e['y']
    p0 = (e['x'], ey, e['z'], nx, nz)
    p1 = (tx, max(ty, ey) - 0.01 if ty > ey else ey, tz, nx, nz)
    _ribbon(mesh, material, [p0, p1], 0.72)
    ctx['stats']['spurs'] += 1
