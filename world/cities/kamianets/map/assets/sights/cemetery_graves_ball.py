"""The egg-shaped stone on the grave of a historian, photographs 00 and 06.

An egg of banded grey-blue marble, .65 m across and .75 m high, narrower at the top and leaning back by some 14 degrees:
shape, lean and proportions are fitted to the outlines on both photographs; the size follows from an eye at 1.6-1.85 m.
On its front, turned up and a little to the viewer's right, a cross woven like a basket: arms three strands wide, the
middle five; round it carved scrolls, leaves and berries; a rough seam from its left side to the cross.
guess: the back, with the same scrolls.
"""
import math

from cemetery_graves_letters import stroke

STONE, VEINS = 'plaster_worn__a9adb0', tuple(f'plaster_worn__{c}' for c in ('8b97a5', 'c6c7c4', '9aa3ad', 'b9bab6'))
GROOVE, EDGE = 'plaster_worn__787c80', 'plaster_worn__bdbdb9'
PIT, OVER, UNDER = 'plaster_worn__6d6b66', 'plaster_worn__b6b8b8', 'plaster_worn__999ea2'
ACROSS, TALL, TAPER, LEAN = .326, .377, .09, .242          # half widths, narrowing of the top, radians
RADIUS, CELL, CROSS = .345, .034, (10, 30)


class Ball:
    """Points of the egg: by azimuth to the viewer's right and height (degrees), or by metres round a spot of it."""

    def __init__(self, f, centre):
        self.f, self.c = f, centre

    def way(self, turn, up):
        """A unit vector in the frame of the egg: right, to the viewer, along its axis."""
        a, e = math.radians(turn), math.radians(up)
        return math.cos(e) * math.sin(a), math.cos(e) * math.cos(a), math.sin(e)

    def world(self, v):
        """A vector of the leaning egg in the axes of the map."""
        o = v[1] * math.cos(LEAN) - v[2] * math.sin(LEAN)
        return (self.f.d[0] * v[0] + self.f.n[0] * o, v[1] * math.sin(LEAN) + v[2] * math.cos(LEAN),
                self.f.d[1] * v[0] + self.f.n[1] * o)

    def normal(self, way):
        n = way[0] / ACROSS, way[1] / ACROSS, (way[2] + TAPER * (1 - way[2] ** 2)) / TALL
        return self.world([v / math.hypot(*n) for v in n])

    def point(self, way, lift=0.0):
        wide = ACROSS * (1 - TAPER * way[2])
        skin = self.world((way[0] * wide, way[1] * wide, way[2] * TALL))
        return tuple(c + p + n * lift for c, p, n in zip(self.c, skin, self.normal(way)))

    def out(self, p):
        return tuple(a - b for a, b in zip(p, self.c))

    def patch(self, turn, up, lift, lean=0.0):
        """`put` for drawings round the spot (turn, up), turned by `lean` degrees."""
        mid, right, high = self.way(turn, up), self.way(turn + 90, 0), self.way(turn, up + 90)
        ca, sa = math.cos(math.radians(lean)), math.sin(math.radians(lean))

        def put(s, t):
            s, t = s * ca - t * sa, s * sa + t * ca
            far = math.hypot(s, t)
            k = math.sin(far / RADIUS) / far if far > 1e-9 else 0
            q = math.cos(far / RADIUS)
            return self.point(tuple(mid[i] * q + (right[i] * s + high[i] * t) * k for i in range(3)), lift)
        return put


def body(m, ball):
    """The ball itself, smooth, with leaning veins of its marble."""
    sides, rows = (40, 20) if m.full else (14, 8)
    for j in range(rows):
        for i in range(sides):
            t, e = [360 * (i + q) / sides for q in (0, 1)], [-90 + 180 * (j + q) / rows for q in (0, 1)]
            ways = [ball.way(*p) for p in ((t[0], e[0]), (t[1], e[0]), (t[1], e[1]), (t[0], e[1]))]
            ways = [w for k, w in enumerate(ways) if math.dist(w, ways[k - 1]) > 1e-6]
            m.face(STONE, [ball.point(w) for w in ways], ball.normal(ball.way(sum(t) / 2, sum(e) / 2)),
                   normals=[ball.normal(w) for w in ways])
    for k in range(90 if m.full else 0):
        put = ball.patch(137.5 * k, math.degrees(math.asin(.97 - 1.9 * k / 90)),
                         .0025 + .0006 * (k % 4), -14 + 7 * math.sin(k))
        long, wave = .07 + .08 * (k * .382 % 1), .008 * (-1) ** k
        line = [(long * q / 4, wave * math.cos(q * .8)) for q in range(-4, 5)]
        stroke(m, VEINS[k % 4], put, ball.out, line, .008 + .022 * (k * .271 % 1))


def woven(i, j):
    """Whether the strands i across and j up cross inside the figure."""
    i, j = abs(i), abs(j)
    return i <= 1 and j <= 6 or j <= 1 and i <= 5 or i <= 2 and j <= 2


def basket(m, ball):
    """The woven cross: dark pits, strands that pass over and under each other in turn."""
    layers = [ball.patch(*CROSS, lift, -3) for lift in (.006, .010, .015)]
    half, wide = CELL / 2, CELL * .2
    for i in range(-5, 6):
        for j in range(-6, 7):
            if not woven(i, j):
                continue
            s, t = i * CELL, j * CELL
            for level, mat, a, b in ((0, PIT, half * 1.1, half * 1.1), (1, UNDER, half, wide), (2, OVER, wide, half)):
                if (i + j) % 2 and level:
                    a, b = b, a
                pts = [layers[level](s + u * a, t + v * b) for u, v in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
                m.face(mat, pts, ball.out(pts[0]))


def scroll(turns, size, hand):
    """A spiral from its outer end to the middle."""
    steps = round(turns * 9)
    return [(size * (1 - .8 * k / steps) * math.cos(6.283 * turns * k / steps) * hand,
             size * (1 - .8 * k / steps) * math.sin(6.283 * turns * k / steps)) for k in range(steps + 1)]


def leaf(long, wide, hand):
    """Outline and rib of a bent leaf."""
    side = lambda sign: [(hand * (long * t), wide * (sign * math.sin(math.pi * t) + 1.1 * t * t)) for t in
                         (0, .2, .4, .6, .8, 1)]
    return [side(1), side(-1), [(hand * long * t, wide * 1.1 * t * t) for t in (.1, .45, .8)]]


def carved(m, ball, spot, lines, bold=.010):
    """Grooves with the light edge of the relief beside them."""
    dark, light = ball.patch(*spot[:2], .007, spot[2]), ball.patch(*spot[:2], .010, spot[2])
    for line in lines:
        stroke(m, GROOVE, dark, ball.out, line, bold)
        stroke(m, EDGE, light, ball.out, [(s + .005, t + .006) for s, t in line], bold * .5)


def ornament(m, ball):
    """Scrolls, leaves and berries wherever the cross leaves room."""
    spots = [(t, u) for u, step, first in ((68, 60, 100), (42, 36, 75), (16, 27, -82), (-9, 27, -66), (-34, 33, -55),
                                           (-58, 60, 0))
             for t in range(first, first + 360, step)]
    for k, (turn, up) in enumerate(spots):
        across = math.radians((turn - CROSS[0] + 180) % 360 - 180) * math.cos(math.radians(up)) * RADIUS
        above = math.radians(up - CROSS[1]) * RADIUS
        if abs(across) < .13 and abs(above) < .3 or abs(across) < .26 and abs(above) < .13:
            continue
        hand, lean = (-1) ** k, (k * 47) % 110 - 55
        carved(m, ball, (turn, up, lean), [scroll(1.5, .058, hand)])
        carved(m, ball, (turn, up, lean + 30), [[(s + .045 * hand, t - .022) for s, t in line]
                                                for line in leaf(.1, .032, hand)])
        ring = [(.013 * math.cos(q * 1.0472) - .052 * hand, .045 + .013 * math.sin(q * 1.0472)) for q in range(7)]
        carved(m, ball, (turn, up, lean), [ring], .006)
    for s in range(-3, 4):                                # the plume of leaves under the cross
        carved(m, ball, (3 + s * 9, -24, s * 16 + 90), leaf(.11 - .009 * abs(s), .022, 1 if s > 0 else -1)[:2])
    for turn, far in ((0, 5.2), (90, 6.8), (180, 5.2), (270, 6.8)):       # scallops round the ends of the cross
        arc = [(far * .62 + 3.4 * math.cos(q / 5), 3.1 * math.sin(q / 5)) for q in range(-8, 9)]
        carved(m, ball, (*CROSS, turn - 3), [[(s * CELL, t * CELL) for s, t in arc]])
    for k in range(16):                                   # the rough seam at the left
        turn = -88 + 5 * k
        rough = [(-.022, .006 * (-1) ** k), (0, .009 * (k % 3 - 1)), (.022, -.005 * (k % 2))]
        put = ball.patch(turn, 17 - .7 * k + 2 * (k % 2), .008)
        stroke(m, PIT if k % 3 else GROOVE, put, ball.out, rough, .013 + .007 * (k % 3))


def build(m, f, s, o, y):
    """The egg with its middle at height y over (s, o) of the wall line f, which looks at the viewer."""
    x, z = f.at(s, o)
    ball = Ball(f, (x, y, z))
    body(m, ball)
    if m.full:
        basket(m, ball)
        ornament(m, ball)
