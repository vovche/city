"""Before the door of the industrial college: canopy, terrace, clipped thujas, lamps and flower beds (see skoro_college.py)."""
import math

from sight_kit import UP, lathe
from skoro_kit import WHITE

BASE = 73.5                                              # the ground before the door
DARK, TIN = 'metal_painted__2e2826', 'metal_painted__6f7477'
FLOOR, BED = 'floor_stone_plinth__97938b', 'stone_rubble__a19a8b'


def canopy(m, f, grade):
    """A dark canopy on two square posts, a lattice in its front, two steps to the door."""
    out, half = 2.9, 3.0
    for k in (-1, 1):
        c = f.at(k * 2.72, out - .25)
        m.box(DARK, c, f.d, .13, .13, grade(*c) - .4, BASE + 3.35)
        m.round_solid(c, .3, grade(*c) - .5, BASE + 3.3)
    edge = half + .15
    f.shape(m, DARK, [(-edge, 3.72), (-edge, 3.6), (-2.5, 3.3), (2.5, 3.3), (edge, 3.6), (edge, 3.72), (0, 4.5)], out, .08)
    for k in (-1, 1):
        for lift, way in ((0, UP), (-.07, (0, -1, 0))):
            m.face(DARK, [f.p(k * edge, 3.74 + lift, .05), f.p(0, 4.52 + lift, .05), f.p(0, 4.52 + lift, out + .12),
                          f.p(k * edge, 3.74 + lift, out + .12)], way)
        f.block(m, DARK, *sorted((k * 2.6, k * 2.84)), 3.25, 3.5, 0, out)
        if m.full:
            m.beam(WHITE, f.p(k * 2.98, .3, out - .2), f.p(k * 2.98, 3.6, out - .2), .06)
            m.box(DARK, f.at(k * 2.72, out - .25), f.d, .2, .2, BASE - .4, BASE + 1.4)
            f.slab(m, DARK, k * 1.18 - .08, k * 1.18 + .08, 2.75, 3.15, .16)
    for k in (-1, 1) if m.full else ():
        m.beam(DARK, f.p(k * 2.7, 2.7, out - .2), f.p(k * 1.9, 3.3, out - .2), .08)
        m.beam(DARK, f.p(k * 2.7, 2.7, out - .2), f.p(k * 2.7, 3.3, out - 1.1), .08)
        f.slab(m, 'stone_plinth__2b2c30', k * 4.0 - .28, k * 4.0 + .28, 1.9, 2.6, .04)


def terrace(m, f, grade):
    """Paving before the door, two broad steps and the flower beds beside them."""
    top = BASE + .16
    f.block(m, FLOOR, -11.5, 11.5, BASE - 1.0, top, .42, 6.0)
    m.deck(2.79, (*f.at(-11.5, 3.21), top), (*f.at(11.5, 3.21), top))
    f.block(m, FLOOR, -11.5, 11.5, BASE - 1.0, top - .14, 6.0, 6.5)
    for k in (-1, 1):
        s0, s1 = sorted((k * 4.6, k * 11.3))
        f.block(m, BED, s0, s1, BASE - .8, top + .38, 4.3, 5.8)
        a, b = f.at(s0, 5.05), f.at(s1, 5.05)
        m.solid(a, b, .75, BASE - .8, top + .38)
        if m.full:
            f.block(m, 'plain__4c5a33', s0 + .18, s1 - .18, top + .3, top + .44, 4.48, 5.62)
            for j in range(9):
                s = s0 + .5 + (s1 - s0 - 1) * j / 8
                lathe(m, ('plain__4c6b34', 'plain__9a5a78', 'plain__5d7a3c')[j % 3], f.at(s, 5.05 + .25 * (-1) ** j), top + .42,
                      [(.2, 0), (.3, .15), (.2, .35), (.02, .45)], 6)
    f.block(m, FLOOR, -1.5, 1.5, top - .2, BASE + .22, .05, 1.3)


def thuja(m, c, y, r, high):
    """A clipped column of dark green."""
    lathe(m, 'plain__2f4527', c, y - .2, [(r * .6, 0), (r, high * .12), (r, high * .55), (r * .75, high * .82), (.03, high)], 9)
    m.round_solid(c, max(.3, r * .6), y - .5, y + high * .8)
    for k in range(int(high * 22) if m.full else 0):
        h, a = high * (.04 + .92 * (k * .618 % 1)), 2.39996 * k
        t = h / high
        q = r * (1.02 if t < .55 else 1.02 * (1 - ((t - .55) / .47) ** 1.6))
        d = (math.cos(a), math.sin(a))
        p = lambda i, j: (c[0] + d[0] * (q + .05 * j) - d[1] * .13 * i, y + h + .22 * j, c[1] + d[1] * (q + .05 * j) + d[0] * .13 * i)
        m.face(('plain__3a5530', 'plain__2a3f23')[k % 2], [p(-1, 0), p(1, 0), p(0, 1.2)], (d[0], .3, d[1]))


def lamp(m, c, y, d):
    m.beam(TIN, (c[0], y - .3, c[1]), (c[0], y + 7.4, c[1]), .11)
    m.beam(TIN, (c[0], y + 7.35, c[1]), (c[0] + d[0] * .9, y + 7.7, c[1] + d[1] * .9), .07)
    m.box('metal_painted__9ba0a3', (c[0] + d[0] * 1.1, c[1] + d[1] * 1.1), d, .32, .13, y + 7.62, y + 7.78, bottom=True)
    m.round_solid(c, .3, y - .5, y + 3)


def garden(m, plan, grade):
    f = plan.front
    for s, o, r, h in ((-9.6, 7.2, .75, 6.4), (-8.3, 7.0, .7, 6.9), (10.0, 7.0, .8, 7.0), (-16.6, 2.6, .75, 8.2), (-15.4, 2.4, .75, 8.4),
                       (22.0, 2.0, .8, 8.6), (-19.0, 8.0, .75, 5.0), (-17.8, 8.3, .65, 4.6)):
        c = f.at(s, o)
        thuja(m, c, grade(*c), r, h)
    for s in (-10.6, 11.2):
        c = f.at(s, 8.2)
        lamp(m, c, grade(*c), f.n)
