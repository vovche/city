"""The street front of the college of food industry: 107.5 m, pale plaster over a foot of rubble.

From photographs 02 and 04 (May 2016), measured with fitted cameras: windows of 1.0 x 2.1 and 1.0 x 1.7 m at 3.65, 9.9
and 14.95 m from the southern corner; the projecting middle part from 53.9 to 76.7 m with seven axes, white rusticated
piers beside the first and the last one, joints in the yellow fields, fluted lintels, arched upper windows in broad
white arches over sunk aprons, dentils, a higher eave and a curved gable over its middle; north of it a door with a
hood and an open dark-red leaf, then nine axes 2.65 m apart; south of the middle part an angular porch roof, 7.2 m
over the zero line: its northern end, its slope and, by the lines of its name, its middle and width are measured from
the camera of 02.
guess: the axes between 15 and 52 m, the doors, the posts and the southern end of the porch, half of the gable.
"""
import math

import food_college_letters as letters
from food_college_parts import (BROWN, CORNICE, EAVE, FRAMING, LEAD, PALE, RUBBLE, WHITE, ZINC, eaves, pipe,
                                sweep, terrain_strip, window)
from sight_kit import Hole

FOOT, MID = 4.72, (53.9, 76.7)
SOUTH = (3.65, 9.9, 14.95, 19.6, 24.3, 29.0, 33.7, 38.4, 43.1, 52.35)
NORTH = tuple(81.05 + 2.65 * k for k in range(9))
AXES = (56.1, 59.7, 62.5, 65.3, 68.1, 70.9, 74.5)
PIERS = ((53.9, 55.1), (57.1, 58.3), (72.3, 73.5), (75.5, 76.7))
PORCH, DOOR, FACE = 48.98, 78.55, .16
HIGH, SIDE = 1.45, 'plaster_worn__dfd9b4'                    # the middle part is this much higher
ARCH_Y, ARCH_R = 11.62, .5
RED_LEAF = 'metal_painted__6a2a22'
PANEL, UNDER = 'plain__d3d6da', 'plain__a99c90'
ASPHALT, GRASS = 'floor_stone_plinth__716f6c', 'green_lawn'


def front(m, w, grade):
    """The whole wall from the southern corner to the northern one."""
    plain_part(m, w, 0, MID[0], SOUTH)
    plain_part(m, w, MID[1], w.length, NORTH)
    middle(m, w)
    gable(m, w)
    side_door(m, w, grade)
    porch(m, w, grade)
    foot(m, w, grade)
    for s in (.45, 12.7, 26.6, 40.7, 53.6, 85.1, 95.75, w.length - .3):
        low = w.ground(grade, s) + .15
        pipe(m, w, s, max(FOOT - 1.2, low) if s < 20 else low, o=.08)
    for s in (61.1, 69.5):
        pipe(m, w, s, w.ground(grade, s) + .15, o=FACE, top=EAVE + HIGH - .1, out=OUT)


BACK, OUT = 14.45, .95                                      # how deep the higher part is, how far its eave stands out


def plain_part(m, w, s0, s1, axes):
    """Plaster between two mouldings, windows in white surrounds."""
    low = [window(m, w, s, 4.88, 1.0, 2.1, BROWN, trim=True) for s in axes]
    up = [window(m, w, s, 9.88, 1.0, 1.7, BROWN, trim=True) for s in axes]
    if s0 < PORCH < s1:
        up.append(window(m, w, PORCH, 9.88, 1.0, 1.7, BROWN, trim=True))
        low.append(Hole(PORCH, 3.95, 1.9, 2.75, back='glass__2a3238', deep=.34))
    if s0 < DOOR < s1:
        up.append(window(m, w, DOOR, 9.88, 1.0, 1.7, BROWN, trim=True))
        low.append(Hole(DOOR, 4.12, 1.3, 2.35, back='wood_planks__3c2620', deep=.34))
    bottom = 3.9 if any(h.y < 4.5 for h in low) else FOOT
    w.plane(m, PALE, s0, s1, bottom, 8.9, low)
    w.plane(m, PALE, s0, s1, 8.9, 12.5, up)
    w.block(m, FRAMING, s0, s1, 9.68, 9.8, -.01, .07)       # the thin course under the upper sills


def foot(m, w, grade):
    """Rubble under a white strip, down into the ground, with gaps at the two doors."""
    gaps = [(PORCH - .95, PORCH + .95), (DOOR - .65, DOOR + .65)]
    marks = [0, *gaps[0], *MID, *gaps[1], w.length]
    for s0, s1 in ((marks[0], marks[1]), (marks[2], marks[3]), (marks[3], marks[4]), (marks[4], marks[5]),
                   (marks[6], marks[7])):
        o = FACE if s0 == MID[0] else 0
        low = min(w.ground(grade, s0 + (s1 - s0) * k / 6) for k in range(7)) - 1.1
        steps = max(1, round((s1 - s0) / 9)) if m.full else 1
        for k in range(steps):
            a, b = (s0 + (s1 - s0) * q / steps for q in (k, k + 1))
            w.plane(m, RUBBLE, a, b, low, FOOT, o=o + .1)
        w.block(m, FRAMING, s0, s1, FOOT - .02, FOOT + .09, o - .02, o + .14)
        for s in (s0, s1):                                  # the ends of the rubble at doors and corners
            a, b = (s - .02, s + .015) if s == s1 else (s - .015, s + .02)
            w.block(m, RUBBLE, a, b, low, FOOT - .03, -.3, o + .098)
    for s0, s1 in gaps:
        w.plane(m, RUBBLE, s0, s1, w.ground(grade, PORCH) - 1.5, 4.0, o=-.02)


def fields(y0, y1, reach):
    """The free stretches of the middle part between its piers and what surrounds the windows (`reach` to each side)."""
    marks = [MID[0]]
    for a, b in sorted([*PIERS, *((s - reach, s + reach) for s in AXES if reach)]):
        marks += [a, b]
    marks.append(MID[1])
    return [(a, b) for a, b in zip(marks[::2], marks[1::2]) if b - a > .1]


def courses(m, w, y0, y1, count, reach):
    """Yellow courses with sunk joints; `reach(low, high)`: half the width kept free at a window."""
    step = (y1 - y0) / count
    for k in range(count):
        low, high = y0 + step * k, y0 + step * (k + 1)
        for a, b in fields(low, high, reach(low, high)):
            w.block(m, PALE, a, b, low + .02, high - .02, FACE - .01, FACE + .035)


def arch_reach(low, high):
    """Half the width that the courses leave at an arched window; they end behind its white arch."""
    rise = max(0.0, low - ARCH_Y)
    return (.74 ** 2 - rise ** 2) ** .5 if rise < .74 else 0


def middle(m, w):
    """The projecting part: seven axes, piers, arches, a cornice with dentils."""
    low = [window(m, w, s, 4.88, .95, 2.1, BROWN, FACE, trim=True) for s in AXES]
    up = [Hole(s, 9.95, 2 * ARCH_R, 2.17, arch=ARCH_R, back='glass__2a3238', deep=.32) for s in AXES]
    joints = 'plaster_worn__d3cea5' if m.full else PALE
    w.plane(m, joints, *MID, FOOT, 9.0, low, FACE)
    w.plane(m, joints, *MID, 9.0, 12.5 + HIGH, up, FACE)
    for s, sign in ((MID[0], -1), (MID[1], 1)):
        w.block(m, SIDE, min(s, s - sign * .3), max(s, s - sign * .3), FOOT, 12.5 + HIGH, -.2, FACE - .02)
    for a, b in PIERS:
        pier(m, w, a, b)
    for s in AXES:
        axis(m, w, s)
    for y0, y1, o in ((8.66, 8.86, .06), (8.86, 9.04, .13), (9.04, 9.12, .18)):
        w.block(m, WHITE, MID[0] - .02, MID[1] + .02, y0, y1, FACE - .1, FACE + o)
        for a, b in PIERS:
            w.block(m, WHITE, a - .03, b + .03, y0 - .004, y1 + .004, FACE, FACE + o + .12)
    w.block(m, LEAD, MID[0] - .03, MID[1] + .03, 9.125, 9.15, FACE - .1, FACE + .22)
    w.block(m, FRAMING, MID[0], MID[1], 9.7, 9.83, FACE - .05, FACE + .09)
    if m.full:
        courses(m, w, FOOT + .09, 8.6, 9, lambda low, high: .72 if low < 7.2 else 0)
        courses(m, w, 9.85, 13.55, 8, arch_reach)
        count = round((MID[1] - MID[0]) / .42)
        for k in range(count):
            s = MID[0] + .12 + (MID[1] - MID[0] - .24) * (k + .5) / count
            w.block(m, WHITE, s - .1, s + .1, 13.86, 14.06, FACE + .03, FACE + .2)


def pier(m, w, a, b):
    """White flat stones with joints."""
    if not m.full:
        w.block(m, WHITE, a, b, FOOT, 13.7, FACE - .02, FACE + .12)
        return
    w.block(m, 'plaster_worn__bdbbb2', a + .015, b - .015, FOOT, 13.75, FACE - .02, FACE + .09)
    for y0, y1, count in ((FOOT + .09, 8.6, 9), (9.85, 13.7, 8)):
        step = (y1 - y0) / count
        for k in range(count):
            w.block(m, WHITE, a, b, y0 + step * k + .018, y0 + step * (k + 1) - .018, FACE, FACE + .13)
    w.block(m, WHITE, a, b, 9.16, 9.69, FACE, FACE + .13)


def axis(m, w, s):
    """What surrounds the two windows of an axis: a fluted lintel, an apron, a broad arch."""
    flat = FACE + .06
    if not m.full:
        w.block(m, WHITE, s - .6, s + .6, 7.2, 8.05, FACE - .02, flat)
        arc = [(s + 1.05 * math.cos(math.pi * k / 6), ARCH_Y + 1.05 * math.sin(math.pi * k / 6)) for k in range(7)]
        inner = [(s + .52 * math.cos(math.pi * k / 6), ARCH_Y + .52 * math.sin(math.pi * k / 6)) for k in range(7)]
        for k in range(6):
            w.shape(m, WHITE, [arc[k], arc[k + 1], inner[k + 1], inner[k]], flat)
        return
    for k in range(5):                                      # the stones of the flat arch spread upwards
        a, b = (k / 5, (k + 1) / 5)
        low, high = (lambda t: s - .62 + 1.24 * t), (lambda t: s - .74 + 1.48 * t)
        w.shape(m, WHITE, [(low(a) + .01, 7.26), (low(b) - .01, 7.26), (high(b) - .01, 8.12), (high(a) + .01, 8.12)],
                FACE + .075, .09)
    for s0, s1, y0, y1 in ((s - .72, s - .56, 9.14, 9.7), (s + .56, s + .72, 9.14, 9.7), (s - .56, s + .56, 9.14, 9.24),
                           (s - .56, s + .56, 9.6, 9.7)):
        w.block(m, FRAMING, s0, s1, y0, y1, FACE - .01, flat)
    arched_window(m, w, s)
    ring = lambda r, a: (s + r * math.cos(a), ARCH_Y + r * math.sin(a))
    for k in range(9):
        a, b = math.pi * k / 9 + .014, math.pi * (k + 1) / 9 - .014
        w.shape(m, WHITE, [ring(.72, a), ring(1.1, a), ring(1.1, b), ring(.72, b)], FACE + .08, .09)
    for k in range(12):
        a, b = math.pi * k / 12, math.pi * (k + 1) / 12
        w.shape(m, FRAMING, [ring(ARCH_R, a), ring(.7, a), ring(.7, b), ring(ARCH_R, b)], FACE + .055, .06)
    for sign in (-1, 1):
        a, b = sorted((s + sign * ARCH_R, s + sign * .7))
        w.block(m, FRAMING, a, b, 9.83, ARCH_Y, FACE - .01, FACE + .055)
        a, b = sorted((s + sign * .72, s + sign * 1.1))
        w.block(m, WHITE, a, b, 11.15, ARCH_Y - .02, FACE - .01, FACE + .08)


def arched_window(m, w, s):
    """Brown sashes: two leaves and a round light."""
    back, face = FACE - .32, FACE - .24
    for s0, s1, y0, y1 in ((s - .5, s - .43, 9.95, ARCH_Y), (s + .43, s + .5, 9.95, ARCH_Y),
                           (s - .05, s + .05, 9.95, ARCH_Y), (s - .5, s + .5, 9.95, 10.03),
                           (s - .5, s + .5, ARCH_Y - .06, ARCH_Y + .03)):
        w.block(m, BROWN, s0, s1, y0, y1, back, face)
    for k in range(8):
        a, b = math.pi * k / 8, math.pi * (k + 1) / 8
        w.shape(m, BROWN, [(s + r * math.cos(t), ARCH_Y + r * math.sin(t)) for r, t in
                           ((.5, a), (.5, b), (.42, b), (.42, a))], face, .07)


def gable(m, w):
    """A stepped wall with a curved top behind the eave, over the middle axis."""
    c, foot_y = AXES[3], EAVE + HIGH - .2
    arc = [(c + 2.0 * math.cos(math.pi * k / 10), 16.55 + .75 * math.sin(math.pi * k / 10)) for k in range(11)]
    line = [(c + 3.7, foot_y), (c + 3.7, 16.0), (c + 2.35, 16.25), (c + 2.35, 16.55), *arc, (c - 2.35, 16.55),
            (c - 2.35, 16.25), (c - 3.7, 16.0), (c - 3.7, foot_y)]
    w.shape(m, 'plaster_worn__dcc9bd', line, .1, .5)
    for (s0, y0), (s1, y1) in zip(line[1:-1], line[2:-1]):
        if m.full and abs(s1 - s0) > .05:
            w.beam(m, WHITE, (s0, y0 + .05, -.12), (s1, y1 + .05, -.12), .66, .11)


def side_door(m, w, grade):
    """The door north of the middle part: a hood on two consoles, an open leaf of sheet iron, a step."""
    low = w.ground(grade, DOOR)
    w.block(m, 'stone_plinth__8b8983', DOOR - 1.2, DOOR + 1.3, low - .5, 4.02, -.1, 1.25)
    for y0, y1, o in ((7.0, 7.12, .3), (7.12, 7.26, .45), (7.26, 7.34, .55)):
        w.block(m, WHITE, DOOR - .95 - o * .3, DOOR + .95 + o * .3, y0, y1, -.01, o)
    for s in (DOOR - .85, DOOR + .85):
        w.block(m, WHITE, s - .09, s + .09, 6.6, 7.0, -.01, .24)
    if m.full:
        w.block(m, FRAMING, DOOR - .82, DOOR - .65, 4.05, 6.6, -.01, .05)
        w.block(m, FRAMING, DOOR + .65, DOOR + .82, 4.05, 6.6, -.01, .05)
    letters.side_board(m, w, DOOR)
    w.block(m, RED_LEAF, DOOR + .84, DOOR + .9, 4.1, 6.5, .06, 1.3)


def porch(m, w, grade):
    """The roof over the main doors (photograph 02): a white panel 0.35 m high at its ends rises like a pediment to the
    middle, with the name of the school; it stands 3.8 m before the wall and turns back in a bevel; pale underside."""
    y0, rise, peak = 7.2, .27, 8.0
    half = [(1.65, 3.8), (1.95, 2.55), (1.7, .02)]
    plan = [(s, o) for s, o in half] + [(-s, o) for s, o in half[::-1]]
    high = lambda s: peak - rise * abs(s)
    put = lambda s, o, y: w.p(PORCH + s, y, o)
    for (s0, o0), (s1, o1) in zip(plan, plan[1:] + plan[:1]):
        if min(o0, o1) < .1 and max(o0, o1) < .1:
            continue
        normal = side_normal(w, (s0, o0), (s1, o1))
        line = [(s0, o0), (0, o0), (s1, o1)] if s0 * s1 < 0 else [(s0, o0), (s1, o1)]
        m.face(PANEL, [put(s, o, y0) for s, o in ((s1, o1), (s0, o0))] + [put(s, o, high(s)) for s, o in line], normal)
        for (a, p), (b, q) in zip(line, line[1:]):
            w.beam(m, LEAD, (PORCH + a, high(a) + .03, p - .02), (PORCH + b, high(b) + .03, q - .02), .1, .06)
    m.lid(UNDER, [w.at(PORCH + s, o) for s, o in plan], w.y + y0, (0, -1, 0))
    for sign in (1, -1):
        ring = [(0, 3.8), *((s * sign, o) for s, o in half), (0, .02)]
        m.face(LEAD, [put(s, o, high(s)) for s, o in ring], (0, 1, 0))
    for s, o in ((1.55, .5), (1.4, 3.3), (-1.4, 3.3), (-1.55, .5)):
        s += PORCH
        low = w.ground(grade, s, o)
        w.block(m, ZINC, s - .05, s + .05, low - .5, y0, o - .05, o + .05)
        m.solid(w.at(s - .1, o), w.at(s + .1, o), .1, w.y + low - .5, w.y + y0)
    if m.full:                                              # the spout at the northern tip
        w.beam(m, RED_LEAF, (PORCH + 1.7, high(1.7) - .12, 3.6), (PORCH + 2.15, high(1.7) - .14, 3.5), .11)
    letters.panel(m, w, PORCH, 3.8)
    steps(m, w, grade)
    for s0, s1, y2, y3 in ((-.95, -.85, 3.95, 6.7), (.85, .95, 3.95, 6.7), (-.06, .06, 3.95, 6.7),
                           (-.95, .95, 6.0, 6.1), (-.95, .95, 3.95, 4.6), (-.95, .95, 6.6, 6.7)) if m.full else ():
        w.block(m, BROWN, PORCH + s0, PORCH + s1, y2, y3, -.35, -.27)


def side_normal(w, p, q):
    """Square to the line from p to q, away from the middle of the porch; places are (s, o)."""
    n = (p[1] - q[1], q[0] - p[0])
    mid = (p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 1.8
    k = 1 if n[0] * mid[0] + n[1] * mid[1] > 0 else -1
    return k * (w.d[0] * n[0] + w.out[0] * n[1]), 0, k * (w.d[1] * n[0] + w.out[2] * n[1])


def steps(m, w, grade):
    """The landing before the main doors and one step down to the drive."""
    stone, half, top = 'stone_plinth__8b8983', 2.0, 3.86
    low, foot = min(w.ground(grade, PORCH + s, o) for s in (-half, half) for o in (0, 2.2)), w.ground(grade, PORCH, 2.2)
    w.block(m, stone, PORCH - half, PORCH + half, low - .6, top, -.1, 1.7)
    w.block(m, stone, PORCH - half, PORCH + half, low - .6, (top + foot) / 2, 1.6, 2.08)
    m.deck(half, w.spot(PORCH, top, .1), w.spot(PORCH, top, 1.7), w.spot(PORCH, foot + .02, 2.5))


def top(m, w):
    """The cornice and the eave round the higher middle part."""
    s0, s1 = MID
    ring = [w.at(s0, FACE), w.at(s1, FACE), w.at(s1, -BACK), w.at(s0, -BACK)]
    rows = [(o, y + HIGH) for o, y in CORNICE]
    sweep(m, WHITE, ring, rows, w.y, closed=True)
    eaves(m, ring, w.y, True, EAVE + HIGH)
    for a, b in ((ring[1], ring[2]), (ring[2], ring[3]), (ring[3], ring[0])):
        m.panel(SIDE, a, b, w.y + 12.9, w.y + 12.45 + HIGH)


def drive(m, w, grade):
    """The asphalt drive along the front."""
    if m.full:
        terrain_strip(m, w, ASPHALT, grade, 0, w.length, .02, 9.4)
