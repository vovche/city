"""The Rolle house, Tatarska street 4: a town house of two storeys with a gateway, OpenStreetMap way 274540425.

Photographs: rolle/00 (2016) and rolle/04 (2015) show the same side, the long one on Tatarska street, from the gap south
of the house across the street. A camera was fitted to each on the mapped 20.7 m: both stand in that gap, and every window
comes out of both within two pixels. Seven openings upstairs, six windows and an arched gateway below, a glazed balcony
over the third from the right, 1.3 m deep; pilasters with cut joints, a belt, a deep cornice, a low roof that the street
does not see. The gateway leads to the notch in the back of the mapped outline. State of 2016.
rolle/01 (2025) carries the same address but shows another house: three storeys, a square passage, no balcony, a grey
house built against it. It fits neither this side nor the back, and is left out.
guess: the whole yard side, the wing behind and its lean-to roof, the pitch of the roof, the blank ends. In the
photographs the gate is shut; here its right leaf stands open, so that the yard can be reached.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from rolle_house_balcony import balcony
from rolle_house_parts import (BROWN, CREAM, DIM, LOWER, PLASTIC, RUST, SILT, SOOT, STONE, TIN, TRIM, UPPER, WHITE, WINE, Wall,
                               cellar_hatch, damp, gas_pipe, gate, grass, opening, paving, sheet, surround)
from rolle_house_roof import aerials, chimneys, dish
from sight_kit import Frame, Sight, walls

WAY = 274540425
Y = 42.2                                                    # zero of the heights below: the foot of the front at the gateway
BELT, EAVES = 4.0, 8.95
PITCH, RIDGE = .29, -5.5
GATE, GATE_WIDE, CROWN = 18.57, 2.9, 3.6                     # middle and width of the gateway, top of its arch


def corners():
    """The mapped corners by name, in the order of the outline from the south end of the front."""
    near = {'se': (-54.1, -307.6), 'ne': (-45.6, -326.4), 'nw': (-55.5, -330.8), 'notch': (-56.9, -327.6),
            'wing_n': (-62.1, -329.8), 'wing_s': (-65.9, -321.3), 'inner': (-61.2, -319.2), 'sw': (-64.4, -312.2)}
    return {k: min(walls(WAY), key=lambda p: math.dist(p, q)) for k, q in near.items()}


def street_front(m, front):
    """Metres from the south end; sills, heads and widths as measured in both photographs."""
    foot = front.foot
    lower = [opening(m, front, *row) for row in (
        (2.0, 1.43, 1.08, 1.73, 'old', WINE), (4.12, 1.43, 1.05, 1.73, 'old', WINE), (6.24, 1.43, 1.02, 1.72, 'single', PLASTIC),
        (9.41, 1.47, 1.02, 1.68, 'tee', PLASTIC), (11.98, 1.47, .97, 1.67, 'tee', PLASTIC),
        (14.79, 1.52, .94, 1.62, 'tee', PLASTIC))]
    lower += front.archway(m, GATE, GATE_WIDE, CROWN, .42, .6)
    front.panel(m, LOWER, 0, front.length, foot, BELT, lower)
    upper = [opening(m, front, *row) for row in (
        (1.97, 5.47, 1.15, 1.93, 'old', BROWN), (4.05, 5.47, 1.16, 1.93, 'old', BROWN), (6.18, 5.47, 1.14, 1.91, 'old', BROWN),
        (9.31, 5.46, 1.04, 1.86, 'tee', PLASTIC), (14.79, 5.46, 1.02, 1.82, 'tee', PLASTIC),
        (18.49, 5.46, 1.98, 1.76, 'three', PLASTIC))]
    front.panel(m, UPPER, 0, front.length, BELT, EAVES, upper)
    for s, wide, high, paint in ((1.97, 1.15, 1.93, TRIM), (4.05, 1.16, 1.93, TRIM), (6.18, 1.14, 1.91, TRIM),
                                 (9.31, 1.04, 1.86, WHITE), (14.79, 1.02, 1.82, WHITE), (18.49, 1.98, 1.76, WHITE)):
        surround(m, front, paint, s, 5.46, wide, high)
    for s, wide, y in ((6.24, 1.02, 1.43), (9.41, 1.02, 1.47), (11.98, .97, 1.47), (14.79, .94, 1.52)) if m.full else ():
        front.block(m, WHITE, s - wide / 2 - .06, s + wide / 2 + .06, y - .06, y + .02, -.05, .07)
    for s, wide in ((2.0, 1.08), (4.12, 1.05)) if m.full else ():
        front.block(m, SOOT, s - wide / 2 - .05, s + wide / 2 + .05, 1.39, 1.45, -.05, .06)


def mouldings(m, front):
    """The belt, the cornice and the pilasters with cut joints, which stand on the belt."""
    end = front.length
    front.moulding(m, CREAM, [(0, 3.86), (.06, 3.9), (.06, 3.98), (.13, 4.03), (.13, 4.1), (0, 4.15)])
    front.moulding(m, CREAM, [(0, 8.3), (.06, 8.34), (.06, 8.42), (.12, 8.46), (.12, 8.56), (.17, 8.62), (.3, 8.8), (.35, 8.84),
                              (.35, 8.95), (0, 8.97)])
    for s0, s1 in ((-.045, .42), (16.45, 17.2), (end - .56, end + .045)):
        front.block(m, DIM if m.full else CREAM, s0 + .022, s1 - .022, 4.12, 8.36, -.05, .025)
        for k in range(10) if m.full else ():
            front.block(m, CREAM, s0, s1, 4.17 + .42 * k, 4.17 + .42 * k + .39, -.05, .05)
    front.block(m, SILT, -.03, 12.2, front.foot, .38, -.1, .09)  # the plinth: painted brown, bare towards the gateway
    front.block(m, STONE, 12.2, 17.0, front.foot, .43, -.1, .075)


def passage(m, front, back):
    """The way under the house: walls, ceiling, the inner faces of both arches. The ground itself is its floor."""
    s0, s1, o0, o1, foot = GATE - 1.6, GATE + 1.55, -.6, -10.2, front.foot
    top = CROWN + .12
    for a, b in ((s0, s1), (s1, s0)):                        # each wall is seen from inside
        near, far = (front.at(a, o1), front.at(a, o0)) if a == s1 else (front.at(a, o0), front.at(a, o1))
        m.panel(DIM, near, far, Y + foot, Y + top)
    for o, (a, b), wide in ((o0, (s1, s0), GATE_WIDE), (o1, (s0, s1), 2.6)):
        wall = Wall(front.at(a, o), front.at(b, o), Y, foot)
        middle = abs(a - (GATE if o == o0 else GATE + .08))
        arch = wall.hole(middle, foot, wide, CROWN - foot, arch=.42, back='open', deep=0)
        wall.panel(m, DIM, 0, wall.length, foot, top, [arch])
    m.lid(DIM, [front.at(s, o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))], Y + top, (0, -1, 0))


def yard_side(m, grade, wall):
    """guess: plain plaster with the windows of the street front; the ground lies one to two metres lower here."""
    notch, foot = wall['notch'], wall['notch'].foot
    exit_at = notch.length - (GATE + .08 - 17.05)
    notch.panel(m, LOWER, 0, notch.length, foot, 9.17, [
        *notch.archway(m, exit_at, 2.6, CROWN, .42, .58),
        opening(m, notch, exit_at, 5.46, 1.04, 1.8, 'tee', PLASTIC)])
    west = wall['west']
    door = grade(*west.at(2.2, .3)) - Y + .18
    west.panel(m, LOWER, 0, west.length, foot, 9.02, [
        *(opening(m, west, s, 5.46, 1.05, 1.8, 'old', BROWN) for s in (2.2, 5.3)),
        opening(m, west, 5.3, 1.45, 1.05, 1.7, 'old', WINE), opening(m, west, 2.2, door, 1.1, 2.15, 'door', BROWN)])
    west.block(m, STONE, 1.4, 3.0, door - 1.2, door - .02, -.1, .9)
    wall['wing_n'].panel(m, LOWER, 0, wall['wing_n'].length, foot, 7.5, [
        opening(m, wall['wing_n'], 2.9, y, 1.0, h, 'tee', PLASTIC) for y, h in ((1.45, 1.7), (5.2, 1.7))])
    wing = wall['wing_w']
    wing.panel(m, LOWER, 0, wing.length, foot, 7.5, [
        *(opening(m, wing, s, y, 1.05, 1.7, 'old', paint) for s in (1.7, 4.7, 7.7) for y, paint in ((1.45, WINE), (5.2, BROWN))),
        *(opening(m, wing, s, -.75, .7, .5, 'single', BROWN) for s in (1.7, 7.7))])
    wall['wing_s'].panel(m, LOWER, 0, wall['wing_s'].length, foot, 7.5)
    for name in ('wing_n', 'wing_w', 'wing_s', 'west', 'notch'):
        f = wall[name]
        ends = [(-.02, f.length + .02)] if name != 'notch' else [(-.02, exit_at - 1.32), (exit_at + 1.32, f.length + .02)]
        for s0, s1 in ends:
            f.block(m, STONE, s0, s1, foot, -.9, -.1, .05)


def roofs(m, front, wall, p):
    """A low tin gable roof between a fire wall in the south and an open verge in the north, a lean-to over the wing."""
    end, y = front.length, lambda o: EAVES + .07 + (.42 - o) * PITCH if o > RIDGE else EAVES + .07 + (o + 11.42) * PITCH
    top = y(RIDGE)
    for o in (.42, -11.75):
        sheet(m, TIN, [front.p(s, h, q) for s, h, q in ((.3, y(o), o), (end + .14, y(o), o), (end + .14, top, RIDGE),
                                                        (.3, top, RIDGE))], .06)
    south, north = wall['south'], wall['north']
    south.panel(m, UPPER, 0, south.length, south.foot, 8.9)
    gable = [(0, 8.9), (south.length, 8.9), (south.length, 9.3), (south.length + RIDGE, top + .3), (0, 9.35)]
    south.shape(m, UPPER, gable, 0, .36)
    for (s0, y0), (s1, y1) in zip(gable[2:], gable[3:]):      # a tin coping
        sheet(m, TIN, [south.p(s, h + .05, o) for s, h, o in ((s0, y0, .05), (s1, y1, .05), (s1, y1, -.41), (s0, y0, -.41))], .04)
    front.block(m, UPPER, .02, .42, 8.98, 9.4, -.55, .04)
    front.block(m, TIN, -.03, .48, 9.4, 9.45, -.6, .1)
    north.panel(m, UPPER, 0, north.length, north.foot, 8.9)
    north.shape(m, UPPER, [(0, 8.9), (north.length, 8.9), (north.length, 9.12), (-RIDGE, top - .06), (0, 9.08)], 0)
    front.block(m, TIN, 16.2, end + .16, 9.0, 9.16, -.6, .38)
    # The wall over the lean-to, the lean-to and the ends of the wing under it.
    over = Wall(p['notch'], p['inner'], Y, 7.4)
    over.panel(m, LOWER, 0, over.length, 7.4, 9.0)
    over.shape(m, LOWER, [(0, 9.0), (over.length, 9.0), (over.length, 9.03), (0, 9.17)], 0)
    lean = lambda o: 8.62 + (o + 11) * .18
    sheet(m, TIN, [front.p(s, lean(o), o) for s, o in ((7.35, -10.85), (17.35, -10.85), (17.35, -16.85), (7.35, -16.85))], .06)
    for f, high, s in ((wall['wing_n'], 0, 0), (wall['wing_s'], 1, wall['wing_s'].length)):
        ends = [(0, 7.5), (f.length, 7.5), (f.length, lean(-16.42) - .04), (0, lean(-10.78) - .04)]
        if high:
            ends = [(0, 7.5), (f.length, 7.5), (f.length, lean(-11.27) - .04), (0, lean(-16.42) - .04)]
        f.shape(m, LOWER, ends, 0)
    wall['wing_w'].panel(m, LOWER, 0, wall['wing_w'].length, 7.5, lean(-16.42) - .05)


def drains(m, front, grade):
    """Two rust-brown pipes on the front, the southern one broken off at a metre, the zinc gutter over its northern half."""
    north = front.length - .3
    for s, top, low in ((.46, 8.3, 1.1), (north, 8.75, grade(*front.at(north, .15)) - Y + .12)):
        front.tube(m, RUST, [(s, low, .15), (s, 3.75, .15), (s, 3.95, .24), (s, 4.2, .24), (s, 4.4, .15), (s, top - .5, .15),
                             (s, top - .1, .42 if top > 8.5 else .22)], .12)
        front.block(m, TIN, s - .13, s + .13, top - .1, top + .17, .1, .5 if top > 8.5 else .3)
    front.block(m, TIN, 9.8, front.length + .1, 8.88, 9.0, .38, .5)


def solids(m, front, wall):
    """Nobody walks through the walls; the gateway stays free."""
    s0, s1 = GATE - 1.45, GATE + 1.45
    front.solid(m, 0, s0 - .02, 9)
    front.solid(m, s1, front.length, 9)
    for s in (s0 - .28, s1 + .28):
        m.solid(front.at(s, 0), front.at(s, -10.78), .25, Y + front.foot, Y + 9)
    m.solid(front.at(s0, -5.4), front.at(s1, -5.4), 5.4, Y + CROWN + .1, Y + 9)
    for name in ('north', 'wing_n', 'wing_w', 'wing_s', 'west', 'south'):
        wall[name].solid(m, 0, wall[name].length, 9 if 'wing' not in name else 7.5)


def build(m, grade):
    p = corners()
    foot = min(grade(*q) for q in p.values()) - 1.0 - Y
    lines = {'north': ('ne', 'nw'), 'notch': ('nw', 'notch'), 'wing_n': ('notch', 'wing_n'), 'wing_w': ('wing_n', 'wing_s'),
             'wing_s': ('wing_s', 'inner'), 'west': ('inner', 'sw'), 'south': ('sw', 'se')}
    wall = {k: Wall(p[a], p[b], Y, foot) for k, (a, b) in lines.items()}
    front = Wall(p['se'], p['ne'], Y, foot)
    street_front(m, front)
    mouldings(m, front)
    balcony(m, front)
    roofs(m, front, wall, p)
    yard_side(m, grade, wall)
    chimneys(m, front)
    drains(m, front, grade)
    solids(m, front, wall)
    grass(m, front, grade)
    if m.full:
        passage(m, front, wall['notch'])
        gate(m, front, grade, GATE, GATE_WIDE)
        gas_pipe(m, front)
        damp(m, front)
        cellar_hatch(m, front)
        aerials(m, front)
        dish(m, front)
        paving(m, front, grade, GATE)


SIGHTS = {'rolle-house': Sight('Будинок Юзефа Антонія Роллє', WAY, build, replaces=(WAY,), reach=40)}
