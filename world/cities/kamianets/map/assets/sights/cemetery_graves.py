"""Three monuments of the old Ruski Filvarky cemetery, Hrushevskoho avenue 74; none of them is on the map.

Photographs c12-hrush-74: 00 (2014), 06 (2017) the grave of a historian: a marble egg on a slab
with a round end, a broken older slab at its foot, box hedges on both sides, a black fence behind. 05 (2017) the dark
stele of the fable writer Mykyta Hodovanets in a kerb, a path of flags before it and at its left side. 04 (2017) the
white obelisk of sergeant Taroev with a box of day lilies; behind it a path, a white kerb, a tall bed, a low wall.
Directions: 04 has the light from behind on the left, 05 against it, both on one morning (pictures 8480 and 8485): so 04
looks west, 05 east, as the custom of graves would have it; the egg has its light from the left too: west.
Place: 04 and 05 by their cameras (761,1614 and 755,1607), within some 8 m; one path then serves both. The cameras of 00
and 06 are 95 m apart (772,1521 and 832,1595); 06 is by the author of 04 and 05, taken minutes later with a place of its
own for every picture, so the egg stands there: a guess, it may be the other place. So it bears no name here: dashes
stand for the letters of both its slabs.
The way of the Sight is the small house south-west of them, which stays what it is.
guess: all sizes (eye at 1.6 m), all backs, the neighbours' number; private stones carry no names.
"""
import math
import random

import cemetery_graves_ball as ball
from cemetery_graves_green import loaf
from cemetery_graves_letters import plain, slavonic, stroke
from cemetery_graves_parts import blank, enclosure, lily_box, obelisk
from cemetery_graves_stele import stele
from memory_square_parts import draped, drawn
from sight_kit import UP, Frame, Sight, bush, keep_clear, sprout

EAST, WEST = (1, 0), (-1, 0)
SLAB, SIDE, CUT = 'plaster_worn__8b8e92', 'plaster_worn__a19c92', 'plaster_worn__45484b'
OLD, OLD_CUT, FLAKE = 'plaster_worn__6b6d65', 'plaster_worn__3a3c37', 'plaster_worn__5b5c57'
FLAGS = tuple(f'floor_limestone_slab__{c}' for c in ('9c928b', 'a59b94', '938a84'))
EARTH, GRAVEL = 'floor_plaster_worn__5a4d3f', 'floor_plaster_worn__77756f'
LIME, KERB = 'plaster_worn__d9d9d2', 'plaster_worn__4a4e4c'
GREEN, BLACK, SILVER = 'metal_painted__2f6b4f', 'metal_painted__1f2022', 'metal_painted__e0e4e4'
FERN, BOX = 'plain__5b8a3c', 'plain__3f6237'
BALL, STELE, OBELISK = (828.5, 1595.0), (759.7, 1607.0), (754.95, 1614.0)


def facing(c, look, half=1.0):
    """A wall line through c that looks along the unit vector `look`."""
    (x, z), (a, b) = c, look
    return Frame((x - b * half, z + a * half), (x + b * half, z - a * half))


def plate(m, f, top, side, ring, y, deep):
    """A flat slab with the outline ring [(s, o), ...]."""
    pts = [f.at(*p) for p in ring]
    m.lid(top, pts, y)
    mid = [sum(p[k] for p in pts) / len(pts) for k in (0, 1)]
    for a, b in zip(pts, pts[1:] + pts[:1]):
        out = ((a[0] + b[0]) / 2 - mid[0], 0, (a[1] + b[1]) / 2 - mid[1])
        m.face(side, [(a[0], y - deep, a[1]), (b[0], y - deep, b[1]), (b[0], y, b[1]), (a[0], y, a[1])], out)


def egg_grave(m, grade):
    """The egg, its slab and the older broken slab, between hedges."""
    f = facing(BALL, EAST)
    y = max(grade(*f.at(s, o)) for s in (-.385, .385) for o in (-.35, 1.35)) + .12
    end = [(.385 * math.cos(a), 1.03 + .345 * math.sin(a)) for a in (math.pi * k / 12 for k in range(13))]
    plate(m, f, SLAB, SIDE, [(-.385, -.36), (.385, -.36), *end], y, 1.0)
    m.deck(.385, (*f.at(0, .45), y), (*f.at(0, 1.3), y))
    f.block(m, LIME, -.33, .25, y - .1, y + .19, -.33, .09)
    f.block(m, SIDE, -.065, .025, y - .1, y + .14, .09, .38)
    f.shape(m, SIDE, [(-.065, y - .1), (.025, y - .1), (.025, y + .115), (.005, y + .14), (-.045, y + .14),
                      (-.065, y + .115)], .44, .06)
    ball.build(m, f, -.02, .02, y + .43)
    m.solid(f.at(-.02, -1.0), f.at(-.02, .3), .32, y - .5, y + .8)
    for sign, near in ((1, -.75), (-1, -.25)):
        loaf(m, grade, f.at(sign * (.95 if sign > 0 else 1.02), near), f.at(sign * .97, 2.3), .45,
             1.05 if sign > 0 else 1.15, .07, 610, BOX, 3 + sign)
    patch(m, EARTH, grade, f.at(0, 1.2), 2.3, 1.15)
    if m.full:
        put = lambda s, t: f.p(s, y + .015, -t)
        for word, mid, fit, o, high in (
                ('▮▮▮▮▮▮▮▮▮▮', 0, .455, .56, .08), ('▮▮▮▮', 0, .266, .667, .08), ('▮▮▮▮▮▮▮▮▮', 0, .472, .777, .083),
                ('▮▮▮▮', .025, .185, .909, .047), ('▮▮▮▮▮▮▮▮▮▮▮', .033, .38, .97, .049),
                ('▮▮▮▮▮▮▮', .023, .204, 1.035, .049), ('▮▮▮▮ ▮ ▮▮▮▮', .026, .235, 1.141, .044)):
            slavonic(m, CUT, put, UP, word, mid, -o, high, fit)
        fallen(m, grade, f)
    old_slab(m, grade, f.at(.05, 1.69))
    neighbours(m, grade)


def old_slab(m, grade, c):
    """The first gravestone: half of its upper lines is broken off, dashes for what is left. Photograph 00."""
    turn = math.radians(-5)
    f = facing(c, (math.cos(turn), math.sin(turn)))
    y = max(grade(*f.at(s, o)) for s in (-.25, .25) for o in (-.29, .29)) + .06
    k = .5 / 900                                          # metres in a pixel of the levelled photograph, 900 by 1250
    at = lambda u, v: (u * k - .25, v * k * .85 - .295)
    plate(m, f, OLD, OLD, [at(*p) for p in ((0, 0), (735, 0), (890, 250), (900, 1250), (0, 1250))], y, .5)
    if not m.full:
        return
    flake = (470, 20), (720, 20), (870, 255), (880, 430), (780, 490), (650, 480), (560, 410), (500, 230)
    plate(m, f, FLAKE, FLAKE, [at(*p) for p in flake], y + .008, .007)
    put = lambda s, t: f.p(s, y + .015, -t)
    for word, u0, u1, v0, v1, bold in (
            ('▮▮▮', 320, 440, 140, 215, 9), ('▮▮', 235, 300, 285, 360, 9), ('▮▮▮▮', 325, 480, 280, 355, 9),
            ('▮▮▮▮▮▮▮▮', 215, 555, 400, 480, 9), ('▮', 295, 335, 525, 610, 9), ('▮▮▮▮▮', 345, 545, 525, 605, 9),
            ('▮▮▮▮', 165, 365, 660, 755, 11), ('▮▮▮▮▮▮▮▮▮', 395, 775, 655, 748, 11),
            ('▮▮▮▮▮▮▮▮▮▮', 90, 780, 815, 950, 17), ('▮▮▮▮', 128, 395, 1070, 1170, 15), ('▮', 440, 500, 1040, 1130, 13),
            ('▮▮▮▮', 560, 805, 1050, 1150, 15)):
        (s0, _), (s1, o1) = at(u0, v0), at(u1, v1)
        plain(m, OLD_CUT, put, UP, word, s0, s1, -o1, (v1 - v0) * k * .85, bold * k, dotted=True)
    for line in (((470, 45), (40, 45), (45, 1230)), ((880, 440), (870, 1230))):
        stroke(m, OLD_CUT, put, UP, [(s, -o) for s, o in (at(*p) for p in line)], .003)


def fallen(m, grade, f):
    """A few yellow leaves on the earth."""
    for k in range(40):
        s, o = (.52 + .3 * (k * .618 % 1)) * (-1) ** k, -.3 + 3.4 * (k * .382 % 1)
        x, z = f.at(s, o)
        y, a = drawn(grade, x, z) + .045, 2.4 * k
        ring = [(x + .045 * math.cos(a + q), y + .012 * (j % 2), z + r * math.sin(a + q))
                for j, (q, r) in enumerate(((0, .045), (1.3, .03), (3.1, .045), (4.8, .03)))]
        m.face(('plain__b5903a', 'plain__9a6a3a', 'plain__c2b070')[k % 3], ring, UP)


def neighbours(m, grade):
    """Behind the ball: two fenced graves and a stone, as photograph 06 shows them, without names."""
    enclosure(m, BLACK, grade, 824.2, 827.4, 1593.0, 1595.7, 'black')
    blank(m, facing((824.6, 1594.3), EAST), grade, 'plaster_worn__7c8079',
          [(-.34, 0), (.3, 0), (.41, .8), (.04, .64), (-.41, .98)], .14)
    enclosure(m, BLACK, grade, 816.6, 820.0, 1588.9, 1592.3, 'black')
    blank(m, facing((817.2, 1591.4), EAST), grade, 'plaster_worn__a8705c',
          [(-.27, 0), (.25, 0), (.36, 1.35), (-.36, 1.18)], .14)
    blank(m, facing((817.2, 1589.8), EAST), grade, 'plaster_worn__d3d6d6',
          [(-.3, 0), (.3, 0), (.3, .75), (.06, .78), (.06, .98), (.24, .98), (.24, 1.1), (.06, 1.1), (.06, 1.32),
           (-.06, 1.32), (-.06, 1.1), (-.24, 1.1), (-.24, .98), (-.06, .98), (-.06, .78), (-.3, .75)], .12)
    blank(m, facing((820.0, 1595.9), EAST), grade, 'plaster_worn__5b5650',
          [(-.33, 0), (.3, 0), (.4, .95), (-.4, .85)], .12)


def hodovanets(m, grade):
    """The stele, the kerb of the grave behind it, flags before it and at its north side."""
    f = facing(STELE, WEST)
    low = drawn(grade, *STELE)
    stele(m, f, low)
    ring = [(-.88, .74), (.88, .74), (.88, -1.4), (-.88, -1.4)]
    y = max(grade(*f.at(*p)) for p in ring) + .09
    for s0, s1, o0, o1 in ((-.88, .88, .6, .74), (-.88, .88, -1.4, -1.27), (-.88, -.75, -1.27, .6),
                           (.75, .88, -1.27, .6)):
        f.block(m, KERB, s0, s1, y - .8, y, o0, o1)
    f.block(m, 'limestone_slab__8f918d', -.75, .75, y - .7, y - .05, -1.27, .6)
    if m.full:
        for k in range(18):
            s, o = (.45 + .25 * (k * .618 % 1)) * (-1) ** k, .88 - .2 * (k * .382 % 1) * (k % 3)
            x, z = f.at(s * 1.6, o)
            sprout(m, ('plain__5c8c3c', 'plain__6f9c48')[k % 2], (x, z), drawn(grade, x, z), .17, .2, 7, k)
    enclosure(m, GREEN, grade, 761.0, 764.0, 1602.2, 1604.8, 'scroll')
    blank(m, facing((763.4, 1604.2), WEST), grade, 'plaster_worn__7d8894',
          [(-.45, 0), (.45, 0), (.5, 1.5), (.3, 1.42), (-.5, .95)], .14)
    enclosure(m, SILVER, grade, 763.5, 766.4, 1607.1, 1610.2, 'scroll', .8)
    blank(m, facing((765.8, 1608.1), WEST), grade, 'plaster_worn__8a8580',
          [(-.4, 0), (.4, 0), (.38, 1.5), (.3, 1.58), (-.34, 1.56), (-.4, 1.45)], .2)
    blank(m, facing((768.6, 1603.4), WEST), grade, 'plaster_worn__343634',
          [(-.34, 0), (.34, 0), (.34, .8), (-.34, .8)], .14)
    bush(m, (758.5, 1609.6), 2.3)
    loaf(m, grade, (759.3, 1608.35), (763.1, 1608.35), .42, .2, .13, 190, FERN, 8)
    loaf(m, grade, (759.6, 1604.55), (764.2, 1604.55), .33, .36, .11, 150, FERN, 9)
    bench(m, grade, (761.4, 1609.35))


def bench(m, grade, c):
    """The small bench at the right of the grave: a board on two green posts."""
    y = drawn(grade, *c)
    m.box('wood_planks__a58a84', c, (0, 1), .5, .13, y + .42, y + .47)
    for z in (-.36, .36):
        m.box(GREEN, (c[0], c[1] + z), (0, 1), .04, .1, y - .4, y + .42)


def paved(m, grade, x0, x1, z0, z1, size):
    """Flags of uneven tone on the ground; earth shows between them."""
    sheet = lambda a, b, c, d: [(a, c), (b, c), (b, d), (a, d)]
    if not m.full:
        draped(m, FLAGS[0], grade, [sheet(x0, x1, z0, z1)], .05)
        return
    draped(m, EARTH, grade, [sheet(x0, x1, z0, z1)], .03)
    nx, nz = (max(1, round((b - a) / size)) for a, b in ((x0, x1), (z0, z1)))
    for i in range(nx):
        for j in range(nz):
            a, c = x0 + (x1 - x0) * i / nx, z0 + (z1 - z0) * j / nz
            cell = sheet(a + .02, a + (x1 - x0) / nx - .02, c + .02, c + (z1 - z0) / nz - .02)
            draped(m, FLAGS[(i * 5 + j * 7 + i * j) % 3], grade, [cell], .055)


def patch(m, mat, grade, c, half_x, half_z):
    """Bare ground with a ragged edge, a rounded rectangle about c."""
    count = 28 if m.full else 12
    ring = []
    for k in range(count):
        a, far = 2 * math.pi * k / count, 1 - .1 * (k * .618 % 1)
        s, t = (math.copysign(abs(v) ** .45, v) * far for v in (math.cos(a), math.sin(a)))
        ring.append((c[0] + half_x * s, c[1] + half_z * t))
    draped(m, mat, grade, [[c, a, b] for a, b in zip(ring, ring[1:] + ring[:1])], .03)


def along(m, grade, mat, a, b, half, foot, top, step=1.0):
    """A kerb or low wall whose top and foot follow the ground."""
    f = Frame(a, b)
    count = max(1, round(f.length / step))
    rows = []
    for k in range(count + 1):
        s = f.length * (k / count - .5)
        y = drawn(grade, *f.at(s))
        rows.append([f.p(s, y + h, o) for h, o in ((foot, half), (top, half), (top, -half), (foot, -half))])
    for p, q in zip(rows, rows[1:]):
        for j, out in enumerate((f.out, UP, tuple(-v for v in f.out))):
            m.face(mat, [p[j], q[j], q[j + 1], p[j + 1]], out)
    for ring, sign in ((rows[0], -1), (rows[-1], 1)):
        m.face(mat, ring, (f.d[0] * sign, 0, f.d[1] * sign))


def taroev(m, grade):
    """The obelisk with its box; the path, the bed and the low wall behind."""
    f = facing(OBELISK, EAST)
    y = max(drawn(grade, *f.at(s, o)) for s in (-.43, .43) for o in (0, 2.5))
    obelisk(m, f, y - .03)
    lily_box(m, facing(f.at(0, .5), EAST), y)
    patch(m, GRAVEL, grade, (757.5, 1613.95), 3.25, 1.95)
    paved(m, grade, 751.6, 754.2, 1600.5, 1620.5, .95)
    paved(m, grade, 754.25, 758.95, 1604.0, 1609.0, .95)
    paved(m, grade, 759.0, 762.0, 1605.05, 1606.05, .95)
    along(m, grade, LIME, (751.45, 1600.5), (751.45, 1620.5), .09, -.5, .17)
    along(m, grade, LIME, (760.5, 1616.2), (754.4, 1616.2), .08, -.5, .14)
    loaf(m, grade, (749.4, 1600.5), (749.4, 1620.5), 1.9, .78, .145, 205, FERN, 5)
    loaf(m, grade, (755, 1617.0), (760.5, 1617.0), .6, .45, .15, 130, FERN, 6)
    along(m, grade, LIME, (746.9, 1600.5), (746.9, 1620.5), .1, -.6, .56)
    along(m, grade, KERB, (746.9, 1600.5), (746.9, 1620.5), .13, .56, .62)
    for k in range(6):
        c = 746.9, 1602.5 + 3.2 * k
        m.box(KERB, c, (0, 1), .22, .17, drawn(grade, *c) - .5, drawn(grade, *c) + .84)
    m.solid((746.9, 1600.5), (746.9, 1620.5), .27, grade(746.9, 1620.5) - .5,
            grade(746.9, 1600.5) + .6)
    if m.full:
        dice, tones = random.Random(4), ('plain__8f6fae', 'plain__b78bb8', 'plain__d5c3d6')
        for k in range(210):                              # columbine in flower, at the far side of the bed
            x, z = 747.7 + 2.1 * dice.random() ** 1.4, dice.uniform(1600.8, 1620.2)
            sprout(m, tones[k % 3], (x, z), drawn(grade, x, z) + dice.uniform(.72, .9), .09, .08, 2, k)


def build(m, grade):
    egg_grave(m, grade)
    hodovanets(m, grade)
    taroev(m, grade)
    for x0, x1, z0, z1 in ((816.2, 833.5, 1588.5, 1598.0), (746.5, 764.5, 1600.3, 1618.0),
                           (764.5, 769.2, 1603.5, 1611.0)):
        keep_clear(m, grade, [(x0, z0), (x1, z0), (x1, z1), (x0, z1)])


SIGHTS = {'cemetery-graves': Sight('Старий цвинтар: могили Микити Годованця й сержанта Тароєва', 800123377, build,
                                   reach=125)}
