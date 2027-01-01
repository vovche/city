"""Parts of the communications house: colours, the ribbed front with its window bands, columns, a lattice of steel.

Everything is built in the metres of the house itself: x runs along Soborna street from the west end of the ribbed front,
z out to the street, y up from the floor of the porch (see communications_house.py).
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import slab
from sight_kit import DOWN, UP

WALL, JOINT = 'plaster_worn__b9ab93', 'plaster_worn__d6cbb4'
RIB, SHEET, FOLD = 'metal_painted__c6c7c3', 'metal_painted__8d8981', 'metal_painted__716d67'
GLASS, CURTAIN, FRAME = 'glass__39454c', 'glass__7c898c', 'metal_painted__a9aca9'
GRANITE, STEP = 'stone_plinth__6e453b', 'floor_stone_plinth__8d7567'
FELT, STEEL, RUST = 'roof_felt__5d5a55', 'metal_painted__8b8d8e', 'metal_painted__a58d76'
BAY = 1.5
SILLS, HIGH = (6.1, 9.45, 12.8), 1.45                  # the three window bands of the ribbed front


def apron(m, f, s, y, high=.52, wide=1.24):
    """A folded steel sheet that hangs before the wall over and under every window."""
    slab(m, f, SHEET, s - wide / 2, s + wide / 2, y, y + high, .3, .1)
    for k in range(5) if m.full else ():
        u = s - wide / 2 + wide * (k + .6) / 5.2
        quad(m, f, FOLD, u, u + .07, y, y + high, .305)


def window_band(m, f, s0, s1, sill, high, bay, aprons=(), seed=0, transom=.72, back=-.14):
    """A row of windows between two metres of the wall: glass set back, frames, folded sheets at the bays `aprons`."""
    if not m.full:
        quad(m, f, GLASS, s0, s1, sill, sill + high, .03)
        return
    top = sill + high
    for y, out in ((sill, UP), (top, DOWN)):
        m.face(WALL, [f.p(s0, y, back), f.p(s1, y, back), f.p(s1, y, 0), f.p(s0, y, 0)], out)
    count = round((s1 - s0) / bay)
    start = 0
    for k in range(1, count + 1):                         # neighbouring panes of one tint are one sheet of glass
        tint = lambda j: (j * 7 + j // 3 * 5 + seed * 11) % 13 in (1, 6, 8)
        if k == count or tint(k) != tint(start):
            quad(m, f, CURTAIN if tint(start) else GLASS, s0 + start * bay, s0 + k * bay, sill, top, back)
            start = k
    for y in (sill, sill + high * transom, top - .07):
        quad(m, f, FRAME, s0, s1, y, y + .07, back + .04)
    for k in range(count + 1):
        s = s0 + k * bay
        quad(m, f, FRAME, max(s0, s - .06), min(s1, s + .06), sill, top, back + .045)
    for k in aprons:
        s = s0 + (k + .5) * bay
        apron(m, f, s, sill - .46)
        apron(m, f, s, top - .14)


def layers(m, f, mat, s0, s1, y0, y1, bands):
    """The wall left between the window bands [(sill, height), ...]."""
    low = y0
    for sill, high in [*bands, (y1, 0)]:
        if sill > low:
            m.panel(mat, f.at(s0), f.at(s1), low, sill, u0=(s0 + s1) / 2)
        low = sill + high


def column(m, c, y0, y1, foot=(.3, .32), head=(.42, .62), mat='plaster_worn__b5b0a4'):
    """A concrete column that widens to the canopy."""
    low, high = ([(c[0] + u * half[0], c[1] + v * half[1]) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
                 for half in (foot, head))
    for k in range(4):
        j = (k + 1) % 4
        a, b = low[k], low[j]
        m.face(mat, [(a[0], y0, a[1]), (b[0], y0, b[1]), (high[j][0], y1, high[j][1]), (high[k][0], y1, high[k][1])],
               (a[0] + b[0] - 2 * c[0], 0, a[1] + b[1] - 2 * c[1]))
    m.solid((c[0] - .32, c[1]), (c[0] + .32, c[1]), .32, y0 - 1, y1)


def lattice(m, mat, c, y0, y1, half, top, rows, sides=4, bar=.08):
    """A steel mast or spire: corner posts from `half` to `top` metres from the axis, rings and diagonals."""
    ring = [(math.cos(2 * math.pi * (k + .5) / sides), math.sin(2 * math.pi * (k + .5) / sides)) for k in range(sides)]
    at = lambda k, t: (c[0] + ring[k % sides][0] * (half + (top - half) * t), y0 + (y1 - y0) * t,
                       c[1] + ring[k % sides][1] * (half + (top - half) * t))
    for k in range(sides):
        m.beam(mat, at(k, 0), at(k, 1), bar)
        for r in range(rows) if m.full else ():
            a, b = r / rows, (r + 1) / rows
            m.beam(mat, at(k, a), at(k + 1, a), bar * .7)
            m.beam(mat, at(k + r % 2, a), at(k + 1 - r % 2, b), bar * .6)


def rail(m, points, high=.95, mat='metal_painted__6d3a30'):
    """A handrail through [(x, y, z), ...] on posts."""
    for a, b in zip(points, points[1:]) if m.full else ():
        for lift in (high, high * .5):
            m.beam(mat, (a[0], a[1] + lift, a[2]), (b[0], b[1] + lift, b[2]), .06)
        count = max(1, round(math.dist(a, b) / 1.5))
        for k in range(count + 1):
            p = [u + (v - u) * k / count for u, v in zip(a, b)]
            m.beam(mat, tuple(p), (p[0], p[1] + high, p[2]), .05)
