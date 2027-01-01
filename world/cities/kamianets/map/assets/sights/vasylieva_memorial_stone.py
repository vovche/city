"""Dark flat stones in pale mortar, whitewashed boulders and square turned bodies for the memorial at Vasylieva 15."""
import math
import random

from sight_kit import UP, Frame, shade

STONES = tuple(f'plaster_worn__{c}' for c in ('58524f', '4a4544', '645d5a', '413d3c', '6e6764'))
MORTAR, FAR = 'plaster_worn__837d74', 'plaster_worn__524c4a'
LIMED, SHADY = 'plaster_worn__e9e7e1', 'plaster_worn__d6d4ce'


def cut(ring, way, shift, gap):
    """The part of a convex ring where the distance along `way` is over `shift`."""
    far = lambda p: p[0] * way[0] + p[1] * way[1] - shift - gap / 2
    out = []
    for p, q in zip(ring, ring[1:] + ring[:1]):
        a, b = far(p), far(q)
        if a >= 0:
            out.append(p)
        if a * b < 0:
            t = a / (a - b)
            out.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
    return out


def broken(ring, size, dice, gap=.022):
    """A convex sheet broken at random into angular stones of about `size` metres."""
    a, b = max(((p, q) for p in ring for q in ring), key=lambda e: math.dist(*e))
    long = math.dist(a, b)
    if long < size * dice.uniform(1.0, 1.75):
        return [ring]
    turn = math.atan2(b[1] - a[1], b[0] - a[0]) + dice.uniform(-.55, .55)
    way = math.cos(turn), math.sin(turn)
    middle = [(p + q) / 2 for p, q in zip(a, b)]
    shift = middle[0] * way[0] + middle[1] * way[1] + dice.uniform(-.14, .14) * long
    halves = cut(ring, way, shift, gap), cut(ring, (-way[0], -way[1]), -shift, gap)
    return [s for half in halves if len(half) > 2 for s in broken(half, size, dice, gap)]


def flags(m, put, out, ring, size, seed, lift=.02):
    """Stones over the convex (u, v) ring; `put` turns it into points `lift` metres proud of the mortar. Stones at the
    rim of the ring are closed there down to the mortar."""
    dice = random.Random(seed)
    n = math.dist((0, 0, 0), out)
    sides = list(zip(ring, ring[1:] + ring[:1]))
    for stone in broken(ring, size, dice):
        mat = dice.choice(STONES)
        m.face(mat, [put(*p) for p in stone], out)
        middle = put(*(sum(p[k] for p in stone) / len(stone) for k in (0, 1)))
        for p, q in zip(stone, stone[1:] + stone[:1]):
            if any(off(p, *s) < .001 and off(q, *s) < .001 for s in sides) and math.dist(p, q) > .03:
                a, b = put(*p), put(*q)
                c, d = (tuple(v - w / n * lift for v, w in zip(e, out)) for e in (b, a))
                m.face(mat, [a, b, c, d], tuple((v + w) / 2 - u for v, w, u in zip(a, b, middle)))


def off(p, a, b):
    """Distance of a point from the line through a and b."""
    return abs((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / math.dist(a, b)


def round_about(f, s0, s1, o0, o1):
    """The four sides of a block as walls seen from outside: front, right, back, left."""
    c = f.at(s0, o1), f.at(s1, o1), f.at(s1, o0), f.at(s0, o0)
    return [Frame(c[k], c[(k + 1) % 4]) for k in range(4)]


def block(m, f, s0, s1, o0, o1, y0, y1, seed, size=.36, ground=None):
    """A block faced with split stones; `ground`: height under which no stones are laid."""
    f.block(m, MORTAR if m.full else FAR, s0, s1, y0, y1, o0, o1)
    if not m.full:
        return
    low = max(y0, ground if ground is not None else y0)
    for k, w in enumerate(round_about(f, s0, s1, o0, o1)):
        h = w.length / 2
        flags(m, lambda s, y, w=w: w.p(s, y, .02), w.out, [(-h, low), (h, low), (h, y1 - .012), (-h, y1 - .012)], size,
              seed * 10 + k)
    flags(m, lambda s, o: f.p(s, y1 + .02, o), UP, [(s0, o0), (s1, o0), (s1, o1), (s0, o1)],
          size * 1.15, seed * 10 + 4)


def body(m, mat, f, s, o, rows):
    """A square body: rows of (half width, half depth, height) from its foot up, closed on top."""
    at = lambda r: [f.p(s + a * r[0], r[2], o + b * r[1]) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for low, high in zip(rows, rows[1:]):
        p, q = at(low), at(high)
        for k, (n, sign) in enumerate(((f.n, 1), (f.d, 1), (f.n, -1), (f.d, -1))):
            j = (k + 1) % 4
            tilt = (low[0] - high[0]) / max(high[2] - low[2], .01)
            m.face(mat, [p[k], p[j], q[j], q[k]], (n[0] * sign, tilt, n[1] * sign))
    m.face(mat, at(rows[-1]), UP)


def boulder(m, mat, c, along, up, out, size, turn):
    """A whitewashed fieldstone: a squat dome on a slope, uneven and softly shaded. `along`, `up`, `out`: its axes."""
    half, tall, deep = size
    rings = []
    for share, lift in ((1, 0), (.9, .66), (.55, 1)):
        ring = []
        for k in range(7):
            a = turn + 2 * math.pi * k / 7
            r = share * (.9 + .16 * math.sin(3 * a + turn * 5))
            u, v, w = half * r * math.cos(a), tall * r * math.sin(a), deep * lift
            ring.append(([c[i] + along[i] * u + up[i] * v + out[i] * w for i in range(3)],
                         norm([along[i] * math.cos(a) * share + up[i] * math.sin(a) * share + out[i] * (.25 + lift)
                               for i in range(3)])))
        rings.append(ring)
    for low, high in zip(rings, rings[1:]):
        for k in range(7):
            four = low[k], low[(k + 1) % 7], high[(k + 1) % 7], high[k]
            m.face(mat, [tuple(p) for p, _ in four], four[0][1], normals=[n for _, n in four])
    m.face(mat, [tuple(p) for p, _ in rings[-1]], out, normals=[n for _, n in rings[-1]])


def norm(v):
    n = math.sqrt(sum(k * k for k in v))
    return tuple(k / n for k in v)


def pile(m, f, s, o, y, foot, top, high, ramp):
    """A heap of limed boulders with sloping sides, from `foot` to `top` (half width, half depth). On its right side a
    paved slope, `ramp` metres wide, runs down between two rows of them (photograph 02)."""
    body(m, SHADY, f, s, o, [(*foot, y), (*top, y + high)])
    walls = round_about(f, s - foot[0], s + foot[0], o - foot[1], o + foot[1])
    for k, w in enumerate(walls):
        wide0, wide1 = (foot[k % 2], top[k % 2])
        back = foot[1 - k % 2] - top[1 - k % 2]
        slope = norm((-w.n[0] * back, high, -w.n[1] * back))
        out = norm((w.n[0] * high, back, w.n[1] * high))
        point = lambda u, t, lift=0.0, w=w, b=back, n=out: tuple(
            p + n[i] * lift for i, p in enumerate(w.p(u, y + high * t, -b * t)))
        if k == 1:
            half = ramp / 2
            quad = [(-half, .0), (half, .0), (half * .8, 1), (-half * .8, 1)]
            m.face(MORTAR if m.full else FAR, [point(*p, .02) for p in quad], out)
            if m.full:
                flags(m, lambda u, t, g=point: g(u, t / high, .035), out, [(u, t * high) for u, t in quad], .3, 77)
        if not m.full:
            continue
        rows = 4
        for r in range(rows):
            t = (r + .5) / rows
            wide = wide0 + (wide1 - wide0) * t
            count = max(3, round(2 * wide / .33))
            for q in range(count):
                u = wide * (2 * q / (count - 1) - 1) + .04 * math.sin(7 * r + 3 * q + k)
                if k == 1 and abs(u) < ramp / 2 + .2:
                    continue
                size = (wide / count * 1.62, high / rows * .9, .07 + .015 * math.sin(5 * q + 2 * r + k))
                boulder(m, LIMED if (q + r) % 3 else shade(LIMED, .96), point(u, t), (w.d[0], 0, w.d[1]),
                        slope, out, size,
                        q * 1.3 + r * 2.1 + k)
        if k == 1:
            for side in (-1, 1):
                for r in range(5):
                    t = (r + .5) / 5
                    boulder(m, LIMED, point(side * (ramp / 2 + .1), t), (w.d[0], 0, w.d[1]), slope, out,
                            (.15, high / 5 * .74, .16), r + side)
