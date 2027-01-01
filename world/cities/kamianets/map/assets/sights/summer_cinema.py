"""The ruined summer cinema in the old park: projection house, stage and a dry basin near by (May 2015,
c12-cinema/00-03).

The projection house is OpenStreetMap way 800123080, the stage way 800123376; they face each other over 34 m, and 02
shows the grey sheets of the stage through the hall of this house. Sizes were found by least squares from 02 and 03
together (40 points, mean error 1-2 pixels), the mapped front of 14.3 m gave the scale: lintel of the portico to the
tip of the gable 4.6 m, piers 0.49 m, moulded frame 5.9 m wide, wings 2.7 m wide and lower by 0.7 m, four small
ports of the projectors in the rear gable, two steel posts of the old power line on the eastern wall. No roof is
left; a slab covers the hall.
The ground falls to the stage by pads.json, which also levels the place of the basin.
guess: the western side, the rooms beside the hall, the steps, how much of the slab is whole. Heaps of
building gravel are left out. The graffiti: summer_cinema_letters.py. Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

from sight_kit import DOWN, Sight, bush, flight, keep_clear, lathe, sprout, walls
from summer_cinema_basin import basin
from summer_cinema_front import portal, wings
from summer_cinema_kit import (BLOCKS, GREEN, REVEAL, RUDDY, SOOT, TAN, TAR, WHITE, Side, box_gap, chance, coping,
                               fallen, mantle, masonry, strands, thicket, wall)
from summer_cinema_letters import basin_tags, front_tags, hall_tags, rear_tags, stage_tags
from summer_cinema_stage import stage

WAY, STAGE = 800123080, 800123376
ZERO, FLOOR, LOW = 89.65, -2.65, -5.2                 # lintel of the portico; floor and foot below it
HALF, DEPTH, THICK = 7.17, 6.21, .45
MATS = (WHITE, SOOT, TAR, REVEAL)
BREACH = [(-6.62, -2.46, -2.3), (-6.4, -2.47, -1.75), (-6.2, -2.48, -1.45), (-6.12, -3.45, -1.33),
          (-6.05, -3.45, -1.25), (-5.8, -3.45, -.6), (-5.5, -3.45, -.5),
          (-5.2, -3.45, -1.0), (-4.95, -3.3, -1.6), (-4.8, -3.0, -2.45)]
eaves = lambda s: 3.93 - 1.14 * abs(s - .1) / HALF     # the flat rear gable


def front(m, f):
    top = [(-HALF, 2.46), (-4.5, 2.46), (-4.5, 3.0), (-3.14, 3.1), (0, 4.6), (3.14, 3.1), (4.05, 3.08), (4.3, 2.85),
           (4.45, 2.9),
           (4.45, 2.46), (HALF, 2.46)]
    gaps = [box_gap(a, b, FLOOR, 0) for a, b in ((-2.6, -1.2), (-.71, .71), (1.2, 2.6))]
    wall(m, f, MATS, LOW, top, [*gaps, BREACH], deep=THICK)
    dark = [(-6.8, LOW), (-4.6, LOW), (-4.6, FLOOR - .02), (-6.8, FLOOR - .02)]
    f.shape(m, 'stone_rubble__6f675a', dark, -THICK - .03)
    f.shape(m, 'plain__24221e', [(-6.75, FLOOR), (-4.6, FLOOR), (-4.6, -.35), (-6.75, -.35)], -THICK - .04)
    for a, b in ((-HALF, -2.6), (2.6, HALF), (-1.33, -.81), (.81, 1.33)):
        f.solid(m, a, b, LOW, 3)
    crown = [(-1.85, 2.35), (-.75, 2.96), (.14, 3.05), (.78, 2.72), (1.41, 2.74), (1.94, 2.36), (2.04, 2.9),
             (1.8, 3.74), (0, 4.6), (-1.85, 3.72)]
    right = [(1.75, 2.75), (2.32, 2.2), (2.92, 1.8), (4.12, 1.82), (4.42, 2.4), (4.36, 2.78), (4.05, 3.06), (3.14, 3.1),
             (1.6, 3.84)]
    left = [(-3.6, 1.7), (-2.5, 1.75), (-1.65, 2.5), (-1.65, 3.81), (-3.14, 3.1), (-3.9, 3.04)]
    for k, (ring, clear) in enumerate(((right, 2.12), (left, -1.93))):
        fallen(m, f, 'plaster_worn__958a77', ring, bare=(crown,))
        masonry(m, f, [(max(s, clear) if k == 0 else min(s, clear), y) for s, y in ring], 3 + k)
    fallen(m, f, TAN, crown, .022, bare=(right, left))
    coping(m, f, [(-4.4, 3.02), (-3.14, 3.12), (0, 4.62), (3.14, 3.12), (4.0, 3.1)], 5)
    for ring, mat in (([(3.64, 1.31), (3.94, 1.35), (4.0, 1.08), (3.76, .77), (3.6, 1.0)], TAN),
                      ([(5.6, 1.36), (7.1, 1.36), (7.12, -.2), (6.6, .35), (6.3, .85)], RUDDY),
                      ([(3.08, -1.3), (3.35, -1.37), (3.26, -1.8), (3.04, -1.8)], TAN),
                      ([(-7.12, 1.34), (-6.47, 1.3), (-6.45, .75), (-6.7, .3), (-7.1, .1)], RUDDY),
                      ([(-6.44, -2.68), (-6.3, -2.64), (-6.29, -3.14), (-6.37, -3.16), (-6.4, -2.95)], TAN),
                      ([(-3.95, -1.57), (-3.58, -1.81), (-3.5, -2.2), (-3.2, -2.3), (-3.2, -2.9), (-3.8, -2.8)], TAN)):
        fallen(m, f, mat, ring, .06 if ring[0][1] < -2 and ring[0][0] < -6 else 0)
    if m.full:
        breach_blocks(m, f)


def breach_blocks(m, f):
    """Broken courses of blocks along the edge of the hole in the western wing."""
    for k, (s, y) in enumerate(((-6.15, -2.62), (-6.13, -2.84), (-6.12, -3.06), (-6.5, -2.1), (-6.42, -1.9), (-6.3,
                                                                                                            -1.66),
                                                                                                            (-6.1,
                                                                                                             -1.4),
                                (-5.95, -1.0), (-5.1, -1.1), (-4.95, -1.75), (-4.85, -2.2), (-4.85, -2.6), (-6.1,
                                                                                                            -3.3))):
        w = .1 + .07 * chance(k, 4)
        f.block(m, ('plaster_worn__bbb09b', 'plaster_worn__aca18c')[k % 2], s - w, s + w, y - .08, y + .1, -.4, -.04)


def rear(m, r):
    """The side towards the stage; `r` runs from the eastern corner to the western one."""
    top = [(-HALF, eaves(HALF)), (-.1, eaves(.1)), (HALF, eaves(-HALF))]
    gaps = [box_gap(a, b, FLOOR, 0) for a, b in ((-2.7, -1.25), (-.72, .72), (1.25, 2.7))]
    gaps += [box_gap(a, b, FLOOR, -.62) for a, b in ((-5.85, -4.4), (4.4, 5.85))]
    ports = [(.11, 1.49, .2, .3), (.64, 1.68, .34, .36), (1.65, 1.52, .15, .24), (2.12, 1.66, .34, .36)]
    gaps += [box_gap(s - w / 2, s + w / 2, y - h / 2, y + h / 2) for s, y, w, h in ports] if m.full else []
    wall(m, r, MATS, LOW, top, gaps, deep=.41)
    for a, b in ((-HALF, -5.93), (-4.32, -2.7), (-1.33, -.81), (.81, 1.33), (2.7, 4.32), (5.93, HALF)):
        r.solid(m, a, b, LOW, 2.5)
    r.block(m, WHITE, -3.12, 3.12, .27, .34, .002, .1)
    for s in (-3.06, 3.06):
        r.block(m, WHITE, s - .05, s + .05, FLOOR - .3, .27, .002, .05)
    for s, y, w, h in ports:
        r.block(m, 'plain__24221e', s - w / 2, s + w / 2, y - h / 2, y + h / 2,
                *((-.2, -.14) if m.full else (-.02, .02)))
    coping(m, r, [(-HALF - .1, eaves(HALF) + .02), (-.1, 3.95), (HALF + .1, eaves(HALF) + .02)], 9, -.45, .1, 1)
    flip = lambda ring: [(-s, y) for s, y in ring]
    big = [(6.33, 2.19), (6.14, 2.44), (5.11, 2.7), (4.76, 2.55), (4.23, 2.74), (3.86, 2.98), (3.48, 2.85), (3.09,
                                                                                                             3.05),
           (2.28, 3.0), (1.42, 3.21), (.51, 3.25), (.15, 3.48), (-.7, 3.28), (-1.6, 3.27), (-1.71, 2.61), (-2.1, 2.11),
           (.41, 2.07),
           (.53, 1.75), (1.87, 1.43), (2.39, 1.58), (3.28, 1.3), (4.57, 1.02), (5.04, 1.21), (5.14, 1.9), (5.69, 2.22)]
    fallen(m, r, TAN, flip(big))
    for k, ring in enumerate(([(4.3, 2.1), (4.2, 2.7), (3.0, 2.95), (3.0, 2.3)], [(1.6, 2.5), (1.5, 3.15), (2.7, 3.0),
                                                                                  (2.7, 2.5)],
                              [(1.0, 2.1), (1.0, 2.45), (-1.7, 2.5), (-1.95, 2.12)])):
        masonry(m, r, flip(ring), 11 + k)
    for ring, mat in (([(6.31, 1.65), (6.13, 1.97), (5.68, 2.01), (5.56, 1.81), (5.67, 1.23), (6.07, 1.11)], TAN),
                      ([(-2.39, 2.6), (-2.7, 3.46), (-5.6, 3.0), (-6.3, 1.1), (-5.54, .08), (-4.61, .36), (-3.74,
                                                                                                               1.0),
                        (-3.29, .68), (-2.48, 1.39)], TAN),
                      ([(3.93, -.2), (3.47, -.03), (3.13, -.11), (3.18, -.47), (3.56, -.5)], TAN),
                      ([(-3.35, -.4), (-4.15, -.5), (-4.2, -1.3), (-4.0, -1.9), (-3.5, -1.5)], TAN),
                      ([(4.15, -.57), (3.83, -.94), (3.2, -1.13), (3.46, -1.4), (3.95, -1.26)], GREEN),
                      ([(-.95, -1.3), (-.78, -1.2), (-.78, -2.5), (-1.1, -2.6)], TAN)):
        fallen(m, r, mat, flip(ring))
    rim = lambda s: eaves(-s) + .4              # creeper over the western slope, shoots at the eastern corner
    mantle(m, r, 3.5, 5.5, lambda s: rim(s) - .75 - .55 * (s - 3.5), rim, 16, thick=.3, leaves=50)
    mantle(m, r, 5.35, HALF + .1, lambda s: -.35 if s < 5.95 else -2.5, rim, 17, thick=.42, leaves=46, size=.17)
    mantle(m, r, -HALF - .1, -6.55, 1.3, lambda s: eaves(-s) - .02, 18, thick=.24, leaves=60, over=0)
    strands(m, r, -HALF, -6.4, -2.4, 2.4, .02, 110, 19)
    if m.full:
        m.beam('wood_raw__6b5545', r.p(-1.11, 1.23, .06), r.p(-.86, .05, .1), .09, .06)
        bare_edges(m, r)


def bare_edges(m, r):
    """Blocks laid bare on the edges of the piers and the wall, course over course; one of them is painted blue."""
    for n, s in enumerate((-1.25, .72, 2.7)):
        for k in range(11):
            if k in ((5, 6, 7, 8), (4, 5, 6, 7), ())[n]:       # plaster with graffiti
                continue
            y, proud = FLOOR + .05 + .2 * k, .01 + .05 * chance(n, k, 1)
            mat = 'plain__3a8287' if (n, k) == (2, 5) else BLOCKS[int(3 * chance(n, k))]
            r.block(m, mat, s - proud, s + .05, y + .006, y + .194, -.38,
                    -.03 - .06 * chance(n, k, 2))


def sides(m, f):
    """East with its window and the creeper of 03, west as a plainer guess."""
    a, b, c, d = (f.at(s, o) for s, o in ((HALF, 0), (HALF, -DEPTH), (-HALF, -DEPTH), (-HALF, 0)))
    east, west, h = Side(a, b, ZERO), Side(c, d, ZERO), DEPTH / 2
    line = [(-h + THICK, 2.46), (-h + 1.7, 2.46), (-h + 1.7, 2.75), (h - .41, 2.79)]
    wall(m, east, MATS, LOW, line, [box_gap(-h + 1.25, -h + 2.0, .55, 1.25)], deep=.4)
    flip = [(-s, y) for s, y in reversed(line)]
    wall(m, west, MATS, LOW, flip, [box_gap(h - 3.6, h - 2.8, .55, 1.25)], deep=.4)
    for side in (east, west):
        side.solid(m, -h, h, LOW, 2.4)
    east.block(m, 'plain__24221e', -h + 1.25, -h + 2.0, .55, 1.25, -.3, -.27)
    fallen(m, east, RUDDY, [(-h + .1, 1.42), (-h + 1.2, 1.44), (-h + 1.15, .5), (-h + 1.5, .1), (-h + 1.2, -.6),
                            (-h + .4, -.35)])
    fallen(m, east, GREEN, [(-h + .12, .5), (-h + .9, .62), (-h + 1.05, .1), (-h + .25, -.25)], .03)
    fallen(m, west, TAN, [(.4, 1.6), (1.6, 1.2), (1.9, -.3), (.9, -.9), (-.3, .2)])
    if m.full:                                             # a broken slab of the cornice on the south-eastern corner
        m.beam('plaster_worn__c9c6bc', east.p(-h + .35, 2.78, -.3), east.p(-h + 1.7, 2.62, -.25), .5, .3)
    mantle(m, east, -h + 1.35, h - .15, lambda s: -1.5 + .7 * math.sin(2.3 * s),
           lambda s: 3.0 + .35 * math.sin(s + .6), 13,
           thick=.36, leaves=52, size=.19)
    strands(m, east, -h + 1.2, h, -2.6, -.4, .03, 170, 14)
    mantle(m, west, -h + .15, h - 1.4, lambda s: -1.6 + .9 * math.sin(1.9 * s), 2.85, 15, thick=.4, leaves=22, size=.21)


def inside(m, f, grade):
    """The hall under its slab, a room on either side, all open from the park; no roof over the upper storey."""
    o0, o1, w = -THICK, -DEPTH + .41, HALF - .4
    ring = lambda a, b: [f.at(s, o) for s, o in ((a, o0), (b, o0), (b, o1), (a, o1))]
    m.lid('floor_stone_plinth__66625a', ring(-w, w), ZERO + FLOOR)
    f.shape(m, SOOT, [(-w, .3), (w, .3), (w, .5), (-w, .5)], o0 - .002)
    m.lid('plaster_worn__4e4b44', ring(-w, w), ZERO + .3, DOWN)
    m.lid('plaster_worn__6f6d5f', ring(-w, w), ZERO + .5)
    for s in (-3.15, 3.15):
        run = Side(f.at(s, o0), f.at(s, o1), ZERO)
        half = run.length / 2
        wall(m, run, (SOOT, SOOT, SOOT, SOOT), FLOOR, [(-half, .3), (half, .3)], o=.1, deep=.2)
        run.solid(m, -half, half, FLOOR, .3, o=0)
    for s, half in ((0, 2.7), (-5.12, 1.6), (5.12, 1.6)):
        end = o0 if s else 0
        m.deck(half, (*f.at(s, end), ZERO + FLOOR), (*f.at(s, -DEPTH), ZERO + FLOOR))
    stone = 'stone_plinth__97938a'
    for a, b, half in (((0, 1.1), (0, 0), 1.5), ((0, -DEPTH - .8), (0, -DEPTH), 1.5), ((-5.12, -DEPTH - 1.9), (-5.12,
                                                                                                               -DEPTH),
                                                                                                               .8)):
        a, b = f.at(*a), f.at(*b)
        flight(m, stone, a, b, half, min(grade(*a), ZERO + FLOOR - .15), ZERO + FLOOR, grade=grade)
    if m.full:
        for k in range(9):                                 # plants on the bare slab
            c = f.at(-6.2 + 12.4 * chance(k, 61), -1.2 - 3.8 * chance(k, 62))
            sprout(m, 'plain__5d7f3a', c, ZERO + .48, .35, .5 + .5 * chance(k, 63), 6, k)
        for k in range(16):
            c, a = f.at(-6.2 + 3 * chance(k, 64), -1.0 - 2.0 * chance(k, 65)), 6 * chance(k, 66)
            m.box('plaster_worn__aca18c', c, (math.cos(a), math.sin(a)), .17, .1, ZERO + FLOOR - .02,
                  ZERO + FLOOR + .16)


def posts(m, f):
    """Two leaning posts of the power line with cross bars and white insulators."""
    iron, foot, head = 'metal_painted__2b2a2e', (-4.5, 2.6), (-3.8, 5.25)
    for shift in (0, -.64):
        m.beam(iron, f.p(6.95, foot[1], foot[0] + shift), f.p(6.95, head[1], head[0] + shift), .058 if m.full else .12)
    for y in (5.17, 4.62) if m.full else ():
        o = foot[0] + (head[0] - foot[0]) * (y - foot[1]) / (head[1] - foot[1])
        m.beam(iron, f.p(6.88, y, o + .25), f.p(6.88, y, o - .9), .05)
        for shift in (.2, -.12, -.52, -.84):
            c = f.at(6.88, o + shift)
            lathe(m, 'plain__c9cbc9', c, ZERO + y + .03, [(.02, 0), (.05, .06), (.05, .1), (.035, .12), (.05, .18),
                                                          (.01, .2)], 6)


def green(m, f, grade):
    """Creeper over the front, brushwood at its foot; none beside the path at the eastern wall."""
    mantle(m, f, -7.3, -4.3, lambda s: 2.0 + .25 * math.sin(3 * s), lambda s: 2.62, 41, thick=.35, leaves=42)
    mantle(m, f, -4.6, -3.1, lambda s: .9 + 1.3 * (s + 4.6), lambda s: 3.25, 42, thick=.3, leaves=48)
    mantle(m, f, -5.0, -4.1, -2.9, .5, 43, thick=.35, leaves=60, over=0)
    strands(m, f, -4.7, -3.9, .4, 2.0, .02, 90, 44)
    mantle(m, f, 5.3, 7.3, LOW + 1.8, lambda s: -1.5 + .35 * math.sin(3 * s), 45, thick=.5, leaves=40, over=0)
    heaps = ((-5.9, 1.0, .5, .5), (-4.9, 1.0, 1.0, 1.4), (-3.4, .9, .8, 1.0), (3.6, .8, .8, 1.0), (4.9, 1.0, 1.0, 1.2),
             (6.35, .6, .6, 1.2), (-2.3, 1.5, .45, .55), (2.3, 1.4, .45, .6), (-3.6, -DEPTH - .7, .6, .7),
             (3.5, -DEPTH - .8, .7, .7), (6.9, -DEPTH - .6, .7, .9))
    for k, (s, o, r, h) in enumerate(heaps):
        c = f.at(s, o)
        thicket(m, c, grade(*c) - .08, r, h, k)
    for s, o, h in ((-5.6, 2.4, 1.4), (5.6, 2.5, 1.4), (-8.6, -2.0, 1.8)):
        bush(m, f.at(s, o), h)
    for ring in ([(-7, .5), (-7, 9), (7, 9), (7, .5)], [(-10, -7), (8, -7), (8, -34), (-12, -34)]):
        keep_clear(m, grade, [f.at(*p) for p in ring])


def build(m, grade):
    near = lambda way, *spots: [min(walls(way), key=lambda p: math.dist(p, q)) for q in spots]
    a, b = near(WAY, (379.84, -726.25), (393.46, -730.75))
    f = Side(a, b, ZERO)
    front(m, f)
    front_tags(m, f)
    portal(m, f)
    wings(m, f)
    r = Side(f.at(HALF, -DEPTH), f.at(-HALF, -DEPTH), ZERO)
    rear(m, r)
    rear_tags(m, r)
    sides(m, f)
    inside(m, f, grade)
    hall_tags(m, f)
    posts(m, f)
    green(m, f, grade)
    stage_tags(m, stage(m, *near(STAGE, (362.82, -764.96), (378.48, -769.96)), grade))
    basin(m, grade)
    basin_tags(m)


SIGHTS = {'summer-cinema': Sight('Руїни літнього кінотеатру і сухий басейн у старому парку', WAY, build,
                                 replaces=(WAY, STAGE), reach=66)}
