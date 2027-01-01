"""Tatarska 6 and 10: single storeys on high stone feet, the blue one with three windows, the grey one with seven.

A guess: the yard sides, the openings of 6 beyond its second side window, the far slope of both roofs.
"""
import math
import random

from cathedral_garden import GREENS
from pink_parts import Arch, wall
from piatnytska_kit import eaves, niche, pipe, pot, row
from tatarska_kit import fence, hood, leaf_gate, plain, side, stones
from town_kit import GLASS, WHITE

BLUE, CEMENT, GREY = 'plaster_worn__bcc6dc', 'plaster_worn__827e76', 'plaster_worn__aa9d8b'
SHABBY, FLAGS, RUBBLE = 'plaster_worn__dcdcd2', 'stone_rubble__aca28c', 'stone_rubble__8d8573'
SKY, BRONZE, GREEN = 'wood_planks__6d8ba6', 'wood_planks__4b443a', 'metal_painted__1f7a5c'


def six(m, ring, foot, floor, eave, top, grade):
    f, g = side(m, ring, (-57.4, -303.9), eave), side(m, ring, (-72.3, -305.4), eave)
    foot, h, k = foot - .08, f.length / 2, g.length / 2
    dark = 'plain__191613'
    plain(m, f, CEMENT, foot, floor, [Arch(s, floor - .95, .8, .5, 0, dark, .3) for s in (-2.1, 2.3)])
    plain(m, g, CEMENT, foot, floor)
    spots, y, tall = (-2.45, .1, 2.55), floor + 1.5, 2.0
    row(m, f, BLUE, -h, h, floor, eave, spots, y, 1.15, tall, 'wood_planks__8f8a7e', .1, sill=False)
    near = [k - 7.6, k - 10.9, k - 18.6, k - 22.2]
    door = Arch(k - 14.6, floor + .1, 1.0, 2.6, 0, 'wood_planks__3f8c96', .2)
    row(m, g, BLUE, -k, k, floor, eave, near, y, 1.05, tall, 'wood_planks__8f8a7e', .1, more=[door], sill=False)
    niche(m, g, k - 3.4, y, 1.15, tall, .1)
    for face, places in ((f, spots), (g, (k - 3.4, *near))):
        for s in places:
            hood(m, face, s, y + tall + .5, 1.0)
            hood(m, face, s, y - .12, 1.0)
    for w, half, ends in ((f, h, (1, 0)), (g, k, (0, 1))):
        eaves(m, w, -half, half, eave, ends)
        w.block(m, SHABBY, -half - ends[0] * .13, half + ends[1] * .13, floor + .02, floor + .16, -.03, .13)
        w.block(m, SHABBY, -half - ends[0] * .07, half + ends[1] * .07, floor + .16, floor + .42, -.03, .07)
    for w, a, b in ((f, -h, .8 - h), (f, h - .85, h), (g, k - .85, k)):
        stones(m, w, a, b, floor + .42, eave - .5, SHABBY)
    leaf_gate(m, f, -h - 4.1, -h - .12, 2.0, 'metal_painted__1f4f9a', grade, -.3)
    fence(m, f, -h - 9.4, -h - 4.2, 1.5, RUBBLE, grade, -.4)
    ivy(m, f, -h - 9.4, -h - 4.3, 2.5, grade, -.17)
    x, z = f.at(.6, -7.5)
    pot(m, x, z, eave + 1.0, eave + 3.3, 'brick_old__7d6a5c')


def ivy(m, f, a, b, tall, grade, o):
    """A mat of leaves over a low wall: a dark ground with small tilted leaves before it and along its top."""
    r, n = random.Random(6), round((b - a) / .5)
    crest = lambda s: tall * (.86 + .1 * math.sin(s * 2.3) + .06 * math.sin(s * 5.1))
    for k in range(n):
        s, t = a + (b - a) * k / n, a + (b - a) * (k + 1) / n
        low = min(grade(*f.at(s, o)), grade(*f.at(t, o)))
        s, t = max(s, a + .12), min(t, b - .12)
        f.block(m, GREENS[0], s, t, low - .1, low + crest(s) - .1, o - .5, o + .06 + .1 * (k % 2))
    for k in range(round((b - a) * 480) if m.full else round((b - a) * 32)):
        s, up, size = a + r.random() * (b - a), r.random(), (.062 if m.full else .24) * (.8 + .5 * r.random())
        out = o + .16 + .16 * r.random() - .5 * max(0, up - .93) / .07 * r.random()
        y, turn, tip = grade(*f.at(s, o)) + up * crest(s) + .04, r.random() * 6.3, r.random() * .12
        ring = [f.p(s + size * math.cos(turn + q * 1.571), y + size * math.sin(turn + q * 1.571), out + (tip if q < 2 else 0))
                for q in range(4)]
        m.face(GREENS[k % 3], ring, (f.n[0], .5, f.n[1]))
    for u, end in ((-1, a), (1, b)):                                # the two ends of the mat
        for k in range(260 if m.full else 24):
            out, size = o - .55 + .75 * r.random(), (.062 if m.full else .24) * (.8 + .5 * r.random())
            s, y, turn = end + u * (.1 * r.random() - .06), grade(*f.at(end, o)) + r.random() * crest(end), r.random() * 6.3
            ring = [f.p(s + u * (.05 if q < 2 else 0), y + size * math.sin(turn + q * 1.571),
                        out + size * math.cos(turn + q * 1.571)) for q in range(4)]
            m.face(GREENS[k % 3], ring, (f.d[0] * u, .3, f.d[1] * u))


def ten(m, ring, foot, floor, eave, top, grade):
    """Pebble-dash over crazy paving; the frame at the right end holds a blind field and a window."""
    f, g = side(m, ring, (-82, -237.3), eave), side(m, ring, (-83, -251.6), eave)
    foot, h, k = foot - .08, f.length / 2, g.length / 2
    y, tall = floor + 2.2, 1.85
    windows, blind = (-9.85, -2.75, .45, 3.65, 6.85), (-6.05, 9.75)
    panels = [Arch(s, floor + .08, w, .62, 0, 'plaster_worn__d6d0c4', .1) for s, w in
              (*((s, 1.2) for s in (-6.05, *windows[1:])), (9.75, 1.25), (11.3, 1.25))]
    plain(m, f, FLAGS, foot, floor)
    plain(m, g, CEMENT, foot, floor)
    holes = [Arch(s, y, 1.1, tall, 0, GLASS, .16) for s in (*windows, 11.25)]
    fields = [Arch(s, y, 1.1, tall, 0, GREY, .1) for s in blind]
    wall(m, f, GREY, -h, h, floor, eave, [*holes, *fields, *panels], BRONZE)
    for s in (*windows, blind[0]):
        surround(m, f, s - .55, s + .55, y, y + tall)
    surround(m, f, 9.2, 11.8, y, y + tall)
    f.block(m, WHITE, 10.35, 10.65, y, y + tall, -.03, .05)
    row(m, g, 'plaster_worn__9c968b', -k, k, floor, eave, (.6,), y - .1, 1.7, 1.95, SKY, 0, sill=False)
    g.block(m, SKY, -.35, 1.55, y - .2, y - .1, -.03, .1)
    for w, half, ends in ((f, h, (0, 1)), (g, k, (1, 0))):
        w.block(m, WHITE, -half - ends[0] * .07, half + ends[1] * .07, eave - 1.35, eave - 1.25, -.03, .07)
        eaves(m, w, -half, half, eave, ends, SHABBY)
        w.block(m, SHABBY, -half - ends[0] * .05, half + ends[1] * .05, eave - .78, eave - .5, -.03, .05)
    g.block(m, 'plaster_worn__8f8a80', -k, 1.1 - k, floor, eave - 1.35, -.03, .1)
    for s in (h - .15, .3 - h):
        pipe(m, f, s, grade(*f.at(s, .3)), eave, 'metal_painted__7c8790')
    gas, line = 'metal_painted__d2a02c', [(1.85 - k, floor + .6), (1.85 - k, y + tall + .5), (2.6, y + tall + .5)]
    for (a, b), (c, d) in zip(line, line[1:]):
        m.beam(gas, g.p(a, b, .14), g.p(c, d, .14), .06)
    for s, back in ((10.4, 3.0), (6.3, 3.6), (-1.8, 4.2)):
        x, z = f.at(s, -back)
        pot(m, x, z, eave + .2, eave + 2.3, SHABBY, .42, .36, f.d)
    leaf_gate(m, f, h + .1, h + 2.3, 2.3, GREEN, grade, -.5, GREEN)
    fence(m, f, h + 2.4, h + 10.5, 2.1, RUBBLE, grade, -.6)


def surround(m, f, a, b, low, high):
    """A flat white frame, a shelf over it and a sill on two drops."""
    for s0, s1, y0, y1 in ((a - .17, a, low, high), (b, b + .17, low, high), (a - .17, b + .17, high, high + .18)):
        f.block(m, WHITE, s0, s1, y0, y1, -.03, .06)
    f.block(m, WHITE, a - .25, b + .25, high + .18, high + .3, -.03, .14)
    f.block(m, WHITE, a - .24, b + .24, low - .16, low, -.03, .13)
    for s in (a - .1, b + .1) if m.full else ():
        f.block(m, WHITE, s - .07, s + .07, low - .36, low - .16, -.03, .07)
