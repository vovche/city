"""Foot bridges over the river and its brooks, by the `style` of their entry in site.json.

    truss    planks on lattice girders and flared concrete piers, a railing of thin upright bars
    hanging  planks on ropes between two frames; the deck sags by `sagM`
    sluice   a concrete deck behind the piers of an old sluice, which stand over it on one side
    planks   a short deck on two logs, with a handrail unless `rails` is false

Pure geometry: (material, triangle). `at(s, w, y)` is a point s metres along the deck and w across it.
"""
import math

STYLES = ('truss', 'hanging', 'sluice', 'planks')
DECK = 'floor_wood_planks__877c6b'
RUST, WOOD, CONCRETE = 'far_metal_painted__744a32', 'far_wood_raw__6b5c49', 'far_panel_concrete__8f8b81'
STEEL, GREEN = 'far_metal_painted__4b4f50', 'far_metal_painted__2f4a38'
SLAB = 'floor_panel_concrete__aaa69b'
COLORS = {DECK: [0.242, 0.202, 0.147], RUST: [0.175, 0.069, 0.032], WOOD: [0.147, 0.107, 0.067],
          CONCRETE: [0.274, 0.258, 0.220], STEEL: [0.070, 0.078, 0.080],
          GREEN: [0.028, 0.069, 0.040], SLAB: [0.402, 0.381, 0.328]}
PAINTS = {'rust': RUST, 'green': GREEN}
DECKS = {'sluice': SLAB}
RAIL_M = 1.0
UPRIGHT_STEP_M, UPRIGHT_M = 0.24, 0.03
PANEL_M, GIRDER_M = 2.4, 1.0
PIER_STEP_M = 19.0
SLUICE_PIERS = 6


def sag(item, t):
    """How far the deck hangs under the straight line at the share t of its length."""
    return item.get('sagM', 0.0) * 4 * t * (1 - t)


def rail_box(a, b, side, half):
    """The collider under a piece of the railing: a row of drive.json `buildings`, passable above and below."""
    p, q = ([s[k] + s[3 + k] * side * w for k in (0, 1)] for s, w in ((a, half - 0.06), (b, half - 0.06)))
    r, t = ([s[k] + s[3 + k] * side * (half + 0.46) for k in (0, 1)] for s in (b, a))
    low, high = min(a[2], b[2]), max(a[2], b[2])
    return [round(float(v), 2) for v in (*p, *q, *r, *t, low - 0.3, high + RAIL_M)] + [1]


def _sheet(material, a, b, c, d):
    """A quad seen from both sides."""
    for tri in ((a, b, c), (a, c, d)):
        yield material, tri
        yield material, tri[::-1]


def _bar(material, a, b, thick):
    """Two crossed strips from a to b: enough for a rope or a pipe a few centimetres thick."""
    d = [q - p for p, q in zip(a, b)]
    flat = math.hypot(d[0], d[2])
    side = (-d[2] / flat, 0, d[0] / flat) if flat > 1e-6 else (1, 0, 0)
    up = (0, 1, 0) if flat > 1e-6 else (0, 0, 1)
    for v in (side, up):
        r = [c * thick / 2 for c in v]
        plus, minus = (lambda p: tuple(x + y for x, y in zip(p, r))), (lambda p: tuple(x - y for x, y in zip(p, r)))
        yield from _sheet(material, plus(a), plus(b), minus(b), minus(a))


def _open(s, gaps):
    return any(p - 0.01 < s < q + 0.01 for p, q in gaps)


def _railing(at, deck, length, w, material, uprights, gaps):
    """`gaps`: [(from, to)] metres where a path joins the deck from the side."""
    pieces = max(1, round(length / 2.0))
    for k in range(pieces):
        a, b = length * k / pieces, length * (k + 1) / pieces
        if _open((a + b) / 2, gaps):
            continue
        for y, thick in ((RAIL_M, 0.06), (0.12, 0.04)):
            yield from _bar(material, at(a, w, deck(a) + y), at(b, w, deck(b) + y), thick)
        yield from _bar(material, at(a, w, deck(a) - 0.1), at(a, w, deck(a) + RAIL_M), 0.06)
        if k + 1 == pieces or _open(b + length / pieces / 2, gaps):         # the last post before the end or a gap
            yield from _bar(material, at(b, w, deck(b) - 0.1), at(b, w, deck(b) + RAIL_M), 0.06)
        if uprights:
            count = round((b - a) / UPRIGHT_STEP_M)
            for n in range(1, count):
                s, r = a + (b - a) * n / count, UPRIGHT_M / 2
                yield from _sheet(material, at(s - r, w, deck(s) + 0.12), at(s + r, w, deck(s) + 0.12),
                                  at(s + r, w, deck(s) + RAIL_M), at(s - r, w, deck(s) + RAIL_M))


def structure(record, frame, height_at):
    item, length, half = record['item'], record['span'], record['half_w']
    samples = record['samples']

    def deck(s):
        t = min(max(s / length, 0.0), 1.0)
        return samples[0][2] + (samples[-1][2] - samples[0][2]) * t - sag(item, t)

    def at(s, w, y):
        x, z, ax, az = frame(min(max(s, 0.0), length))
        return x - az * w, y, z + ax * w
    count = len(samples) - 1
    gaps = {side: [(length * k / count, length * (k + 1) / count) for k in record.get('open', {}).get(side, ())]
            for side in (-1, 1)}
    style, paint = item['style'], PAINTS[item.get('paint', 'rust')]
    if style == 'truss':
        yield from _truss(at, deck, length, half, frame, height_at, gaps, paint, item.get('piers'))
    elif style == 'planks':
        for side in (-1, 1) if item.get('rails', True) else ():
            yield from _railing(at, deck, length, side * (half - 0.05), WOOD, False, gaps[side])
    elif style == 'sluice':
        yield from _sluice(at, deck, length, half, height_at, gaps)
    else:
        yield from _ropes(at, deck, length, half, height_at, gaps, paint)


def _truss(at, deck, length, half, frame, height_at, gaps, paint, piers):
    panels = max(2, round(length / PANEL_M))
    for side in (-1, 1):
        w = side * (half - 0.15)
        yield from _railing(at, deck, length, side * (half - 0.03), paint, True, gaps[side])
        for k in range(panels):
            a, b = length * k / panels, length * (k + 1) / panels
            top = lambda s: deck(s) - 0.3
            low = lambda s: deck(s) - 0.3 - GIRDER_M
            yield from _bar(paint, at(a, w, low(a)), at(b, w, low(b)), 0.14)
            yield from _bar(paint, at(a, w, top(a)), at(b, w, top(b)), 0.14)
            yield from _bar(paint, at(a, w, low(a) if k % 2 else top(a)), at(b, w, top(b) if k % 2 else low(b)), 0.09)
    count = max(1, round(length / PIER_STEP_M) - 1) if piers is None else piers
    for k in range(1, count + 1):
        s = length * k / (count + 1)
        x, z, ax, az = frame(s)
        y1, y0 = deck(s) - 0.3 - GIRDER_M, height_at(x, z) - 1.0
        if y1 - y0 < 1.2:
            continue
        # A pier as wide as the deck on top and half as wide in the ground.
        ring = lambda y, w, r: [at(s - r, -w, y), at(s + r, -w, y), at(s + r, w, y), at(s - r, w, y)]
        neck = y1 - min(1.0, (y1 - y0) / 3)
        for low, top in ((ring(y0, half * 0.6, 0.35), ring(neck, half * 0.6, 0.35)),
                         (ring(neck, half * 0.6, 0.35), ring(y1, half * 1.05, 0.45))):
            for i in range(4):
                j = (i + 1) % 4
                yield from _sheet(CONCRETE, low[i], low[j], top[j], top[i])


def _ropes(at, deck, length, half, height_at, gaps, paint):
    tall = 1.5
    for side in (-1, 1):
        for end, way in ((0.6, 1), (length - 0.6, -1)):
            while _open(end, gaps[side]) and 0 < end < length:          # a frame stands where the ropes begin
                end += way * 0.1
            w = side * (half + 0.12)
            x, _, z = at(end, w, 0)
            yield from _bar(paint, (x, height_at(x, z) - 0.8, z), at(end, w, deck(end) + tall), 0.16)
    for side in (-1, 1):
        # The rope hangs from the frames down to the height of a hand, and carries the planks.
        count, w = max(6, round(length / 1.2)), side * (half + 0.02)
        hand = lambda s: deck(s) + 0.9 + (tall - 0.9) * min(1.0, abs(2 * s / length - 1)) ** 4
        for k in range(count):
            a, b = 0.6 + (length - 1.2) * k / count, 0.6 + (length - 1.2) * (k + 1) / count
            if _open((a + b) / 2, gaps[side]):
                continue
            yield from _bar(STEEL, at(a, w, hand(a)), at(b, w, hand(b)), 0.05)
            yield from _sheet(STEEL, at(b - 0.012, w, deck(b)), at(b + 0.012, w, deck(b)),
                              at(b + 0.012, w, hand(b)), at(b - 0.012, w, hand(b)))


def _block(material, at, s0, s1, w0, w1, y0, y1):
    ring = [(s0, w0), (s1, w0), (s1, w1), (s0, w1)]
    for (a, b), (c, d) in zip(ring, ring[1:] + ring[:1]):
        yield from _sheet(material, at(a, b, y0), at(c, d, y0), at(c, d, y1), at(a, b, y1))
    yield from _sheet(material, *[at(a, b, y1) for a, b in ring])


def _sluice(at, deck, length, half, height_at, gaps):
    yield from _railing(at, deck, length, half - 0.05, STEEL, False, gaps[1])
    yield from _railing(at, deck, length, -half + 0.05, STEEL, False, gaps[-1])
    for k in range(1, SLUICE_PIERS + 1):
        s = length * k / (SLUICE_PIERS + 1)
        x, _, z = at(s, -half - 1.0, 0)
        foot, y = height_at(x, z) - 1.0, deck(s)
        # A head in two steps, and the wall of the pier that carries the deck.
        yield from _block(CONCRETE, at, s - 0.45, s + 0.45, -half - 1.9, -half - 0.05, foot, y + 1.4)
        yield from _block(CONCRETE, at, s - 0.45, s + 0.45, -half - 1.3, -half - 0.05, y + 1.4, y + 2.1)
        yield from _block(CONCRETE, at, s - 0.3, s + 0.3, -half, half, foot, y - 0.12)


def deck_material(record):
    return DECKS.get(record['style'], DECK)


def triangles_of_deck(record):
    """Underside of the planks, closed for whoever looks up from the bank."""
    half = record['half_w']
    for a, b in zip(record['samples'], record['samples'][1:]):
        p = [(q[0] + q[3] * side * half, q[2] - 0.12, q[1] + q[4] * side * half)
             for q, side in ((a, 1), (a, -1), (b, -1), (b, 1))]
        yield WOOD, (p[0], p[2], p[1])
        yield WOOD, (p[0], p[3], p[2])
