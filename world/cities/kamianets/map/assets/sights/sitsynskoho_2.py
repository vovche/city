"""The villa at Sitsynskoho street 2, OpenStreetMap way 347994169.

The map has no number 2. The way was chosen because: the L with its notch to the north-west is the shape of
sic/01 (front, wing on the right, low wing across its end); it is the only big house between number 63 of Lesi Ukrainky
street and number 6; the signed ailanthus of "Sitsynskoho 2" (sic/03) stands at 711,561 in the same garden; the ground
falls to the street as in sic/00; the green shed on the left of sic/00 and 01 is where the map has sheds (785,585); the
sun of sic/02 (about 69 degrees left of the front, 22 high) allows a front to the north in the morning. Sure to about
three quarters. The mapped north leg is 14.2 m wide, the front in the photographs 21.75 m: the model keeps the mapped
box of 26 by 26 m, its north and east lines, and takes the inner lengths from the photographs.

State of 2015 (sic/00, 04), stairs and yard of 2013 (sic/01). Three cameras fitted together to 00, 01 and 02 (errors of
a few pixels) give: 13.3 m of front with four windows, the fourth wider, two pilasters beside it; both towers about 4 m
wide; the left one regular with windows in every face, the right one a square of 3.7 m set at 45 degrees with cut
corners, its door to the front right; ridge at 7.9 m, 3.6 m behind the front; four attic posts; the wing with four wide
windows and smooth walls, 17.4 m to the corner with the low wing.
guess: the walls to the court, to the east and to the south, the depth and the eastern end of the low wing (sic/02 shows
only that a lower wall stands there), its door, the end of the main roof. Left out: plaques, signs, aerials.
Outline: OpenStreetMap contributors, ODbL.
"""
from sight_kit import DOWN, UP, Sight, keep_clear, shade
from sitsynskoho_2_parts import (BAND, EAVE, EDGE, FOOT, LOW, ROSE, SOFFIT, TOP, TRIM, WAY, WHITE, ZERO, ZINC, Plan,
                                  Tower, bands, cornice, crown, eye, foot, pipe, surround, window)
from sitsynskoho_2_yard import DOOR, PINK, door, lantern_over, rail, stairs, yard

ROOF, RIB, POST = 'roof_tin__9a7b6e', 'roof_tin__86695d', 'plaster_worn__c9c8bf'
FRONT, BACK, LEFT, RIGHT, INNER, END = .25, -7.45, -2.26, 15.28, 7.6, -18.4     # walls of the main house, plan metres
SOUTH, NORTH, WEST, EAST, LOW_TOP = -23.86, -17.38, 21.72, -1.0, 3.4             # walls of the low wing, their top
OVER, HALF, PITCH = .6, 4.45, .764
AXES = ((.58, 1.78), (3.2, 4.42), (5.86, 7.07), (9.18, 10.76))                   # openings of the front
PILASTERS = ((7.87, 8.43), (11.42, 12.0))
POSTS = ((2.23, 2.8), (4.85, 5.43), (7.83, 8.41), (11.42, 12.0))
LEFT_PATINA = (.35, .2, .2, .2, .3, .3, .4, .45)              # green part of each face of the domes, sic/00 to 02
RIGHT_PATINA = (.65, .78, .7, .5, .4, .3, .2, .1)
WING = ((5.65, 7.1), (8.65, 10.1), (11.25, 12.7), (14.75, 16.2))                 # behind the plane d = 0


def tower_face(m, f, glazed, mat):
    """One face from the foot to the cornice: a sash under an oval, or bands alone; `mat` paints its foot."""
    edge, half = (EDGE, EDGE), f.length / 2
    foot(m, f, edge, mat)
    f.moulding(m, TRIM, BAND, 0, f.length, edge)
    cornice(m, f, edge)
    if not glazed:
        f.panel(m, WHITE, 0, f.length, LOW, TOP)
        bands(m, f, (), edge)
        return
    hole = window(m, f, half - .41, half + .41, .97, 2.33, 1, 3, low=.88)
    f.panel(m, WHITE, 0, f.length, LOW, 2.51, [hole])
    eye(m, f, half, 2.93, 2.51, 3.5)
    f.panel(m, WHITE, 0, f.length, 3.5, TOP)
    bands(m, f, [(half - .6, half + .6, .8, 2.51), (half - .48, half + .48, 2.55, 3.31)], edge)


def door_face(m, f):
    """The face with the main door."""
    half = f.length / 2
    foot_pieces = ((0, half - DOOR), (half + DOOR, f.length))
    for (s0, s1), mitre in zip(foot_pieces, ((EDGE, 0), (0, EDGE))):
        foot(m, f, mitre, PINK, s0, s1)
        f.moulding(m, TRIM, BAND, s0 + .17 * mitre[1] / EDGE, s1 - .17 * mitre[0] / EDGE, mitre)
    f.panel(m, WHITE, 0, f.length, LOW, 2.51, [f.hole(half - DOOR, half + DOOR, -.5, 2.27, 'plain__2a1715', .38)])
    surround(m, f, half - DOOR, half + DOOR, 0, 2.27)
    eye(m, f, half, 2.95, 2.51, 3.5)
    f.panel(m, WHITE, 0, f.length, 3.5, TOP)
    cornice(m, f, (EDGE, EDGE))
    bands(m, f, [(half - DOOR - .17, half + DOOR + .17, .8, 2.51), (half - .48, half + .48, 2.55, 3.33)], (EDGE, EDGE))
    door(m, f, half)
    lantern_over(m, f, half)


def towers(m, plan):
    """The left tower with its eight equal faces, the right one with four wide and four narrow faces."""
    left, right = Tower(plan, LEFT, .05, (2.01, 2.01)), Tower(plan, 15.32, .13, (2.16, 1.83))
    for k, f in enumerate(left.walls()):
        tower_face(m, f, k in (0, 1, 6, 7), FOOT)
        f.solid(m, 0, f.length, LOW, 5.5)
    for k, f in enumerate(right.walls()):
        if k == 1:
            door_face(m, f)
        else:
            tower_face(m, f, k in (3, 7), PINK if k == 2 else ROSE if k in (0, 7) else FOOT)
        f.solid(m, 0, f.length, LOW, 5.5)
    crown(m, left, (3, 4), range(8), LEFT_PATINA)
    crown(m, right, (), (1, 3, 5, 7), RIGHT_PATINA, 1.08)
    return right


def front(m, plan, grade):
    f = plan.wall((0, FRONT), (13.31, FRONT))
    holes = [window(m, f, a, b, .92, 3.16, low=.88) for a, b in AXES]
    start = -.28                                            # the side of the left tower stands so far back
    f.panel(m, WHITE, start, f.length, LOW, TOP, holes)
    foot(m, f, s0=start)
    f.moulding(m, TRIM, BAND, start, f.length)
    cornice(m, f, s0=start)
    for a, b in PILASTERS:
        f.block(m, WHITE, a, b, .88, 3.76, -.05, .075)
    bands(m, f, [(a - .17, b + .17, .8, 3.34) for a, b in AXES] + [(a, b, .8, 3.8) for a, b in PILASTERS],
          start=start)
    f.solid(m, start, f.length, LOW, 5)
    for s, lean in ((.14, -.18), (12.82, .15)):             # both lean into the corner under the cornice
        pipe(m, f, s, max(-1.04, grade(*f.at(s, .3)) - ZERO), lean)


def plain_wall(m, plan, a, b, windows=(), top=TOP, sash=(.92, 3.16), rows=4, doors=(), grade=None,
               mitre=(0, 0)):
    """A smooth wall with a brown foot: sashes in flat trims at `windows` (from, to)."""
    f = plan.wall(a, b)
    holes = [window(m, f, s0, s1, *sash, rows=rows) for s0, s1 in windows]
    for s in doors:
        low = grade(*f.at(s, .5)) - ZERO + .16
        holes.append(f.hole(s - .5, s + .5, low, low + 2.1, shade('wood_planks__4a2523', 1.2), .2))
        surround(m, f, s - .5, s + .5, max(low, .02), low + 2.1, .14)
        f.block(m, 'stone_plinth__8f8b82', s - .8, s + .8, low - 1.2, low - .01, .02, .9)
        m.deck(.7, (*f.at(s, .06), ZERO + low), (*f.at(s, .88), ZERO + low))
    f.panel(m, WHITE, 0, f.length, LOW, top, holes)
    if doors:
        foot(m, f, (mitre[0], 0), FOOT, 0, doors[0] - .5)
        foot(m, f, (0, mitre[1]), FOOT, doors[0] + .5)
    else:
        foot(m, f, mitre)
    if top == TOP:
        cornice(m, f, mitre)
    else:
        f.moulding(m, TRIM, [(0, top - .3), (.05, top - .28), (.08, top - .15), (.16, top - .06), (0, top - .02)],
                   0, f.length, mitre)
    f.solid(m, 0, f.length, LOW, top)
    return f


def wing(m, plan, grade):
    """The smooth walls behind the towers; the wide sashes of the right side are seen in sic/01 and 04."""
    f = plain_wall(m, plan, (RIGHT, -1.0), (RIGHT, END), [(a - 1, b - 1) for a, b in WING],
                   mitre=(0, 1))
    pipe(m, f, 9.67, grade(*f.at(9.67, .3)) - ZERO)
    plain_wall(m, plan, (RIGHT, END), (INNER, END), mitre=(1, 1))
    plain_wall(m, plan, (INNER, END), (INNER, BACK), ((2.9, 4.2), (5.6, 6.9), (8.3, 9.6)), mitre=(1, -1))
    plain_wall(m, plan, (INNER, BACK), (LEFT, BACK), ((1.6, 2.9), (4.3, 5.6), (7.0, 8.3)), mitre=(-1, 1))
    plain_wall(m, plan, (LEFT, BACK), (LEFT, -1.5), ((1.0, 2.2), (3.4, 4.6)), mitre=(1, 0))


def low_wing(m, plan, grade):
    """The low wing across the end: its front right of the corner has a small sash (sic/01)."""
    sash = dict(top=LOW_TOP, sash=(1.1, 2.55), rows=3)
    f = plain_wall(m, plan, (RIGHT, NORTH), (WEST, NORTH), ((.9, 2.05), (4.95, 6.1)), mitre=(0, 1), **sash)
    pipe_low(m, f, 4.4, grade)
    plain_wall(m, plan, (WEST, NORTH), (WEST, SOUTH), ((1.1, 2.25), (4.2, 5.35)), mitre=(1, 1), **sash)
    plain_wall(m, plan, (WEST, SOUTH), (EAST, SOUTH), [(1.4 + 3.25 * k, 2.55 + 3.25 * k) for k in range(7) if k != 3],
               doors=(11.7,), grade=grade, mitre=(1, 1), **sash)
    plain_wall(m, plan, (EAST, SOUTH), (EAST, NORTH), ((2.6, 3.75),), mitre=(1, 1), **sash)
    plain_wall(m, plan, (EAST, NORTH), (INNER, NORTH), ((1.2, 2.35), (6.1, 7.25)), doors=(4.3,), grade=grade,
               mitre=(1, 0), **sash)
    x0, x1, d0, d1, y = EAST - .45, WEST + .45, SOUTH - .45, NORTH + .45, LOW_TOP + .1
    half = (d1 - d0) / 2
    p = lambda x, d, h=0.0: plan.p(x, d, y + h)
    a, b = p(x0 + half, d0 + half, 1.75), p(x1 - half, d0 + half, 1.75)
    roof_faces(m, plan, ([p(x0, d1), p(x1, d1), b, a], [p(x0, d0), p(x1, d0), b, a], [p(x0, d0), p(x0, d1), a],
                         [p(x1, d0), p(x1, d1), b]))
    eaves(m, plan, [(x0, d1), (x1, d1), (x1, d0), (x0, d0)], y)
    if m.full:
        for k in range(1, 36):
            x = x0 + .65 * k
            reach = min(half, x - x0, x1 - x)
            for d, sign in ((d1, -1), (d0, 1)):
                m.beam(RIB, p(x, d, .02), p(x, d + sign * reach, 1.75 * reach / half + .02), .035, .05)
    c = plan(16.4, -21.2)
    m.box('brick_old__8a5a48', c, plan.w, .38, .38, ZERO + 4.2, ZERO + 6.7)
    m.box('brick_old__7a4e3f', c, plan.w, .44, .44, ZERO + 6.7, ZERO + 6.85, bottom=True)


def pipe_low(m, f, s, grade):
    if m.full:
        low = grade(*f.at(s, .3)) - ZERO
        f.tube(m, ZINC, [(s, 3.42, .42), (s, 3.2, .4), (s, 2.85, .1), (s, low + .2, .1)], .09)


def roof_faces(m, plan, rings):
    for ring in rings:
        m.face(ROOF, ring, UP)


def eaves(m, plan, ring, y):
    """Boarded edge and gutter round a roof; `ring` runs to the right as seen from outside."""
    for a, b in zip(ring, ring[1:] + ring[:1]):
        f = plan.wall(a, b)
        f.shape(m, SOFFIT, [(0, y - .1), (f.length, y - .1), (f.length, y), (0, y)], 0)
        if m.full:
            f.tube(m, ZINC, [(0, y - .04, .05), (f.length, y - .04, .05)], .1)
    m.lid(SOFFIT, [plan(*p) for p in ring], ZERO + y - .1, DOWN)


def main_roof(m, plan):
    """Hipped tin roofs over the front and the wing, one ridge height, a valley to the court; ribs, zinc edge, posts."""
    x0, x1, xi = LEFT - OVER, RIGHT + OVER, INNER - OVER
    d0, di, d2 = FRONT + OVER, BACK - OVER, END - OVER
    y = EAVE
    p = lambda x, d, h=0.0: plan.p(x, d, y + h)
    top = HALF * PITCH
    r1, r2, r3 = ((x0 + HALF, d0 - HALF), (x1 - HALF, d0 - HALF), (x1 - HALF, d2 + HALF))
    a, b, c = (p(*q, top) for q in (r1, r2, r3))
    roof_faces(m, plan, ([p(x0, d0), p(x1, d0), b, a], [p(x1, d0), p(x1, d2), c, b], [p(x0, d0), p(x0, di), a],
                         [p(x0, di), p(xi, di), b, a], [p(xi, di), p(xi, d2), c, b], [p(x1, d2), p(xi, d2), c]))
    eaves(m, plan, [(x0, d0), (x1, d0), (x1, d2), (xi, d2), (xi, di), (x0, di)], y)
    lift = lambda q, up: (q[0], q[1] + up, q[2])
    w = .5
    m.face(ZINC, [lift(q, .025) for q in (p(x0, d0), p(x1, d0), p(x1 - w, d0 - w, w * PITCH),
                                          p(x0 + w, d0 - w, w * PITCH))], UP)
    m.face(ZINC, [lift(q, .025) for q in (p(x1, d0), p(x1, d2), p(x1 - w, d2 + w, w * PITCH),
                                          p(x1 - w, d0 - w, w * PITCH))], UP)
    rib = lambda u, v, reach, du, dv: m.beam(RIB, p(u, v, .02), p(u + du * reach, v + dv * reach, reach * PITCH + .02),
                                             .035, .06)
    if m.full:
        for q0, q1 in ((r1, r2), (r2, r3)):
            m.beam(RIB, p(*q0, top + .03), p(*q1, top + .03), .14, .08)
        for q0, q1 in (((x0, d0), r1), ((x0, di), r1), ((x1, d0), r2), ((x1, d2), r3), ((xi, d2), r3)):
            m.beam(RIB, p(*q0, .03), p(*q1, top + .03), .06, .07)
        for k in range(1, 30):
            x = x0 + .62 * k
            rib(x, d0, min(HALF, x - x0, x1 - x), 0, -1)
            if x < xi:
                rib(x, di, min(HALF, x - x0), 0, 1)
        for k in range(1, 31):
            d = d0 - .64 * k
            rib(x1, d, min(HALF, d0 - d, d - d2), -1, 0)
            if d < di:
                rib(xi, d, min(HALF, d - d2), 1, 0)
        for k in range(1, 14):
            rib(x0, d0 - .64 * k, min(.64 * k, d0 - .64 * k - di), 1, 0)
    rail(m, plan, r1, r2, y + top + .06, .42, .33)
    posts(m, plan)


def posts(m, plan):
    """Four little posts of the attic with a sunk niche, the iron railing between them."""
    f = plan.wall((0, FRONT), (13.31, FRONT))
    for a, b in POSTS:
        f.block(m, POST, a, b, 4.7, 5.8, -.5, 0)
        if m.full:
            f.block(m, POST, a - .02, b + .02, 5.74, 5.82, -.52, .02)
            f.block(m, shade(POST, .62), a + .17, b - .17, 5.05, 5.36, -.05, .006)
            f.block(m, POST, a + .13, b - .13, 5.36, 5.41, -.05, .05)
    edges = [.1, *(s for a, b in POSTS for s in (a, b)), 13.2]
    for a, b in zip(edges[::2], edges[1::2]):
        rail(m, plan, (a, FRONT - .12), (b, FRONT - .12), 5.12, .48, .37, arches=True)


def build(m, grade):
    plan = Plan()
    right = towers(m, plan)
    front(m, plan, grade)
    wing(m, plan, grade)
    low_wing(m, plan, grade)
    main_roof(m, plan)
    stairs(m, right.walls()[1], grade)
    yard(m, plan, grade)
    keep_clear(m, grade, [plan(*q) for q in ((-5, 2.4), (24, 2.4), (24, 23), (-5, 23))])
    keep_clear(m, grade, [plan(*q) for q in ((RIGHT + .5, -16.8), (WEST, -16.8), (WEST, -2), (RIGHT + 3, -2))])


SIGHTS = {'sitsynskoho-2': Sight('Вілла на вулиці Сіцинського, 2', WAY, build, replaces=(WAY,))}
