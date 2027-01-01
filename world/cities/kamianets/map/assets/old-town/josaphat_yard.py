"""Before Saint Josaphat's church: the bell gate at the left end of its front, the pink fence that sweeps up
to the two gate posts with statues, the stairs from the west and the rubble wall with the Mother of God.

Lines are given as (s, o) of the church front: s metres to the west of its middle, o metres towards the street.
The ground of the map climbs to the east, where in life the square is almost flat: the fence follows it, and
the few steps to the gate from the east lie under the grass.
A guess: the length of the rubble wall left of the bell gate, the rail and the leaves of the gate.
"""
import math

import old_roofs
from town_kit import IRON, RUBBLE, STATUE, UP, WHITE, DOWN, Frame, Hole, lathe, statue

PINK, SHINGLE, BRONZE = 'plaster_worn__d3b5a3', 'wood_shingle__6d6459', 'metal_painted__5a4a2c'
COPING, STEP, SAND = 'stone_plinth__938c7c', 'stone_plinth__a39c8c', 'stone_plinth__cbb684'
PLATFORM = 49.75
POST, LINE = 2.1, 8.5                                     # the gate posts: metres from the middle, from the front


def ribbon(m, mat, points, half, low, high, under=False):
    """A wall along a broken line; `low` and `high` are heights at its points."""
    sides = []
    for k, p in enumerate(points):
        near = [Frame(a, b).n for a, b in ((points[max(k - 1, 0)], p), (p, points[min(k + 1, len(points) - 1)])) if a != b]
        n = (sum(v[0] for v in near), sum(v[1] for v in near))
        size = math.hypot(*n) ** 2 / len(near)
        sides.append([(p[0] + n[0] * e * half / size, p[1] + n[1] * e * half / size) for e in (1, -1)])
    at = lambda k, e, y: (sides[k][e][0], y, sides[k][e][1])
    for k in range(len(points) - 1):
        n = Frame(points[k], points[k + 1]).out
        for e, out in ((0, n), (1, tuple(-v for v in n))):
            m.face(mat, [at(k, e, low[k]), at(k + 1, e, low[k + 1]), at(k + 1, e, high[k + 1]), at(k, e, high[k])], out)
        for y, out in ((high, UP), (low, DOWN))[:2 if under else 1]:
            m.face(mat, [at(k, 0, y[k]), at(k + 1, 0, y[k + 1]), at(k + 1, 1, y[k + 1]), at(k, 1, y[k])], out)
    for k, j in ((0, 1), (-1, -2)):
        out = (points[k][0] - points[j][0], 0, points[k][1] - points[j][1])
        m.face(mat, [at(k, 0, low[k]), at(k, 1, low[k]), at(k, 1, high[k]), at(k, 0, high[k])], out)


def bell_gate(m, grade, front):
    """Pink walls with white pilasters and two arched openings with bells, a hipped shingle roof."""
    f = Frame(front.at(-21.0, 9.6), front.at(-14.2, 9.6))
    half, deep = f.length / 2, 2.6
    corners = [f.at(s, o) for s in (-half, half) for o in (0, -deep)]
    low = min(grade(*p) for p in corners) - .8
    y = sum(grade(*p) for p in corners) / 4
    sill, eave = y + 1.85, y + 5.75
    holes = lambda depth: [Hole(s, sill, 1.65, 3.2, .5, back='open', deep=depth, trim=WHITE, sill=True)
                          for s in (-1.52, 1.52)]
    f.wall(m, PINK, -half, half, low, eave, 0, holes(deep))
    back = Frame(f.at(half, -deep), f.at(-half, -deep))
    back.wall(m, PINK, -half, half, low, eave, 0, holes(.02))
    for s in (-half, half):
        side = Frame(f.at(s, -deep), f.at(s, 0)) if s < 0 else Frame(f.at(s, 0), f.at(s, -deep))
        side.wall(m, PINK, -deep / 2, deep / 2, low, eave)
    for s in (-half + .5, 0, half - .5):
        for o0, o1 in ((0, .14), (-deep - .14, -deep)):
            f.block(m, WHITE, s - .4, s + .4, low, eave, o0, o1)
            wide = .06 if o0 == 0 else 0
            f.block(m, WHITE, s - .46, s + .46, low, sill + .1, o0 - .06 + wide, o1 + wide)
    f.block(m, WHITE, -half - .15, half + .15, eave - .22, eave, -deep - .2, .2)
    f.block(m, WHITE, -half - .3, half + .3, eave, eave + .16, -deep - .35, .35)
    for s in (-1.52, 1.52) if m.full else ():
        m.beam('wood_raw__5b4838', f.p(s - .8, sill + 2.45, -1.0), f.p(s + .8, sill + 2.45, -1.0), .16)
        m.beam(IRON, f.p(s, sill + 2.3, -1.0), f.p(s, sill + 2.65, -1.0), .3, .12)
        lathe(m, BRONZE, f.at(s, -1.0), sill + 1.4, [(.44, 0), (.35, .2), (.27, .65), (.2, .85), (.05, .95)], 10)
    plan = [f.at(s, o) for s, o in ((-half, 0), (half, 0), (half, -deep), (-half, -deep))]
    roof = old_roofs.Roof(plan, [(0, 0), (1, .72)], .75)
    for i, face in roof.faces():
        n = roof.sides[i][4]
        m.face(SHINGLE, [(x, eave + .72 + h, z) for x, h, z in face], (n[0] * .5, 1, n[1] * .5))
    edge = roof.outline()
    m.lid('wood_raw__5b4838', edge, eave + .17, DOWN)
    for a, b in zip(edge, edge[1:] + edge[:1]):
        g = Frame(a, b)
        g.wall(m, SHINGLE, -g.length / 2, g.length / 2, eave + .17, eave + .72 + roof.rise(-.75))
    m.solid(f.at(-half, -deep / 2), f.at(half, -deep / 2), deep / 2, low, eave + 1)
    # the old rubble wall that comes to the bell gate from the left
    points = [front.at(s, 8.0) for s in (-28.0, -25.6, -23.2, -21.0)]
    ground = [grade(*p) for p in points]
    ribbon(m, RUBBLE, points, .4, [g - 1 for g in ground], 
           [g + h for g, h in zip(ground, (2.7, 3.0, 2.9, 3.3))])
    m.solid(points[0], points[-1], .45, min(ground) - 1, max(ground) + 3)
    return f


def fence(m, points, low, high):
    """Pink wall with a white foot and coping, white framed panels on the street side."""
    ribbon(m, PINK, points, .2, low, [h - .1 for h in high])
    ribbon(m, WHITE, points, .26, [v - .02 for v in low], [v + .26 for v in low])
    ribbon(m, WHITE, points, .34, [h - .13 for h in high], [h + .05 for h in high], True)
    for a, b, ya, yb in zip(points, points[1:], high, high[1:]):
        m.solid(a, b, .3, min(low) - 1, max(ya, yb))


def framed(m, points, low, high, k, t):
    """A framed panel on the piece k of a fence, at the share t of its length."""
    f = Frame(points[k], points[k + 1])
    if f.n[1] > 0:
        f = Frame(points[k + 1], points[k])
        k0, k1 = k + 1, k
        t = 1 - t
    else:
        k0, k1 = k, k + 1
    s = f.length * (t - .5)
    at = lambda row, v: row[k0] + (row[k1] - row[k0]) * (v / f.length + .5)
    figure = lambda w, a, b: [(s - w, at(low, s - w) + a), (s + w, at(low, s + w) + a),
                              (s + w, at(high, s + w) - b), (s - w, at(high, s - w) - b)]
    f.shape(m, WHITE, figure(.48, 0, .12), .3, .1)
    f.shape(m, PINK, figure(.24, .42, .36), .335)


def swept(front, line, post, low, high, steps):
    """The last piece before a post climbs in a hollow curve. `line`: (s, o) from the far end to the post."""
    (s0, o0), (s1, o1) = line[-2], line[-1]
    n = 7 if steps else 3
    ways = [k / n for k in range(1, n + 1)]
    points = [front.at(*p) for p in line[:-1]] + [front.at(s0 + (s1 - s0) * t, o0 + (o1 - o0) * t) for t in ways]
    lows = low[:-1] + [low[-2] + (low[-1] - low[-2]) * t for t in ways]
    highs = high + [high[-1] + (post - high[-1]) * t ** 2.4 for t in ways]
    return points, lows, highs


def gate(m, grade, front):
    """Two posts with statues; one leaf of the iron gate stands open."""
    spots = [front.at(s, LINE) for s in (-POST, POST)]
    top = max(grade(*p) for p in spots) + 3.0
    for k, s in enumerate((-POST, POST)):
        y = grade(*spots[k]) - 1.0
        f = Frame(front.at(s - .5, LINE + .5), front.at(s + .5, LINE + .5))
        f.block(m, WHITE, -.5, .5, y, top, -1, 0)
        f.block(m, WHITE, -.6, .6, y, y + 1.35, -1.1, .1)
        for o0, o1 in ((0, .03), (-1.03, -1)):
            f.block(m, PINK, -.28, .28, y + 1.6, top - .3, o0, o1)
        inner = Frame(front.at(s + .5, LINE + .5), front.at(s + .5, LINE - .5))
        inner.block(m, PINK, -.28, .28, y + 1.6, top - .3, 0, .03)
        inner.block(m, PINK, -.28, .28, y + 1.6, top - .3, -1.03, -1)
        f.block(m, WHITE, -.6, .6, top, top + .14, -1.1, .1)
        f.block(m, WHITE, -.75, .75, top + .14, top + .32, -1.25, .25)
        statue(m, spots[k], top + .32, 2.7, look=front.n)
        if k == 0 and m.full:                             # the arm held out in blessing
            m.beam(STATUE, front.p(s + .3, top + 2.3, LINE + .05), front.p(s + .95, top + 2.65, LINE + .35), .2)
        m.solid(front.at(s - .55, LINE), front.at(s + .55, LINE), .55, y, top + 2.5)
    foot = max(grade(*front.at(0, LINE)), PLATFORM) + .06
    shut = Frame(front.at(.05, LINE), front.at(POST - .5, LINE))
    ajar = Frame(front.at(-POST + .55, LINE), front.at(-POST + .7, LINE - 1.5))
    for f in (shut, ajar):
        h = f.length / 2
        f.block(m, IRON, -h, h, foot, foot + 1.0, -.03, .03)
        f.block(m, IRON, -h, h, foot + 1.75, foot + 1.82, -.03, .03)
        for k in range(7 if m.full else 2):
            s = -h + 2 * h * k / (6 if m.full else 1)
            f.block(m, IRON, s - .025, s + .025, foot, foot + 2.0 + .5 * abs(s / h) ** 2, -.025, .025)
        m.solid(f.a, f.b, .08, foot - .5, foot + 2)
    return top


def terrace(m, grade, front):
    """The bowed rubble wall, the platform before the gate and the stairs that climb to it from the west."""
    points = [(-284.2, 317.7), (-285.6, 316.3), (-288.0, 315.3), (-291.0, 315.2), (-294.0, 315.9), (-296.8, 317.2)]
    ground = [grade(*p) for p in points]
    tops = [ground[0] + .75, PLATFORM + .55, PLATFORM + .75, PLATFORM + .75, PLATFORM - .5, ground[-1] + 1.15]
    ribbon(m, RUBBLE, points, .4, [g - 1.2 for g in ground], tops)
    ribbon(m, COPING, points, .5, [t - .01 for t in tops], [t + .13 for t in tops], True)
    for a, b, ya, yb in zip(points, points[1:], tops, tops[1:]):
        m.solid(a, b, .45, min(ground) - 1, max(ya, yb))
    m.lid(STEP, [(-284.4, 318.0), (-285.6, 316.5), (-288, 315.5), (-291, 315.4), (-292, 315.6), (-291.6, 320.4),
                 front.at(POST, LINE), front.at(-POST, LINE)], PLATFORM)
    inner, outer = ((-297.3, 317.1), (-292.0, 315.6)), ((-300.3, 320.3), (-291.6, 320.4))
    bottom = max(grade(*inner[0]), grade(*outer[0])) + .12
    count = round((PLATFORM - bottom) / (.17 if m.full else .5))
    at = lambda line, t: tuple(p + (q - p) * t for p, q in zip(*line))
    for k in range(count):
        a, b, c, d = at(inner, k / count), at(inner, (k + 1) / count), at(outer, (k + 1) / count), at(outer, k / count)
        y = bottom + (PLATFORM - bottom) * k / count
        m.face(STEP, [(p[0], y, p[1]) for p in (a, b, c, d)], UP)
        drop = 1.2 if k == 0 else (PLATFORM - bottom) / count
        m.face(COPING, [(p[0], h, p[1]) for p, h in ((c, y), (d, y), (d, y - 1.5), (c, y - 1.5))], (0, 0, 1))
        m.face(COPING, [(p[0], h, p[1]) for p, h in ((a, y), (b, y), (b, y - 1.5), (a, y - 1.5))], (0, 0, -1))
        m.face(COPING, [(a[0], y - drop, a[1]), (d[0], y - drop, d[1]), (d[0], y, d[1]), (a[0], y, a[1])], (-1, 0, -.5))
    m.face(COPING, [(p[0], y, p[1]) for p, y in ((b, PLATFORM), (c, PLATFORM), (c, y), (b, y))], (-1, 0, 0))
    mid = lambda t: tuple((p + q) / 2 for p, q in zip(at(inner, t), at(outer, t)))
    m.deck(1.6, (*mid(-.08), bottom - .3), (*mid(0), bottom), (*mid(1), PLATFORM),
           (-288.5, 318.2, PLATFORM), (-285.8, 318.4, PLATFORM))
    mother(m, Frame((-288.0, 315.3), (-291.0, 315.2)), PLATFORM + .88)


def mother(m, f, y):
    """A pedestal with scrolls on the wall and a bracket under it on the street side."""
    side = [(.72, 0), (.85, .3), (.72, .62), (.45, .95), (.4, 1.6), (.62, 1.85), (.62, 2.0)]
    f.shape(m, SAND, [(s, y + h) for s, h in side] + [(-s, y + h) for s, h in reversed(side)], .55, 1.05)
    f.block(m, SAND, -.75, .75, y + 2.0, y + 2.18, -.65, .7)
    f.block(m, SAND, -.9, .9, y - .16, y + .02, -.6, .75)
    f.block(m, SAND, -.75, .75, y - .75, y - .16, .4, .7)
    f.block(m, SAND, -.62, .62, y - 1.35, y - .75, .4, .58)
    f.block(m, SAND, -.75, .75, y - 1.5, y - 1.35, .4, .52)
    statue(m, f.at(0, .02), y + 2.18, 2.5, mat=SAND, look=f.n)


def build(m, grade, front):
    bell_gate(m, grade, front)
    top = gate(m, grade, front)
    # east: from the bell gate down to the left post
    line = [(-14.2, 9.1), (-10.4, 8.9), (-6.6, 8.7), (-POST - .5, LINE)]
    ground = [max(grade(*front.at(s, o + e)) for e in (-.3, .3)) for s, o in line]
    points, low, high = swept(front, line, top - .35, ground, [g + 1.45 for g in ground[:-1]], m.full)
    fence(m, points, low, high)
    ribbon(m, RUBBLE, points, .3, [v - 1 for v in low], [v + .04 for v in low])
    framed(m, points, low, high, 0, .12)
    framed(m, points, low, high, 1, .1)
    framed(m, points, low, high, 1, .93)
    # west: from the right post round the yard, on a rubble wall that grows as the street falls
    line = [(14.6, -.6), (14.0, 2.6), (11.4, 6.2), (7.6, 8.0), (5.6, 8.25), (POST + .5, LINE)]
    low, high = [48.9, 48.7, 48.8, 49.2, 49.35, 49.5], [50.5, 50.4, 50.5, 50.9, 51.05]
    points, low, high = swept(front, line, top - .35, low, high, m.full)
    fence(m, points, low, high)
    foot = [min(grade(*p), v) - 1 for p, v in zip(points, low)]
    ribbon(m, RUBBLE, points, .36, foot, [v + .03 for v in low])
    for k, t in ((0, .5), (1, .5), (2, .55), (3, .7)):
        framed(m, points, low, high, k, t)
    end = Frame(front.at(14.3, -.9), front.at(14.9, -.9))
    end.block(m, WHITE, -.3, .3, foot[0], high[0] + .1, -.3, .3)
    terrace(m, grade, front)
    # the tall cross in the yard
    c = front.at(-6.6, 4.6)
    y = grade(*c)
    m.beam(IRON, (c[0], y - .4, c[1]), (c[0], y + 4.4, c[1]), .2)
    m.beam(IRON, front.p(-7.7, y + 3.0, 4.6), front.p(-5.5, y + 3.0, 4.6), .2)
