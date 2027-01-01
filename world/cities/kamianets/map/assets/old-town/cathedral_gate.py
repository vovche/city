"""The triumphal gate of 1781 with its openwork attic and the wall along Tatarska Street.

Sizes come from people beside the gate (about 5.8 m to the roof, about 7.6 m more to the head of the
saint, as on arc_000 and arc_015). The short wall between the gate and the seminary is a guess.
"""
from math import cos, pi, sin

from town_kit import IRON, UP, circle, ring
from cathedral_figures import CAPE, FOLDED, GOWN, child, figure
from cathedral_parts import (FIGURE, GRES, GRES_DARK, GRES_PALE, RUBBLE, STONE, STONE_PALE, WHITE, CREAM, Frame, ashlar, ball,
                             capital, curve, disc, foot, ledge, moulding, noise, slab)

COPPER = 'metal_painted__4a4f4c'
TONES = (GRES, 'plaster_smooth__baaa9c', 'plaster_smooth__ab998b')
HALF, DEEP, OPENING, SPRING, RISE = 3.3, 2.6, 1.55, 3.4, .95
STREET = Frame((-134.74 - .274, -1.91 + .962), (-134.74 + .274, -1.91 - .962))


def arch(y, grow=0.0, n=14):
    """The basket arch from right to left."""
    n = n if grow or n < 9 else 14
    return [((OPENING + grow) * cos(pi * k / n), y + SPRING + (RISE + grow) * sin(pi * k / n)) for k in range(n + 1)]


def pilaster(m, f, s, y, half=.27, rich=True):
    f.block(m, GRES, s - half, s + half, y + .75, y + 4.1, -.05, .15)
    if m.full:
        f.block(m, GRES_PALE, s - half - .09, s + half + .09, y + .74, y + .88, -.05, .26)
        f.block(m, GRES_PALE, s - half - .05, s + half + .05, y + .87, y + 1, -.05, .2)
    capital(m, f, s, y + 3.92, half * 1.06, .62, .3, GRES_DARK, rich)


def portal(m, f, y, low, rich):
    """One face of the gate: piers with paired pilasters, the archivolt and its keystone."""
    sides = 14 if m.full else 6
    f.shape(m, GRES, [(-HALF, y + SPRING), (-HALF, y + 5.35), (HALF, y + 5.35), (HALF, y + SPRING)] + arch(y, 0, sides), 0)
    for sign in (-1, 1):
        s0, s1 = sorted((sign * OPENING, sign * HALF))
        ashlar(m, f, s0, s1, low, y + SPRING, 0, TONES, .52, .8, sign)
        s0, s1 = sorted((sign * (OPENING + .06), sign * (HALF + .15)))
        f.block(m, GRES_DARK, s0, s1, low, y + .62, -.1, .3)
        f.block(m, GRES, s0, s1, y + .6, y + .74, -.1, .25)
        for s in (2.12, 2.92):
            pilaster(m, f, sign * s, y, rich=rich)
        s0, s1 = sorted((sign * (OPENING - .05), sign * (OPENING + .34)))
        if not m.full:
            continue
        f.block(m, GRES_PALE, s0, s1, y + SPRING - .1, y + SPRING + .02, -.4, .17)
        f.block(m, GRES, s0, s1, y + SPRING - .22, y + SPRING - .1, -.4, .11)
    f.shape(m, GRES_PALE, arch(y, .27, sides) + arch(y, .02, sides)[::-1], .1, .14)
    if m.full:
        f.shape(m, GRES, arch(y, .36) + arch(y, .24)[::-1], .17, .2)
        for s in (-.17, 0, .17):
            f.block(m, GRES_PALE, s - .075, s + .075, y + SPRING + RISE - .05, y + 4.72, 0, .26)


def frieze(full, jog=.14):
    """Outline of the entablature, which steps forward over every pair of pilasters."""
    w, d = HALF + jog, DEEP + jog
    if not full:
        return [STREET.at(*p) for p in ((-w, d), (w, d), (w, -d), (-w, -d))]
    quarter = [(-w, d), (-1.75, d), (-1.75, DEEP), (1.75, DEEP), (1.75, d), (w, d), (w, 1.05), (HALF, 1.05), (HALF, -1.05),
               (w, -1.05)]
    return [STREET.at(*p) for p in quarter + [(-s, -o) for s, o in quarter]]


def leaf(m, f, y, sign):
    """A forged leaf folded against the side of the passage."""
    s = sign * 1.38
    top = lambda t: y + 2.05 + .45 * sin(t * pi / 2)
    if not m.full:
        return
    f.block(m, IRON, s - .02, s + .02, y + .12, y + .78, .6, 2.1)
    for k in range(13):
        o = .6 + k * .125
        m.beam(IRON, f.p(s, y + .75, o), f.p(s, top(1 - k / 12) + .06, o), .035)
        if k < 12:
            m.beam(IRON, f.p(s, top(1 - k / 12), o), f.p(s, top(1 - (k + 1) / 12), o + .125), .045)
    for h in (.98, 1.45):
        m.beam(IRON, f.p(s, y + h, .6), f.p(s, y + h, 2.1), .04)


def volute(m, f, sign, y, up):
    """A flat scroll at a corner of the opening; its tail runs along the post, `up` is 1 at the foot and -1 at the head."""
    line = [(.33, .52), (.26, .3), (.24, .2)] + curve(7, .115, .7, 5.1, .125, .125) + [(.24, 0), (.33, 0)]
    f.shape(m, GRES_PALE, [(sign * s, y + up * h) for s, h in line], .1, .11)
    disc(m, f, GRES_DARK, sign * .125, y + up * .125, .06, .13, .04, 7)


def attic(m, f, y):
    """Openwork pedestal on four scrolled corners; a lower bell on scrolls carries the saint."""
    c = f.at(0, .7)
    a = Frame((c[0] - f.d[0], c[1] - f.d[1]), (c[0] + f.d[0], c[1] + f.d[1]))
    quarter = [(-.4, .7), (.4, .7), (.6, .92), (.92, .6), (.7, .4), (.7, -.4), (.92, -.6), (.6, -.92)]
    plan = [a.at(*p) for p in quarter + [(-s, -o) for s, o in quarter][:4]]
    slab(m, GRES_DARK, plan, y - .1, y + .39)
    if m.full:
        moulding(m, GRES, plan, y + .36, foot(.1, .28), True)
    slab(m, GRES, plan, y + .39, y + .61)
    for sign in (-1, 1):
        s0, s1 = sorted((sign * .31, sign * .62))
        a.block(m, GRES, s0, s1, y + .59, y + 3.06, -.62, .62)
    a.block(m, GRES, -.32, .32, y + 2.73, y + 3.07, -.6, .6)
    if m.full:
        slab(m, GRES_DARK, plan, y + 3.03, y + 3.15)
    moulding(m, GRES_DARK, plan, y + 3.04, ledge(.24, .5), True)
    slab(m, GRES_DARK, plan, y + 3.51, y + 3.61)
    bell = [(.86, 3.59), (.84, 3.84), (.7, 4.23), (.62, 4.68), (.6, 5), (.68, 5.17), (.68, 5.38)]
    n = 16 if m.full else 6
    ring(m, GRES, c, [(r, y + h) for r, h in bell], n)
    m.lid(GRES, circle(c, .68, n), y + 5.38)
    if m.full:
        for face in (Frame(a.at(-1, .62), a.at(1, .62)), Frame(a.at(1, -.62), a.at(-1, -.62))):
            for sign in (-1, 1):
                volute(m, face, sign, y + .61, 1)
                volute(m, face, sign, y + 3.03, -1)
                face.block(m, GRES_PALE, *sorted((sign * .3, sign * .38)), y + 1.04, y + 2.6, -.02, .06)
                for k, (h, r) in enumerate(((2.63, .1), (2.41, .08), (2.2, .095), (1.99, .075), (1.82, .06), (1.68, .035))):
                    ball(m, GRES_PALE if k % 2 else GRES_DARK, face.p(sign * (.485 + .015 * (-1) ** k), y + h, .09), r, 5)
            disc(m, face, GRES_PALE, 0, y + 2.91, .12, .13, .13, 8)
    low = [(.7, .59), (1.16, .59), (1.27, .78), (1.24, 1.07), (1.08, 1.3), (1.01, 1.69), (1.01, 2.34), (1.08, 2.54), (1.2, 2.67),
           (1.2, 2.93),
           (1.08, 3.07), (.7, 3.07)]
    high = [(.5, 3.6), (1.06, 3.6), (1.14, 3.8), (1.09, 4.03), (.92, 4.21), (.82, 4.55), (.78, 4.94), (.9, 5.1), (.92, 5.33),
            (.5, 5.33)]
    for u, v in ((1, 1), (1, -1), (-1, -1), (-1, 1)):
        p, q = a.at(-u * .707, -v * .707), a.at(u * .707, v * .707)
        side = Frame(p, q)
        for shape, wide, scrolls in ((low, .36, ((1.08, .86, .17), (1.06, 2.81, .13))),
                                     (high, .3, ((.97, 3.87, .15), (.82, 5.2, .1)))):
            side.shape(m, GRES_PALE, [(r, y + h) for r, h in (shape if m.full else shape[::3] + shape[-1:])], wide / 2, wide)
            for r, h, size in scrolls if m.full else ():
                disc(m, side, GRES_DARK, r, y + h, size, wide / 2 + .04, wide + .08, 9)
                disc(m, Frame(q, p), GRES_DARK, -r, y + h, size, wide / 2 + .04, 0, 9)
                for face, s in ((side, r), (Frame(q, p), -r)):
                    disc(m, face, GRES_PALE, s, y + h, size * .5, wide / 2 + .07, .04, 6)
        if m.full:
            side.block(m, GRES_DARK, .6, 1.0, y + 5.3, y + 5.46, -.21, .21)
    figure(m, c, y + 5.37, 2.25, f.n, GRES_DARK, FOLDED, cap=True, robe=GOWN, cloak=CAPE, sink=.12)


def pedestal(m, f, s, o, y, height, turn):
    """A panelled block with a copper hat; a child sits on it."""
    f.block(m, GRES, s - .5, s + .5, y - .1, y + .98, o - .42, o + .42)
    if m.full:
        for a, b, out in ((-.36, .36, .45), (-.3, .3, .47)):
            f.block(m, GRES_PALE if out < .46 else GRES, s + a, s + b, y + .16, y + .86, o + .3, o + out)
    corners = [f.at(s + u * .5, o + v * .42) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    moulding(m, GRES_DARK, corners, y + .92, ledge(.2, .24, 2), True)
    f.block(m, COPPER, s - .74, s + .74, y + 1.17, y + 1.22, o - .66, o + .66)
    child(m, f.at(s, o), y + 1.21, height, f.n if o > 0 else (-f.n[0], -f.n[1]), GRES_DARK, turn)


def gate(m, grade):
    f = STREET
    y = max(grade(*f.at(0, o)) for o in (-DEEP, 0, DEEP))
    low = min(grade(*f.at(s, o)) for s in (-HALF, HALF) for o in (-DEEP, DEEP)) - 1
    front, back = Frame(f.at(-1, DEEP), f.at(1, DEEP)), Frame(f.at(1, -DEEP), f.at(-1, -DEEP))
    for face in (front, back):
        portal(m, face, y, low, face is front)
    span = arch(y, 0, 14 if m.full else 6)
    for a, b in zip(span, span[1:]):
        m.face(WHITE, [f.p(*a, DEEP), f.p(*b, DEEP), f.p(*b, -DEEP), f.p(*a, -DEEP)],
               (-f.d[0] * (a[0] + b[0]), -1, -f.d[1] * (a[0] + b[0])))
    for sign in (-1, 1):
        m.panel(CREAM, f.at(sign * OPENING, sign * DEEP * -1), f.at(sign * OPENING, sign * DEEP), low, y + SPRING)
        outer = Frame(f.at(sign * HALF, sign * DEEP), f.at(sign * HALF, -sign * DEEP))
        outer.wall(m, RUBBLE, -DEEP, DEEP, low, y + 4.79)
        outer.block(m, GRES_DARK, -DEEP - .28, DEEP + .28, low, y + .64, -.1, .17)
        for s in (-2.2, -1.4, 1.4, 2.2) if sign > 0 else ():
            pilaster(m, outer, s, y, rich=False)
        m.solid(f.at(sign * 2.45, -DEEP), f.at(sign * 2.45, DEEP), .88, low, y + 5.8)
        leaf(m, f, y, sign)
        for o, height in ((1.9, 1.85), (-1.9, 1.5)):
            pedestal(m, f, sign * 2.6, o, y + 5.86, height, sign)
    line = frieze(m.full)
    slab(m, GRES, line, y + 4.78, y + 5.4)
    moulding(m, GRES_PALE, line, y + 4.52, ledge(.16, .28, 2), True)
    moulding(m, GRES, line, y + 5.3, ledge(.42, .46), True)
    w, d = HALF + .62, DEEP + .62
    slab(m, COPPER, [f.at(*p) for p in ((-w, d), (w, d), (w, -d), (-w, -d))], y + 5.78, y + 5.87)
    attic(m, f, y + 5.85)
    if m.full:
        child(m, f.at(1.45, -1.7), y + 5.86, 1, (-f.n[0], -f.n[1]), GRES_DARK)


def ramp(m, mat, a, b, half, low, tops):
    """A straight wall whose top follows the ground."""
    f = Frame(a, b)
    h = f.length / 2
    at = lambda k, v, y: f.p((-h, h)[k], y, v * half)
    for v in (-1, 1):
        m.face(mat, [at(0, v, low[0]), at(1, v, low[1]), at(1, v, tops[1]), at(0, v, tops[0])], (f.n[0] * v, 0, f.n[1] * v))
        m.face(mat, [at((v + 1) // 2, -1, low[(v + 1) // 2]), at((v + 1) // 2, 1, low[(v + 1) // 2]),
                     at((v + 1) // 2, 1, tops[(v + 1) // 2]), at((v + 1) // 2, -1, tops[(v + 1) // 2])],
 (f.d[0] * v, 0, f.d[1] * v))
    m.face(mat, [at(0, -1, tops[0]), at(1, -1, tops[1]), at(1, 1, tops[1]), at(0, 1, tops[0])], UP)


def wall(m, grade):
    """Rough limestone under loose cover slabs, straight along the street from the gate to the bell tower."""
    corners = [STREET.at(HALF - .05, 1.2), (-122.55, -46.3)]
    runs = [(STREET.at(-HALF + .05, .9), STREET.at(-HALF - 2.45, .9))]
    for a, b in zip(corners, corners[1:]):
        n = 10
        runs += [tuple((a[0] + (b[0] - a[0]) * t / n, a[1] + (b[1] - a[1]) * t / n) for t in (k, k + 1)) for k in range(n)]
    for i, (a, b) in enumerate(runs):
        ground = [grade(*a), grade(*b)]
        tops = [g + 2.35 for g in ground]
        ramp(m, RUBBLE, a, b, .34, [g - 1 for g in ground], tops)
        m.solid(a, b, .36, min(ground) - 1, max(tops) + .15)
        f = Frame(a, b)
        count = max(2, round(f.length / .85)) if m.full else 1
        for k in range(count):
            s0, s1 = (-f.length / 2 + f.length * t / count for t in (k, k + .985))
            high = [tops[0] + (tops[1] - tops[0]) * (s / f.length + .5) for s in (s0, s1)]
            thick = .1 + .09 * noise(k, i)
            ramp(m, ('stone_rubble__b1a892', 'stone_rubble__9b927f')[(k + i) % 2], f.at(s0), f.at(s1), .4 + .05 * noise(i, k),
                 [h - .03 for h in high], [h + thick for h in high])


def column(m, grade):
    """Pensive Christ on a column wound with a garland, set up in the garden south of the choir."""
    c = (-151.8, -14.6)
    y = grade(*c)
    f = Frame((c[0] - 1, c[1]), (c[0] + 1, c[1]))
    for half, low, high, mat in ((.72, -1, .18, STONE), (.55, .16, 1.75, STONE_PALE), (.68, 1.73, 1.98, STONE)):
        f.block(m, mat, -half, half, y + low, y + high, -half, half)
    n = 14 if m.full else 5
    rows = [(.42, 1.96), (.42, 2.06), (.35, 2.14), (.34, 4.9), (.42, 5), (.46, 5.12), (.46, 5.2)]
    ring(m, STONE_PALE, c, [(r, y + h) for r, h in rows], n)
    if m.full:
        turn = [(c[0] + .35 * cos(k * .7), y + 2.3 + k * .13, c[1] + .35 * sin(k * .7)) for k in range(20)]
        for p, q in zip(turn, turn[1:]):
            m.beam(STONE, p, q, .07)
    f.block(m, STONE, -.5, .5, y + 5.18, y + 5.32, -.5, .5)
    figure(m, c, y + 5.31, 1.3, (0.0, 1.0), FIGURE, cloak=False)
    m.round_solid(c, .72, y - 1, y + 6)
