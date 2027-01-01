"""Front of the shop Kalyna: display windows, the name, the recessed porch with its steps and ramp, the glazed bay over it.

Places as in skoro_kalyna.py: u along the front from the north, h over the pavement at the door, d into the house.
"""
import math

from sight_kit import flight, lathe
from skoro_kit import GLASS, WHITE, Win
from skoro_letters import WORDS, write

CREAM, WINE, BRICK, PIPE = 'plaster_worn__ecdcb8', 'roof_metal_tile__74232c', 'brick_red__b4633f', 'metal_painted__5b2226'
SCRIPT, BOARD, STEEL, STEPS = 'metal_painted__8e1f24', 'metal_painted__b3202c', 'metal_painted__b9bcbe', 'stone_plinth__9a948b'
FRAME = 'metal_painted__f1f0ec'
FLOOR, FOOT, SOFFIT, BAY_D = 1.25, -1.9, 3.65, .9


def front(w):
    m, f, mid = w.m, w.f, w.f.length / 2
    wins = [Win(3.92 - mid, 1.75, 4.3, 2.0, panes=3, bars=0), Win(8.13 - mid, 1.8, 1.3, 1.78, panes=1, bars=0)]
    f.sheet(m, CREAM, -mid, 9.5 - mid, FOOT, 5.45, wins)
    f.slab(m, BRICK, -mid, 10.25 - mid, FOOT, .8, .04)
    for win in wins:
        f.glaze(m, win, FRAME)
        f.sill(m, FRAME, win, .12, .12)
        f.slab(m, FRAME, win.s - win.w / 2 - .12, win.s + win.w / 2 + .12, win.h + win.high, win.h + win.high + .22, .16)
    # the window under the slope of the sail: a triangle with its right angle to the left
    u0, u1, low, high = 2.15, 5.75, 5.85, 8.95
    at = lambda u: low + (high - low) * (u1 - u) / (u1 - u0)
    w.face(FRAME, [(u0 - .1, low - .1, -.03), (u1 + .32, low - .1, -.03), (u0 - .1, high + .22, -.03)], (0, 0, -1))
    w.face(GLASS, [(u0, low, -.045), (u1, low, -.045), (u0, high, -.045)], (0, 0, -1))
    if m.full:
        for u in (3.35, 4.55):
            w.face(FRAME, [(u - .04, low, -.06), (u + .04, low, -.06), (u + .04, at(u + .04), -.06), (u - .04, at(u - .04),
                   -.06)], (0, 0, -1))
        w.face(FRAME, [(u0, 7.55, -.06), (3.35, 7.55, -.06), (3.35, 7.63, -.06), (u0, 7.63, -.06)], (0, 0, -1))
        write(m, f, 'Продукти', SCRIPT, 1.3 - mid, 4.02, 1.08, .02, 5.05 / (WORDS['Продукти'][0] / 1000 * 1.08))
        f.slab(m, 'metal_painted__7a1f24', .22 - mid, .95 - mid, 3.1, 3.3, .03)
    # the outer box of an air conditioner on its two brackets
    f.slab(m, FRAME, 7.4 - mid, 8.5 - mid, 4.35, 5.15, .42, .06)
    if m.full:
        ring = [(7.85 + .31 * math.cos(math.pi * k / 6), 4.75 + .31 * math.sin(math.pi * k / 6), -.43) for k in range(12)]
        w.face('metal_painted__5c6164', ring, (0, 0, -1))
        for u in (7.6, 8.3):
            w.pipe((u, 4.3, 0), (u, 4.3, -.42), wide=.05)


def porch(w, grade):
    m, f = w.m, w.f
    door(w)
    # steps between the ramp and a sloping cheek of brick
    top, half, c = f.base + FLOOR, .82, 12.2
    a, b = w.xz(c, -.05), w.xz(c, 2.1)
    flight(m, STEPS, b, a, half, top, grade(*a) + .02, grade=grade)
    f.block(m, STEPS, 10.25 - 6.7, 13.05 - 6.7, f.base + FOOT, top, -2.5, -2.1)
    m.deck(1.4, (*w.xz(11.65, 2.1), top), (*w.xz(11.65, 2.52), top))
    r0, r1, low = 10.27, 11.37, grade(*w.xz(10.8, -.05)) - f.base + .02
    w.face(STEPS, [(r0, low, -.05), (r1, low, -.05), (r1, FLOOR, 2.1), (r0, FLOOR, 2.1)], (0, 1, -.6))
    m.deck(.52, (*w.xz(10.82, -.05), f.base + low), (*w.xz(10.82, 2.1), top))
    w.across(BRICK, [(-.05, FOOT), (-.05, .35), (2.1, 1.55), (2.1, FOOT)], 13.05, 13.4, 'stone_plinth__c59a8a')
    w.solid(13.2, 0, 13.2, 2.1, FOOT, 1.5)
    if m.full:
        rail = lambda h: ((13.0, low + h, .05), (13.0, FLOOR + h, 2.05))
        for h in (.32, .55, .92):
            m.beam(STEEL, *(w.p(*q) for q in rail(h)), .045 if h > .9 else .025)
        for k in range(5):
            d = .05 + 2.0 * k / 4
            h = low + (FLOOR - low) * k / 4
            m.beam(STEEL, w.p(13.0, h, d), w.p(13.0, h + .92, d), .04)
    # brick on the side of the porch rises with the ramp
    w.face(BRICK, [(10.27, FOOT, 0), (10.27, .8, 0), (10.27, 2.05, 2.5), (10.27, FOOT, 2.5)], (1, 0, 0))
    bay(w)


def door(w):
    m, base = w.m, 2.5
    w.face(BRICK, [(10.25, FOOT, base), (13.05, FOOT, base), (13.05, SOFFIT, base), (10.25, SOFFIT, base)], (0, 0, -1))
    w.face(CREAM, [(13.05, FLOOR, 2.1), (13.05, SOFFIT, 2.1), (13.05, SOFFIT, base), (13.05, FLOOR, base)], (-1, 0, 0))
    u0, u1, high = 10.65, 12.65, FLOOR + 2.2
    flat = lambda mat, a, b, c, e, d: w.face(mat, [(a, c, d), (b, c, d), (b, e, d), (a, e, d)], (0, 0, -1))
    flat(FRAME, u0 - .08, u1 + .08, FLOOR, high + .08, base - .04)
    for a, b, low in ((u0, 11.12, FLOOR + .75), (11.2, 11.63, FLOOR + .3), (11.71, 12.14, FLOOR + .3), (12.22, u1, FLOOR + .75)):
        flat(GLASS, a, b, low, high - .06, base - .055)
        if m.full:
            flat(FRAME, a, b, FLOOR + 1.45, FLOOR + 1.52, base - .065)
    if m.full:
        for u in (11.58, 11.76):
            m.beam(STEEL, w.p(u, FLOOR + .8, base - .12), w.p(u, FLOOR + 1.3, base - .12), .04)


def bay(w):
    """The glazed room over the porch, its own small roof, and the wall that stands back above."""
    m, f = w.m, w.f
    u0, u1, back, eave = 10.25, 13.12, 2.1, 7.0
    w.face(CREAM, [(u0, SOFFIT, back), (13.05, SOFFIT, back), (13.05, 9.9, back), (u0, 9.9, back)], (0, 0, -1))
    w.face('plaster_worn__e9e4d8', [(u0, SOFFIT, BAY_D), (u1, SOFFIT, BAY_D), (u1, SOFFIT, 2.5), (u0, SOFFIT, 2.5)], (0, -1, 0))
    w.face(CREAM, [(u0, SOFFIT, BAY_D), (u1, SOFFIT, BAY_D), (u1, eave, BAY_D), (u0, eave, BAY_D)], (0, 0, -1))
    w.face(CREAM, [(u1, SOFFIT, BAY_D), (u1, SOFFIT, back), (u1, 7.75, back), (u1, eave, BAY_D)], (1, 0, 0))
    w.across(FRAME, [(BAY_D - .04, SOFFIT - .08), (BAY_D - .04, SOFFIT + .02), (back, SOFFIT + .02), (back, SOFFIT - .08)],
             u0, u1 + .03)
    low, high = 4.95, 6.75
    w.face(FRAME, [(u0 + .1, low - .08, BAY_D - .03), (u1, low - .08, BAY_D - .03), (u1, high + .08, BAY_D - .03), (u0 + .1,
           high + .08, BAY_D - .03)],
           (0, 0, -1))
    w.face(FRAME, [(u1 + .02, low - .08, BAY_D), (u1 + .02, low - .08, back), (u1 + .02, high + .08, back), (u1 + .02,
           high + .08, BAY_D)], (1, 0, 0))
    n, step = 3, (u1 - u0 - .2) / 3
    for k in range(n):
        a, b = u0 + .16 + step * k, u0 + .06 + step * (k + 1)
        w.face(GLASS, [(a, low, BAY_D - .045), (b, low, BAY_D - .045), (b, high, BAY_D - .045), (a, high, BAY_D - .045)], (0,
               0, -1))
    for a, b in ((BAY_D + .08, 1.44), (1.54, back - .06)):
        w.face(GLASS, [(u1 + .035, low, a), (u1 + .035, low, b), (u1 + .035, high, b), (u1 + .035, high, a)], (1, 0, 0))
    e = u1 + .2
    w.face(WINE, [(u0, eave - .1, BAY_D - .3), (e, eave - .1, BAY_D - .3), (e, 7.95, back), (u0, 7.95, back)], (0, 1, -.8))
    w.face(WHITE, [(u0, eave - .12, BAY_D - .3), (e, eave - .12, BAY_D - .3), (e, 7.92, back), (u0, 7.92, back)], (0, -1, .8))
    m.beam(WHITE, w.p(e, eave - .1, BAY_D - .3), w.p(e, 7.93, back), .12)
    w.pipe((u0, eave - .12, BAY_D - .34), (e, eave - .12, BAY_D - .34))
    w.pipe((u0 + .06, eave - .15, BAY_D - .34), (u0 + .08, 5.9, .1), (u0 + .08, 5.6, -.1), (u0 - .1, 5.3, -.1), (u0 - .1, 1.5,
           -.1),
           (9.45, 1.1, -.1))
    # the board: white script on red, berries of the guelder rose in a dark oval
    a, b, y0, y1, d = 10.85, 12.85, 3.92, 4.78, BAY_D - .05
    w.face(BOARD, [(a, y0, d), (b, y0, d), (b, y1, d), (a, y1, d)], (0, 0, -1))
    if m.full:
        oval = lambda u, h, r, t, o, n: [(u + r * math.cos(math.tau * k / n), h + t * math.sin(math.tau * k / n),
                                         o) for k in range(n)]
        w.face(FRAME, oval(11.88, 4.47, .53, .27, d - .01, 18), (0, 0, -1))
        w.face('plain__3a2326', oval(11.88, 4.47, .5, .245, d - .015, 18), (0, 0, -1))
        for k in range(9):
            u, h = 11.88 + .13 * (k % 5 - 2), 4.44 + .1 * (k // 5) + .03 * (k % 2)
            w.face(('plain__d23a33', 'plain__b3221f')[k % 2], oval(u, h, .065, .065, d - .02, 8), (0, 0, -1))
        write(m, f, 'Калина', 'plain__fbf4ea', a + .12 - 6.7, y0 + .06, .5, -d + .03, 1.7 / (WORDS['Калина'][0] / 1000 * .5))
        w.face('metal_painted__8e3a3a', [(13.1, 2.55, 2.07), (13.36, 2.55, 2.07), (13.36, 3.0, 2.07), (13.1, 3.0, 2.07)], (0,
               0, -1))
        lamp = w.p(9.95, 4.1, -.12)
        lathe(m, 'metal_painted__33363a', (lamp[0], lamp[2]), lamp[1] - .08, [(.07, 0), (.07, .16), (.0, .2)], 6)
