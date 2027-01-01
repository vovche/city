"""Log lodge on the street terrace of the Cleopatra hotel (t_011); its far sides are a guess."""
from cleopatra_parts import SHEET, WOOD
from cleopatra_roof import TILE, tent
from town_kit import DOWN, GLASS, Frame

LOG, BOARD = 'wood_planks__4a2c22', 'wood_planks__553428'
PLACE = (-65.48, -31.05), (-65.63, -34.15)            # behind the fence, from the wall of Troitska 2 northwards
DEEP, WALL, HEAD = 1.4, 1.3, 3.85                     # half depths of the boarded walls and of the upper part, canopy top


def lodge(m, grade):
    """Boarded walls against the neighbour, a canopy that goes on over an open end, a gabled roof above it."""
    f = Frame(*PLACE)
    h, y = f.length / 2, grade(*f.c)
    end = h + 1.4
    f.block(m, LOG, -h, h, y - 1, y + 2.9, -DEEP, DEEP)
    m.solid(f.at(-h), f.at(h), DEEP, y - 1, y + 3)
    canopy(m, f, (-h - .75, end + .35), (-h + .1, h + .35), y, DEEP)
    upper(m, f, h, y)
    for s, o in ((end, DEEP + .65), (h + .1, DEEP + .65), (end, -DEEP - .4)):
        m.beam(WOOD, f.p(s, y - .4, o), f.p(s, y + 2.75, o), .16)
        m.solid(f.at(s - .08, o), f.at(s + .08, o), .08, y - .4, y + 2.75)
    if not m.full:
        return
    for k in range(10):
        t = y - .05 + .28 * k
        f.block(m, BOARD, -h - .08, h + .08, t, t + .24, DEEP - .05, DEEP + .07)
        f.block(m, BOARD, h - .05, h + .07, t, t + .24, -DEEP - .1, DEEP + .02)
    for s in (-h + .1, -.5, .5, h - .1):
        f.block(m, WOOD, s - .09, s + .09, y - .05, y + 2.8, DEEP, DEEP + .13)
    f.block(m, WOOD, h + .1, end + .1, y + 2.6, y + 2.74, DEEP + .57, DEEP + .73)
    for k in range(5):
        s = -h + .1 + (end + h) * k / 4
        f.block(m, BOARD, s - .06, s + .06, y + 2.58, y + 2.72, DEEP, DEEP + .8)


def upper(m, f, h, y):
    """The raised middle: log walls and gables at both ends, a tile roof with dark timber underneath."""
    s0, s1, eave, rise = -h + .3, h + .2, y + 4.12, .95
    f.block(m, LOG, s0, s1, y + 2.8, eave - .02, -WALL, WALL)
    north, south = Frame(f.at(s1, 1), f.at(s1, -1)), Frame(f.at(s0, -1), f.at(s0, 1))
    for g in (north, south):
        g.shape(m, LOG, [(-WALL, eave - .02), (WALL, eave - .02), (0, eave + rise - .02)], 0)
    tent(m, north, eave, WALL, rise, s1 - s0 + .3, .85, .5, LOG)
    if not m.full:
        return
    north.block(m, WOOD, -.55, .55, y + 3.9, y + 4.6, -.05, .1)
    north.wall(m, GLASS, -.45, .45, y + 3.98, y + 4.52, .12)
    for o in (-WALL + .1, WALL - .1):
        m.beam(WOOD, north.p(o, eave - .75, .02), north.p(o, eave - .12, .75), .1)
        north.block(m, WOOD, o - .06, o + .06, eave - .14, eave - .02, -.02, .8)


def canopy(m, f, foot, head, y, deep):
    """The lower roof between two ranges along the wall: four slopes, a gutter board, boards underneath."""
    low = [(foot[0], deep + .9), (foot[1], deep + .9), (foot[1], -deep - .9), (foot[0], -deep - .9)]
    top = [(head[0], 1.3), (head[1], 1.3), (head[1], -1.3), (head[0], -1.3)]
    for i, (p, q) in enumerate(zip(low, low[1:] + low[:1])):
        r, t = top[(i + 1) % 4], top[i]
        side = ((0, 1), (1, 0), (0, -1), (-1, 0))[i]
        out = tuple(f.d[k] * side[0] + f.n[k] * side[1] for k in (0, 1))
        m.face(TILE, [f.p(p[0], y + 2.88, p[1]), f.p(q[0], y + 2.88, q[1]), f.p(r[0], y + HEAD, r[1]), f.p(t[0], y + HEAD, t[1])],
               (out[0], 2, out[1]))
        edge = [f.p(*v) for v in ((p[0], y + 2.72, p[1]), (q[0], y + 2.72, q[1]), (q[0], y + 2.88, q[1]), (p[0], y + 2.88, p[1]))]
        m.face(SHEET, edge, (out[0], 0, out[1]))
    m.face(LOG, [f.p(s, y + 2.72, o) for s, o in low], DOWN)
