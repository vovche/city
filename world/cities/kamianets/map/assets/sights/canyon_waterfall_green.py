"""What grows on the wall of canyon_waterfall.py: moss that follows the relief, grass on the ledges, hanging shrubs.

After park-main/05, 06, 07: soft moss lies on both ledges and runs down the wet rock beside the water in tongues; tufts of
grass hang from it; shrubs and creeper spill over the edge of the rock, thickest to the right of the fall.
The tones are lighter than on the photographs (moss 07: 4d6a39, 304e17), for the wall faces west and stands in the shade,
where the game leaves about a quarter of the light.
"""
import math

from canyon_waterfall_parts import BASE, FALL, NOTCH, SHELF, plan, turf_y, wall_x, wave
from castle_kit import unit
from swan_lake_parts import noise

DEEP, MID, FRESH, BRIGHT = 'plain__5d7a26', 'plain__7a9a30', 'plain__97b63c', 'plain__b4cd55'
WET_MOSS, WET_DARK = 'plain__6d7434', 'plain__545c2b'               # green-brown film on the soaked rock
HEART = 'plain__5a792a'                                             # shade inside a shrub
SOFT = (-.45, .89, 0)                                               # leaves of a heap share the light of the sky


def field(u, v, *seed):
    """Smooth 0..1 over a plane, about one hill per unit."""
    j = math.floor(v)
    t = v - j
    t = t * t * (3 - 2 * t)
    return wave(u, j, *seed) * (1 - t) + wave(u, j + 1, *seed) * t


def leaf(m, mat, root, tip, half, out, light=SOFT):
    """A pointed leaf, widest in the middle, seen from the side of `out`."""
    d = [q - p for p, q in zip(root, tip)]
    side = unit((d[1] * out[2] - d[2] * out[1], d[2] * out[0] - d[0] * out[2], d[0] * out[1] - d[1] * out[0]))
    middle = [p + .5 * v for p, v in zip(root, d)]
    a, b = (tuple(p + s * half * v for p, v in zip(middle, side)) for s in (-1, 1))
    pts = [a, tip, b, root]
    m.face(mat, pts, out, [(p[2] + p[0], -p[1]) for p in pts], [light] * 4)


def sprig(m, p, d, long, size, seed, mats, count=4, droop=.35):
    """A twig from p along d that sinks under its leaves; they stand on both sides of it and one at its end."""
    n = lambda *q: noise(seed, *q)
    side, light = unit((-d[2], .35 * (n(1) - .5), d[0])), unit((.55 * d[0], .75, .55 * d[2]))
    out = unit((d[0], .35 * d[1] - .1, d[2])) if abs(d[1]) < .9 else (-.6, d[1], 0)
    for k in range(count):
        t = (k + .6) / count
        root = [q + long * t * v for q, v in zip(p, d)]
        root[1] -= droop * long * t * t
        s, r = (0 if k == count - 1 else (-1, 1)[k % 2]), size * (.75 + .5 * n(k, 2))
        way = [.45 * d[i] + .9 * s * side[i] for i in range(3)]
        way[1] -= .25 + .75 * n(k, 3)
        way = unit(way)
        face = unit([out[i] + .7 * (n(k, 4 + i) - .5) for i in range(3)])
        tip = [q + r * v for q, v in zip(root, way)]
        leaf(m, mats[int(len(mats) * n(k, 8))], root, tip, r * (.27 + .1 * n(k, 7)), face, light)


def tuft(m, p, size, seed, blades):
    """Grass that rises from p or leans out and hangs."""
    for k in range(blades):
        n = lambda q: noise(seed, k, q)
        a, long = 2.7 * (n(1) - .5), size * (.55 + .6 * n(2))
        root = p[0] + .04 * n(3), p[1], p[2] + .5 * size * (n(4) - .5)
        fall = long * (1.5 * n(5) - .75)
        tip = root[0] - .62 * long * math.cos(a), root[1] - fall, root[2] + .62 * long * math.sin(a)
        w, a = .008 + .008 * n(7), 1.2 * (n(8) - .5)
        pts = [(root[0] + w * math.sin(a), root[1], root[2] - w), (root[0] - w * math.sin(a), root[1], root[2] + w), tip]
        m.face((FRESH, BRIGHT, BRIGHT, MID)[int(4 * n(6))], pts, (-1, .1, 0), [(q[2], -q[1]) for q in pts], [SOFT] * 3)


def cover(front, z, y):
    """How thick the moss is, below 0 for bare rock: on and under the ledges, in tongues down the wet rock, on small beds."""
    near, best = math.exp(-((z - FALL) / 5.5) ** 2), -1.0
    for ledge, share in ((SHELF, 1), (NOTCH, .8), (BASE, .75 * near)):
        up, tongue = y - ledge, wave(z / .62, ledge, 61) ** 1.5 * wave(z / 2.1, ledge, 62)
        if up < .6:
            hang = share * (.22 + 2.6 * tongue * (.35 + .65 * near))
            full = max(0, share * (.6 + .55 * near) + .7 * (field(z / 1.3, ledge, 63) - .5))
            best = max(best, full * (1 - max(up / .3, -up / max(hang, .05))))
    wet = field(z / .75 + .25 * y, y / 1.7, 64) + .3 * field(z / .3, y / .5, 65) - 1.12 + .42 * near
    step = front(z, y + .22) - front(z, y - .12)                  # a bed that stands out under this one
    small = .55 * field(z / .9, y / .6, 66) + .25 * near - .33 if .12 < step < 3 else -1
    calm = 1.4 * math.exp(-((z - FALL) / .55) ** 2) * (abs(y - SHELF) > .5) + max(0, y - NOTCH - .8) * .3
    return max(best, wet, small) - calm + .16 * (noise(round(9 * z), round(9 * y), 67) - .5)


def moss(m, front):
    """One soft sheet over the relief, drawn only where the moss grows; its edges sink into the rock."""
    cell = .22 if m.full else .55
    cols, rows = round(23.5 / cell), round(15.6 / cell)
    reach = (-.1, 0, .1) if m.full else (-.25, 0, .25)
    spots, grown = {}, {}
    for i in range(cols + 1):
        for j in range(rows + 1):
            z, y = -246.6 + cell * i, 18.0 + cell * j
            near = [front(z + dz, y + dy) for dz in reach for dy in reach]
            if max(near) > 331.9 or y > plan(z)[4] - .05:
                continue
            thick = cover(front, z, y)
            x = .8 * min(near) + .2 * sum(near) / 9
            swell = .03 + .15 * math.sqrt(min(thick, 1)) * (.55 + .9 * field(z / .33, y / .27, 68)) if thick > 0 else -.12
            spots[i, j], grown[i, j] = (x - swell, y, z), thick
    light = {}
    for (i, j), p in spots.items():
        at = lambda a, b: spots.get((a, b), p)
        (x0, _, z0), (x1, _, z1), (x2, y2, _), (x3, y3, _) = at(i - 1, j), at(i + 1, j), at(i, j - 1), at(i, j + 1)
        light[i, j] = unit((-1, .55 + min(1.6, (x3 - x2) / max(y3 - y2, .01)), (x1 - x0) / max(z1 - z0, .01) * .8))
    tones = WET_DARK, WET_MOSS, DEEP, MID, MID, FRESH, BRIGHT
    for i, j in spots:
        corners = (i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1)
        if any(c not in spots for c in corners):
            continue
        for tri in ((0, 1, 2), (0, 2, 3)) if (i + j) % 2 else ((0, 1, 3), (1, 2, 3)):
            keys = [corners[k] for k in tri]
            thick = sum(grown[k] for k in keys) / 3
            if max(grown[k] for k in keys) <= 0 or thick < -.12:
                continue
            pts = [spots[k] for k in keys]
            tone = 2.6 * field(pts[0][2] / .8, pts[0][1] / .8, 70) + 3.6 * thick + .9 * noise(i, j, tri[1], 69) - .15
            m.face(tones[min(max(int(tone), 0), 6)], pts, (-1, .5, 0), [(p[2], -p[1]) for p in pts], [light[k] for k in keys])
    if m.full:
        fringe(m, spots, grown)


def fringe(m, spots, grown):
    """Small leaves and grass out of the moss, most of it on the two ledges."""
    for (i, j), p in spots.items():
        n = lambda q: noise(i, j, q, 71)
        ledge = min(abs(p[1] - SHELF - .1), abs(p[1] - NOTCH - .1)) < .13
        if grown[i, j] > .25 and n(1) < (1 if ledge else .1) and abs(p[2] - FALL) > .3:
            tuft(m, (p[0] + .03, p[1] - .02, p[2]), .26 + .34 * n(2), 100 * i + j, 7 + int(6 * n(3)))
        elif grown[i, j] > .12 and n(4) < .6:
            r, w = .06 + .06 * n(5), 1.6 * (n(6) - .5)
            tip = p[0] - .5 * r, p[1] - r * math.cos(w), p[2] + r * math.sin(w)
            leaf(m, (MID, FRESH, DEEP)[int(3 * n(7))], p, tip, .3 * r, (-1, .3, 0))


def heart(m, grid):
    """The shaded inside of a shrub: a smooth sheet through rows of points."""
    last, light = len(grid[0]) - 1, []
    for i, row in enumerate(grid):
        light.append([])
        for j in range(last + 1):
            a, b, c, d = grid[max(i - 1, 0)][j], grid[min(i + 1, len(grid) - 1)][j], row[max(j - 1, 0)], row[min(j + 1, last)]
            u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(c, d)]
            n = unit((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
            light[-1].append(n if n[1] - n[0] > 0 else tuple(-q for q in n))
    for i in range(len(grid) - 1):
        for j in range(last):
            for keys in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))):
                pts, n = [grid[a][b] for a, b in keys], [light[a][b] for a, b in keys]
                m.face(HEART if m.full else (DEEP, MID)[(i + j) % 2], pts, [sum(v) for v in zip(*n)],
                       [(p[2] + p[0], -p[1]) for p in pts], n)


def tangle(m, z0, z1, drop, seed):
    """Shrubs that hang over the edge of the rock: boughs of small leaves over a shaded heart, uneven above and below."""
    count = round((z1 - z0) / (.35 if m.full else 1.1))
    ends = lambda z: min(1.0, max(0.0, min(z - z0, z1 - z) / .9)) ** .5
    deep = lambda z: drop * (.35 + .85 * wave(z / .85, seed)) * (.25 + .75 * ends(z))
    face = lambda z, down: min(wall_x(z, plan(z)[4] - q) for q in (max(down - .3, 0), down, down + .3)) - .62

    def skin(z, t, grow=1.0):
        """Point of the heap: t 0 on the turf, 1 at its lower edge; `grow` swells it."""
        top, long, r = plan(z)[4], deep(z), grow * (.4 + .62 * wave(z / .7, seed, 3)) * (.3 + .7 * ends(z))
        a = min(t / .45, 1) * math.pi / 2
        if t < .45:
            return face(z, 0) + .75 - (.8 + .5 * r) * math.sin(a), top - .05 + r * math.cos(a) * math.sin(2.2 * a + .5), z
        s = (t - .45) / .55
        return face(z, s * long) + .1 - .5 * r * math.cos(1.5 * s) + .3 * s, top - .1 - s * long * grow, z
    steps = 6 if m.full else 3
    heart(m, [[skin(z0 + (z1 - z0) * k / count, j / steps, .72 if m.full else 1) for j in range(steps + 1)]
              for k in range(count + 1)])
    for k in range(round((z1 - z0) * (drop + .8) * 31) if m.full else 0):
        n = lambda q: noise(seed, k, q, 9)
        z, t = z0 + (z1 - z0) * n(1), n(2) ** .9
        up = max(0, 1 - t / .4)
        d = unit((-.75 + .3 * up, 1.2 * up - .35 * t + .5 * (n(3) - .4), 1.5 * (n(4) - .5)))
        mats = (MID, FRESH, BRIGHT, FRESH) if n(5) < .3 + .5 * up else (DEEP, MID, FRESH, MID)
        sprig(m, skin(z, t, .75 + .3 * n(6)), d, .22 + .24 * n(7), .13 + .07 * n(8), 1000 * seed + k, mats, 4, .3 + .6 * t)
    for k in range(round((z1 - z0) * 1.6) if m.full else 0):         # single shoots that hang lower
        z = z0 + .4 + (z1 - z0 - .8) * noise(k, seed, 7)
        x, y, _ = skin(z, .97)
        for j in range(3 + int(5 * noise(k, seed, 8))):
            p = min(x, wall_x(z, y - .17 * j) - .5), y - .17 * j, z + .07 * math.sin(j + k)
            sprig(m, p, (-.25, -.95, .15 * (-1) ** j), .17, .1 - .006 * j, 5000 + 50 * k + j, (MID, FRESH, DEEP), 3, 0)


def bush(m, c, y, radius, seed):
    """A shrub: a shaded uneven core under twigs of small leaves, loose against the sky."""
    sides, rings = (7, 4) if m.full else (5, 2)
    hub = (c[0], y + radius * .62, c[1])

    def at(a, b, q):
        swell = q * radius * (.75 + .45 * field(1.1 * a, 1.3 * b, seed))
        flat = swell * math.sin(b)
        return hub[0] + flat * math.cos(a), hub[1] - swell * math.cos(b), hub[2] + flat * math.sin(a)
    node = lambda i, j: at(2 * math.pi * (i % sides) / sides, math.pi * j / rings, .55 if m.full else 1)
    for j in range(rings):
        for i in range(sides):
            for keys in (((i, j), (i + 1, j), (i + 1, j + 1)), ((i, j), (i + 1, j + 1), (i, j + 1))):
                pts = [node(*k) for k in keys]
                normals = [unit([p - o + .001 for p, o in zip(q, hub)]) for q in pts]
                m.face(HEART if m.full else (DEEP, MID, MID)[i % 3], pts, [sum(v) for v in zip(*normals)],
                       [(p[2] + p[0], -p[1]) for p in pts], normals)
    for k in range(round(92 * radius ** 1.5) if m.full else 0):
        n = lambda q: noise(seed, k, q, 11)
        a, b = 6.283 * n(1), math.acos(1 - 1.98 * (.13 + .87 * n(2)))
        p = at(a, b, .5 + .36 * n(3))
        d = unit([v - o + radius * (.35 * n(4 + i) - (-.075, .175)[i != 1]) for i, (v, o) in enumerate(zip(p, hub))])
        mats = (FRESH, BRIGHT, MID, FRESH) if n(7) < .25 + .5 * (p[1] > hub[1]) else (DEEP, MID, MID, FRESH)
        sprig(m, p, d, .2 + .16 * n(8), .17 + .07 * n(9), 100 * seed + k, mats, 3)


def green(m, grade):
    """Shrubs over the edge on both sides of the fall, on the turf and at the foot."""
    tangle(m, -230.6, -222.2, 1.7, 3)
    tangle(m, -240.3, -236.7, 1.3, 6)
    spots = ((330.6, -237.9, .8), (332.8, -236.4, 1.0), (334.9, -237.9, .9), (332.2, -230.9, .9), (334.6, -230.6, .7),
             (330.3, -230.2, .85), (331.4, -240.3, .75), (336.2, -239.3, .8), (329.6, -227.9, .6))
    for k, (x, z, r) in enumerate(spots):
        bush(m, (x, z), turf_y(x, z) - .15, r, k + 1.0)
    for k, (x, z, r) in enumerate(((320.5, -242.2, 1.0), (322.6, -242.9, .8), (323.0, -229.0, .7), (321.8, -244.6, .7))):
        bush(m, (x, z), grade(x, z) - .1, r, k + 20.0)
