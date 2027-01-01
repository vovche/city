"""Windows, surrounds, rusticated courses, pilasters and doors of Shevchenka street 15.

A wall is a shevchenka_17_kit.Wall: `s` metres from its left end, heights over the zero of shevchenka_15.py,
`o` metres outwards. Colours: the front of a-shev-15/00 lies in the shade of the sky, its paints are scaled by the
white mouldings beside them.
"""
from dataclasses import dataclass, field

from shevchenka_17_kit import Wall, bars, panel, rail, wire
from sight_kit import Hole, shade

PINK, ROSE, WHITE = 'plaster_worn__d6918a', 'plaster_worn__9a5a5b', 'plaster_worn__e2e0dc'
SASH, WINE, SILL = 'plain__e6e8e8', 'wood_planks__54261f', 'metal_painted__3b3232'
GLASS, ZINC, PIPE = 'glass__3d4a55', 'roof_tin__aab2b6', 'metal_painted__63403c'
SHEET, TEAL, IRON = 'metal_painted__cdd5d1', 'metal_painted__5d8a83', 'metal_painted__3a3230'
BAND = 2.7                                                  # the dark rose ground floor ends here
SUNK, NICHE = .2, .45


@dataclass
class Win:
    """An opening: middle, sill, width, height; `edge`: width of the white surround (0: only a sill)."""
    s: float
    y: float
    w: float
    h: float
    edge: float = .17
    sash: str = SASH
    grid: tuple = ((.36,), (.68,))                          # uprights below the first level, levels
    sill: bool = True


@dataclass
class Piece:
    """A stretch of wall in one plane. `niche`: sunk, with balconies; `vault`: it ends in an arch of the attic."""
    s0: float
    s1: float
    o: float = 0.0
    wins: list = field(default_factory=list)
    niche: bool = False
    vault: bool = False


def window(m, f, v, o):
    """Everything of a window but its hole: surround, sill, sash."""
    left, right, top, e = v.s - v.w / 2, v.s + v.w / 2, v.y + v.h, v.edge
    if not m.full:
        if e:
            corners = [(left - e, v.y - e), (right + e, v.y - e), (right + e, top + e), (left - e, top + e)]
            f.shape(m, WHITE, corners, o + .02)
        return
    if e:
        out = o + .05
        for a, b, c, d in ((left - e, left, v.y - e, top + e), (right, right + e, v.y - e, top + e),
                           (left, right, top, top + e), (left, right, v.y - e, v.y)):
            f.block(m, WHITE, a, b, c, d, o, out, sunk=True)
    elif v.sill:
        f.block(m, SILL if v.y < BAND else WHITE, left - .06, right + .06, v.y - .07, v.y - .005, o, o + .09, sunk=True)
    bars(m, f, v.sash, v.s, v.y, v.w, v.h, v.grid[0], v.grid[1], o - SUNK + .1, .055 if v.sash == SASH else .06)
    if v.sash == WINE and v.grid[1] and v.w < 1.05:         # the old sashes have an upright over the crossbar too
        rail(m, f, WINE, v.s - .03, v.s + .03, v.y + v.h * v.grid[1][0], top - .06, o - SUNK + .03, o - SUNK + .1)
    if v.h > 2:                                             # a door to a balcony: panels under its glass
        f.block(m, v.sash, left + .05, right - .05, v.y + .05, v.y + .72, o - SUNK, o - SUNK + .07, sunk=True)


def holes(f, piece):
    return [Hole(v.s, f.y + v.y, v.w, v.h, back=GLASS, deep=SUNK) for v in piece.wins]


def lattice(m, f, s, y0, y1, half, o):
    """The iron window of a staircase: three leaves of small panes behind one white surround."""
    left, right, deep = s - half, s + half, o - SUNK + .02
    steps = (y0, y0 + (y1 - y0) * .34, y0 + (y1 - y0) * .67, y1)
    for y in steps[1:3]:
        rail(m, f, WINE, left, right, y - .05, y + .05, deep, deep + .09)
    rail(m, f, WINE, s - .04, s + .04, y0, y1, deep, deep + .08)
    for a, b in ((left, left + .05), (right - .05, right)):
        rail(m, f, WINE, a, b, y0, y1, deep, deep + .08)
    for k in range(1, 12) if m.full else ():
        y = y0 + (y1 - y0) * k / 12
        if k % 4:
            wire(m, f, WINE, [(left, y), (right, y)], deep + .02, .022, flat='front')
    for q in (left + half / 2, right - half / 2) if m.full else ():
        wire(m, f, WINE, [(q, y0), (q, y1)], deep + .025, .022, flat='front')


def courses(m, f, piece, gaps, low=.48, high=2.08, count=3):
    """Rusticated courses of the ground floor, left out within the gaps (s0, s1, y0, y1)."""
    step = (high - low) / count
    for k in range(count) if m.full else ():
        y0, y1 = low + step * k + .025, low + step * (k + 1) - .025
        s = piece.s0
        for a, b, _, _ in [g for g in sorted(gaps) if g[2] < y1 and g[3] > y0] + [(piece.s1, piece.s1, 0, 0)]:
            if a - s > .06:
                f.block(m, ROSE, s, a, y0, y1, piece.o, piece.o + .035, sunk=True)
            s = b


def pilaster(m, f, s, wide, y0, y1, o=0.0, head=.26):
    """A flat pilaster with a two-stepped head."""
    f.block(m, WHITE, s - wide / 2, s + wide / 2, y0, y1, o, o + .08, sunk=True)
    if m.full and head:
        f.block(m, WHITE, s - wide / 2 - .04, s + wide / 2 + .04, y1 - head, y1 - head + .07, o, o + .12, sunk=True)
        f.block(m, WHITE, s - wide / 2 - .06, s + wide / 2 + .06, y1 - head * .4, y1, o, o + .15, sunk=True)


def door(m, f, s, y, wide, high, o, mat=WINE):
    """A panelled double door set in an opening (holes: door_hole)."""
    if not m.full:
        return
    deep = o - SUNK + .02
    for side in (-1, 1):
        a, b = sorted((s + side * .015, s + side * wide / 2))
        f.block(m, mat, a, b, y, y + high - .45, deep - .01, deep + .05, sunk=True)
        for c, d in ((.15, .85), (1.0, high - .6)):
            f.block(m, shade(mat, 1.25), a + .1, b - .1, y + c, y + d, deep + .05, deep + .07, sunk=True)
    rail(m, f, mat, s - wide / 2, s + wide / 2, y + high - .45, y + high - .38, deep, deep + .06)


__all__ = ['Wall', 'panel']
