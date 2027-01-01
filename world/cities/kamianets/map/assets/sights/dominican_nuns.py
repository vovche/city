"""The church of St Michael of the Dominican nuns with what is left of the convent, way 274562393.

From photographs 03, 04, 06, 07, 08, 11 (2012-2018; built without the scaffolding of 00, 05, 08): one tall nave of grey,
flaking plaster over rubble, flat buttresses, three arched windows above and three square ones below on the south side,
a steep dark sheet roof between two gables, a small eight-sided turret on the ridge nearer to the altar, a many-sided
sacristy under a tin cone in the first bay. The front has pairs of Ionic pilasters round a niche with the upper door, a gable
with scrolls and a shuttered window, a red gate below, and a rusty iron stair to a landing.
Heights come from cameras fitted to photographs 06 and 07: windows 58.5-61.25, eave 64.4, top of the gable 71.
The real yard is level; the ground of the map falls 3.5 m along the nave, so its foot shows more masonry in the west.
guess: the north side of the nave (only its eave is seen, 08), the glazing behind the lower windows.
The bare masonry: dominican_nuns_decay.py; the wings: dominican_nuns_wings.py;
the yard wall and its niche: dominican_nuns_yard.py.
"""
import math

from sight_kit import Hole, Sight
from dominican_nuns_parts import (BACK, BRICK, DAMP, DARK, EAVE, FRONT, GLASS, HALF, IRON, LANDING, LEAF, NORTH, OLD, P, PALE,
                                  PLASTER, REAR, RED_BAR, RIDGE, ROOF, RUBBLE, SHEET, SOUTH, WAY, WET, barrier, bent, foot_of,
                                  patch, pierced, sash, spiral)
from dominican_nuns_decay import front_gable, front_walls, south_bays, south_piers
from dominican_nuns_trim import gate, sacristy, turret
from dominican_nuns_wings import convent
from dominican_nuns_yard import yard

BUTTRESS = ((.85, 1.6), (5.75, 1.6), (9.75, 1.45), (13.6, 1.5))        # metres from the altar end, width
CORNICE = 65.2
SLOPE = (RIDGE - EAVE) / (HALF * .996)


def south_side(m, grade):
    f, foot = SOUTH, foot_of(grade, P[6], P[7])
    x = lambda v: v - f.length / 2
    bays = [x(v) for v in (7.75, 11.65, 15.45)]
    upper = [Hole(s, 58.5, 1.6, 2.75, .75, back=GLASS, deep=.42) for s in bays]
    lower = [Hole(s, 53.95, 1.45, h, a, back=GLASS, deep=.42) for s, h, a in zip(bays, (1.95, 2.5, 1.95), (0, .3, 0))]
    pierced(m, f, OLD, -f.length / 2, f.length / 2, foot, EAVE - .15, 0, upper + lower)
    for h in upper + lower:
        sash(m, f, h.s, h.y, h.w, h.h, .42, 3 if h in upper else 2)
        if m.full:
            f.block(m, PALE, h.s - h.w / 2 - .1, h.s + h.w / 2 + .1, h.y - .12, h.y + .01, -.1, .08)
    for v, w in BUTTRESS:
        f.block(m, PLASTER, x(v) - w / 2, x(v) + w / 2, foot, 63.85, -.1, .38)
        if m.full:                                         # a wider foot and the bands of the capital
            f.block(m, RUBBLE if v > 13 else PLASTER, x(v) - w / 2 - .1, x(v) + w / 2 + .1, foot - .1,
                    54.7 + .3 * math.sin(v), -.08, .47)
            f.block(m, PALE, x(v) - w / 2 - .06, x(v) + w / 2 + .06, 62.95, 63.07, -.1, .44)
            f.block(m, PALE, x(v) - w / 2 - .09, x(v) + w / 2 + .09, 63.5, 63.7, -.1, .47)
    f.block(m, PALE, -f.length / 2 + .02, f.length / 2 - .1, 63.45, 63.78, -.12, .1)
    f.block(m, RUBBLE, x(17.45), f.length / 2, foot, 63.75, -.1, .24)              # the bare corner of the front (06)
    south_bays(m, foot)
    south_piers(m)
    barrier(m, f, foot, EAVE)


def other_sides(m, grade):
    """The north wall and the altar gable, half hidden by the roofs of the convent."""
    foot = foot_of(grade, P[8], BACK, P[6])
    NORTH.wall(m, RUBBLE, -NORTH.length / 2, NORTH.length / 2, foot, EAVE - .15)
    for v, w in BUTTRESS:
        s = NORTH.length / 2 - v
        NORTH.block(m, PLASTER, s - w / 2, s + w / 2, 58.5, 63.85, -.1, .38)
    NORTH.block(m, PALE, -NORTH.length / 2 + .1, NORTH.length / 2 - .1, 63.45, 63.78, -.1, .1)
    f = REAR
    f.wall(m, OLD, -HALF, HALF, foot, EAVE + .2)
    f.shape(m, OLD, [(-HALF, EAVE + .2), (HALF, EAVE + .2), (0, 70.75)], 0, .7)
    patch(m, f, RUBBLE, 1.2, 64.2, 3.4, 2.2)
    patch(m, f, DAMP, -3.4, 63.5, 2.6, 1.6)
    if m.full:                                             # a blocked arched window (03)
        f.shape(m, DAMP, [(1.0, 63.6), (2.5, 63.6), (2.5, 65.4), (2.2, 66.1), (1.75, 66.4), (1.3, 66.1), (1.0, 65.4)], .06)
    rake(m, f, 70.95, EAVE + .25, HALF + .1, .85, -.33)
    for e in (-1, 1):                                      # brick stumps where the gable meets the eave (03, 06)
        f.block(m, BRICK, e * HALF - .45, e * HALF + .45, 63.9, EAVE + .62, -.78, .06)
        f.block(m, SHEET, e * HALF - .5, e * HALF + .5, EAVE + .62, EAVE + .7, -.83, .11)


def rake(m, f, top, low, half, thick, o):
    """The sloping coping of a gable: pale moulding under dark sheet."""
    for e in (-1, 1):
        a, b = (e * half, low), (0, top)
        wide = thick + .02 * (e > 0)
        m.beam(PALE, f.p(*a, o), f.p(*b, o), wide, .3)
        m.beam(ROOF, f.p(a[0], a[1] + .24, o), f.p(b[0], b[1] + .24, o), wide + .1, .07)


def main_roof(m):
    """Two slopes between the gables, which are not quite square to the nave; eaves over the side walls, the turret."""
    over = .5
    low, edge = EAVE - over * SLOPE, HALF + over
    for f, sign in ((SOUTH, 1), (NORTH, -1)):
        a, b = REAR.p(edge * sign, low, -.5), FRONT.p(-edge * sign, low, -.7)
        bent(m, ROOF, a, b, FRONT.p(0, RIDGE, -.7), REAR.p(0, RIDGE, -.5), .16)
        if m.full:                                         # the gutter
            m.beam(IRON, (a[0], low - .13, a[2]), (b[0], low - .13, b[2]), .13)
    a, b = REAR.at(0), FRONT.at(0)
    t = 7.0 / math.dist(a, b)
    turret(m, (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t))


def pilaster_pair(m, s):
    """Two flat pilasters with Ionic heads on one pedestal, entablature broken forward over them."""
    f = FRONT
    for e in (-.58, .58):
        x = s + e
        f.block(m, PLASTER, x - .36, x + .36, 58.6, 63.7, -.05, .22)
        if not m.full:
            continue
        for low, high, grow, o in ((58.6, 58.75, .09, .32), (58.75, 58.85, .05, .27), (63.0, 63.07, .03, .26), (63.55, 63.7, .1,
                                                                                                                .34)):
            f.block(m, PALE, x - .36 - grow, x + .36 + grow, low, high, -.03, o)
        for side in (-1, 1):                               # the scrolls, and the husks between them
            pts = [(x + side * .35 + .15 * math.cos(k * math.pi / 5), 63.4 + .15 * math.sin(k * math.pi / 5)) for k in range(10)]
            f.shape(m, PALE, pts, .36, .2)
            f.shape(m, PLASTER, [(x + side * .35 + (a - x - side * .35) * .5, 63.4 + (b - 63.4) * .5) for a, b in pts], .39, .05)
        f.block(m, PALE, x - .16, x + .16, 63.2, 63.5, -.05, .3)
    f.block(m, PALE, s - 1.08, s + 1.08, LANDING + .04, 58.6, -.05, .34)


def entablature(m):
    """Architrave, frieze and cornice; both step forward over the pilasters and the corners (04)."""
    f = FRONT
    parts = [(-HALF, HALF, 0.0, 0.0), (-HALF - .02, -4.95, .2, .02), (4.95, HALF + .02, .2, .02), (-3.35, -1.15, .22, .04),
             (1.15, 3.35, .22, .04)]
    rows = ((63.7, 63.98, .12), (64.0, 64.55, .05), (64.55, 64.78, .24), (64.78, 64.98, .42), (64.98, CORNICE, .58))
    for s0, s1, more, lift in parts:
        for low, high, o in rows if m.full else ((63.7, 64.55, .1), (64.55, CORNICE, .5)):
            a = s0 - (o if s0 < -HALF + .1 else 0)
            b = s1 + (o if s1 > HALF - .1 else 0)
            f.block(m, PALE if o != .05 else PLASTER, a, b, low + lift * .5, high + lift, -.95 - lift, o + more)


def gable(m):
    f = FRONT
    f.shape(m, OLD, [(-HALF, CORNICE - .1), (HALF, CORNICE - .1), (0, 70.8)], 0, .8)
    rake(m, f, 70.92, CORNICE + .22, HALF + .15, 1.2, -.28)
    if m.full:
        for e in (-1, 1):                                  # a lower band under the coping
            m.beam(PALE, f.p(e * (HALF - .35), CORNICE + .18, -.1), f.p(0, 70.58, -.1), .5 + .02 * (e > 0), .16)
            f.shape(m, PLASTER, [(e * 1.45, CORNICE), (e * 2.05, CORNICE), (e * 2.05, 68.75), (e * 1.45, 69.28)][::e], .1, .15)
            spiral(m, f, PALE, e * 2.85, 66.15, .72, e, .1)
        f.block(m, PALE, -.72, .72, 65.72, 65.88, -.05, .2)
        for e in (-1, 1):
            f.block(m, PLASTER, e * .6 - .1, e * .6 + .1, 65.88, 67.85, -.05, .1)
        arch = [(.7 * math.cos(k * math.pi / 6), 67.85 + .32 * math.sin(k * math.pi / 6)) for k in range(7)]
        f.shape(m, PLASTER, arch + [(a * .71, 67.85 + (b - 67.85) * .45) for a, b in reversed(arch)], .1, .15)
        f.block(m, 'wood_planks__8a6238', -.02, .02, 65.88, 67.95, -.05, .06)
    f.shape(m, 'wood_planks__8a6238', [(-.5, 65.88), (.5, 65.88), (.5, 67.85), (0, 68.0), (-.5, 67.85)], .03)
    patch(m, f, PLASTER, .1, 69.8, 1.2, .7, .045)

def front(m, grade):
    f, foot = FRONT, foot_of(grade, P[7], P[8])
    niche = Hole(0, LANDING + .08, 2.25, 4.2, .4, back='open' if m.full else PLASTER, deep=.3)
    pierced(m, f, OLD, -HALF, HALF, foot, 63.9, 0, [niche])
    if m.full:                                             # the upper door in the back of the niche
        f.wall(m, PLASTER, -1.13, 1.13, LANDING, 62.4, -.3, [Hole(0, LANDING + .08, 1.5, 2.9, .75, back=DARK, deep=.45)])
        f.wall(m, LEAF, -.74, .74, LANDING + .08, 60.16, -.72)
        f.block(m, RED_BAR, -.74, .74, 60.15, 60.25, -.73, -.6)            # over the transom all is dark behind a grille
        for k in range(9):
            f.block(m, IRON, -.7 + k * .165, -.67 + k * .165, 60.25, 60.6, -.69, -.66)
        f.block(m, IRON, -.72, .72, 60.6, 60.64, -.69, -.66)
        f.block(m, RED_BAR, -.04, .04, LANDING + .08, 60.15, -.735, -.68)
    else:
        f.wall(m, LEAF, -.75, .75, LANDING + .08, 60.2, .06)
        f.shape(m, DARK, [(.75 * math.cos(k * math.pi / 6), 60.2 + .83 * math.sin(k * math.pi / 6)) for k in range(7)], .06)
    for e in (-1, 1):
        pilaster_pair(m, e * 2.25)
        a, b = sorted((e * 4.95, e * (HALF + .01)))
        f.block(m, PLASTER if e < 0 else OLD, a, b, foot, 63.72, -.27, .2)
        f.block(m, WET if e > 0 else PLASTER, a - .05, b + .05, foot, 55.4, -.3, .28)
    f.block(m, WET, 4.93, HALF + .03, foot, 59.2, -.24, .23)
    front_walls(m, foot)
    for s, y in ((-1.68, 61.9), (1.7, 61.7), (2.85, 61.8), (-2.9, 59.9)):
        patch(m, f, BRICK, s, y, .6, .75, .245)
    entablature(m)
    gable(m)
    front_gable(m)
    gate(m, grade, foot)
    barrier(m, f, foot, EAVE)


def church(m, grade):
    south_side(m, grade)
    other_sides(m, grade)
    front(m, grade)
    main_roof(m)
    sacristy(m, grade)
    convent(m, grade)
    yard(m, grade)


SIGHTS = {'dominican-nuns-church': Sight('Костел Святого Михаїла (домініканок)', WAY, church, replaces=(WAY,), reach=40)}
