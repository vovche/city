"""The rubble grotto before the south tower: a stone mound with a low dark doorway to the south, a wooden cross on its
east wall (photographs 00, 01, 03, 07). Walls of split stone in courses, loose slabs over the top.
guess: the north side of the mound and all inside.
"""
import math

from nevsky_parts import arc, bar
from sacred_heart_church_letters import grotto_sign
from sacred_heart_church_parts import SHEET, at, brick
from sight_kit import Frame, Hole, ball, lathe, leaves, sprout
from sky import figure

RUBBLE = 'stone_rubble__8f897d'
STONES = ('stone_rubble__a39c8c', 'stone_rubble__93908a', 'stone_rubble__b1a994', 'stone_rubble__a08f78',
          'stone_rubble__868580',
          'stone_rubble__9b978b', 'stone_rubble__a8a294')
WOOD, FIGURE = 'wood_raw__8f5c34', 'plain__d6d2c8'
IRON = 'metal_painted__4b4d52'
DOOR = (.65, 17.2)                                               # its middle on the south wall
# The rim (u, v, height of the wall), counterclockwise on the plan from the east corner of the south wall.
RIM = ((-2.75, 17.2, 2.3), (-1.7, 17.2, 2.6), (-.05, 17.2, 2.45), (1.35, 17.2, 2.45), (2.0, 17.2, 2.3),
       (2.6, 17.1, 1.75), (3.3, 16.8, 1.3), (4.05, 16.3, 1.1), (4.6, 15.5, .95), (4.75, 14.5, .85), (4.4, 13.3, .85),
       (3.5, 12.1, .9), (2.0, 11.2, 1.0), (.3, 10.7, 1.0), (-1.4, 10.6, 1.0), (-2.75, 10.9, 1.05), (-2.75, 12.6, 1.2),
       (-2.75, 14.2, 1.3), (-2.75, 15.8, 1.6))
PEAK = (1.5, 14.6, 3.3)


def rough(*key):
    """A repeatable number from 0 to 1."""
    v = math.sin(sum(k * w for k, w in zip(key, (12.9898, 78.233, 37.719)))) * 43758.5453
    return v - math.floor(v)


def grotto(m, grade):
    y = lambda u, v: grade(*at(u, v))
    base = y(*DOOR)
    rows = list(zip(RIM, RIM[1:] + RIM[:1]))
    for k, (a, b) in enumerate(rows):
        f = Frame(at(*b[:2]), at(*a[:2]))
        wall(m, f, k, base, b[2], a[2])
        p, q = ([c[0] + (PEAK[0] - c[0]) * .12, c[1] + (PEAK[1] - c[1]) * .12] for c in (a, b))
        m.solid(at(*p), at(*q), .3, base - 1, base + 2)
    mound(m, base)
    m.solid(at(-1.6, 14.0), at(3.3, 14.0), 2.2, base - 1, base + 2.4)
    doorway(m, base)
    wooden_cross(m, base)
    if m.full:
        green(m, base)


def wall(m, f, k, base, h0, h1):
    """One stretch of the wall, its top sloping from h0 to h1, set with stones of their own tint."""
    h = f.length / 2
    gap = k == 2
    if gap:
        f.wall(m, RUBBLE, -h, h, base - 1.0, base + h0, 0,
               [Hole(0, base - .02, .84, 1.95, deep=1.3, back='plain__100f0e')])
    else:
        m.face(RUBBLE, [f.p(-h, base - 1.0), f.p(h, base - 1.0), f.p(h, base + h1), f.p(-h, base + h0)], f.out)
    if not m.full:
        return
    y, row = -.25, 0
    while y < max(h0, h1) - .05:
        high = .12 + .1 * rough(k, row)
        s, j = -h - .05, 0
        while s < h - .12:
            long = min(.31 + .52 * rough(k, row, j), h + .06 - s)
            top = h0 + (h1 - h0) * (s + long / 2 + h) / (2 * h)
            if gap and y < 1.95 and s < .43 < s + long:
                s, long = .43, h + .05 - .43
            elif gap and y < 1.95 and s < -.43 < s + long:
                long = -.43 - s
            inside = gap and abs(s + long / 2) < .43 + .1 * (y > 1.9) and y < 2.3
            if y + high * .6 < top and long > .08 and not inside:
                o = .05 + .1 * rough(j, k, row)
                brick(m, STONES[int(rough(row, j, k) * 6.99)], f, s + .012, s + long - .012, base + y + .01,
                      base + y + high - .01, o, -.02, y > 1.3)
            s, j = s + long, j + 1
        y, row = y + high, row + 1


def height(u, v):
    """Height of the mound: from the rim up to the peak, steep over the door, long towards the road."""
    best = 9
    for a, b in zip(RIM, RIM[1:] + RIM[:1]):
        d = (a[0] - PEAK[0]) * (b[1] - PEAK[1]) - (a[1] - PEAK[1]) * (b[0] - PEAK[0])
        s = ((u - PEAK[0]) * (b[1] - PEAK[1]) - (v - PEAK[1]) * (b[0] - PEAK[0])) / d
        t = ((a[0] - PEAK[0]) * (v - PEAK[1]) - (a[1] - PEAK[1]) * (u - PEAK[0])) / d
        if s >= -1e-6 and t >= -1e-6:
            r = s + t
            rim = (a[2] * s + b[2] * t) / r if r > 1e-6 else 0
            best = PEAK[2] + (rim - PEAK[2]) * r ** .85, r
            return best
    return 0, 9


def mound(m, base):
    """The top as a fan of three rings, slabs lie over it like scales."""
    levels = (1, .66, .33, 0)
    point = lambda c, r: (PEAK[0] + (c[0] - PEAK[0]) * r, PEAK[1] + (c[1] - PEAK[1]) * r)

    def corner(c, r):
        u, v = point(c, r)
        x, z = at(u, v)
        return x, base + (c[2] if r == 1 else PEAK[2] + (c[2] - PEAK[2]) * r ** .85), z
    for a, b in zip(RIM, RIM[1:] + RIM[:1]):
        for r0, r1 in zip(levels, levels[1:]):
            m.face(RUBBLE, [corner(a, r0), corner(b, r0), corner(b, r1)], (0, 1, 0))
            if r1:
                m.face(RUBBLE, [corner(a, r0), corner(b, r1), corner(a, r1)], (0, 1, 0))
    for k in range(205) if m.full else ():
        u, v = -2.8 + 7.6 * rough(k, 1), 10.6 + 6.6 * rough(k, 2)
        h, r = height(u, v)
        if r > .97 or (v > 16.3 and abs(u - DOOR[0]) < .95):
            continue
        turn = math.atan2(v - PEAK[1], u - PEAK[0]) + math.pi / 2 + .5 * (rough(k, 3) - .5)
        c = at(u, v)
        long, wide = .2 + .22 * rough(k, 4), .13 + .14 * rough(k, 5)
        m.box(STONES[int(rough(k, 6) * 6.99)], c, (-math.cos(turn), math.sin(turn)), long, wide, base + h - .3,
              base + h + .04 + .1 * rough(k, 7))


def doorway(m, base):
    """The sign for a lintel, a grille of flat bars standing open."""
    u, v = DOOR
    f = Frame(at(u + 1, v), at(u - 1, v))
    grotto_sign(m, f, base)
    f.block(m, 'stone_plinth__8f8b80', -.42, .42, base - .5, base + .02, -1.28, .1)
    if m.full:
        x = .5
        g = Frame(f.at(x, .1), f.at(x + .1, .88))
        for s in (-.36, -.12, .12, .36):
            m.beam(IRON, g.p(s, base + .05), g.p(s, base + 1.9), .045)
        for k in range(9):
            m.beam(IRON, g.p(-.38, base + .07 + k * .225), g.p(.38, base + .07 + k * .225), .035)


def wooden_cross(m, base):
    """Square beams, a small bent roof of sheet over a pale carved figure. It looks to the road."""
    c, d, foot = at(-2.35, 14.9), (0.0, -1.0), base + 1.0
    figure(m, WOOD, c, foot, d, [(-.1, .1, 0, 4.0), (-.78, .78, 3.12, 3.32)], .2)
    f = Frame((c[0] + .1, c[1] + 1), (c[0] + .1, c[1] - 1))
    line = arc(.3, foot + 3.3, .3, 8 if m.full else 4)
    for a, b in zip(line, line[1:]):
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - foot - 3.3)
        for sign in (1, -1):
            m.face(SHEET, [f.p(*a, -.1), f.p(*b, -.1), f.p(*b, .26), f.p(*a, .26)],
                   (f.d[0] * mid[0] * sign, mid[1] * sign, f.d[1] * mid[0] * sign))
    if m.full:
        h = foot + 2.3
        bar(m, FIGURE, [f.p(.05, h, .06), f.p(-.03, h + .3, .1), f.p(0, h + .55, .06), f.p(0, h + .8, .07)], .11)
        for k in (-1, 1):
            bar(m, FIGURE, [f.p(k * .04, h + .76, .07), f.p(k * .2, h + .84, .05), f.p(k * .36, h + .95, .03)], .05)
        p = f.p(0, h + .92, .09)
        ball(m, FIGURE, p, .065, 7)
        leaves(m, f.at(0, .3), base + 1.4, .2, .3, 'plain__9b3a3a')


def green(m, base):
    """A trough of flowers at the door, big blocks on the edge, a small tree on a stake, dwarf conifers and
    yellow stonecrop between the stones."""
    c = at(-.75, 17.85)
    lathe(m, 'stone_plinth__d9d3c4', c, base - .1, [(.3, 0), (.36, .5), (.28, .5), (.27, .42), (.02, .43)], 6)
    leaves(m, c, base + .34, .24, .28, 'plain__9b3a3a')
    for k, (u, high) in enumerate(((-2.45, .34), (-1.95, .3), (-1.35, .22), (-.75, .2))):
        c = at(u, 17.0)
        m.box(STONES[k], c, (1.0, .03 * k), .29, .24, base + 2.2, base + 2.44 + high)
    c = at(3.2, 15.6)
    m.beam('wood_raw__7b6248', (c[0], base + 1, c[1]), (c[0] + .05, base + 2.75, c[1]), .04)
    for k in range(5):
        a = k * 2.4
        leaves(m, (c[0] + .22 * math.cos(a), c[1] + .22 * math.sin(a)), base + 2.45 + .1 * k, .2, .25, 'plain__55703a')
    for u, v, r, h, mat in ((3.7, 15.9, .2, .75, 'plain__35542f'),
                            (1.2, 16.3, .17, .5, 'plain__35542f'),
                            (4.1, 15.2, .3, .2, 'plain__a5a142'), (2.9, 16.3, .16, .2, 'plain__a5a142')):
        if mat == 'plain__a5a142':
            sprout(m, mat, at(u, v), base + height(u, v)[0] - .03, r, h, 14)
        else:
            leaves(m, at(u, v), base + height(u, v)[0] - .03, r, h, mat)
    sprout(m, 'plain__55703a', at(-1.7, 13.0), base + 1.75, .3, .4, 7)
