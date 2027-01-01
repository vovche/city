"""The Baroque west front of the cathedral: paired pilasters, the great window and the pediment with statues.

Taken from the straight photographs of the front.
"""
from math import cos, pi, sin

from town_kit import IRON, Hole, crucifix
from cathedral_arms import arms, fanlight
from cathedral_figures import RAISED, READING, figure, urn
from cathedral_parts import (FIGURE, RED, STONE, STONE_DARK, STONE_PALE, WHITE, YELLOW, Frame, ashlar, ball, capital, disc,
                             foot, ledge, moulding)

GRANITE = 'plaster_smooth__7b6b62'
PANES, DOOR = 'glass__2a3442', 'metal_painted__57514a'
APEX, FOOT, SPAN = 24.6, 18.95, 10.35
PILASTERS = (3.05, 4.95, 9.05)
GROUPS = ((2.25, 5.75), (8.3, 9.85))


def slope(s):
    """Height of the raking cornice."""
    return APEX - (APEX - FOOT) * abs(s) / SPAN


def rake(m, mat, f, y, s0, s1, profile):
    """A cornice climbing with the gable; profile: [(out, up), ...] from below."""
    if not m.full:
        profile = [profile[0], (max(o for o, _ in profile), profile[0][1]), (max(o for o, _ in profile), profile[-1][1]),
                   profile[-1]]
    at = lambda s, o, h: f.p(s, y + slope(s) + h, o)
    lean = -(slope(s1) - slope(s0)) / (s1 - s0)
    for (o0, h0), (o1, h1) in zip(profile, profile[1:]):
        dh, do = h1 - h0, o0 - o1
        m.face(mat, [at(s0, o0, h0), at(s1, o0, h0), at(s1, o1, h1), at(s0, o1, h1)],
               (f.out[0] * dh + f.d[0] * do * lean, do, f.out[2] * dh + f.d[1] * do * lean))
        for s, sign in ((min(s0, s1), -1), (max(s0, s1), 1)):
            m.face(mat, [at(s, profile[0][0], h0), at(s, o0, h0), at(s, o1, h1), at(s, profile[0][0], h1)],
                   (f.d[0] * sign, 0, f.d[1] * sign))


def order(m, f, y, low):
    """Stone plinths, white pilasters, capitals and the entablature that breaks forward over them."""
    for sign in (-1, 1):
        for a, b in GROUPS:
            s0, s1 = sorted((sign * a, sign * b))
            f.block(m, STONE, s0, s1, low, y + 4.4, -.1, .42)
            face = Frame(f.at(s0, .44), f.at(s1, .44))
            ashlar(m, face, -face.length / 2 + .3, face.length / 2 - .3, y + .85, y + 3.95, 0, course=.62, block=1.1)
            if not m.full:
                continue
            plan = [f.at(*p) for p in ((s0, -.05), (s0, .42), (s1, .42), (s1, -.05))]
            moulding(m, STONE_PALE, plan, low, [(-.05, 0), (.2, 0), (.2, y + .45 - low), (.1, y + .62 - low),
                                                (.12, y + .74 - low), (-.05, y + .8 - low)])
            moulding(m, STONE_PALE, plan, y + 4.2, ledge(.3, .42))
        for s in PILASTERS:
            t = sign * s
            f.block(m, WHITE, t - .58, t + .58, y + 4.6, y + 15.12, -.05, .3)
            plan = [f.at(*p) for p in ((t - .6, -.05), (t - .6, .32), (t + .6, .32), (t + .6, -.05))]
            if m.full:
                moulding(m, STONE, plan, y + 4.62, foot(.18, .66))
            capital(m, f, t, y + 15.1, .64, 1.5, .62, STONE_DARK)
    steps = [(9.85, -1), (9.85, .36), (8.3, .36), (8.3, .1), (5.75, .1), (5.75, .36), (2.25, .36), (2.25, .1)]
    steps = steps if m.full else steps[:2]
    line = [f.at(-s, o) for s, o in steps] + [f.at(s, o) for s, o in steps[::-1]]
    moulding(m, STONE, line, y + 16.58, ledge(.24, .42, 2))
    for a, b in zip(line, line[1:]):
        m.panel(YELLOW, a, b, y + 16.95, y + 18.1)
    moulding(m, STONE, line, y + 17.95, ledge(.6, .92))
    for sign in (-1, 1):
        s0, s1 = sorted((sign * 9.6, sign * 10.75))
        f.block(m, YELLOW, s0, s1, low, y + 14.1, -1.4, .06)
        moulding(m, STONE, [f.at(*p) for p in ((s0, -1.4), (s0, .06), (s1, .06), (s1, -1.4))], y + 14, ledge(.24, .5))
        disc(m, f, STONE_DARK, sign * 10.35, y + 15.22, .72, .04, .5, 16)
        disc(m, f, STONE, sign * 10.35, y + 15.22, .5, .08, .58, 12)
        disc(m, f, STONE_DARK, sign * 10.35, y + 15.22, .24, .12, .66, 8)


def window(m, f, y):
    """The west window in a stone frame with ears, under a curved hood."""
    hole = Hole(0, y + 8.05, 1.85, 4.65, .72)
    n = 10 if m.full else 2
    f.shape(m, STONE, [(1.36, y + 7.9), (1.36, y + 12.3)] + hole.top(.42, n)[1:-1] + [(-1.36, y + 12.3), (-1.36, y + 7.9),
                                                                                      (-.93, y + 7.9)]
            + hole.top(.02, n)[::-1] + [(.93, y + 7.9)], .16, .2 if m.full else 0)
    for sign in (-1, 1):
        for a, b, y0, y1, out, mat in ((1.36, 1.68, 8.4, 12.5, .12, WHITE), (1.3, 2, 8.12, 8.4, .3, STONE),
                                       (1.36, 1.86, 5.75, 8.1, .1, WHITE),
                                       (1.5, 1.72, 6, 7.9, .13, YELLOW), (1.3, 1.95, 5.5, 5.78, .22, STONE)):
            s0, s1 = sorted((sign * a, sign * b))
            if m.full or mat == WHITE:
                f.block(m, mat, s0, s1, y + y0, y + y1, -.05, out)
        disc(m, f, WHITE, sign * 1.56, y + 12.5, .24, .17, .2, 12)
    hood = [(-1.98, 12.82), (-1.5, 12.86), (-1.1, 13.2), (-.45, 13.52), (.45, 13.52), (1.1, 13.2), (1.5, 12.86), (1.98, 12.82)]
    for (s0, h0), (s1, h1) in zip(hood, hood[1:]):
        if m.full:
            m.beam(STONE, f.p(s0, y + h0, .1), f.p(s1, y + h1, .1), .36, .2)
        m.beam(STONE_DARK, f.p(s0 * 1.02, y + h0 + .15, .16), f.p(s1 * 1.02, y + h1 + .15, .16), .56, .13)
    f.block(m, STONE, -.3, .3, y + 12.75, y + 13.62, -.05, .34)
    f.block(m, STONE_DARK, -.56, .56, y + 13.6, y + 13.86, -.05, .56)
    if not m.full:
        return
    for k in range(-2, 3):
        f.block(m, IRON, .37 * k - .02, .37 * k + .02, y + 8.05, y + 12.6 - abs(k) * .16, -.34, -.27)
    for k in range(8):
        f.block(m, IRON, -.92, .92, y + 8.5 + k * .5, y + 8.535 + k * .5, -.35, -.26)


def door(m, f, y):
    """Studded leaves with a grille over them, stone jambs and a platform with three steps."""
    if not m.full:
        f.block(m, GRANITE, -2.6, 2.6, y - 1.4, y + .3, -.05, 2.9)
        return
    f.block(m, WHITE, -1.9, -1.36, y + .5, y + 5.2, -.05, .1)
    f.block(m, WHITE, 1.36, 1.9, y + .5, y + 5.2, -.05, .1)
    for sign in (-1, 1):
        s0, s1 = sorted((sign * .95, sign * 1.36))
        f.block(m, STONE_PALE, s0, s1, y - .4, y + 3.85, -.05, .18)
        s0, s1 = sorted((sign * 1.36, sign * 2.1))
        f.block(m, STONE, s0, s1, y - .6, y + .52, -.05, .2)
    f.block(m, STONE_PALE, -1.36, 1.36, y + 3.78, y + 4.02, -.05, .22)
    for k, h in enumerate((.3, .1, -.1, -.3)):
        f.block(m, GRANITE, -2 - .34 * k, 2 + .34 * k, y - 1.4, y + h, -.05, 2.05 + .34 * k)
    f.block(m, STONE_DARK, -.95, .95, y + 2.95, y + 3.1, -.5, -.3)
    f.block(m, STONE_DARK, -.03, .03, y + .3, y + 2.95, -.5, -.38)
    for sign in (-1, 1):
        for k in range(5):
            for t in (.22, .48, .74):
                ball(m, STONE_DARK, f.p(sign * t, y + .6 + .5 * k, -.42), .05, 4)
    fanlight(m, f, y + 3.44)


def pediment(m, f, y):
    """White and yellow fields under raking cornices, a cartouche and the figures against the sky."""
    f.shape(m, WHITE, [(-SPAN, y + 18.7), (SPAN, y + 18.7), (SPAN, y + FOOT), (0, y + APEX - .1), (-SPAN, y + FOOT)], .1, 1)
    dip = [(.95, y + 22.35), (.72, y + 22.1)] + [(.62 * cos(k * pi / 8), y + 22.05 - .6 * sin(k * pi / 8)) for k in range(9)] + [
        (-.72, y + 22.1), (-.95, y + 22.35)]
    f.shape(m, YELLOW, [(-1.93, y + 18.8), (1.93, y + 18.8), (1.93, y + 22.35)] + dip + [(-1.93, y + 22.35)], .13)
    for sign in (-1, 1):
        s0, s1 = sorted((sign * 1.93, sign * 2.35))
        f.block(m, WHITE, s0, s1, y + 18.8, y + 22.7, 0, .15)
        f.shape(m, YELLOW, [(sign * 5.6, y + 18.8), (sign * 8.35, y + 18.8), (sign * 5.6, y + 20.6)], .13)
        if m.full:
            m.beam(IRON, f.p(sign * 3.55, y + 19.9, .16), f.p(sign * 3.45, y + 21, .16), .05)
        body = [(.05, -.98), (.2, -.98), (.24, -.8), (.42, -.68), (.42, -.55), (.7, -.44), (.7, -.2), (.82, -.04), (.82, .04),
                (-1.0, .04)]
        rake(m, STONE_PALE, f, y, 0, sign * 5.8, [(o + (.12 if o > .1 and o < 1 else 0), h) for o, h in body])
        rake(m, STONE_PALE, f, y, sign * 5.8, sign * SPAN, body)
        rake(m, RED, f, y, 0, sign * (SPAN + .05), [(-1.05, -.02), (1.02, .02), (1.02, .1), (-1.05, .1)])
        t = sign * 3.8
        for half, y0, y1, mat in ((.5, 22.1, 22.72, RED), (.36, 22.7, 23.1, FIGURE), (.44, 23.08, 23.2, FIGURE)):
            f.block(m, mat, t - half, t + half, y + y0, y + y1, -half - .1, half - .1)
        figure(m, f.at(t, -.1), y + 23.19, 2.5, f.n, FIGURE, RAISED if sign < 0 else READING, cap=sign > 0)
        t = sign * 8.85
        f.block(m, RED, t - .52, t + .52, y + 19.2, y + 20.15, -.6, .4)
        urn(m, f.at(t, -.1), y + 20.14, 2.1)
    f.block(m, RED, -.42, .42, y + 24.3, y + 25, -.45, .35)
    crucifix(m, IRON, f.at(0, -.05), y + 24.9, f.d, 2.2, [(1.55, .68)], .17)
    shield = [(-.42, 23.2), (-.56, 22.95), (-.34, 22.75), (-.4, 22.3), (-.2, 21.95), (0, 21.8), (.2, 21.95), (.4, 22.3),
              (.34, 22.75), (.56, 22.95),
              (.42, 23.2), (0, 23.3)]
    f.shape(m, STONE_PALE, [(s, y + h) for s, h in shield[::-1]], .3, .2)
    if m.full:
        disc(m, f, WHITE, 0, y + 22.45, .26, .35, .1, 12)
        for s, h, r in ((-.5, 23.12, .15), (.5, 23.12, .15), (0, 23.25, .16), (0, 21.72, .12)):
            disc(m, f, STONE_PALE, s, y + h, r, .37, .2, 8)


def facade(m, f, y, low):
    holes = [Hole(0, y + .3, 1.9, 3.5, back=DOOR, deep=.5), Hole(0, y + 8.05, 1.85, 4.65, .72, back=PANES, deep=.42)]
    m.panel(YELLOW, f.at(-9.85), f.at(6), low, y + 17, [Hole(h.s + 1.925, h.y, h.w, h.h, h.arch, h.back, h.deep) for h in holes],
            edge=STONE_PALE)
    side = Hole(-.925, y + 4.95, 1.05, 2.3, .4, back=PANES, deep=.4, trim=WHITE, sill=True)
    m.panel(YELLOW, f.at(6), f.at(9.85), low, y + 17, [side], edge=WHITE)
    for k in range(3 if m.full else 0):
        f.block(m, IRON, 6.72 + .26 * k, 6.76 + .26 * k, y + 4.95, y + (7.2 if k == 1 else 7.12), -.12, -.08)
    for k in range(5 if m.full else 0):
        f.block(m, IRON, 6.475, 7.525, y + 5.3 + .37 * k, y + 5.335 + .37 * k, -.13, -.07)
    m.solid(f.at(-9.85), f.at(-1.0), .34, low, y + 18)
    m.solid(f.at(1.0), f.at(9.85), .34, low, y + 18)
    order(m, f, y, low)
    window(m, f, y)
    arms(m, f, y)
    door(m, f, y)
    pediment(m, f, y)
    f.block(m, STONE, 6.6, 7.4, y - .6, y + 1.15, -.05, .75)
    figure(m, f.at(7, .4), y + 1.14, 1.55, f.n, STONE_PALE, cloak=False)
