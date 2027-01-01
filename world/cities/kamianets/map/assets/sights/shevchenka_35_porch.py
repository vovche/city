"""The porch of number 37: an arched brown door under a curved gable, a stepped wall over it.

Photographs a-ohi-20a/04 (2017, close) and a-shev-37/03 (2016). The name board, the flag and its holder are left out.
"""
import math

from shevchenka_17_kit import dome, panel, wire
from shevchenka_35_front import DOOR as MID, INNER, JOINT, PORCH, RETURN, STAND
from shevchenka_35_parts import BAND, CORNICE, CREAM, GLASS, IRON, TIN, WHITE, Wall, arc, cap, course, joints, rail, ribbon
from sight_kit import Hole, shade

HALF, SPRING = .9, 2.6                                      # the door: half its width, where its arch begins
STEP = -.66                                                 # its foot
OAK = 'wood_planks__4c2c1d'
PANEL, EDGE = shade(OAK, 1.18), shade(OAK, .72)
FRONT = -STAND


def porch(m, f):
    a, b = PORCH
    walls(m, f, a, b)
    archivolt(m, f)
    door(m, f)
    gable(m, f)
    attic(m, f)


def walls(m, f, a, b):
    hole = Hole(MID, f.y + STEP, 2 * HALF, SPRING + HALF - STEP, arch=HALF, back=OAK, deep=.32)
    gaps = [(MID - 1.36, MID + 1.36, 0, 4), (MID - .6, MID + .6, 3.5, 4)]
    joints(m, f, JOINT, a, b, gaps, FRONT)
    panel(m, f, CREAM, a, b, f.foot, 4.47, [hole], FRONT)
    for s, left in ((a, True), (b, False)):
        ends = (f.at(s, -INNER), f.at(s, FRONT)) if left else (f.at(s, FRONT), f.at(s, -INNER))
        side = Wall(*ends, f.y, f.foot)
        panel(m, side, CREAM, 0, side.length, f.foot, 4.47)
        joints(m, side, JOINT, 0, side.length, ())
    f.block(m, WHITE, a - .02, a + .34, .02, 3.8, FRONT - .01, FRONT + .04, sunk=False)
    slim = BAND if m.full else [BAND[0], BAND[4], BAND[5]]
    out = HALF + .02
    left = [(a - .02, -INNER), (a, FRONT + .045), (MID - out, FRONT + .045)]
    right = [(MID + out, FRONT + .001), (b, FRONT + .001), (b, -INNER)]
    course(m, WHITE, [f.at(*p) for p in left], f.y, slim)
    course(m, WHITE, [f.at(*p) for p in right], f.y, slim)
    # the raised field over the door that cuts through the string
    f.block(m, WHITE, MID - .56, MID + .56, 3.78, 4.2, FRONT - .02, FRONT + .13, sunk=False)
    if m.full:
        for s, y in ((MID + .02, 4.0), (MID - 1.55, 2.86), (MID + 1.62, 2.86)):     # white round lamps
            dome(m, f, 'plain__e9e9e4', s, y, .075, .075, FRONT + (.13 if y > 3 else 0), .12, 8)


def archivolt(m, f):
    """Two bands round the arch of the door, down to the foot at its jambs."""
    steps = 20 if m.full else 6
    at = lambda r: arc(MID, SPRING, r, r, steps=steps)
    for r0, r1, deep in ((HALF, 1.2, .07), (1.2, 1.33, .12)):
        ribbon(m, f, WHITE, at(r0), at(r1), FRONT + deep, deep + .02, ends=True)
    for side in (-1, 1):
        s = sorted((MID + side * HALF, MID + side * (HALF + .1)))
        rail(m, f, WHITE, s[0], s[1], STEP, 2.32, FRONT, FRONT + .03)


def door(m, f):
    """Two leaves of two panels, a row of panes, two square panels and a glazed half round over them."""
    back = FRONT - .3
    if not m.full:
        rail(m, f, GLASS, MID - .7, MID + .7, 2.7, 3.1, back, FRONT + .08)
        return
    bar = lambda s0, s1, y0, y1, o=.07, mat=OAK: rail(m, f, mat, MID + s0, MID + s1, y0, y1, back - .01, back + o)
    f.shape(m, GLASS, [(s, y) for s, y in arc(MID, SPRING + .02, .78, .78, steps=16)], back + .02)
    ribbon(m, f, OAK, arc(MID, SPRING, .78, .78, steps=16), arc(MID, SPRING, .895, .895, steps=16), back + .09, .1)
    bar(-.89, .89, 2.5, 2.62, .1)
    for a in (62, 118):
        c, z = math.cos(math.radians(a)), math.sin(math.radians(a))
        wire(m, f, OAK, [(MID + .3 * c, SPRING), (MID + .8 * c, SPRING + .8 * z)], back + .06, .045)
    for a, b in ((-.89, -.78), (.78, .89), (-.05, .05)):
        bar(a, b, STEP, 2.5, .085)
    for y0, y1 in ((1.97, 2.08), (1.66, 1.76), (STEP + .02, STEP + .16)):
        bar(-.78, .78, y0, y1, .075)
    for side in (-1, 1):
        a, b = sorted((side * .05, side * .78))
        square = lambda y0, y1, inset=.09: (bar(a + inset, b - inset, y0, y1, .045, PANEL),
                                            bar(a + inset + .07, b - inset - .07, y0 + .07, y1 - .07, .07, OAK))
        square(2.13, 2.45)
        for k in range(3):
            s = a + (b - a) * (k + .5) / 3
            bar(s - .1, s + .1, 1.77, 1.96, .02, GLASS)
        square(.55, 1.58)
        square(.12, .47)
        square(-.5, .03)
        bar(a + .06, b - .06, .5, .53, .09, EDGE)
        m.beam(IRON, f.p(MID + side * .16, .28, back + .15), f.p(MID + side * .16, .75, back + .15), .03)
        for y in (.3, .73):
            m.beam(IRON, f.p(MID + side * .16, y, back + .05), f.p(MID + side * .16, y, back + .15), .025)
    f.block(m, 'stone_plinth__8f8b85', MID - HALF + .01, MID + HALF - .01, STEP - .25, STEP + .015, FRONT - .33,
            FRONT + .1, sunk=False)


def gable(m, f):
    """The main cornice itself, bent up from corner to corner, over a cream field with two uprights; under the field only the
    lower steps of the cornice run straight on."""
    a, b = PORCH
    lower = [*CORNICE[:5], (.2, 4.33), (0, 4.36)]
    course(m, WHITE, [f.at(a + RETURN, FRONT), f.at(b - RETURN, FRONT)], f.y, lower if m.full else [lower[0], *lower[4:]])
    base, half, rise, field = 4.43, 2.78, 1.18, .4
    r = (half * half + rise * rise) / (2 * rise)
    steps = 24 if m.full else 6

    def curve(cut):
        """The circle `cut` metres inside of the edge, from the left to the right."""
        q, middle, low = r - cut, base + rise - r, base - .09 * cut / field
        turn = math.acos((low - middle) / q)
        return [(MID - q * math.sin(turn * (1 - 2 * k / steps)),
                 middle + q * math.cos(turn * (1 - 2 * k / steps))) for k in range(steps + 1)]
    f.shape(m, CREAM, curve(field), FRONT + .05)
    rows = [(.05, field), (.13, .385), (.13, .31), (.24, .27), (.26, .2), (.36, .14), (.4, .05), (.42, 0)]
    bend(m, f, WHITE, curve, rows if m.full else [rows[0], rows[1], rows[-1]])
    if m.full:
        for c, e, y0, y1 in ((-.74, -.56, 4.34, 4.99), (.42, .6, 4.34, 4.99), (-.8, .66, 4.98, 5.1)):
            f.block(m, WHITE, MID + c, MID + e, y0, y1, FRONT + .04, FRONT + .11, sunk=False)
        for c in (-.65, .51):
            f.block(m, WHITE, MID + c - .14, MID + c + .14, 4.34, 4.4, FRONT + .04, FRONT + .14, sunk=False)
    front, back = FRONT + .47, -INNER - .6
    for (s0, y0), (s1, y1) in zip(curve(0), curve(0)[1:]):
        lean = ((s0 + s1) / 2 - MID) * .45
        up = (f.f.d[0] * lean, 1, f.f.d[1] * lean)
        lid = [f.p(s0, y0 + .035, front), f.p(s1, y1 + .035, front), f.p(s1, y1 + .035, back), f.p(s0, y0 + .035, back)]
        m.face(TIN, lid, up)
        m.face(TIN, [(x, y - .035, z) for x, y, z in lid], tuple(-k for k in up))
        m.face(TIN, [lid[0], lid[1], f.p(s1, y1, front), f.p(s0, y0, front)], f.f.out)


def bend(m, f, mat, curve, rows):
    """A moulding [(metres out, metres inside of the edge), ...] led along the curves `curve(cut)`."""
    middle = f.y + 1.6
    for (o0, c0), (o1, c1) in zip(rows, rows[1:]):
        low, high = curve(c0), curve(c1)
        for p, q, u, v in zip(low, low[1:], high[1:], high):
            s, y = (p[0] + q[0]) / 2 - MID, (p[1] + q[1]) / 2 + f.y - middle
            long = math.hypot(s, y)
            down = (o0 - o1) / long
            out = [f.f.out[k] * (c0 - c1) + side * down for k, side in enumerate((f.f.d[0] * s, y, f.f.d[1] * s))]
            m.face(mat, [f.p(*p, FRONT + o0), f.p(*q, FRONT + o0), f.p(*u, FRONT + o1), f.p(*v, FRONT + o1)], out)


def attic(m, f):
    """The stepped wall behind the gable: a wide block, a narrower one, a raised middle over a shallow recess."""
    o0, o1 = -INNER - .75, FRONT - .02
    for a, b, foot, top in ((14.36, 18.5, 4.4, 5.82), (15.36, 17.5, 5.7, 6.66)):
        f.block(m, CREAM, a, b, foot, top - .18, o0, o1, sunk=False)
        cap(m, f, a, b, o0, o1, top)
    f.block(m, CREAM, MID - .36, MID + .36, 6.6, 6.7, o0, o1 + .02, sunk=False)
    cap(m, f, MID - .36, MID + .36, o0, o1 + .04, 6.84)
    if not m.full:
        return
    for s0, s1 in ((14.34, 14.62), (18.24, 18.52)):
        f.block(m, WHITE, s0, s1, 4.5, 5.63, o1 - .02, o1 + .04, sunk=False)
    for side in (-1, 1):                                    # the flat strips and the two small brackets of the middle
        f.block(m, CREAM, *sorted((MID + side * .42, MID + side * 1.0)), 5.84, 6.4, o1 - .02, o1 + .07, sunk=False)
        f.block(m, WHITE, *sorted((MID + side * .2, MID + side * .42)), 6.14, 6.26, o1 - .02, o1 + .09, sunk=False)
    s, y = MID + .08, 6.02                                  # a small patch without plaster under the recess
    for mat, wide, high, o in ((shade(CREAM, .94), .22, .19, .012), ('brick_old__cfa292', .12, .13, .026)):
        rim = [(s + wide * math.cos(t) * (.86 + .14 * (k * .618 % 1)), y + high * math.sin(t) * (.8 + .2 * (k * .382 % 1)))
               for k, t in enumerate(2 * math.pi * j / 11 for j in range(11))]
        f.shape(m, mat, rim, o1 + o)
