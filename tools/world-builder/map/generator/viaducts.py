"""High bridges: decks that run from rim to rim over a canyon, on the ways a city names.

A deck is straight between the ground at its two ends. Lengths and places come from the map;
piers, girders and arches are drawn by the `style` of the entry, not measured.
"""
import math

from shapely.geometry import LineString, Point

import bridge_deck
import city_site
import foot_bridges
import stone_bridge
import walkways

ITEMS = {way: item for item in city_site.BRIDGES for way in item['wayIds']}
WAYS = set(ITEMS)
STEP_M = 2.5
DECK_M = 0.55
FRAME_DEPTH_M, FRAME_DEEP_M, LEG_SLOPE = 3.2, 4.8, 1.15     # of the style `frame`
# Field stone of the town: the scan and its stains follow the map (`far_`, look-rules.ts of the game).
STONE = 'far_stone_rubble__989284'
COLORS = {'cliff_block': [0.27, 0.25, 0.205], STONE: [0.314, 0.287, 0.231], 'metal_rail_paint': [0.10, 0.14, 0.12],
          'far_wood_raw__6b5c49': [0.147, 0.107, 0.067], 'far_plaster_worn__a8a498': [0.392, 0.371, 0.314]}
if any(item['style'] in (*foot_bridges.STYLES, 'frame') for item in city_site.BRIDGES):
    COLORS.update(foot_bridges.COLORS)


def known_ends(roads):
    """{(x, z): height} of the landings that site.json gives."""
    return {walkways.node(road['pts'][k]): ITEMS[road['id']]['endsM'][k] for road in roads if 'endsM' in ITEMS[road['id']] for k in (0, -1)}


def carriageways(ref):
    """`carriageways` of drive.json: half the room between the curbs by contract id, so that cars stay off them."""
    return {ref(way): item['carriageM'] / 2 for way, item in ITEMS.items() if 'carriageM' in item}


def records(roads, height_at, lift_of, materials, walks=()):
    """Bridge records of stages/20_bridges.py for the roads on viaducts."""
    out = []
    for road in roads:
        item = ITEMS[road['id']]
        drivable = 'carriageM' in item
        line = LineString(road['pts'])
        lift = lift_of(road['kind'], materials.get(road['kind'], 'road_minor'))
        ends = [height_at(*road['pts'][k]) + lift for k in (0, -1)]
        if item['style'] in foot_bridges.STYLES:         # level with the paths that lead to it
            ends = [max(y, walkways.height_at(walks, road['pts'][k]) or y) for y, k in zip(ends, (0, -1))]
        ends = item.get('endsM', ends)           # a landing built up over the ground
        count = max(2, math.ceil(line.length / STEP_M))
        samples = []
        for k in range(count + 1):
            s = line.length * k / count
            p = line.interpolate(s)
            a, b = line.interpolate(max(0, s - 0.5)), line.interpolate(min(line.length, s + 0.5))
            tx, tz = b.x - a.x, b.y - a.y
            norm = math.hypot(tx, tz) or 1.0
            samples.append((p.x, p.y, ends[0] + (ends[1] - ends[0]) * k / count - foot_bridges.sag(item, k / count),
                            -tz / norm, tx / norm, abs(s - line.length / 2)))
        carriage = item['carriageM'] / 2 if drivable else 0.0
        walk = item.get('pavementM', bridge_deck.PAVEMENT_W_M)
        half = bridge_deck.outer_half(carriage, walk) if drivable else item.get('widthM', 2.4) / 2
        middle = samples[count // 2]
        out.append({
            'viaduct': True, 'style': item['style'], 'item': item, 'samples': samples,
            'width': half * 2, 'half_w': half, 'span': line.length, 'carriage': carriage, 'walk': walk,
            'drivable': drivable, 'body': None, 'hydro': height_at(middle[0], middle[1]),
            'deck': max(ends), 'lift': lift, 'kind': road['kind'], 'rec': road,
            'center': middle[:2], 'ext_line': line, 's_center': line.length / 2,
            'corridor': line.buffer(half + 0.9, cap_style=2, join_style=2),
        })
    return out


def rail_gap(record, i, side):
    """Whether site.json leaves the piece `i` without a railing, `railGaps`: [[side, from, to], …] in metres."""
    count = len(record['samples']) - 1
    middle = record['span'] * (i + 0.5) / count
    return any(side == way and a <= middle <= b for way, a, b in record.get('item', {}).get('railGaps', ()))


def box(material, frame, a0, a1, w0, w1, y0, y1, taper=0.0):
    """A block along (a) and across (w) the bridge; the foot is wider by `taper`."""
    x, z, ax, az = frame
    wx, wz = -az, ax
    at = lambda a, w, y: (x + ax * a + wx * w, y, z + az * a + wz * w)
    t = taper
    low = [at(a0 - t, w0 - t, y0), at(a1 + t, w0 - t, y0), at(a1 + t, w1 + t, y0), at(a0 - t, w1 + t, y0)]
    top = [at(a0, w0, y1), at(a1, w0, y1), at(a1, w1, y1), at(a0, w1, y1)]
    for i in range(4):
        j = (i + 1) % 4
        yield material, (low[i], top[j], low[j])
        yield material, (low[i], top[i], top[j])
    yield material, (top[0], top[2], top[1])
    yield material, (top[0], top[3], top[2])


def structure(record, height_at):
    """(material, triangle) of everything under the deck."""
    line, length = record['ext_line'], record['span']
    samples, half = record['samples'], record['half_w']

    def frame(s):
        a, b = line.interpolate(max(0, s - 1)), line.interpolate(min(length, s + 1))
        norm = math.hypot(b.x - a.x, b.y - a.y) or 1.0
        p = line.interpolate(s)
        return p.x, p.y, (b.x - a.x) / norm, (b.y - a.y) / norm

    if record['style'] in foot_bridges.STYLES:
        yield from foot_bridges.triangles_of_deck(record)
        yield from foot_bridges.structure(record, frame, height_at)
        return
    deck = lambda s: samples[0][2] + (samples[-1][2] - samples[0][2]) * s / length - DECK_M
    # Underside of the deck, closed for whoever looks up from the canyon.
    for a, b in zip(samples, samples[1:]):
        p = [(q[0] + q[3] * side * half, q[2] - DECK_M, q[1] + q[4] * side * half)
             for q, side in ((a, 1), (a, -1), (b, -1), (b, 1))]
        yield 'bridge_concrete', (p[0], p[2], p[1])
        yield 'bridge_concrete', (p[0], p[3], p[2])
    yield from {'steel': _steel, 'stone': stone_bridge.structure, 'frame': _frame}.get(record['style'], _beam)(
        record, frame, deck, height_at)


def _foot(frame, half, height_at):
    x, z, ax, az = frame
    return min(height_at(x - az * w, z + ax * w) for w in (-half, 0, half)) - 1.0


def _steel(record, frame, deck, height_at):
    """Lattice girders on masonry piers; the approaches beyond the spans are walled, except over the
    streets of `passages`: [{"at": [x, z], "widthM": clear width along the bridge}]."""
    item, length, half = record['item'], record['span'], record['half_w']
    spans, span = item['spans'], item['spanM']
    first = (length - spans * span) / 2
    girder, reach = 2.3, half - 1.2
    for k in range(spans + 1):
        s = first + k * span
        at = frame(s)
        top = deck(s) - girder
        foot = _foot(at, half, height_at)
        if top - foot > 1.0:
            yield from box('cliff_block', at, -1.3, 1.3, -reach - 0.6, reach + 0.6, foot, top, (top - foot) * 0.035)
            yield from box('bridge_concrete', at, -1.7, 1.7, -reach - 1.0, reach + 1.0, top - 0.5, top)
    for s0, s1 in _walls(((0.0, first), (length - first, length)), record):
        pieces = max(1, math.ceil((s1 - s0) / 5))
        for k in range(pieces):
            a, b = s0 + (s1 - s0) * k / pieces, s0 + (s1 - s0) * (k + 1) / pieces
            middle = (a + b) / 2
            at = frame(middle)
            foot = min(_foot(frame(s), half, height_at) for s in (a, middle, b))
            yield from box('cliff_block', at, a - middle, b - middle, -half, half, foot, deck(middle))
    panel = span / 8
    for side in (-1, 1):
        for k in range(spans * 8):
            s = first + (k + 0.5) * panel
            at, top = frame(s), deck(s)
            w0, w1 = side * reach - 0.14, side * reach + 0.14
            for y in (top - 0.3, top - girder):
                yield from box('metal_rail_paint', at, -panel / 2, panel / 2, w0, w1, y, y + 0.3)
            yield from box('metal_rail_paint', at, -panel / 2 - 0.1, -panel / 2 + 0.1, w0, w1, top - girder, top)
            yield from _brace(at, panel, side * reach, top, girder, 1 if k % 2 else -1)


def _walls(stretches, record):
    """The stretches without their passages."""
    for passage in record['item'].get('passages', ()):
        middle, wide = record['ext_line'].project(Point(passage['at'])), passage['widthM'] / 2
        stretches = [part for a, b in stretches for part in ((a, min(b, middle - wide)), (max(a, middle + wide), b))
                     if part[1] - part[0] > 0.01]
    return stretches


def _frame(record, frame, deck, height_at):
    """Two girders on a rigid frame: slanted legs in the walls of the canyon, slim columns on its slopes.

    `legsM`: where the legs meet the girders, `columnsM`: the columns, metres from the first end. Known from a
    drawing; a guess: the depth of the girders, the slope and the thickness of the legs, the paint."""
    item, length, half = record['item'], record['span'], record['half_w']
    legs, paint = item['legsM'], foot_bridges.STEEL
    off, middle = half * 0.55, sum(legs) / 2
    knots = sorted({0.0, middle, length, *legs})
    depths = [FRAME_DEEP_M if s in legs else FRAME_DEPTH_M for s in knots]

    def depth(s):
        for a, b, p, q in zip(knots, knots[1:], depths, depths[1:]):
            if s <= b:
                return p + (q - p) * max(0.0, s - a) / (b - a)
        return depths[-1]

    def bar(s0, s1, low0, high0, low1, high1, w, r):
        """A beam between two stations with its own heights at each."""
        ends = []
        for s, low, high in ((s0, low0, high0), (s1, low1, high1)):
            x, z, ax, az = frame(s)
            ends.append([(x - az * (w + u), y, z + ax * (w + u)) for u, y in ((-r, low), (r, low), (r, high), (-r, high))])
        a, b = ends
        for i in range(4):
            j = (i + 1) % 4
            yield from foot_bridges._sheet(paint, a[i], a[j], b[j], b[i])
        for ring in ends:
            yield from foot_bridges._sheet(paint, *ring)

    count = math.ceil(length / 8)
    stations = sorted({length * k / count for k in range(count + 1)} | set(knots))
    for w in (-off, off):
        for a, b in zip(stations, stations[1:]):
            yield from bar(a, b, deck(a) - depth(a), deck(a), deck(b) - depth(b), deck(b), w, 0.45)
    for s in item['columnsM']:
        at, top = frame(s), deck(s) - depth(s)
        foot = _foot(at, half, height_at)
        if top - foot > 1.2:
            for w in (-off, off):
                yield from box(paint, at, -0.45, 0.45, w - 0.45, w + 0.45, foot, top)
            yield from box('bridge_concrete', at, -0.9, 0.9, -off - 1.2, off + 1.2, foot - 1, foot + 1.6)
    for s, way in zip(legs, (-1, 1)):
        top, run = deck(s) - depth(s), 0.0
        level = lambda run: min(height_at(x - az * w, z + ax * w) for x, z, ax, az in [frame(s + way * run)] for w in (-off, off))
        while top - run * LEG_SLOPE > level(run) and run < 60:
            run += 0.5
        foot = top - run * LEG_SLOPE
        for w in (-off, off):
            yield from bar(s - way * 2, s + way * (run + 1), top - 0.2, top + 1.2,
                           foot - LEG_SLOPE - 2.2, foot - LEG_SLOPE + 0.6, w, 0.8)
        yield from box('bridge_concrete', frame(s + way * (run + 0.5)), -2.2, 2.2, -off - 1.6, off + 1.6, foot - 4, foot + 1)


def _brace(at, panel, w, top, girder, way):
    x, z, ax, az = at
    p = lambda a, y, off: (x + ax * a - az * (w + off), y, z + az * a + ax * (w + off))
    a, b = -panel / 2 * way, panel / 2 * way
    for off, flip in ((0.08, False), (-0.08, True)):
        quad = [p(a, top - girder + 0.2, off), p(a, top - girder + 0.45, off), p(b, top - 0.2, off), p(b, top - 0.45, off)]
        for tri in ((quad[0], quad[1], quad[2]), (quad[0], quad[2], quad[3])):
            yield 'metal_rail_paint', tri
            yield 'metal_rail_paint', tri[::-1]


def _beam(record, frame, deck, height_at):
    """Beams on slim piers, a pier every dozen metres and none in the end spans."""
    length, half = record['span'], record['half_w']
    wide = record['drivable']
    count = int(length // (14 if wide else 12))
    for side in (-0.6, 0.6):
        pieces = max(1, math.ceil(length / 6))
        for k in range(pieces):
            s, r = length * (k + 0.5) / pieces, length / pieces / 2
            at = frame(s)
            yield from box('metal_rail_paint', at, -r, r, side * half - 0.12, side * half + 0.12, deck(s) - 0.45, deck(s))
    for k in range(1, count + 1):
        s = length * k / (count + 1)
        at = frame(s)
        top, foot = deck(s) - 0.4, _foot(at, half, height_at)
        if top - foot > 0.8:
            r = 0.5 if wide else 0.25
            yield from box('bridge_concrete', at, -r, r, -half * 0.75, half * 0.75, foot, top)
