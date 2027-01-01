"""Hospitalna 3, long and pink with a drive through it, and Hospitalna 4, pale blue with a gable over a stone porch.

A guess: both yard sides, the windows of the back wing of 3 behind the trees, the far gable of 4.
"""
from pink_parts import Arch, downpipe, wall
from piatnytska_kit import PLASTIC, eaves, pipe, pot, railing, row
from tatarska_kit import plain, side, stones
from town_kit import GLASS, PALE, WHITE

PINK, WORN, CREAM = 'plaster_worn__cf8c80', 'plaster_worn__a5968a', 'plaster_worn__e6e2d8'
FRAMES, RED_DOOR, GAS = 'plaster_worn__d6dae6', 'wood_planks__7a2620', 'metal_painted__d2a02c'
PALE_BLUE, BLOCKS, BLUE_TIN = 'plaster_worn__d3d6dd', 'plaster_worn__c0c7d4', 'roof_tin__7f97a3'
TAR, STEP, COBBLE = 'plaster_worn__2f2c2b', 'stone_plinth__a8a090', 'cobble_setts__7c7a76'
RUBBLE, TIMBER = 'stone_rubble__a59d8c', 'wood_planks__7a4a34'


def three(m, ring, foot, floor, eave, top, grade):
    f, g = side(m, ring, (-197.6, 412.9), eave), side(m, ring, (-200.1, 394.4), eave)
    foot, second, h, k = foot - .08, floor + 3.4, f.length / 2, g.length / 2
    at = lambda d: d - h
    way = Arch(at(12.6), floor - .35, 2.4, 3.0, 0, CREAM, 1.6)
    door = Arch(at(9.5), floor - .1, 1.15, 2.75, 0, RED_DOOR, .22)
    last = Arch(at(26.3), floor + 1.0, .7, 1.0, 0, GLASS, .15)
    out = Arch(at(8.9), second + .3, .95, 2.5, 0, GLASS, .18)
    side_door = Arch(at(22.9), second + .2, 1.05, 2.6, 0, GLASS, .15)
    low = [at(d) for d in (2.0, 4.3, 6.6, 15.9, 18.8, 21.4, 23.9)]
    high = [at(d) for d in (2.0, 4.3, 6.6, 11.8, 13.5, 15.4, 17.9, 20.3, 25.6)]
    for a, b in ((-h, way.s - 1.2), (way.s + 1.2, h)):
        wall(m, f, WORN, a, b, foot, floor - .35)
        row(m, f, PINK, a, b, floor - .35, second, [s for s in low if a < s < b], floor + .55, 1.1, 1.85, PLASTIC, .2,
            trim=FRAMES, more=[x for x in (door, last) if a < x.s < b])
    wall(m, f, PINK, way.s - 1.2, way.s + 1.2, way.y + way.h, second)
    row(m, f, PINK, -h, h, second, eave, high, second + .8, 1.05, 1.95, PLASTIC, .17, trim=CREAM, more=[out, side_door])
    passage(m, f, way, grade)
    f.block(m, STEP, door.s - .75, door.s + .75, grade(*f.at(door.s, .4)) - .3, door.y, -.05, .35)
    for d in (3.1, 5.4, 17.3, 20.1, 22.6) if m.full else ():     # damp plaster under the windows
        f.block(m, WORN, at(d) - .7, at(d) + .7, floor - .35, floor + .1, -.03, .012)
    if m.full:
        f.block(m, RED_DOOR, out.s - .47, out.s + .47, out.y, out.y + .85, -.17, -.1)
        for t in (-.28, .28):
            f.block(m, 'wood_planks__5c1c18', door.s + t - .2, door.s + t + .2, door.y + .3, door.y + 1.1, -.24, -.18)
            f.block(m, 'wood_planks__5c1c18', door.s + t - .2, door.s + t + .2, door.y + 1.3, door.y + 2.2, -.24, -.18)
    y, c = second + .16, side_door.s
    f.block(m, PALE, c - 1.7, c + 1.7, y - .16, y, -.05, .95)
    railing(m, [f.p(c - 1.62, y, .06), f.p(c - 1.62, y, .88), f.p(c + 1.62, y, .88), f.p(c + 1.62, y, .06)], .95, .13)
    # the north-west side: the blank, patched corner, then the back wing above the garden
    rises = [k - d for d in (8.0, 11.5, 15.0, 20.5)]
    dark = [s for s in rises if grade(*g.at(s, .5)) < floor + 1.4]
    wall(m, g, WORN, -k, k, foot, floor - .35)
    row(m, g, PINK, -k, k, floor - .35, second, dark, floor + .75, 1.05, 1.7, 'wood_planks__4a2623', .15, trim=CREAM)
    row(m, g, PINK, -k, k, second, eave, rises, second + .8, 1.05, 1.9, PLASTIC, .15, trim=CREAM)
    for a, b, y0, y1 in ((k - 5.6, k - 3.4, floor - .3, floor + 1.7), (k - 3.4, k - .2, floor - .3, floor + .6)):
        g.block(m, 'stone_rubble__8f8577', a, b, y0, y1, -.03, .02)
    for w, half, ends in ((f, h, (1, 0)), (g, k, (0, 1))):
        eaves(m, w, -half, half, eave, ends, CREAM)
        w.block(m, CREAM, -half - ends[0] * .04, half + ends[1] * .04, eave - .62, eave - .5, -.03, .04)
    zinc = 'metal_painted__8b9196'
    for w, s in ((f, .15 - h), (f, at(17.0)), (f, h - .15), (g, -k + .3)):
        pipe(m, w, s, grade(*w.at(s, .3)), eave, zinc)
    line = second - .1
    m.beam(GAS, f.p(.35 - h, line, .12), f.p(h - .5, line, .12), .06)
    m.beam(GAS, f.p(.35 - h, line, .12), f.p(.35 - h, grade(*f.at(.35 - h, .2)) + .3, .12), .06)
    for d, tall in ((8.2, 1.7), (3.8, 1.9)):                # stove pipes
        o = .16 if d == 8.2 else -2.2
        low, o = (eave - 1.3, .66) if d == 8.2 else (eave, o)
        m.beam(zinc, f.p(at(d), low, o), f.p(at(d), eave + tall, o), .16)


def passage(m, f, way, grade):
    """The drive opens at the level of the road: cream plaster over a tarred foot, a dark end."""
    road, top = min(grade(*f.at(way.s + u, .3)) for u in (-1.2, 1.2)), way.y + way.h
    f.block(m, COBBLE, way.s - 1.2, way.s + 1.2, road - .4, road + .05, -1.7, .02)
    for a, b in ((way.s - 1.21, way.s - 1.15), (way.s + 1.15, way.s + 1.21)):
        f.block(m, CREAM, a, b, road + 1.1, top, -1.6, -.02)
        f.block(m, TAR, a, b, road - .3, road + 1.1, -1.6, -.02)
    f.block(m, CREAM, way.s - 1.2, way.s + 1.2, road + 1.1, top, -1.7, -1.55)
    f.block(m, TAR, way.s - 1.2, way.s + 1.2, road - .3, road + 1.1, -1.7, -1.55)
    f.block(m, CREAM, way.s - 1.2, way.s + 1.2, top, top + .1, -1.7, -.02)


def four(m, ring, foot, floor, eave, top, grade):
    f, g = side(m, ring, (-229.9, 419.7), eave), side(m, ring, (-230.1, 430.4), eave)
    foot, second, h, k = foot - .08, floor + 3.35, f.length / 2, g.length / 2
    way = Arch(-1.6, floor + .02, 1.1, 2.3, 0, 'wood_planks__3c2a24', .2)
    for w in (f, g):
        plain(m, w, 'plaster_worn__9da3ad', foot, floor)
    row(m, f, BLOCKS, -h, h, floor, second, (.5, 3.2), floor + .8, 1.05, 1.5, PLASTIC, .12, more=[way])
    row(m, f, PALE_BLUE, -h, h, second, eave, (-3.9, -.9, 1.35), second + .95, 1.1, 1.55, PLASTIC, .17)
    door = Arch(5.8, floor + .02, 1.0, 2.2, 0, 'metal_painted__2b2422', .2)
    row(m, g, BLOCKS, -k, k, floor, second, (.3, -4.5), floor + .75, 1.1, 1.6, PLASTIC, .12, more=[door])
    row(m, g, PALE_BLUE, -k, k, second, eave, (5.9, .35, -2.7), second + .95, 1.05, 1.5, PLASTIC, .15)
    for w, half in ((f, h), (g, k)):
        n = round((second - floor) / .42)
        for i in range(1, n) if m.full else ():             # joints of the block-like render
            y = floor + (second - floor) * i / n
            for a, b in spans(-half + .75, half - .75, [way, door][w is g], (.5, 3.2) if w is f else (.3, -4.5), y, floor):
                w.block(m, CREAM, a, b, y - .012, y + .012, -.02, .015)
        w.block(m, WHITE, -half, half, second - .12, second + .06, -.03, .12)
        w.block(m, WHITE, -half, half, eave - .3, eave - .05, -.03, .16)
        w.block(m, WHITE, -half, half, eave - .42, eave - .3, -.03, .08)
    for w, a, b in ((f, -h, .7 - h), (f, h - .7, h), (g, k - .7, k), (g, -k, .7 - k)):
        stones(m, w, a, b, floor, second - .12, WHITE, .42, .04)
    f.block(m, BLUE_TIN, -h, h, second + .06, second + .14, -.03, .4)
    for w, s in ((f, .12 - h), (g, .15 - k)):
        downpipe(m, w, s, grade(*w.at(s, .3)), eave)
    m.beam(GAS, g.p(k - 1.0, floor + 1.2, .1), g.p(k - 1.0, eave - 1.6, .1), .05)
    m.beam(GAS, g.p(k - 1.0, second - .4, .1), g.p(-1.5, second - .4, .1), .05)
    g.block(m, 'metal_painted__cfa43a', k - 1.25, k - .8, floor + 1.0, floor + 1.55, .02, .28)
    rim = ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1), (.7, -.7))
    eye = [(.24 * a, eave + 1.15 + .24 * b) for a, b in rim]
    f.shape(m, 'plain__1d1a18', eye, .03)
    porch(m, f, -5.3, 1.9, floor, grade)
    shelter(m, f, 5.0, floor + 2.55, 1.2, 1.2)
    shelter(m, g, door.s, floor + 2.6, 1.0, 1.1)
    for s, back in ((-.9, 3.2), (.9, 10.5), (-.9, 14.5)):
        x, z = f.at(s, -back)
        pot(m, x, z, eave + 1.6, eave + 3.7, 'plaster_worn__c9c2b4', .4, .34, f.d)


def spans(l, r, door, windows, y, floor):
    """The free lengths of a course between openings."""
    cuts = [(door.s - .56, door.s + .56)] if y < floor + 2.35 else []
    cuts += [(s - .7, s + .7) for s in windows if floor + .5 < y < floor + 2.6]
    for a, b in sorted(cuts):
        if a > l:
            yield l, a
        l = max(l, b)
    if r > l:
        yield l, r


def hipped(m, f, a, b, y, deep, rise, mat):
    """Three tin slopes that lean on a wall."""
    ridge = [(a + deep * .7, y + rise, .02), (b - deep * .7, y + rise, .02)]
    if ridge[0][0] > ridge[1][0]:
        ridge = [((a + b) / 2, y + rise, .02)] * 2
    p, q = (a, y, deep), (b, y, deep)
    for pts, out in (([p, q, ridge[1], ridge[0]], (0, 1)), ([(a, y, .02), p, ridge[0]], (-1, 0)),
                     ([q, (b, y, .02), ridge[1]], (1, 0))):
        pts = [v for i, v in enumerate(pts) if v not in pts[:i]]
        way = (f.d[0] * out[0] + f.n[0] * out[1], 1.5, f.d[1] * out[0] + f.n[1] * out[1])
        m.face(mat, [f.p(*v) for v in pts], way)
    m.face(TIMBER, [f.p(a, y - .03, .02), f.p(b, y - .03, .02), f.p(b, y - .03, deep), f.p(a, y - .03, deep)], (0, -1, 0))
    f.block(m, TIMBER, a, b, y - .16, y - .04, deep - .1, deep)


def shelter(m, f, s, y, half, deep):
    hipped(m, f, s - half, s + half, y, deep, .6, BLUE_TIN)
    for u in (-1, 1):
        m.beam(TIMBER, f.p(s + u * (half - .12), y - .8, .03), f.p(s + u * (half - .12), y - .1, deep - .15), .08)


def porch(m, f, a, b, floor, grade):
    """Rough stone parapets with timber posts and a tin roof; steps come up at its left end."""
    deep, y = 2.4, floor + 2.75
    ground = min(grade(*f.at(s, deep)) for s in (a, b))
    f.block(m, RUBBLE, a + 1.4, b, ground - .5, floor - .02, .01, deep)
    for s0, s1, o0, o1, tall in ((a + 1.4, a + 1.8, 1.1, deep, 1.15), (a + 1.8, b - 2.3, deep - .4, deep, .95),
                                 (b - 2.3, b - 1.5, deep - .4, deep, 1.25), (b - 1.5, b, deep - .4, deep, .95),
                                 (b - .4, b, .01, deep - .4, .95)):
        f.block(m, RUBBLE, s0, s1, ground - .5, floor + tall, o0, o1)
    for i in range(3):
        f.block(m, PALE, a + .4 + i * .33, a + 1.4, ground - .3, ground + (floor - ground) * (i + 1) / 3 - .03, .01, 1.1)
    for s in (a + 1.6, (a + b) / 2 + .8, b - .2):
        m.beam(TIMBER, f.p(s, floor + .9, deep - .2), f.p(s, y - .1, deep - .2), .15)
        for u in (-1, 1) if m.full else ():
            m.beam(TIMBER, f.p(s, y - .75, deep - .2), f.p(s + u * .5, y - .12, deep - .2), .09)
    m.beam(TIMBER, f.p(a + .2, y - .6, .05), f.p(a + .2, y - .1, .9), .1)
    hipped(m, f, a, b + .3, y, deep + .35, .8, BLUE_TIN)
    m.solid(f.at(a + 1.4, deep / 2), f.at(b, deep / 2), deep / 2, ground - .5, floor + .9)
