"""The octagonal dome over the veranda of Lesi Ukrainky 38, measured on photographs a-lesi-38/00 (2020) and 03 (2014)."""
import math

from castle_parts import annulus, ring
from sight_kit import DOWN, shade

FRESH, GOLD, WORN = 'metal_painted__877b2a', 'metal_painted__6f6524', 'metal_painted__665226'
RUST, DRUM = 'metal_painted__663a2a', 'metal_painted__666b4e'
ONION = [(1.3, 5.95), (1.37, 6.08), (1.42, 6.28), (1.41, 6.45), (1.36, 6.64), (1.29, 6.8), (1.19, 6.95), (1.05, 7.09),
         (.86, 7.21), (.6, 7.31), (.3, 7.38)]
SKIRT = [(1.8, 5.27), (1.71, 5.32), (1.62, 5.37), (1.45, 5.52), (1.33, 5.72)]


def dome(m, c, y, turn):
    """Eight sides: a green drum under a flared skirt, two mouldings, the onion, rust in patches, a gilded bouquet."""
    tier = lambda mat, *rows: ring(m, mat, c, [(r, y + h) for r, h in rows], 8, turn=turn, smooth=False)
    tier(DRUM, (1.63, 4.6), (1.63, 5.22))
    annulus(m, shade(DRUM, .7), c, 1.6, 1.8, y + 5.22, 8, DOWN, turn)
    tier(WORN, (1.8, 5.22), (1.8, 5.27))
    if m.full:
        coat(m, c, y, turn, SKIRT, on_skirt)
        for r, h in ((1.39, 5.72), (1.32, 5.82), (1.4, 5.92)):
            annulus(m, WORN, c, 1.25, r, y + h, 8, DOWN, turn)
            tier(GOLD, (r, h), (r + .015, h + .05), (r - .08, h + .1))
    if m.full:
        coat(m, c, y, turn, ONION, on_onion)
    else:
        tier(WORN, (1.8, 5.27), (1.62, 5.37))
        tier(GOLD, (1.62, 5.37), (1.45, 5.52), (1.33, 5.72))
        tier(GOLD, (1.3, 5.72), (1.42, 6.28), (1.36, 6.68))
        tier(RUST, (1.36, 6.68), (1.12, 7.05), (.3, 7.38))
    tier(GOLD, (.34, 7.34), (.34, 7.46), (.2, 7.54), (.14, 7.58))
    tier(GOLD, (.14, 7.58), (.14, 7.68), (.2, 7.74), (.2, 7.8), (.02, 7.82))
    if not m.full:
        tier(GOLD, (.1, 7.8), (.13, 8.05), (.02, 8.3))
        return
    for k in range(8):                                      # tin ridges on the edges of the onion
        a = turn + k * math.pi / 4
        for (r0, h0), (r1, h1) in zip(ONION[1:], ONION[2:]):
            m.beam(WORN, (c[0] + r0 * math.cos(a), y + h0, c[1] + r0 * math.sin(a)),
                   (c[0] + r1 * math.cos(a), y + h1, c[1] + r1 * math.sin(a)), .025)
    finial(m, c, y + 7.8)


def rusty(a, h, base):
    """How far the rust has gone at `a` sides round the dome and the height h: over 0 the gilding is worn, over .16 gone."""
    turn = 2 * math.pi * a / 8
    grain = math.sin(43.7 * (round(8 * a) % 64) + 91.3 * h)
    return (base + .17 * math.sin(3 * turn + 1.1) + .13 * math.sin(7 * turn - 6 * h) + .1 * math.sin(13 * turn + 17 * h)
            + .17 * grain)


def on_onion(a, h):
    """Red-brown patches on the shoulders, thinning out downwards and round the neck."""
    return rusty(a, h, min(.36, (h - 6.7) * 2) - max(0, h - 7.22) * 1.6)


def on_skirt(a, h):
    """A rusty band along the lower third."""
    return rusty(a, h, max(-.5, (5.43 - h) * 2.6))


def part(tri, low, high):
    """What lies between two levels of the rust in a triangle of (point, rust)."""
    for level, sign in ((low, 1), (high, -1)):
        out = []
        for (p, a), (q, b) in zip(tri, tri[1:] + tri[:1]):
            u, v = (a - level) * sign, (b - level) * sign
            if u >= 0:
                out.append((p, a))
            if u * v < 0:
                t = u / (u - v)
                out.append((tuple(i + (j - i) * t for i, j in zip(p, q)), level))
        tri = out
    return [p for p, _ in tri]


def coat(m, c, y, turn, profile, rust, cols=6):
    """Eight curved sides painted by the state of the gilding: fresh, dull, worn, rust in patches of any outline."""
    corner = lambda k: (math.cos(turn + k * math.pi / 4), math.sin(turn + k * math.pi / 4))
    for k in range(8):
        a, b = corner(k), corner(k + 1)

        def at(i, j):
            (r, h), t = profile[i], j / cols
            return ((c[0] + r * (a[0] + (b[0] - a[0]) * t), y + h, c[1] + r * (a[1] + (b[1] - a[1]) * t)), rust(k + t, h))
        for i, ((r0, h0), (r1, h1)) in enumerate(zip(profile, profile[1:])):
            out = (a[0] + b[0], 2 * (r0 - r1) / (h1 - h0), a[1] + b[1])
            for j in range(cols):
                p, q, r, s = at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)
                for tri in ((p, q, r), (p, r, s)) if (i + j) % 2 else ((p, q, s), (q, r, s)):
                    for mat, low, high in ((FRESH, -9, -.3), (GOLD, -.3, 0), (WORN, 0, .16), (RUST, .16, 9)):
                        piece = part(list(tri), low, high)
                        if len(piece) > 2:
                            m.face(mat, piece, out)


def finial(m, c, y):
    """A bunch of gilded leaves with two thin sprays bent outwards."""
    gold = shade(FRESH, 1.15)
    for k in range(12):
        a, up = k * 2.4, .03 + .032 * k
        d, w = (math.cos(a), math.sin(a)), .045
        r = .09 if k < 9 else .04
        pts = [(c[0], y + up, c[1]),
               (c[0] + d[0] * r - d[1] * w, y + up + .08, c[1] + d[1] * r + d[0] * w),
               (c[0] + d[0] * r * 1.5, y + up + .19, c[1] + d[1] * r * 1.5),
               (c[0] + d[0] * r + d[1] * w, y + up + .08, c[1] + d[1] * r - d[0] * w)]
        for sign in (1, -1):
            m.face(gold, pts, (d[0] * sign, .3 * sign, d[1] * sign))
    m.beam(gold, (c[0], y, c[1]), (c[0], y + .52, c[1]), .03)
    for k in (-1, 1):
        pts = [(0, .28), (.1, .36), (.19, .36), (.24, .3)]
        for (a, h), (b, i) in zip(pts, pts[1:]):
            m.beam(gold, (c[0], y + h, c[1] + k * a), (c[0], y + i, c[1] + k * b), .02)
