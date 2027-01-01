"""The Butchers' tower (Riznytska): a round ruin without a roof, open to the town through a wide arch.

Photographs riznyk/00 (the arch from inside), 02 (the arch from outside) and 01 (from the canyon); the way is 234868864, see
kravets_tower.py. From them: a wall of thin slabs 10.4 m across, flat where the arch is; the arch some 2.9 m wide and 2.35 m
high under a fan of slabs on edge, a cast plaque on its left; niches with small openings in the wall inside; from the canyon
the wall is 9.5 m high with a small opening 2 m and a wide low one 6 m under the crest; weeds on the crest, higher
in the north than over the arch.
guess: the number of niches, the thickness of the wall (1.25 m), the turf ledge round it, the rock below.
"""
import math

from castle_walls import offset
from kravets_tower_parts import GRASS, Arch, chance, crag, heap, settle, stubs, tuft, turf, voussoirs
from sight_kit import UP, Frame, Hole, walls

STONE = 'limestone_slab__8f8d8a'
SLABS = ('limestone_slab__a5a3a0', 'limestone_slab__797876', 'limestone_slab__999692')
NICHE = 'limestone_slab__3d3b38'
PLAQUE = 'metal_painted__2f2a27'
WAY, THICK = 234868864, 1.25
C = (145.62, 530.1)
FLOOR, FOOT = 39.6, 33.3                                  # inside and at the door; at the foot towards the canyon
BASE = 42.3                                               # up to here the wall is whole
CREST = ((-180, 42.95), (-140, 44.3), (-95, 44.6), (-50, 43.7), (0, 42.8), (50, 43.0), (100, 43.4), (145, 43.1), (180, 42.95))
PATH = ((149.3, 479.26), (134.71, 526.85), (133.66, 550.03))
UPPER, LOWER, NICHES, HOLLOW = (-24, 38, 92, -84), (-44, 12, 64, -98), (134,), (-134,)     # azimuths, from east to south


def azimuth(p):
    return math.degrees(math.atan2(p[1] - C[1], p[0] - C[0]))


def plan():
    """The outline without its westernmost corner: the side of the arch is straight."""
    ring = walls(WAY)
    west = min(range(len(ring)), key=lambda k: ring[k][0])
    return ring[west + 1:] + ring[:west]                   # the last side is the one with the arch


def crest(d):
    for (a, y0), (b, y1) in zip(CREST, CREST[1:]):
        if a <= d <= b:
            return y0 + (y1 - y0) * (d - a) / (b - a)


def nearest(d, sides, wanted):
    """Does this side hold one of the wanted azimuths?"""
    return any(min(sides, key=lambda s: abs((s - w + 180) % 360 - 180)) == d for w in wanted)


def shell(m):
    ring = plan()
    inner = offset(ring, THICK, closed=True)
    n = len(ring)
    sides = [azimuth(Frame(ring[k], ring[(k + 1) % n]).c) for k in range(n)]
    for k, d in enumerate(sides):
        a, b, p, q = ring[k], ring[(k + 1) % n], inner[k], inner[(k + 1) % n]
        f, g = Frame(a, b), Frame(q, p)
        outer, inside = [], []
        if k == n - 1:
            door = Arch(.25, FLOOR, 2.9, 2.35, .57, back='open', deep=THICK, flat=True)
            shift = sum((u - v) * w for u, v, w in zip(f.at(door.s), g.c, g.d))
            outer, inside = [door], [Arch(shift, FLOOR, 2.9, 2.35, .57, back='open', deep=0, flat=True)]
        else:
            if nearest(d, sides[:-1], UPPER):
                outer.append(Hole(0, FLOOR + 1.15, .72, .75, .12, back='open', deep=.35))
                inside.append(Hole(0, FLOOR + .55, 1.15, 1.45, .3, back='open', deep=THICK - .35))
                if m.full:
                    m.panel(STONE, f.at(.85, -.35), f.at(-.85, -.35), FLOOR + .3, FLOOR + 2.3,
                            [Hole(0, FLOOR + 1.15, .72, .75, .12, back='open', deep=0)])
            if nearest(d, sides[:-1], NICHES):
                inside.append(Arch(0, FLOOR + .45, 1.35, 1.45, .32, back=NICHE, deep=1.0, flat=True))
            if nearest(d, sides[:-1], HOLLOW):             # low and ragged, without a fan (00)
                inside.append(Hole(0, FLOOR + .58, 1.05, .64, .16, deep=.8))
            if nearest(d, sides[:-1], LOWER):
                outer.append(Hole(.1, FLOOR - 2.75, 1.25, .85, .3, deep=.7))
        m.panel(STONE, a, b, FOOT - 1.2 if k < n - 1 else FLOOR - 1.5, BASE, outer)
        m.panel(STONE, q, p, FLOOR - .3, BASE, inside)
        worn(m, f, g, d, k)
        m.solid(f.at(-f.length / 2, -THICK / 2), f.at(f.length / 2, -THICK / 2), THICK / 2, FOOT - 1, BASE) if k < n - 1 else \
            jambs(m, f, door)
        if m.full:
            free = lambda s, y, some=outer: all(abs(s - h.s) > h.w / 2 + .15 or not h.y - .15 < y < h.y + h.h + .6 for h in some)
            stubs(m, f, SLABS, 60, FOOT + .5, crest(d) - .5, lambda s, y: free(s, y) and (k < n - 1 or y > FLOOR + .1), k)
            stubs(m, g, SLABS, 26, FLOOR + .1, crest(d) - .5, lambda s, y: free(s, y, inside), k + 40)
            for w, some in ((f, outer), (g, inside)):
                for h in [h for h in some if h.back != 'dark' or w is f]:
                    voussoirs(m, w, h, SLABS, .45 if h.w > 2 else .3, 23 if h.w > 2 else 9)
    return Frame(ring[-1], ring[0])


def jambs(m, f, door):
    """The wall beside the arch and over it: the way through stays free."""
    left, right = door.s - door.w / 2, door.s + door.w / 2
    for s0, s1, y in ((-f.length / 2, left, FOOT - 1), (right, f.length / 2, FOOT - 1), (left, right, FLOOR + 2.3)):
        m.solid(f.at(s0, -THICK / 2), f.at(s1, -THICK / 2), THICK / 2, y, BASE)


def worn(m, f, g, d, key):
    """The uppermost courses: steps of uneven height, weeds on them."""
    count = max(2, round(f.length / .75)) if m.full else 1
    last = None
    for k in range(count + 1):
        t0, t1 = k / count, (k + 1) / count
        along = lambda w, t: (w.length / 2) * (2 * t - 1)
        if k < count:
            a, b = f.at(along(f, t0)), f.at(along(f, t1))
            q, p = g.at(-along(g, t0)), g.at(-along(g, t1))
            top = crest(azimuth(f.at(along(f, (t0 + t1) / 2)))) + (.55 * chance(key, k, 2) - .3 if m.full else 0)
            out, back = f.out, g.out
            m.face(STONE, [(a[0], BASE, a[1]), (b[0], BASE, b[1]), (b[0], top, b[1]), (a[0], top, a[1])], out)
            m.face(STONE, [(q[0], BASE, q[1]), (p[0], BASE, p[1]), (p[0], top, p[1]), (q[0], top, q[1])], back)
            m.face(STONE, [(a[0], top, a[1]), (b[0], top, b[1]), (p[0], top, p[1]), (q[0], top, q[1])], UP)
        else:
            a, q, top = f.at(f.length / 2), g.at(-g.length / 2), None
        # Between two steps, and down to the whole wall at both ends of a side.
        for y, sign in ((last, 1), (top, -1)):
            low = max(BASE, min(last or BASE, top or BASE))
            if y and y > low + .01:
                side = (f.d[0] * sign, 0, f.d[1] * sign)
                m.face(STONE, [(a[0], low, a[1]), (q[0], low, q[1]), (q[0], y, q[1]), (a[0], y, a[1])], side)
        last = top
        for n in range(2 if m.full and k < count else 0):
            x, z = f.at(along(f, t0 + (t1 - t0) * chance(key, k, n)), -.15 - .95 * chance(k, key, n + 5))
            tuft(m, (x, top, z), .08 + .13 * chance(key, k, n + 9))


def lie(grade):
    """Height of the turf round the wall: level in the west, falling along both sides to the ledge over the canyon."""
    def height(x, z):
        d = abs(azimuth((x, z)))
        y = FOOT + (FLOOR - .05 - FOOT) * max(0, min(1, (d - 30) / 95))
        return settle(y, x, z, x - beside_path((x, z))[0] if d > 90 else 9, grade)
    return height


def beside_path(p, away=1.35):
    """The point of the path's edge west of p."""
    a, b = PATH[:2] if p[1] < PATH[1][1] else PATH[1:]
    t = (p[1] - a[1]) / (b[1] - a[1])
    return a[0] + (b[0] - a[0]) * t + away * math.dist(a, b) / (b[1] - a[1]), p[1]


def ground(m, grade):
    height = lie(grade)
    ring = plan()
    line = [p for a, b in zip(ring, ring[1:] + ring[:1]) for p in (a, tuple((u + v) / 2 for u, v in zip(a, b)))]
    line.reverse()                                         # clockwise: north, east, south
    start = min(range(len(line)), key=lambda k: abs(azimuth(line[k]) + 178))
    line = line[start:] + line[:start]
    far = []
    for p in line:
        d = math.dist(p, C)
        q = tuple(c + (v - c) * (d + 1.4) / d for c, v in zip(C, p))
        far.append(beside_path(p) if abs(azimuth(p)) > 128 else q)
    near = [tuple(c + (v - c) * .97 for c, v in zip(C, p)) for p in line]
    turf(m, near + near[:1], far + far[:1], height, 4)
    first = max(k for k, p in enumerate(line) if azimuth(p) < -128 and k < len(line) / 2)
    last = min(k for k, p in enumerate(line) if azimuth(p) > 128 and k > len(line) / 2)
    crag(m, far[first:last + 1], height, grade)
    rim = [[tuple((u + v) / 2 for u, v in zip(near[k], far[k])) for k in range(i, i + 2)] for i in range(first + 1, last - 1)]
    for a, b in rim:
        m.deck(.75, *[(*p, height(*p)) for p in (a, b)])
    return height


def inside(m, f, height):
    """Turf within the walls, the way in, and fallen stones."""
    floor = offset(plan(), THICK - .03, closed=True)
    m.lid(GRASS, floor, FLOOR + .01)
    f.wall(m, STONE, -1.3, 1.8, FLOOR - 1, FLOOR + .01, -THICK - .01)
    f.block(m, 'floor_limestone_slab__8b8986', -1.17, 1.67, FLOOR - .6, FLOOR + .03, -THICK - .02, .15)
    gate = f.at(.25, .2)
    start = beside_path(gate)
    m.deck(2.6, (*start, height(*start)), (*f.at(.25, .1), FLOOR))
    m.deck(1.45, (*f.at(.25, .3), FLOOR + .03), (*f.at(.25, -THICK - .3), FLOOR + .03))
    m.deck(3.4, (*f.at(0, -THICK), FLOOR), (*f.at(0, -THICK - 7.2), FLOOR))
    for s, o in ((-1.7, .5), (2.1, .4), (-2.2, -1.9), (2.5, -2.4), (.8, -7.6)):
        heap(m, f.at(s, o), FLOOR, .55, STONE, 7)
    for k in range(34 if m.full else 0):
        r, d = 2.4 + 1.2 * chance(k, 1), 2 * math.pi * chance(k, 2)
        tuft(m, (C[0] + r * math.cos(d), FLOOR + .02, C[1] + r * math.sin(d)), .08 + .16 * chance(k, 3))


def plaque(m, f):
    """A cast plate in a raised border on the left of the arch, without its words."""
    s, y = .25 - 1.45 - .55, FLOOR + 1.9
    f.block(m, PLAQUE, s - .2, s + .2, y - .29, y + .29, -.03, .07)
    if m.full:
        for s0, s1, y0, y1 in ((-.22, .22, .25, .31), (-.22, .22, -.31, -.25), (-.22, -.16, -.25, .25), (.16, .22, -.25, .25),
                               (-.1, .1, -.12, .02)):
            f.block(m, 'metal_painted__453d38', s + s0, s + s1, y + y0, y + y1, .05, .085)


def build(m, grade):
    f = shell(m)
    height = ground(m, grade)
    inside(m, f, height)
    plaque(m, f)
