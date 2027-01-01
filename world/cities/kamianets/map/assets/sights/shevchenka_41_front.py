"""The portico of Shevchenka 41: four half columns, three blind niches, an entablature, an attic with a pediment,
the foot."""
from shevchenka_41_parts import (DARK_TIN, DULL, FOOT, LEDGE, LOW, TIN, WHITE, YELLOW, arch, band, column, imposts,
                                 shade, sweep, wall,
                                 waves)

COLUMNS = 2.15, 4.35, 6.55, 8.75                            # metres from the northern corner
MIDDLE, HIGH = 5.45, 5.1
NICHE, SPRING, DEEP = .66, 3.66, .26
PORTICO, BEAM = (1.8, 9.05), (1.95, 8.97)                  # the foot of the portico, its entablature
BLANK = 15.62                                               # here the porch begins
STEP, APEX, HALF = 1.98, 1.2, 3.5                           # the pediment: half its width, its rise, half of the attic
FRIEZE = [(0, 0), (.04, 0), (.05, .16), (.08, .18), (.1, .34), (.2, .4), (.24, .5), (0, .52)]
ARCHITRAVE = [(0, 0), (.0, .16), (.03, .17), (.03, .29), (.06, .32), (.08, .4), (.13, .43), (.14, .5), (-.1, .52)]
CROWN = [(0, 0), (.05, .02), (.07, .1), (.16, .2), (.16, .26), (.22, .3), (.22, .46), (.32, .52), (.34, .6), (-.05,
                                                                                                              .62)]
FRONT = .76                                                 # the face of the entablature


def niches(m, f):
    holes = [arch(f, (a + b) / 2, NICHE, .06, SPRING, YELLOW, DEEP) for a, b in zip(COLUMNS, COLUMNS[1:])]
    wall(m, f, YELLOW, 0, BLANK, LEDGE, 5.12, holes)
    for a, b in zip(COLUMNS, COLUMNS[1:]):
        c = (a + b) / 2
        band(m, f, c, SPRING, NICHE + .0, NICHE + .17, -.02, .07)
        imposts(m, f, c, NICHE, SPRING, .34)
        if m.full:
            band(m, f, c, SPRING, NICHE + .12, NICHE + .17, .06, .1)
            f.block(m, WHITE, a + .4, b - .4, 0, .085, -DEEP, .16)


def foot(m, f):
    """A long brown step, a higher one under the columns with sunk joints, a narrow one under the niches."""
    a, b = PORTICO
    f.block(m, FOOT, -.02, BLANK + .7, LOW, LEDGE, -.1, .34)
    f.block(m, FOOT, a, b, LOW, -.2, -.1, .78)
    f.block(m, shade(FOOT, .95), a + .06, b - .06, -.21, 0, -.1, .14)
    if m.full:
        for y in (-.5, -.8):                                # the joints of its blocks
            f.block(m, shade(FOOT, .72), a - .004, b + .004, y, y + .018, .7, .8)
        for k, y in ((k, y) for y in (-.482, -.782) for k in range(7)):
            s = a + .5 + k * .98 + (.45 if y < -.6 else 0)
            f.block(m, shade(FOOT, .72), s, s + .016, y, y + .282, .7, .8)
    f.solid(m, a, b, LOW, 0, .34, .44)


def entablature(m, f):
    a, b = BEAM
    f.block(m, WHITE, a + .02, b - .02, HIGH, HIGH + .5, -.1, FRONT - .01)
    sweep(m, f, WHITE, [(a, HIGH), (b, HIGH)], ARCHITRAVE, FRONT, FRONT)
    f.block(m, WHITE, a, b, HIGH - .001, HIGH + .02, -.1, FRONT)
    waves(m, f, a - .2, b + .2, .3, 5.76, FRONT + .24, 5.63)


def attic(m, f):
    """A white wall that rises to a gable in the middle; one cornice runs along both steps and over the gable."""
    o, back, c = .5, -.4, MIDDLE
    a, b, y = c - HALF, c + HALF, 6.14
    line = [(a, y), (c - STEP, y), (c, y + APEX), (c + STEP, y), (b, y)]
    f.shape(m, WHITE, [(a, 5.6), (b, 5.6), (b, y + .612), (a, y + .612)], o, o - back)
    f.shape(m, WHITE, [(s, h + .612) for s, h in line[1:-1]][::-1], o, o - back)
    sweep(m, f, WHITE, line, CROWN, o, o - back)
    over = .42
    edge = [(a - over, y + .63), *((s, h + .63) for s, h in line[1:-1]), (b + over, y + .63)]
    n = f.f.out
    for p, q in zip(edge, edge[1:]):                        # sheet metal on top
        steep = (p[1] - q[1]) / (q[0] - p[0])
        up = (f.f.d[0] * steep, 1, f.f.d[1] * steep)
        for h, sign, mat in ((.03, 1, TIN), (-.01, -1, shade(TIN, .6))):
            brim = (p, o + over), (q, o + over), (q, back - .1), (p, back - .1)
            m.face(mat, [f.p(s, v + h, k) for (s, v), k in brim], tuple(k * sign for k in up))
        for k, sign in ((o + over, 1), (back - .1, -1)):
            m.face(DARK_TIN, [f.p(s, v + h, k) for (s, v), h in ((p, -.01), (q, -.01), (q, .03), (p, .03))],
                   (n[0] * sign, 0, n[2] * sign))
    for (s, v), sign in ((edge[0], -1), (edge[-1], 1)):
        ends = (-.01, o + over), (-.01, back - .1), (.03, back - .1), (.03, o + over)
        m.face(DARK_TIN, [f.p(s, v + h, k) for h, k in ends], (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def corner(m, f, side):
    """The white frieze left of the portico with its sheet roof and parapet; it turns a metre round the corner."""
    a = BEAM[0] + .02
    f.moulding(m, WHITE, [(o, 4.62 + y * 1.02) for o, y in FRIEZE], 0, a, (1, 0))
    waves(m, f, -.3, a, .02, 5.27, .36, 5.17)
    f.block(m, WHITE, -.06, a + .14, 5.15, 5.6, -.3, .08)
    f.block(m, WHITE, -.1, a + .14, 5.6, 5.68, -.34, .13)
    f.block(m, TIN, -.12, a + .14, 5.68, 5.7, -.36, .15)
    end = side.length
    side.moulding(m, WHITE, [(o, 4.62 + y * 1.02) for o, y in FRIEZE], end - .9, end, (0, 1))
    side.block(m, DULL, end - .9, end + .02, LEDGE, 4.62, -.2, .05)
    side.block(m, WHITE, end - .9, end + .05, 4.62, 5.6, -.2, .05)
    side.block(m, WHITE, end - .94, end + .02, 5.15, 5.68, -.3, .11)


def right_frieze(m, f, end):
    f.moulding(m, WHITE, [(0, 4.68), (.05, 4.69), (.06, 4.84), (.16, 4.9), (.2, 5.0), (0, 5.02)], BEAM[1] - .02, end)


def front(m, f, side, end):
    niches(m, f)
    foot(m, f)
    for s in COLUMNS:
        column(m, f, s, .34, HIGH)
    entablature(m, f)
    attic(m, f)
    corner(m, f, side)
    right_frieze(m, f, end)
