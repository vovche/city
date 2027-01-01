"""The west part of the cathedral of Alexander Nevsky: the bell tower between two domed chapels, and the neck."""
import math

from nevsky_parts import (BELL, C, FRONT, GLASS, GRANITE, LOW, NORTH, SEAM, SOUTH, STEP, WHITE, Y, archivolt, bar, bars, bay,
                          big_cross, bury, collar, crowned, dome, drum, hood, moulding, offset, polar, prism, shift, side,
                          tin, turned)
from sight_kit import DOWN, Frame, Hole, circle, lathe

MAROON = 'metal_painted__4b2f2d'


def tower(m):
    """Bell tower: a square with cut corners, raised at them, and eight open arches."""
    c, h = BELL, 3.9
    body = turned(h, 1.05, c)
    prism(m, WHITE, body, Y + 3, Y + 10.6, SEAM)
    for k in range(4):
        f = side(k, c)
        q = [f.at(h - 1.05, h), f.at(h, h - 1.05), f.at(h, h - 2), f.at(h - 2, h - 2), f.at(h - 2, h)]
        prism(m, WHITE, q, Y + 10.6, Y + 11.4)
        moulding(m, WHITE, q, Y + 11.2, Y + 11.4, .16)
        moulding(m, SEAM, q, Y + 11.4, Y + 11.48, .28)
        m.lid(SEAM, offset(q, .02), Y + 11.5)
        g = shift(f, h)
        g.block(m, WHITE, -h + 2.1, h - 2.1, Y + 10.3, Y + 10.62, -.2, .14)
        g.block(m, SEAM, -h + 2.0, h - 2.0, Y + 10.62, Y + 10.7, -.2, .26)
    step = math.pi / 4
    frames = drum(m, c, 3.5, 8, -step / 2, step, Y + 10.5, Y + 14.85, Y + 15.95, (1.15, Y + 12.35, Y + 15.05), (SEAM, 3.15,
            Y + 16.25),
                  None if m.full else GLASS)
    dome(m, c, 3.2, Y + 16.2, 2.6, 32, 9, crowned(3), -step / 2)
    big_cross(m, c, Y + 18.75, 3.45)
    if not m.full:
        return
    m.lid(STEP, turned(2.9, 1.7, c), Y + 12.3)
    m.lid('wood_planks__4b3a2c', turned(3.1, 1.8, c), Y + 15.4, DOWN)
    for f in frames:                                          # inner face of the shell
        a, b = f.at(f.length / 2 - .13, -.3), f.at(-f.length / 2 + .13, -.3)
        g = Frame(a, b)
        g.wall(m, WHITE, -g.length / 2, g.length / 2, Y + 12.3, Y + 15.4, 0, [Hole(0, Y + 12.35, 1.15, 2.7, .575,
                back='open', deep=.02)])
        archivolt(m, f, WHITE, 0, Y + 14.5, .8, .8, .14, .09)
        m.beam('metal_painted__4a3b33', f.p(-.6, Y + 14.35, -.5), f.p(.6, Y + 14.35, -.5), .12)
        p = f.at(0, -.6)
        lathe(m, 'metal_painted__6a5430', p, Y + 13.35, [(.36, 0), (.28, .2), (.2, .6), (.1, .78), (.05, .95)], 8)
        m.lid('plain__15130f', circle(p, .36, 8), Y + 13.352, DOWN)


def west(m):
    """The low west part: a domed chapel on either side of the tower, the neck that joins it to the church."""
    x, half = BELL[0], 6.7
    at = lambda u, v: (x + u, C[1] + v)
    lower = [at(-3.4, -3.5), at(-3.0, -half), at(3.0, -half), at(4.6, -4.2), at(4.6, 4.2), at(3.0, half), at(-3.0, half),
             at(-3.4, 3.5)]
    upper = [at(-3.2, -3.7), at(-2.2, -6.3), at(2.2, -6.3), at(4.2, -4.3), at(4.2, 4.3), at(2.2, 6.3), at(-2.2, 6.3),
             at(-3.2, 3.7)]
    lower, upper = lower[::-1], upper[::-1]
    for a, b in zip(lower, lower[1:] + lower[:1]):
        f = Frame(a, b)
        flat = abs(f.n[1]) > .99
        holes = [Hole(0, Y + .5, 1.05, 3.15, .525, back=GLASS, deep=.35)] if flat else []
        f.wall(m, WHITE, -f.length / 2, f.length / 2, Y - .1, Y + 3.7, 0, holes)
        m.solid(f.at(-f.length / 2, -.45), f.at(f.length / 2, -.45), .5, LOW, Y + 7)
        if m.full and f.n[0] < .3 and abs(f.n[1]) > .1:       # maroon course, cut by the window
            h = f.length / 2
            for s0, s1 in ((-h, -.85), (.85, h)) if flat else ((-h, h),):
                f.block(m, MAROON, s0, s1, Y + .72, Y + .88, -.1, .14)
        if flat and m.full:
            bars(m, f, 0, Y + .55, Y + 3.6, 1.05, -.12, 6, True)
            archivolt(m, f, WHITE, 0, Y + 3.15, .78, .95, .2, .14)
            archivolt(m, f, SEAM, 0, Y + 3.62, .98, .72, .08, .3)
    prism(m, GRANITE, offset(lower, .15), LOW, Y)
    collar(m, WHITE, lower, offset(lower, .15), Y, Y + .15, 1)
    moulding(m, WHITE, lower, Y + 3.45, Y + 3.7, .12)
    collar(m, SEAM, upper, offset(lower, .13), Y + 3.69, Y + 4.25, 1)
    prism(m, WHITE, upper, Y + 3.7, Y + 6.5)
    moulding(m, WHITE, upper, Y + 6.05, Y + 6.5, .2, SEAM)
    m.lid(SEAM, upper, Y + 6.58)
    if m.full:
        moulding(m, WHITE, upper, Y + 5.0, Y + 5.12, .07)
    for k in (NORTH, SOUTH):
        f = shift(side(k, BELL), 6.3)
        eye = [(.46 * math.cos(math.pi * i / 10), Y + 5.55 + .5 * math.sin(math.pi * i / 10)) for i in range(20)]
        f.shape(m, WHITE, [(s * 1.35, h + (h - Y - 5.55) * .35) for s, h in eye], .13, .1)
        f.shape(m, GLASS, eye, .16)
        bay(m, Frame(f.at(-1.3, .22), f.at(1.3, .22)), Y + 6.3, Y + 6.5, Y + 7.25, None)
        if m.full:
            f.block(m, WHITE, -1.48, 1.48, Y + 6.4, Y + 6.5, 0, .4)
        c = f.at(0, -3.5)
        hood(m, Frame(f.at(-1.3, .22), f.at(1.3, .22)), SEAM, Y + 6.5, Y + 7.25, c, 3.3, Y + 7.45, f_angle(f) + .4,
             f_angle(f) - .4)
        dome(m, c, 3.55, Y + 6.55, 3.45, 36, 9, tin, f_angle(f) - math.radians(105), 7 / 12)
        for i in range(6) if m.full else ():                  # ribs
            a = f_angle(f) + math.radians(-75 + 30 * i)
            line = [(polar(c, 3.57 * math.cos(t), a),
                     Y + 6.55 + 3.47 * math.sin(t)) for t in (math.pi / 12 * j for j in range(7))]
            bar(m, SEAM, [(p[0], y0, p[1]) for p, y0 in line], .07, (1, 2, 3))
        if m.full:
            m.lid(SEAM, circle(c, 3.55, 36), Y + 6.54, DOWN)
    bury(m, lower, LOW, Y + 3.4)
    bury(m, upper, Y + 3.8, Y + 6.4)
    neck(m)


def f_angle(f):
    return math.atan2(f.n[1], f.n[0])


def neck(m):
    for k, sign in ((NORTH, -1), (SOUTH, 1)):
        a, b = (570.0, C[1] + sign * 3.7), (C[0] - FRONT + .3, C[1] + sign * 3.7)
        f = Frame(a, b) if sign > 0 else Frame(b, a)
        s = -.15 * sign
        f.wall(m, WHITE, -f.length / 2, f.length / 2, Y - .1, Y + 6.4, 0, [Hole(s, Y + .65, .95, 3.2, .475, back=GLASS,
                deep=.35)])
        f.wall(m, GRANITE, -f.length / 2, f.length / 2, LOW, Y, .12)
        f.block(m, WHITE, -f.length / 2, f.length / 2, Y + 6.0, Y + 6.4, -.1, .2)
        archivolt(m, f, WHITE, s, Y + 3.72, .64, .72, .13, .1)
        bars(m, f, s, Y + .7, Y + 3.8, .95, -.12, 6, True)
        m.solid(f.at(-f.length / 2, -.4), f.at(f.length / 2, -.4), .5, LOW, Y + 6)
        m.face(SEAM, [f.p(-f.length / 2, Y + 6.27, .35), f.p(f.length / 2, Y + 6.27, .35), f.p(f.length / 2, Y + 9.4, -3.7),
                      f.p(-f.length / 2, Y + 9.4, -3.7)], (f.n[0], 1, f.n[1]))
