"""Round the memorial in Zhukova Street 33: five mass graves in whitewashed kerbs, wreaths, old railings, an obelisk
and the sunken stones of the old cemetery in the south-east.

The kerbs follow rays from photographs c12-zhuk-33/02, 04, 05 and 06, good to about half a metre; their far ends where
a bush or the edge of the picture hides them are a guess, the south end of grave E altogether. The old stones stand
where photograph 00 (its own coordinates) sees them, distances from their size on the picture. No name and no epitaph
is drawn: they belong to private people and cannot be read. Plants: sprouts of tree of heaven and low weeds as in
September 2020.
"""
import math

from park_memorial_wreaths import Wreath
from sight_kit import bush, lathe, shade, sprout
from zhukova_memorial_stones import arch_stone, block_stone, obelisk, scroll_stone, trunk_stone

WHITE, EARTH, PATH = 'plaster_worn__efeeea', 'floor_plain__6d6351', 'floor_stone_plinth__7f7a72'
NET, GREEN = 'plain__17181a', 'plain__4f7a35'
VIOLET, PALE, PINK, RED = 'plain__6a3fb0', 'plain__e6e6ee', 'plain__cf6f9c', 'plain__b3283a'
YELLOW, ORANGE = 'plain__d9c23a', 'plain__d8743a'
TINSEL, LILAC = 'plain__2a5a4c', 'plain__b79be0'
RUST, PAINT, BLUE = 'metal_painted__6e5a48', 'metal_painted__b9bab8', 'metal_painted__3f7fb4'
# graves: from south to north, from west to east, in metres from the pillar
GRAVES = ((-1.7, 3.85, 2.7, 4.6), (3.2, 7.2, -.9, 1.0), (2.8, 7.8, -5.6, -3.5), (-1.6, 1.0, -5.4, -3.6),
          (-9.6, -5.4, .0, 4.6))
KERB_M, KERB_UP, BED_UP = .2, .16, .05
# photograph 00: where it was taken, the azimuth of its middle, its focal length in pixels
EYE, LOOK, FOCAL = (-939.0, -2163.0), 115.7, 1033.0


def kerb(m, grade, f, a, b):
    """A whitewashed kerb from (u, o) a to b along the ground."""
    count = max(1, round(math.dist(a, b) / 1.5)) if m.full else 1
    at = lambda k: f.at(*(p + (q - p) * k / count for p, q in zip(a, b)))
    for k in range(count):
        p, q = at(k), at(k + 1)
        m.beam(WHITE, (p[0], grade(*p) + KERB_UP - .3, p[1]), (q[0], grade(*q) + KERB_UP - .3, q[1]), KERB_M, .6)


def grave(m, grade, f, number, u0, u1, o0, o1):
    k = KERB_M / 2
    for o in (o0 + k, o1 - k):
        kerb(m, grade, f, (u0, o), (u1, o))
    for u in (u0 + k, u1 - k):
        kerb(m, grade, f, (u, o0 + 2 * k), (u, o1 - 2 * k))
    nu, no = (max(1, round((b - a) / 1.3)) for a, b in ((u0, u1), (o0, o1))) if m.full else (1, 1)
    cut = lambda a, b, n: [a + k + (b - a - 2 * k) * j / n for j in range(n + 1)]
    us, os = cut(u0, u1, nu), cut(o0, o1, no)
    spot = lambda u, o: (lambda p: (p[0], grade(*p) + BED_UP, p[1]))(f.at(u, o))
    for a, b in zip(us, us[1:]):
        for c, d in zip(os, os[1:]):
            m.face(EARTH, [spot(a, c), spot(b, c), spot(b, d), spot(a, d)], (0, 1, 0))
    for j in range(round((u1 - u0) * (o1 - o0) * 2.4) if m.full else 0):
        u = u0 + .35 + (u1 - u0 - .7) * ((j + number * .3) * .7549 % 1)
        o = o0 + .35 + (o1 - o0 - .7) * ((j + number * .2) * .5698 % 1)
        x, y, z = spot(u, o)
        big = .1 + .22 * (j * .47 % 1) ** 3
        green = ('plain__5d7f35', 'plain__6f8a3c', 'plain__4f6f30')[j % 3]
        sprout(m, green, (x, z), y - .01, big, big * .8, 5 + j % 3, j)


def wreaths(m, f, y):
    """The three wreaths of photograph 06 before the east plaque, without ribbons; the brick and the pebbles."""
    w = Wreath(m, f, -.03, 1.0, y + .35, (.26, .27), .08, .22, .0)
    w.ring(NET, .93, .035, 24 if m.full else 10)
    if m.full:
        w.twigs(NET, 330, .84, 1.0, .035, .007)
        w.twigs(TINSEL, 70, .84, 1.0, .03, .005)
        w.twigs(GREEN, 150, 0, .4, .05, .016, -.5)
    w.skirt(NET, .17, .2)
    for k in range(12):
        a = 2 * math.pi * k / 12
        w.lily(VIOLET, (.5 * math.cos(a), -.15 + .36 * math.sin(a), .07), .075, LILAC, a)
    for k, (a, b) in enumerate(((.02, .08), (-.2, .02), (.02, -.03), (.2, .0), (.04, -.25), (-.2, -.28), (.2, -.27))):
        w.rose(PALE, (a, b, .1), .027, k)
    low = Wreath(m, f, -.13, 1.24, y + .35, (.21, .11), .0, .13, .0)
    low.ring(TINSEL, .92, .03, 20 if m.full else 8)
    if m.full:
        low.twigs(TINSEL, 260, .82, 1.04, .028, .005)
    for k, (a, b) in enumerate(((-.3, .6), (-.06, .5), (-.5, .55), (-.45, 1.6))):
        low.rose(RED, (a, b, .05), .034, k)
    for k, (a, b, mat) in enumerate(((-.5, -.15, ORANGE), (-.05, .1, ORANGE), (-.15, -.3, ORANGE), (-1.0, 1.25, PINK),
                                     (-.45, 1.1, PINK), (-.85, 1.6, LILAC), (-1.1, 1.7, PINK))):
        low.lily(mat, (a, b, .05), .042, PALE, k)
    side = Wreath(m, f, .29, .87, y + .35, (.1, .155), .02, .14, .2)
    side.skirt(NET, .05, .08)
    for k, (a, b, mat) in enumerate(((-.3, .75, YELLOW), (.15, .9, YELLOW), (.2, -.1, ORANGE), (.45, .1, YELLOW),
                                     (.5, -.65, YELLOW), (.6, .55, ORANGE))):
        side.lily(mat, (a, b, .05), .05, ORANGE, k)
    for k, (a, b) in enumerate(((-.5, .25), (-.7, .0), (.7, .25))):
        side.rose(RED, (a, b, .05), .038, k)
    if m.full:
        side.twigs(GREEN, 40, 0, 1.0, .07, .012)
        f.block(m, 'stone_plinth__a79c86', -.45, -.3, y + .35, y + .43, 1.06, 1.14)
        for s, o, r in ((.2, .94, .05), (.3, .9, .06)):
            pebble(m, f.at(s, o), y + .35, r, 0)
        for k in range(16):
            pebble(m, f.at(.37 + .2 * (k * .618 % 1), .73 + .17 * (k * .382 % 1)), y + .35, .018 + .004 * (k % 4), k)


def pebble(m, c, y, r, k):
    """A small stone laid down in memory of the dead."""
    lathe(m, shade('stone_plinth__8d877d', (.8, 1, 1.15)[k % 3]), c, y - .005,
          [(r * .9, 0), (r, r * .5), (r * .6, r * 1.1), (.005, r * 1.25)], 5, k)


def curl(m, mat, p, d, r, side):
    """A scroll of wrought iron on the rail at p = (x, y, z), turning to the side `side`."""
    turn = [(r * (1 - .09 * k), side * (math.pi * (-.5 + k * .28))) for k in range(8)]
    pts = [(p[0] + d[0] * q * math.cos(a), p[1] + r + q * math.sin(a * side), p[2] + d[1] * q * math.cos(a))
           for q, a in turn]
    for a, b in zip(pts, pts[1:]):
        m.beam(mat, a, b, .012)


def railing(m, grade, f, mat, u0, u1, o0, o1, high=.9, gate=False):
    """An old iron railing round a family plot; `gate` adds the scrolls and the rhombus of the west side (04)."""
    corners = [(u0, o0), (u1, o0), (u1, o1), (u0, o1)]
    for side, (a, b) in enumerate(zip(corners, corners[1:] + corners[:1])):
        p, q = f.at(*a), f.at(*b)
        y0, y1 = grade(*p), grade(*q)
        if m.full:
            lathe(m, mat, p, y0 - .3, [(.026, 0), (.026, high + .34), (.034, high + .36), (.005, high + .44)], 7)
        else:
            m.box(mat, p, f.d, .03, .03, y0 - .3, y0 + high + .08)
        at = lambda t, h: (p[0] + (q[0] - p[0]) * t, y0 + (y1 - y0) * t + h, p[1] + (q[1] - p[1]) * t)
        for h in (.1, high - .02) if m.full else (high * .6,):
            m.beam(mat, at(0, h), at(1, h), .024, .024 if m.full else .08)
        long = math.dist(a, b)
        count = round(long / .13) if m.full else 0
        for j in range(1, count):
            m.beam(mat, at(j / count, .1), at(j / count, high - .02 if gate else high + .05 * (j % 2)), .012)
        if gate and m.full:
            d = ((q[0] - p[0]) / long, (q[1] - p[1]) / long)
            for j in range(4):
                curl(m, mat, at((j + .5) / 4, high - .02), d, .05, 1 - 2 * (j % 2))
            if side == 0:
                tips = [at(t, h) for t, h in ((.5, high * .78), (.82, high * .48), (.5, high * .2), (.18, high * .48))]
                for v, w in zip(tips, tips[1:] + tips[:1]):
                    m.beam(mat, v, w, .018)
        m.solid(p, q, .04, min(y0, y1) - .4, max(y0, y1) + high)


def plots(m, grade, f):
    """Two pale railings in the west (04), the obelisk in its railing in the east (04, 05), a blue one (02)."""
    railing(m, grade, f, PAINT, 1.25, 2.6, -9.0, -7.0, .78, gate=True)
    railing(m, grade, f, PAINT, -1.85, -.85, -9.0, -7.0, .74, gate=True)
    block_stone(m, grade, f.at(2.1, -7.9), 275, .6, .85, .16, 'stone_plinth__6b655c', .1)
    railing(m, grade, f, RUST, -2.9, .3, 5.6, 8.0, .8)
    obelisk(m, grade, f.at(-1.9, 6.5), .2, 2.05, .66, 'stone_plinth__8b8a84')
    railing(m, grade, f, BLUE, -9.5, -7.9, 13.1, 14.9, .8)
    obelisk(m, grade, f.at(-8.7, 14.0), .22, 1.8, .45, 'stone_plinth__c9c8c2')
    low = ((1.6, -7.6, .5, .6), (-1.4, -7.6, .45, .75), (-1.3, -8.4, .45, .6), (-2.7, -7.2, .6, .5),
           (-2.4, 7.6, .3, .5), (-.4, 6.4, .25, .4))
    for k, (u, o, r, h) in enumerate(low):
        c = f.at(u, o)
        sprig(m, c, grade(*c), r, h, k)
    bush(m, f.at(2.35, 6.3), 1.5)


def sprig(m, c, y, r, h, k):
    """Young trees of heaven: long feathered leaves round thin stems, no closed body."""
    green = ('plain__4a6b30', 'plain__56752f')[k % 2]
    for j in range(3 if m.full else 1):
        a = 2.4 * (j + k)
        spot = (c[0] + .4 * r * math.cos(a) * m.full, c[1] + .4 * r * math.sin(a) * m.full)
        sprout(m, green, spot, y - .02, r, h * (1 - .22 * j), 11 if m.full else 5, k * 3 + j)


def seen(px, far):
    """The place (x, z) at column `px` of photograph 00, `far` metres ahead."""
    a, side = math.radians(LOOK), (px - 640) / FOCAL * far
    return EYE[0] + math.sin(a) * far + math.cos(a) * side, EYE[1] - math.cos(a) * far + math.sin(a) * side


def old_stones(m, grade):
    """What is left of the old cemetery on the meadow of photograph 00, from left to right."""
    dark, grey, pale = 'stone_plinth__4a4c48', 'stone_plinth__837d74', 'stone_plinth__bdbab0'
    arch_stone(m, grade, seen(5, 22), 290, .55, .75, .14, dark, .04)
    block_stone(m, grade, seen(63, 20), 300, .6, .4, .16, grey, .35)
    trunk_stone(m, grade, seen(77, 28), 300, 1.6, grey)
    arch_stone(m, grade, seen(165, 33), 300, .5, .5, .14, pale, .0)
    block_stone(m, grade, seen(183, 15), 280, .5, .25, .3, grey, .1)
    block_stone(m, grade, seen(277, 26), 310, .55, .48, .18, dark, .3)
    arch_stone(m, grade, seen(303, 33), 300, .4, .4, .14, dark, .0)
    arch_stone(m, grade, seen(317, 15), 300, .7, .42, .3, pale, -.25)
    for k, px in enumerate((456, 466, 476)):
        block_stone(m, grade, seen(px, 30 + k % 2 * .4), 290 + 25 * k, .36, .3, .28, grey, .1 * k)
    block_stone(m, grade, seen(508, 26), 305, .55, .5, .2, shade(grey, .85), .2)
    trunk_stone(m, grade, seen(560, 26), 300, 1.55, grey)
    arch_stone(m, grade, seen(604, 14), 303, .56, .92, .18, dark, .03)
    scroll_stone(m, grade, seen(652, 19), 305, grey)
    block_stone(m, grade, seen(760, 24), 300, .4, .25, .25, grey, .1)


def yard(m, grade, f, y):
    for k, row in enumerate(GRAVES):
        grave(m, grade, f, k, *row)
    wreaths(m, f, y)
    plots(m, grade, f)
    old_stones(m, grade)
    if m.full:                                                      # the worn slab of asphalt before the entry (06)
        corners = [f.at(u, o) for u, o in ((-.3, 1.76), (.55, 1.76), (.55, 2.66), (-.3, 2.66))]
        m.face(PATH, [(x, grade(x, z) + .03, z) for x, z in corners], (0, 1, 0))
