"""Hunski krynytsi: the round basin with a fountain at the bottom of a green bowl, in the park of the same name.

From photographs: terracotta rim of the basin and its sloping pale blue edge (07, 08, 10); the group of rocks with five
thin jets, west of the middle of the basin, water about 8 m high against the people beside it (08); a cascade in the
bank of the south-east: head wall of rubble with a small square mouth under a railing, two sloping terracotta slabs
with a channel between them, a bed with grasses and junipers behind a low kerb, a notched spout over the rim (10); in the
east a terrace with a white railing, stairs to both of its sides and rubble walls with terracotta slabs that run
down along the walk (07); the western stairs between terracotta cheeks (08); white benches without backs, green posts with
white shades that widen upwards, green bins, low lights beside the walk (10, 13, 15).
Water: calm light turquoise-green over a light bottom, near 96c48c in the sun (08), 6bd3ad (01, a tinted print); the game
shows paint some 1.2 to 1.35 times brighter than its name: 6bae89 should come out near 92c8a3.
The great willows on the north bank are a model of their own: hunski_willows.py.
The plan is OpenStreetMap: basin 337930813, ring walk 439654533, eastern stairs 439654541 (drawn here as a whole).
guess: the depth of the terrace, the upper flight behind it, the platform over the head wall, exact places of benches,
lamps and shrubs; the bed stands behind the mapped ring walk, while in photograph 10
it reaches over it.
INTEGRATION: the 30 m terrain leans by 1.7 m across the basin and has no bowl: `pads` of the map's site.json level the
floor at 62.2 m; without them the basin, which is level, stands high over the ground in the west.
"""
import math

from hunski_krynytsi_parts import (CAP, JUNIPER, RUBBLE, bin_, bollard, coped, heap, island, lamp, off, plume, railing,
                                   seat, side_of, stations, tuft)
from hunski_krynytsi_water import sheet
from sight_kit import UP, Sight, bush, flight, leaves, outline, ways

BASIN, WATER_WAY, RING, UPPER, STAIR, WEST = 337930813, 1111190279, 439654533, 439654540, 439654541, 1257412004
CENTRE = (613.9, -82.4)
INNER, OUTER, WATERLINE = 19.2, 19.85, 18.4            # radii of the rim and of the water
SHEET = 19.0                                          # the sheet goes on under the sloping edge: no tree on the rim
ISLAND = (606.0, -79.6)
CASCADE = math.radians(58)
EDGE = 'plaster_worn__b7d6d6'
LAWN = 'green_lawn'
SLAB, BED, EARTH = 'stone_plinth__a7a59c', 'stone_plinth__6f6c62', 'plain__5a5138'
WALK = 1.5


def polar(r, a):
    return CENTRE[0] + r * math.cos(a), CENTRE[1] + r * math.sin(a)


def beside(o, a):
    """The point `o` metres outside the axis of the ring walk, at a bearing `a` from the middle of the basin."""
    d, line = (math.cos(a), math.sin(a)), outline(RING)
    for p, q in zip(line, line[1:] + line[:1]):
        (px, pz), ex, ez = (p[0] - CENTRE[0], p[1] - CENTRE[1]), q[0] - p[0], q[1] - p[1]
        turn = d[0] * ez - d[1] * ex
        if abs(turn) > 1e-9:
            r, t = (px * ez - pz * ex) / turn, (px * d[1] - pz * d[0]) / turn
            if r > 0 and -1e-9 <= t <= 1 + 1e-9:
                return polar(r + o, a)
    raise ValueError('the ring walk is open')


def level(grade):
    """Top of the rim: a low kerb over the highest ground beside it."""
    return max(grade(*polar(r, 2 * math.pi * k / 72)) for k in range(72) for r in (OUTER, 20.2)) + .13


def basin(m, grade, top):
    """Rim, sloping edge, the sheet of water 21 cm below the rim, and the grass between the rim and the walk."""
    sides = 72 if m.full else 24
    angle = [2 * math.pi * k / sides for k in range(sides + 1)]

    def band(mat, r0, y0, r1, y1, out):
        for a, b in zip(angle, angle[1:]):
            mid = (a + b) / 2
            pts = [(polar(r, t)[0], y, polar(r, t)[1]) for r, y, t in ((r0, y0, a), (r0, y0, b), (r1, y1, b), (r1, y1, a))]
            m.face(mat, pts, (out * math.cos(mid), 1 if out <= 0 else 0, out * math.sin(mid)))
    low = min(grade(*polar(r, a)) for a in angle for r in (WATERLINE, OUTER))
    band(CAP, INNER, top, OUTER, top, 0)
    band(CAP, OUTER, top, OUTER, low - .8, 1)
    band(CAP, INNER, top, INNER - .02, top - .08, -1)
    band(EDGE, INNER - .02, top - .08, WATERLINE - .15, top - .245, -1)
    for a, b in zip(angle, angle[1:]):
        rows = [[(OUTER - .03, top - .15), (min(21.4, math.dist(CENTRE, beside(-1.65, t))), None)] for t in (a, b)]
        pts = [(p[0], y or grade(*p) + .03, p[1]) for t, row in zip((a, b), rows) for r, y in row for p in [polar(r, t)]]
        m.face(LAWN, [pts[0], pts[1], pts[3]], UP)
        m.face(LAWN, [pts[0], pts[3], pts[2]], UP)
    sheet(m, CENTRE, SHEET, top - .21)
    for k in range(24):
        a, b = (polar((INNER + OUTER) / 2, 2 * math.pi * (k + j) / 24) for j in (0, 1))
        m.solid(a, b, .4, low - .8, top + .9)


def walk_beyond():
    """Distance from the middle of the basin at which the cascade meets the upper walk."""
    return min((k * .1 for k in range(300, 700)), key=lambda r: off(polar(r, CASCADE), outline(UPPER)))


def cascade(m, grade, rim):
    """Platform of the upper walk with its head wall, the channel between two slopes of slabs, the bed and the spout."""
    d, n = (math.cos(CASCADE), math.sin(CASCADE)), (-math.sin(CASCADE), math.cos(CASCADE))
    at = lambda r, s: (CENTRE[0] + d[0] * r + n[0] * s, CENTRE[1] + d[1] * r + n[1] * s)
    axis = walk_beyond()
    head, back, foot = axis - 7.4, axis - WALK - .8, 31.3
    top = max(grade(*at(r, s)) for r in (back, axis) for s in (-3.6, 0, 3.6)) + .06
    low = min(grade(*at(head - .4, s)) for s in (-3.6, 0, 3.6))
    m.box(RUBBLE, at((head + back) / 2, 0), n, 3.7, (back - head) / 2, low - 1, top - .1, top='floor_' + SLAB)
    m.box('floor_' + SLAB, at((head + back) / 2 - .1, 0), n, 3.82, (back - head) / 2 + .1, top - .1, top, bottom=True)
    m.deck(3.6, (*at(head + .1, 0), top), (*at(back, 0), top))
    m.box('plain__15130f', at(head - .01, -1.3), n, .5, .03, top - .72, top - .22, bottom=True)
    corners = [at(back - .5, -3.6), at(head + .1, -3.6), at(head + .1, 3.6), at(back - .5, 3.6)]
    for k, (a, b) in enumerate(zip(corners, corners[1:])):
        railing(m, a, b, top + .02, bays=6 if k == 1 else 4)
        m.solid(a, b, .15, low - 1, top)
    behind = at(axis + WALK + .95, -3.6), at(axis + WALK + .95, 3.6)
    railing(m, *behind, max(grade(*p) for p in behind) + .05)
    start = max(top - 1.0, low + .3)                     # the slabs begin under the mouth
    rows = [head - .25 - (head - .25 - foot) * k / 6 for k in range(7)]
    end = grade(*at(foot, 0)) + .3
    line = [max(start + (end - start) * k / 6, max(grade(*at(r, s)) for s in (-1.4, 0, 1.4)) + .12) for k, r in enumerate(rows)]
    for side in (-1, 1):
        coped(m, [(*at(r, side * 1.0), y) for r, y in zip(rows, line)], .42, lambda x, z: grade(x, z) - .9)
        wing = [(*at(head - .32, side * s), max(line[0] + .05, grade(*at(head - .32, side * s)) + .12)) for s in (1.5, 3.7)]
        coped(m, wing, .24, lambda x, z: grade(x, z) - .8)
    for k in range(6):
        pts = [(*at(rows[j], s), line[j] - .1) for j, s in ((k, -.6), (k, .6), (k + 1, .6), (k + 1, -.6))]
        m.face(BED, [(x, y, z) for x, z, y in pts], UP)
    bed(m, grade, at)
    spout(m, grade, rim, at, d)


def bed(m, grade, at):
    """Kerb behind the walk, earth up to the slope, grasses and junipers; the channel ends in it in two steps."""
    turn = lambda s: CASCADE + s / 28.3
    front = [beside(1.98, turn(s)) for s in (-7.5, -5, -2.5, 0, 2.5, 5, 7.5)]
    top = max(grade(*p) for p in front) + .36
    ends = [beside(4.4, turn(s)) for s in (-8.6, 8.6)]
    coped(m, [(*p, max(top, grade(*p) + .15)) for p in (ends[0], *front, ends[1])], .2, lambda x, z: grade(x, z) - .9)
    soil = lambda p: max(top - .1, grade(*p) + .05)
    rows = [[beside(o, turn((k - 7) * 1.09)) for k in range(15)] for o in (2.05, 2.7, 3.4, 4.2, 5.0)]
    for near, far in zip(rows, rows[1:]):
        for quad in zip(near, near[1:], far[1:], far):
            pts = [(p[0], soil(p), p[1]) for p in quad]
            m.face(EARTH, pts[:3], UP)
            m.face(EARTH, [pts[0], *pts[2:]], UP)
    along = math.cos(CASCADE), math.sin(CASCADE)
    for r, half, wide, y in ((30.75, .4, 1.5, top + .17), (29.5, .7, 1.35, top + .06)):
        m.box(RUBBLE, at(r, 0), along, half - .04, wide - .05, top - 1.2, y - .09)
        m.box(CAP, at(r, 0), along, half, wide, y - .1, y, bottom=True)
    m.box(BED, at(29.4, 0), along, .55, .4, top - .2, top + .09)
    for k, (o, s, h) in enumerate(((3.5, -3.2, 2.3), (3.1, -5.2, 1.7), (3.6, 3.0, 2.3), (3.0, -2.3, 1.4), (3.8, -4.5, 1.9))):
        p = beside(o, turn(s))
        tuft(m, p, soil(p), h, 60 + k)
    for k, (o, s, r) in enumerate(((3.0, 4.4, .75), (3.5, 5.4, .8), (2.95, 6.3, .7), (3.8, 7.0, .65), (3.2, -6.7, .7),
                                   (3.9, 4.2, .7))):
        p = beside(o, turn(s))
        heap(m, p, soil(p), r, .55, 80 + k)


def spout(m, grade, rim, at, d):
    """Stone block with a notch, over the rim of the basin."""
    y, low = rim + .14, min(grade(*at(r, 0)) for r in (18.7, 19.5, 21)) - .8
    for s in (-.98, .98):
        m.box(RUBBLE, at(19.85, s), d, 1.1, .42, low, y - .09)
        m.box(CAP, at(19.85, s), d, 1.17, .48, y - .1, y, bottom=True)
    m.box(RUBBLE, at(20.1, 0), d, .85, .57, low, y - .2, top=BED)
    m.box(CAP, at(20.75, 0), d, .27, .49, y - .19, y - .025)


def terrace(m, grade):
    """The eastern stairs, 21 steps (map): two flights from the upper walk, a landing over the basin, stairs to its sides."""
    top, foot = outline(STAIR)
    d, n = side_of(foot, top)
    at = lambda o, s: (foot[0] + d[0] * o + n[0] * s, foot[1] + d[1] * o + n[1] * s)
    reach, near, far, half = math.dist(foot, top) - WALK, 1.75, 4.35, 2.8
    ring, high = grade(*foot), grade(*top) + .05
    y = ring + max(.6, min(1.2, (high - ring) * .4))
    ground = lambda o0, o1: max(grade(*at(o0 + (o1 - o0) * k / 6, s)) for k in range(7) for s in (-1.4, 0, 1.4)) + .05
    run = max(.7, min(2.6, (high - y) / .16 / 2 * .35))
    rest = far + 1.4 + run                               # the landing between the flights
    last = reach - 1.0 - run
    middle = min(high, max(y + (high - y) / 2, ground(rest, last)))
    low = min(grade(*at(o, s)) for o in (near, far) for s in (-half, half)) - .9
    m.box(SLAB, at((near + far) / 2, 0), n, half, (far - near) / 2, low, y, top='floor_' + SLAB)
    m.box(SLAB, at(near, 0), n, half + .02, .07, y - .12, y + .05, bottom=True)
    railing(m, at(near + .12, -half + .1), at(near + .12, half - .1), y + .05)
    m.solid(at(near + .3, -half), at(near + .3, half), .3, low, y - .1)
    m.deck((far - near) / 2, (*at((near + far) / 2, -half), y), (*at((near + far) / 2, half), y))
    for o0, o1, level_ in ((far, rest - run, y), (rest, last, middle), (last + run, reach + .6, high)):
        foot_ = min(grade(*at(o, s)) for o in (o0, o1) for s in (-1.45, 1.45)) - .8
        m.box(SLAB, at((o0 + o1) / 2, 0), d, (o1 - o0) / 2, 1.45, min(foot_, level_ - .5), level_, top='floor_' + SLAB)
        m.deck(1.45, (*at(o0, 0), level_), (*at(o1, 0), level_))
    flight(m, SLAB, at(rest - run, 0), at(rest, 0), 1.45, y, middle, grade=grade)
    flight(m, SLAB, at(last, 0), at(last + run, 0), 1.45, middle, high, grade=grade)
    for side in (-1, 1):
        end = at(3.05, side * (half + 2.2))
        flight(m, SLAB, end, at(3.05, side * half), 1.15, grade(*end) + .02, y, grade=grade)
        wing(m, grade, at, side, y, far + .25, half)
        steps = ((far + .2, y), (rest - run, y), (rest, middle), (last, middle), (last + run, high), (reach - .3, high))
        coped(m, [(*at(o, side * 1.68), max(h, grade(*at(o, side * 1.68))) + .3) for o, h in steps], .18,
              lambda x, z: grade(x, z) - .9)


def wing(m, grade, at, side, y, o, half):
    """Retaining wall from the back of the landing down to the walk."""
    start, corner = at(o, side * 1.9), at(o, side * (half + 2.4))
    a = math.atan2(corner[1] - CENTRE[1], corner[0] - CENTRE[0])
    out = math.dist(corner, CENTRE) - math.dist(beside(0, a), CENTRE)
    south = side * at(0, 1)[1] > side * at(0, 0)[1]
    sweep, n = (5.2 if south else 9.5) / 28.5, 8
    turn = sweep if south else -sweep
    line = [start, corner] + [beside(out + (2.05 - out) * k / n, a + turn * k / n) for k in range(1, n + 1)]
    end = grade(*line[-1]) + .3
    tops = [y + .42, y + .3] + [y + .3 + (end - y - .3) * k / n for k in range(1, n + 1)]
    bank = lambda p: max(grade(*(CENTRE[i] + (p[i] - CENTRE[i]) * k for i in (0, 1))) for k in (1, 1.015, 1.03))
    coped(m, [(*p, max(h, bank(p) + .12)) for p, h in zip(line, tops)], .2, lambda x, z: grade(x, z) - .9)


def cheeks_west(m, grade):
    """Terracotta cheeks of the western stairs, which the map draws."""
    top, _, foot = outline(WEST)
    d, n = side_of(top, foot)
    reach = math.dist(top, foot) - WALK - .35
    for side in (-1, 1):
        pts = [(top[0] + d[0] * (1.8 + (reach - 1.8) * k / 5) + n[0] * side * 1.8,
                top[1] + d[1] * (1.8 + (reach - 1.8) * k / 5) + n[1] * side * 1.8) for k in range(6)]
        coped(m, [(*p, grade(*p) + .36) for p in pts], .17, lambda x, z: grade(x, z) - .8, wall=CAP)


class Clear:
    """Whether a place is free of every mapped way and of the pieces built here."""

    def __init__(self):
        found = [(outline(i), e['geometry']) for i, e in ways().items() if 'highway' in e.get('tags', {})]
        lines = [p + p[:1] if g[0] == g[-1] else p for p, g in found if len(p) > 1]
        self.paths = [p for p in lines if off(CENTRE, p) < 75]
        self.kept = [([polar(18, CASCADE), polar(48, CASCADE)], 4.6), (outline(STAIR), 4), (outline(WEST), 2.6),
                     ([beside(3, .29 + k / 9) for k in range(-5, 4)], 1.6),
                     ([beside(3, CASCADE + k / 10) for k in range(-3, 4)], 1.6)]

    def __call__(self, p, half=.4):
        return all(off(p, line) > WALK + half for line in self.paths) and all(off(p, line) > r for line, r in self.kept)


def furniture(m, grade):
    """Benches, bins and low lights outside the ring walk; lamps and benches along the upper walks."""
    clear = Clear()
    for k in range(44):
        a = 2 * math.pi * (k + .5) / 44
        c, along = beside(2.15, a), (-math.sin(a), math.cos(a))
        ends = [(c[0] + along[0] * s, c[1] + along[1] * s) for s in (-1.25, 1.25)]
        if all(clear(p, .2) for p in ends):
            seat(m, c, max(grade(*p) for p in ends), along)
        gap = beside(2.15, a + math.pi / 44)
        if k % 2 and clear(gap):
            (bin_ if k % 4 == 1 else bollard)(m, gap, grade(*gap))
    for way in (UPPER, 1254563160, 1254563161, 1254563162):
        for k, (p, d) in enumerate(stations(outline(way), 6.5)):
            n = (-d[1], d[0])
            sign = 1 if math.dist((p[0] + n[0], p[1] + n[1]), CENTRE) > math.dist(p, CENTRE) else -1
            c = (p[0] + n[0] * sign * 2.3, p[1] + n[1] * sign * 2.3)
            if not clear(c):
                continue
            if k % 2:
                ends = [(c[0] + d[0] * s, c[1] + d[1] * s) for s in (-1.25, 1.25)]
                if all(clear(e, .2) for e in ends):
                    seat(m, c, max(grade(*e) for e in ends), d)
            else:
                lamp(m, c, grade(*c))


def bushes(m, grade):
    """Round shrubs on the bank beside the western stairs and the cascade."""
    for x, z, r, h, mat in ((584.6, -87.3, 1.5, 1.7, 'plain__8b9a3a'), (585.4, -78.6, 1.4, 1.5, 'plain__55702f'),
                            (641.2, -52.0, 1.1, 1.1, JUNIPER), (628.6, -46.4, 1.1, 1.2, 'plain__6d8434')):
        if m.full:
            bush(m, (x, z), h * 1.15)
        else:
            leaves(m, (x, z), grade(x, z) - .25, r, h, mat)


def build(m, grade):
    top = level(grade)
    basin(m, grade, top)
    island(m, ISLAND, top - .21)
    plume(m, ISLAND, top + .79, top - .21)
    cascade(m, grade, top)
    terrace(m, grade)
    cheeks_west(m, grade)
    bushes(m, grade)
    if m.full:
        furniture(m, grade)


SIGHTS = {'hunski-krynytsi': Sight('Парк «Гунські криниці»', BASIN, build, replaces=(BASIN, WATER_WAY, STAIR), reach=40)}
