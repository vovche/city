"""Zarvanska 12: the red corner house of five windows, its gable with a round light to the open plot.

Photos: w_158 for the colours of today (2020), w_147 for the front, w_167 and w_184 for the gable, w_035, w_095, s_090.
On the map it is way 1332727722 ('14-A'), in the row `zarvanska-16`. A guess: the sides to the yard and to 14, the chimney.
"""
import math

from pink_parts import Arch, mould, wall
from piatnytska_kit import PLASTIC, steps
from rows_troitska import clear_wall
from rows_upper import SLATE
from town_kit import GLASS, IRON, PALE, WHITE, wall_to
from zarvanska_upper import courses, gaps, surround

PINK, PALE_PINK, RED, AMBER = 'plaster_worn__d99a94', 'plaster_worn__e0bdb2', 'plaster_worn__bd6a5c', 'plaster_worn__d99a48'
FLAGS, PIPE, GAS, WOOD = 'stone_rubble__a89a80', 'metal_painted__b86a5c', 'metal_painted__b58a2c', 'wood_planks__4a2a26'
PITCH = 21


def drain(m, f, s, ground, eave, mat=PIPE, out=.0):
    """A downpipe with its funnel close under the gutter."""
    m.beam(mat, f.p(s, ground + .15, out + .15), f.p(s, eave - 1.1, out + .15), .11)
    m.beam(mat, f.p(s, eave - 1.12, out + .15), f.p(s, eave - .4, .52), .1)
    f.block(m, mat, s - .13, s + .13, eave - .42, eave - .18, .42, .66)


def lattice(m, f, h):
    """Crossed bars behind the glass line of a shop window."""
    n = round(h.w / .24)
    for k in range(-round(h.h / .24), n) if m.full else ():
        for turn in (1, -1):
            a, b = max(0, k * .24), min(h.w, k * .24 + h.h)
            if b - a > .05:
                at = lambda v: f.p(h.s + turn * (v - h.w / 2), h.y + v - k * .24, -.07)
                m.beam(IRON, at(a), at(b), .016)


def street(m, f, foot, floor, eave, grade):
    h, second = f.length / 2, floor + 3.85
    high = [Arch(s, second + .65, w, 1.45, 0, GLASS, .15)
            for s, w in ((-3.05, .82), (-1.9, .82), (-.25, 1.15), (1.4, .88), (2.7, .88))]
    wall(m, f, PINK, -h, h, second, eave, high, PLASTIC)
    shops = [Arch(-2.45, floor + 1.2, 2.1, 1.65, 0, GLASS, .18), Arch(2.0, floor + 1.2, 2.2, 1.7, 0, GLASS, .18)]
    door = Arch(-.27, floor - .3, 1.15, 3.1, 0, 'wood_planks__6e5a5e', .22)
    sunk = Arch(door.s, door.y, door.w, .3, 0, door.back, .22)
    wall(m, f, FLAGS, -h, h, foot, floor, [sunk])
    wall(m, f, PALE_PINK, -h, h, floor, second, [*shops, Arch(door.s, floor, door.w, 2.8, 0, door.back, .22)], WOOD)
    courses(m, f, PALE_PINK, -h, h - .3, floor + .05, second - .3, gaps([*shops, door], .16), .33, .72)
    for x in high if m.full else ():
        f.block(m, 'metal_painted__d9d5ce', x.s - x.w / 2 - .05, x.s + x.w / 2 + .05, x.y - .04, x.y, -.1, .08)
    for x in shops:
        surround(m, f, x, .16, WHITE, .06)
    lattice(m, f, shops[1])
    for a, b, low in ((-.16, 0, 0), (door.w, door.w + .16, 0), (0, door.w, 2.8)):
        s = door.s - door.w / 2
        f.block(m, WHITE, s + a, s + b, floor + low if low else door.y, floor + 2.96, -.03, .06)
    f.block(m, GLASS, door.s - .5, door.s + .5, floor + 2.0, floor + 2.7, -.25, -.17)
    mould(m, f, -h, h, second, [(-.24, -.14, .06), (-.14, -.02, .1), (-.02, .08, .16)], (0, 1))
    steps(m, f, door.s - .7, door.s + .7, grade(*f.at(door.s, .7)), door.y - .02, PALE, .3, .1)
    for s in (-h + .12, h - .2):
        drain(m, f, s, grade(*f.at(s, .3)), eave, PIPE)


def gable(m, f, foot, floor, eave, grade, rise):
    """Red over amber; white courses carry the cornice across the foot of the gable and up its slopes."""
    h, second = f.length / 2, floor + 3.85
    up = [Arch(s, second + .65, .95, 1.5, 0, GLASS, .15) for s in (h - 3.6, h - 1.2)]
    low = [Arch(h - 3.4, floor + 1.0, .95, 1.6, 0, GLASS, .15), Arch(h - 1.2, floor + 1.7, .8, .9, 0, GLASS, .15)]
    wall(m, f, 'plaster_worn__8a8274', -h, h, foot, floor)
    wall(m, f, AMBER, -h, h, floor, second, low, WOOD)
    wall(m, f, RED, -h, h, second, eave, up, PLASTIC)
    courses(m, f, AMBER, -h, h, floor + .05, second - .3, gaps(low, .08), .36, .8)
    f.block(m, WHITE, -h, h, second - .2, second + .06, -.03, .07)
    f.shape(m, RED, [(-h, eave), (h, eave), (0, eave + rise)], .025)
    mould(m, f, -h, h, eave, [(-.5, -.36, .1), (-.36, -.2, .2), (-.2, 0, .33)], (.9, 0))
    k = rise / h
    for u in (-1, 1):
        for a, b, out in ((.3, .02, .2), (.14, -.03, .33)):
            f.shape(m, WHITE, [(u * h, eave - b * .5), (0, eave + rise - b), (0, eave + rise - b - a),
                               (u * (h - (a + b) / k * .55), eave)], out, out - .03 if m.full else 0)
    n = 14 if m.full else 8
    disc = lambda r: [(r * math.cos(2 * math.pi * i / n), eave + rise * .47 + r * 1.15 * math.sin(2 * math.pi * i / n))
                      for i in range(n)]
    f.shape(m, WHITE, disc(.46), .07, .05 if m.full else 0)
    f.shape(m, 'plain__191613', disc(.33), .1, .04 if m.full else 0)
    y, ground = floor + 2.55, grade(*f.at(.6 - h, .3))
    for a, b in (((.6 - h, ground), (.6 - h, y)), ((.6 - h, y), (h - .2, y)), ((1.7 - h, y), (1.7 - h, floor + .9)),
                 ((1.7 - h, floor + .9), (2.0 - h, floor + .85)), ((2.0 - h, floor + .85), (2.0 - h, ground))) if m.full else ():
        m.beam(GAS, f.p(a[0], a[1], .14), f.p(b[0], b[1], .14), .06)
    f.block(m, 'metal_painted__5a5c50', .85 - h, 1.35 - h, floor + 1.7, floor + 2.2, 0, .04)
    s = -h + 3.9                                             # the hatch of the cellar
    g = grade(*f.at(s, .7))
    f.block(m, FLAGS, s - .95, s + .95, g - .4, g + .3, .02, 1.25)
    m.face(SLATE, [f.p(a, b, o) for a, b, o in ((s - 1.05, g + .62, .1), (s + 1.05, g + .62, .1), (s + 1.05, g + .33, 1.35),
                                               (s - 1.05, g + .33, 1.35))], (f.n[0] * .3, 1, f.n[1] * .3))
    for u in (-.95, .95):
        m.face(FLAGS, [f.p(s + u, g + .3, .02), f.p(s + u, g + .3, 1.25), f.p(s + u, g + .6, .1)], (f.d[0] * u, 0, f.d[1] * u))


def twelve(m, ring, foot, floor, eave, top, grade):
    front, side = wall_to(ring, (1, .27)), wall_to(ring, (-.3, -1))
    for f in (front, side):
        clear_wall(m, f, floor, eave)
    foot = foot - .08
    street(m, front, foot, floor, eave, grade)
    gable(m, side, foot, floor, eave, grade, side.length / 2 * math.tan(math.radians(PITCH)))
    mould(m, front, -front.length / 2, front.length / 2, eave, [(-.5, -.36, .1), (-.36, -.24, .2), (-.24, -.12, .32)], (0, 1))
