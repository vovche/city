"""The yard of the commandant's manor: the broken end of the high town wall, the gate, rubble walls, creeper."""
import math

from commandant_manor_parts import GLASS, STONE, ribs
from sight_kit import DOWN, Frame, Hole, bush, keep_clear, leaves, sprout

DARK, PALE, CAP = 'stone_rubble__7f7869', 'stone_plinth__a59d8b', 'stone_rubble__aaa392'
GATE, IRON = 'wood_planks__4b372b', 'metal_painted__2a2826'
BOARD, EAVES = 'wood_planks__5a4a3a', 'wood_raw__4a3d32'
SHINGLE, SHAGGY = 'wood_shingle__564e47', 'wood_shingle__3a342f'
IVY, WEED, DEEP = 'plain__48662f', 'plain__5d7a3a', 'plain__374f27'
CORNER, BROKEN, POST = (-90.1, 493.9), (-92.5, 498.1), (-88.6, 500.4)    # end of the town wall, its ruin, the gate
SHED, SHED_RING = 274565464, ((-109.69, 481.94), (-97.31, 489.79), (-101.57, 496.42), (-113.95, 488.57))
YARD = (POST, (-90.3, 506.6), (-94.0, 514.6), (-98.4, 522.5), (-102.3, 524.4))
LANE = ((-70.6, 493.7), (-67.9, 499.0), (-67.4, 501.4))
ROUGH = (.0, .05, -.03, .06, .02, -.05, .03, .07, -.02, .03)


def rubble(m, a, b, half, high, grade, seed=0, cap=True, step=1.1):
    """A wall of raw rubble with an uneven crest that follows the ground; `high`: metres over the ground."""
    f = Frame(a, b)
    n = max(1, round(f.length / (step if m.full else 4)))
    for k in range(n):
        s0, s1 = (-f.length / 2 + f.length * q / n for q in (k, k + 1))
        feet = [grade(*f.at(s, o)) for s in (s0, s1) for o in (-half, half)]
        wave = ROUGH[(k + seed) % 10] if m.full else 0
        top = sum(feet) / 4 + high + wave
        f.block(m, STONE, s0, s1, min(feet) - .9, top, -half, half)
        if cap and m.full:
            for j in range(3):
                p, q = (s0 + (s1 - s0) * (j + e) / 3 for e in (.03, .97))
                thick = .07 + .025 * ((k * 3 + j + seed) % 3)
                mat = CAP if (k + j) % 4 == 1 else STONE
                f.block(m, mat, p, q, top + .004, top + thick, -half - .05, half + .04)
        m.solid(f.at(s0), f.at(s1), max(half, .27), min(feet) - .9, top + .1)
    return f


def stones(m, f, s, top, half, foot):
    """Big toothed stones at the broken end of a wall, each course at another length."""
    y, k = foot, 0
    while y < top - .15:
        h = (.34, .24, .42, .2, .3)[k % 5]
        reach = .1 + .35 * (1 - (y - foot) / (top - foot)) ** 1.5 + (.0, .16, .04, .2, .09)[k % 5]
        mat = (STONE, PALE, DARK, CAP)[k % 4]
        f.block(m, mat, s - .3, s + reach, y, min(y + h - .015, top), -half - .06 + .015 * (k % 3),
                half + .05 - .02 * (k % 2))
        y, k = y + h, k + 1


def ruin(m, grade):
    """The town wall goes on some metres past its mapped corner and breaks off by the gate."""
    f = Frame(CORNER, BROKEN)
    half, h = .5, f.length / 2
    foot = min(grade(*f.at(s, o)) for s in (-h, h) for o in (-half, half)) - 1
    tops = (53.62, 53.45, 53.5, 53.4) if m.full else (53.5,)
    for k, top in enumerate(tops):
        s0, s1 = (-h + 2 * h * q / len(tops) for q in (k, k + 1))
        f.block(m, STONE, s0 - .004, s1, foot, top, -half, half)
        if m.full:
            f.block(m, CAP, s0 + .06, s1 - .08, top + .004, top + .2 + .05 * (k % 2), -half - .04, half - .06)
    if m.full:
        stones(m, f, h, 53.35, half, foot + .8)
        f.block(m, PALE, h - .75, h + .08, 53.62, 53.98, -.42, .44)
        f.block(m, DARK, h - 1.25, h - .8, 53.68, 53.9, -.36, .4)
    m.solid(f.at(-h), f.at(h + .2), half, foot, 53.6)
    return f


def gate(m, grade):
    """Dark board leaves between the ruin and a pier of the yard wall: one shut, one open into the yard."""
    f = Frame(BROKEN, POST)
    left, right = -f.length / 2 + .75, f.length / 2 - .3
    middle = left + (right - left) * .57                     # the open half is wide enough for a walker
    inward = 1 if f.n[0] < 0 else -1                          # the house lies to the west
    leaf(m, f.at(middle + .03), f.at(right), grade)
    leaf(m, f.at(left, inward * .06), f.at(left - .3, inward * (middle - left)), grade)
    for s in (left - .1, right + .08):
        low = grade(*f.at(s))
        f.block(m, IRON, s - .07, s + .07, low - .8, low + 2.15, -.09, .09)


def leaf(m, a, b, grade):
    g = Frame(a, b)
    low = max(grade(*g.at(s)) for s in (-g.length / 2, 0, g.length / 2)) + .05
    h, n = g.length / 2, 11 if m.full else 1
    for k in range(n):
        s0, s1 = (-h + g.length * q / n for q in (k, k + 1))
        g.block(m, GATE, s0 + .008 * m.full, s1 - .008 * m.full, low, low + 2.08 + .03 * (k % 2), -.025, .025)
    if m.full:
        for y in (.3, 1.65):
            for o in (-.055, .055):
                g.block(m, IRON, -h, h, low + y, low + y + .07, o - .025, o + .025)
    foot = min(grade(*a), grade(*b))
    m.solid(a, b, .27, foot - .5, low + 2.1)


def ivy(m, f, s, low, high, out, wide, seed=0):
    """Creeper hanging on a face of a wall: single leaves over a ragged patch, `out` metres from the middle of the
    wall (its sign is the side), `wide` metres to either side of `s`."""
    side = 1 if out > 0 else -1
    count = round(62 * 2 * wide * (high - low) * .75)
    for k in range(count):
        q, r = (k * .618034 + seed * .37) % 1, (k * .754878 + seed * .61) % 1
        edge = wide * (.78 + .22 * math.sin(q * 9 + seed)) * (.7 + .3 * q)
        c, y = s + edge * (2 * r - 1), low + (high - low) * q
        o = out + side * (.03 + .13 * ((k * .41) % 1))
        long, half, turn = .15 + .08 * (r * 3 % 1), .085, 1.4 * ((k * .29) % 1) - .7
        d, w = (math.sin(turn), -math.cos(turn)), (math.cos(turn), math.sin(turn))
        pts = [f.p(c, y, o),
               f.p(c + d[0] * long * .5 + w[0] * half, y + d[1] * long * .5 + w[1] * half, o + side * .05),
               f.p(c + d[0] * long, y + d[1] * long, o + side * .03),
               f.p(c + d[0] * long * .5 - w[0] * half, y + d[1] * long * .5 - w[1] * half, o + side * .05)]
        m.face((IVY, WEED, DEEP)[k % 3], pts, (f.n[0] * side, .3, f.n[1] * side))


def green(m, ends, grade):
    """Creeper on the high wall and the yard wall, weeds along their feet, the small tree inside the gate."""
    if not m.full:
        return
    high = Frame((-83.7, 482.2), CORNER)                     # the town wall of ../ramparts, seen from the street
    side = 1 if high.at(0, 1)[0] > high.c[0] else -1
    for k, (s, low, top, wide) in enumerate(((3.4, 50.5, 53.6, 1.0), (.9, 51.6, 54.0, 1.4), (-1.6, 50.9, 54.3, 1.2),
                                             (-4.4, 51.9, 54.8, 1.6))):
        ivy(m, high, s, low, top, side * .62, wide, k)
    for k in range(9):
        c = high.at(5.8 - 1.4 * k, side * (1.2 + .25 * (k % 3)))
        leaves(m, c, grade(*c) - .08, .42 + .1 * (k % 3), .5 + .16 * (k % 4), WEED if k % 2 else IVY)
    wall = ends[0]
    for k, (s, low, top, wide) in enumerate(((-1.9, .5, 1.9, .5), (.9, .1, 1.3, .6), (2.4, .7, 2.0, .5))):
        base = grade(*wall.at(s))
        for out in (-.25, .25):
            ivy(m, wall, s, base + low, base + top, out, wide, k)
    lane = ends[1]
    for k in range(7):
        c = lane.at(2.4 - .8 * k, .75 if lane.at(0, 1)[0] < lane.c[0] else -.75)
        sprout(m, WEED, c, grade(*c) - .04, .45, .6 + .13 * (k % 3), 7, turn=k * .8)
    for c, h in (((-94.6, 500.6), 3.6), ((-96.6, 497.6), 3.0), ((-88.4, 510.2), 2.2)):
        bush(m, c, h)


def grown(ring, by):
    """A ring of four with square corners, every side moved outwards."""
    f = Frame(ring[0], ring[1])
    return [(p[0] + (f.d[0] * s + f.n[0] * o) * by, p[1] + (f.d[1] * s + f.n[1] * o) * by)
            for p, (s, o) in zip(ring, ((-1, 1), (1, 1), (1, -1), (-1, -1)))]


def hipped(m, ring, eave, rise, inset):
    """A closed hipped roof over a ring of four; its ridge runs along the first side, `inset` metres in at both ends."""
    d = Frame(ring[0], ring[1]).d
    c = [(x, eave, z) for x, z in ring]
    a, b = (((p[0] + q[0]) / 2 + d[0] * t, eave + rise, (p[1] + q[1]) / 2 + d[1] * t)
            for p, q, t in ((ring[0], ring[3], inset), (ring[1], ring[2], -inset)))
    for k, top in enumerate(((b, a), (b,), (a, b), (a,))):
        f = Frame(ring[k], ring[(k + 1) % 4])
        slope = [c[k], c[(k + 1) % 4], *top]
        m.face(SHINGLE, slope, (f.n[0], 1, f.n[1]))
        f.wall(m, SHINGLE, -f.length / 2, f.length / 2, eave - .12, eave)
        ribs(m, SHAGGY, slope, (f.d[0], 0, f.d[1]), (-.22, .3), .34)
    m.lid(EAVES, ring, eave - .12, DOWN)


def shed_walls(m, ring, eave, openings, grade):
    """Rubble walls of four sides; `openings` of the first: (metres from its middle, width, height, is it a door)."""
    for k in range(4):
        f = Frame(ring[k], ring[(k + 1) % 4])
        h = f.length / 2
        foot = min(grade(*f.at(h * q / 3, .2)) for q in range(-3, 4)) - 1
        holes = []
        for s, w, tall, door in openings if k == 0 else ():
            y = max(grade(*f.at(s + q, .3)) for q in (-w / 2, w / 2)) + (.06 if door else 1.25)
            holes.append(Hole(s, y, w, tall, back=BOARD if door else GLASS, deep=.3))
            if m.full:
                f.block(m, PALE, s - w / 2 - .2, s + w / 2 + .2, y + tall, y + tall + .22, 0, .05)
                f.block(m, PALE, s - w / 2 - .1, s + w / 2 + .1, y - (.5 if door else .1), y + .02, -.29, .08)
        f.wall(m, STONE, -h, h, foot, eave - .1, holes=holes)
        m.solid(f.at(-h, -.3), f.at(h, -.3), .3, foot, eave)


def outbuilding(m, grade):
    """Raw rubble under dark shaggy shingles behind the ruin (01): its end by the town wall is high and stands 3 m
    past the mapped side. guess: the openings and the low part behind it, which keeps to the mapped outline."""
    north, east, south, west = SHED_RING
    out, back = Frame(east, south).d, Frame(east, north).d
    go = lambda p, d, by: (p[0] + d[0] * by, p[1] + d[1] * by)
    corner = go(south, out, 2.9)
    high = [corner, east, go(east, back, 4.4), go(corner, back, 4.4)]
    low = [west, go(south, back, 4.3), go(east, back, 4.3), north]
    shed_walls(m, high, 55.35, ((-2.9, 1.2, 2.1, True), (1.6, .8, .7, False)), grade)
    hipped(m, grown(high, .35), 55.35, 1.12, 1.5)
    shed_walls(m, low, 50.9, ((-2.6, .8, .7, False), (1.2, 1.1, 2.0, True)), grade)
    hipped(m, grown(low, .3), 50.9, 2.4, 3.6)


def yard(m, plan, grade):
    ruin(m, grade)
    outbuilding(m, grade)
    gate(m, grade)
    walls = [rubble(m, a, b, .24, 1.95, grade, 3 * k) for k, (a, b) in enumerate(zip(YARD, YARD[1:]))]
    pier = Frame(POST, YARD[1])
    low = grade(*POST)
    pier.block(m, STONE, -pier.length / 2 - .22, -pier.length / 2 + .35, low - 1, low + 2.2, -.31, .31)
    lane = [rubble(m, a, b, .27, 1.0, grade, 5 * k) for k, (a, b) in enumerate(zip(LANE, LANE[1:]))]
    f = lane[0]
    o = .62 if f.at(0, 1)[0] > f.c[0] else -.62
    base = grade(*f.at(-1.7, o))
    f.block(m, PALE, -2.45, -.95, base - .4, base + .42, min(o * .5, o * 1.5), max(o * .5, o * 1.5))
    m.solid(f.at(-2.45, o), f.at(-.95, o), .3, base - .4, base + .42)
    green(m, [walls[0], lane[0]], grade)
    keep_clear(m, grade, [plan(-1, -1), plan(plan.long + 1.2, -1), plan(plan.long + 1.2, -9.5), plan(3, -8)])
    a, b = plan.long + 1, plan.long + 7.5
    keep_clear(m, grade, [plan(a, -9.5), plan(b, -9.5), plan(b, 9), plan(a, 9)])
    keep_clear(m, grade, [(-87.5, 497), (-72, 489.5), (-71.5, 496), (-80, 504), (-88, 505)])
