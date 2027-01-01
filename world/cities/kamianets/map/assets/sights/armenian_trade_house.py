"""The house of the Armenian merchant (or priest), now the museum of antiquities, way 193661522, and the foundations of the
church of John the Baptist across the street (armenian_trade_house_ruins.py), way 441584714.

Measured on photographs 03, 06 and 10 inside the outline of the map; heights over the threshold: plinth .5 m, belt 3.8-4.08,
cornice 7.45, eave 7.9, break of the mansard roof 10.2, ridge 13.6. The gateway runs through the western end to the court of the
Armenian bell tower (armenian_church_court.py): photographs 04 and 06 look through it. In 04 the wicket stands open.
The pads of site.json give the ground about it: .4 m under the threshold at the north-western corner, .8 m along the west.
Difference from life: the wicket is .3 m wider.
guess: the southern windows behind the tree of photograph 06, the rubble of the eastern wall under the annex.
"""
import math

from sight_kit import Frame, Hole, Sight, walls
from armenian_church_ground import paved
from armenian_trade_house_gate import arch_ring, gate, portal, wall_lamp
from armenian_trade_house_kit import (BELT, CORNICE, CREAM, DARK_WOOD, EAVE, GATE, OCHRE, PALE, PASSAGE, PLINTH, QUOIN,
                                      RUBBLE, SOUTH_GATE, WHITE, facade_window, quoins, shutters, wall)
from armenian_trade_house_annex import annex
from armenian_trade_house_roof import roof
from armenian_trade_house_ruins import ruins
from armenian_trade_house_yard import court_wall, gateway_floor, pavement

WAY = 193661522
UPPER = (4.93, 1.7)                                            # sill and height of the openings upstairs
THRESHOLD = 57.7                                               # height of the threshold on the map
LAP = .1                                                       # the mouldings of the western wall run round its corners
RECESS = -.12                                                  # the middle of the street front lies behind both ends


def sides():
    """Frames of the north, west, south and east walls."""
    ring = walls(WAY)
    frames = [Frame(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    north = min(frames, key=lambda f: f.n[1])
    k = frames.index(north)
    west, south, east = (frames[(k + i) % 4] for i in (1, 2, 3))
    return north, west, south, east


def mouldings(m, f, y, s0, s1, back=0.0, corners=False):
    """The belt between the storeys and the cornice from s0 to s1; `corners`: it runs round both corners of the house."""
    belt = ((3.8, 3.92, .08), (3.92, 4.02, .13), (4.02, BELT, .2)) if m.full else ((3.8, BELT, .15),)
    top = ((CORNICE, 7.6, .1), (7.6, 7.74, .2), (7.74, EAVE, .34)) if m.full else ((CORNICE, EAVE, .3),)
    for low, high, out in belt + top:
        grow = out if corners else 0
        f.block(m, WHITE, s0 - grow, s1 + grow, y + low, y + high, -LAP if corners else -.2, out + back)


def north_front(m, f, y, foot):
    """The street front. Distances in the lists are metres from its western corner, as in photograph 10."""
    at = lambda s: f.length / 2 - s
    bays = ((0, 5.4, 0), (5.4, 17.6, RECESS), (17.6, f.length, 0))
    upper, lower = (2.44, 6.42, 9.15, 12.57, 15.4, 20.1), (6.42, 9.15, 12.5, 15.2)
    for s0, s1, o in bays:
        holes = [facade_window(m, f, at(c), y + UPPER[0], 1.0, UPPER[1], o, WHITE) for c in upper if s0 < c < s1]
        holes += [shutters(m, f, at(c), y + 1.17, 1.0, 1.8, o) for c in lower if s0 < c < s1]
        if s0 == 0:
            holes.append(Hole(at(GATE[0]), y - .15, GATE[1] + .1, 3.48, .91, back='open', deep=.5))
        if s1 == f.length:
            holes.append(Hole(at(19.8), y + .5, 1.75, 2.65, .55, back=OCHRE, deep=.14))
        wall(m, f, OCHRE, at(s1), at(s0), foot, y + EAVE, o, holes)
        if o == 0 and s1 != f.length:
            f.block(m, OCHRE, at(s1), at(s1) + .1, foot, y + EAVE - .02, -.3, -.02)
        elif o == 0:
            f.block(m, OCHRE, at(s0) - .1, at(s0), foot, y + EAVE - .02, -.3, -.02)
        mouldings(m, f, y, at(s1) - (.03 if s1 == f.length else 0), at(max(s0, LAP)), o)
        f.block(m, PLINTH, at(s1) + .01, at(max(s0, GATE[0] + 1.75)), foot, y + .5, -.2, o + .06)
    deep = -.13 if m.full else .05
    niche = Frame(f.at(at(21), deep), f.at(at(18.6), deep))    # the window in the niche of the eastern bay
    facade_window(m, niche, 0, y + 1.12, .85, 1.75, 0, WHITE, flat=True)
    f.block(m, QUOIN, at(.8), at(.01), foot, y + .62, -.2, .05)   # ashlar between the portal and the corner
    if m.full:
        f.block(m, QUOIN, at(.8), at(.3), y + .62, y + 1.25, -.2, .03)
        f.block(m, 'brick_old__8d5a40', at(.3), at(.03), y + .95, y + 1.3, -.2, .02)
        for c, h, w, t in ((5.15, 5.1, .5, .3), (21.0, 6.0, .6, .28), (21.1, 5.1, .55, .22), (18.4, 5.2, 1.1, .2),
                           (21.9, 4.35, .7, .3)):
            f.block(m, WHITE, at(c) - w / 2, at(c) + w / 2, y + h, y + h + t, -.2, .025)
        quoins(m, f, at(f.length) - .02, 1, y + 4.2, y + CORNICE, .02)
        f.block(m, DARK_WOOD, at(5.12), at(4.5), y + 2.55, y + 3.2, -.1, .04)
        f.block(m, 'plain__b5a37c', at(5.07), at(4.55), y + 2.6, y + 3.15, -.1, .055)
    wall_lamp(m, f, at(GATE[0]), y + 3.55, .8)


def west_front(m, f, y, foot):
    """Plaster over rubble; the plaster below has fallen to the last six metres (photograph 10)."""
    at = lambda s: s - f.length / 2
    holes = [facade_window(m, f, at(c), y + UPPER[0], 1.0, UPPER[1] + .1, 0, DARK_WOOD) for c in (4.8, 11.9)]
    wall(m, f, CREAM, at(0), at(f.length), y - .3, y + EAVE, 0, holes)
    f.block(m, RUBBLE, at(0) - .03, at(8.8), foot, y + 3.85, -.1, .06)
    f.block(m, RUBBLE, at(8.8), at(f.length) - .01, foot, y + .12, -.1, .05)
    mouldings(m, f, y, at(0), at(f.length), 0, True)
    if m.full:
        quoins(m, f, at(f.length), -1, y + 4.2, y + CORNICE, .02)
        for c, h, w, t in ((7.4, 5.7, .55, .9), (9.0, 5.6, .7, .5), (11.6, 2.2, .9, .6)):       # plaster has come off
            f.shape(m, RUBBLE, [(at(c - w / 2), y + h + .1), (at(c + w * .3), y + h - .15), (at(c + w / 2), y + h + t * .6),
                                (at(c), y + h + t), (at(c - w * .45), y + h + t * .8)], .015)
    wall_lamp(m, f, at(8.0), y + 4.25, .72, 1.6)


def south_front(m, f, y, foot):
    """Seen from the court; distances from the western corner (photograph 06)."""
    at = lambda s: s - f.length / 2
    holes = [facade_window(m, f, at(c), y + UPPER[0], 1.0, UPPER[1], 0, DARK_WOOD) for c in (2.76, 7.4, 11.0, 14.75, 18.3)]
    holes += [facade_window(m, f, at(c), y + 1.35, 1.0, 1.75, 0, DARK_WOOD) for c in (7.4, 11.0, 14.75, 18.3)]
    holes.append(Hole(at(SOUTH_GATE[0]), y - .15, SOUTH_GATE[1] + .1, 3.31, .86, back='open', deep=.5))
    wall(m, f, CREAM, at(0), at(f.length), foot, y + EAVE, 0, holes)
    mouldings(m, f, y, at(LAP), at(f.length) + .03)
    arch_ring(m, f, at(SOUTH_GATE[0]), y, SOUTH_GATE[1], 2.3, .8, .42, .12)
    f.block(m, RUBBLE, at(4.65), at(f.length) - .01, foot, y + .75, -.2, .03)
    if m.full:
        for s0, s1, high in ((4.65, 6.3, 2.0), (12.6, 13.9, 1.15), (15.8, 17.4, 1.1), (19.4, f.length - .01, 1.3)):
            f.block(m, RUBBLE, at(s0), at(s1), y + .75, y + high, -.2, .025)
        quoins(m, f, at(0), 1, y + 4.2, y + CORNICE, .02)
        for s in (1.05, 4.85):                                 # guard stones
            m.round_solid(f.at(at(s), .3), .2, y - .5, y + .6)
            c = f.at(at(s), .3)
            m.box(QUOIN, c, f.d, .19, .17, y - .5, y + .42)
            m.box(QUOIN, c, f.d, .12, .11, y + .42, y + .55)


def passage(m, north, south, y):
    """A vaulted way under the western rooms."""
    s0, s1 = (north.length / 2 - s for s in PASSAGE)
    deep = -(math.dist(north.b, south.a) - .5)
    f = north
    if not m.full:
        return
    spring, rise, half, mid = 2.4, .92, (s0 - s1) / 2, (s0 + s1) / 2
    for s, sign in ((s1, 1), (s0, -1)):
        m.face(PALE, [f.p(s, y - .8, -.5), f.p(s, y - .8, deep), f.p(s, y + spring, deep), f.p(s, y + spring, -.5)],
               (f.d[0] * sign, 0, f.d[1] * sign))
    curve = [(mid + half * math.cos(math.pi * k / 10), spring + rise * math.sin(math.pi * k / 10)) for k in range(11)]
    for (u0, h0), (u1, h1) in zip(curve, curve[1:]):
        m.face(PALE, [f.p(u0, y + h0, -.5), f.p(u1, y + h1, -.5), f.p(u1, y + h1, deep), f.p(u0, y + h0, deep)],
               (f.d[0] * (mid - (u0 + u1) / 2), -1, f.d[1] * (mid - (u0 + u1) / 2)))
    inner = Frame(f.at(s0, -.5), f.at(s1, -.5))                # the ends, seen from inside
    inner.wall(m, PALE, -half, half, y - .8, y + 3.36, 0,
               [Hole(mid - (north.length / 2 - GATE[0]), y - .15, GATE[1], 3.42, .85, back='open', deep=.01)])
    other = Frame(f.at(s1, deep), f.at(s0, deep))
    centre = (south.at(-south.length / 2 + SOUTH_GATE[0], -.5))
    shift = (centre[0] - other.c[0]) * other.d[0] + (centre[1] - other.c[1]) * other.d[1]
    other.wall(m, PALE, -half, half, y - .8, y + 3.36, 0, [Hole(shift, y - .15, SOUTH_GATE[1], 3.25, .8, back='open', deep=.01)])


def solids(m, north, west, south, east, foot, top):
    """Outer walls with both arches free, and the sides of the passage."""
    n, s = north.length / 2, south.length / 2
    for f, s0, s1 in ((north, -n, n - GATE[0] - 1.27), (north, n - GATE[0] + 1.27, n), (west, -west.length / 2, west.length / 2),
                      (south, -s, -s + SOUTH_GATE[0] - 1.2), (south, -s + SOUTH_GATE[0] + 1.2, s),
                      (east, -east.length / 2, east.length / 2)):
        m.solid(f.at(s0, -.2), f.at(s1, -.2), .25, foot, top)
    for s0 in PASSAGE:
        o = -.25 if s0 == PASSAGE[0] else .25
        m.solid(north.at(n - s0 - o, -.4), north.at(n - s0 - o, -north_depth(west)), .25, foot, top)


def north_depth(west):
    return west.length - .4


def house(m, grade):
    north, west, south, east = sides()
    ground = paved(grade)
    y = THRESHOLD
    foot = min(grade(*p) for f in (north, west, south, east) for p in (f.a, f.c, f.b)) - 1.0
    north_front(m, north, y, foot)
    west_front(m, west, y, foot)
    south_front(m, south, y, foot)
    east.wall(m, RUBBLE, -east.length / 2, east.length / 2, foot, y + EAVE + .1)
    passage(m, north, south, y)
    gateway_floor(m, north, south, y, ground)
    pavement(m, west, ground)
    portal(m, north, north.length / 2 - GATE[0], y, foot)
    gate(m, north, north.length / 2 - GATE[0], y)
    solids(m, north, west, south, east, foot, y + EAVE)
    roof(m, (north, west, south, east), y)
    annex(m, north, y, grade)
    court_wall(m, y, ground)


SIGHTS = {
    'armenian-trade-house': Sight('Вірменський торговельний будинок', WAY, house, (WAY,)),
    'baptist-church-ruins': Sight('Фундаменти церкви Іоанна Предтечі', 441584714, ruins),
}
