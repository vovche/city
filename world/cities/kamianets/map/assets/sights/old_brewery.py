"""The old brewery on Ruska street 5-7, OpenStreetMap way 274557455: an abandoned works 95 m long, state of 2016-2021.

Four parts stand in one line along the street. Both photographs were measured with cameras found by least squares over the
map; they agree with each other within .3 m. From the left, metres along the front:
  0-30     low range: eaves 5.7 m, steep tiled slope, tall windows between flat strips, four wide chimneys on the ridge;
  30-49.9  the same ridge, eaves raised to 7.6 m: an open loft of dark gaps between posts and brick over a blind wall,
           a ragged hole in the roof at 36-39;
  49.9-71  the tall house: eaves 12.4 m, five windows under them, three below, two great arched windows of 5 m, a barred
           window over a walled-up arch, a pair of small arched windows with hoods over two small square ones, iron plates
           of ties, rubble at the foot, a brick chimney 5.6 m over the roof and two ventilators;
  71-94.6  the malt house: eaves 8.7 m, twelve half-round vents under them, two rows of small wide windows 3.55 m apart,
           old corrugated sheets with paler repairs, a stepped brick gable at the north-east end.
Behind the loft a low wing with a smooth grey roof runs to the river (seen in brewery/01).
The map puts the seam between the last two parts 1.8 m farther to the right than both photographs: they were followed.
guess: all rear walls, both end walls, the shed behind the tall house, the lean-to at the end of the wing, windows
that trees hide (the first two of the low range, two of the loft part, the second arch in part).
"""
import math

from old_brewery_parts import (BARE, BASE, BOARDS, BRICK, DARK, PALE, RUBBLE, SHEETS, SMOOTH, STRIP,  # noqa: I001
                               TILE, TIMBER, WALL, WALL_EAST, WALL_LOW, Range, Wall, anchor, back_wall, ragged,
                               stack, ventilator)
from old_brewery_wings import rear_wings
from sight_kit import DOWN, UP, Frame, Sight, bush, leaves, outline

WAY = 274557455
W0, W1, W2, W3, W4, R7, R6, R5, R4, R3, R2, R1, N2, NOTCH, A, B, C, D, E, F, W0B = outline(WAY)
BEHIND = (A[0] + (F[0] - A[0]) * .29, A[1] + (F[1] - A[1]) * .29)     # the rear end of the first seam
S1, S2, S3 = 30.0, 49.9, 71.0                              # seams along the front
TALL = 12.6                                                # eaves of the tall house; its tiles hang down to 12.35
NEWER = ('roof_slate__928d86', 'roof_slate__8c8780')
LOFT, CAP, STUB = 'wood_planks__231e1a', 'stone_plinth__7b7469', 'plaster_worn__8a8073'
HOLES = (                                                  # (s, d) of the broken roof, traced in brewery/01
    [(6.66, 6.95), (7.43, 6.95), (7.44, 6.16), (7.67, 5.78), (8.14, 5.77), (8.47, 5.27), (8.53, 4.04), (9.02, 4.28),
     (9.01, 3.08), (8.45, 2.78), (8.32, 1.61), (7.71, 1.67), (7.37, 2.2), (7.05, 3.21), (6.66, 3.58), (6.6, 4.24),
     (6.69, 4.49), (6.76, 5.16), (6.64, 6.55)],
    [(6.33, 4.37), (6.5, 3.94), (6.5, 3.2), (6.17, 2.92), (6.17, 3.82)])


def along(s):
    """The point of the street front `s` metres from its left end."""
    pts = (W0, W1, W2, W3, W4)
    for a, b in zip(pts, pts[1:]):
        f = Frame(a, b)
        if s <= f.length or b is W4:
            return f.at(min(s, f.length) - f.length / 2)
        s -= f.length


def local(wall, q):
    """(s, d) of a point of the map in the frame of a front wall."""
    f = wall.f
    x, z = q[0] - f.c[0], q[1] - f.c[1]
    return x * f.d[0] + z * f.d[1] + wall.half, -(x * f.n[0] + z * f.n[1])


def low_range(m, grade):
    """The left part under a hip at its far left end."""
    w = Wall(W0, along(S1), grade)
    middles = [4.0, 9.7, 15.3, 20.9, 27.0]
    w.panel(m, WALL_LOW, 0, w.length, w.foot, 5.7, [(s, 2.4, 1.25, 2.7, 0, 'bars') for s in middles])
    for s in (.35, 6.85, 12.5, 18.1, 24.2, 29.55):
        w.block(m, STRIP, s - .3, s + .3, w.foot, 5.6, -.05, .07)
    for k, (s0, s1, y) in enumerate(((1.5, 6.5, 1.1), (10.6, 12.1, 1.6), (18.5, 23.8, 1.2), (24.6, 29.2, 1.0))):
        ragged(m, w, BARE, s0, s1, y, .025, k)
    corner, end = local(w, W0B), 3.6
    seam = Frame(along(S1), along(S2))
    behind = local(w, seam.at(-seam.length / 2, -30))      # the two fronts meet at two degrees
    right = [(0, w.length), (behind[1], behind[0])]
    rear = [corner, local(w, F), local(w, BEHIND)]
    body = Range(w, 5.7, 9.5, 7.0, [(-.5, -.3), (0, 0), (7, end), (corner[1], corner[0])], right, rear, .43)
    body.front_slope(m, TILE, .45)
    body.rear_slope(m, TILE, .3)
    hip = [w.p(-.3, body.high(-.45) + .09, .45), w.p(end, 9.59, -7), w.p(corner[0] - .3, body.high(corner[1] + .3) + .09,
                                                                         -corner[1] - .3)]
    m.face(TILE, hip, UP)
    m.face(TIMBER, [(x, y - .1, z) for x, y, z in hip], DOWN)
    m.face(TILE, [hip[2], hip[0], *((x, y - .1, z) for x, y, z in (hip[0], hip[2]))],
           (-w.f.d[0], 0, -w.f.d[1]))
    side = Wall(W0B, W0, grade)
    top = body.high(corner[1])
    side.panel(m, WALL_LOW, 0, side.length, side.foot, top, [(s, 1.4, 1.1, 1.5, 0, 'cross') for s in (5, 10.5, 16)])
    side.shape(m, WALL_LOW, [(0, top), (side.length, top), (side.length, 5.7)], 0)
    side.solid(m, top)
    back_wall(m, body, F, W0B, grade, WALL_LOW, [(s, .8, 1.1, 1.3, 0, 'cross') for s in (4, 9, 14, 19)])
    back_wall(m, body, BEHIND, F, grade, WALL_LOW)
    for s in (6.6, 11.8, 19.35, 24.65):
        w.block(m, STUB, s - .5, s + .5, 8.6, 9.93, -7.75, -6.95)
        w.block(m, CAP, s - .55, s + .55, 9.93, 10.05, -7.8, -6.9)
    for s, d in ((11, 4.4), (17.4, 1.7), (24, 5.2)):
        body.patch(m, SMOOTH, s, s + .5, d, d + .9)
    w.solid(m, 5.7)


def loft_front(m, w):
    """Blind wall, over it the open loft between posts, boards and brick."""
    end = w.length
    w.panel(m, WALL_LOW, 0, end, w.foot, 6.2, [
        (2.3, 2.4, 1.05, 1.8, 0, 'bars'), (7.5, 2.3, 1.2, 2.3, 0, PALE), (12.6, 2.4, 1.05, 1.8, 0, 'bars'),
        (17.2, 2.4, 1.05, 1.8, 0, 'bars')])
    w.panel(m, 'brick_old__7f6757', 0, end, 6.2, 7.6, [
        (1.5, 6.22, 2.4, 1.33, 0, 'open'), (4.55, 6.5, .95, .8, 0, 'cross'), (8.45, 6.22, 4.6, 1.33, 0, 'open'),
        (12.6, 6.22, 1.9, 1.33, 0, 'open'), (16.5, 6.22, 3.6, 1.33, 0, 'open')], -.04)
    w.block(m, PALE, -.02, .28, 6.2, 7.58, -.2, .03)
    if m.full:
        for s in (3.0, 3.75, 5.6, 7.4, 9.3, 11.2, 14.1, 16.5):
            w.block(m, TIMBER, s - .09, s + .09, 6.15, 7.6, -.2, .02)
        w.block(m, BOARDS, 7.5, 9.2, 6.25, 6.75, -.16, -.1)
        w.block(m, TIMBER, .28, end - .1, 6.1, 6.24, -.2, .05)
        ragged(m, w, BARE, 4.4, 12, 1.2, .025, 4)
    w.block(m, STRIP, 3.95, 4.35, w.foot, 6.1, -.05, .06)


def loft(m, grade):
    """The second part: its roof is broken through beside the ridge."""
    w = Wall(along(S1), along(S2), grade)
    loft_front(m, w)
    n2, notch, a = (local(w, q) for q in (N2, NOTCH, A))
    end = w.length
    body = Range(w, 7.6, 9.5, 7.0, [(0, 0), (30, 0)], [(0, end), (17.1, n2[0]), (30, n2[0])],
                 [local(w, BEHIND), a, notch, n2, (end, n2[1])], .43)
    body.pierced(m, TILE, .45, HOLES)
    if m.full:
        for s in (7.2, 8.15):                              # rafters under the hole, lost in the dark
            m.beam(LOFT, body.p(s, .3, -.12), body.p(s, 7, -.12), .1, .14)
    m.lid(LOFT, [w.at(.1, -.6), w.at(end - .1, -.6), w.at(end - .9, -13), w.at(.1, -13)], BASE + 6.15)
    body.rear_slope(m, TILE, .3)
    body.side(m, BOARDS, [(0, 0), (7, 0)], -1, 5.0)
    body.side(m, BOARDS, [(0, .02), (7, .02)], 1, 5.0)       # its back is seen through the hole
    back_wall(m, body, NOTCH, A, grade, WALL_LOW, [(s, .8, 1.1, 1.3, 0, 'cross') for s in (3, 7.5, 12)])
    back_wall(m, body, A, BEHIND, grade, WALL_LOW)
    back_wall(m, body, N2, NOTCH, grade, WALL_LOW)
    for s, d in ((1.5, 5.3), (10.4, 5.9), (13.2, 5.4)):
        body.patch(m, SMOOTH if s < 9 else DARK, s, s + (.6 if s < 9 else .25), d, d + .8)
    w.solid(m, 7.6)


def tall_front(m, w):
    """The house of the coppers: great arches on the left, small windows in smooth plaster on the right."""
    end = w.length
    left, right = (2.0, 6.1, 10.05), (13.98, 17.88)
    w.panel(m, WALL, 0, end, w.foot, 7.0, [
        (1.9, -.3, 2.1, 1.86, 1.0, PALE), (1.8, 3.36, 1.15, 1.66, .14, 'bars'), (6.05, 1.05, 2.0, 5.05, 1.0, 'tall'),
        (10.0, 1.05, 2.0, 5.05, 1.0, 'tall'), (15.33, 5.65, 1.2, .88, 0, 'open'), (17.78, 5.65, 1.2, .88, 0, 'open')])
    w.panel(m, WALL, 0, end, 7.0, TALL, [
        *((s, 8.2, 1.5, 1.3, 0, 'lattice') for s in left), *((s, 11.03, 1.5, 1.12, 0, 'lattice') for s in left + right),
        (15.46, 8.2, .9, 1.12, .42, 'cross'), (17.4, 8.2, .9, 1.12, .42, 'cross')])
    w.block(m, WALL, 0, .8, w.foot, TALL - .2, -.05, .07)
    w.block(m, WALL, 3.05, 4.4, .9, TALL - .2, -.05, .05)
    for s0, s1, y in ((12.4, end, 10.1), (14.4, end, 7.68)):
        w.block(m, PALE, s0, s1, y, y + .11, -.05, .07)
    for s in (15.33, 17.78):
        w.frame(m, s, 5.65, 1.2, .88)
    if not m.full:
        return
    for s in (15.46, 17.4):                                # hoods over the small arches
        rim = [(s + r * c, 8.9 + r * q) for r, side in ((.82, 1), (.66, -1))
               for c, q in ((.94, .3), (.7, .68), (0, .9), (-.7, .68), (-.94, .3))[::side]]
        w.shape(m, PALE, rim, .13, .15)
        w.block(m, PALE, s - .6, s + .6, 8.08, 8.2, 0, .1)
    for s in (1.25, 2.55):
        w.block(m, 'wood_raw__8a7f70', s - .1, s + .1, -.3, 1.1, -.17, -.08)
    for k, (s0, s1, y) in enumerate(((3.0, 7.2, .95), (7.2, 8.75, 1.6), (8.75, 14.7, .95))):
        ragged(m, w, RUBBLE, s0, s1, y, .075, k + 1, drop=.14)
    ragged(m, w, BARE, .03, .77, 1.95, .085, 1)
    ragged(m, w, BARE, 1.2, 2.65, 3.3, .02, 2, 2.05, drop=.4)
    for turn, r0, r1 in ((91, 1.12, 1.33), (97, 1.08, 1.4), (103, 1.1, 1.36), (117, 1.1, 1.24), (150, 1.09, 1.3),
                         (155, 1.08, 1.27), (160, 1.09, 1.3)):
        a = math.radians(turn)                             # bricks of the walled-up arch, bare in places
        c, q = math.cos(a), math.sin(a)
        w.shape(m, BRICK, [(1.9 + r * c - e * q, .56 + r * q + e * c) for r, e in (
            (r0, -.035), (r1, -.035), (r1, .035), (r0, .035))], .02)
    for k in range(8):                                     # the toothed jamb of the first great arch
        w.block(m, BRICK, 7.06, 7.06 + (.27, .15)[k % 2], 1.28 + .085 * k, 1.355 + .085 * k, -.05, .02)
    w.block(m, PALE, 4.95, 7.15, .92, 1.05, 0, .12)
    w.block(m, PALE, 8.95, 11.05, .94, 1.05, 0, .1)
    for s, y in ((.6, 10.4), (.75, 2.35), (3.75, 4.0), (12.3, 7.4), (12.25, 10.4)):
        anchor(m, w, s, y)


def tall_house(m, grade):
    w = Wall(along(S2), along(S3), grade)
    tall_front(m, w)
    end, n2, r1, r4, r5 = w.length, *(local(w, q) for q in (N2, R1, R4, R5))
    left, right = [(-1, 0), (0, 0), (17.1, n2[0]), (30, n2[0])], [(0, end), (r5[1], r5[0])]
    rear = [n2, r1, (r1[0] + .06, r4[1]), r4, r5]
    body = Range(w, TALL, 15.5, 8.5, left, right, rear, .3)
    over = Range(w, TALL, 15.5, 8.5, [(d, s - .35) for d, s in left], [(d, s + .35) for d, s in right],
                 [(n2[0] - .35, n2[1]), *rear[1:4], (r5[0] + .35, r5[1])], .3)
    over.front_slope(m, SHEETS, .6, (0, .12, .47, .66, 1))
    over.rear_slope(m, SHEETS, .5)
    body.side(m, WALL, [(0, 0), (n2[1], n2[0])], -1, w.foot)
    body.side(m, WALL, [(0, end), (r5[1], r5[0])], 1, w.foot)
    corner = Frame(R1, R4).at(-Frame(R1, R4).length / 2 + .06, 0)
    back_wall(m, body, R1, N2, grade, WALL, [(2.2, 8, 1.2, 1.3, 0, 'lattice')])
    back_wall(m, body, R4, corner, grade, WALL, [(s, y, 1.2, 1.3, 0, 'lattice') for s in (1.8, 5.6) for y in (6.4, 9.0)])
    back_wall(m, body, corner, R1, grade, WALL)
    back_wall(m, body, R5, R4, grade, WALL, [(s, y, 1.2, 1.3, 0, 'lattice') for s in (2.5, 6, 9.4) for y in (2.4, 5.6, 8.6)])
    for s0, s1, d0, d1, mat in ((2.4, 3.0, 5.3, 6.0, DARK), (1.0, 1.35, 3.0, 3.3, DARK), (18.6, 19.1, 6.3, 7.3, DARK)):
        over.patch(m, mat, s0, s1, d0, d1)
    for s0, d0, d1, count in ((12.4, -.58, 1.24, 8), (12.4, 1.26, 3.03, 8), (13.6, 3.05, 5.05, 2)):
        for k in range(count):                             # later flat sheets in joined rows
            over.patch(m, NEWER[(k * k + count) % 3 % 2], s0 + 1.12 * k, s0 + 1.12 * (k + 1), d0, d1)
    for s in (4.05, 12.05):
        ventilator(m, w.at(s, -8.6), 15.5)
    stack(m, w.at(16.7, -5.8), 13.6, 20.1)
    w.solid(m, TALL)


def malt_house(m, grade):
    """The right part with its vents and small windows."""
    w = Wall(along(S3), W4, grade)
    end = w.length
    windows = [2.55, 6.15, 9.7, 13.25, 16.8, 21.75]
    w.panel(m, WALL_EAST, 0, end, w.foot, 7.4, [(s, y, 1.2, .85, 0, 'cross') for s in windows for y in (2.1, 5.5)])
    vents = [1.23 + 1.7 * k for k in range(11)] + [21.9]
    w.panel(m, 'plaster_worn__a89a80', 0, end, 7.4, 8.65, [(s, 7.78, .86, .44, .43, 'open') for s in vents], .03)
    for s in (0, end - .04):                               # the ends of the band stand out by its 3 cm
        w.block(m, 'plaster_worn__a89a80', s, s + .04, 7.47, 8.65, 0, .028)
    w.block(m, PALE, 0, end, 7.36, 7.46, -.05, .08)
    w.block(m, STRIP, end - .3, end + .02, w.foot, 7.36, -.06, .035)
    w.block(m, STRIP, 19.75, 20.15, w.foot, 7.36, -.06, .03)
    for s in windows:
        for y in (2.1, 5.5):
            w.frame(m, s, y, 1.2, .85, wide=.17)
    if m.full:
        w.block(m, STRIP, .02, end - .32, 3.98, 4.05, -.05, .035)
        for s in vents:
            rim = [(s + r * c, 7.79 + r * q) for r, side in ((.62, 1), (.45, -1))
                   for c, q in ((1, 0), (.87, .5), (.5, .87), (0, 1), (-.5, .87), (-.87, .5), (-1, 0))[::side]]
            w.shape(m, PALE, rim, .07, .06)
        ragged(m, w, RUBBLE, .05, 19.7, .66, .03, 2, drop=.18)
    r7, r6 = local(w, R7), local(w, R6)
    body = Range(w, 8.65, 11.9, 6.25, [(-1, 0), (0, 0), (6, .4), (13, 1.0)], [(0, end), (r7[1], r7[0])],
                 [(1.0, r6[1]), r6, r7], .5)
    body.front_slope(m, SHEETS, .3)
    body.rear_slope(m, SHEETS, .3)
    back_wall(m, body, R7, R6, grade, WALL_EAST, [
        (3 + 3.6 * k, y, 1.2, .85, 0, 'cross') for k in range(6) for y in (2.1, 5.0)])
    for s0, s1, d0, d1 in ((11, 12.1, 4.9, 6.1), (11.3, 12.3, 3.6, 4.8), (14.6, 17.6, 4.8, 6.1), (17.7, 18.7, 4.9, 6.1),
                           (15, 18.2, 3.5, 4.7), (15.6, 17.9, 2.3, 3.4)):
        body.patch(m, SMOOTH, s0, s1, d0, d1)
    body.patch(m, DARK, 18.85, 19.2, 5.2, 5.8)
    stepped_gable(m, body, w, r7, grade)
    w.solid(m, 8.65)


def stepped_gable(m, body, w, rear, grade):
    """The brick parapet at the north-east end: four piers up the slope, bushes grown between them."""
    side = Wall(W4, R7, grade)
    side.solid(m, 8.65)
    side.panel(m, WALL_EAST, 0, side.length, side.foot, 8.65, [
        (s, y, 1.2, .85, 0, 'cross') for s in (3.2, side.length - 3.2) for y in (2.1, 5.5)])
    side.shape(m, WALL_EAST, [(0, 8.65), (side.length, 8.65), (side.length, body.high(rear[1])),
                              (6.25 * side.length / rear[1], 11.9)], 0)
    scale = side.length / rear[1]
    at = lambda d: d * scale
    for d0, d1, top in ((0, 1.0, 10.65), (1.0, 2.7, 10.35), (2.7, 3.7, 12.0), (3.7, 5.2, 11.9), (5.2, 7.3, 13.1),
                        (7.3, 8.8, 11.9), (8.8, 9.8, 12.0), (9.8, 10.9, 10.35), (10.9, rear[1] - .04, 10.4)):
        pier = d1 - d0 <= 1.0 or d0 == 5.2
        foot = min(body.high(d0), body.high(d1)) - .3
        side.block(m, BRICK, at(d0), at(d1), foot, top, -.52 if pier else -.42, .05 if pier else .025)
        if pier and m.full:
            side.block(m, PALE, at(d0) - .05, at(d1) + .05, top, top + .1, -.57, .1)
    side.block(m, PALE, .02, side.length - .02, 8.1, 8.25, -.05, .06)
    if m.full:
        for s, d, r, h in ((w.length - 1.7, .9, .8, .9), (w.length - 1.0, 2.2, .6, .8), (w.length - 2.7, 1.2, .5, .5)):
            leaves(m, w.at(s, -d), BASE + body.high(d) + .02, r, h, 'plain__5f7a3a')


def build(m, grade):
    low_range(m, grade)
    loft(m, grade)
    tall_house(m, grade)
    malt_house(m, grade)
    rear_wings(m, grade, [R1, R4, R3, R2], [F, A, B, C, D, E])
    w = Wall(along(S2), along(S3), grade)
    for s, o, h in ((14.6, 1.3, 3.6), (16.9, 1.5, 3.0), (22.6, 1.6, 4), (-13.8, 1, 1.5), (-20.5, 1, 1.6)):
        bush(m, w.at(s, o), h)


SIGHTS = {'old-brewery': Sight('Старий пивоварний завод на Руській', WAY, build, replaces=(WAY,), reach=45)}
