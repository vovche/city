"""The peacock before the former State bank: body of beaten metal, the open tail a bed of flowers between clipped box hedges.

Photographs a-kor-1/02 (2019: pansies, yellow, violet and dark red), 03, 05, 06. Place and size by the same measurement as the
house: 16.6 m before the front, 7.9 m west of its corner, 7 m long and .95 m high; he looks away from the house, down to the
crossing. The paving he stands on: land_bank_square.py. guess: the inner lobes' exact angles, the back of the bird.
"""
import math

from alley_angels_parts import Figure
from castle_kit import cross, unit
from sight_kit import UP
from swan_lake_parts import noise
from town_monuments_plants import spray

BIRD, AXIS = (-7.9, 16.6), math.atan2(-.77, .64)          # his place; where the middle of the tail points
SPLITS = [math.radians(a) for a in (-90, -67, -44, -17, 17, 44, 67, 90)]
REACH, ROOT = (5.3, 5.8, 6.3, 7.0, 6.3, 5.8, 5.3), 1.35
BOX, BOX_BODY, SOIL = ('plain__a0bc3c', 'plain__8fae36', 'plain__b4cc55'), 'plain__87a435', 'plain__4a3c2e'
GREEN = 'plain__4f6b30'
YELLOW, VIOLET, RED, PALE = 'plain__e8b021', 'plain__7a62a8', 'plain__6e1f2b', 'plain__d9d3e6'
BEDS = ((YELLOW, RED), (PALE, VIOLET), (YELLOW, RED), (YELLOW, VIOLET), (YELLOW, RED), (PALE, VIOLET), (YELLOW, RED))
METAL = 'metal_painted__6f5a47', 'metal_painted__5d4a3b', 'metal_painted__7f6b56'


def polar(r, a):
    return BIRD[0] + r * math.cos(AXIS + a), BIRD[1] + r * math.sin(AXIS + a)


def hedge(m, ground, points, halves, high=.36):
    """A clipped low hedge along (x, z) points, half as wide as `halves` at each: a body with leafy twigs all over it."""
    sides = []
    for k, p in enumerate(points):
        a, b = points[max(k - 1, 0)], points[min(k + 1, len(points) - 1)]
        n = math.dist(a, b)
        sides.append((-(b[1] - a[1]) / n, (b[0] - a[0]) / n))
    loops = []
    for (x, z), (u, v), half in zip(points, sides, halves):
        y = ground(x, z)
        loops.append([(x + u * w, y + h, z + v * w) for w, h in ((half, -.15), (half, high * .85), (half * .8, high),
                                                                 (-half * .8, high), (-half, high * .85), (-half, -.15))])
    for a, b, (u, v) in zip(loops, loops[1:], sides):
        for k, way in enumerate(((u, 0, v), (u, 1, v), (0, 1, 0), (-u, 1, -v), (-u, 0, -v))):
            m.face(BOX_BODY, [a[k], b[k], b[k + 1], a[k + 1]], way)
    for loop, a, b in ((loops[0], points[1], points[0]), (loops[-1], points[-2], points[-1])):
        m.face(BOX_BODY, loop, (b[0] - a[0], 0, b[1] - a[1]))
    for i, (p, q) in enumerate(zip(points, points[1:])) if m.full else ():
        (u, v), half = sides[i], (halves[i] + halves[i + 1]) / 2
        for k in range(round(math.dist(p, q) * 42)):
            t, w = noise(k, i, p[0]), 2 * noise(k, i + 7, p[1]) - 1
            x, z = p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t
            edge = max(-1, min(1, w * 1.9))
            h = high if abs(edge) < 1 else high * (.15 + .8 * noise(k, 3, i))
            way = (u * edge * .6 + .5 * (noise(k, 5) - .5), .8, v * edge * .6 + .5 * (noise(k, 6) - .5))
            twig(m, BOX[k % 3], (x + u * half * edge, ground(x, z) + h, z + v * half * edge), way, .05 + .025 * noise(k, 9), k)


def twig(m, mat, c, way, size, k):
    """A tuft of small leaves that stands a little off the hedge, seen from outside only."""
    n = unit(way)
    a = unit(cross(n, (math.cos(k), .3, math.sin(k))))
    b = cross(n, a)
    pts = [tuple(p + e * size * u + g * size * v + w * o for p, e, g, w in zip(c, a, b, n))
           for u, v, o in ((-1, 0, -.02), (0, -.6, .03), (1, 0, .045), (0, .6, .03))]
    m.face(mat, pts, n)


def tail(m, ground):
    """Seven lobes of flowers; the hedges between them run together before the bird, so that every lobe ends in a point."""
    for k, a in enumerate(SPLITS):
        reach = REACH[min(range(7), key=lambda j: abs((SPLITS[j] + SPLITS[j + 1]) / 2 - a))] - .5
        run = [polar(ROOT + (reach - ROOT) * t / 4, a) for t in (range(5) if m.full else (0, 1, 4))]
        hedge(m, ground, run, (.35, .27, .24, .24, .24), .36 + .012 * (k % 2))
    for k, (a, b, r) in enumerate(zip(SPLITS, SPLITS[1:], REACH)):
        bow = lambda t: polar(r - .55 + .55 * math.sin(math.pi * t), a + (b - a) * t)
        hedge(m, ground, [bow(t / 6) for t in range(0, 7, 1 if m.full else 2)], [.24] * 7, .348)
        soil(m, ground, a, b, r - .25)
        blossoms(m, ground, k, a, b, r - .35)
    lift = lambda p: (p[0], ground(*p) + .04, p[1])       # bare earth between the hedges and the paving
    for a, b in zip(SPLITS, SPLITS[1:]) if m.full else ():
        m.face(SOIL, [lift(polar(.95, a)), lift(polar(1.5, a)), lift(polar(1.5, b)), lift(polar(.95, b))], UP)


def soil(m, ground, a, b, r):
    """Dark earth with green of the leaves over the lawn."""
    rows = 4 if m.full else 2
    at = lambda i, j: polar(ROOT + (r - ROOT) * i / rows, a + (b - a) * j / 2)
    lift = lambda p: (p[0], ground(*p) + .07, p[1])
    for i in range(rows):
        for j in range(2):
            m.face(GREEN if m.full else BOX_BODY, [lift(at(i, j)), lift(at(i + 1, j)), lift(at(i + 1, j + 1))], UP)
            m.face(GREEN if m.full else BOX_BODY, [lift(at(i, j)), lift(at(i + 1, j + 1)), lift(at(i, j + 1))], UP)


def blossoms(m, ground, lobe, a, b, r):
    """Pansies: the brighter kind in the outer part of a lobe, the darker one towards the bird."""
    bright, dark = BEDS[lobe]
    count = round((b - a) / 2 * (r * r - 3) * 21) if m.full else 0
    for k in range(count):
        t = math.sqrt(3 + (r * r - 3) * (k + .5) / count)
        rim = min(.45, .3 / t / (b - a))                  # the hedges on both sides
        side = rim + (1 - 2 * rim) * ((k * .618) % 1)
        x, z = polar(t, a + (b - a) * side)
        y = ground(x, z) + .15 + .06 * noise(k, lobe)
        edge = 1 - abs(2 * side - 1)
        mat = bright if t > r * .72 and edge > .25 else dark if k % 5 else PALE if dark == VIOLET else dark
        turn, s = 6.28 * noise(k, 4), .062 + .02 * noise(k, 2)
        pts = [(x + s * math.cos(turn + q * math.pi / 2), y + .035 * math.cos(turn + q * 2.2),
                z + s * math.sin(turn + q * math.pi / 2)) for q in range(4)]
        m.face(mat, pts, UP)
        if k % 4 == 1:
            spray(m, GREEN, (x + .05, y - .1, z), (.35, .85, .39), .13, .07, turn)
    for k in range(4 if not m.full else 0):               # from afar four patches of the two colours
        t0, t1 = (2.2, r * .7) if k % 2 else (r * .72, r)
        side = .12 if k < 2 else .52
        pts = [polar(t, a + (b - a) * q) for t, q in ((t0, side), (t1, side), (t1, side + .36), (t0, side + .36))]
        m.face(dark if k % 2 else bright, [(x, ground(x, z) + .16, z) for x, z in pts], UP)


def feathers(m, g, body):
    """Overlapping scales of sheet metal on the breast, flat ones on the neck."""
    for i, (h, r, f) in enumerate(body):
        count, flat = max(5, round(2 * math.pi * r / .062)), .35 if h > .56 else 1
        for j in range(count):
            a = 2 * math.pi * (j + .5 * (i % 2)) / count
            d, w = (math.cos(a), math.sin(a)), math.pi * r / count * 1.15
            at = lambda out, up, u: g.p(f + d[0] * (r + out * flat) - d[1] * u, h + up, d[1] * (r + out * flat) + d[0] * u)
            pts = [at(.004, .04, -w), at(.012, -.01, -w), at(.022, -.04, 0), at(.012, -.01, w), at(.004, .04, w)]
            c = g.p(f, h)
            m.face(METAL[(i + j) % 3], pts, tuple(p - q for p, q in zip(pts[2], c)))


def peacock(m, ground):
    """An egg of a body, a long straight neck of even width, a small head, two thin legs on a hoop."""
    look = (-math.cos(AXIS), -math.sin(AXIS))
    y = ground(*BIRD) + .1
    g = Figure(m, METAL[1], BIRD, y, look, 1.0)
    rows = [(-.02, .2, 0, .04), (-.02, .23, 0, .095), (-.02, .29, 0, .14), (-.01, .36, 0, .152), (0, .43, 0, .14),
            (.01, .485, 0, .108), (.025, .525, 0, .07), (.035, .56, 0, .047), (.045, .64, 0, .041), (.05, .76, 0, .038),
            (.05, .885, 0, .033)]
    g.limb(rows if m.full else rows[::2], 14 if m.full else 6, soft=False)
    if not m.full:
        return
    feathers(m, g, [(h, r + .003, f) for h, r, f in ((.84, .035, .05), (.79, .037, .05), (.74, .039, .049), (.69, .04, .047),
                                                     (.64, .042, .045), (.59, .044, .039), (.53, .068, .027), (.48, .11, .009),
                                                     (.43, .139, .0), (.38, .149, -.006), (.33, .148, -.013), (.27, .128, -.02))])
    g.limb([(.03, .885, 0, .031), (.055, .915, 0, .037), (.09, .91, 0, .027), (.13, .893, 0, .01), (.15, .883, 0, .003)], 8,
           soft=False)
    for k in (-1, 1):
        g.limb([(-.01, .24, .055 * k, .016), (.0, .12, .06 * k, .01), (.0, .02, .062 * k, .011)], 5, soft=False)
        for q in (-.035, 0, .035):
            g.limb([(0, .02, .062 * k, .009), (.075, .008, .062 * k + q, .005)], 4, soft=False)
        g.limb([(-.05, .42, .125 * k, .02), (-.17, .33, .1 * k, .045, .018), (-.27, .24, .05 * k, .02, .01)], 6, soft=False)
    hoop = [g.p(.12 * math.cos(k * math.pi / 6), .01, .12 * math.sin(k * math.pi / 6)) for k in range(13)]
    for p, q in zip(hoop, hoop[1:]):
        m.beam(METAL[1], p, q, .014)
    c = g.p(0, 0)
    m.round_solid((c[0], c[2]), .15, y - .2, y + .9)


def garden(m, ground):
    tail(m, ground)
    peacock(m, ground)
