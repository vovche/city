"""Zarvanska 8: white over turquoise, eight bays, a corner cut off for a door and two balconies (t_013, t_014, tri_051).

A guess: the walls to the yard, the far end of the passage (raised, as the yard lies higher), the sheds behind, the pitch
of the slopes to the lane and to the yard, and how far back the pipe over the lane stands (only its top is seen in t_014),
the boarded foot of the two balcony doors.
"""
import math

from front_kit import course, downpipe
from rows_troitska import MINT, ZINC, axes, clear_wall, frames
from town_kit import DOWN, GLASS, IRON, WHITE, Frame
from zarvanska_corner import BLUE, HIGH, IVORY, MID, SHUTTER, corner_front, porch
from zarvanska_parts import BROWN, DRIP, TIN, across, around, casement, dish, glazed, hipped, jambs, ledge, railing, stack

FOOT, SLATE = 'plaster_worn__a3a29b', 'roof_slate__85827a'
CUT, SIDE_CUT = 2.42, 2.1                            # taken at the corner from the front and from the lane
BAYS = (-6.91, -4.86, -2.81, -.71, 1.09, 3.14, 5.24, 7.34)
DOOR, SLABS = BAYS[5], (3.6, 7.33)                    # the bay of the two balconies, their floors
LANE, WIDE, LANE_TOP = .54, 3.0, 1.95                 # the passage in the front: middle, width, lintel


def openings(bays, y, h, w=.98, rows=(.13,)):
    return [(s, y, w, h, 0, BROWN, rows) for s in bays]


def upper(m, f, floor, eave, bays, blind=(), panels=True, tall=(), door=None):
    """Two storeys of windows; the lower row stands on a course over sunk panels. `tall`: top windows of two undivided
    leaves; `door`: the place of the two balcony doors."""
    h = f.length / 2
    rows = (4.25, 1.88, floor + MID, floor + HIGH, .13, ()), (7.86, 1.48, floor + HIGH, eave, .22, tall)
    for y, high, low, up, bar, odd in rows:
        blank = [(s, floor + y, .9, high, 0, IVORY, .12) for s in blind]
        blank += [(s, floor + y, .98, high, 0, GLASS, .2) for s in odd]
        if door is not None:
            blank.append(balcony_door(m, f, door, floor, y + high, y < 5))
        plain = [s for s in bays if s not in (*odd, door)]
        glazed(m, f, IVORY, (-h, h), low, up, openings(plain, floor + y, high, rows=(bar,)), blank)
        for s in odd:
            casement(m, f, s, floor + y, .98, floor + y + high, floor + y + high - .06, BROWN, (floor + y + .36,))
        for s in bays if m.full else ():
            if s != door:
                dressed(m, f, s, floor + y, .98, high)
    windows = [s for s in bays if s != door]
    for s in windows if m.full else ():
        f.block(m, DRIP, s - .74, s + .74, floor + 7.8, floor + 7.845, -.03, .12)
    for s in (*windows, *blind) if m.full and panels else ():
        for l, r, low, high in ((-.5, .5, 3.72, 3.77), (-.5, .5, 4.0, 4.05), (-.5, -.45, 3.77, 4.0), (.45, .5, 3.77, 4.0)):
            f.block(m, IVORY, s + l, s + r, floor + low, floor + high, -.03, .04)


def balcony_door(m, f, s, floor, head, lower):
    """Two glazed leaves over boards, above them a wide red-brown one with a side light; returns the opening."""
    y, w = floor + SLABS[0 if lower else 1], .98 if lower else 1.16
    top = floor + head
    if lower:
        casement(m, f, s, y, w, top, floor + 5.53, BROWN, posts=(0,), lights=(0,), board=y + .75)
    else:
        casement(m, f, s, y, w, top, top - .42, 'wood_planks__6d3820', posts=(.2,), board=y + .7)
    dressed(m, f, s, y, w, top - y)
    return s, y, w, top - y, 0, GLASS, .2


def dressed(m, f, s, y, w, high):
    """The flat surround of an upper opening and the little shelf over it."""
    jambs(m, f, s, y, w, high, .13, .035, IVORY)
    f.block(m, WHITE, s - w / 2 - .23, s + w / 2 + .23, y + high + .13, y + high + .21, -.03, .09)


def coursed(m, f, l, r, y0, y1, gaps):
    """The joints of the turquoise storey: long courses that stop at the frames of openings (left, right, top)."""
    n = round((y1 - y0) / .36)
    step = (y1 - y0) / n
    for k in range(n) if m.full else ():
        low, high, s = y0 + step * k + .012, y0 + step * (k + 1) - .012, l
        for a, b, bottom, top in [g for g in gaps if g[2] < high and g[3] > low] + [(r, r, 0, 0)]:
            if a - s > .08:
                f.block(m, MINT, s, a, low, high, -.02, .025)
            s = b


def ground_front(m, f, floor, crown):
    """Three arched windows on either side of the passage; the southern three keep their shutters closed."""
    h, a, b = f.length / 2, LANE - WIDE / 2, LANE + WIDE / 2
    top = floor + MID
    for l, r, bays in ((-h, a, BAYS[:3]), (b, h, BAYS[5:])):
        lit = [(s, floor + .75, .94, 1.82, .16, BROWN, (.36,)) for s in bays if s > 0]
        shut = [(s, floor + .75, .94, 1.82, .16, SHUTTER, .16) for s in bays if s < 0]
        glazed(m, f, MINT, (l, r), floor, top, lit, shut)
        gaps = [(s - .72, s + .72, floor + .5, floor + 2.8) for s in bays]
        coursed(m, f, l + (.24 if l > 0 else 0), r - (.24 if r < 0 else 0), floor + .05, top - .1, gaps)
        for s in bays:
            frame(m, f, s, floor)
            niche(m, f, s, floor)
    f.wall(m, MINT, a, b, crown, top)
    coursed(m, f, a - .24, b + .24, floor + 2.24, top - .1, [])
    jambs(m, f, LANE, floor + .02, WIDE, crown - floor - .02, .2, .07)


def frame(m, f, s, floor):
    """The pale surround of an arched window, its keystone and its sill; boards on the shutters."""
    y, half = floor + .75, .47
    curve = [(half, 1.66), (.36, 1.77), (.18, 1.815), (0, 1.825), (-.18, 1.815), (-.36, 1.77), (-half, 1.66)]
    outer = [(.7, 1.72), (.52, 1.96), (.26, 2.05), (0, 2.07), (-.26, 2.05), (-.52, 1.96), (-.7, 1.72)]
    f.shape(m, WHITE, [(s + u, y + v) for u, v in [(half, -.03), (.7, -.03), *outer, (-.7, -.03), (-half, -.03), *curve[::-1]]],
            .06,
            .08 if m.full else 0)
    f.block(m, WHITE, s - .7, s + .7, y - .22, y - .03, -.03, .06)
    if not m.full:
        return
    f.block(m, TIN, s - .5, s + .5, y - .03, y + .03, -.17, .1)
    f.shape(m, WHITE, [(s - .11, y + 2.12), (s + .11, y + 2.12), (s + .17, y + 2.52), (s - .17, y + 2.52)], .1, .12)
    for u in (-.235, .235) if s < 0 else ():
        for low, high in ((.08, .62), (.7, 1.16), (1.24, 1.6)):
            f.block(m, 'wood_planks__6b4630', s + u - .17, s + u + .17, y + low, y + high, -.16, -.115)


def niche(m, f, s, floor):
    """The blocked cellar arch in the stone foot with its small vent."""
    if m.full and s not in (BAYS[2],):
        half = .5
        outer = [(s + u * half, floor - .62 + v) for u, v in ((1, 0), (.87, .22), (.5, .38), (0, .44), (-.5, .38), (-.87, .22),
                                                              (-1, 0))]
        inner = [(s + (u - s) * .84, floor - .62 + (v - floor + .62) * .8) for u, v in outer]
        f.shape(m, FOOT, outer + inner[::-1], .1, .06)
        f.block(m, 'plain__15130f', s - .12, s + .12, floor - .62, floor - .42, 0, .085)


def lane(m, near, far, foot, floor, crowns):
    """The passage: green walls over a stone foot, a ceiling that rises with the ground to the yard."""
    (f, s, w), (g, t, v) = near, far
    sides = []
    for u in (-1, 1):
        a, b = f.at(s + u * w / 2), g.at(t - u * v / 2)
        sides.append((a, b))
        inward = (-f.d[0] * u, 0, -f.d[1] * u)
        m.face(FOOT, [(a[0], foot, a[1]), (b[0], foot, b[1]), (b[0], floor, b[1]), (a[0], floor, a[1])], inward)
        m.face(MINT, [(a[0], floor, a[1]), (b[0], floor, b[1]), (b[0], crowns[1], b[1]), (a[0], crowns[0], a[1])], inward)
        m.solid(a, b, .12, foot, crowns[0])
    (a, b), (c, d) = sides
    m.face(IVORY, [(a[0], crowns[0], a[1]), (b[0], crowns[1], b[1]), (d[0], crowns[1], d[1]), (c[0], crowns[0], c[1])], DOWN)
    for h, mid, half in ((f, s, w / 2), (g, t, v / 2)):
        m.solid(h.a, h.at(mid - half), .25, foot, floor + 10.4)
        m.solid(h.at(mid + half), h.b, .25, foot, floor + 10.4)


def rear(m, west, north, floor, eave, crown, t):
    """The yard walls, a guess: the same windows without mouldings."""
    h, a, b = west.length / 2, t - 1.35, t + 1.35
    for l, r, bays in ((-h, a, (-5.6, -2.4)), (b, h, (4.6,))):
        glazed(m, west, IVORY, (l, r), floor, floor + MID, openings(bays, floor + 1.35, 1.3))
    west.wall(m, IVORY, a, b, crown, floor + MID)
    n = north.length / 2
    glazed(m, north, MINT, (-n, n), floor, floor + MID, openings(axes(north, 3), floor + 1.1, 1.5))
    for f, bays in ((west, (-5.6, -2.4, 1.3, 4.6)), (north, axes(north, 4))):
        upper(m, f, floor, eave, bays, panels=False)


def side_wall(m, f, floor, eave):
    """The lane to the churches: a blind axis between two windows, a low door and a small square light."""
    h = f.length / 2
    upper(m, f, floor, eave, (-3.3, 3.35), (0,), tall=(3.35,))
    glazed(m, f, MINT, (-h, h), floor, floor + MID, [],
           [(-3.3, floor + .95, .85, 1.7, 0, MINT, .13), (0, floor + .55, .95, 2.05, 0, SHUTTER, .15),
            (3.35, floor + 1.75, .92, .8, 0, SHUTTER, .15)])


def stone_foot(m, side, corner, front, north, south, foot, floor):
    """The foot of all walls, closed round the corners: rubble in the lane, plaster on the fronts."""
    steps = (foot, floor - .1, .06), (floor - .1, floor, .1)
    turn = .1 * math.tan(math.acos(side.d[0] * corner.d[0] + side.d[1] * corner.d[1]) / 2)
    h = corner.length / 2
    course(m, 'stone_rubble__8f897c', [*south, side.at(side.length / 2 + turn)], *steps)
    course(m, FOOT, [corner.at(-h - turn), corner.b, front.at(LANE - WIDE / 2)], *steps)
    course(m, FOOT, [front.at(LANE + WIDE / 2), *north], *steps)


def front_balconies(m, f, floor):
    """Two balconies at the doors of the sixth bay: blue bars before a sheet below, boards and a lean-to above."""
    s, half, deep = DOOR + .1, 1.12, .9
    for y, low in ((floor + SLABS[0], 0), (floor + SLABS[1], 1)):
        f.block(m, IVORY, s - half, s + half, y - .14, y, -.03, deep + .04)
        for u in (-.65, .65):
            f.block(m, IVORY, s + u - .16, s + u + .16, y - .34, y - .13, -.03, .6)
        railing(m, f, around(s, half - .04, deep), y, .93, .12, IRON if low else BLUE)
        a, b = s - half + .1, s + half - .1
        f.block(m, 'metal_painted__34423a' if low else 'metal_painted__5f7480', a, b, y + .1, y + .86, deep - .07, deep - .03)
    head = floor + HIGH + 2.28
    for u in (-half + .06, .05, half - .06):
        m.beam('wood_planks__4b4038', f.p(s + u, y, deep - .05), f.p(s + u, head, deep - .05), .07)
    m.beam('wood_planks__4b4038', f.p(s - half, head - .02, deep - .05), f.p(s + half, head - .02, deep - .05), .08)
    for u in (-half - .1, half + .1):
        m.beam('wood_planks__4b4038', f.p(s + u, head + .33, 0), f.p(s + u, head - .02, deep + .2), .07)
    m.beam('roof_slate__6f6a62', f.p(s, head + .4, 0), f.p(s, head + .02, deep + .3), 2 * half + .4, .06)


def zarvanska_eight(m, ring, foot, floor, eave, top, grade):
    """The house of tri_051, t_013 and t_014; see the head of this file."""
    short, east, north, west = frames(ring)
    for f in (short, east, north, west):
        clear_wall(m, f, floor, eave, f is not north)
    m.groups.pop(ZINC)
    a, b = short.at(short.length / 2 - SIDE_CUT), east.at(-east.length / 2 + CUT)
    side, corner, front = Frame(short.a, a), Frame(a, b), Frame(b, east.b)
    m.solid(side.a, a, .25, foot, eave)
    m.solid(a, b, .25, foot, eave)
    p, into = front.at(LANE), (-front.n[0], -front.n[1])
    t = across(west, p, into)
    crowns = floor + LANE_TOP, floor + 3.1
    ground_front(m, front, floor, crowns[0])
    upper(m, front, floor, eave, BAYS, tall=BAYS[:3], door=DOOR)
    side_wall(m, side, floor, eave)
    corner_front(m, corner, floor, eave)
    rear(m, west, north, floor, eave, crowns[1], t)
    lane(m, (front, LANE, WIDE), (west, t, 2.7), foot, floor, crowns)
    line = [ring[0], a, b, ring[2], ring[3], ring[0]]
    ledge(m, WHITE, line, (floor + MID - .12, floor + MID + .02, .07), (floor + MID + .02, floor + MID + .1, .14))
    sills = [front.at(DOOR + .61), *line[3:5], *line[:3], front.at(DOOR - .61)]
    ledge(m, IVORY, sills, (floor + 4.1, floor + 4.18, .07), (floor + 4.18, floor + 4.24, .13))
    for chain, y, out in ((line, 3.53, .17), (sills, 4.235, .16), (line, 7.275, .19)):
        ledge(m, DRIP, chain, (floor + y, floor + y + .03, out))
    ledge(m, IVORY, line, (floor + 6.98, floor + 7.1, .05), (floor + 7.1, floor + 7.2, .1), (floor + 7.2, floor + 7.28, .16))
    ledge(m, WHITE, line, (eave - .82, eave - .75, .05), (eave - .5, eave - .38, .09), (eave - .38, eave - .24, .2),
          (eave - .24, eave - .1, .33))
    stone_foot(m, side, corner, front, [ring[2], ring[3], west.at(t - 1.35)], [west.at(t + 1.35), ring[0]], foot, floor)
    porch(m, corner, foot, floor, grade)
    front_balconies(m, front, floor)
    roofs(m, [ring[0], a, b, ring[2], ring[3]], side, front, eave)
    for f, s in ((side, side.length / 2 - .2), (front, -front.length / 2 + .2), (front, -1.76), (front, front.length / 2 - .25)):
        downpipe(m, f, s, grade(*f.at(s, .2)), eave, TIN)


def roofs(m, corners, side, front, eave):
    """Slate; the hips meet well behind the cut corner. Stacks, a tin shaft and dishes placed by t_013 and t_014."""
    top = hipped(m, corners, eave, .247, SLATE, (1.38, .815, 1, 1, .9))
    grey = 'plaster_worn__b8b2a4'
    stack(m, front, -4.06, 6.7, .38, .3, eave + 1.2, top + .92, 'brick_old__8f7a62')
    for s, depth, half, thick, y in ((-.7, 6.1, .3, .3, top + .7), (2.75, 5.4, .3, .3, top + .5), (2.3, 3.7, .28, .3, top + .1)):
        stack(m, front, s, depth, half, thick, eave + .8, y, grey)
    stack(m, front, 8.6, .75, .32, .3, eave, eave + 1.1, WHITE)
    m.beam(TIN, side.p(-6.2, eave + .1, -.6), side.p(-6.2, eave + 2, -.6), .2)
    front.block(m, TIN, -3.51, -3.01, eave + .2, top - .05, -2.1, -1.2)
    front.block(m, 'metal_painted__57514a', -3.66, -2.86, top + .1, top + .15, -2.25, -1.05)
    for s, o in ((-3.46, -2.05), (-3.06, -2.05), (-3.46, -1.25), (-3.06, -1.25)) if m.full else ():
        front.block(m, IRON, s - .02, s + .02, top - .06, top + .11, o - .02, o + .02)
    for s, depth, y in ((-4.44, 6.7, .92), (-1.0, 6.1, .7), (2.45, 5.4, .5), (2.02, 3.7, .1)):       # on the sides of the stacks
        dish(m, front.at(s - .48, .15 - depth), top + y - 1.2, (.5, .866), arm=front.p(s + .02, top + y - .55, -depth))
