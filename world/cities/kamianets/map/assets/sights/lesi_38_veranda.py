"""The wooden veranda beside the house of Lesi Ukrainky 38: carved posts, a fretted frieze, a roof with a well under the dome.

Measured with cameras fitted to photographs a-lesi-38/00 (2020) and 03 (2014): 3.9 m deep from the south wall, 4.2 m wide,
posts 3.5 m high, the dome 2.8 m across, its finial 8.3 m over the plinth of the house. State of 2020: brown posts, vines
over the rail, crossed props inside that carry the dome. guess: the side towards the yard repeats the street side.
"""
import math

from castle_kit import triangulate
from castle_parts import ring
from lesi_38_dome import dome
from lesi_38_fret import DARK, FRET, fret
from lesi_38_parts import STONE, TIN, WHITE, ZINC, Wall, leaf, sheet
from sight_kit import DOWN, UP, flight, shade

POST, RAIL = 'wood_planks__9a7d56', 'wood_planks__704a3d'
CAP = 'stone_plinth__7d6258'
GREENS = 'plain__4f7a31', 'plain__63913a', 'plain__3d6428'
FLOOR, TOP, LOW, DEEP, NEAR, FAR = .12, 3.5, 3.63, -3.9, -4.8, -9.0
UPRIGHT = shade(FRET, 1.22)
MIDDLE = (-1.95, -6.9)                                      # of the dome
STREET, STEPS = (.08, 1.09, 2.92, 3.82), (.08, 1.05, 1.45, 2.75, 3.15, 4.12)


def veranda(m, front, grade):
    y = front.y
    p = {k: front.at(*v) for k, v in dict(a=(DEEP, FAR), b=(DEEP, NEAR), c=(0, NEAR), d=(0, FAR)).items()}
    east, south, west = Wall(p['b'], p['c'], y), Wall(p['a'], p['b'], y), Wall(p['d'], p['a'], y)
    base(m, front, grade, south)
    side(m, east, STREET, (1, 0))
    side(m, south, STEPS, (1, 1), steps=True)
    side(m, west, [3.9 - s for s in reversed(STREET)], (0, 1))
    roof(m, front)
    dome(m, front.at(*MIDDLE), y, math.atan2(front.f.d[1], front.f.d[0]) + math.pi / 8)
    if m.full:
        props(m, front)
    vines(m, front, grade)


def base(m, front, grade, south):
    """A whitewashed stone platform, steps between the pairs of posts with stepped cheeks."""
    low = min(grade(*front.at(x, z)) for x in (0, DEEP) for z in (NEAR, FAR)) - front.y - .9
    f = Wall(front.at(DEEP - .1, FAR - .1), front.at(DEEP - .1, NEAR + .1), front.y)
    f.block(m, WHITE, 0, f.length, low, -.02, -4.0, 0)
    f.block(m, STONE, .04, f.length - .04, -.02, FLOOR, -4.0, -.04)
    m.deck(1.9, (*front.at(-2.0, NEAR - .1), front.y + FLOOR), (*front.at(-2.0, FAR + .1), front.y + FLOOR))
    out = 1.15
    a, b = south.at(2.1, out), south.at(2.1, .05)
    foot = grade(*a) - front.y
    flight(m, STONE, a, b, .62, front.y + foot + .02, front.y + FLOOR, .17, grade)
    for s0, s1 in ((1.08, 1.47), (2.73, 3.12)):
        for o0, o1, top in ((.1, .6, FLOOR - .03), (.6, 1.2, FLOOR - .3)):
            south.block(m, STONE, s0, s1, low, top, o0, o1)
            south.block(m, CAP, s0 - .03, s1 + .03, top, top + .07, o0 + .01, o1 + .04)


def side(m, f, posts, mitre, steps=False):
    """One side: posts, rail, beam, fretted boards, cornice. Between the middle posts of the steps the way is free."""
    end = f.length
    for s in posts:
        post(m, f, s)
    f.block(m, UPRIGHT, 0, end, TOP, LOW, -.15, .01)
    f.moulding(m, FRET, [(0, 4.42), (.03, 4.44), (.05, 4.52), (.1, 4.56), (.13, 4.66), (.17, 4.71), (0, 4.72)], 0, end, mitre)
    f.block(m, FRET, 0, end, 4.42, 4.72, -.15, -.002)
    if m.full:
        for s in posts:
            f.block(m, UPRIGHT, s - .075, s + .075, LOW, 4.42, -.13, .025)
    else:
        f.block(m, FRET, 0, end, LOW, 4.4, -.1, -.04)
    for k, (a, b) in enumerate(zip(posts, posts[1:])):
        gap = steps and k == 2
        if m.full:
            fret(m, f, a + .075, b - .075, LOW, 4.42)
        if gap:
            continue
        railing(m, f, a + .075, b - .075, steps)
        f.solid(m, a, b, -1.2, 1.1, -.07, .08)


def post(m, f, s):
    block = lambda mat, half, y0, y1: f.block(m, mat, s - half, s + half, y0, y1, -.075 - half, -.075 + half)
    if not m.full:
        block(POST, .07, FLOOR, TOP)
        return
    block(RAIL, .075, FLOOR - .02, 1.0)
    block(POST, .078, 1.0, 1.12)
    block(POST, .066, 1.12, 1.15)
    c, y = f.at(s, -.075), f.y
    turn = math.atan2(f.f.d[1], f.f.d[0]) + math.pi / 4
    ring(m, POST, c, [(.106, y + 1.15), (.106, y + 1.3), (.088, y + 1.36), (.082, y + 2.95), (.1, y + 3.02), (.1, y + 3.2)], 4,
         turn=turn, smooth=False)
    block(shade(POST, .7), .066, 3.2, 3.22)
    block(POST, .074, 3.22, 3.3)
    block(POST, .085, 3.3, 3.43)
    for k in range(4):                                      # dentils under the plate
        f.block(m, shade(POST, 1.12), s - .078 + .044 * k, s - .054 + .044 * k, 3.32, 3.42, .007, .025)
    block(POST, .12, 3.43, 3.47)
    block(POST, .135, 3.47, TOP)


def railing(m, f, s0, s1, boards):
    f.block(m, RAIL, s0, s1, .95, 1.05, -.14, -.01)
    f.block(m, RAIL, s0, s1, FLOOR, FLOOR + .12, -.12, -.03)
    if not m.full:
        f.block(m, RAIL, s0, s1, FLOOR + .12, .95, -.09, -.06)
        return
    if boards:                                              # sawn boards towards the steps
        f.block(m, RAIL, s0, s1, FLOOR + .12, .95, -.09, -.055)
        n = max(1, round((s1 - s0) / .2))
        for k in range(n):
            s = s0 + (s1 - s0) * (k + .5) / n
            for u, y, a, long in ((-.035, .72, 108, .24),
                                  (.035, .72, 72, .24), (0, .43, 90, .26), (-.045, .5, 125, .12), (.045, .5, 55, .12)):
                leaf(m, f, DARK, s + u, y, a, long, .035, -.054, .002)
        return
    n = max(2, round((s1 - s0) / .125))
    for k in range(n):
        s, half = s0 + (s1 - s0) * (k + .5) / n, .045 if k % 2 else .025
        f.block(m, RAIL, s - half, s + half, FLOOR + .12, .95, -.09, -.055)


# --- the top ---
def roof(m, front):
    """A tin roof leaning away from the house, a gutter on its street side, a boarded ceiling with the well of the dome."""
    y, out = lambda x: 4.93 + .045 * x, DEEP - .2
    ends = ((.02, NEAR + .2), (.02, FAR - .2), (out, FAR - .2), (out, NEAR + .2))
    under = ((-.02, NEAR - .1), (DEEP + .1, FAR + .1))
    if not m.full:
        sheet(m, TIN, [front.p(x, y(x), z) for x, z in ends], .05)
        ring = ((-.02, NEAR - .1), (-.02, FAR + .1), (DEEP + .1, FAR + .1), (DEEP + .1, NEAR - .1))
        m.lid(shade(FRET, .8), [front.at(x, z) for x, z in ring], front.y + 4.41, DOWN)
        return
    around(m, front, TIN, (ends[0], ends[2]), 1.45, y, UP)
    around(m, front, TIN, (ends[0], ends[2]), 1.45, lambda x: y(x) - .05, DOWN)
    for k, ((a, b), (c, d)) in enumerate(zip(ends, ends[1:] + ends[:1])):
        side_out = ((1, 0), (0, -1), (-1, 0), (0, 1))[k]
        m.face(TIN, [front.p(a, y(a) - .05, b), front.p(c, y(c) - .05, d), front.p(c, y(c), d), front.p(a, y(a), b)],
               turned(front, *side_out))
    around(m, front, shade(FRET, .7), under, 1.5, lambda x: 4.41, DOWN)
    well(m, front)
    front.tube(m, ZINC, [(out, y(DEEP) - .02, NEAR + .24), (-.5, y(-.5) - .02, NEAR + .24)], .1)


def turned(front, u, v):
    """A direction `u` along the street front and `v` out of it, in map axes."""
    d, n = front.f.d, front.f.out
    return d[0] * u + n[0] * v, 0, d[1] * u + n[2] * v


def octagon(r):
    turn = [math.pi * (k + .5) / 4 for k in range(8)]
    return [(MIDDLE[0] + r * math.cos(a), MIDDLE[1] + r * math.sin(a)) for a in turn]


def around(m, front, mat, corners, r, y, out):
    """A sheet between two opposite corners with an eight-sided opening of radius r under the dome."""
    (xa, za), (xb, zb) = corners
    x0, x1, z0, z1 = min(xa, xb), max(xa, xb), min(za, zb), max(za, zb)
    (c, d), flat, o = MIDDLE, r * math.cos(math.pi / 8), octagon(r)
    left = [(c, z0), (c, d - flat), *(o[k] for k in (5, 4, 3, 2)), (c, d + flat), (c, z1), (x0, z1), (x0, z0)]
    right = [(c, z0), (c, d - flat), *(o[k] for k in (6, 7, 0, 1)), (c, d + flat), (c, z1), (x1, z1), (x1, z0)]
    for part in (left, right):
        for tri in triangulate(part):
            m.face(mat, [front.p(x, y(x), z) for x, z in tri], out)


def well(m, front):
    """The dark boarded well over the veranda, stepping in towards the dome (photograph 03); guess: its depth."""
    rows = ((1.5, 4.41, 4.62), (1.36, 4.62, 4.98), (1.2, 4.98, 5.4))
    for k, (r, y0, y1) in enumerate(rows):
        here, mat = octagon(r), shade(FRET, (.72, .62, .54)[k])
        inner = octagon(rows[k + 1][0]) if k < 2 else None
        for i in range(8):
            (a, b), (c, d) = here[i], here[(i + 1) % 8]
            m.face(mat, [front.p(a, y0, b), front.p(c, y0, d), front.p(c, y1, d), front.p(a, y1, b)],
                   turned(front, MIDDLE[0] - (a + c) / 2, MIDDLE[1] - (b + d) / 2))
            if inner:
                (e, g), (h, j) = inner[i], inner[(i + 1) % 8]
                m.face(shade(FRET, .8), [front.p(a, y1, b), front.p(c, y1, d), front.p(h, y1, j), front.p(e, y1, g)], DOWN)
        if not inner:
            m.face(shade(FRET, .5), [front.p(a, y1, b) for a, b in here], DOWN)


def props(m, front):
    """The timbers of 2020 that hold the dome: two crosses between floor and ceiling, clear of the way from the steps."""
    for z in (-5.75, -8.1):
        for a, b, o in ((-3.5, -.45, 0), (-.45, -3.5, .14)):
            m.beam(shade(POST, .85), front.p(a, FLOOR - .02, z + o), front.p(b, 4.42, z + o), .13)
        m.solid(front.at(-.45, z), front.at(-3.5, z), .12, front.y, front.y + 2.2)


def vines(m, front, grade):
    """Grape vines over the rail of the street side, as in 2020, and up the post at the house: a curtain of broad leaves."""
    low = grade(*front.at(-2, NEAR + .3)) - front.y
    top = lambda x: 1.25 + .3 * math.sin(2.3 * x + .5) + .16 * math.sin(6.1 * x) + (.75 if x > -.7 else 0)
    if not m.full:
        front.block(m, GREENS[0], -4.0, -1.55, low, 1.2, NEAR + .06, NEAR + .4)
        front.block(m, GREENS[0], -.7, -.1, low, 1.9, NEAR + .06, NEAR + .35)
        return
    count = 480
    for k in range(count):
        u, v, w = (k * .618034 % 1), (k * .754878 % 1), (k * .569840 % 1)
        x = -4.15 + 4.1 * u
        if -1.55 < x < -.75 and v > .45:                    # a gap where the rail shows
            continue
        y, z = low + (top(x) - low) * v ** .85, NEAR + .07 + .34 * w * (1.1 - .6 * v)
        blade(m, front, GREENS[k % 3], (x, y, z), .185 + .085 * (k * .382 % 1), 2.4 * k)


def blade(m, f, mat, at, size, turn):
    """One broad leaf hanging outwards, seen from both sides."""
    a, b = .5 * math.sin(turn), .45 + .35 * math.cos(1.7 * turn)
    side, down = (math.cos(a), .25 * math.sin(3 * turn), math.sin(a)), (-math.sin(a) * b, -math.cos(b), math.cos(a) * b)
    q = lambda u, v: f.p(*(at[k] + (side[k] * u + down[k] * v) * size for k in range(3)))
    pts = [q(0, -.4), q(.55, -.15), q(.35, .35), q(0, .7), q(-.35, .35), q(-.55, -.15)]
    n = f.f.out
    for sign in (1, -1):
        m.face(mat, pts, (n[0] * sign, .45 * sign, n[2] * sign))
