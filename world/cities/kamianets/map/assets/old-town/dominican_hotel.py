"""Dominikanska 2-A: the hotel over the park, with timber galleries on its west end (193652292).

st 21, 27, 28, 61 (2014, 2016) show the park front, the street end and the galleries; domm_075 and st 126 (2017, 2025)
show the galleries and the south slope from Starobulvarna. Distances along the park front come from one photograph
(st 28) by perspective, heights from the storeys, within about half a metre. The name on the front is left out.
A guess: the middle of the south slope, what stands under the galleries, how the iron fence ends.
"""
import math

import old_houses
from bastion_kit import fresh
from corner_yard import panel
from court_front import pipe
from front_kit import course
from market_back_kit import foot_of
from old_roofs import Roof
from piatnytska_kit import DARK, bars, railing, row
from pink_parts import Arch
from side_kit import pillar, skirt, slab
from town_kit import GLASS, IRON, Frame, Hole

LIME, GREEN, TRIM = 'plaster_worn__e4e0ba', 'plaster_worn__a3b06c', 'plaster_worn__ece9dc'
TILE, LEDGE, BRICK = 'roof_clay_tile__96523c', 'roof_metal_tile__8c4a38', 'brick_old__b4643f'
OAK, SASH, GUTTER = 'wood_planks__3a2620', 'wood_planks__4a3228', 'metal_painted__33292a'
STONE, CAP, DOOR = 'stone_rubble__94876f', 'plain__45464a', 'wood_planks__8a4f28'
NW, NE, SE, SW = (-133.71, 229.07), (-110.99, 238.49), (-116.9, 250.28), (-138.71, 240.95)
UP, HIGH, REACH = 3.95, 3.75, 2.4                          # the ground floor, the storey over it, depth of the galleries
SLOPE, OVER = .81, .5


def hotel(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    park, west, south, street = Frame(NE, NW), Frame(NW, SW), Frame(SW, SE), Frame(SE, NE)
    foot = foot_of((park, west, street), grade)
    floor = max(grade(*park.at(0, .5)), grade(*street.at(0, .5))) + .3
    up, eave = floor + UP, floor + UP + HIGH
    park_front(m, park, foot, floor, up, eave, grade)
    street_end(m, street, foot, floor, up, eave)
    for f in (south, west):
        h = f.length / 2
        skirt(m, f, STONE, foot, floor)
        row(m, f, GREEN, -h, h, floor, up, (-3.4, 3.0) if f is west else (), floor + .7, 1.1, 1.9, SASH, .12, trim=TRIM)
        row(m, f, LIME, -h, h, up, eave, (-3.6, 3.7) if f is west else (), up + .75, 1.0, 1.5, SASH, .18, trim=TRIM,
            more=[Arch(.2, up + .08, 1.1, 2.15, 0, GLASS, .15)] if f is west else ())
    line = [SE, NE, NW]
    course(m, TRIM, line, (up - .5, up - .3, .1), (up - .3, up - .06, .26))
    course(m, TRIM, line, (eave - .62, eave - .4, .08), (eave - .4, eave - .16, .2))
    for f, turn in ((park, 0), (street, .3)):
        h = f.length / 2 + .02
        slab(m, LEDGE, [f.p(-h, up - .06, .42), f.p(h + turn, up - .06, .42), f.p(h, up + .26, .01), f.p(-h, up + .26, .01)],
             TRIM, .05)
    cover(m, park, west, street, eave)
    galleries(m, west, foot, up, eave, grade)
    fence(m, park, grade)
    for f in (park, west, south, street):
        m.solid(f.a, f.b, .3, foot, eave)


def dress(m, f, holes, hooded):
    """White surrounds: a keystone upstairs, a straight hood downstairs."""
    for x in holes if m.full else ():
        a, b, top = x.s - x.w / 2, x.s + x.w / 2, x.y + x.h
        if hooded:
            f.block(m, TRIM, a - .3, b + .3, top + .16, top + .42, -.03, .12)
            f.block(m, TRIM, a - .4, b + .4, top + .42, top + .54, -.03, .22)
            bars(m, f, x, .1)
        else:
            f.block(m, TRIM, x.s - .1, x.s + .1, top + .04, top + .34, -.03, .12)
            for y in (.12, .42):
                m.beam(IRON, f.p(a - .28, x.y + y, .2), f.p(b + .28, x.y + y, .2), .03)
            for k in range(6):
                s = a - .1 + (x.w + .2) * k / 5
                m.beam(IRON, f.p(s, x.y - .05, .2), f.p(s, x.y + .58, .2), .022)


def park_front(m, f, foot, floor, up, eave, grade):
    h = f.length / 2
    skirt(m, f, STONE, foot, floor)
    low = row(m, f, GREEN, -h, h, floor, up, (3.3, 6.2, 9.3), floor + .55, .95, 2.05, SASH, .2, trim=TRIM,
              more=[Arch(-1.9, floor + .02, 1.5, 2.35, 0, DOOR, .25)])
    high = row(m, f, LIME, -h, h, up, eave, (-7.0, -4.3, 3.3, 9.3), up + .85, .95, 1.4, SASH, .2, trim=TRIM)
    dress(m, f, low, True)
    dress(m, f, high, False)
    for s in (-1.6, 6.2):                                  # the taller ones that open to the floor
        f.block(m, TRIM, s - .68, s + .68, up + .3, up + 2.45, -.03, .05)
        f.block(m, SASH, s - .48, s + .48, up + .45, up + 2.25, -.02, .06)
        for u in (-1, 1):
            f.block(m, GLASS, *sorted((s + u * .04, s + u * .41)), up + .53, up + 2.17, -.02, .07)
        dress(m, f, [Arch(s, up + .6, .95, 1.65, 0)], False)
    f.block(m, TRIM, .85, 1.35, floor, eave - .4, -.03, .06)
    for s in (1.1 - .9, -h + 1.1, h - .7):
        pipe(m, f, s, floor - .3, eave, GUTTER, reach=.4)
    porch(m, f, -1.9, 1.35, floor, up, 1.65)
    for u in (-1, 1):                                       # panes of the door, posts under the porch
        f.block(m, GLASS, *sorted((-1.9 + u * .09, -1.9 + u * .62)), floor + .75, floor + 2.1, -.26, -.2)
        s = -1.9 + u * 1.2
        f.block(m, OAK, s - .07, s + .07, grade(*f.at(s, 1.5)) - .3, up - 1.05, 1.43, 1.57)


def street_end(m, f, foot, floor, up, eave):
    h = f.length / 2
    skirt(m, f, STONE, foot, floor)
    low = row(m, f, GREEN, -h, h, floor, up, (.7, 3.9), floor + .55, .95, 2.05, SASH, .2, trim=TRIM,
              more=[Arch(-3.4, floor + .02, 1.7, 2.6, 0, DOOR, .25)])
    high = row(m, f, LIME, -h, h, up, eave, (-3.4, .5, 3.9), up + .75, .95, 1.5, SASH, .2, trim=TRIM)
    dress(m, f, low, True)
    dress(m, f, high, False)
    porch(m, f, -3.4, 1.4, floor, up, 1.2)
    for s in (-h + .5, h - .4):
        pipe(m, f, s, floor - .3, eave, GUTTER, reach=.4)


def porch(m, f, s, half, floor, up, deep):
    """A tiled gable on iron brackets over a door."""
    top, low = up - .2, up - 1.05
    for u in (-1, 1):
        slab(m, TILE, [f.p(s, top, .02), f.p(s, top, deep), f.p(s + u * half, low, deep), f.p(s + u * half, low, .02)])
        m.beam(IRON, f.p(s + u * (half - .15), low, .06), f.p(s + u * (half - .15), low, deep - .1), .06)
        m.beam(IRON, f.p(s + u * (half - .15), low - .9, .06), f.p(s + u * (half - .15), low, deep - .3), .05)
        for k in range(6) if m.full else ():
            o = .15 + (deep - .3) * k / 5
            m.beam(IRON, f.p(s + u * (half - .15), low - .4, o), f.p(s + u * (half - .15), low, o), .025)
    f.block(m, 'stone_plinth__9d988c', s - 1.0, s + 1.0, floor - 1, floor - .02, .01, .9)


def cover(m, park, west, street, eave):
    """A hipped tile roof that runs on over the galleries, open in the middle of its west slope for a gable."""
    along = lambda p, q: (p[0] + (p[0] - q[0]) / math.dist(p, q) * REACH, p[1] + (p[1] - q[1]) / math.dist(p, q) * REACH)
    r = Roof([along(NW, NE), NE, SE, along(SW, SE)], [(0, 0), (1, SLOPE)], OVER)
    end = min(range(4), key=lambda i: r.sides[i][4][0] * -west.n[0] + r.sides[i][4][1] * -west.n[1])
    s_of = lambda p: (p[0] - west.c[0]) * west.d[0] + (p[1] - west.c[1]) * west.d[1]
    for i, pts in r.faces():
        n, flat = r.sides[i][4], [(x, z) for x, _, z in pts]
        parts = [flat]
        if i == end:
            a, b, back = MID - HALF, MID + HALF, REACH + .15
            mid = r.cut(r.cut(flat, lambda p: s_of(p) - a), lambda p: b - s_of(p))
            parts = [r.cut(flat, lambda p: a - s_of(p)), r.cut(flat, lambda p: s_of(p) - b),
                     r.cut(mid, lambda p: r.inset(i, p) - back)]
        for part in parts:
            for lift, mat, up in ((.04, TILE, 1), (-.08, OAK, -1)):
                m.face(mat, [(x, eave + r.rise(r.inset(i, (x, z))) + lift, z) for x, z in part],
                       (n[0] * .4 * up, up, n[1] * .4 * up))
    edge, low = r.outline(), eave + r.rise(-OVER)
    for a, b in zip(edge, edge[1:] + edge[:1]):
        if abs(s_of(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) > 1:
            m.panel(GUTTER, a, b, low - .12, low + .05)
    face = max(range(4), key=lambda i: r.sides[i][4][0] * park.n[0] + r.sides[i][4][1] * park.n[1])
    end = max(range(4), key=lambda i: r.sides[i][4][0] * street.n[0] + r.sides[i][4][1] * street.n[1])
    spec = {'wall': LIME, 'roof': TILE}
    for i, spots in ((face, (5.4, 10.7, 15.4, 21.4)), (end, (4.0, 9.0))):
        side = r.sides[i]
        for t in spots:
            old_houses.dormer(m, r, spec, side[0], side[3], side[4], t, eave, Hole, .8, 1.45, .85, .95)
    south = Frame(SW, SE)                                  # a broad low dormer over the yard
    south.block(m, LIME, -8.4, -5.2, eave + .9, eave + 3.0, -4.2, -1.6)
    slab(m, TILE, [south.p(-8.8, eave + 2.95, -1.2), south.p(-4.8, eave + 2.95, -1.2), south.p(-4.8, eave + 4.0, -4.6),
                   south.p(-8.8, eave + 4.0, -4.6)])
    top = eave + 6.0 * SLOPE
    for s, o, tall in ((-6.3, -5.4, 1.5), (-1.0, -4.6, .5), (-.2, -7.4, 1.4), (5.0, -7.2, 1.2)):
        m.box(BRICK, park.at(s, o), park.d, .55, .4, eave + 2.2, top + tall)
        m.box(DARK, park.at(s, o), park.d, .45, .42, top + tall - .42, top + tall - .16)
        for u in (-1, 1):
            slab(m, TILE, [park.p(s - .7, top + tall + .4, o), park.p(s + .7, top + tall + .4, o),
                           park.p(s + .7, top + tall - .02, o + u * .55), park.p(s - .7, top + tall - .02, o + u * .55)])


MID, HALF, RISE = 1.1, 2.6, 2.75                           # the gable over the upper balcony


def galleries(m, f, foot, up, eave, grade):
    h, deck = f.length / 2, up + 2.6
    front = REACH + OVER + .1
    f.block(m, OAK, -h, h, up - .18, up, -.02, REACH)       # the lower gallery stands over the terrace
    for s in (-h + .15, -h + 3.3, -.95, 3.1, h - .15):
        head = eave + (.5 if abs(s - MID) < HALF else 0)
        f.block(m, OAK, s - .11, s + .11, grade(*f.at(s, REACH - .2)) - .4, head, REACH - .3, REACH - .08)
        for u in (-1, 1) if m.full else ():
            if abs(s + u * .7) < h:
                m.beam(OAK, f.p(s, eave - .8, REACH - .19), f.p(s + u * .7, eave - .1, REACH - .19), .12)
    f.block(m, OAK, -h, h, eave - .16, eave + .02, REACH - .3, REACH - .08)
    a, b, p, q = -h - .02, h, -h - .75, h + .5              # a skirt of tiles round the foot of the gallery
    slab(m, LEDGE, [f.p(a, up + .1, REACH), f.p(b, up + .1, REACH), f.p(q, up - 1.05, REACH + .85),
                    f.p(p, up - 1.05, REACH + .85)])
    slab(m, LEDGE, [f.p(a, up + .1, .02), f.p(a, up + .1, REACH), f.p(p, up - 1.05, REACH + .85), f.p(p, up - 1.05, .02)])
    railing(m, [f.p(s, up, REACH - .1) for s in (3.1, h - .15)], .95)
    # The upper balcony under the gable, half a storey higher.
    a, b = MID - HALF, MID + HALF
    f.block(m, OAK, a, b, deck - .2, deck, 0, REACH)
    for y in (.3, .6, .95):
        m.beam(OAK, f.p(a, deck + y, REACH - .1), f.p(b, deck + y, REACH - .1), .09)
        for s in (a, b):
            m.beam(OAK, f.p(s, deck + y, .05), f.p(s, deck + y, REACH - .1), .08)
    peak = eave + RISE
    rise = REACH * SLOPE - .06                             # the wall runs on up to the slope over the gallery
    f.shape(m, LIME, [(-h, eave), (h, eave), (h - REACH, eave + rise), (REACH - h, eave + rise)], 0)
    f.shape(m, LIME, [(a, eave - .02), (b, eave - .02), (b, eave + .3), (MID, peak - .05), (a, eave + .3)], .01)
    f.block(m, OAK, MID - .6, MID + .6, deck, deck + 2.15, -.02, .05)
    for u in (-1, 1):
        f.block(m, GLASS, *sorted((MID + u * .05, MID + u * .5)), deck + .3, deck + 2.05, -.02, .07)
    drop = (RISE - .3) / HALF
    for u in (-1, 1):
        e, back, deep = HALF + .4, -(peak - eave) / SLOPE + REACH, REACH - .4
        slab(m, TILE, [f.p(MID, peak, front), f.p(MID, peak, back), f.p(MID + u * e, peak - drop * e, deep - .2),
                       f.p(MID + u * e, peak - drop * e, front)], OAK)
        m.beam(OAK, f.p(MID, peak - .1, front), f.p(MID + u * e, peak - drop * e - .1, front), .1, .2)
    f.shape(m, OAK, [(MID - .8, peak - drop * .8 - .1), (MID + .8, peak - drop * .8 - .1), (MID, peak - .1)], front - .3, .08)


def fence(m, f, grade):
    """Stone piers under grey caps with iron spears between them, along the park front."""
    h, o = f.length / 2, 1.9
    g = Frame(f.at(-h, o), f.at(h, o))
    spots = [-h + .3 + k * (f.length - .6) / 8 for k in range(9)]
    for s in spots:
        pillar(m, *g.at(s), grade(*g.at(s)), 1.75, g.d, .3, STONE, CAP)
        m.solid(g.at(s - .3), g.at(s + .3), .3, grade(*g.at(s)) - .3, grade(*g.at(s)) + 1.8)
    for k, (a, b) in enumerate(zip(spots, spots[1:])):
        if a < -1.9 < b:                                   # the wicket before the door stands open
            continue
        low, high = sorted((grade(*g.at(a)), grade(*g.at(b))))
        g.block(m, STONE, a + .3, b - .3, low - .4, high + .55, -.18, .18)
        panel(m, g, a + .3, b - .3, high + .6, 1.05, 0)
        m.solid(g.at(a), g.at(b), .2, low - .4, high + 1.6)
