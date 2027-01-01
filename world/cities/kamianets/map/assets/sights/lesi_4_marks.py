"""The numbers painted on the lamp post before Lesi Ukrainky street 4, read from photographs c12-lesi-4 00 to 03.

Towards the street stands 12 over 91 in black paint, .10 m high, clean in 00 (2014) and half under a torn scrap of
paper in 01 to 03; the scrap is not drawn. Towards the south a round dot over a larger 2 in thinner grey paint, seen in
02 and 03 and at the edge of the post in 01. The strokes are traced from 00 and from 03 and laid round the post.
"""
import math

BLACK, FADED = 'plain__2c3533', 'plain__4b4b47'
TOP = 1.98                                                  # the upper edge of the 12 over the ground
SIDES, WIDE, NARROW = 12, .135, .125                        # the post: its sides, its radius at .8 m and at 5 m
LIFT = .005                                                 # of the paint before the flat sides of the post

# degrees from the direction of the street (north is +), millimetres under TOP; a stroke and its width in millimetres
STREET = (
    (10, ((-32.5, 12), (-33, 50), (-33.4, 94))),
    (12, ((-14.5, 33), (-15.3, 17), (-11, 6), (-4, 2), (2.5, 7), (7.5, 23), (6, 43), (-1.5, 68), (-7.5, 90),
          (-7, 93), (9, 92))),
    (9, ((-20.9, 182), (-34.2, 182), (-34.2, 138), (-20.9, 138), (-20.9, 229), (-32.5, 233))),
    (13, ((-5.2, 142), (-5, 188), (-4.9, 235))))
SOUTH = ((10.5, ((-117, 379), (-114.5, 361), (-105.5, 353), (-94, 364), (-88, 386), (-93, 413), (-108, 446),
              (-118.5, 469), (-120.3, 483), (-113, 488), (-85.5, 485), (-86, 469))),)
DOT = -105.5, 271, 14, 16.5                                 # its middle, half its width and height


def skin(c, y, d):
    """A point of the post by millimetres round it (0 faces the street) and under TOP, just before its flat sides."""
    east, step = math.atan2(d[1], d[0]), 2 * math.pi / SIDES

    def at(u, v):
        h = TOP - v / 1000
        r = WIDE + (NARROW - WIDE) * (h - .8) / 4.2
        a = east - u / 1000 / WIDE
        off = (a % step) - step / 2                         # the corners of the post stand at whole steps
        r = (r * math.cos(step / 2) + LIFT) / math.cos(off)
        return c[0] + r * math.cos(a), y + h, c[1] + r * math.sin(a)
    return at


def round_post(degrees):
    return math.radians(degrees) * WIDE * 1000


def curved(points):
    """The same way with its corners cut twice: for the strokes drawn in one sweep."""
    for _ in range(2):
        cut = [tuple(a * t + b * (1 - t) for a, b in zip(p, q)) for p, q in zip(points, points[1:]) for t in (.75, .25)]
        points = [points[0], *cut[1:-1], points[-1]]
    return points


def stroke(m, mat, at, points, bold, out):
    """A ribbon through the points with mitred corners, cut into pieces short enough to follow the post."""
    points = [(round_post(a), v) for a, v in (curved(points) if len(points) > 6 else points)]
    ways = []
    for p, q in zip(points, points[1:]):
        long = math.dist(p, q)
        ways.append(((q[0] - p[0]) / long, (q[1] - p[1]) / long))
    edges = []
    for k, (u, v) in enumerate(points):
        a, b = ways[max(k - 1, 0)], ways[min(k, len(ways) - 1)]
        nu, nv = -a[1] - b[1], a[0] + b[0]
        half = bold / max(nu * nu + nv * nv, 1.2)
        edges.append(((u + nu * half, v + nv * half), (u - nu * half, v - nv * half)))
    for (a, b), (d, c) in zip(edges, edges[1:]):
        count = max(1, math.ceil(abs(a[0] + b[0] - c[0] - d[0]) / 16))
        mix = lambda p, q, t: at(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)
        for k in range(count):
            s, t = k / count, (k + 1) / count
            m.face(mat, [mix(a, d, s), mix(b, c, s), mix(b, c, t), mix(a, d, t)], out)


def post_numbers(m, c, y, d):
    """12 over 91 towards the street (direction d), a dot over a 2 towards the south."""
    at = skin(c, y, d)
    for bold, points in STREET:
        stroke(m, BLACK, at, points, bold, (d[0], 0, d[1]))
    south = (-d[1], 0, d[0])
    for bold, points in SOUTH:
        stroke(m, FADED, at, points, bold, south)
    a, v, wide, high = DOT
    turns = [math.pi * k / 6 for k in range(12)]
    ring = [at(round_post(a) + wide * math.cos(t), v + high * math.sin(t)) for t in turns]
    for p, q in zip(ring, ring[1:] + ring[:1]):
        m.face(FADED, [at(round_post(a), v), p, q], south)
