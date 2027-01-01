"""The minaret with the gilded Madonna and the domed north chapel, both on square blocks with eight-sided roofs.

The shaft, the foot and the west face of the chapel follow the photographs. The chapel is the way 800120381 of
OpenStreetMap: ccx_097 shows it from the north-west in the middle of the north side, cbell_009 beside the court. How it
joins the nave and its east face are a guess.
"""
from math import atan2, cos, pi, sin

from castle_parts import annulus
from town_kit import DOWN, GOLD, IRON, UP, Hole, circle, cross, ring
from cathedral_figures import FLYING, OPEN, WINDY, figure
from cathedral_parts import (CREAM, DOME, ROOF, RUBBLE, STONE, STONE_DARK, STONE_PALE, WHITE, YELLOW, Frame, ball, curve, disc,
                             ledge, moulding, noise, slab, tube)

SLABS = 'plaster_smooth__b7b0a3'
LIME = ('plaster_smooth__a3967c', 'plaster_smooth__ab9d82', 'plaster_smooth__9b8e75')
CROSS = 'wood_planks__4c2a22'
EIGHTH = pi / 8
SHARE = .4142


def madonna(m, c, y, look):
    """Our Lady on a gilded drum: a slim crescent round the hem, a cloak in the wind, twelve stars round her head."""
    side = (look[1], -look[0])
    at = lambda s, h, o=0.0: (c[0] + side[0] * s + look[0] * o, y + h, c[1] + side[1] * s + look[1] * o)
    n = 18 if m.full else 6
    drum = [(.4, 0), (.42, .06), (.42, .36), (.49, .4), (.5, .5), (.43, .54), (.33, .64), (.02, .7)]
    ring(m, GOLD, c, [(r, y + h) for r, h in (drum if m.full else drum[1::3])], n)
    count = 14 if m.full else 6
    turns = [(-1 + 2 * k / count) * 2.02 for k in range(count + 1)]
    moon = [(at(.03 + .5 * sin(a), 1.09 - .52 * cos(a), .1), .012 + .1 * max(0, cos(a / 1.29)) ** .8) for a in turns]
    tube(m, GOLD, moon, 7 if m.full else 4)
    figure(m, c, y + .64, 2.08, look, GOLD, OPEN, robe=WINDY, cloak=FLYING)
    centre, r = 2.72, .56
    points = curve(12 if m.full else 6, r, s=.02, y=centre)[:-1]
    for p, q in zip(points, points[1:] + points[:1]):
        m.beam(GOLD, at(*p, -.14), at(*q, -.14), .035)
    m.beam(GOLD, at(.02, 2.7, -.12), at(.02, centre + r, -.14), .035)
    if m.full:
        f = Frame(at(-1, 0)[::2], at(1, 0)[::2])
        way = 1 if f.out[0] * look[0] + f.out[2] * look[1] > 0 else -1
        for s, h in points:
            star = [(s + (.13 if k % 2 else .055) * sin(k * pi / 5), y + h + (.13 if k % 2 else .055) * cos(k * pi / 5))
                    for k in range(10)]
            f.shape(m, GOLD, star, -.14 * way + .024)
            Frame(f.b, f.a).shape(m, GOLD, [(-a, b) for a, b in star], .14 * way + .024)


def shaft(m, c, y0, y1, r0, r1, sides, seed=0, course=.42):
    """Courses of limestone in three tones, laid round."""
    rows = max(1, round((y1 - y0) / course)) if m.full else 1
    for j in range(rows):
        a, b = j / rows, (j + 1) / rows
        low, high = circle(c, r0 + (r1 - r0) * a, sides), circle(c, r0 + (r1 - r0) * b, sides)
        for k in range(sides):
            tone = LIME[int(noise((k + j % 2) // 2, j, seed) * 3)] if m.full else LIME[0]
            m.panel(tone, low[k], low[(k + 1) % sides], y0 + (y1 - y0) * a, y0 + (y1 - y0) * b, (),
                    high[k], high[(k + 1) % sides], axis=c)


def medallion(m, f, s, y, r, o=0.0, sides=16):
    """A round white recess filling a square opening of the wall."""
    if not m.full:
        disc(m, f, WHITE, s, y, r, o + .04)
        return
    line = curve(sides, r, s=s, y=y)
    for k, (a, b) in enumerate(zip(line, line[1:])):
        t = 2 * pi * (k + .5) / sides
        corner = (s + r * (1 if cos(t) > 0 else -1), y + r * (1 if sin(t) > 0 else -1))
        m.face(YELLOW, [f.p(*corner, o), f.p(*a, o), f.p(*b, o)], f.out)
        m.face(WHITE, [f.p(*a, o), f.p(*b, o), f.p(*b, o - .16), f.p(*a, o - .16)], (-f.d[0] * cos(t), -sin(t), -f.d[1] * cos(t)))
    disc(m, f, WHITE, s, y, r, o - .16, 0, sides)


def skirt(m, corner, a, b, over=.26):
    """Low metal slope over a corner of the square, from the cut eave (`a`, `b`) down to the `corner`."""
    mid = tuple((p + q) / 2 for p, q in zip(a, b))
    away = (corner[0] - mid[0], corner[2] - mid[2])
    size = (away[0] ** 2 + away[1] ** 2) ** .5
    k = 1 + over * 1.4 / size
    low = tuple(q + (p - q) * k for p, q in zip(corner, mid))
    wide = [tuple(q + (p - q) * k for p, q in zip(end, mid)) for end in (a, b)]
    top, under = ([(p[0], p[1] + h, p[2]) for p in (*wide, low)] for h in (.13, .03))
    m.face(ROOF, top, UP)
    if m.full:
        m.face(ROOF, under, DOWN)
        for i, j, end in ((1, 2, wide[1]), (2, 0, wide[0])):
            m.face(ROOF, [under[i], under[j], top[j], top[i]], (end[0] - mid[0] + away[0], 0, end[2] - mid[2] + away[1]))


def block(m, front, c, half, low, heights, discs=()):
    """Square body with a cornice at half height; its corners are cut under the eight-sided eave.

    `heights`: the cornice, the corners and the eave. `discs`: (centre, radius) of medallions on the west face."""
    band, corner, eave = heights
    at = lambda u, v: (c[0] + front.d[0] * u + front.n[0] * v, c[1] + front.d[1] * u + front.n[1] * v)
    plan = [at(-half, half), at(half, half), at(half, -half), at(-half, -half)]
    t = half * SHARE
    walls = [Frame(a, b) for a, b in zip(plan, plan[1:] + plan[:1])]
    for i, f in enumerate(walls):
        rows = [] if i else [(h, r) for h, r in discs]
        holes = [Hole(0, h - r, 2 * r, 2 * r, back='open', deep=.01) for h, r in rows] if m.full else []
        below = [h for h in holes if h.y < band]
        f.wall(m, YELLOW, -half, half, low, band, holes=below)
        f.wall(m, YELLOW, -t, t, band, eave, holes=[h for h in holes if h.y > band])
        for k in (-1, 1):
            f.shape(m, YELLOW, [(k * t, band), (k * half, band), (k * half, corner), (k * t, eave)], 0)
        for h, r in rows:
            medallion(m, f, 0, h, r)
        m.solid(f.a, f.b, .3, low, eave)
        g = walls[(i + 1) % 4]
        skirt(m, (f.b[0], corner, f.b[1]), f.p(t, eave), g.p(-t, eave))
    if m.full:
        moulding(m, STONE, plan, band - .42, [(-.05, 0), (.05, 0), (.05, .3), (-.05, .3)], True)
    moulding(m, STONE_DARK, plan, band - .12, ledge(.26, .32), True)
    return walls


def eight(m, c, front, rows, mat):
    """An eight-sided roof whose first row is the eave; rows are (distance to the sides, height)."""
    turn = atan2(front.n[1], front.n[0]) + EIGHTH
    ring(m, mat, c, [(r / cos(EIGHTH), y) for r, y in rows], 8, turn=turn, smooth=False)
    annulus(m, mat, c, .6, rows[0][0] / cos(EIGHTH), rows[0][1], 8, DOWN, turn)


def foot(m, front, c, y):
    """Foot of the minaret: medallions to the west, a wooden cross to the south."""
    walls = block(m, front, c, 3.1, y - 2, (y + 4.2, y + 5.25, y + 6.2), ((y + 2.55, .64), (y + 5.3, .52)))
    if m.full:
        moulding(m, CREAM, circle(c, 3.02 / cos(EIGHTH), 8, atan2(front.n[1], front.n[0]) + EIGHTH), y + 6.02, ledge(.22, .26, 2),
                 True)
        for f in walls:
            f.block(m, RUBBLE, -3.2, 3.2, y - 2, y + .35, -.1, .1)
        south = walls[1]
        south.block(m, CROSS, -.12, .12, y + .4, y + 3.5, -.02, .13)
        south.block(m, CROSS, -.78, .78, y + 2.55, y + 2.79, -.01, .15)
        south.block(m, WHITE, -1.95, -1.4, y + 1.3, y + 1.75, -.02, .04)
    eight(m, c, front, [(3.42, y + 6.27), (3.42, y + 6.35), (2.45, y + 7.2), (1.55, y + 8.25)], ROOF)


def balcony(m, c, y, turn):
    """Eight plain pale slabs leaning inwards on a flared corbel, with a dark metal drip between; a corner looks west."""
    corner = turn - EIGHTH
    faces = lambda mat, rows: ring(m, mat, c, [(r, y + h) for r, h in rows], 8, turn=corner, smooth=False)
    rows = ((1.57, 24.32), (1.63, 24.72), (1.75, 25.1), (1.92, 25.48))
    for k, (low, high) in enumerate(zip(rows, rows[1:]) if m.full else [rows[::3]]):
        faces(LIME[k], (low, high))
    faces(IRON, ((1.9, 25.46), (2, 25.48), (2, 25.56), (1.86, 25.58)))
    faces(SLABS, ((1.89, 25.57), (1.75, 26.42)))
    faces(IRON, ((1.75, 26.41), (1.79, 26.42), (1.79, 26.46), (1.58, 26.47)))
    m.lid(LIME[2], circle(c, 1.7, 8, corner), y + (26 if m.full else 26.48))
    rim = circle(c, 1.59, 8, corner)
    for p, q in zip(rim, rim[1:] + rim[:1]) if m.full else ():
        m.face(SLABS, [(p[0], y + 25.9, p[1]), (q[0], y + 25.9, q[1]), (q[0], y + 26.47, q[1]), (p[0], y + 26.47, p[1])],
               (c[0] - (p[0] + q[0]) / 2, 0, c[1] - (p[1] + q[1]) / 2))


def headstone(m, c, y, turn):
    """The composite capital under the Madonna: a round bell, a hollow-sided abacus, corner scrolls and shells."""
    n = 14 if m.full else 6
    bell = [(.42, 29.86), (.36, 29.98), (.35, 30.1), (.41, 30.16), (.41, 30.22), (.37, 30.27), (.4, 30.42), (.5, 30.52)]
    ring(m, STONE_PALE, c, [(r, y + h) for r, h in (bell if m.full else bell[::7])], n)
    plan = []
    for k in range(4):
        a = turn + EIGHTH - k * pi / 2
        polar = lambda r, t: (c[0] + r * cos(t), c[1] + r * sin(t))
        plan += [polar(.74, a + .1), polar(.74, a - .1)]
        if m.full:
            plan += [polar(.52, a - .42), polar(.44, a - pi / 4), polar(.52, a - pi / 2 + .42)]
        corner, d = polar(0, a), (cos(a), sin(a))
        f = Frame(corner, (corner[0] + d[0], corner[1] + d[1]))
        if not m.full:
            continue
        horn = [(-.25, 30.24), (-.12, 30.2), (0, 30.3), (.1, 30.52), (-.25, 30.52)]
        f.shape(m, STONE_DARK, [(s, y + h) for s, h in horn], .07, .14)
        disc(m, f, STONE_DARK, .06, y + 30.38, .15, .1, .2, 12)
        for g in (f, Frame(f.b, f.a)):
            s = .06 if g is f else -.06
            disc(m, g, STONE_PALE, s, y + 30.38, .1, .125, .04, 8)
            disc(m, g, STONE_DARK, s, y + 30.38, .045, .15, .04, 6)
        b = a - pi / 4
        for r, h, size in ((.47, 30.63, .11), (.42, 30.42, .09), (.39, 30.3, .06)):
            p = polar(r, b)
            ball(m, STONE_DARK, (p[0], y + h, p[1]), size, 6)
    slab(m, STONE_DARK, plan, y + 30.5, y + 30.58)
    if m.full:
        moulding(m, STONE_PALE, plan, y + 30.56, [(-.06, 0), (.03, .02), (.05, .1), (-.06, .11)], True)
    m.lid(STONE_DARK, circle(c, .5, n), y + 30.69)


def minaret(m, front, grade):
    """The foot, a shaft with slit windows, an eight-sided balcony and the Baroque top."""
    c = front.at(-7.45, 2.3)
    y = grade(*c)
    turn = atan2(front.n[1], front.n[0]) + EIGHTH
    foot(m, front, c, y)
    n = 20 if m.full else 8
    some = lambda rows: [(r, y + h) for r, h in (rows if m.full else rows[::3] + rows[-1:])]
    shaft(m, c, y + 7.9, y + 24.3, 1.56, 1.45, n)
    for k in range(9 if m.full else 0):
        a, h = turn - pi / 8 + (.3, -1.1, 1.5)[k % 3], y + 9.6 + 1.65 * k
        r = 1.56 - .11 * (h - y - 7.9) / 16.6
        p = (c[0] + r * cos(a), c[1] + r * sin(a))
        slit = Frame((p[0] - sin(a), p[1] + cos(a)), (p[0] + sin(a), p[1] - cos(a)))
        slit.block(m, 'plain__15130f', -.09, .09, h, h + .7, -.05, .025)
    if m.full:
        ring(m, LIME[1], c, some([(1.44, 24.12), (1.6, 24.2), (1.61, 24.29), (1.52, 24.36)]), n)
    balcony(m, c, y, turn)
    shaft(m, c, y + 25.9, y + 28.65, 1.05, 1.02, n, 4, .4)
    ring(m, LIME[2], c, some([(1.02, 28.58), (1.09, 28.66), (1.1, 28.76), (1.22, 28.88), (1.22, 29.02), (.99, 29.1)]), n)
    ring(m, SLABS, c, some([(.98, 29.08), (.98, 29.5), (.92, 29.68), (.74, 29.82), (.42, 29.9), (.36, 29.91)]), n)
    headstone(m, c, y, turn)
    madonna(m, c, y + 30.68, front.n)


def pier(m, root, look, y):
    """Buttress of the north side with a slanting top; `look` is where it goes from its root."""
    f = Frame((root[0] + look[1], root[1] - look[0]), (root[0] - look[1], root[1] + look[0]))
    f = f if f.n[0] * look[0] + f.n[1] * look[1] > 0 else Frame(f.b, f.a)
    low, outer, inner, deep = y - 2, y + 6.2, y + 8.3, 2.3
    f.wall(m, YELLOW, -.55, .55, low, outer, deep)
    for s in (-.55, .55):
        m.face(YELLOW, [f.p(s, low, 0), f.p(s, low, deep), f.p(s, outer, deep), f.p(s, inner, 0)], (f.d[0] * s, 0, f.d[1] * s))
    for h, up in ((.12, 1), (.03, -1)):
        m.face(ROOF, [f.p(-.7, outer - .15 + h, deep + .16), f.p(.7, outer - .15 + h, deep + .16), f.p(.7, inner + h, 0),
                      f.p(-.7, inner + h, 0)], (0, up, 0))
    if m.full:
        f.block(m, ROOF, -.7, .7, outer - .13, outer - .03, deep + .13, deep + .17)


def chapel_quoins(m, f, low, top):
    """Dressed stones at the north end of the west face."""
    count = round((top - low) / .42) if m.full else 0
    for k in range(count):
        f.block(m, STONE_PALE, -4.12, -4.12 + (.95, .55)[k % 2], low + .42 * k, low + .42 * k + .4, -.05, .04)


def domed_chapel(m, front, wall, grade):
    """Eight-sided dome in dark metal over a square chapel; its lantern has red panes and a black onion.

    `wall` is the north wall of the nave, a plain body joins the chapel to it."""
    f, half = Frame((-168.1, -53.8), (-169.9, -46.8)), 4.1
    c = f.at(half - f.length / 2, -half)
    y = grade(*front.c) + 1
    low = min(grade(*q) for q in (f.a, f.b, (-160.2, -51.8))) - 1
    walls = block(m, f, c, half, low, (y + 4.7, y + 6.5, y + 8.35))
    chapel_quoins(m, walls[0], y + .7, y + 4.2)
    away = lambda p: -((p[0] - wall.c[0]) * wall.n[0] + (p[1] - wall.c[1]) * wall.n[1])
    for g, end in ((walls[0], 1), (walls[2], -1)):
        near = g.at(end * half, -.12)
        reach = away(near) / -(g.d[0] * wall.n[0] + g.d[1] * wall.n[1]) * end
        far = g.at(end * half + end * abs(reach), -.12)
        side = Frame(near, far) if end > 0 else Frame(far, near)
        side.wall(m, YELLOW, -side.length / 2, side.length / 2, low, y + 6.4)
        m.solid(near, far, .3, low, y + 6.4)
        ends = (near, far) if end > 0 else (*ends, near, far)
    a, b, e, d = ends
    m.face(ROOF, [(a[0], y + 6.4, a[1]), (b[0], y + 7.9, b[1]), (d[0], y + 7.9, d[1]), (e[0], y + 6.4, e[1])], UP)
    for near, far, out in ((a, b, f.n), (e, d, (-f.n[0], -f.n[1]))):
        m.face(YELLOW, [(near[0], y + 6.4, near[1]), (far[0], y + 6.4, far[1]), (far[0], y + 7.9, far[1])], (out[0], 0, out[1]))
    k = .5 ** .5
    pier(m, front.at(-9.9, -.2), (front.n[0] * k - front.d[0] * k, front.n[1] * k - front.d[1] * k), y - 1)
    pier(m, wall.at(wall.length / 2 - 6.4, -.1), wall.n, y)
    dome = [(4.45, 8.42), (4.45, 8.52), (4.1, 9.35), (3.5, 10.2), (2.55, 10.9), (1.4, 11.35), (.8, 11.45)]
    front = f
    eight(m, c, front, [(r, y + h) for r, h in (dome if m.full else dome[1::2] + dome[-1:])], DOME)
    turn = atan2(front.n[1], front.n[0]) + EIGHTH
    drum = [(.95, 11.4), (.95, 11.6), (.8, 11.65), (.8, 13), (.98, 13.08), (.98, 13.24)]
    ring(m, CREAM, c, [(r, y + h) for r, h in (drum if m.full else drum[2:4])], 8, turn=turn)
    sides = circle(c, .8, 8, turn)
    for a, b in zip(sides, sides[1:] + sides[:1]):
        f = Frame(a, b)
        arch = [(-.17, y + 11.75), (.17, y + 11.75)] + curve(4 if m.full else 1, .17, 0, pi, 0, y + 12.6)
        f.shape(m, 'glass__6b2320', arch, .02)
    onion = [(1.02, 13.24), (1.06, 13.4), (.98, 13.75), (.6, 14.15), (.2, 14.4), (.1, 14.7), (.02, 15)]
    ring(m, IRON, c, [(r, y + h) for r, h in (onion if m.full else onion[::2])], 12 if m.full else 6)
    cross(m, c, y + 14.9, .8)
