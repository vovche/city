"""The waterfall over the canyon wall under the town park: the brook of the ponds of swan_lake.py leaves the rock here.

On the map (© OpenStreetMap contributors, ODbL) it is node 3504835589 at x 331.4, z -234.1: there the stream 343681946 out of
the lower pond ends on the line of the cliff 672670609 (`height` 16) and the brook 800563117 begins, which runs to the
Smotrych. Way 343681945 is the weir between the two ponds; node 8724558393 lies 1.5 km away, below the castle.
From photographs (park-main): the white stag stands on the spur of pale dry rock to the left (04, 06); the water comes down
through a narrow stepped trough in the green slope (13), over a hump of tufa wrapped in white water
and a wide lip with a hollow under it (05);
one dense jet falls clear of the rock, thin strands to the left drape a second lump some 2.5 m lower, a thin one falls
apart to the right (04, 05, 07); a ledge with hanging grass at a third of the height with a smooth wet beard of tufa (03, 07),
brown rock under it (04, 05); a low step with small cascades, a shallow pool, a tilted block and a bank of broken stone
(07); wet rock is nearly black, dry rock pale ochre; creeper hangs over the wall to the right, under the terrace (04, 06).
The water (canyon_waterfall_water.py): a compact jet, veils of slivers not longer than 0.45 m over the drawn relief, foam
and spray where they land. Tones from 05: film 797f80-b3b6bb, foam 9c9fa4-bbbec3; moss 05, 07: 334f15, 4f6b32, 69854b; drawn
much lighter, for the wall stands in the shade.
guess: a boss of tufa on the grass ledge under the jet, set after the lower mass of tufa in 05.
guess: exact widths, the shape of the wall to the south, where trees hide it, and the run of the trough.
The ground of the game was a ravine here with the brook 1.5-5 m over the foot of the real cliff. The model needs the pads
"canyon waterfall" of site.json and the levels 18.9, 16.9, 7.9 of the brook 800563117 there: the fall is 13.5 m high instead
of about 15, and the pool lies a metre over the path, behind a flat bar of broken stone.
The stream 343681946 itself is left out of the map data (kamianets/prepare.py): it hung in the air as a flat plate.
"""
import math

from sight_kit import UP, Sight
from castle_kit import cross
from swan_lake_parts import noise
from canyon_waterfall_green import green, moss
from canyon_waterfall_parts import (DAMP, DRY, FALL, MOSS, NOTCH, SHELF, TUFA, TUFA_WET, WET, lump, relief, rock_wall, stand,
                                    stone, turf_y, wall_x)
from canyon_waterfall_water import FOAM, LIP, PALE, POOL, foam, water

BROOK = 800563117
WATER = 'water__4f7f86'
SHORE = ((326.6, -231.0), (324.6, -230.3), (322.9, -231.2), (321.9, -233.2), (321.7, -235.8), (322.2, -238.2), (323.6, -240.0),
         (326.0, -240.4))
TROUGH = ((336.4, -231.7, 34.64), (334.4, -232.4, 34.58), (332.2, -233.1, 34.52), (330.0, -233.8, 34.46))


def ribbon(m, mat, points, widths, across=(0.0, 1.0), out=None):
    """A flat thread of water through (x, y, z) points, seen from both sides, or only from the side of `out`."""
    left, right = ([(p[0] + across[0] * w * s, p[1], p[2] + across[1] * w * s) for p, w in zip(points, widths)]
                   for s in (-.5, .5))
    for a, b, c, d in zip(left, right, right[1:], left[1:]):
        for tri in ([a, b, c], [a, c, d]):
            n = cross([q - p for p, q in zip(tri[0], tri[1])], [q - p for p, q in zip(tri[0], tri[2])])
            for side in (out,) if out else (n, [-v for v in n]):
                m.face(mat, tri, side)


def trough(m):
    """The brook on the turf: a narrow stepped trough between stones, from the weir of the pond to the rock."""
    for k, (a, b) in enumerate(zip(TROUGH, TROUGH[1:])):
        length = math.dist(a[:2], b[:2])
        d = ((b[0] - a[0]) / length, (b[1] - a[1]) / length)
        mid, y = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), a[2]
        m.box(TUFA, mid, d, length / 2 + .02 * k, .62, y - 1.0, y - .05, WATER)
        for s in (-.68, .68):
            m.box(DAMP, (mid[0] - d[1] * s, mid[1] + d[0] * s), d, length / 2 + .03 * k, .12, y - 1.0, y + .08)
        for j in range(4 if m.full else 0):            # white water over each step
            s = -.42 + .28 * j
            p = (b[0] - d[1] * s, b[1] + d[0] * s)
            low = TROUGH[k + 2][2] if k + 2 < len(TROUGH) else b[2] - .15
            ribbon(m, FOAM, [(p[0] - d[0] * .5, y - .035, p[1] - d[1] * .5), (p[0] - d[0] * .04, y - .03, p[1]),
                             (p[0] - .1, b[2] - .04, p[1])], [.05, .16, .2])
        for j in range(3 if m.full else 0):
            s, side = length * (j + noise(j, k)) / 3, 1 if (j + k) % 2 else -1
            p = (a[0] + d[0] * s - d[1] * side * 1.05, a[1] + d[1] * s + d[0] * side * 1.05)
            stone(m, (DAMP, DRY)[j % 2], p, turf_y(*p) + .02, (.34, .27), .3, 3.0 * k + j)


def lip(m):
    """The hump of tufa, under it the wide lip with its hollow, from which the water falls, and the lumps it breaks on."""
    lump(m, (329.3, FALL), LIP + 2.35, (1.45, 1.4), 2.8, 2.0, TUFA_WET, .1, 2 * math.pi)
    m.round_solid((329.3, FALL), 1.1, LIP - 1, LIP + 3.2)
    lump(m, (329.2, -234.7), LIP + .15, (2.0, 1.9), .8, 5.0, TUFA, .4)
    lump(m, (329.1, -232.3), LIP + .08, (1.6, 1.3), .7, 8.0, TUFA, .45)
    lump(m, (329.2, -236.3), NOTCH + .15, (1.55, 1.55), 1.5, 9.0, TUFA_WET, .7)
    lump(m, (327.1, -235.6), SHELF + .12, (1.25, .95), 1.9, 14.0, TUFA_WET, .5)
    lump(m, (326.6, FALL + .05), SHELF + .1, (1.75, 1.0), 1.7, 23.0, TUFA_WET, .6)
    lump(m, (326.9, -231.0), SHELF + .05, (.95, .75), 1.3, 17.0, MOSS, .6)


def pool(m, grade):
    """The shallow pool with its foam, behind a flat bar of broken stone, and the way out of it to the brook."""
    m.lid(WATER, [SHORE[0]] + [(x + (324.4 - x) * .06, z + (-235.4 - z) * .06) for x, z in SHORE[1:]], POOL)
    for k, (x, z, r) in enumerate(((324.7, FALL - .1, 1.05), (325.1, -235.7, .6), (324.5, -237.6, .5), (324.8, -232.7, .45))):
        for j in range(5 if m.full else 2):
            a, q = 6.283 * noise(k, j), r * .75 * noise(k, j, 1)
            foam(m, (x + q * math.cos(a), POOL + .03, z + q * math.sin(a)), r * .55, round(26 * r), 90 * k + j, .3,
                 1.3 if m.full else 1.9)
    bank(m, grade)


def bank(m, grade):
    """Broken stone round the pool, higher towards the valley; blocks that have fallen off the wall."""
    tones = DAMP, DRY, WET, 'cliff_rock__9b917d'
    edge, foot = SHORE[1:], []
    for k, p in enumerate(edge):                          # outer edge of the heap, on the ground
        a, b = edge[max(k - 1, 0)], edge[min(k + 1, len(edge) - 1)]
        length = math.dist(a, b)
        q = (p[0] - (b[1] - a[1]) / length * -1.95, p[1] - (b[0] - a[0]) / length * 1.95)
        foot.append((*q, min(grade(*q), POOL - .1) - .35))
    top = POOL + .06
    for k, (a, b) in enumerate(zip(edge, edge[1:])):
        inner = [(p[0] + (324.4 - p[0]) * .1, p[1] + (-235.4 - p[1]) * .1) for p in (a, b)]
        c, d = foot[k], foot[k + 1]
        three = lambda p, y: (p[0], y, p[1])
        m.face(WET, [three(inner[0], top), three(inner[1], top), three(d, d[2])], UP)
        m.face(WET, [three(inner[0], top), three(d, d[2]), three(c, c[2])], UP)
        m.face(WET, [three(inner[0], top), three(inner[1], top), three(inner[1], POOL - .5), three(inner[0], POOL - .5)],
               (324.4 - a[0], 0, -235.4 - a[1]))
        length, out = math.dist(a, b), (c[2], d[2])
        at = lambda t, o: tuple(a[i] + (b[i] - a[i]) * t + ((c[i] - a[i]) * (1 - t) + (d[i] - b[i]) * t) * o / 1.95
                                for i in (0, 1))
        m.solid(at(0, .7), at(1, .7), .8, min(out) - .5, POOL + .8)
        rows, per = (5, max(4, round(length / .53))) if m.full else (1, 2)
        for i in range(rows):
            for j in range(per):
                v = lambda q: noise(k, i * 17 + j, q)
                t, o = (j + v(1)) / per, -.1 + 2.0 * (i + .5 * v(2)) / rows
                spot = at(t, o)
                y = top + (out[0] + (out[1] - out[0]) * t - top) * min(max((o + .25) / 2.15, 0), 1)
                size = (.22 + .33 * v(3) ** 2) * (1 if m.full else 1.9)
                stone(m, tones[int(4 * v(4))], spot, y - .02, (size, size * (.65 + .3 * v(5))), size * (.32 + .4 * v(6)),
                        100 * k + 9 * i + j)
    stone(m, DAMP, (323.6, -232.9), POOL - .25, (.85, .6), 1.75, 7.3, (-.25, .35))      # the tilted block of 07
    stone(m, 'cliff_rock__8b8768', (322.9, -234.7), POOL - .2, (.75, .55), .75, 3.1, (.3, 0))
    stone(m, DRY, (322.6, -240.9), grade(322.6, -240.9) - .1, (1.2, .95), 1.15, 5.7)
    m.round_solid((323.6, -232.9), .7, POOL - 1, POOL + 1.6)
    outlet(m, grade)


def outlet(m, grade):
    """The brook leaves the pool: a wet bed between stones, down to the water of the way 800563117."""
    line = [(322.3, -236.7), (321.4, -237.0), (320.5, -237.3), (319.5, -237.7), (318.4, -238.1), (317.3, -238.4)]
    line = [(x, max(grade(x, z), meadow(x)) + (POOL + .1 - meadow(x) if k == 0 else (.42, .18, .05, .05, .05)[k - 1]), z)
            for k, (x, z) in enumerate(line)]
    half = .45, .42, .5, .4, .46, .2
    for (a, u), (b, v) in zip(zip(line, half), zip(line[1:], half[1:])):
        corners = [(a[0], a[1], a[2] - u), (a[0], a[1], a[2] + u), (b[0], b[1], b[2] + v), (b[0], b[1], b[2] - v)]
        m.face(WATER, corners[:3], UP)
        m.face(WATER, [corners[0], *corners[2:]], UP)
        n = lambda q: noise(a[0], j, q)
        for j in range(7 if m.full else 0):                    # stones on both sides, foam between them
            t, side, r = n(1), (-1, 1)[j % 2], .13 + .16 * n(2)
            x, y, z = (p + (q - p) * t for p, q in zip(a, b))
            stone(m, (DAMP, WET, DRY)[j % 3], (x, z + side * (.42 + .3 * n(3))), y - .04, (r, r * .8), r * .7,
                    700 + 9 * a[0] + j)
            w = .7 * u * (2 * n(4) - 1)
            white = [tuple(p + (q - p) * g + o for p, q, o in zip(a, b, (0, .025, w))) for g in (.8 * n(5), .8 * n(5) + .2)]
            ribbon(m, (FOAM, PALE)[j % 2], white, [.03, .06], (.2, 1.0), UP)
    stone(m, DAMP, (317.1, -238.45), line[-1][1] - .06, (.3, .55), .2, 4.4)


def meadow(x):
    """The meadow the generator drapes over the bank between the path and the pool, measured along the outlet."""
    return 17.34 + .11 * (x - 317.3)


def barrier(m):
    """Nobody walks through the wall."""
    zs = [-249.0 + 3.7 * k for k in range(8)]
    for a, b in zip(zs, zs[1:]):
        p, q = ((wall_x(z, 20) + .6, z) for z in (a, b))
        m.solid(p, q, .6, 16.0, 34.0)


def build(m, grade):
    rock_wall(m)
    trough(m)
    lip(m)
    moss(m, relief(m))
    front = relief(m)
    water(m, front)
    pool(m, grade)
    green(m, grade)
    barrier(m)
    stand(m)


SIGHTS = {'canyon-waterfall': Sight('Водоспад у каньйоні', BROOK, build, reach=40)}
