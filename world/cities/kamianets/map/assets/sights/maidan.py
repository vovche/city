"""Vidrodzhennia Square before the City Hall (way 274374667) and the hall itself (maidan_parts.py).

From photographs vidrodzhennia/02, 05, 09: a parterre 8 m wide between two slab walks, cut by concrete
strips, flowers at its near end; six flag poles 7.6 m apart on each side, 13.5 m high, flags on the western
row; broad concrete steps before the paved court. From 19 (rectified over the mapped paths): a round red
bed in the loop of the path, a stack of granite blocks beside the walk, beds of irises, roses and juniper,
plain dark lamps. From 03 and 06: rows of roses along a walk, a spreading juniper.
Guess: benches, the shrubs of the western lawns, how far the paving goes, colours of the flowers.
The ground of the map is flat where the broad steps climb: four low treads end at a strip of the court that
is raised by 24 cm there and sinks back to the ground within 4 m.
"""
import math
import random

from maidan_parts import BLUE, YELLOW, city_hall, pole, strip, tuft
from sight_kit import UP, Frame, Sight, bench, circle, lathe, leaves, outline

SLAB, KERB, RISER = 'floor_stone_plinth__b3ada0', 'stone_plinth__aaa497', 'stone_plinth__77726a'
SOIL, LEAF, JUNIPER, MULCH = 'plain__4b3f31', 'plain__4f6b35', 'plain__3c5a2e', 'plain__6d4a3e'
RED, WHITE, PINK, GOLD = 'plain__b8322c', 'plain__e6e3da', 'plain__a94a78', 'plain__cfa93c'
FAR_RED, FAR_WHITE, FAR_GOLD = 'plain__8f4a30', 'plain__a3a488', 'plain__7a7437'
BLOCK, LAMP, IRON = 'stone_plinth__a28c7d', 'plain__d8d3c4', 'metal_painted__2b2d33'
PATHS = (*range(817204221, 817204237), 1298157923, 1388925975)
DIAGONALS = (817204222, 817204226, 817204231, 817204221)
COURT, RISE = -214.0, .24                               # where the raised strip of the court begins; its height
STEPS = (-210.0, -207.0)
WINGS = ((789.5, 798.4), (801.8, 811.25), (814.5, 825.6))
JUNIPERS = ((842.7, -215.6, 2.2), (840.5, -217.0, 2.4), (838.3, -218.1, 2.0), (884.2, -184.1, 2.3), (885.2, -186.6, 1.8),
            (885.7, -221.1, 1.9), (871.0, -214.4, 1.9), (873.0, -217.0, 2.1), (874.4, -219.4, 1.6))
SPREADING = ((775.6, -210.2), (773.6, -210.5), (771.2, -210.3), (768.8, -211.0), (771.8, -212.9))
ROSES = ((876.7, -181.6, 2.2, RED), (884.2, -191.6, 2.0, PINK), (848.3, -193.2, 2.4, WHITE), (878.0, -238.4, 2.9, PINK),
         (742.0, -217.5, 2.2, RED), (777.0, -183.0, 2.0, PINK), (738.0, -190.0, 2.2, WHITE))


def middle(z):
    """x of the axis between the two walks of the parterre."""
    return 805.0 - 1.39 * (z + 150.7) / 54.4


def sheet(m, mat, x0, x1, z0, z1, grade, lift, shift=lambda z: 0.0):
    """A thin sheet over the ground on a grid of 2.5 m; x is counted from shift(z)."""
    size = 2.5 if m.full else 5.0
    nx, nz = max(1, math.ceil((x1 - x0) / size)), max(1, math.ceil((z1 - z0) / size))

    def at(i, j):
        z = z0 + (z1 - z0) * j / nz
        x = shift(z) + x0 + (x1 - x0) * i / nx
        return x, grade(x, z) + lift, z
    for i in range(nx):
        for j in range(nz):
            m.face(mat, [at(i, j), at(i + 1, j + 1), at(i + 1, j)], UP)
            m.face(mat, [at(i, j), at(i, j + 1), at(i + 1, j + 1)], UP)


def plants(m, rnd, spots, grade, flower, r=.24, h=.3):
    """Green tufts with a head of colour on most of them."""
    for x, z in spots if m.full else ():
        y, size = grade(x, z), rnd.uniform(.8, 1.2)
        tuft(m, LEAF, x, z, y - .02, r * size, h * size, rnd.uniform(0, 1.5), .5)
        if flower and rnd.random() < .75:
            tuft(m, flower, x + .03, z, y + h * size * .72, r * .6, h * .42, rnd.uniform(0, 1.5))


def parterre(m, grade, rnd):
    """The long bed on the axis of the hall: dark green, red and white flowers only at its southern end."""
    ends, count = (-203.2, -153.6), 13
    sheet(m, SOIL if m.full else KERB, -4.0, 4.0, *ends, grade, .035, middle)
    for k in (-1, 1):
        for o0, o1 in ((4.0, 4.72), (7.85, 9.1)):
            sheet(m, SLAB, *sorted((k * o0, k * o1)), *ends, grade, .045, middle)
    step = (ends[1] - ends[0]) / count
    for k in range(count + 1):
        z = ends[0] + step * k
        if m.full:
            strip(m, KERB, (middle(z) - 4.0, z), (middle(z) + 4.0, z), .2, .1, grade)
        if k == count:
            break
        near = k > count - 4
        lawn = 1.3 if k == count - 1 else 0
        if not m.full:
            for x0, x1, mat in ((-3.8, 0, FAR_RED), (0, 3.8, FAR_WHITE)) if near else ((-3.8, 3.8, JUNIPER),):
                sheet(m, mat, x0, x1, z + .3, z + step - .3 - lawn, grade, .16, middle)
            if lawn:
                sheet(m, LEAF, -3.8, 3.8, z + step - .3 - lawn, z + step - .3, grade, .1, middle)
            continue
        sheet(m, LEAF if near else JUNIPER, -3.8, 3.8, z + .35, z + step - .35, grade, .09, middle)
        gap = .36 if near else .6
        for i in range(int(7.3 / gap) + 1):
            for j in range(int((2.9 - lawn) / gap) + 1):
                zz = z + .55 + gap * j + rnd.uniform(-.1, .1)
                x = middle(z) - 3.6 + gap * i + rnd.uniform(-.12, .12)
                red = x - middle(zz) + 1.2 * math.sin(zz * .35) < 0 or rnd.random() < .3
                mat = (RED if red else WHITE) if near and rnd.random() < .85 else rnd.choice((LEAF, JUNIPER, JUNIPER))
                tuft(m, mat, x, zz, grade(x, zz) + .05, .12 if near else .27, .17 if near else .24, rnd.uniform(0, 1.5))


def poles(m, grade):
    for k in range(6):
        z = -194.5 + 7.6 * k
        for side in (-1, 1):
            c = (middle(z) + side * 9.75, z)
            colours = ((BLUE, YELLOW), (BLUE,))[k % 2] if side < 0 else ()
            pole(m, c, grade(*c), 13.5, colours)
            m.box(KERB, c, (1, 0), .3, .3, grade(*c) - .4, grade(*c) + .1)
            m.round_solid(c, .1, grade(*c) - .5, grade(*c) + 3)


def broad_steps(m, grade):
    """Four treads across the axis up to the raised strip of the court; the two mapped flights cross them."""
    depth = (STEPS[1] - STEPS[0]) / 4
    for x0, x1 in WINGS:
        n = math.ceil((x1 - x0) / 2.5)
        xs = [x0 + (x1 - x0) * q / n for q in range(n + 1)]
        for a, b in zip(xs, xs[1:]):
            for k in range(4):
                z0, z1 = STEPS[0] + depth * k, STEPS[0] + depth * (k + 1)
                ya, yb = (grade(x, STEPS[0]) + RISE * (1 - k / 4) for x in (a, b))
                m.face(SLAB, [(a, ya, z0), (b, yb, z0), (b, yb, z1), (a, ya, z1)], UP)
                m.deck(depth / 2, (a, (z0 + z1) / 2, ya), (b, (z0 + z1) / 2, yb))
                m.face(RISER, [(a, ya - .5, z1), (b, yb - .5, z1), (b, yb, z1), (a, ya, z1)], (0, 0, 1))
                for x, y, s in ((x0, ya, -1),) * (a == x0) + ((x1, yb, 1),) * (b == x1):
                    m.face(RISER, [(x, y - .5, z0), (x, y - .5, z1), (x, y, z1), (x, y, z0)], (s, 0, 0))
            back, front = ([(x, grade(x, z) + h, z) for x in (a, b)] for z, h in ((COURT, .05), (STEPS[0], RISE)))
            m.face(SLAB, [back[0], front[1], back[1]], UP)
            m.face(SLAB, [back[0], front[0], front[1]], UP)
            line = [((p[0] + q[0]) / 2, p[2], (p[1] + q[1]) / 2) for p, q in (back, front)]
            m.deck((b - a) / 2, *line)
            for p, q, s in ((back[0], front[0], -1),) * (a == x0) + ((back[1], front[1], 1),) * (b == x1):
                m.face(RISER, [(p[0], p[1] - .3, p[2]), (q[0], q[1] - .5, q[2]), q, p], (s, 0, 0))


def court(m, grade, rnd):
    """Paving before the hall, between the mapped walks; the shrubs of the map in a kerbed bed."""
    for x0, x1, z0, z1 in ((801.8, 811.25, -228.25, COURT), (815.5, 821.6, -228.0, COURT), (785.6, 791.6, -228.6, COURT),
                           (786.6, 789.46, COURT, -210.3), (791.6, 798.45, -228.6, -224.0),
                           (786.7, 828.7, -233.0, -231.75)):
        sheet(m, SLAB, x0, x1, z0, z1, grade, .05)
    x0, x1, z0, z1 = 791.6, 798.45, -224.0, -214.0
    sheet(m, SOIL if m.full else LEAF, x0, x1, z0, z1, grade, .04 if m.full else .2)
    ring = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        strip(m, KERB, a, b, .12, .16, grade)
    spots = [(x0 + .6 + .8 * i + .4 * (j % 2), z0 + .6 + .8 * j) for i in range(7) for j in range(12)]
    plants(m, rnd, spots, grade, None, .4, .45)


def round_bed(m, grade, rnd):
    """Mulch and small red plants inside a kerb; slabs fill the loop of the path round it."""
    c, r = (848.45, -237.3), 5.6
    for x0, x1, z1 in ((842.6, 853.6, -230.4), (853.6, 854.3, -232.0)):
        sheet(m, SLAB, x0, x1, -243.9, z1, grade, .04)
    rim = circle(c, r, 20 if m.full else 8)
    high = lambda x, z: grade(x, z) + .1 + .25 * (1 - min(1, math.dist((x, z), c) / r) ** 2)
    for a, b in zip(rim, rim[1:] + rim[:1]):
        inner = [tuple(c[k] + (p[k] - c[k]) * .5 for k in (0, 1)) for p in (a, b)]
        m.face(MULCH, [(p[0], high(*p), p[1]) for p in (a, b, inner[1], inner[0])], UP)
        m.face(MULCH, [(p[0], high(*p), p[1]) for p in (*inner, c)], UP)
        if m.full:
            strip(m, KERB, a, b, .1, .17, grade)
    spots = []
    for k in range(320):
        t, d = k * 2.39996, r * .93 * math.sqrt((k + .5) / 320)
        spots.append((c[0] + d * math.cos(t), c[1] + d * math.sin(t)))
    for x, z in spots if m.full else ():
        tuft(m, 'plain__7a3b36', x, z, high(x, z) - .02, .2, .26, rnd.uniform(0, 1.5))


def bush(m, rnd, c, y, r, h, mat):
    """A mound under short sprays of needles."""
    leaves(m, c, y, r, h, mat)


def lawns(m, grade, rnd):
    """Junipers, clumps of roses and irises, low rows, the narrow beds between the twin paths."""
    for x, z, r in JUNIPERS:
        bush(m, rnd, (x, z), grade(x, z) - .1, r, .95, LEAF)
    for x, z in SPREADING:
        for k in range(4 if m.full else 1):
            t = k * 1.9 + x
            c = (x + .8 * math.cos(t), z + .8 * math.sin(t))
            bush(m, rnd, c, grade(x, z) - .15, 1.5, 1.25 + .22 * math.sin(t * 3), JUNIPER)
    for x, z, r, mat in ROSES:
        out = lambda k: r * math.sqrt((k + .5) / 44)
        spots = [(x + 1.35 * out(k) * math.cos(k * 2.4), z + .75 * out(k) * math.sin(k * 2.4)) for k in range(44)]
        plants(m, rnd, spots, grade, mat, .3, .55)
        if not m.full:
            leaves(m, (x, z), grade(x, z) - .1, r, .5, LEAF)
    for x0, x1 in ((855.4, 858.7), (757.6, 759.4)):
        for z0, z1 in ((-226.0, -217.6), (-215.4, -207.7)):
            sheet(m, SOIL if m.full else FAR_GOLD, x0, x1, z0, z1, grade, .04 if m.full else .12)
            plants(m, rnd, [(x, z0 + .5 + .72 * k) for k in range(int((z1 - z0 - .6) / .72) + 1)
                            for x in (x0 + .5, (x0 + x1) / 2, x1 - .5)], grade, GOLD, .32, .36)
    for k in range(6):
        z = -223.0 + 2.4 * k
        plants(m, rnd, [(843.5 + .62 * i, z) for i in range(13)], grade, None, .28, .3)
    line = Frame(*outline(817204226)[1:3])
    for o in (-2.5, 2.5):
        spots = [line.at(s * 1.25 - line.length / 2 + 2, o) for s in range(int(line.length / 1.25) - 3)]
        plants(m, rnd, spots, grade, RED, .34, .6)


def blocks(m, grade):
    """Stacked granite blocks on the grass beside the walk."""
    for x, z, columns, rows in ((875.0, -231.9, 7, 2), (875.6, -234.3, 2, 1), (883.6, -196.4, 2, 2)):
        for i in range(columns):
            for j in range(rows):
                c = (x + 1.28 * i, z - 1.2 * j + .3 * (i % 2))
                y, turn = grade(*c), .12 * math.sin(i * 5 + j * 3)
                m.box(BLOCK, c, (math.cos(turn), math.sin(turn)), .46, .43, y - .3, y + .56 + .1 * ((i + j) % 2))
        a = (x - .5, z - .6 * (rows - 1) + .1)
        m.solid(a, (a[0] + 1.28 * (columns - 1) + 1.0, a[1]), .6 * rows, grade(*a) - .5, grade(*a) + 1.1)


def path_gap(p):
    """Metres from p to the middle of the nearest mapped path."""
    best = 1e9
    for way in PATHS:
        line = outline(way)
        for a, b in zip(line, line[1:]):
            d = (b[0] - a[0], b[1] - a[1])
            t = min(1, max(0, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / (d[0] ** 2 + d[1] ** 2)))
            best = min(best, math.dist(p, (a[0] + d[0] * t, a[1] + d[1] * t)))
    return best


def lamp(m, c, y):
    """A plain dark post with a flat round head."""
    lathe(m, IRON, c, y, [(.09, -.3), (.08, .9), (.05, .95), (.045, 3.5)], 6)
    lathe(m, LAMP, c, y, [(.1, 3.5), (.2, 3.74)], 8)
    lathe(m, IRON, c, y, [(.27, 3.74), (.25, 3.82), (.02, 3.92)], 8)
    m.round_solid(c, .1, y - .5, y + 3.5)


def walks(m, grade):
    """Lamps along the diagonal walks, benches between them."""
    for way in DIAGONALS:
        line = outline(way)
        line = line[-4:-1] if way == 817204221 else line
        slanting = lambda a, b: math.dist(a, b) > 14 and abs(a[0] - b[0]) > 10 and abs(a[1] - b[1]) > 8
        for f in (Frame(a, b) for a, b in zip(line, line[1:]) if slanting(a, b)):
            count = max(2, round(f.length / 15))
            for k in range(count):
                s = f.length * ((k + .5) / count - .5)
                c = f.at(s, 2.1)
                if path_gap(c) > 1.9:
                    lamp(m, c, grade(*c))
                c = f.at(s + 5.5, -2.7)
                if way != 817204221 and k % 2 == 0 and path_gap(c) > 2.4:
                    bench(m, c, grade(*c) + .03, tuple(-v for v in f.d))
                    m.solid(f.at(s + 4.6, -2.7), f.at(s + 6.4, -2.7), .3, grade(*c) - .3, grade(*c) + .9)


def square(m, grade):
    rnd = random.Random(274374667)
    parterre(m, grade, rnd)
    poles(m, grade)
    broad_steps(m, grade)
    court(m, grade, rnd)
    round_bed(m, grade, rnd)
    lawns(m, grade, rnd)
    blocks(m, grade)
    walks(m, grade)


SIGHTS = {
    'city-hall': Sight("Кам'янець-Подільська міська рада", 103475048, city_hall, replaces=(103475048,), reach=40),
    'maidan-vidrodzhennia': Sight('Майдан Відродження', 274374667, square, reach=20),
}
