"""Plan operations and roofs in map metres."""
import math

from castle_kit import UP, lerp, unit
from school_details import CAP

FELT = 'roof_felt__555356'


def edges(ring):
    return list(zip(ring, ring[1:] + ring[:1]))


def axis(a, b):
    return unit((b[0] - a[0], b[1] - a[1]))


def shift(p, d, s, o):
    return p[0] + d[0] * s - d[1] * o, p[1] + d[1] * s + d[0] * o


def inside(p, rings):
    x, z = p
    return sum((a[1] > z) != (b[1] > z) and x < a[0] + (z - a[1]) * (b[0] - a[0]) / (b[1] - a[1])
               for ring in rings for a, b in edges(ring)) % 2 == 1


def slabs(rings, exclude):
    """Trapezoids between successive x coordinates, leaving courtyards open."""
    paths = rings + [r for other in exclude for r in other]
    xs = sorted({x for ring in paths for x, z in ring})
    lines = [(a, b) for r in paths for a, b in edges(r)]
    for left, right in zip(xs, xs[1:]):
        mid = (left + right) / 2
        cuts = []
        for (x, z), (u, v) in lines:
            if min(x, u) < mid < max(x, u):
                cuts.append(tuple(z + (t - x) * (v - z) / (u - x) for t in (mid, left, right)))
        cuts.sort()
        for (lo, a, b), (hi, c, d) in zip(cuts, cuts[1:]):
            p = mid, (lo + hi) / 2
            if hi - lo > 1e-7 and inside(p, rings) and not any(inside(p, r) for r in exclude):
                yield [(left, a), (right, b), (right, d), (left, c)]


def wings(rings):
    """Partition a rotated orthogonal footprint into rectangular strips."""
    a, b = max(edges(rings[0]), key=lambda pair: math.dist(*pair))
    d = axis(a, b)
    local = [[tuple(round(v, 6) for v in shift((0, 0), (d[0], -d[1]), x - a[0], z - a[1]))
              for x, z in r] for r in rings]
    if any(min(abs(x - u), abs(z - v)) > .08 for r in local for (x, z), (u, v) in edges(r)):
        return []
    result = []
    for strip in slabs(local, []):
        x, z = map(sorted, zip(*strip))
        w, h = x[-1] - x[0], z[-1] - z[0]
        if min(w, h) < .001:
            continue
        if w >= h:
            ends = [(u, z[0] + h / 2) for u in (x[0], x[-1])]
        else:
            ends = [(x[0] + w / 2, v) for v in (z[0], z[-1])]
        result.append([*(shift(a, d, *p) for p in ends), min(w, h)])
    return result


def pitched(m, spec, y, wing):
    a, b, width, *more = wing
    more = more[0] if more else {}
    d, length, half = axis(a, b), math.dist(a, b), width / 2 + .4
    hip = spec['roof'] == 'hip'
    # A wing that runs on into another roof ends there upright, without eaves.
    joined = more.get('joined', (False, False))
    inset, outset = zip(*[(0, 0) if j else (min(half, (length + .8) / 2) if hip else 0, .4) for j in joined])
    rise = half * math.tan(math.radians(more.get('pitch', spec.get('pitch', 24))))
    mat = spec.get('roof_mat', 'roof_slate__706b66')

    def at(s, o, h):
        x, z = shift(a, d, s, o)
        return x, y + h, z

    left, right = -outset[0], length + outset[1]
    p, q = at(left + inset[0], 0, rise), at(right - inset[1], 0, rise)
    for sign in (-1, 1):
        m.face(mat, [at(left, sign * half, 0), at(right, sign * half, 0), q, p], UP)
    for s, peak, sign, end in ((left, p, -1, joined[0]), (right, q, 1, joined[1])):
        m.face(mat if hip and not end else spec.get('gable', spec['wall']), [at(s, -half, 0), at(s, half, 0), peak],
               (sign * d[0], 0, sign * d[1]))
    for s, peak, sign, end in ((left, p, -.06, joined[0]), (right, q, .06, joined[1])):
        if m.full and not hip and not end and spec.get('raking'):
            top = peak[0] + d[0] * sign, peak[1], peak[2] + d[1] * sign
            for side in (-1, 1):
                m.beam(spec['raking'], at(s + sign, side * half, 0), top, .4)
            m.beam(spec['raking'], at(s + sign, -half, 0), at(s + sign, half, 0), .34)
    m.lid(mat, [shift(a, d, s, o) for s, o in [(left, half), (right, half), (right, -half), (left, -half)]],
          y, (0, -1, 0))
    return rise


def dormer(m, spot, y):
    """[point on the slope, direction along the eaves, material]: a small gabled window of the attic."""
    (x, z), d, mat = spot
    m.box(mat, (x, z), d, .6, 1.0, y, y + 1.9)
    front = lambda s, h, o=1.0: (*shift((x, z), d, s, o)[:1], y + h, shift((x, z), d, s, o)[1])
    n = (-d[1], 0, d[0])
    m.face('window_glass', [front(-.3, 1.1, 1.02), front(.3, 1.1, 1.02), front(.3, 1.75, 1.02), front(-.3, 1.75, 1.02)], n)
    m.face(mat, [front(-.75, 1.9), front(.75, 1.9), front(0, 2.5)], n)
    for side in (-1, 1):
        m.face('roof_slate__706b66', [front(side * .8, 1.85, 1.15), front(0, 2.52, 1.15),
                                      front(0, 2.52, -1), front(side * .8, 1.85, -1)], UP)


def roof_axes(rings, spec):
    return (spec.get('wings') or wings(rings)) if spec['roof'] != 'flat' else []


def roof(m, rings, spec, y, exclude):
    axes = roof_axes(rings, spec)
    if axes:
        heights = [pitched(m, spec, y, w) for w in axes]
        for spot in spec.get('dormers', []) if m.full else []:
            dormer(m, spot, y)
        for i in range(spec.get('chimneys', 0) if m.full else 0):
            j = i % len(axes)
            a, b, *_ = axes[j]
            t = (i // len(axes) + 1) / (2 + (spec['chimneys'] - j - 1) // len(axes))
            m.box(spec['wall'], lerp(a, b, t), axis(a, b), .45, .32, y, y + heights[j] + 1, CAP)
        return True

    for strip in slabs(rings, exclude):
        m.face(spec.get('roof_mat', FELT), [(x, y, z) for x, z in strip], UP)
    if m.full:
        a, b = max(edges(rings[0]), key=lambda pair: math.dist(*pair))
        d = axis(a, b)
        for i, t in enumerate((.5, .22, .78, .35)):
            hut = i == 0 and spec['storeys'] >= 3
            w, h = (1.7, 1.25) if hut else (.5, .4)
            p = shift(lerp(a, b, t), d, 0, -3.2)
            corners = [shift(p, d, u, v) for u in (-w, w) for v in (-h, h)]
            if all(inside(c, rings) and not any(inside(c, r) for r in exclude) for c in corners):
                m.box(spec['wall'], p, d, w, h, y, y + (2.6 if hut else .95), CAP)
                if hut:
                    m.panel('metal_painted__575d60', shift(p, d, -.5, h + .01),
                            shift(p, d, .5, h + .01), y, y + 2.1)
    return False
