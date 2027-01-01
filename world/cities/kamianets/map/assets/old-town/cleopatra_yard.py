"""Round the Cleopatra hotel: portico, corner terrace, court loggia, stone and iron fence.

The dark glazed screen that closes the court loggia and its back are a guess.
"""
import math

from cleopatra_parts import SHEET, WOOD, bracket, column, entablature, sash
from cleopatra_roof import CREAM, meet, tent
from town_kit import DOWN, GLASS, IRON, LAMP, UP, WHITE, Frame, Hole, balustrade, drawn, knit, lathe, thread

STONE, CAP = 'stone_rubble__7d7a6c', 'roof_seam__403836'
LEAF, YEW = 'plain__3b4d22', 'plain__2b3b1c'
DARK, TREAD = 'plain__191713', 'stone_plinth__8d897d'
NEAR, FAR_END = (-62.7, -30.2), (-63.8, -50.1)        # the houses the fence runs between
PIERS = (.55, 3.0, 8.3, 11.0, 13.35, 19.25)
GATE = (4, 5)
BEAM = 2.92                                           # underside of the terraces


def porch(m, f, y, foot):
    """Pedimented portico on two pairs of columns, doors behind it, two low steps."""
    c = f.length / 2 - 7.05
    for i in range(2):
        f.block(m, TREAD, c - 2.75 + i * .3, c + 2.75 - i * .3, foot, y + .14 * (i + 1), -.05, 2.75 - .4 * i)
    for s in (-2.12, -1.5, 1.5, 2.12):
        column(m, f, c + s, 1.75, y, 2.92, .15, .28, foot)
    entablature(m, f, c - 2.42, c + 2.42, y + 2.92, y + 3.6, -.05, 2.0)
    front = Frame(f.at(c - 1, 1.95), f.at(c + 1, 1.95))
    front.shape(m, WHITE, [(-2.38, y + 3.6), (2.38, y + 3.6), (0, y + 4.62)], 0)
    tent(m, front, y + 3.6, 2.38, 1.02, 2.0, .24, .24)
    f.block(m, WHITE, c - 1.35, c + 1.35, y + .3, y + 2.9, -.05, .06)
    f.block(m, WOOD, c - 1.15, c + 1.15, y + .3, y + 2.75, -.05, .1)
    if not m.full:
        return
    for s in (-.58, .58):
        f.wall(m, GLASS, c + s - .4, c + s + .4, y + .85, y + 2.6, .125)
        f.block(m, IRON, c + s * .2 - .02, c + s * .2 + .02, y + 1.1, y + 1.5, .1, .17)
    medal = [(math.cos(k * math.pi / 5) * .26, y + 3.97 + math.sin(k * math.pi / 5) * .17) for k in range(10)]
    front.shape(m, WHITE, medal, .06, .05)


def podium(m, walls, at, y, foot, deck):
    """The ground storey fills the corner beside the entrance block and carries a terrace."""
    p, q, inner = walls[9].a, walls[10].a, at['notch']
    east, south = Frame(p, at['entry']), Frame(q, p)
    for f, count in ((east, 3), (south, 1)):
        h, step = f.length / 2, (f.length - .6) / count
        m.panel(TREAD, f.a, f.b, foot, y + .2)
        spots = [(k + .5) * step - h + .3 for k in range(count)]
        holes = [Hole(s, y + .25, step - .75, 2.45, back=GLASS, deep=.3) for s in spots]
        m.panel(CREAM, f.a, f.b, y + .2, y + BEAM, holes, edge=WHITE)
        for hole in holes if m.full else ():
            sash(m, f, hole, 3, -.2)
        for k in range(count + 1):
            column(m, f, min(max(k * step - h + .3, -h + .2), h - .25), .12, y, BEAM, .15, .2)
        entablature(m, f, -h, h - (.35 if f is east else 0), y + BEAM, y + deck, -.1, .32)
        balustrade(m, WHITE, f.at(-h + .1, .1), f.at(h - .1, .1), y + deck, .95)
        m.solid(f.a, f.b, .22, foot, y + deck + .9)
    m.lid(TREAD, [at['entry'], p, q, inner], y + deck - .02)


def loggia(m, walls, y, foot, deck):
    """Between the blocks: a dark recess behind columns, a balustraded terrace and a room with one window above."""
    front, court = walls[9], walls[8]
    a = court.at(-court.length / 2 + 1.1)
    b = meet(Frame(a, (a[0] + court.n[0], a[1] + court.n[1])), walls[6], 0, 0)
    f = Frame(a, b)
    h = f.length / 2
    side = front.length / 2
    entablature(m, front, side - 1.35, side, y + BEAM, y + deck, -.05, .75)
    column(m, front, side - 1.12, .5, y, BEAM, .15, .05, foot)
    column(m, front, side - .2, .5, y, BEAM, .15, .05, foot)
    entablature(m, f, -h, h, y + BEAM, y + deck, -2.5, 0)
    balustrade(m, WHITE, f.at(-h + .1, -.15), f.at(h - .1, -.15), y + deck, .98)
    for s in (-h + .35, -h + 2.6, h - 2.3, h - .35):
        column(m, f, s, -.35, y, BEAM, .17, .05, foot)
    recess(m, f, h, y, foot)
    room = [Hole(-.9, y + deck + .15, 2.5, 2.0, back=GLASS, deep=.15)]
    a, b = f.at(-h, -2.5), f.at(h, -2.5)
    m.panel(CREAM, a, b, y + deck, y + 6.05, room, edge=WHITE)
    back = Frame(f.at(h, -5.7), f.at(-h, -5.7))
    m.panel(CREAM, back.a, back.b, y + BEAM + .02, y + 6.2)
    line = Frame(a, b)
    entablature(m, line, -h, h, y + 5.98, y + 6.5, -.1, .28)
    m.face(SHEET, [line.p(-h, y + 6.52, .6), line.p(h, y + 6.52, .6), line.p(h, y + 7.1, -3.4), line.p(-h, y + 7.1, -3.4)], UP)
    line.wall(m, SHEET, -h, h, y + 6.34, y + 6.52, .6)
    m.face(WHITE, [line.p(-h, y + 6.48, .6), line.p(h, y + 6.48, .6), line.p(h, y + 6.48, 0), line.p(-h, y + 6.48, 0)], DOWN)
    m.panel(CREAM, back.at(-h, .19), back.at(h, .19), y + 6.1, y + 7.09)
    for u, side in ((-h + .03, -1), (h - .03, 1)):
        out = (f.d[0] * side, 0, f.d[1] * side)
        low = y + BEAM + .02
        m.face(CREAM, [f.p(u, low, -2.5), f.p(u, low, -5.7), f.p(u, y + 7.05, -5.7), f.p(u, y + 6.4, -2.5)], out)
    balustrade(m, WHITE, f.at(h - .12, -.3), f.at(h - .12, -2.4), y + deck, .98, ends=False)
    if m.full:
        loggia_trim(m, line, room, y, deck)


def recess(m, f, h, y, foot):
    """Dark ceiling and a dark glazed screen under the terrace."""
    m.lid(DARK, [f.at(s, o) for s, o in ((-h, -.12), (h, -.12), (h, -4.0), (-h, -4.0))], y + BEAM - .03, DOWN)
    f.wall(m, DARK, -h, h, foot, y + BEAM + .1, -4.0)
    m.solid(f.at(-h, -4.0), f.at(h, -4.0), .15, foot, y + BEAM)
    for k in range(9 if m.full else 0):
        s = -h + .06 + (2 * h - .12) * k / 8
        f.block(m, WOOD, s - .05, s + .05, foot, y + BEAM, -4.05, -3.92)
    for low in (.75, 2.2) if m.full else ():
        f.block(m, WOOD, -h, h, y + low, y + low + .08, -4.05, -3.94)


def loggia_trim(m, line, room, y, deck):
    """Pairs of pilasters with lanterns beside the window, its crossed glazing bars."""
    for hole in room:
        w = hole.w / 2
        for s in [hole.s + sign * (w + d) for sign in (-1, 1) for d in (.36, 1.16)]:
            line.block(m, WHITE, s - .13, s + .13, y + deck, y + 5.98, -.03, .12)
            line.block(m, WHITE, s - .19, s + .19, y + 5.76, y + 5.96, -.03, .19)
        for sign in (-1, 1):
            bracket(m, line, hole.s + sign * (w + .76), y + 5.15)
        panes = max(1, round(hole.w))
        for k in range(panes):
            s0, s1 = (hole.s - w + hole.w * (k + d) / panes for d in (0, 1))
            m.beam(WOOD, line.p(s0, hole.y, -.1), line.p(s1, hole.y + 2.0, -.1), .05)
            m.beam(WOOD, line.p(s1, hole.y, -.07), line.p(s0, hole.y + 2.0, -.07), .05)
            line.wall(m, WOOD, s1 - .04, s1 + .04, hole.y, hole.y + 2.0, -.05)


def cone4(m, mat, f, s, o, y, half, rise):
    """Low pyramid on a square pier."""
    ring = [f.p(s + a * half, y, o + b * half) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    tip = f.p(s, y + rise, o)
    for p, q in zip(ring, ring[1:] + ring[:1]):
        mid = ((p[0] + q[0]) / 2 - tip[0], .6, (p[2] + q[2]) / 2 - tip[2])
        m.face(mat, [p, q, tip], mid)


def pier(m, f, s, y):
    """Rubble pier with a dark pyramid and a lantern."""
    f.block(m, STONE, s - .37, s + .37, y - 1, y + 2.3, -.37, .37)
    f.block(m, CAP, s - .47, s + .47, y + 2.3, y + 2.38, -.47, .47)
    cone4(m, CAP, f, s, 0, y + 2.38, .47, .3)
    had = drawn(m)
    lathe(m, IRON, f.at(s), y, [(.05, 2.6), (.05, 2.76), (.12, 2.8)], 6)
    lathe(m, LAMP, f.at(s), y, [(.1, 2.8), (.17, 3.14)], 6, .3)
    lathe(m, IRON, f.at(s), y, [(.22, 3.13), (.2, 3.17), (.05, 3.33), (.02, 3.45)], 6, .3)
    m.solid(f.at(s - .37), f.at(s + .37), .37, y - 1, y + 2.6)
    if m.full:
        for k in range(3):
            t = 2 * math.pi * k / 6 + .3
            c, r = f.at(s), (math.cos(t), math.sin(t))
            for sign in (-1, 1):
                m.beam(IRON, (c[0] + r[0] * .1 * sign, y + 2.8, c[1] + r[1] * .1 * sign),
                       (c[0] + r[0] * .175 * sign, y + 3.14, c[1] + r[1] * .175 * sign), .022)
    thread(m, LAMP, [f.p(s, y + 2.7), f.p(s - .19, y + 3.15), f.p(s + .19, y + 3.15)])
    knit(m, had, IRON, LAMP)


def arc(f, s0, s1, y, rise, n=10):
    return [f.p(s0 + (s1 - s0) * k / n, y + rise * math.sin(math.pi * k / n)) for k in range(n + 1)]


def railing(m, f, s0, s1, y):
    """Stone wall with an arched forged grille between two piers."""
    f.block(m, STONE, s0, s1, y - 1, y + .85, -.2, .2)
    f.block(m, TREAD, s0, s1, y + .85, y + .92, -.24, .24)
    m.solid(f.at(s0), f.at(s1), .22, y - 1, y + 2)
    if not m.full:
        f.block(m, IRON, s0, s1, y + 1.75, y + 1.95, -.03, .03)
        return
    curve = arc(f, s0, s1, y + 1.72, .34)
    for p, q in zip(curve, curve[1:]):
        m.beam(IRON, p, q, .05)
        m.beam(IRON, (p[0], p[1] - .2, p[2]), (q[0], q[1] - .2, q[2]), .035)
    count = round((s1 - s0) / .17)
    for k in range(1, count):
        s = s0 + (s1 - s0) * k / count
        m.beam(IRON, f.p(s, y + .9), f.p(s, y + 1.72 + .34 * math.sin(math.pi * k / count)), .028)


def gate(m, f, s0, s1, y):
    """Closed carriage gate: solid foot, square lattice, a double arch of scrolls."""
    mid = (s0 + s1) / 2
    f.block(m, SHEET, s0 + .05, mid - .05, y + .06, y + 1.0, -.03, .03)
    f.block(m, SHEET, mid + .05, s1 - .05, y + .06, y + 1.0, -.03, .03)
    f.block(m, IRON, mid - .05, mid + .05, y + .04, y + 3.5, -.06, .06)
    m.solid(f.at(s0), f.at(s1), .12, y - .5, y + 3)
    curves = [arc(f, s0, s1, y + low, rise, 16) for low, rise in ((2.5, .85), (2.2, .85))]
    for curve in curves if m.full else curves[:1]:
        for p, q in zip(curve, curve[1:]):
            m.beam(IRON, p, q, .06)
    if not m.full:
        return
    for p, q in zip(curves[0], curves[1][1:]):
        m.beam(IRON, p, q, .035)
    for p, q in zip(curves[0][1:], curves[1]):
        m.beam(IRON, p, q, .035)
    count = 18
    for k in range(count + 1):
        s = s0 + .04 + (s1 - s0 - .08) * k / count
        m.beam(IRON, f.p(s, y + 1.0), f.p(s, y + 2.2 + .85 * math.sin(math.pi * k / count)), .03)
    for k in range(5):
        f.block(m, IRON, s0 + .05, s1 - .05, y + 1.28 + .28 * k, y + 1.31 + .28 * k, -.015, .015)


def shrub(m, f, s, o, y, r, tall, mat=LEAF, sides=9):
    """A clipped ball or, when tall, a thuja."""
    rows = [(.75, 0), (1, .22), (.95, .45), (.7, .72), (.35, .92), (.02, 1)]
    if tall > 1.5:
        rows = [(.84, 0), (1, .1), (1, .45), (.94, .78), (.72, .93), (.02, 1)]
    lathe(m, mat, f.at(s, o), y - .05, [(r * k, tall * h) for k, h in (rows if m.full else rows[::2] + rows[-1:])], sides)


def fence(m, grade):
    f = Frame(NEAR, FAR_END)
    f = Frame(f.at(-f.length / 2, .65), f.at(f.length / 2, .65))
    start = -f.length / 2
    for s in PIERS:
        pier(m, f, start + s, grade(*f.at(start + s)))
    for k in range(3):
        s0, s1 = start + PIERS[k] + .37, start + PIERS[k + 1] - .37
        railing(m, f, s0, s1, min(grade(*f.at(s)) for s in (s0, s1)))
    s0, s1 = (start + PIERS[k] + d for k, d in zip(GATE, (.37, -.37)))
    gate(m, f, s0, s1, max(grade(*f.at(s)) for s in (s0, s1)))
    leaf(m, f, start + PIERS[3] + .3, grade(*f.at(start + PIERS[3])))
    bed(m, f, start, grade)
    for s in (PIERS[4] + .75, PIERS[5] - .85):
        c, y = f.at(start + s, .75), grade(*f.at(start + s, .75))
        lathe(m, 'stone_plinth__8a6a50', c, y, [(.26, -.1), (.38, .5), (.41, .55), (.3, .56)], 10)
        shrub(m, f, start + s, .75, y + .5, .33, 1.75, YEW)


def leaf(m, f, s, y):
    """The wicket stands open into the yard."""
    rail = lambda h: m.beam(IRON, f.p(s, y + h, -.4), f.p(s, y + h, -1.6), .05)
    for h in (.15, 1.0, 2.1):
        rail(h)
    for k in range(9 if m.full else 2):
        o = -.4 - 1.2 * k / (8 if m.full else 1)
        m.beam(IRON, f.p(s, y + .1, o), f.p(s, y + 2.15 + (.2 if k % 2 else .1), o), .035)


def bed(m, f, start, grade):
    """Kerbed strip of box balls, low hedge and thujas before the fence."""
    for k in range(4):
        s0, s1 = start + .1 + 2.75 * k, start + .1 + 2.75 * (k + 1)
        y = max(grade(*f.at(s, 1.3)) for s in (s0, s1))
        f.block(m, TREAD, s0, s1, y - .8, y + .12, 2.0, 2.14)
        f.block(m, 'plain__4a3c2c', s0, s1, y - .8, y + .06, .38, 2.0)
        f.block(m, YEW, s0 + .15, s1 - .25, y, y + .62, .5, 1.0)
        if not m.full:
            continue
        for j, (r, tall) in enumerate(((.42, .72), (.34, .55), (.46, .8), (.36, .58))):
            shrub(m, f, s0 + .4 + .68 * j, 1.5 - .1 * (j % 2), y + .05, r, tall, 'plain__5d6b22' if (j + k) % 3 == 0 else LEAF)
    for s in (1.45, 3.9, 6.9, 9.8):
        shrub(m, f, start + s, .98, grade(*f.at(start + s, 1)), .46, 2.5, YEW)
