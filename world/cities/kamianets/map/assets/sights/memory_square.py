"""Memory Square (Skver Pamiati): the round fountain, the double stairs with the sunburst fountain and the
memorial to the fallen of the Afghan war.

From photographs: a low round basin with a flared concrete wall, a rounded rim, a heap of stones and one jet
some 4.7 m high, bands of pale and red paving round it and on to the stairs (memory_square_stairs.py); a white sunburst
with a gilded mask over a bowl; a low rubble wall that bends round the lawn, a paved walk at its foot, slats for sitting
on it, black lanterns behind it; the stele on three broad round red steps.
guess: all exact heights, the course of the rubble wall and where the slats lie, the two flower beds.
INTEGRATION: the real square is level and the hill behind it steep, the terrain model has smeared both into one slope:
`pads` of the map's site.json have to level the square at 51.2 m and to raise the hill behind the stairs. ground.json
here holds the ground with that pad.
"""
import math

import memory_square_parts as parts
from memory_square_parts import PAVED, draped, egg, tube, wedge
from memory_square_stairs import stairs
from sight_kit import Frame, Sight, annulus, circle, lantern, leaves, ring

FOUNTAIN, BASIN = (448.0, -178.65), 3.85
MEMORIAL = (461.4, -178.0)
STAIRS, ALONG = (449.94, -191.77), (.9702, .2423)        # middle of the foot; along the front, to the right
REACH, COURT = 9.6, 5.8                                  # radius of the paving, half the width of the court
WALL = [(455.6, -190.3), (466, -188), (474.5, -183.5), (479.5, -176), (481.6, -168), (481.6, -160.5)]
CONCRETE, RIM = 'plaster_worn__cdc6b6', 'plaster_worn__d6d1c5'
PALE, RED = 'floor_cobble_setts__b3aba0', 'floor_cobble_setts__b98579'
RISER, TREAD = 'brick_red__c58d7f', 'floor_cobble_setts__c0978a'
RUBBLE, COPING = 'stone_rubble__b8b09f', 'stone_plinth__bdb6a6'
WATER, FOAM, SEAT = 'water__4f7f86', 'plain__eef4f6', 'wood_planks__6a4a34'


def tier(m, grade, c, r, inner, top, riser, tread, sides=40):
    """A round step: solid where it stands higher over the ground than a person steps."""
    sides = sides if m.full else 16
    edge = circle(c, r, sides)
    low = min(grade(*p) for p in edge) - .8
    ring(m, riser, c, [(r + .02, low), (r, top)], sides)
    annulus(m, tread, c, inner, r, top, sides)
    for k in range(4):
        d = (math.cos(math.pi * k / 4) * r, math.sin(math.pi * k / 4) * r)
        m.deck(round(r * .414, 2), (c[0] - d[0], c[1] - d[1], top), (c[0] + d[0], c[1] + d[1], top))
    guard = circle(c, r - .1, 16)
    for a, b in zip(guard, guard[1:] + guard[:1]):
        if top - min(grade(*a), grade(*b)) > .45:
            m.solid(a, b, .1, low, top - .02)


def fountain(m, grade):
    c, sides = FOUNTAIN, 48 if m.full else 20
    base = max(grade(*p) for p in circle(c, BASIN + .7, 24)) + .22       # 11 cm over the paving
    tier(m, grade, c, BASIN + .7, BASIN - .1, base, COPING, RED, 48)
    rim, r = base + .56, BASIN
    ring(m, CONCRETE, c, [(r + .12, base - .1), (r + .08, base + .02), (r - .08, rim - .15)], sides)
    ring(m, RIM, c, [(r - .08, rim - .15), (r + .03, rim - .13), (r + .06, rim - .07), (r + .02, rim)], sides)
    annulus(m, RIM, c, r - .42, r + .02, rim, sides)
    inside = circle(c, r - .42, sides)
    for a, b in zip(inside, inside[1:] + inside[:1]):
        m.face('plaster_worn__a9cdca', [(a[0], rim, a[1]), (b[0], rim, b[1]), (b[0], rim - .3, b[1]), (a[0], rim - .3, a[1])],
               (c[0] - a[0], 0, c[1] - a[1]))
    m.lid(WATER, inside, rim - .17)
    m.round_solid(c, r, base - .5, rim + .5)
    for k in range(17 if m.full else 5):
        a, q = k * 2.4, .28 + .055 * (k % 9) * 1.6
        size = .2 + .05 * (k * 7 % 4)
        egg(m, 'stone_plinth__a39c8c', (c[0] + q * math.cos(a), rim - .16, c[1] + q * math.sin(a)), (size, size * .6, size * .8))
    jet(m, c, rim - .1)


def jet(m, c, y):
    """Thin strands of water that rise close together and fall back round the nozzle."""
    count = 34 if m.full else 6
    for k in range(count):
        turn, share = k * 2.399, (k + .5) / count
        high, wide = 4.7 - 2.1 * share, .1 + .6 * share
        rows = []
        for q in range(7 if m.full else 4):
            t = q / (6 if m.full else 3)
            out = wide * t
            fall = (1 - t * 1.62) ** 2 if t * 1.62 < 1 else ((t * 1.62 - 1) / .75) ** 2 * (.35 + .65 * share)
            h = high * (1 - fall)
            thick = .034 - .027 * t if m.full else .06
            rows.append((c[0] + math.cos(turn) * out, y + max(h, 0), c[1] + math.sin(turn) * out, thick))
        tube(m, FOAM, rows, 3)


def paving(m, grade, f):
    """Bands round the basin over the mapped ring path, and one court from there to the foot of the stairs."""
    sides, c, wide = 72 if m.full else 28, FOUNTAIN, .5 if m.full else 1.3
    for r0, r1, mat in ((BASIN + .6, 6.4, PALE), (6.4, 7.6, RED), (7.6, REACH, PALE)):
        a, b = circle(c, r0, sides), circle(c, r1, sides)
        draped(m, mat, grade, [[a[k], a[k - 1], b[k - 1], b[k]] for k in range(sides)], PAVED + .025)
    far = lambda s: next(o / 20 for o in range(400) if math.dist(f.at(s, o / 20), c) < REACH - .05)      # just under the rings
    count = round(2 * COURT / wide)
    for k in range(count):
        s0, s1 = (COURT * (2 * q / count - 1) for q in (k, k + 1))
        t0, t1 = far(s0), far(s1)
        for mat, o0, o1 in ((PALE, 0, 2.2), (RED, 2.2, 4.4), (PALE, 4.4, 20)):
            p, q, u, v = min(o0, t0), min(o0, t1), min(o1, t0), min(o1, t1)
            if u > p or v > q:
                draped(m, mat, grade, [[f.at(s0, p), f.at(s1, q), f.at(s1, v), f.at(s0, u)]])


def rounded(points, times):
    """The line with its corners cut (Chaikin)."""
    for _ in range(times):
        mix = lambda a, b, t: tuple(p + (q - p) * t for p, q in zip(a, b))
        points = points[:1] + [mix(a, b, t) for a, b in zip(points, points[1:]) for t in (.25, .75)] + points[-1:]
    return points


def low_wall(m, grade):
    """The rubble wall round the lawn, a paved walk with a curb at its foot, slats on it, lanterns behind it."""
    line = rounded(WALL, 3 if m.full else 1)
    pieces = [Frame(a, b) for a, b in zip(line, line[1:])]                        # outwards: towards the lawn
    outs = [pieces[0].n] + [tuple((p + q) / 2 for p, q in zip(f.n, g.n)) for f, g in zip(pieces, pieces[1:])] + [pieces[-1].n]
    edge = lambda k, o: (line[k][0] + outs[k][0] * o, line[k][1] + outs[k][1] * o)
    tops = [max(grade(*edge(k, .5)) + .55, grade(*edge(k, 0)) + .4, grade(*edge(k, -.5)) + .15) for k in range(len(line))]
    for k, f in enumerate(pieces):
        y = tops[k], tops[k + 1]
        foot = min(grade(*f.a), grade(*f.b)) - .8
        wedge(m, RUBBLE, f.a, f.b, (foot, foot), y, .22)
        wedge(m, COPING, f.a, f.b, y, (y[0] + .08, y[1] + .08), .27)
        m.solid(f.a, f.b, .24, foot, max(y) + .1)
        draped(m, PALE, grade, [[edge(k, .2), edge(k + 1, .2), edge(k + 1, 1.85), edge(k, 1.85)]])
        curb(m, grade, edge(k, 1.9), edge(k + 1, 1.9))
        if m.full and k in (len(pieces) - 9, len(pieces) - 8, len(pieces) - 5, len(pieces) - 4):
            for o in (-.17, 0, .17):
                a, b = f.p(-f.length / 2 + .05, y[0] + .13, o), f.p(f.length / 2 - .05, y[1] + .13, o)
                m.beam(SEAT, a, b, .13, .05)
    for x, z, arms in ((461, -191.2, 1), (471.5, -187.6, 2), (481.8, -179, 1), (483.6, -167, 1)):
        lantern(m, (x, z), grade(x, z), arms, 0, 3.8)
        m.solid((x - .1, z), (x + .1, z), .1, grade(x, z), grade(x, z) + 3)


def curb(m, grade, a, b, over=.13):
    """A kerbstone that keeps to the ground: pieces of about a metre."""
    f = Frame(a, b)
    count = max(1, round(f.length)) if m.full else max(1, round(f.length / 2))
    for k in range(count):
        p, q = (f.at(f.length * (t / count - .5)) for t in (k, k + 1))
        y = parts.drawn(grade, *p), parts.drawn(grade, *q)
        wedge(m, COPING, p, q, (y[0] - .3, y[1] - .3), (y[0] + over, y[1] + over), .05)


def memorial(m, grade):
    """Three round red steps and the stele, its front to the south-west."""
    c = MEMORIAL
    base = max(grade(*p) for p in circle(c, 3.6, 24)) + .1
    for k, (r, inner) in enumerate(((3.6, 2.55), (2.65, 1.6), (1.7, .01))):
        tier(m, grade, c, r, inner, base + .15 * (k + 1), RISER, TREAD)
    y, n = base + .45, (-.7071, .7071)
    middle = (c[0] + n[0] * .3, c[1] + n[1] * .3)
    f = Frame((middle[0] - n[1], middle[1] + n[0]), (middle[0] + n[1], middle[1] - n[0]))
    parts.stele(m, f, y)
    m.solid(f.at(-.75, -.4), f.at(.6, -.4), .55, y - 1, y + 6.8)
    if m.full:
        parts.wreaths(m, f, y)


def flower_beds(m, grade):
    """Two beds beside the path to the street."""
    for a, b in (((464.9, -162.6), (470.9, -158.3)), ((474.1, -164.0), (478.8, -160.8))):
        f = Frame(a, b)
        h = f.length / 2
        y = lambda s, o: parts.drawn(grade, *f.at(s, o))
        corners = [f.at(s, o) for s, o in ((-h, -.8), (h, -.8), (h, .8), (-h, .8))]
        for p, q in zip(corners, corners[1:] + corners[:1]):
            curb(m, grade, p, q)
        n = round(f.length / .45) if m.full else 3
        for k in range(n * 3 if m.full else n):
            s, o = (k // 3, (k % 3 - 1) * .5) if m.full else (k, 0)
            s = f.length * ((s + .5) / n - .5)
            c = f.at(s, o)
            leaves(m, c, y(s, o) - .05, .26 if m.full else .8, .24 + .05 * (k % 2))
            if m.full:
                egg(m, parts.WREATHS[k * 5 % 4], (c[0], y(s, o) + .2, c[1]), (.12, .07, .12), sides=5, rows=3)


def build(m, grade):
    (x, z), (dx, dz) = STAIRS, ALONG
    f = Frame((x - dx * 5, z - dz * 5), (x + dx * 5, z + dz * 5))
    fountain(m, grade)
    paving(m, grade, f)
    stairs(m, grade, f)
    low_wall(m, grade)
    memorial(m, grade)
    flower_beds(m, grade)


SIGHTS = {'memory-square': Sight(
    "Сквер Пам'яті: фонтан, сходи й пам'ятник", 439646252, build, replaces=(439646252,), reach=45)}
