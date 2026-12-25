"""Raised roads: `map/sources/embankments` -> deck profile, deck and slope triangles, drive rows.

Pure (no build state): `build_data.py` (the city square) and `build_region.py` (the land around it)
pass their own ground functions. The car, traffic and walkers follow the deck through
`drive.json.bridges`, so a row has the bridge shape [halfWidth, x,z,h, ...]; the slope is a few wider,
lower rows because the client takes the highest row under a point.
"""
import math

STEP_M = 8.0
SLOPE_RUN = 1.6          # metres of slope per metre of drop
FIELD_REACH_M = 30.0     # "the surrounding fields": ground sampled this far to both sides
SMOOTH_M = 60.0
ROW_LENGTH = 24          # samples per drive row, so the client can skip far rows by their box


def chain(lines):
    """Joins polylines that share end points (within 1 m) into as few polylines as possible."""
    parts = [list(line) for line in lines if len(line) >= 2]
    same = lambda a, b: math.hypot(a[0] - b[0], a[1] - b[1]) < 1.0
    merged = True
    while merged:
        merged = False
        for i in range(len(parts)):
            for j in range(len(parts)):
                if i == j:
                    continue
                a, b = parts[i], parts[j]
                if same(a[-1], b[0]):
                    joined = a + b[1:]
                elif same(a[-1], b[-1]):
                    joined = a + b[::-1][1:]
                elif same(a[0], b[0]):
                    joined = a[::-1] + b[1:]
                else:
                    continue
                parts[i] = joined
                del parts[j]
                merged = True
                break
            if merged:
                break
    return parts


def resample(line):
    """Points every STEP_M along the line, with the unit direction at each: (x, z, tx, tz, s)."""
    lengths = [math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(line, line[1:])]
    total = sum(lengths)
    count = max(1, math.ceil(total / STEP_M))
    out, index, before = [], 0, 0.0
    for k in range(count + 1):
        s = total * k / count
        while index < len(lengths) - 1 and before + lengths[index] < s:
            before += lengths[index]
            index += 1
        a, b = line[index], line[index + 1]
        length = lengths[index] or 1.0
        t = min(max((s - before) / length, 0.0), 1.0)
        out.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t,
                    (b[0] - a[0]) / length, (b[1] - a[1]) / length, s))
    return out


def _smooth(u):
    u = min(max(u, 0.0), 1.0)
    return u * u * (3.0 - 2.0 * u)


def profile(line, ground, height, water=None, taper_start=0.0, taper_end=0.0):
    """Deck samples (x, z, y, tx, tz): `height` above the fields (and the water), eased to the
    ground over the first `taper_start` / last `taper_end` metres."""
    points = resample(line)
    total = points[-1][4]
    wanted = []
    for x, z, tx, tz, _ in points:
        here = ground(x, z)
        sides = [ground(x - tz * side, z + tx * side) for side in (-FIELD_REACH_M, FIELD_REACH_M)]
        level = water(x, z) if water else None
        target = (here + sum(sides)) / 3.0 + height
        if level is not None:
            target = max(target, level + height)
        wanted.append(target)
    reach = max(1, round(SMOOTH_M / STEP_M / 2))
    out = []
    for i, (x, z, tx, tz, s) in enumerate(points):
        window = wanted[max(0, i - reach):i + reach + 1]
        y = sum(window) / len(window)
        level = water(x, z) if water else None
        if level is not None:
            y = max(y, level + height)
        here = ground(x, z)
        y = max(y, here + 0.35)
        ease = 1.0
        if taper_start > 0:
            ease = min(ease, _smooth(s / taper_start))
        if taper_end > 0:
            ease = min(ease, _smooth((total - s) / taper_end))
        low = here + 0.12
        out.append((x, z, low + (y - low) * ease, tx, tz))
    return out


def _up(a, b, c):
    ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
    return (a, b, c) if ny >= 0 else (a, c, b)


def _quad(a, b, c, d):
    return [_up(a, b, c), _up(a, c, d)]


def triangles(samples, half, ground, keep=lambda x, z: True):
    """(deck, slope, marking) triangles of the samples; `keep` cuts to the builder's own land."""
    deck, slope, marking = [], [], []
    for i in range(len(samples) - 1):
        a, b = samples[i], samples[i + 1]
        if not keep((a[0] + b[0]) / 2, (a[1] + b[1]) / 2):
            continue
        edge = {}
        for side in (-1, 1):
            tops, feet = [], []
            for x, z, y, tx, tz in (a, b):
                nx, nz = -tz * side, tx * side
                top = (x + nx * half, y, z + nz * half)
                drop = max(y - ground(top[0], top[2]), 0.0)
                run = half + 0.3 + drop * SLOPE_RUN
                fx, fz = x + nx * run, z + nz * run
                tops.append(top)
                feet.append((fx, ground(fx, fz) - 0.05, fz))
            edge[side] = tops
            slope.extend(_quad(tops[0], tops[1], feet[1], feet[0]))
        deck.extend(_quad(edge[-1][0], edge[-1][1], edge[1][1], edge[1][0]))
        if i % 2 == 0:
            ends = []
            for x, z, y, tx, tz in (a, b):
                ends.append(((x + tz * 0.09, y + 0.03, z - tx * 0.09), (x - tz * 0.09, y + 0.03, z + tx * 0.09)))
            marking.extend(_quad(ends[0][0], ends[1][0], ends[1][1], ends[0][1]))
    return deck, slope, marking


def drive_rows(samples, half, ground, keep=lambda x, z: True):
    """Flat rows [halfWidth, x,z,h, ...]: the deck, then steps down the slopes."""
    runs, run = [], []
    for sample in samples:
        if keep(sample[0], sample[1]):
            run.append(sample)
            continue
        if run:
            run.append(sample)
            runs.append(run)
            run = []
    if run:
        runs.append(run)
    rows = []
    for run in runs:
        for start in range(0, len(run) - 1, ROW_LENGTH - 1):
            part = run[start:start + ROW_LENGTH]
            drops = [max(y - ground(x, z), 0.0) for x, z, y, _, _ in part]
            deck = [round(half, 2)]
            for x, z, y, _, _ in part:
                deck.extend((round(x, 1), round(z, 1), round(y + 0.02, 2)))
            rows.append(deck)
            for step in (1 / 3, 2 / 3):
                row = [round(half + max(drops) * SLOPE_RUN * step, 2)]
                for (x, z, y, _, _), drop in zip(part, drops):
                    row.extend((round(x, 1), round(z, 1), round(y - drop * step, 2)))
                rows.append(row)
    return rows


def side_ramps(roads, embanked_ids, decks, ground, length=40.0):
    """Short ramps for roads that meet a deck: [(road id, samples)]. `roads` is [(id, points)];
    `decks` the samples of every embankment."""
    nodes = [sample for samples in decks for sample in samples]
    out = []
    for road_id, pts in roads:
        if road_id in embanked_ids or len(pts) < 2:
            continue
        for points in (pts, pts[::-1]):
            x, z = points[0]
            near = min(nodes, key=lambda n: (n[0] - x) ** 2 + (n[1] - z) ** 2, default=None)
            if near is None or math.hypot(near[0] - x, near[1] - z) > STEP_M * 0.75:
                continue
            samples, travelled, previous = [], 0.0, points[0]
            for px, pz, tx, tz, s in resample(points):
                if s > length:
                    break
                travelled, previous = s, (px, pz)
                low = ground(px, pz) + 0.12
                samples.append((px, pz, low + max(near[2] - low, 0.0) * (1.0 - _smooth(s / length)), tx, tz))
            if len(samples) >= 2:
                out.append((road_id, samples))
    return out


# --- the highway's furniture ---------------------------------------------------------------
RAIL_DROP_M = 2.6        # a guard rail where the side falls further than this
RAIL_TURN_RAD = 0.2      # ... or the road turns this much within 40 m
JUNCTION_GAP_M = 22.0    # no rail, edge line or post in the mouth of a side road
SOLID_M = 80.0           # solid centre line this close to a junction


def junctions(samples, roads):
    """Points of other roads [(x, z)] that sit on the axis of these samples."""
    out = []
    for x, z in roads:
        if any(abs(s[0] - x) < STEP_M and abs(s[1] - z) < STEP_M for s in samples):
            out.append((x, z))
    return out


def _near(points, x, z, reach):
    return any((px - x) ** 2 + (pz - z) ** 2 < reach * reach for px, pz in points)


def _offset(sample, lateral, rise=0.0):
    x, z, y, tx, tz = sample
    return (x - tz * lateral, y + rise, z + tx * lateral)


def _strip(a, b, inner, outer, rise):
    return _quad(_offset(a, inner, rise), _offset(b, inner, rise), _offset(b, outer, rise), _offset(a, outer, rise))


def _wall(p, q, low, high):
    """An upright face from p to q, seen from both sides."""
    a, b = (p[0], p[1] + low, p[2]), (q[0], q[1] + low, q[2])
    c, d = (q[0], q[1] + high, q[2]), (p[0], p[1] + high, p[2])
    return [(a, b, c), (a, c, d), (a, c, b), (a, d, c)]


def _post(at, half, low, high):
    x, y, z = at
    ring = [(x - half, y, z - half), (x + half, y, z - half), (x + half, y, z + half), (x - half, y, z + half)]
    faces = []
    for i in range(4):
        faces.extend(_wall(ring[i], ring[(i + 1) % 4], low, high)[:2 if i < 2 else 4])
    return faces


def _turn(samples, i):
    a, b = samples[max(0, i - 3)], samples[min(len(samples) - 1, i + 3)]
    return abs(math.atan2(a[3] * b[4] - a[4] * b[3], a[3] * b[3] + a[4] * b[4]))


def highway(samples, half, shoulder, ground, keep, joints=(), water=None):
    """Asphalt, shoulders, slopes, lines, posts and guard rails; plus the rail colliders
    [ax,az, bx,bz, cx,cz, dx,dz, foot, top]."""
    crown = half + shoulder
    parts = {name: [] for name in ('asphalt', 'shoulder', 'slope', 'line', 'white', 'black', 'rail')}
    boxes = []
    _, parts['slope'], _ = triangles(samples, crown, ground, keep)
    for i in range(len(samples) - 1):
        a, b = samples[i], samples[i + 1]
        mx, mz = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
        if not keep(mx, mz):
            continue
        parts['asphalt'].extend(_strip(a, b, -half, half, 0.0))
        for side in (-1, 1):
            parts['shoulder'].extend(_strip(a, b, side * half, side * crown, -0.01))
        joint = _near(joints, mx, mz, JUNCTION_GAP_M)
        if _near(joints, mx, mz, SOLID_M) or i % 2 == 0:
            parts['line'].extend(_strip(a, b, -0.08, 0.08, 0.03))
        if joint:
            continue
        for side in (-1, 1):
            parts['line'].extend(_strip(a, b, side * (half - 0.35), side * (half - 0.2), 0.03))
            top = _offset(a, side * crown)
            drop = a[2] - ground(top[0], top[2])
            wet = water is not None and water(mx, mz) is not None
            if drop > RAIL_DROP_M or (drop > 0.9 and (wet or _turn(samples, i) > RAIL_TURN_RAD)):
                p, q = _offset(a, side * (crown - 0.2)), _offset(b, side * (crown - 0.2))
                parts['rail'].extend(_wall(p, q, 0.45, 0.75))
                parts['rail'].extend(_post(p, 0.06, 0.0, 0.8))
                parts['rail'].extend(_post(tuple((u + v) / 2 for u, v in zip(p, q)), 0.06, 0.0, 0.8))
                r, t = _offset(a, side * crown), _offset(b, side * crown)
                boxes.append([round(v, 2) for v in (p[0], p[2], q[0], q[2], t[0], t[2], r[0], r[2],
                                                   min(p[1], q[1]) - 0.2, max(p[1], q[1]) + 0.8)])
            elif i % 3 == 0:
                foot = _offset(a, side * (crown - 0.35))
                parts['white'].extend(_post(foot, 0.07, 0.0, 0.75))
                parts['black'].extend(_post(foot, 0.075, 0.75, 1.0))
    return parts, boxes


def lane(line, decks):
    """Samples of a side lane that lies level with the road it leaves and rejoins."""
    nodes = [sample for samples in decks for sample in samples]
    out = []
    for x, z, tx, tz, _ in resample(line):
        near = min(nodes, key=lambda n: (n[0] - x) ** 2 + (n[1] - z) ** 2)
        out.append((x, z, near[2] - 0.01, tx, tz))
    return out


def platform(deck, stop, crown, far=14.0, length=24.0):
    """A flat apron beside the road at deck height for a bus stop: (samples, half width)."""
    near = min(range(len(deck)), key=lambda i: (deck[i][0] - stop[0]) ** 2 + (deck[i][1] - stop[1]) ** 2)
    x, z, _, tx, tz = deck[near]
    side = 1.0 if (stop[0] - x) * -tz + (stop[1] - z) * tx > 0 else -1.0
    centre, half = (crown - 0.3 + far) / 2, (far - crown + 0.3) / 2
    reach = max(1, round(length / STEP_M / 2))
    out = []
    for sample in deck[max(0, near - reach):near + reach + 1]:
        px, py, pz = _offset(sample, side * centre)
        out.append((px, pz, py - 0.02, sample[3], sample[4]))
    return out, half


# --- the land of a village ------------------------------------------------------------------
BLEND_M = 450.0


def _to_line(x, z, line):
    """Distance to a polyline and its nearest point."""
    best = (float('inf'), x, z)
    for (ax, az), (bx, bz) in zip(line, line[1:]):
        ex, ez = bx - ax, bz - az
        t = min(max(((x - ax) * ex + (z - az) * ez) / (ex * ex + ez * ez or 1.0), 0.0), 1.0)
        px, pz = ax + ex * t, az + ez * t
        d = math.hypot(x - px, z - pz)
        if d < best[0]:
            best = (d, px, pz)
    return best


def village_height(x, z, natural, ground, box, level, highway_line):
    """Height of a land vertex: the village box [x0, z0, x1, z1] is flat at `level`; between it and
    the highway north of it the fields climb steadily from the highway to the houses."""
    x0, z0, x1, z1 = box
    out_x, out_z = max(x0 - x, 0.0, x - x1), max(z0 - z, 0.0, z - z1)
    from_box = math.hypot(out_x, out_z)
    if from_box == 0:
        return level
    from_road, px, pz = _to_line(x, z, highway_line)
    if z < z0 and pz < z:   # between the highway and the village
        foot = ground(px, pz)
        slope = foot + (level - foot) * _smooth(from_road / (from_road + from_box))
        return slope + (natural - slope) * _smooth(out_x / BLEND_M)
    if z < pz:              # beyond the highway
        return natural
    return level + (natural - level) * _smooth(from_box / BLEND_M)
