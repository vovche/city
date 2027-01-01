"""The ground round the stadium gate: asphalt from the avenue to the brick house, raised pavements before the ticket
houses, benches under the windows, the bed in the yard and the fence behind it.

From the photograph c12-stadium/00: a yellow kerb by the north ticket house, low yellow benches of boards before the
brick house, a blue bin, bushes with a pale bowl seen through the south arch, behind them brick posts with
an open iron fence between, its bars tipped white. The fence stood somewhat farther off, where the map now has the
house 800123863; here it keeps before that house. guess: the length of the benches, of the bed and of the fence.
"""
import math

from sight_kit import UP, Frame, bush, keep_clear, lathe, leaves
from stadium_gate_parts import sheet

ASPHALT, PAVING, LAWN = 'floor_stone_plinth__7c7b79', 'stone_plinth__85827d', 'green_lawn'
YELLOW_KERB, PALE_KERB, BOWL = 'plaster_worn__c9a63a', 'plaster_worn__c9c8c4', 'plaster_worn__d5d6d4'
SOIL = 'plain__4a4034'
BOARD, LEG, BIN = 'wood_planks__c2a03c', 'metal_painted__2c2b2a', 'metal_painted__2f5fa0'
POST, BARS, TIP = 'brick_red__c9a67e', 'metal_painted__5f6f68', 'metal_painted__e4e8e8'
FENCE_X, POSTS, POST_HIGH, TIPS = 1393.55, (57.6, 61.05, 64.5), 2.1, 1.92
BED = ((1389.4, 56.9), (1392.7, 56.9), (1392.7, 64.4), (1389.4, 64.4))
HEAPS = ((1390.7, 57.8, .75, 1.0), (1391.2, 58.8, .85, 1.15), (1390.9, 59.8, .7, .95), (1392.0, 57.9, .7, 1.1))


def pavement(m, f, grade, ring, kerb):
    """A raised pavement of stone with its kerb, ten centimetres over the square."""
    for o in (.7, 2.0, 3.3):
        ends = [f.at(u, o) for u in (ring[2][0] + math.copysign(.3, ring[0][0]), ring[-1][0])]
        m.deck(.65, *[(*p, grade(*p) + .1) for p in ends])
    pts = [f.at(*p) for p in ring]
    sheet(m, PAVING, pts, grade, .1)
    for a, b in zip(pts[1:4], pts[2:5]):
        top = [(p[0], grade(*p) + .13, p[1]) for p in (a, b)]
        m.beam(kerb, *[(x, y - .12, z) for x, y, z in top], .14, .26)


def low_bench(m, f, u0, u1, o, grade):
    """A long low bench: boards on top and down the front, dark feet."""
    y = grade(*f.at((u0 + u1) / 2, o))
    if not m.full:
        f.block(m, BOARD, u0, u1, y + .12, y + .5, o - .22, o + .22)
        return
    for k in range(3):
        f.block(m, BOARD, u0, u1, y + .46, y + .5, o - .22 + .15 * k, o - .09 + .15 * k)
        f.block(m, BOARD, u0, u1, y + .17 + .095 * k, y + .25 + .095 * k, o + .16, o + .19)
    count = max(2, round((u1 - u0) / 1.3) + 1)
    for k in range(count):
        u = u0 + .15 + (u1 - u0 - .3) * k / (count - 1)
        f.block(m, LEG, u - .04, u + .04, y - .15, y + .455, o - .2, o + .155)
    m.solid(f.at(u0, o), f.at(u1, o), .22, y - .3, y + .5)


def before_the_house(m, f, grade):
    """Two benches, a pale block and a bin at the front `f` of the brick house."""
    low_bench(m, f, -7.4, -2.45, .55, grade)
    low_bench(m, f, 2.6, 7.2, .55, grade)
    if m.full:
        y = grade(*f.at(-2.2, .5))
        f.block(m, PALE_KERB, -2.3, -1.65, y - .3, y + .42, .3, .75)
        lathe(m, BIN, f.at(-1.42, .62), y, [(.13, -.1), (.17, .38), (.12, .43), (.01, .44)], 10)


def fence(m, grade):
    """Three brick posts with stone caps and open bars between them."""
    line = Frame((FENCE_X, POSTS[-1]), (FENCE_X, POSTS[0]))
    for z in POSTS:
        y = grade(FENCE_X, z)
        m.box(POST, (FENCE_X, z), line.d, .24, .24, y - .8, y + POST_HIGH - .08)
        m.box(PALE_KERB, (FENCE_X, z), line.d, .29, .29, y + POST_HIGH - .08, y + POST_HIGH, bottom=True)
        m.solid((FENCE_X, z - .24), (FENCE_X, z + .24), .24, y - .5, y + POST_HIGH)
    for a, b in zip(POSTS, POSTS[1:]):
        p = lambda z, h: (FENCE_X, grade(FENCE_X, z) + h, z)
        m.solid((FENCE_X, a), (FENCE_X, b), .1, grade(FENCE_X, a) - .5, grade(FENCE_X, a) + TIPS)
        if not m.full:
            continue
        for h in (.2, 1.0, 1.7):
            m.beam(BARS, p(a + .22, h), p(b - .22, h), .04)
        count = 18
        for k in range(1, count):
            z = a + .24 + (b - a - .48) * k / count
            m.beam(BARS, p(z, .1), p(z, TIPS - .11), .022)
            m.beam(TIP, p(z, TIPS - .11), p(z, TIPS), .04)


def bed(m, grade):
    """The bed in the yard: a lawn within a low kerb, bushes, a pale bowl."""
    sheet(m, LAWN, BED, grade, .1)
    for a, b in zip(BED, BED[1:] + BED[:1]):
        m.beam(PALE_KERB, *[(x, grade(x, z) + .04, z) for x, z in (a, b)], .12, .2)
    for x, z, radius, high in HEAPS:
        leaves(m, (x, z), grade(x, z) + .02, radius, high)
    if m.full:
        bush(m, (1391.4, 63.2), 1.6)
        x, z = 1390.05, 59.6
        lathe(m, BOWL, (x, z), grade(x, z), [(.3, 0), (.3, .15), (.62, .5), (.55, .53)], 12)
        lathe(m, SOIL, (x, z), grade(x, z), [(.56, .5), (.3, .54), (.01, .56)], 12)


def yard(m, f, house, grade):
    """`f`: the line of the columns; `house`: the front of the brick house."""
    south = [f.at(9.2, -2.6), f.at(9.2, -19.75), (1393.4, 66), (1382.3, 66), (1376.5, 57.2)]
    for ring in ([f.at(u, o) for u, o in ((-12.6, 4.4), (-12.6, 7.3), (12.1, 7.3), (12.1, 4.4))],
                 [f.at(u, o) for u, o in ((-9.2, -16.2), (-9.2, 4.4), (9.2, 4.4), (9.2, -16.2))], south):
        sheet(m, ASPHALT, ring, grade)
    pavement(m, f, grade, ((-8.45, 0), (-8.5, 1.65), (-8.95, 4.0), (-9.3, 4.6), (-12.6, 4.6), (-12.6, 0)), YELLOW_KERB)
    pavement(m, f, grade, ((8.45, 0), (8.5, 1.3), (8.8, 2.6), (9.5, 3.9), (12.0, 4.6), (12.0, 0)), PALE_KERB)
    before_the_house(m, house, grade)
    bed(m, grade)
    fence(m, grade)
    keep_clear(m, grade, [(1376.6, 54.6), (1395, 54.6), (1395, 66), (1382.3, 66)])
