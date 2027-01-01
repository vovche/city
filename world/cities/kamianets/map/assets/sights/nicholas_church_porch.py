"""The wooden porch before the west front (armenian-church/05, its side on nicholas-greek/15): boards under a sheet
roof bent like a kokoshnik, carved eaves boards, a door with a fanlight, walls of rounded logs. Depth is a guess.
"""
from nevsky_parts import bar
from nicholas_church_parts import GLASS, PLINTH, ZINC
from sight_kit import Frame

BOARD, LOG, CARVED, LEAF = 'wood_planks__b26a24', 'wood_raw__a8602a', 'wood_raw__5a3024', 'wood_planks__a5702f'
WHITE = 'plaster_worn__e4e2dc'
DEEP, SIDE = 2.4, 1.95                                         # from the church; half the width
# Right half of the roof edge and of the arch below it: metres from the middle, metres over the yard.
# Read off armenian-church/05 point by point.
OUTER = ((2.42, 3.24), (2.17, 3.42), (2.0, 3.66), (1.76, 3.97), (1.4, 4.34), (.98, 4.62), (.49, 4.8), (.2, 4.95), (0, 5.02))
INNER = ((2.34, 2.84), (2.0, 2.92), (1.76, 2.98), (1.6, 3.38), (1.32, 3.8), (.92, 4.12), (.48, 4.33), (.2, 4.4), (0, 4.42))


def both(half):
    """A half figure and its mirror image, from left to right."""
    return [(-s, h) for s, h in half] + [(s, h) for s, h in reversed(half[:-1])]


def shell(m, f, y):
    """The roof of sheet metal, boards beneath it, and the carved board in front."""
    outer, inner = both(OUTER), both(INNER)
    front, back = DEEP + .38, -.05
    for (a, h), (b, g) in zip(outer, outer[1:]):
        up = (f.d[0] * (h - g), b - a, f.d[1] * (h - g))
        for mat, drop, turn in ((ZINC, 0, 1), (CARVED, .05, -1)):
            m.face(mat, [f.p(a, y + h - drop, back), f.p(b, y + g - drop, back), f.p(b, y + g - drop, front),
                         f.p(a, y + h - drop, front)], tuple(k * turn for k in up))
    for k in range(len(outer) - 1):
        (a, h), (b, g), (c, u), (d, v) = outer[k], outer[k + 1], inner[k + 1], inner[k]
        for o, turn in ((front, 1), (front - .07, -1)):
            m.face(CARVED, [f.p(a, y + h, o), f.p(b, y + g, o), f.p(c, y + u, o), f.p(d, y + v, o)],
                   tuple(turn * q for q in f.out))
        m.face(CARVED, [f.p(d, y + v, front), f.p(c, y + u, front), f.p(c, y + u, front - .07), f.p(d, y + v, front - .07)],
               (f.d[0] * (u - v), d - c, f.d[1] * (u - v)))
    for k in (-1, 1):                                          # the ends of the board and of the sheet
        (a, h), (d, v) = (k * OUTER[0][0], OUTER[0][1]), (k * INNER[0][0], INNER[0][1])
        side = tuple(k * q for q in (f.d[0], 0, f.d[1]))
        m.face(CARVED, [f.p(a, y + h, front), f.p(d, y + v, front), f.p(d, y + v, front - .07), f.p(a, y + h, front - .07)], side)
        m.face(ZINC, [f.p(a, y + h, back), f.p(a, y + h, front), f.p(a, y + h - .05, front), f.p(a, y + h - .05, back)], side)
    if m.full:
        carving(m, f, y, outer, inner, front)


def carving(m, f, y, outer, inner, front):
    """Three raised courses along the carved board and teeth between them."""
    mix = lambda k, t: tuple(p + (q - p) * t for p, q in zip(outer[k], inner[k]))
    for t in (.06, .5, .94):
        line = [mix(k, t) for k in range(len(outer))]
        bar(m, CARVED, [f.p(s, y + h, front + .036) for s, h in line], .06)
        for (a, h), (b, g) in zip(line, line[1:]) if t < .9 else ():
            count = max(1, round(abs(complex(b - a, g - h)) / .11))
            for q in range(count):
                s, e = a + (b - a) * (q + .5) / count, h + (g - h) * (q + .5) / count - .1
                f.block(m, 'wood_raw__7a4632', s - .03, s + .03, y + e - .04, y + e + .04, front - .02, front + .025)


def face(m, f, y):
    """Boards with battens, the door and its fanlight between carved jambs, the icon over it."""
    arch = both(((SIDE, 3.0), (1.9, 3.74), *OUTER[3:]))
    low = lambda s: next(h + (g - h) * (s - a) / (b - a) for (a, h), (b, g) in zip(arch, arch[1:]) if a <= s <= b and b > a)
    top = [(s, y + h - .07) for s, h in arch]
    f.shape(m, BOARD, [(-SIDE, y + .1), (SIDE, y + .1), *reversed(top)], DEEP)
    for k in range(13) if m.full else ():
        s = -1.62 + .27 * k
        y0 = .1 if abs(s) > 1.05 else 3.42
        f.block(m, 'wood_raw__7d4417', s - .02, s + .02, y + y0, y + low(s) - .12, DEEP - .02, DEEP + .025)
    for k in (-1, 1):
        f.block(m, WHITE, k * 1.86 - .19, k * 1.86 + .19, y - .6, y + .58, DEEP - .2, DEEP + .16)
        f.block(m, BOARD, k * 1.86 - .15, k * 1.86 + .15, y + .58, y + 2.5, DEEP - .1, DEEP + .1)
        f.block(m, BOARD, k * 1.86 - .18, k * 1.86 + .18, y + 2.5, y + 2.84, DEEP - .1, DEEP + .13)
        f.block(m, CARVED, k * 1.86 - .24, k * 1.86 + .24, y + 2.84, y + 2.92, DEEP - .1, DEEP + .19)
        for s in (-.08, 0, .08) if m.full else ():
            f.block(m, 'wood_raw__8a4d1c', k * 1.86 + s - .012, k * 1.86 + s + .012, y + .61, y + 2.47, DEEP + .05, DEEP + .115)
    door(m, f, y)
    icon(m, f, y)


def door(m, f, y):
    jamb = ((-.94, .1), (-.94, 2.82), (-.42, 3.34), (.42, 3.34), (.94, 2.82), (.94, .1))
    if not m.full:
        f.shape(m, LEAF, [(s, y + h) for s, h in reversed(jamb)], DEEP + .05)
        return
    f.shape(m, LEAF, [(s, y + h) for s, h in reversed(jamb)], DEEP + .03, .1)
    for (a, h), (b, g) in zip(jamb, jamb[1:]):
        m.beam(CARVED, f.p(a, y + h, DEEP + .05), f.p(b, y + g, DEEP + .05), .14)
    for k in (-1, 1):
        f.shape(m, GLASS, [(k * s, y + h) for s, h in ((.13, 2.52), (.72, 2.52), (.72, 2.7), (.38, 3.08), (.13, 3.08))],
                DEEP + .04)
        for s, h in ((.27, 3.08), (.41, 3.03), (.56, 2.86)):
            f.block(m, WHITE, k * s - .01, k * s + .01, y + 2.52, y + h, DEEP + .03, DEEP + .055)
        leaf(m, f, k * .44, y)
    f.block(m, CARVED, -.04, .04, y + 2.4, y + 3.29, DEEP, DEEP + .08)
    f.block(m, 'wood_raw__c79a4a', -.86, .86, y + 2.32, y + 2.42, DEEP, DEEP + .09)
    f.block(m, 'wood_raw__6b3d18', -.012, .012, y + .1, y + 2.32, DEEP, DEEP + .06)
    m.beam('metal_painted__c0a050', f.p(.1, y + 1.1, DEEP + .1), f.p(.1, y + 1.32, DEEP + .1), .025)


def leaf(m, f, s, y):
    """A door leaf: three panels of slats laid as diamonds."""
    for k in range(3):
        c = y + .5 + .73 * k
        for a, b, h0, h1 in ((-.4, .4, .3, .35), (-.4, .4, -.35, -.3), (-.4, -.34, -.3, .3), (.34, .4, -.3, .3)):
            f.block(m, LEAF, s + a, s + b, c + h0, c + h1, DEEP, DEEP + .06)
        for r in (.1, .19, .28):
            pts = [f.p(s + a * r, c + b * r, DEEP + .045) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1), (1, 0))]
            bar(m, 'wood_raw__8a5a22', pts, .025)


def icon(m, f, y):
    """A framed icon: a saint in red before a blue sky."""
    f.block(m, 'wood_raw__c08a44', -.32, .32, y + 3.44, y + 4.1, DEEP, DEEP + .07)
    f.wall(m, 'plain__7fa3b5', -.25, .25, y + 3.51, y + 4.03, DEEP + .08)
    if m.full:
        for mat, pts, o in (('plain__8a4a3c', ((-.2, 3.42), (.2, 3.42), (.16, 3.62), (.07, 3.7), (-.07, 3.7), (-.16, 3.62)), .09),
                            ('plain__d8b45a', ((-.09, 3.7), (.09, 3.7), (.1, 3.82), (0, 3.9), (-.1, 3.82)), .1),
                            ('plain__c79c7c', ((-.045, 3.7), (.045, 3.7), (.045, 3.83), (-.045, 3.83)), .11)):
            f.shape(m, mat, [(s, y + h + .1) for s, h in pts], DEEP + o)


def porch(m, p, grade):
    f = Frame(p.at(0, -1), p.at(0, 1))                         # looks west; metres along it run south
    y = grade(*p.at(-DEEP)) + .02
    shell(m, f, y)
    face(m, f, y)
    foot = min(y, grade(*p.at(-DEEP))) - .8
    for k in (-1, 1):
        a, b = f.at(k * (SIDE + .02), .02), f.at(k * (SIDE + .02), DEEP - .07)
        g = Frame(b, a) if k > 0 else Frame(a, b)
        h = g.length / 2
        g.block(m, PLINTH, -h, h, foot, y + .38, -.27, .06)
        g.block(m, LOG, -h, h, y + .38, y + 3.02, -.1, 0)
        g.block(m, CARVED, -h, h, y + 3.02, y + 3.6, -.12, .03)
        for q in range(16) if m.full else ():
            c = y + .46 + .16 * q
            bar(m, LOG, [g.p(-h, c, .0), g.p(h, c, .0)], .13, (0, 1, 2, 3))
        for s in (-h, h) if m.full else ():
            g.block(m, LOG, s - .06, s + .06, y + .38, y + 2.95, -.05, .11)
        gutter(m, f, k, y)
        m.solid(a, f.at(k * (SIDE + .02), DEEP), .15, foot, y + 4)
    m.solid(f.at(-SIDE, DEEP - .1), f.at(SIDE, DEEP - .1), .2, foot, y + 4)
    f.block(m, 'stone_plinth__a79f95', -1.2, 1.2, foot, y + .1, DEEP - .3, DEEP + .5)
    c = f.at(0, DEEP + .3)
    m.beam(CARVED, (c[0], y + 4.9, c[1]), (c[0], y + 5.92, c[1]), .05)
    for h, w, tilt in ((5.66, .24, 0), (5.8, .1, 0), (5.36, .13, .05)):
        m.beam(CARVED, f.p(-w, y + h + tilt, DEEP + .3), f.p(w, y + h - tilt, DEEP + .3), .04)


def gutter(m, f, k, y):
    """The zinc gutter along the eaves of the porch and its thin pipe."""
    if m.full:
        s = k * 2.46
        m.beam(ZINC, f.p(s, y + 3.2, 0), f.p(s, y + 3.2, DEEP + .36), .11)
        bar(m, ZINC, [f.p(s, y + 3.16, DEEP + .1), f.p(k * 2.16, y + 2.76, DEEP + .02), f.p(k * 2.16, y + .3, DEEP + .02),
                      f.p(k * 2.3, y + .16, DEEP + .12)], .07)
