"""The ruin of Irafa's mill in the valley of the Smotrych, Vydrovetskyi descent 24, in May 2017.

Way 538755549 is the mill itself: 24.6 by 16.8 m, gables to the ENE and WSW (00, 02 from the town, 06 from the south,
all 2016: four storeys, whitewashed stone, a wing and low annexes on the south side).
In 2017 (03 from the north, 04 and 05 from the west) the mill is a hill of broken stone. Upright are a tall piece of
its cross wall with a charred beam and parts of the south side, which the map lacks: a piece of the wing, the west
gable of the annex with a wall of bricks and, behind it, a wall of pale bricks.

Measured: the same 18 points in 03 and 04 give both cameras (bundle adjustment, 1 to 9 pixels off), the courses of the
brick wall (77 mm) give the scale; outlines are rays through the photographs cut with the planes of the walls.

Local metres: u to the ENE along the mill, v to the SSE; heights over the yard. Guess: depth of what 03 alone shows
(cross wall, striped wall, post: within about 1.5 m), the south edge of the hill, the backs of the walls, the south half
of the annex gable behind the tree.
"""
import math
import random

from mill_irafa_parts import bricks, chunk, coping, courses, heap, lay, shard
from sight_kit import Frame, Sight, bush, keep_clear, sprout

WAY = 538755549
CORNER, U, V = (-941.58, -77.72), (.9532, -.3023), (.3056, .9522)
YARD = 15.6
STONE, STONE_GREY, LIMED = 'stone_rubble__beb4a3', 'stone_rubble__9f988d', 'stone_rubble__e0d9ca'
WHITE, LOWER = 'plaster_old__efece5', 'plaster_worn__e8ebf3'
BED = 'limestone_rock__aea596'
BLOCKS = ('limestone_rock__d0c8ba', 'limestone_rock__c0b7a9', 'limestone_rock__dad2c4', 'limestone_rock__b0a89b',
          'limestone_rock__c8bba3', 'plaster_old__dfd9cd')
BRICKS = ('brick_old__a8583c', 'brick_old__95503a', 'brick_old__b9694a')
CHARRED, TIMBER, GREY_WOOD = 'wood_raw__2c2521', 'wood_raw__6f5138', 'wood_raw__8b7d6c'
LIMES, PALE = ('plaster_worn__e6e0d6', 'plaster_worn__d8cec2'), ('plaster_worn__c6c3bd', 'plaster_worn__b7b3ad')
TILE, SEAM, DARK, LETTER = 'plain__aaa69f', 'plain__85817a', 'plain__1d1a17', 'plain__8e3b2f'


def plan(u, v):
    return CORNER[0] + U[0] * u + V[0] * v, CORNER[1] + U[1] * u + V[1] * v


def spot(u, v, y):
    x, z = plan(u, v)
    return x, YARD + y, z


def high(u, v):
    """Height of the hill over the ground: loose stone up to the foot of the cross wall, lower in the annex."""
    if v > 15.6 and .8 < u < 1.6:
        return -1
    ragged = 1.1 * math.sin(u * .55 + 1) * math.cos(v * .43) + .5 * math.sin(u * 1.3 - v * .9)
    south = (18.6 - v) * .8 if u <= .8 else (29.8 - v + ragged) * .62
    east = (27.6 - u + ragged) * .66 if v < 18 else (25.8 - u) * .9
    west = (u + 7.3 - max(0, v - 10) * .6 + ragged) * .54 if v < 15.6 or u < 1 else 9
    sides = ((v + 4.6 + ragged) * .48, west, south, east)
    h = sum(k ** -4 for k in sides) ** -.25 if min(sides) > 0 else min(sides)     # round at the corners
    if u > 1 and v > 13:
        h = min(h, 2.2 + .09 * max(0, u - 2) + max(0, 16.5 - v) * .75)
    if 1.2 < u < 4.5 and v < 3.05:
        h = min(h, 2 + .35 * max(0, v - 2))                       # the hollow before the striped wall
    if v > 7:
        h = min(h, 2.1 + .127 * math.hypot(u + 5.8, v - 13))      # 04 looks over it to the wing
    h = min(h, 3.5) + .8 * math.exp(-(u - 8) ** 2 / 14 - (v - 11) ** 2 / 10)
    wave = math.sin(u * .9 + 1.3 * math.sin(v * .5)) * .17 + math.sin(v * 1.15 + u * .37) * .15
    return h if h < .3 else h + (.045 * u - .15 + wave) * min(1, h / 2)


def wall(m, rnd, a, b, ring, mat, back, holes=(), rough=.13, step=.24, inner=None, outside=None):
    """Masonry on the line a-b of the plan (left to right from outside), `back` thick; `ring` in metres from a."""
    f = Frame(plan(*a), plan(*b))
    half = f.length / 2
    rows = courses(rnd, [(s - half, y) for s, y in ring], step if m.full else 1.0, rough if m.full else .05,
                   [(h[0] - half, h[1] - half, *h[2:]) for h in holes])
    lay(m, mat, f, rows, -back, 0, YARD, inner, outside or mat)
    return f, half


def patch(m, rnd, f, half, ring, mat, holes=(), out=.04, rough=.05):
    """Plaster left on a wall."""
    rows = courses(rnd, [(s - half, y) for s, y in ring], .2 if m.full else 1.4, rough if m.full else 0,
                   [(h[0] - half, h[1] - half, *h[2:]) for h in holes])
    lay(m, mat, f, rows, 0, out, YARD)


def bar(m, mat, f, half, s0, s1, y0, y1, o0, o1):
    """A plain piece in front of a wall: ledge, pilaster, board."""
    f.block(m, mat, s0 - half, s1 - half, YARD + y0, YARD + y1, o0, o1)


def cross_wall(m, rnd):
    """The tall white wall of 03: two storeys over the rubble, a brick ledge, a pilaster, the north end broken."""
    ring = [(0, -2), (4.75, -2), (4.75, 5.6), (4.6, 6.05), (3.95, 6.25), (3.95, 7.4), (3.6, 7.5), (3.3, 8.45),
            (2.9, 9.25), (2.75, 9.95), (2.25, 10.2), (1.45, 9.55), (.85, 8.95), (.7, 8.5), (.5, 6.7), (0, 6.3)]
    f, half = wall(m, rnd, (8, 9.7), (8, 14.45), ring, STONE, .85, rough=.1, step=.17)
    patch(m, rnd, f, half, [(.06, 2.5), (4.6, 2.5), (4.6, 5.5), (4.4, 6), (.06, 6)], LOWER)
    patch(m, rnd, f, half, [(.72, 6.34), (3.85, 6.34), (3.85, 7.3), (3.5, 7.5), (3.2, 8.4), (2.8, 9.2), (2.65, 9.9),
                            (2.25, 10.08), (1.9, 9.85), (1.1, 9.15), (.78, 8.5)], WHITE)
    bar(m, 'brick_old__a58473', f, half, .1, 4.25, 6.05, 6.3, -.02, .2)
    bar(m, WHITE, f, half, .95, 1.95, 6.3, 8.45, .03, .3)
    if m.full:
        bar(m, STONE, f, half, 1.2, 2.4, 5.74, 5.84, .03, .08)
        bar(m, STONE, f, half, 2.3, 2.4, 4.2, 5.74, .03, .08)
    m.solid(plan(8.45, 9.7), plan(8.45, 14.5), .4, YARD - 1, YARD + 9)
    ring = [(0, -2), (3.3, -2), (3.3, 4.9), (2.8, 5.35), (2.3, 5.6), (1.7, 5.35), (.9, 5.45), (0, 5.3)]
    f, half = wall(m, rnd, (8.4, 14.5), (5.1, 14.5), ring, 'stone_rubble__c6b596', .7, rough=.15, step=.17)
    patch(m, rnd, f, half, [(.5, 2.5), (2.3, 2.5), (2.3, 4.9), (1.7, 5.1), (.5, 5)], 'plaster_worn__cfced0')


def wing_east(m, rnd):
    """The piece with a window in each of two storeys, far left in 03 and 04: 3.6 m wide, seen in both."""
    window, lower = (1.7, 2.32, 8.13, 8.9), (1.72, 2.3, 5.7, 6.58)
    ring = [(0, -2), (3.75, -2), (3.9, 4.9), (3.85, 6), (3.55, 7.1), (3.4, 7.7), (3.65, 8.1), (3.5, 8.6), (3.45, 9.35),
            (3.2, 9.5), (2.5, 9.35), (1.5, 9.45), (.25, 9.5), (.05, 9.2), (.05, 8.2), (-.15, 7.5), (0, 7), (-.1, 5.8)]
    f, half = wall(m, rnd, (19.2, 17.85), (19.2, 21.5), ring, STONE, .6, (window, lower), .09, .15, outside=LIMED)
    for ring, holes in (([(.15, 8.14), (3.42, 8.14), (3.38, 9.2), (2.6, 9.3), (2.4, 8.98), (1.6, 8.98), (1.5, 9.28),
                          (.15, 9.25)], (window,)),
                        ([(.35, 7.55), (1.3, 7.6), (1.6, 8.04), (.2, 8.04)], ()),
                        ([(2.75, 7.6), (3.35, 7.6), (3.4, 8.04), (2.7, 8.04)], ()),
                        ([(.1, 3), (1.62, 3), (1.62, 6.75), (1.3, 7.3), (.4, 7.45)], ()),
                        ([(2.4, 3), (3.6, 3), (3.6, 7), (3.4, 7.45), (2.95, 7.4), (2.85, 6.7), (2.4, 6.6)], ())):
        patch(m, rnd, f, half, ring, WHITE, holes)
    bar(m, WHITE, f, half, .15, 3.45, 8.05, 8.13, -.02, .1)
    f.block(m, 'wood_planks__6a4a38', 2.01 - half, 2.32 - half, YARD + 8.13, YARD + 8.9, -.32, -.26)
    f.block(m, 'glass__5d6a68', 1.7 - half, 2.01 - half, YARD + 8.13, YARD + 8.9, -.32, -.28)
    if m.full:
        for s0, s1, y0 in ((.12, .57, 3.5), (1.12, 1.62, 3.5), (2.42, 2.95, 5.27)):
            bar(m, LOWER, f, half, s0, s1, y0, 6.6, .03, .07)
            bar(m, STONE_GREY, f, half, s0 - .03, s1 + .03, 6.6, 6.66, .03, .12)
        bar(m, GREY_WOOD, f, half, 2.6, 3.6, 5.2, 5.27, .03, .14)
        for s in (1.72, 2.22):
            f.block(m, 'wood_raw__7a3a2a', s - half, s + .08 - half, YARD + 5.7, YARD + 6.58, -.32, -.24)
        at = lambda s, y, o: f.p(s - half, YARD + y, o)
        m.beam(GREY_WOOD, at(1.0, 4.3, 1.5), at(2.2, 7.05, .14), .17)
        m.beam(GREY_WOOD, at(1.35, 4.2, 2.2), at(2.15, 6.65, .16), .14)
    m.solid(plan(19.5, 17.85), plan(19.5, 21.6), .32, YARD - 1, YARD + 9)


def annex(m, rnd):
    """The limed west gable, the grey inner face beside it (04) and the wall of pale bricks behind them (03)."""
    window, gap = (3.15, 3.95, 5.3, 6.2), (.12, .95, 2.5, 2.9)
    ring = [(0, -2), (8.1, -2), (8.1, 5), (3.5, 7.42), (3.15, 7.4), (2.3, 7.05), (.9, 6.42), (.1, 6.02), (0, 5.65)]
    f, half = wall(m, rnd, (1.1, 20.3), (1.1, 28.4), ring, LIMED, .6, (window, gap), .03, .13, STONE)
    for (s0, y0), (s1, y1) in zip(ring[3:8], ring[2:7]):
        coping(m, rnd, STONE, f, (s0 - half, y0 + YARD), (s1 - half, y1 + YARD), .3)
    f.block(m, DARK, .08 - half, 1 - half, YARD + 2.45, YARD + 2.95, -.07, -.06)
    f.block(m, 'wood_planks__8a5232', 3.15 - half, 3.95 - half, YARD + 5.3, YARD + 6.2, -.35, -.3)
    patch(m, rnd, f, half, [(.05, 0), (1.9, 0), (1.5, 1.6), (1.1, 2.45), (.05, 2.4)], 'stone_rubble__c9c2b5', out=.02)
    bar(m, STONE, f, half, 0, 8.1, 4.49, 4.61, -.02, .12)
    m.solid(plan(1.4, 20.3), plan(1.4, 28.4), .32, YARD - 1, YARD + 6)
    ring = [(0, -2), (2.11, -2), (2.11, 5.72), (1.8, 5.97), (1.1, 5.8), (.7, 5.7), (.4, 5.4), (.34, 4.9), (0, 4.65),
            (.05, 4.1), (.25, 3.9), (.2, 3.4)]
    f, half = wall(m, rnd, (3.35, 20.27), (1.24, 20.27), ring, STONE_GREY, .6, rough=.06, step=.13)
    bar(m, STONE_GREY, f, half, 0, 2.1, 4.5, 4.62, -.02, .12)
    for s0, y0, ring in ((1.11, 5.59, [(0, 0), (.7, 0), (.7, .36), (.3, .34), (.15, .2), (0, .14)]),
                         (1.18, 4.14, [(0, 0), (.72, 0), (.72, .35), (0, .35)])):
        m.face(TILE, [f.p(s0 + s - half, YARD + y0 + y, .05) for s, y in ring], f.out)
        for k in range(1, 5) if m.full else ():
            bar(m, SEAM, f, half, s0 + .15 * k - .005, s0 + .15 * k + .005, y0, y0 + (.14 if k < 2 else .33), .03, .06)
        if m.full:
            bar(m, SEAM, f, half, s0, s0 + .7, y0 + .17, y0 + .18, .03, .06)
    m.solid(plan(3.35, 20.57), plan(1.7, 20.57), .32, YARD - 1, YARD + 5)
    ring = [(0, -2), (5, -2), (5, 6.15), (4.35, 6.2), (3.65, 6.5), (3.25, 6.75), (2.35, 6.72), (1.85, 6.4), (1.7, 5.45),
            (.2, 5.45), (0, 5.3)]
    f, half = wall(m, rnd, (6.7, 24), (1.7, 24), ring, 'stone_rubble__a9a49c', .4, rough=.05, step=.154)
    if m.full:
        bricks(m, rnd, f, half, ring, range(44, 64), .105, YARD,
               lambda s, y: PALE if rnd.random() < .96 else BRICKS)
    m.solid(plan(6.7, 24.2), plan(1.7, 24.2), .3, YARD - 1, YARD + 6)
    ring = [(0, -2), (8.5, -2), (8.1, 1.5), (5.5, 1.2), (3.7, 1.9), (1.5, 1.6), (0, 4.6)]
    wall(m, rnd, (1.7, 28.4), (10.2, 28.4), ring, LIMED, .55, rough=.12)
    m.solid(plan(1.7, 28.1), plan(10.2, 28.1), .32, YARD - 1, YARD + 1.6)


def brick_wall(m, rnd):
    """Brick by brick: red where the lime has come off. A door jamb with grey tiles, then up to the stone corner."""
    ring = [(0, -2), (4.5, -2), (4.5, 4.12), (3.95, 3.85), (3.2, 3.6), (2.9, 3.45), (2.68, 3.2), (2.66, 2.55),
            (2.05, 2.5), (2.0, 2.76), (1.5, 2.85), (.4, 3.02), (.15, 2.85), (0, 2.3)]
    f, half = wall(m, rnd, (1.1, 15.8), (1.1, 20.3), ring, 'plaster_worn__b9a895', .38, rough=.03, step=.154,
                   inner=BRICKS[1])
    m.solid(plan(1.35, 15.8), plan(1.35, 20.3), .28, YARD - 1, YARD + 3)
    bar(m, TILE, f, half, 2.58, 2.64, 2.56, 3.35, -.2, .02)
    if not m.full:
        patch(m, rnd, f, half, ring[2:] + [(0, 0), (4.5, 0)], 'brick_old__c49a86')
        return
    bricks(m, rnd, f, half, ring, range(0, 54), .077, YARD, lambda s, y: LIMES if rnd.random() < (
        .2 if y < 1.6 else .5 if s < 2.4 or y < 2.2 else .8) else BRICKS)


def striped_wall(m, rnd):
    """Cream tiles with two red stripes in a hollow of the slope (03). Under them the tops of raised red letters, which
    cannot be read: only the pieces in sight are drawn, the rubble hides the rest."""
    ring = [(0, -2), (1.95, -2), (1.95, 2.95), (1.8, 3.1), (1.72, 3.34), (0, 3.34)]
    f, half = wall(m, rnd, (4.5, 3), (2.55, 3), ring, STONE, .6, rough=.04, step=.17)
    ring = [(.05, 1.8), (1.95, 1.8), (1.95, 2.9), (1.83, 3), (1.77, 3.28), (.05, 3.28)]
    patch(m, rnd, f, half, ring, 'plaster_worn__cfc6b4', rough=.01)
    for y in (3.08, 3.21):
        bar(m, LETTER, f, half, .1, 1.77, y, y + .065, .045, .055)
    if not m.full:
        return
    for k in range(1, 17):
        bar(m, SEAM, f, half, .06, 1.77, 3.28 - .068 * k, 3.283 - .068 * k, .03, .044)
    at = lambda s, y: f.p(s - half, YARD + y, .1)
    for s0, s1 in ((.9, 1.06), (1.15, 1.21), (1.45, 1.51), (1.64, 1.7), (1.78, 1.84)):
        bar(m, LETTER, f, half, s0, s1, 2.5, 2.93, .03, .1)
    bar(m, LETTER, f, half, 1.84, 1.93, 2.86, 2.93, .03, .1)
    m.face(LETTER, [at(1.21, 2.5), at(1.3, 2.5), at(1.38, 2.93), at(1.29, 2.93)], f.out)
    for k, (u, v, y, size) in enumerate(((4.3, 2.3, 2.75, .42), (3.85, 2.45, 2.6, .36), (3.4, 2.6, 2.38, .22),
                                         (3.1, 2.65, 2.34, .22), (2.8, 2.65, 2.36, .2), (2.5, 2.6, 2.4, .22))):
        chunk(m, rnd, BLOCKS[k % 5], spot(u, v, y), (size, size * .8, size * .7), .3, .14)


def timber(m):
    """The charred beam over the edge of the white wall, a grey one on its ledge, the post and boards (03, 05)."""
    m.beam(CHARRED, spot(7.0, 14.0, 3.6), spot(9.5, 14.0, 13.85), .42)
    m.beam(GREY_WOOD, spot(5.9, 11.5, 4.1), spot(7.72, 11.75, 7.15), .3)
    m.beam('wood_raw__8f877a', spot(.5, 8, 2.5), spot(.45, 8, 5.6), .24)
    if not m.full:
        return
    rows = (('b', .72, 10.2, 3.4, .24, 10, 4.65), ('b', .6, 10.5, 3.4, .2, 10.3, 4.5),
            ('b', -.1, 9.8, 2.8, -.02, 9.8, 4.13), ('b', -1, 9.8, 2.5, -.82, 9.8, 4.05),
            ('g', -.75, 10, 3.5, -.1, 9.6, 3.2), ('b', .3, 9.9, 3.7, -1.05, 9.6, 2.9),
            ('g', -.6, 9.3, 3.0, -.2, 9.3, 3.1), ('b', 2.2, 0, 2.5, .5, -1, 1.9), ('b', 2, .1, 2.55, .3, -.8, 1.9),
            ('g', 3, .2, 2.5, 1.5, 0, 2.4), ('g', 16.8, 12, 3, 16.4, 12.2, 5.35),
            ('g', 16.5, 12, 3.4, 15.75, 12, 4.55), ('b', 19.3, 12, 3.3, 17.9, 11.4, 4.6),
            ('b', -2.6, 15.7, .9, -.6, 14.7, 2.3), ('b', -2.0, 14.6, 1.5, .5, 15.4, 2.5),
            ('g', 12, 5, 3.6, 15.5, 7, 3.9))
    for kind, *p in rows:
        m.beam(TIMBER if kind == 'b' else GREY_WOOD, spot(*p[:3]), spot(*p[3:]), .2, .08)
    m.beam('wood_raw__5d3d2c', spot(3.5, 14.1, 3.55), spot(5.2, 14.0, 3.75), .5)
    slab = [spot(1.5, 9.6, 3.85), spot(1, 10.1, 4.3), spot(.45, 9.6, 4), spot(.7, 9.1, 3.7)]
    for out in ((0, 1, -.3), (0, -1, .3)):
        m.face('plaster_worn__d6d4d2', slab, out)


def hill(m, rnd, grade):
    """The rubble: blocks up to a metre on a creased bed, bricks at its west foot (05)."""
    place = lambda u, v, h: (plan(u, v)[0], grade(*plan(u, v)) + h, plan(u, v)[1])
    heap(m, BED, place, high, (-8.4, 29), (-6.5, 31.9), .96 if m.full else 2.25)
    blocks = 2200 if m.full else 330
    for k in range(round(blocks * 1.45)):
        u, v = -8 + 36.8 * (k * .7548777 % 1), -5.8 + 37.4 * (k * .5698403 % 1)
        h = high(u, v)
        if h < -.25 and rnd.random() < .97 or v > 15.4 and .65 < u < 1.9 or 1.6 < u < 4.6 and 1.9 < v < 3.8:
            continue
        size = .2 + .36 * rnd.random() ** 2.6 if m.full else rnd.uniform(.45, .75)
        if h < .25 or v > 14.8 and u < 1.5 or .3 < u < 4.6 and -3 < v < 3.8:
            size = min(size, .3 - .08 * (u > .3))
        half = (size * rnd.uniform(.9, 1.35), size * rnd.uniform(.5, .8), size * rnd.uniform(.65, 1))
        chunk(m, rnd, rnd.choice(BLOCKS), place(u, v, max(h, 0) + half[1] * .3), half)
    for k in range(2800 if m.full else 0):
        u, v = rnd.uniform(-8, 28.5), rnd.uniform(-5.8, 31.2)
        if k % 4 == 0:
            u, v = rnd.uniform(-7.6, -1.5), rnd.uniform(4, 15.5)
        h = high(u, v)
        if h < -.1 or v > 15.2 and .6 < u < 1.8:
            continue
        if u < 0 and 4 < v < 17 and h < 2.3:
            chunk(m, rnd, rnd.choice(BRICKS), place(u, v, h + .05), (.125, .04, .065), 1.2, .08)
        else:
            shard(m, rnd, rnd.choice(BLOCKS), place(u, v, h), rnd.uniform(.14, .32))
    for k in range(13):
        v0 = -4 + 2.5 * k
        inside = [-6 + .5 * i for i in range(70) if high(-6 + .5 * i, v0 + 1.25) > .75]
        y = grade(*plan(10, v0))
        m.solid(plan(inside[0], v0 + 1.25), plan(inside[-1], v0 + 1.25), 1.25, y - 1, y + 3.6)


def green(m, grade):
    """The ash-leaved maple before the gable and the weeds at the foot of the hill (04, 05)."""
    for u, v, h in ((-2.4, 24.8, 4), (-2.8, 27.2, 3.6), (-1.7, 22.2, 1.5), (-5.5, 25, 2.4), (-8.5, 15.5, 2.6),
                    (-9, 8, 2.8), (3, 32.4, 2.2), (16, 32.6, 2.4), (30, 3, 2.0), (-8, -3, 2.0)):
        bush(m, plan(u, v), h)
    for k in range(26 if m.full else 0):
        u, v = ((-6.6 - .5 * (k % 3), k * 1.0 - 4), (k * 1.3 - 12, -5.6 - .5 * (k % 4)))[k % 2]
        p = plan(u, v)
        sprout(m, ('plain__58763a', 'plain__6b8540', 'plain__4c6b34')[k % 3], p, grade(*p) - .03, .35, .55, 5, k)


def build(m, grade):
    rnd = random.Random(1724)
    cross_wall(m, rnd)
    wing_east(m, rnd)
    annex(m, rnd)
    brick_wall(m, rnd)
    striped_wall(m, rnd)
    timber(m)
    hill(m, rnd, grade)
    green(m, grade)
    keep_clear(m, grade, [plan(*p) for p in ((-6, -5), (28, -5), (28, 17), (25.5, 30), (1, 30), (-.5, 17), (-6, 16))])


SIGHTS = {'mill-irafa': Sight('Млин Ірафа (руїна)', WAY, build, replaces=(WAY,), reach=45)}
