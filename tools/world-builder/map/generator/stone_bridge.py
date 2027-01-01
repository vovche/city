"""A viaduct of solid masonry: the Castle bridge of Kamianets, a wall across the neck of the canyon.

Both faces lean in towards the top. The entry of site.json says what a photograph shows of it:

    "arch": {"at": [x, z], "widthM": 5, "heightM": 7}     the one passage through its foot
    "buttresses": [{"at": [x, z], "widthM": 3, "share": 0.6, "outM": 2.4}]   on the side of `at`
    "pipe": [x, z]                                        the drain down its face
"""
import math

import shapely

STEP_M = 2.0
ARCH_STEPS = 12
LEAN = 0.075           # metres in per metre up
STONE, WOOD = 'far_stone_rubble__989284', 'far_wood_raw__6b5c49'


def _quad(material, a, b, c, d, out):
    n = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]),
         (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]),
         (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])]
    if sum(p * q for p, q in zip(n, out)) < 0:
        a, b, c, d = d, c, b, a
    yield material, (a, b, c)
    yield material, (a, c, d)


def structure(record, frame, deck, height_at):
    item, line, length = record['item'], record['ext_line'], record['span']
    crest = record['half_w'] - 0.75                  # the deck overhangs the wall on wooden brackets
    arch = item.get('arch')
    middle = line.project(shapely.Point(arch['at'])) if arch else -1e9
    wide = arch['widthM'] / 2 if arch else 0.0
    stations = {round(length * k / math.ceil(length / STEP_M), 3) for k in range(math.ceil(length / STEP_M) + 1)}
    stations = {s for s in stations if abs(s - middle) > wide + 0.2}
    stations |= {round(middle - wide * math.cos(math.pi * k / ARCH_STEPS), 3) for k in range(ARCH_STEPS + 1)} if arch else set()
    stations = sorted(stations)

    def across(s, w, y):
        x, z, ax, az = frame(s)
        return x - az * w, y, z + ax * w

    def ground(s, side):
        x, z, ax, az = frame(s)
        return min(height_at(x - az * w * side, z + ax * w * side) for w in (0, crest, crest + 2.5)) - 1.0

    def width(s, y):
        return crest + (deck(s) - y) * LEAN
    floor = min(ground(middle, side) for side in (-1, 1)) + 1.0 if arch else 0.0

    def vault(s):
        """Underside of the masonry at s: the arch over the passage, else nothing."""
        u = min(1.0, abs(s - middle) / wide) if arch else 1.0
        if abs(s - middle) > wide + 0.01:                  # stations are rounded
            return None
        return floor + arch['heightM'] - wide + wide * math.sqrt(1 - u * u)
    for a, b in zip(stations, stations[1:]):
        inside = arch and abs((a + b) / 2 - middle) < wide
        for side in (-1, 1):
            low = [vault(s) if inside else ground(s, side) for s in (a, b)]
            top = [deck(s) for s in (a, b)]
            x, z, ax, az = frame((a + b) / 2)
            out = (-az * side, LEAN, ax * side)
            # Three courses of panels, so that light and stains do not run over the whole height at once.
            for t0, t1 in ((0, 0.34), (0.34, 0.67), (0.67, 1)):
                ys = [[low[k] + (top[k] - low[k]) * t for t in (t0, t1)] for k in (0, 1)]
                p = [across(s, width(s, ys[k][j]) * side, ys[k][j]) for k, s in enumerate((a, b)) for j in (0, 1)]
                yield from _quad(STONE, p[0], p[2], p[3], p[1], out)
        if inside:
            va, vb = vault(a), vault(b)
            sag = 1 if (a + b) / 2 < middle else -1
            x, z, ax, az = frame(middle)
            yield from _quad(STONE, across(a, -width(a, va), va), across(b, -width(b, vb), vb),
                             across(b, width(b, vb), vb), across(a, width(a, va), va), (ax * sag * 0.5, -1, az * sag * 0.5))
    if arch:
        for s, way in ((middle - wide, 1), (middle + wide, -1)):
            x, z, ax, az = frame(middle)
            y0, y1 = floor - 1.5, vault(s)
            yield from _quad(STONE, across(s, -width(s, y0), y0), across(s, width(s, y0), y0),
                             across(s, width(s, y1), y1), across(s, -width(s, y1), y1), (ax * way, 0, az * way))
    yield from _brackets(record, across, deck)
    for one in item.get('buttresses', ()):
        yield from _buttress(one, line, across, deck, ground, width, frame)
    if 'pipe' in item:
        s, side = _place(line, item['pipe'], frame)
        for y0, y1 in ((ground(s, side), deck(s) - 0.3),):
            for u in (-1, 1):
                p = [across(s + u * 0.22 * k, (width(s, y) + 0.05 + 0.3 * (1 - k)) * side, y)
                     for y in (y0, y1) for k in (1, 0)]
                x, z, ax, az = frame(s)
                yield from _quad('far_plaster_worn__a8a498', p[0], p[1], p[3], p[2],
                                 (ax * u - az * side, 0, az * u + ax * side))


def _place(line, at, frame):
    """Station of a point beside the bridge and its side."""
    s = line.project(shapely.Point(at))
    x, z, ax, az = frame(s)
    return s, 1 if (at[0] - x) * -az + (at[1] - z) * ax > 0 else -1


def _brackets(record, across, deck):
    length, half = record['span'], record['half_w']
    count = int(length / 2.4)
    for k in range(1, count):
        s = length * k / count
        for side in (-1, 1):
            y1 = deck(s) + 0.02
            y0, w0, w1 = y1 - 0.34, (half - 0.85) * side, (half - 0.05) * side
            a, b = s - 0.14, s + 0.14
            p, q = across(s, w0, y0), across(s, w1, y0)
            out = (q[0] - p[0], 0, q[2] - p[2])
            yield from _quad(WOOD, across(a, w1, y0), across(b, w1, y0), across(b, w1, y1), across(a, w1, y1), out)
            yield from _quad(WOOD, across(a, w0, y0), across(b, w0, y0), across(b, w1, y0), across(a, w1, y0), (0, -1, 0))
            for e, way in ((a, -1), (b, 1)):
                m, n = across(s, w0, y0), across(s + way, w0, y0)
                yield from _quad(WOOD, across(e, w0, y0), across(e, w1, y0), across(e, w1, y1), across(e, w0, y1),
                                 (n[0] - m[0], 0, n[2] - m[2]))


def _buttress(one, line, across, deck, ground, width, frame):
    """A prop with a sloping back: thick at its foot, nothing where it dies into the wall."""
    s, side = _place(line, one['at'], frame)
    half, out = one['widthM'] / 2, one.get('outM', 2.0)
    foot = min(ground(s - half, side), ground(s, side), ground(s + half, side))
    top = foot + (deck(s) - foot) * one['share']
    head = one.get('headM', 0.0)                     # how far it still stands out at its top
    x, z, ax, az = frame(s)
    face = lambda e, y, k: across(e, (width(s, y) + (out + (head - out) * k)) * side, y)
    wall = lambda e, y: across(e, (width(s, y) - 0.4) * side, y)
    a, b = s - half, s + half
    yield from _quad(STONE, face(a, foot, 0), face(b, foot, 0), face(b, top, 1), face(a, top, 1), (-az * side, 0.2, ax * side))
    for e, way in ((a, -1), (b, 1)):
        yield from _quad(STONE, wall(e, foot), face(e, foot, 0), face(e, top, 1), wall(e, top), (ax * way, 0, az * way))
    if head:
        yield from _quad(STONE, wall(a, top), wall(b, top), face(b, top, 1), face(a, top, 1), (0, 1, 0))
