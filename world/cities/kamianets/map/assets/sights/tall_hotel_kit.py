"""Colours, the frame of the tower and its balcony fronts for the tall hotel (tall_hotel.py).

The tower has its own metres: u runs south along the western front, v out to the west; u = v = 0 is the northern end
of the main front. Heights are those of the town.
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import Side
from sight_kit import Hole

CREAM, PANEL, GREY = 'plaster_worn__e3dcc2', 'plaster_worn__e6e0ca', 'plaster_worn__d6cfc2'
RECESS, MID, PLAIN = 'plaster_worn__bdb5a4', 'plaster_worn__a5a6a1', 'plaster_worn__dbd5ca'
TAN, STONE, STUCCO = 'plaster_worn__d6c6a0', 'stone_plinth__8f7f66', 'plaster_worn__e0d5b2'
WEB, FIN, CAP = 'metal_painted__5c7890', 'metal_painted__a1b0bb', 'metal_painted__40505d'
CURTAIN, SHADED, UNIT = 'glass__a9afb0', 'glass__838d92', 'metal_painted__dcdcd6'
GLASS, FRAME, EDGE = 'glass__59646c', 'plain__e4e3dd', 'metal_painted__6d675c'
ROOF, STEEL = 'plain__57564f', 'metal_painted__b9bdbf'
ORIGIN, U, V = (946.64, -245.85), (-.0294, .99957), (-.99957, -.0294)
SLAB, FLOOR = 95.03, 3.18                            # underside of the lowest balcony, height of a storey
DEEP, WEB_O = 1.3, -1.0                              # the window walls and the blue webs behind the front


def spot(u, v):
    return ORIGIN[0] + U[0] * u + V[0] * v, ORIGIN[1] + U[1] * u + V[1] * v


def level(k):
    return SLAB + FLOOR * k


def side(u0, v0, u1, v1):
    """A wall of the tower with its outside at +v when u grows, at +u when v falls, and so on round the ring."""
    return Side(spot(u0, v0), spot(u1, v1))


def frame(m, f, s, y, w, h, o, mullions=(0.0,)):
    """White bars round a pane and across it."""
    if not m.full:
        return
    for k in (-1, 1):
        quad(m, f, FRAME, s + k * (w / 2 - .04) - .04, s + k * (w / 2 - .04) + .04, y, y + h, o)
    for low in (y, y + h - .08):
        quad(m, f, FRAME, s - w / 2, s + w / 2, low, low + .08, o + .01)
    for t in mullions:
        quad(m, f, FRAME, s + t * w - .035, s + t * w + .035, y, y + h, o)


def window(m, f, s, y, w, h, wall=0.0, mullions=(0.0,), glass=GLASS, sill=True):
    """A sunk window with a frame and a sill; returns the hole for the wall."""
    frame(m, f, s, y, w, h, wall - .13, mullions)
    if m.full and sill:
        f.block(m, STEEL, s - w / 2 - .05, s + w / 2 + .05, y - .05, y + .02, wall - .1, wall + .07)
    return Hole(s, y, w, h, back=glass, deep=.18)


def plain_wall(m, f, mat, y0, y1, places, rows, size=(1.4, 1.6), s0=0.0, s1=None):
    """A flat wall with a window at every place of every row."""
    s1 = f.length if s1 is None else s1
    holes = [window(m, f, s, y, *size) for y in rows for s in places]
    f.panel(m, mat, s0, s1, y0, y1, holes, edge=mat)


def cope(m, f, mat, y, s0=0.0, s1=None, thick=.25, high=.6):
    """The back of a parapet and its thin metal cover."""
    s1 = f.length if s1 is None else s1
    if m.full:
        f.block(m, mat, s0 + .02, s1 - .02, y - high, y - .01, -thick, -.03)
    f.block(m, EDGE, s0, s1, y - .01, y + .06, -thick - .03, .05)


def room(m, f, s0, s1, first, last, y0, y1):
    """The wall behind the balconies of one room: a window and a door on every storey, wide windows below `first`."""
    holes, under, foot, wide = [], [], level(first) + .1, s1 - s0
    for k in range(-1, last):
        y, door = level(k) + .2, k >= first
        if not door:
            under.append(wide_window(m, f, (s0 + s1) / 2, y + .95, wide * .82, 1.7))
            if first and k == first - 1:
                conditioner(m, f, s0 + wide * .38, y + .22)
            continue
        if not m.full:
            holes.append(Hole((s0 + s1) / 2, y + 1.4, wide * .72, 1.3, back=GLASS))
            continue
        pane, way = wide * .56, s0 + wide * .79
        holes.append(window(m, f, s0 + .15 + pane / 2, y + .95, pane, 1.7, -DEEP, glass=SHADED, sill=False))
        frame(m, f, way, y + .05, .72, 2.6, -DEEP - .13, ())
        holes.append(Hole(way, y + .05, .72, 2.6, back='glass__39434a', deep=.18))
    f.panel(m, GREY, s0, s1, y0, foot, under, o=-DEEP, edge=GREY)
    f.panel(m, RECESS, s0, s1, foot, y1, holes, o=-DEEP, edge=RECESS)


def wide_window(m, f, s, y, w, h):
    """A curtained window in three parts with a darker sash in the middle."""
    if m.full:
        quad(m, f, GLASS, s - w / 6, s + w / 6, y, y + h, -DEEP - .155)
    return window(m, f, s, y, w, h, -DEEP, (-1 / 6, 1 / 6), CURTAIN)


def conditioner(m, f, s, y):
    """The white box of an air conditioner under a window."""
    if not m.full:
        return
    f.block(m, UNIT, s - .4, s + .4, y, y + .6, -DEEP - .01, -DEEP + .3)
    turns = [math.pi * k / 5 for k in range(10)]
    m.face(MID, [f.p(s - .1 + .22 * math.cos(t), y + .3 + .22 * math.sin(t), -DEEP + .32) for t in turns], f.out)


def attic(m, f, s0, s1, y0, y1, strips):
    """The tall blank panel over a room; beside a blue fin it leaves room for a narrow window (-1 left, 1 right)."""
    a, b = s0 + (.45 if -1 in strips else 0), s1 - (.45 if 1 in strips else 0)
    f.block(m, PANEL, a, b, y0, y1, -1.25, 0)
    f.block(m, EDGE, a, b, y1, y1 + .06, -1.27, .04)
    for s, lap in ((s0, -1), (s1 - .45, 1)):
        if lap in strips:
            f.panel(m, PANEL, s, s + .45, y0, y1, [Hole(s + .225, y1 - 3.2, .38, 1.9, back='glass__39434a', deep=.15)],
                    o=-.3, edge=PANEL)
            m.lid(PANEL, [f.at(s, -.3), f.at(s + .45, -.3), f.at(s + .45, -1.25), f.at(s, -1.25)], y1 - .02)
            m.lid(RECESS, [f.at(s, -.3), f.at(s + .45, -.3), f.at(s + .45, -1.25), f.at(s, -1.25)], y0, (0, -1, 0))
    if m.full:
        for y in (y0 + 1.65, y0 + 3.3):                   # joints of the slabs
            quad(m, f, MID, a, b, y, y + .025, .022)


def balcony(m, f, s0, s1, y):
    """A floor slab and its blank parapet 1.6 m high."""
    if not m.full:
        f.block(m, PANEL, s0, s1, y, y + 1.58, -.14, 0)
        return
    f.block(m, RECESS, s0, s1, y + .02, y + .2, -DEEP + .01, -.13)
    f.block(m, PANEL, s0, s1, y, y + 1.52, -.14, 0)
    f.block(m, STEEL, s0, s1, y + 1.52, y + 1.6, -.2, .05)


def fin(m, f, s0, s1, y0, y1):
    f.block(m, FIN, s0, s1, y0, y1 + .2, -DEEP - .02, .12)
    f.block(m, CAP, s0 - .04, s1 + .04, y1 + .2, y1 + .3, -DEEP, .18)


def web(m, f, s0, s1, y0, turn, y1):
    """The strip between two fins, a metre behind the front: dark blue beside the balconies, pale under them (from
    `turn` down); the narrow strips are pale all the way."""
    f.block(m, FIN, s0, s1, y0, turn, WEB_O - .35, WEB_O)
    f.block(m, WEB if s1 - s0 > .9 else FIN, s0, s1, turn, y1 + .2, WEB_O - .35, WEB_O)
    f.block(m, CAP, s0, s1, y1 + .2, y1 + .3, WEB_O - .37, WEB_O + .06)


def front(m, f, bays, fins, webs, first, last, y0, top):
    """A front of balconies: `bays` are [([edges of the rooms], strips)], balconies from storey `first` up to `last`,
    the blank attic over it, blue fins and webs between the bays."""
    head = level(last)
    for edges, strips in bays:
        for k, (s0, s1) in enumerate(zip(edges, edges[1:])):
            room(m, f, s0, s1, first, last, y0, head + .1)
            mine = [q for q in strips if k == (0 if q < 0 else len(edges) - 2)]
            attic(m, f, s0, s1, head, top, mine)
        for s in edges[1:-1]:
            f.block(m, MID, s - .08, s + .08, level(first) + .06, top + .02, -DEEP - .02, .06)
            f.block(m, PANEL, s - .06, s + .06, y0, level(first), -DEEP - .02, -DEEP + .3)
        for k in range(first, last):
            balcony(m, f, edges[0], edges[-1], level(k))
        if m.full:                                       # the ceiling of the top balcony
            f.block(m, RECESS, edges[0], edges[-1], head + .02, head + .2, -DEEP + .01, -1.24)
    for s0, s1 in fins:
        fin(m, f, s0, s1, level(first), top)
        f.panel(m, GREY, s0, s1, y0, level(first) + .1, o=-DEEP)
    for s0, s1 in webs:
        web(m, f, s0, s1, y0, level(first) - .25, top)
