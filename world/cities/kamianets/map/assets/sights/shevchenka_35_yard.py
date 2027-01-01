"""Before number 37: a level terrace behind a low rubble wall with a whitened top, stairs between two slanting cheeks, a lawn that
falls to the street, irises, hostas, an oval flower bed, a stump (a-ohi-20a/04 of 2017, a-shev-37/03 of 2016)."""
import math

from shevchenka_17_kit import floor
from shevchenka_35_front import INNER, LONG, PORCH, WING
from sight_kit import UP, flight, lathe, leaves, sprout

RUBBLE, CAP, ASPHALT = 'limestone_slab__8d877a', 'plaster_worn__e4e2dc', 'stone_plinth__8b8a86'
CONCRETE, KERB, SOIL = 'stone_plinth__97948d', 'stone_plinth__8d8379', 'plain__4b3b2e'
LEVEL = -.68                                                # the terrace, under the plinth top
NEAR, FAR = 2.76, 3.12                                      # the wall of the terrace, metres before the front
STAIR, CHEEK, END = (14.95, 16.85), .35, 7.0                # the stairs before the door
LAWN = 6.9


def yard(m, f, grade):
    ground = lambda s, o: grade(*f.at(s, o)) - f.y
    terrace(m, f)
    stairs(m, f, grade, ground)
    for a, b in ((-.4, STAIR[0] - CHEEK), (STAIR[1] + CHEEK, LONG)):
        floor(m, f, grade, 'green_lawn', a, b, FAR + .02, LAWN, .05, 2 if m.full else 5)
        count = round((b - a) / 2.4) if m.full else 3
        for k in range(count):
            p, q = (a + (b - a) * i / count for i in (k, k + 1))
            m.beam(KERB, f.p(p, ground(p, LAWN) + .05, LAWN + .08), f.p(q, ground(q, LAWN) + .05, LAWN + .08), .16, .3)
    floor(m, f, grade, 'floor_stone_plinth__8b8a86', -5.3, .38, -3.6, 2.7, .04, 2)
    if m.full:
        plants(m, f, ground)


def terrace(m, f):
    a, b = .4, LONG + .3
    f.block(m, RUBBLE, a, b, f.foot, LEVEL - .05, -INNER - .1, FAR - .04, sunk=False)
    f.block(m, ASPHALT, a - .01, b + .01, LEVEL - .05, LEVEL, -INNER - .1, FAR - .02, sunk=False)
    m.deck(NEAR / 2, (*f.at(a, NEAR / 2), f.y + LEVEL), (*f.at(b - .3, NEAR / 2), f.y + LEVEL))
    left, right = STAIR[0] - CHEEK, STAIR[1] + CHEEK
    for s0, s1, white in ((a, 6.0, True), (6.0, 9.0, False), (9.0, left, True), (right, b, True)):
        parapet(m, f, s0, s1, NEAR, FAR, white)
    parapet(m, f, b - .36, b, .15, NEAR, True)


def parapet(m, f, s0, s1, o0, o1, white):
    """`white`: a whitewashed slab lies on it; the middle piece has lost its slab."""
    top = LEVEL + (.24 if white else .2)
    f.block(m, RUBBLE, s0, s1, f.foot, top, o0, o1, sunk=False)
    if white:
        f.block(m, CAP, s0 - .03, s1 + .03, top, top + .08, o0 - .04, o1 + .05, sunk=False)
    along = s1 - s0 > o1 - o0
    middle = (o0 + o1) / 2 if along else (s0 + s1) / 2
    ends = ((s0, middle), (s1, middle)) if along else ((middle, o0), (middle, o1))
    m.solid(f.at(*ends[0]), f.at(*ends[1]), .18, f.y + f.foot, f.y + top + .08)


def stairs(m, f, grade, ground):
    middle, half = sum(STAIR) / 2, (STAIR[1] - STAIR[0]) / 2
    low = ground(middle, END) + .04
    if m.full:
        flight(m, CONCRETE, f.at(middle, FAR - .02), f.at(middle, END), half, f.y + LEVEL, f.y + low, .16, grade)
    else:                                                   # from afar one slope between the cheeks
        ramp = [f.p(s, y, o) for s, y, o in ((STAIR[0], LEVEL, FAR - .02), (STAIR[1], LEVEL, FAR - .02), (STAIR[1], low, END),
                                             (STAIR[0], low, END))]
        m.face(CONCRETE, ramp, UP)
        f.block(m, CONCRETE, *STAIR, low - .6, low, END - .2, END + .01)
    m.deck(half, (*f.at(middle, NEAR - .4), f.y + LEVEL), (*f.at(middle, FAR + .1), f.y + LEVEL))
    end = END + .35
    for s0, s1 in ((STAIR[0] - CHEEK, STAIR[0]), (STAIR[1], STAIR[1] + CHEEK)):
        line = [(NEAR, LEVEL + .3), (FAR + .15, LEVEL + .28), (end, low + .2)]
        for (o0, y0), (o1, y1) in zip(line, line[1:]):
            foot = min(ground(s0, end), ground(s1, end)) - .6
            top = [f.p(s, y, o) for s, y, o in ((s0, y0, o0), (s1, y0, o0), (s1, y1, o1), (s0, y1, o1))]
            m.face(CONCRETE, top, UP)
            for s, sign in ((s0, -1), (s1, 1)):
                out = (f.f.d[0] * sign, 0, f.f.d[1] * sign)
                m.face(RUBBLE, [f.p(s, foot, o0), f.p(s, foot, o1), f.p(s, y1 - .08, o1), f.p(s, y0 - .08, o0)], out)
                m.face(CAP, [f.p(s, y0 - .08, o0), f.p(s, y1 - .08, o1), f.p(s, y1, o1), f.p(s, y0, o0)], out)
            m.solid(f.at((s0 + s1) / 2, o0), f.at((s0 + s1) / 2, o1), CHEEK / 2, f.y + foot, f.y + (y0 + y1) / 2)
        f.shape(m, RUBBLE, [(s0, foot), (s1, foot), (s1, low + .2), (s0, low + .2)], end)


def plants(m, f, ground):
    green = ('plain__5d7f45', 'plain__4d7238', 'plain__6c8f4c')
    for k in range(84):                                     # irises along the wall and on the bank beside the stairs
        north = k < 40
        s = 9.4 + 5.0 * (k * .618 % 1) if north else 17.8 + 9.5 * (k * .618 % 1)
        o = FAR + .25 + (.5 if north else 1.2) * (k * .382 % 1)
        c = f.at(s, o)
        sprout(m, green[k % 3], c, f.y + ground(s, o), .15, .5 + .07 * (k % 4), 4, k)
        if not north and k % 4 == 0:
            sprout(m, ('plain__b9b4dc', 'plain__8d4a4a')[k % 2], c, f.y + ground(s, o) + .52, .08, .16, 4, k)
    for k, o in enumerate((3.9, 4.7, 5.6, 6.5)):            # hostas along the cheek
        s = STAIR[0] - CHEEK - .42
        for turn in (0, 1.3):
            sprout(m, 'plain__79a544', f.at(s, o), f.y + ground(s, o), .36 - .06 * turn, .26 + .1 * turn, 7, k + turn)
    bed(m, f, ground)
    c = f.at(4.0, 5.9)
    y = f.y + ground(4.0, 5.9)
    lathe(m, 'wood_raw__5d4c3b', c, y, [(.52, -.2), (.42, .05), (.4, .3)], 11)
    lathe(m, 'wood_raw__a18a68', c, y, [(.4, .3), (.01, .31)], 11)


def bed(m, f, ground):
    """The oval bed: marigolds on its rim, petunias and pansies inside."""
    s0, o0, a, b = 11.4, 5.35, 1.75, 1.2
    ring = [(s0 + a * math.cos(t), o0 + b * math.sin(t)) for t in (2 * math.pi * k / 16 for k in range(16))]
    middle = f.p(s0, ground(s0, o0) + .17, o0)
    points = [f.p(s, ground(s, o) + .06, o) for s, o in ring]
    for p, q in zip(points, points[1:] + points[:1]):
        m.face(SOIL, [p, q, middle], UP)
    paint = ('plain__c2283f', 'plain__c8487e', 'plain__5b3f8f', 'plain__e6e1e4')
    for k in range(64):
        rim = k < 26
        t = 2 * math.pi * k / 26 if rim else 2.4 * k
        r = .9 + .05 * (k % 2) if rim else .78 * math.sqrt((k - 25.5) / 38)
        s, o = s0 + a * r * math.cos(t), o0 + b * r * math.sin(t)
        y = f.y + ground(s, o) + .06 + .1 * (1 - r)
        sprout(m, 'plain__4f7a37', f.at(s, o), y, .12, .1, 4, k)
        sprout(m, 'plain__e07a1f' if rim else paint[k * 7 // 5 % 4], f.at(s, o), y + .06, .09, .09, 4, k + .7)
    for k in range(3):
        c = (s0 - 1.0 + k, o0)
        leaves(m, f.at(*c), f.y + ground(*c) + .08, .26, .2, 'plain__4c6b34')


def solids(m, f, sides, gate):
    """Walls that nobody passes; the gate is closed."""
    lines = (((0, -.3), (WING, -.3)), ((WING, -INNER - .3), (PORCH[0], -INNER - .3)), ((PORCH[0], -.4), (PORCH[1], -.4)),
             ((PORCH[1], -INNER - .3), (LONG - WING, -INNER - .3)), ((LONG - WING, -.3), (LONG, -.3)))
    for a, b in lines:
        m.solid(f.at(*a), f.at(*b), .3, f.y + f.foot, f.y + 5)
    for w in sides:
        w.solid(m, 0, w.length, 5)
    m.solid(gate.at(0), gate.at(gate.length), .1, f.y + f.foot, f.y + 2.4)
