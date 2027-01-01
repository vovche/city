"""The house Zarvanska street 9 and its neighbour 11 under one mapped outline, OpenStreetMap way 82674995.

The map calls the way a convent with the number 13. The photographs (czartoryski/00-03) tell another thing: the free
end wall is to the north, house 11 is joined on the south and a small gabled house (way 193652270) follows. The camera
of 00 gives a house 13.7 m deep on a front of 17.35 m (the outline: 15.55 m; way 193652270 is 30 m deep), and the front
of 11 ends 31 m from the corner (the outline: 31.55 m). The step in the back of the outline is the joint of the houses.

State of 2016 (00, 02). House 9: seven axes; ochre plaster above, yellow painted blocks below, brown roller shutters,
white surrounds, moulded cornice, balcony with scrolls, a tin roof with a kink over the eaves. Heights and axes were
found by least squares from 00 and 02 together. The northern three axes are a shop with a foot of brown tiles, the others
have a foot of pale rough stone. The slab of the balcony has no brackets (02, 03). End wall: peeled plaster, bricks,
a cement skirt under a tin strip. Left out: paintings, signs, wires.
House 11 (00, 01, 03): a bay with a door, a pilaster down to the pavement, four windows with pediments, an awning.
guess: all rear walls and the south wall, the ground floor of 11 behind the awning, the roof of 11 behind its ridge.
"""
from sight_kit import Sight
from zarvanska_9_parts import (BASE, BROWN, CONCRETE, GLASS, IRON, PIPE, PVC, SHUTTER, TIN, WHITE, Wall, blocks,
                               downpipe, grille, place, ragged, roller, roof, sash, shop_window, surround, sweep)

JOINT, LONG, DEEP, DEEP_11 = 17.35, 31.55, 15.55, 21.9     # house 9 along the street, both houses, depths of 9 and 11
LOW, STRING, EAVES = -2.6, 4.62, 9.3
YELLOW, YELLOW_N = 'plaster_worn__dcc27c', 'plaster_worn__e2c980'
OCHRE, BEIGE, CEMENT = 'plaster_worn__c99d72', 'plaster_worn__c9ae8e', 'plaster_worn__9f9282'
CORNICE, PEACH, GREY = 'plaster_worn__b9a78a', 'plaster_worn__bd8a66', 'plaster_worn__9c948a'
SKIRT, BRICK, BRICK_PALE = 'plaster_worn__7e7c75', 'brick_old__a5674a', 'brick_old__b39a88'
TILES, ROUGH, RAW = 'stone_plinth__a98767', 'stone_rubble__c9b998', 'plaster_worn__8a5a3e'
ROSE, ROSE_LOW, CREAM = 'plaster_worn__c79a84', 'plaster_worn__d98f7f', 'plaster_worn__ddd3c4'
UPPER = ((1.48, 1.12, RAW), (3.78, 1.12, RAW), (6.2, 1.2, RAW), (8.62, 1.3, CEMENT), (10.93, 1.2, None), (13.35, 1.25, None),
         (15.55, 1.15, None))
LINE = [(.66, 9.32), (-.28, 9.86), (-8.03, 12.34), (-16.15, 8.98)]
LINE_11 = [(.62, 8.98), (-.3, 9.42), (-8.03, 11.95), (-22.35, 9.0)]
SCARS = ([(-4.96, 4.98), (-4.65, 5.09), (-3.8, 5.1), (-3.44, 4.9), (-3.88, 4.88), (-4.26, 4.99), (-4.65, 4.98)],
         [(-4.3, 4.92), (-4.54, 4.79), (-4.76, 4.44), (-4.97, 4.36), (-4.83, 4.5), (-4.6, 4.86)],
         [(-5.21, 4.33), (-5.06, 4.3), (-5.2, 3.97), (-5.05, 3.76), (-5.29, 3.95)])   # dark cracks of the end wall
BALCONY = (5.58, 11.76, 1.09, 5.42)                        # from, to, out, floor


def upper_front(m, front):
    """Seven windows under flat arches, the third to fifth over the balcony, the fourth a door."""
    rows = []
    for k, (s, w, raw) in enumerate(UPPER):
        y = 5.46 if k == 3 else 6.16
        rows.append((s, y, w, 8.32 - y, .16, GLASS, .24, raw or OCHRE))
        sash(m, front, s, y, w, 8.32 - y, .16, BROWN if k > 4 else PVC, 2 if k > 2 else 1)
    edges = [0, *((a[0] + b[0]) / 2 for a, b in zip(rows, rows[1:])), JOINT]
    for s0, s1, row in zip(edges, edges[1:], rows):
        front.panel(m, OCHRE, s0, s1, STRING, EAVES, [row], row[7])
    if not m.full:
        return
    for s, w, raw in UPPER[:4]:                            # the raw edge left by the new frames
        y0 = 5.47 if raw == CEMENT else 6.1
        for s0, s1 in ((s - w / 2 - .1, s - w / 2 - .005), (s + w / 2 + .005, s + w / 2 + .08)):
            front.quad(m, raw, s0, s1, y0, 8.12, .02)
    front.shape(m, BEIGE, [(.5, 4.7), (17.3, 4.7), (17.3, 5.62), (14.6, 5.66), (13.2, 5.58), (12.0, 5.62), (11.2, 5.3),
                           (5.6, 5.3), (4.0, 5.55), (2.2, 5.48), (.5, 5.56)], .02, .02)
    for mat, points in (
            (BRICK_PALE, [(4.5, 5.75), (5.5, 5.7), (5.48, 7.35), (5.3, 7.6), (5.05, 7.3), (4.6, 7.28), (4.42, 6.7)]),
            (CEMENT, [(11.62, 5.3), (13.0, 5.35), (13.05, 5.95), (12.68, 6.02), (12.55, 6.35), (11.62, 6.45)]),
            (CEMENT, [(14.1, 6.0), (14.05, 5.8), (14.7, 5.85), (16.9, 5.75), (17.25, 5.95), (17.2, 6.75), (16.8, 6.5),
                      (16.6, 6.08)]),
            (GREY, [(2.6, 5.75), (2.95, 5.7), (3.05, 6.15), (2.75, 6.35), (2.55, 6.1)]),
            (CEMENT, [(7.0, 5.5), (7.75, 5.5), (7.75, 7.6), (7.5, 7.9), (7.35, 6.6), (7.05, 6.3)])):
        front.shape(m, mat, ragged(points), .04, .04)


def lower_front(m, front):
    """The shop with white joints north of the break at 7.3 m; shutters and a wide roller door south of it."""
    inner = lambda s0, s1: ((s0 + s1) / 2, s1 - s0)
    shop, plain = [], []
    for s0, s1 in ((.96, 2.36), (5.47, 6.87)):
        mid, wide = inner(s0, s1)
        shop.append((mid, 1.1, wide, 2.56, 0, GLASS, .42, WHITE))
        surround(m, front, s0 - .2, s1 + .2, .94, 3.88, 0)
        shop_window(m, front, s0, s1, 1.1, 3.66, -.42)
    shop.append((3.9, .3, 1.7, 3.32, 0, GLASS, .5, WHITE))
    shop_door(m, front, 3.05, 4.75)
    for s0, s1 in ((7.95, 9.25), (10.06, 11.33), (15.27, 16.51)):
        mid, wide = inner(s0, s1)
        plain.append((mid, 1.06, wide, 2.44, 0, SHUTTER, .3, WHITE))
        surround(m, front, s0 - .2, s1 + .2, .9, 3.76, .13, head=.26)
        roller(m, front, s0, s1, 1.06, 3.5, -.29)
    plain.append((13.28, .3, 1.7, 3.35, 0, SHUTTER, .1, WHITE))
    surround(m, front, 12.35, 14.21, .3, 3.78, .12, .08, 0, .13)
    roller(m, front, 12.43, 14.13, .3, 3.65, -.09, .3, .2)
    front.panel(m, YELLOW_N, 0, 7.3, LOW, STRING, shop, WHITE)
    front.panel(m, YELLOW, 7.3, JOINT, LOW, STRING, plain, WHITE)
    blocks(m, front, 'plain__efe6cf', .62, 7.27, .63, 4.55, [(.76, 2.56, .94, 3.88, 0), (2.97, 4.83, 0, 3.68, 0),
                                                             (5.27, 7.07, .94, 3.88, 0)], .33, .52)
    blocks(m, front, 'plain__b3954f', 7.33, 17.0, .77, 4.55, [
        (7.75, 9.45, .9, 3.76, .13), (9.86, 11.53, .9, 3.76, .13), (12.35, 14.21, 0, 3.78, .12),
        (15.07, 16.71, .9, 3.76, .13)], .31, .6, .1)
    for s0, s1 in ((.02, 3.0), (4.8, 7.3)):
        front.block(m, TILES, s0, s1, LOW, .57, -.1, .05)
        front.block(m, 'stone_plinth__7c5a40', s0, s1, .57, .63, -.1, .085)
    for s0, s1 in ((7.32, 12.38), (14.18, JOINT)):
        front.block(m, ROUGH, s0, s1, LOW, .77, -.1, .08)
    front.block(m, WHITE, 17.05, JOINT - .02, .77, 4.5, -.1, .05)
    front.block(m, 'stone_plinth__8f8779', 2.98, 4.82, LOW, .36, -.4, .12)


def shop_door(m, front, s0, s1):
    """A brown glazed door of two leaves deep in a white recess, a pane over it, the case of a shutter."""
    o = -.5
    for a, b, c, d in ((s0, s0 + .1, .36, 3.6), (s1 - .1, s1, .36, 3.6), (s0 + .1, s1 - .1, 2.5, 2.62), (3.86, 3.94, .36, 2.5),
                       (s0 + .1, s1 - .1, .36, 1.05), (s0 + .1, 3.86, 1.35, 1.42), (3.94, s1 - .1, 1.35, 1.42)) if m.full else ():
        front.block(m, BROWN, a, b, c, d, o + .015, o + .09)
    if m.full:
        front.block(m, 'metal_painted__b08a3c', 3.98, 4.01, 1.15, 1.6, o + .09, o + .14)
    front.block(m, SHUTTER, s0 - .08, s1 + .08, 3.38, 3.68, -.05, .24)


def end_wall(m, north):
    """The blank north wall: bricks where the plaster fell, grey under the roof, a cement skirt under a tin strip."""
    at = lambda points: [(DEEP + o, y) for o, y in points]
    ridge = [(o, y - .07) for o, y in ((0, 9.7), (-.28, 9.86), (-8.03, 12.34), (-DEEP, 9.23))]
    north.shape(m, PEACH, at([(-DEEP, LOW), (0, LOW), *ridge]), 0)
    north.shape(m, GREY, at([(-1.0, 8.6), (-.05, 8.6), (-.05, 9.55), (-.29, 9.7), (-8.03, 12.2), (-10.4, 11.2), (-9.9, 10.1),
                             (-9.2, 9.35), (-8.6, 9.0), (-7.7, 8.95),
                             (-6.1, 9.1), (-4.6, 8.9), (-3.1, 8.95)]), .02, .02)
    for mat, points in (
            (BRICK, [(-8.9, 9.95), (-8.0, 9.35), (-6.5, 9.7), (-6.2, 10.1), (-6.3, 10.55), (-7.5, 10.65), (-8.6, 10.4)]),
            (BRICK, [(-5.66, 6.73), (-4.2, 6.82), (-3.3, 6.82), (-2.2, 7.18), (-1.75, 6.85), (-1.09, 6.79), (-1.0, 7.35),
                     (-1.02, 7.78), (-1.63, 7.66), (-2.23, 7.79), (-2.65, 8.24), (-2.99, 8.39), (-3.46, 8.34), (-4.29, 8.06),
                     (-4.27, 7.47), (-4.92, 7.29), (-5.44, 7.19)]),
            (CEMENT, [(-5.77, 6.52), (-5.44, 6.07), (-4.98, 5.82), (-4.5, 5.91), (-4.03, 6.04), (-3.48, 6.38), (-2.7, 6.86),
                      (-3.3, 7.0), (-4.2, 7.0), (-5.5, 6.9)]),
            (CEMENT, [(-1.95, 6.98), (-1.84, 6.61), (-1.52, 6.52), (-1.13, 6.59), (-1.05, 6.95)]),
            (BRICK_PALE, [(-13.0, 6.3), (-13.7, 5.8), (-12.2, 5.85), (-11.0, 6.4), (-10.45, 6.95), (-10.4, 7.5), (-10.8, 8.1),
                          (-11.6, 7.8),
                          (-11.7, 7.0), (-12.6, 6.9)]),
            (BRICK, [(-14.5, 6.95), (-14.5, 5.7), (-14.2, 5.3), (-13.75, 5.75), (-13.9, 6.35)]),
            (CEMENT, [(-2.0, 4.27), (-1.92, 4.38), (-1.1, 4.45), (-1.1, 4.24), (-1.87, 4.18)])) if m.full else ():
        north.shape(m, mat, ragged(at(points)), .06 if mat == BRICK else .04, .04)
    for points in SCARS if m.full else ():
        north.shape(m, RAW, at(points), .02, .02)
    if not m.full:
        north.shape(m, BRICK, at([(-5.66, 6.73), (-1.09, 6.79), (-1.02, 7.78), (-2.23, 7.79), (-3.2, 8.37), (-4.29, 8.06),
                                  (-4.27, 7.47), (-5.44, 7.19)]), .05)
        north.shape(m, CEMENT, at([(-5.77, 6.52), (-4.98, 5.82), (-4.03, 6.04), (-2.9, 6.85), (-5.6, 6.85)]), .03)
        north.shape(m, BRICK_PALE, at([(-13.7, 5.8), (-12.2, 5.85), (-10.4, 7.5), (-10.8, 8.1)]), .05)
        north.shape(m, BRICK, at([(-8.9, 9.95), (-8.0, 9.35), (-6.2, 10.1), (-7.5, 10.65)]), .05)
    north.block(m, SKIRT, -.04, DEEP - .72, LOW, 2.8, -.1, .12)
    north.block(m, 'stone_rubble__8d877a', -.08, DEEP - .76, LOW, .22, -.1, .3)
    m.face(TIN, [north.p(-.05, 2.79, .27), north.p(DEEP - .3, 2.79, .27), north.p(DEEP - .3, 2.96, -.01),
                 north.p(-.05, 2.96, -.01)], (0, 1, 0))
    m.face(TIN, [north.p(-.05, 2.78, .27), north.p(DEEP - .3, 2.78, .27), north.p(DEEP - .3, 2.8, -.01),
                 north.p(-.05, 2.8, -.01)], (0, -1, 0))
    if m.full:
        north.block(m, SHUTTER, DEEP - 8.3, DEEP - 8.05, 11.2, 11.6, -.1, .05)


def corners(m, front, north):
    """Grey pilasters at both ends of the end wall, the white pier of the shop, string course and cornices."""
    north.block(m, GREY, DEEP - .95, DEEP + .04, 4.6, 8.5, -.1, .06)
    front.block(m, GREY, -.05, .45, 4.6, 8.5, -.1, .06)
    north.block(m, GREY, -.06, .95, 2.9, 8.3, -.1, .06)
    north.block(m, WHITE, DEEP - .72, DEEP + .05, .6, 4.7, -.1, .07)
    front.block(m, WHITE, -.05, .6, .63, 4.7, -.1, .07)
    north.block(m, TILES, DEEP - .7, DEEP + .07, LOW, .6, -.1, .09)
    walk = [((0, -.95), (-1, 0)), ((0, 0), (-1, 1)), ((JOINT, 0), (0, 1))]
    sweep(m, CORNICE, walk, [(0, 8.5), (.07, 8.53), (.07, 8.62), (.13, 8.66), (.13, 8.78), (.26, 8.93), (.28, 9.02),
                             (.44, 9.13), (.5, 9.13),
                             (.52, 9.29), (0, 9.3)])
    sweep(m, WHITE, [((0, -.72), (-1, 0)), *walk[1:]], [(0, 4.52), (.09, 4.56), (.09, 4.66), (.15, 4.7), (.15, 4.78), (0, 4.83)])
    back = [((JOINT, -DEEP), (0, -1)), ((0, -DEEP), (-1, -1)), ((0, 1.0 - DEEP), (-1, 0))]
    sweep(m, CORNICE, back, [(0, 8.2), (.1, 8.25), (.1, 8.4), (.32, 8.65), (.34, 8.88), (0, 8.9)])


def balcony(m, front):
    """The long slab, thinner towards the street, and its railing of scrolls."""
    s0, s1, out, floor = BALCONY
    for a, b, c, d in (((s0, 0), (s0, out), -1, 0), ((s1, out), (s1, 0), 1, 0)):
        w = Wall(a, b)
        near, far = (0, out) if c < 0 else (out, 0)
        w.shape(m, CONCRETE, [(near, floor), (far, floor), (far, floor - .3), (near, floor - .16)], 0)
    front.quad(m, CONCRETE, s0, s1, floor - .16, floor, out)
    m.face('floor_stone_plinth__93887a', [front.p(s, floor, o) for s, o in ((s0, 0), (s1, 0), (s1, out), (s0, out))], (0, 1, 0))
    m.face('plaster_worn__a5794f', [front.p(s0, floor - .3), front.p(s1, floor - .3), front.p(s1, floor - .16, out),
                                    front.p(s0, floor - .16, out)], (0, -1, 0))
    i = .05
    for a, b in (((s0 + i, 0), (s0 + i, out - i)), ((s0 + i, out - i), (s1 - i, out - i)), ((s1 - i, out - i), (s1 - i, 0))):
        grille(m, Wall(a, b), floor + .02, floor + 1.07)
    for s in (s0 + i, (s0 + s1) / 2, s1 - i):
        front.block(m, IRON, s - .02, s + .02, floor - .02, floor + 1.14, out - i - .02, out - i + .02)


def rear_walls(m):
    """Walls towards the yards: guess."""
    back = Wall((JOINT, -DEEP), (0, -DEEP))
    rows = [(s, y, 1.1, h, 0, GLASS, .2, None) for s in (2.4, 6.4, 10.6, 14.8) for y, h in ((1.3, 1.7), (5.9, 2.0))]
    back.panel(m, PEACH, 0, JOINT, LOW, 9.05, rows)
    far = Wall((LONG, -DEEP_11), (JOINT, -DEEP_11))
    more = [(s, y, 1.1, h, 0, GLASS, .2, None) for s in (2.6, 7.1, 11.6) for y, h in ((1.3, 1.7), (5.6, 2.0))]
    far.panel(m, ROSE, 0, far.length, LOW, 9.0, more)
    for wall, holes in ((back, rows), (far, more)):
        for s, y, w, h, *_ in holes:
            sash(m, wall, s, y, w, h, 0, PVC, 2, .2)
    under = [(o, y - .07) for o, y in LINE_11]
    south = Wall((LONG, 0), (LONG, -DEEP_11))
    south.shape(m, ROSE, [(0, LOW), (DEEP_11, LOW), (DEEP_11, 9.02), (-under[2][0], under[2][1]), (.3, 9.35), (0, 9.2)], 0)
    north = Wall((JOINT, -DEEP_11), (JOINT, 0))
    north.shape(m, ROSE, [(0, LOW), (DEEP_11, LOW), (DEEP_11, 9.2), (DEEP_11 - .3, 9.35), (DEEP_11 - 8.03, 11.88), (0, 9.02)], 0)
    joint = Wall((JOINT, 0), (JOINT, -DEEP))
    joint.shape(m, GREY, [(0, LOW), (DEEP, LOW), (DEEP, 9.16), (8.03, 12.27), (.28, 9.79), (0, 9.63)], 0)


def neighbour(m, front):
    """House 11: rose plaster, cream trims, a bay with a door, four windows under pediments, an awning."""
    axes = [19.75, 22.85, 25.0, 27.15, 29.3]
    upper = [(s, 5.0, 1.0, 1.95, 0, GLASS, .2, None) for s in axes]
    lower = [(19.75, .5, 1.1, 2.5, 0, BROWN, .25, None), *((s, 1.1, 1.15, 1.9, 0, GLASS, .25, None) for s in axes[1:])]
    front.panel(m, ROSE_LOW, JOINT, 21.3, LOW, 4.1, lower[:1])
    front.panel(m, 'plaster_worn__dcc39a', 21.3, LONG, LOW, 4.1, lower[1:])
    front.panel(m, ROSE, JOINT, LONG, 4.1, 9.1, upper)
    for s in axes:
        w = .5
        sash(m, front, s, 5.0, 1.0, 1.95, 0, PVC, 2, .2)
        front.shape(m, CREAM, [(s - .9, 7.18), (s + .9, 7.18), (s + .9, 7.28), (s, 7.68), (s - .9, 7.28)], .1, .12)
        for s0, s1, y0, y1, o in ((s - w - .2, s - w, 4.95, 7.18, .05), (s + w, s + w + .2, 4.95, 7.18, .05),
                                  (s - w, s + w, 6.95, 7.18, .05), (s - .8, s + .8, 4.83, 4.95, .12),
                                  (s - .7, s - .55, 4.35, 4.83, .05), (s + .55, s + .7, 4.35, 4.83, .05)) if m.full else ():
            front.block(m, CREAM, s0, s1, y0, y1, -.02, o)
        if m.full:
            front.shape(m, ROSE, [(s - .55, 7.29), (s + .55, 7.29), (s, 7.54)], .12, .01)
    for s in axes[1:]:
        surround(m, front, s - .72, s + .72, .95, 3.2, 0, .145, .15, .2)
    for s0, s1 in ((17.4, 17.85), (21.25, 21.7), (31.1, LONG + .03)):
        front.block(m, CREAM, s0, s1, 4.25, 8.05, -.1, .07)
    front.block(m, CREAM, 21.25, 21.7, LOW, 3.99, -.1, .09)
    end = [((JOINT, 0), (0, 1)), ((LONG, 0), (1, 1)), ((LONG, -.6), (1, 0))]
    sweep(m, CREAM, end, [(0, 7.95), (.06, 7.98), (.06, 8.1), (.02, 8.14), (.02, 8.35), (.12, 8.4), (.16, 8.52), (.36, 8.74),
                          (.46, 8.76),
                          (.48, 8.95), (0, 8.96)])
    sweep(m, CREAM, end, [(0, 4.0), (.08, 4.04), (.12, 4.18), (0, 4.24)])
    for y1, out in ((.34, .95), (.5, .6)):
        front.block(m, 'stone_plinth__9a8f82', 19.0, 20.5, LOW + 1, y1, -.1, out)
    front.block(m, ROUGH, 21.72, LONG + .05, LOW, .5, -.1, .06)
    awning(m, front)


def awning(m, front):
    """Cloth on a frame over the tables of house 11, kept short of the carriageway."""
    s0, s1, high, low, out = 21.8, 31.4, 3.85, 3.2, 1.2
    cloth = 'plain__cbbf9c'
    for lift, way in ((0, 1), (-.03, -1)):
        m.face(cloth, [front.p(s0, high + lift, .06), front.p(s1, high + lift, .06), front.p(s1, low + lift, out),
                       front.p(s0, low + lift, out)], (0, way, 0))
    front.block(m, cloth, s0, s1, low - .24, low - .005, out - .02, out)
    for s in (s0 + .05, (s0 + s1) / 2, s1 - .05) if m.full else ():
        m.beam(IRON, front.p(s, 2.75, .02), front.p(s, low - .06, out - .05), .035)


def roofs(m):
    """Tin roofs of both houses, the fire wall at the joint, pipes, a flue and an aerial."""
    roof(m, TIN, -.12, JOINT + .03, LINE)
    roof(m, 'roof_tin__625d5a', JOINT - .03, LONG + .2, LINE_11)
    fire = Wall((JOINT + .22, 0), (JOINT + .22, -DEEP))
    fire.shape(m, CEMENT, [(.4, 9.3), (4.2, 10.4), (4.2, 11.62), (1.4, 10.72), (.7, 10.4), (.4, 10.1)], 0, .4)
    if not m.full:
        return
    for s0, y, foot in ((-.2, 9.1, .25), (JOINT - .12, 8.95, .45)):
        front_pipe = [(s0 + .25, y + .1, .62), (s0 + .25, y - .3, .6), (s0 + .3, y - .75, .16), (s0 + .3, foot, .16)]
        downpipe(m, front_pipe)
    downpipe(m, [(-.2, 8.85, -15.9), (-.2, 8.0, -15.75), (-.2, -.6, -15.75)])
    for y in (1.8, 3.6, 5.6, 7.4):
        Wall((0, 0), (JOINT, 0)).block(m, PIPE, .02, .18, y, y + .05, .0, .24)
    top = lambda s, o, y0, y1, w, mat: Wall((s, o), (s + 1, o)).block(m, mat, -w, w, y0, y1, -w, w)
    top(24.5, -4.5, 10.5, 12.3, .16, 'metal_painted__c9c9c4')
    top(10.2, -6.6, 11.6, 14.2, .02, IRON)
    for y, w in ((13.5, .5), (13.8, .4), (14.1, .3)):
        Wall((10.2, -6.6), (11.2, -6.6)).block(m, IRON, -w, w, y, y + .02, -.01, .01)


def build(m, grade):
    front, north = Wall((0, 0), (LONG, 0)), Wall((0, -DEEP), (0, 0))
    lower_front(m, front)
    upper_front(m, front)
    end_wall(m, north)
    corners(m, front, north)
    balcony(m, front)
    rear_walls(m)
    neighbour(m, front)
    roofs(m)
    ring = [(.3, -.3), (LONG - .3, -.3), (LONG - .3, .3 - DEEP_11), (JOINT + .3, .3 - DEEP_11), (JOINT + .3, .3 - DEEP),
            (.3, .3 - DEEP)]
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.solid(place(*a), place(*b), .3, BASE + LOW, BASE + 9)


SIGHTS = {'zarvanska-9': Sight('Будинок на Зарванській, 9', 82674995, build, replaces=(82674995,))}
