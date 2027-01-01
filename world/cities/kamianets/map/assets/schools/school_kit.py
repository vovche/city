"""Parametric school walls, entrances and wings."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent / 'old-castle'))

from castle_kit import Hole, UP, area2, lerp
from school_details import BASE, CAP, dressing, gateway, local, openings, porch
from school_roofs import axis, edges, inside, roof, roof_axes, shift
from schools import TYPICAL

METAL = 'metal_painted__536471'


def merged(ring, outer):
    r = list(ring)
    if (area2(r) > 0) == outer:
        r[1:] = r[:0:-1]
    while len(r) > 3:
        for i, b in enumerate(r):
            a, c = r[i - 1], r[(i + 1) % len(r)]
            if math.dist(b, lerp(a, c, math.dist(a, b) / max(.001, math.dist(a, c)))) < .01:
                r.pop(i)
                break
        else:
            break
    return r


def offset(a, b, c, amount):
    u, v = axis(a, b), axis(b, c)
    k = amount / max(.1, 1 + u[0] * v[0] + u[1] * v[1])
    return b[0] - (u[1] + v[1]) * k, b[1] + (u[0] + v[0]) * k


def frame(m, at, n, h, spec, door):
    mat = spec['frame']
    left, right = h.s - h.w / 2, h.s + h.w / 2
    low, high = h.y, h.y + h.h - h.arch

    def bar(x, y, u, v, depth=-.11):
        m.face(mat, [at(x, y, depth), at(u, y, depth), at(u, v, depth), at(x, v, depth)], n)

    for x in (left, right - .08):
        bar(x, low, x + .08, high)
    bar(left + .08, low, right - .08, low + (.42 if door else .08))
    if h.arch:
        for p, q in zip(h.top(), h.top()[1:]):
            m.face(mat, [at(*p, -.11), at(*q, -.11), at(q[0], q[1] - .07, -.11),
                         at(p[0], p[1] - .07, -.11)], n)
    else:
        bar(left + .08, high - .08, right - .08, high)
    count, cross = (2, .8) if door else spec['panes']
    for i in range(1, count):
        x = left + i * h.w / count
        bar(x - .035, low + (.42 if door else .08), x + .035, high - .07, -.10)
    if cross:
        y = low + (high - low) * cross
        bar(left + .08, y - .035, right - .08, y + .035, -.09)
    if not door:
        m.face(mat, [at(left, low, -.14), at(right, low, -.14), at(right, low - .04, .18),
                     at(left, low - .04, .18)], UP)
        bar(left, low - .10, right, low - .04, .18)


def entrance(m, spec, door, h, point, d, n, at):
    y, s, w, deep = h.y, h.s, door.get('landing', h.w / 2 + .65), door.get('deep', .8)
    ground = min(y, spec.get('ground', lambda p: 0)(point(s, 0)))
    if door.get('gable'):
        porch(m, spec, door, y, s + door.get('shift', 0), ground, point, at, d, n)
    if door.get('gable') or door.get('kind') == 'plain' and not door.get('steps'):
        return
    steps = max(1, math.ceil((y - ground) / .17))
    run = min(.30, 2.3 / max(1, steps))
    for i in range(steps):
        m.box(BASE, point(s, deep + (i + .5) * run), d, w, run / 2,
              ground - .25, y - (y - ground) * (i + 1) / (steps + 1))
    m.box(BASE, point(s, deep / 2), d, w, deep / 2, ground - .25, y)
    if door.get('wedge'):  # a concrete slab, thick at the wall and thin at the edge, under a sheet
        half, low, high, reach = door['wedge']
        low, high = y + low, y + high
        p, q = s - half, s + half
        slab = 'plaster_worn__b9b4aa'
        m.face(slab, [at(p, low, 0), at(q, low, 0), at(q, high - .1, reach), at(p, high - .1, reach)], (0, -1, 0))
        m.face(slab, [at(p, high - .1, reach), at(q, high - .1, reach), at(q, high, reach), at(p, high, reach)], n)
        for x, side in ((p, -1), (q, 1)):
            m.face(slab, [at(x, low, 0), at(x, high - .1, reach), at(x, high, reach), at(x, high, 0)],
                   (d[0] * side, 0, d[1] * side))
        m.box(METAL, point(s, reach / 2), d, half + .25, reach / 2 + .1, high, high + .06, bottom=True)
        return
    portico = door.get('portico', 0)
    if portico or door.get('canopy', door.get('kind') == 'main'):
        top = y + (portico * spec['storey'] if portico else door.get('height', 2.35) + .35)
        if door.get('ridge'):  # a light gabled roof on posts
            for side in (-1, 1):
                m.face(METAL, [at(s + side * (w + .35), top, 2), at(s, top + door['ridge'], 2),
                               at(s, top + door['ridge'], 0), at(s + side * (w + .35), top, 0)], UP)
                m.face(METAL, [at(s + side * (w + .35), top - .05, 2), at(s, top + door['ridge'] - .05, 2),
                               at(s, top + door['ridge'] - .05, 0), at(s + side * (w + .35), top - .05, 0)], (0, -1, 0))
                m.beam(METAL, at(s + side * (w + .35), top, 2), at(s, top + door['ridge'], 2), .1)
            m.beam(METAL, at(s - w - .35, top, 2), at(s + w + .35, top, 2), .08)
        else:
            m.box(METAL, point(s, 1), d, w + .35, 1, top, top + .18, CAP, True)
        count = door.get('columns', 2)
        for i in range(count):
            x = s + (w - .1) * (2 * i / max(count - 1, 1) - 1)
            m.beam(CAP, at(x, ground - .2, 1.7), at(x, top, 1.7), .32 if portico else .12)
        if portico:
            m.face(spec['wall'], [at(s - w, top + .18, 2), at(s + w, top + .18, 2),
                                  at(s, top + 1.4, 2)], n)


def facade(m, a, b, left, right, spec, foot, low, top, doors, pitched):
    length, d = math.dist(a, b), axis(a, b)
    half, n = length / 2, (-d[1], 0, d[0])
    point = lambda s, o: shift(a, d, half + s, o)

    def at(s, y, o):
        x, z = point(s, o)
        return x, y, z

    holes, under = [], []
    for door in doors:
        if door.get('kind') == 'gate':
            s = (door.get('s', .5) - .5) * length
            lower, h = gateway(m, door, s, foot, min(foot, spec['ground'](point(s, 0))), at, n)
            under += lower
            holes.append(h)
            continue
        h = Hole((door.get('s', .5) - .5) * length, foot, door.get('width', 1.8), door.get('height', 2.35),
                 door.get('arch', 0), back=door.get('leaf', 'window_glass'), deep=.15)
        holes.append(h)
        if m.full:
            entrance(m, spec, door, h, point, d, n, at)
    if low == foot:
        base, y = spec.get('base', BASE), foot + spec.get('plinth', .7)
        m.panel(base, left, right, min(foot - 3, -.5), foot, under)
        start = -half
        for end, after in sorted([(h.s - h.w / 2, h.s + h.w / 2) for h in holes]) + [(half, half)]:
            p = left if start == -half else point(start, .06)
            q = right if end == half else point(end, .06)
            m.panel(base, p, q, foot, y)
            m.face(base, [(x, y, z) for x, z in (p, q, point(end, 0), point(start, 0))], UP)
            start = after

    bay, (w, height), step = spec['bay'], spec['window'], spec['storey']
    count = spec.get('count', max(1, int(length / bay + .35)))
    first = spec.get('first', (length - (count - 1) * bay) / 2)
    if 'openings' in spec:
        holes += openings(spec, half, foot)
    elif length >= 2.4 and not spec.get('blank'):
        for i in range(count):
            x = first + i * bay - half
            if abs(x) + w / 2 > half - .15:
                continue
            for row in spec.get('rows', range(1, spec['storeys'] + 1)):
                y = foot + (row - 1) * step + spec['sill']
                tall = spec.get('tall')
                if y < low + spec.get('clearance', 0) or (tall and row != 1):
                    continue
                if row == 1 and any(abs(x - h.s) < (w + h.w) / 2 + .12 for h in holes[:len(doors)]):
                    continue
                arch = .42 if row in spec.get('arch', []) else 0
                holes.append(Hole(x, y, w, top - y - .5 if tall else height, arch, 'window_glass',
                                  .15, spec.get('trim')))
                if m.full and spec.get('panels'):
                    m.panel(spec['panels'], point(x - w / 2, .03), point(x + w / 2, .03), y - .55, y - .12)
            if (m.full and spec.get('pilasters') and i + 1 < count
                    and all(abs(x + bay / 2 - h.s) > h.w / 2 + .2 for h in holes[:len(doors)])):
                m.box(spec['pilasters'], point(x + bay / 2, .03), d, .17, .11, low, top)
    # A ground floor of another material.
    change, lower = spec.get('lower', (0, None))
    change += foot
    if lower and low < change:
        m.panel(lower, a, b, low, change, [h for h in holes if h.y < change])
        m.panel(spec['wall'], a, b, change, top, [h for h in holes if h.y >= change])
    else:
        m.panel(spec['wall'], a, b, low, top, holes)
    if not pitched:
        m.panel(spec['wall'], a, b, top, top + .5)
        if m.full:
            m.panel(spec['wall'], point(half, -.2), point(-half, -.2), top, top + .5)
            m.box(CAP, point(0, -.1), d, half + .02, .14, top + .5, top + .56)
    dressing(m, spec, half, foot, low, top, point, at, d, n, holes)
    if not m.full:
        return
    for i, h in enumerate(holes):
        if i >= len(doors) or doors[i].get('kind') != 'gate':
            frame(m, at, n, h, spec, i < len(doors))
    if spec.get('belt') and not spec.get('tall'):
        for i in range(1, spec['storeys']):
            y = foot + i * step
            if y > low:
                m.box(spec['belt'], point(0, 0), d, half, .1, y - .13, y + .08)
    if spec.get('corner'):
        m.box(spec['corner'], a, d, .23, .23, low, top)
    if spec.get('pipes'):
        m.beam(METAL, at(-half + .15, low, .16), at(-half + .15, top, .16), .11)
    if spec.get('cornice'):
        depth, h = spec['cornice']
        m.box(CAP, point(0, 0), d, half + depth, depth, top - h, top, bottom=True)


def segments(a, b, others):
    """Split a shared wall where adjacent wings terminate."""
    d, length = axis(a, b), math.dist(a, b)
    cuts = {0, length}
    for rings, _ in others:
        for ring in rings:
            for x, z in ring:
                u, v = x - a[0], z - a[1]
                s = u * d[0] + v * d[1]
                if .001 < s < length - .001 and abs(u * d[1] - v * d[0]) < .001:
                    cuts.add(s)
    stops = sorted(cuts)
    for start, end in zip(stops, stops[1:]):
        yield start, end, shift(a, d, start, 0), shift(a, d, end, 0)


def school(mesh, rings, spec, foot):
    """Return wall height above the model origin."""
    parts = []
    for part in spec.get('parts') or [{'ring': 'whole'}]:
        cfg = {**TYPICAL, **spec, **part}
        paths = rings if part['ring'] == 'whole' else [part['ring']]
        paths = [merged(r, i == 0) for i, r in enumerate(paths)]
        parts.append((paths, foot + cfg['storeys'] * cfg['storey'], cfg))
    for paths, top, cfg in parts:
        others = [(r, h) for r, h, c in parts if c is not cfg]
        pitched = roof(mesh, paths, cfg, top, [r for r, h in others if h > top])
        walls = [(r[i - 1], a, b, r[(i + 2) % len(r)]) for r in paths for i, (a, b) in enumerate(edges(r))]
        longest = max(range(len(walls)), key=lambda i: math.dist(*walls[i][1:3]))
        for i, (prev, a, b, nxt) in enumerate(walls):
            overrides = cfg.get('edges', {})
            style = {**cfg, **overrides.get(i, overrides.get(str(i), {}))}
            for start, end, p, q in segments(a, b, others):
                mid, d = lerp(p, q, .5), axis(p, q)
                if any(h > top and inside(shift(mid, d, 0, -.002), r) for r, h in others):
                    continue
                low = max((h for r, h in others if inside(shift(mid, d, 0, .002), r)), default=foot)
                if low >= top:
                    continue
                clearance = 0
                if low > foot:
                    for r, h, neighbour in parts:
                        if h != low or not inside(shift(mid, d, 0, .002), r):
                            continue
                        slope = math.tan(math.radians(neighbour.get('pitch', 24)))
                        for _, _, width, *_ in roof_axes(r, neighbour):
                            clearance = max(clearance, (width / 2 + .4) * slope)
                doors = []
                for door in cfg.get('doors', []):
                    target = door['edge']
                    s = door.get('s', .5) * math.dist(a, b)
                    if low == foot and (target == i or target == 'longest' and i == longest) and start <= s < end:
                        doors.append(dict(door, s=(s - start) / (end - start)))
                # A straight exterior can continue on a different part.
                before = any(inside(shift(p, d, -.002, -.002), r) for r, _ in others)
                after = any(inside(shift(q, d, .002, -.002), r) for r, _ in others)
                left = offset(prev, a, b, .06) if not start and not before else shift(p, d, 0, .06)
                right = offset(a, b, nxt, .06) if end == math.dist(a, b) and not after else shift(q, d, 0, .06)
                facade(mesh, p, q, left, right, dict(local(style, start, end), clearance=clearance),
                       foot, low, top, doors, pitched)
    return max(h for _, h, _ in parts)
