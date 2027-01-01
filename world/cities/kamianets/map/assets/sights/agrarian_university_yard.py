"""Before the agrarian university: hedge with its railing, posts with chains along the pavement, lanterns, flowers,
thujas.

All on photograph c12-pdatu/04. Positions follow from its camera, good to about two metres; the photographed pavement
lies some six metres nearer to the house than the mapped one, which the hedge and the posts follow here. Left out: the
tall spruce and the birch (the game plants its own trees), the plate of a bank on the lamp post, the flags behind the
spruce.
"""
import math

import block_letters
from sight_kit import Frame, keep_clear, lathe, leaves, shade, sprout

WALK = ((471.04, -960.98), (458.51, -1247.89))              # the mapped pavement, way 1570452794
IRON, KNOB, KERB = 'metal_painted__232324', 'plaster_worn__b9a98a', 'stone_plinth__cfc8ba'
HEDGE, THUJA, JUNIPER = 'plain__3f5a2a', 'plain__2f4a28', 'plain__47603a'
PAVING, POST, BOARD = 'floor_stone_plinth__a88f86', 'plaster_worn__a59f92', 'plain__d8d6cf'
CHAIN = (-966.5, -1030.3, 2.9)
# place and the direction of the arms, degrees from east to south
LAMPS = ((454.0, -1015.0, 125), (446.0, -1013.6, 143), (439.4, -1016.6, 80), (438.3, -1020.0, 95),
         (441.0, -1042.0, 140), (443.8, -1046.0, 140))
THUJAS = ((439.6, -1034.8, 11.2), (439.0, -1038.2, 10.4), (441.3, -1000.3, 6.4), (444.0, -1000.6, 6.0),
          (443.0, -991.7, 3.0), (451.6, -977.4, 11.6), (448.0, -979.8, 12.0), (451.4, -982.2, 11.2))


def walk(z, o=0.0):
    """A point `o` metres west of the middle of the pavement at the map line z."""
    (x0, z0), (x1, z1) = WALK
    return x0 + (x1 - x0) * (z - z0) / (z1 - z0) - o, z


def posts(m, grade):
    """Short black posts with pale knobs; a chain hangs between every two. Cars stop at them, walkers step over."""
    z0, z1, pitch = CHAIN
    count = round((z0 - z1) / pitch)
    row = [walk(z0 + (z1 - z0) * k / count, -2.1) for k in range(count + 1)]
    heads = []
    for k, c in enumerate(row):
        y = grade(*c)
        if m.full:
            lathe(m, IRON, c, y - .4, [(.06, 0), (.06, .9), (.085, .92), (.085, .97), (.03, .99)], 6)
            lathe(m, KNOB, c, y + .58, [(.03, 0), (.075, .05), (.075, .1), (.01, .16)], 8)
        heads.append((c[0], y + .47, c[1]))
    for a, b in zip(heads, heads[1:]):
        if m.full:
            chain(m, a, b)
    for k in range(0, count, 4):
        a, b = row[k], row[min(k + 4, count)]
        m.car_stop(a, b, (grade(*a) + grade(*b)) / 2)


def chain(m, a, b, sag=.27, links=13):
    """A hanging chain of long links, leaning left and right by turns; each link is a flat ring seen from both sides."""
    drop = lambda k, t: sag * 4 * t * (1 - t) if k == 1 else 0
    hang = lambda t: tuple(p + (q - p) * t - drop(k, t) for k, (p, q) in enumerate(zip(a, b)))
    size = math.dist(a, b)
    side = (-(b[2] - a[2]) / size, 0.0, (b[0] - a[0]) / size)
    shape = ((-.66, 0), (-.4, 1), (.4, 1), (.66, 0), (.4, -1), (-.4, -1))
    for k in range(links):
        p, q = hang(k / links), hang((k + 1) / links)
        sign = .707 if k % 2 else -.707
        u, v = ((side[0] * s, .707, side[2] * s) for s in (sign, -sign))
        at = lambda s, w, half: tuple((p[j] + q[j]) / 2 + (q[j] - p[j]) * s + u[j] * w * half for j in range(3))
        for (s0, w0), (s1, w1) in zip(shape, shape[1:] + shape[:1]):
            ring = [at(s0, w0, .055), at(s1, w1, .055), at(s1 * .68, w1, .027), at(s0 * .68, w0, .027)]
            for sign in (1, -1):
                m.face(IRON, ring, tuple(sign * n for n in v))


def hedge(m, grade):
    """The clipped hedge behind a pale kerb and a low railing, from the corner to the way in."""
    ends = [walk(z, 2.0) for z in (-968.5, -1002.5)]
    f = Frame(ends[1], ends[0])                              # seen from the street: north is to the right
    f = Frame(ends[0], ends[1]) if f.n[0] < 0 else f
    parts = 12
    for k in range(parts):
        s0, s1 = (-f.length / 2 + f.length * v / parts for v in (k, k + 1))
        low, high = (fn(grade(*f.at(s, o)) for s in (s0, s1) for o in (0, -1.5)) for fn in (min, max))
        f.block(m, KERB, s0, s1, low - .4, high + .13, -.02, .14)
        f.block(m, shade(HEDGE, .7), s0, s1, low - .3, high + .88, -1.3, -.35)
        if m.full:
            railing(m, f, s0, s1, high + .1)
            twigs(m, f, s0, s1, high)
    a, b = f.at(-f.length / 2, -.7), f.at(f.length / 2, -.7)
    m.solid(a, b, .55, min(grade(*a), grade(*b)) - .5, max(grade(*a), grade(*b)) + 1)


def railing(m, f, s0, s1, y):
    for h in (.12, .62):
        m.beam(IRON, f.p(s0, y + h, -.08), f.p(s1, y + h, -.08), .03)
    for k in range(3):
        s = s0 + (s1 - s0) * k / 3
        m.beam(IRON, f.p(s, y, -.08), f.p(s, y + .72, -.08), .04)


def twigs(m, f, s0, s1, y):
    """Leafy twigs over the top and the street side of a piece of hedge."""
    count = round((s1 - s0) * 27)
    for k in range(count):
        s, t = s0 + (s1 - s0) * (k + .5) / count, k * .618 % 1
        top = k % 2
        h, o = (y + .84, -.35 - .95 * t) if top else (y + .2 + .65 * t, -.36)
        lean = .16 * math.sin(k * 2.4)
        tip = f.p(s + lean, h + (.17 if top else .1), o + (.05 if top else .13))
        root, w = f.p(s, h - .05, o), .07
        a, b = (tuple((p + 2 * q) / 3 + sign * w * v for p, q, v in zip(root, tip,
                                                                        (f.d[0], 0, f.d[1]))) for sign in (1, -1))
        for sign in (1, -1):
            m.face(shade(HEDGE, (1, 1.25, .85)[k % 3]), [root, a, tip, b], tuple(sign * v for v in (f.out[0], .6,
                                                                                                    f.out[2])))


def thuja(m, c, y, height):
    """A slender thuja: leafy heaps one over another."""
    count = max(3, round(height / 1.75)) if m.full else 3
    for k in range(count):
        t = k / count
        radius = (.98 - .6 * t ** 1.6) * (height / 7) ** .5
        leaves(m, (c[0] + .05 * math.sin(k * 2), c[1] + .05 * math.cos(k * 3)), y - .1 + height * t * .93, radius,
               height / count * 1.55, shade(THUJA, 1 + .08 * (k % 2)))
    m.round_solid(c, .45, y - .5, y + 2)


def flowers(m, grade):
    """The bed north of the way in: yellow, violet and high red rows, green shrubs behind them."""
    tones = (('plain__c9a22c', .3), ('plain__5d5478', .38), ('plain__a82a22', .75))
    count = 20 if m.full else 5
    for row, (tone, high) in enumerate(tones):
        for k in range(count):
            c = (442.6 + 14 * (k + .5) / count, -1033.6 - .7 * row)
            y = grade(*c)
            if m.full:
                sprout(m, 'plain__466233', c, y - .03, .4, high * .75, 5, k)
                sprout(m, tone, c, y + high * .4, .46, high * .6, 9, k + .6)
            else:
                lathe(m, tone, c, y - .1, [(1.5, 0), (1.35, high + .1), (.02, high + .12)], 5)
    for k in range(7):
        c = (443.6 + 2 * k, -1036.7 - .4 * (k % 2))
        leaves(m, c, grade(*c) - .1, 1.25, 1.35 + .12 * (k % 3), 'plain__3f6a2e')


def sheet(m, grade, x0, x1, z0, z1, step=2.5):
    """Paving three centimetres over the ground, in pieces that follow it."""
    nx, nz = (max(1, round((b - a) / step)) for a, b in ((x0, x1), (z0, z1)))
    at = lambda i, j: (x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz)
    for i in range(nx):
        for j in range(nz):
            a, b, c, d = at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)
            for tri in ((a, b, c), (a, c, d)):
                m.face(PAVING, [(x, grade(x, z) + .04, z) for x, z in tri], (0, 1, 0))


def lantern(m, c, y, degrees):
    """A thin black post with a level cross arm and two hooded lanterns, 4.4 m high."""
    sides = 6 if m.full else 4
    lathe(m, IRON, c, y, [(.11, 0), (.11, .5), (.06, .6), (.045, 3.35), (.07, 3.45), (.02, 3.75)], sides)
    a = math.radians(degrees)
    ends = [(c[0] + sign * .47 * math.cos(a), c[1] + sign * .47 * math.sin(a)) for sign in (1, -1)]
    m.beam(IRON, (ends[0][0], y + 3.4, ends[0][1]), (ends[1][0], y + 3.4, ends[1][1]), .06)
    for p in ends:
        lathe(m, IRON, p, y + 3.36, [(.03, 0), (.05, .24), (.13, .26)], sides)
        lathe(m, 'plain__d9d4bf', p, y + 3.62, [(.12, 0), (.2, .38)], sides)
        lathe(m, IRON, p, y + 4, [(.27, -.02), (.2, .14), (.09, .25), (.03, .28), (.01, .42)], sides)
    m.round_solid(c, .28, y - .5, y + 3)


def lamp_post(m, grade):
    """The concrete lamp post of the street on its white pedestal, number 1 in black paint; a thin steel neck above."""
    c = walk(-976.7, -1.5)
    y = grade(*c)
    lathe(m, KERB, c, y - .3, [(.34, 0), (.34, .5), (.27, .55), (.27, 1.15), (.34, 1.2), (.34, 1.3), (.05, 1.32)], 8)
    lathe(m, 'plaster_worn__6f6c69', c, y + 1, [(.15, 0), (.11, .08), (.105, 1.9)], 10)
    lathe(m, POST, c, y + 2.9, [(.108, 0), (.1, 2.7), (.115, 2.72), (.115, 2.85), (.085, 2.87), (.075, 4.7)], 10)
    d = (.998, .05)
    bend = [(c[0] + d[0] * u, y + 7.55 + v, c[1] + d[1] * u) for u, v in ((0, 0), (.1, 1.0), (.45, 1.9), (1.1, 2.6),
                                                                         (2.1, 2.9))]
    for p, q in zip(bend, bend[1:]):
        m.beam(POST, p, q, .08 if m.full else .2)
    m.beam('metal_painted__8d9092', bend[-1], (bend[-1][0] + .6, bend[-1][1] - .03, bend[-1][2] + .03), .2, .12)
    m.round_solid(c, .34, y - .3, y + 3)
    if m.full:
        side = Frame((c[0] - .015, c[1] + .146), (c[0] + .145, c[1] + .026))
        block_letters.write(m, side, 'plain__22211f', '1', -.05, y + 1.5, .09, .18, .1, .012)


def board(m, grade):
    """A white stand on two legs; only its bare back shows."""
    f = Frame((451.5, -1011.7), (452.5, -1013.3))
    y = grade(*f.c)
    for s in (-.85, .85):
        m.beam('metal_painted__9a9a96', f.p(s, y - .4, 0), f.p(s, y + 2.9, 0), .06)
    f.block(m, BOARD, -.82, .82, y + .9, y + 2.85, -.025, .025)
    m.solid(f.at(-.9), f.at(.9), .1, y - .4, y + 2.9)


def boulder(m, c, y):
    """A rough grey stone among the junipers."""
    rows = [[(c[0] + r * (1 + .18 * math.sin(3.1 * k + 5 * r)) * math.cos(k * .785),
              y + h + .07 * math.sin(k * 2.3 + h),
              c[1] + r * .75 * (1 + .18 * math.sin(3.1 * k + 5 * r)) * math.sin(k * .785)) for k in range(8)]
            for r, h in ((.95, -.4), (.9, .3), (.5, .72))]
    for low, high in zip(rows, rows[1:]):
        for k in range(8):
            j = (k + 1) % 8
            out = (low[k][0] + low[j][0] - 2 * c[0], .6, low[k][2] + low[j][2] - 2 * c[1])
            m.face('stone_rubble__8b8781', [low[k], low[j], high[j]], out)
            m.face('stone_rubble__837f79', [low[k], high[j], high[k]], out)
    for k in range(8):
        m.face('stone_rubble__8b8781', [rows[2][k], rows[2][(k + 1) % 8], (c[0], y + .78, c[1])], (0, 1, 0))


def yard(m, grade, street):
    posts(m, grade)
    hedge(m, grade)
    lamp_post(m, grade)
    board(m, grade)
    for x, z, degrees in LAMPS:
        lantern(m, (x, z), grade(x, z) - .05, degrees)
    for x, z, height in THUJAS:
        thuja(m, (x, z), grade(x, z), height)
    stone = street.at(9.5, 5.5)
    boulder(m, stone, grade(*stone))
    for s, o, radius in ((8.6, 2.9, 1.5), (11.2, 5.2, 1.8), (13.2, 3.0, 1.7), (15.4, 4.6, 1.4), (1.8, 1.6, .8),
                         (-1.0, 6.3, .9)):
        c = street.at(s, o)
        leaves(m, c, grade(*c) - .1, radius, radius * .95, JUNIPER)
    flowers(m, grade)
    sheet(m, grade, 435.8, 466.8, -1032.5, -1016.5)
    keep_clear(m, grade, [(436, -1032), (464, -1032), (464, -1006), (436, -1006)])
