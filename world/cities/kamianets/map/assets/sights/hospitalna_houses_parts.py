"""Shared parts of the Hospitalna houses: windows, wavy sheet roofs, walls with sloping tops, patches, creeper."""
import math

from sight_kit import DOWN, Frame, Hole, shade

GLASS, IRON = 'glass__262f36', 'metal_painted__2b2624'
IVY = ('plain__5f8038', 'plain__4c6b2f', 'plain__769446')
WAVE, AMP = .18, .024                              # wavy asbestos sheet: pitch and half height, metres


def noise(*k):
    """A steady number from 0 to 1 for any numbers."""
    v = math.sin(sum(a * b for a, b in zip(k, (12.9898, 78.233, 37.719, 9.131)))) * 43758.5453
    return v - math.floor(v)


def quad(m, f, mat, s0, s1, y0, y1, o):
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.out)


def window(m, f, s, y, w, h, frame, deep=.2, transom=0.0, sashes=2):
    """The Hole of a window in a plain reveal; draws its frame, `transom` = share of the height under the crossbar."""
    if m.full:
        o, t = -deep + .035, .065
        a, b = s - w / 2, s + w / 2
        for p, q, low, high in ((a, a + t, y, y + h), (b - t, b, y, y + h), (a + t, b - t, y, y + t),
                                (a + t, b - t, y + h - t, y + h)):
            f.block(m, frame, p, q, low, high, -deep, o)
        for k in range(1, sashes):
            c = a + w * k / sashes
            f.block(m, frame, c - .035, c + .035, y + t, y + h - t, -deep, o - .008)
        if transom:
            f.block(m, frame, a + t, b - t, y + h * transom - .035, y + h * transom + .035, -deep, o + .006)
    return Hole(s, y, w, h, back=GLASS, deep=deep)


def rising(m, mat, f, s0, s1, low, top, holes=(), o=0.0):
    """A wall from `low` to the sloping line `top(s)`; the openings stay under its lowest point."""
    t0, t1 = top(s0), top(s1)
    flat = min(t0, t1)
    d = f.length / 2
    mid = (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), low, flat, [Hole(h.s - mid, h.y, h.w, h.h, h.arch, h.back, h.deep, h.trim)
                                                       for h in holes], u0=mid + d)
    if abs(t0 - t1) > .001:
        ring = [f.p(s0, flat, o), f.p(s1, flat, o), f.p(s1 if t1 > t0 else s0, max(t0, t1), o)]
        m.face(mat, ring, f.out, [(q + d, -y) for q, y in ((s0, flat), (s1, flat), (s1 if t1 > t0 else s0, max(t0, t1)))])


def patch(m, f, mat, s, y, w, h, seed, o=.012, points=23):
    """A ragged spot on the plaster."""
    if m.full:
        ring = []
        for k in range(points):
            a = 2 * math.pi * k / points
            r = .6 + .3 * noise(seed, k) + .35 * noise(seed, k // 4, 5)
            ring.append((s + w / 2 * r * math.cos(a), y + h / 2 * r * math.sin(a)))
        f.shape(m, mat, ring, o)


def wavy(m, mat, f, s0, s1, eave, ridge, start=None, under='wood_planks__3a302a'):
    """Wavy sheets on a slope from `eave` (metres out, height) up to `ridge`. `start(s)` moves the lower edge inwards.
    Rows of sheets overlap, a dark boarding lies below."""
    (o0, y0), (o1, y1) = eave, ridge
    pitch = (y1 - y0) / (o1 - o0)
    out = (f.n[0] * abs(pitch), 1, f.n[1] * abs(pitch))
    n = max(1, round((s1 - s0) / WAVE * 4)) if m.full else 1
    rows = max(1, round(math.hypot(o1 - o0, y1 - y0) / 1.6)) if m.full else 1
    marks = [s0 + (s1 - s0) * k / n for k in range(n + 1)]
    lift = lambda k: (0, AMP, 0, -AMP)[k % 4] if m.full else 0
    for k, (a, b) in enumerate(zip(marks, marks[1:])):
        first = start((a + b) / 2) if start else o0
        for r in range(rows):
            p, q = (o0 + (o1 - o0) * v / rows for v in (r, r + 1))
            if (q - first) * (o1 - o0) <= 0:
                continue
            p = first if (p - first) * (o1 - o0) < 0 else p
            y = lambda o, up=0: y0 + pitch * (o - o0) + up
            step = .018 if m.full else 0
            m.face(mat, [f.p(a, y(p, lift(k) + step), p), f.p(b, y(p, lift(k + 1) + step), p), f.p(b, y(q, lift(k + 1)), q),
                         f.p(a, y(q, lift(k)), q)], out)
            if m.full:                             # the thickness of the lower edge
                m.face(shade(mat, .7), [f.p(a, y(p, -.075), p), f.p(b, y(p, -.075), p), f.p(b, y(p, lift(k + 1) + step), p),
                                        f.p(a, y(p, lift(k) + step), p)], f.out)
    spans = [(s0, s1, o0)]
    if start:
        cut = next((a for a in marks if start(a) == o0), s1)
        spans = [(cut, s1, o0)]
    for a, b, o in spans:
        m.face(under, [f.p(a, y0 - .06, o), f.p(b, y0 - .06, o), f.p(b, y1 - .06, o1), f.p(a, y1 - .06, o1)],
               (-out[0], -1, -out[2]))
        for s, sign in ((a, -1), (b, 1)):          # the ends of the sheets
            m.face(shade(mat, .7), [f.p(s, y0 - .06, o), f.p(s, y1 - .06, o1), f.p(s, y1 + AMP, o1), f.p(s, y0 + AMP, o)],
                   (f.d[0] * sign, 0, f.d[1] * sign))


def creeper(m, f, s0, s1, y0, y1, count, seed, top=None):
    """Virginia creeper on a wall: leaves over a dark mass, thinner towards the edge that `top(s)` gives."""
    edge = top or (lambda s: y1)
    n = max(2, round((s1 - s0) / .7))
    crest = [(s0 + (s1 - s0) * k / n, edge(s0 + (s1 - s0) * k / n) - .3 * noise(seed, k)) for k in range(n + 1)]
    f.shape(m, shade(IVY[1], .75), [(s0, y0), (s1, y0)] + crest[::-1], .06)
    for k in range(count if m.full else 0):
        s = s0 - .12 + (s1 - s0 + .24) * noise(seed, k, 1)
        y = y0 + (edge(s) + .12 - y0) * noise(seed, k, 2)
        r, a, o = .09 + .1 * noise(seed, k, 3), 6.28 * noise(seed, k, 4), .08 + .14 * noise(seed, k, 5)
        pts = [f.p(s + r * c * math.cos(a) - r * e * math.sin(a), y + r * c * math.sin(a) + r * e * math.cos(a), o + lean)
               for c, e, lean in ((-1, 0, 0), (0, -.7, .05), (1, 0, .1), (0, .7, .02))]
        for side in (1, -1):
            m.face(IVY[int(3 * noise(seed, k, 6))], pts, (f.n[0] * side, 0, f.n[1] * side))


def plate(m, mat, ring, y, thick, side=None):
    """A sloping slab over a ring of (x, z): top, bottom and edges; y is a function of (x, z)."""
    m.lid(mat, ring, y)
    m.lid(side or mat, ring, lambda x, z: y(x, z) - thick, DOWN)
    turn = sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1]))
    for a, b in zip(ring, ring[1:] + ring[:1]):
        n = (b[1] - a[1], 0, a[0] - b[0]) if turn > 0 else (a[1] - b[1], 0, b[0] - a[0])
        m.face(side or mat, [(a[0], y(*a) - thick, a[1]), (b[0], y(*b) - thick, b[1]), (b[0], y(*b), b[1]), (a[0], y(*a),
                                                                                                             a[1])], n)


def apron(m, f, s0, s1, out, low, top):
    """A solid from the plane of a wall `out` metres outwards: over a base that leans."""
    m.solid(f.at(s0, out / 2), f.at(s1, out / 2), out / 2, low, top)


def guard(m, points, low, top, half=.4):
    """Solids behind the lines of walls seen from outside left to right."""
    for a, b in points:
        f = Frame(a, b)
        m.solid(f.at(-f.length / 2, -half), f.at(f.length / 2, -half), half, low, top)
