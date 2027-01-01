"""The Dominican monastery with the church of Saint Nicholas on Dominikanska Street.

Three ways of the map: the church 193652267, the cells 193652269, the refectory 193652301. The map leaves a gap of
7 m between the cells and the refectory: there the tower stands flush with the street (photographs 03, 04, 05).
Seen on photographs: the tower and its portal (01-06, 10, 11), the street front of the cells (03, 04, 05, 11), the
refectory (10, 15), and over its roof (10) the walls with scrolls behind the tower, the slate roof of the
nave with a raised gable and a cross, the dome with a lantern over the north chapel.
Heights were measured with cameras fitted to the corners of the map: cross 42.9 m, tower cornices 21.6 and 29.8 m,
raised gable 17.4 m, eave of the cells 8.3 m, all within about half a metre.
guess: the aisles, the chancel and its buttresses, every wall towards the yard, the east and south wings; they keep
to the outline of the map. The scaffolding of the photographs is left out, the coats of arms are plain shields.
"""
import math

import old_roofs
from dominican_cells import CELLS, REFECTORY, cells, refectory, street
from dominican_kit import GOLD, IRON, PALE, RUBBLE, STONE, arc, cornice, disc, row, wall, y
from dominican_parts import tower
from sight_kit import Frame, Sight, annulus, ball, lathe, outline, ring
from sky import crucifix

CHURCH = 193652267
BODY, SCROLL, SLATE = 'plaster_worn__bfb8aa', 'plaster_worn__a29a8d', 'roof_tin__59606a'
DOME, DOME_RIB, PALE_METAL = 'roof_tin__4b525d', 'roof_tin__3f4650', 'metal_painted__c9c4b4'
JOINT, END = 21.3, 28.5                                   # the tower on the street front, metres from the court
LONG, WIDE, NAVE = 21.5, 18.7, (6.6, 16.4)                # of the body; the nave between its aisles
GABLE, PITCH = 10.0, .62                                  # place of the raised gable, slope of the nave roof


def uv(u, v):
    """A point `u` metres east along the north wall of the church and `v` metres south of it."""
    return -97.75 + .931 * u - .364 * v, 252.2 + .364 * u + .931 * v


def slope(m, points, mat=SLATE, thick=.14):
    """A plane of a roof through (u, v, h) points, with a lower side."""
    pts = [(lambda p: (p[0], y(h), p[1]))(uv(u, v)) for u, v, h in points]
    m.face(mat, pts, (0, 1, 0))
    m.face(mat, [(a, b - thick, c) for a, b, c in pts], (0, -1, 0))
    for p, q in zip(pts, pts[1:] + pts[:1]):
        mid = tuple((a + b) / 2 - sum(r[k] for r in pts) / len(pts) for k, (a, b) in enumerate(zip(p, q)))
        m.face(mat, [p, q, (q[0], q[1] - thick, q[2]), (p[0], p[1] - thick, p[2])], (mid[0], 0, mid[2]))


def body(m, low):
    """The high nave and the two aisles against it. Clear sky stands behind the raised gable on photo 10, so the
    roof east of it is lower."""
    n, s = NAVE
    mid, half = (n + s) / 2, (s - n) / 2
    for u0, u1, ridge in ((-2.6, GABLE, 16.6), (GABLE, LONG, 14.8)):
        eave = ridge - PITCH * half
        for a, b in ((uv(u1, n), uv(u0, n)), (uv(u0, s), uv(u1, s))):
            f = Frame(a, b)
            f.wall(m, BODY, -f.length / 2, f.length / 2, y(7.0), y(eave))
        f = Frame(uv(u0, n), uv(u0, s)) if u0 < 0 else Frame(uv(u1, s), uv(u1, n))
        f.shape(m, BODY, [(-half, y(7.0)), (half, y(7.0)), (half, y(eave - .07)), (0, y(ridge - .07)), (-half, y(eave - .07))],
                0, .3)
        for v in (n - .4, s + .4):
            foot = eave - .4 * PITCH
            slope(m, [(u0 - .15 * (u0 < 0), v, foot), (u1, v, foot), (u1, mid, ridge), (u0 - .15 * (u0 < 0), mid, ridge)])
    raised_gable(m, GABLE, mid)
    aisle(m, low, 0, (0, n), (7.8, 11.5))
    aisle(m, low, -.9, (WIDE, s), (10.6, 11.5))


def raised_gable(m, u, mid):
    """A wall across the nave over the slates: a coping that ends in short level pieces, a slate cap with two
    slopes on its flat top, a ball and a cross (photo 10)."""
    f = Frame(uv(u, mid - 5.0), uv(u, mid + 5.0))
    f.shape(m, BODY, [(-5, y(11)), (5, y(11)), (5, y(14.75)), (4.3, y(14.8)), (1.05, y(16.95)), (-1.05, y(16.95)),
                      (-4.3, y(14.8)), (-5, y(14.75))], .25, .5)
    for e in (-1, 1):
        for drop, wide, out in ((0, .85, 0), (.17, .68, -.06)) if m.full else ((0, .85, 0),):
            m.beam(PALE, f.p(e * 4.35, y(14.88 - drop), 0), f.p(e * 1.0, y(17.08 - drop), 0), wide, .2)
            a, b = e * 4.25, e * (5.4 + out)
            f.block(m, PALE, min(a, b), max(a, b), y(14.74 - drop), y(14.95 - drop), -wide / 2 + .01, wide / 2 - .01)
    f.block(m, PALE, -1.12, 1.12, y(16.95), y(17.17), -.42, .42)
    f.shape(m, SLATE, [(-1.4, y(16.98)), (1.4, y(16.98)), (.92, y(17.42)), (-.92, y(17.42))], .48, 1.3)
    c = f.at(0)
    ball(m, 'metal_painted__8a5a44', (c[0], y(17.55), c[1]), .17, 8 if m.full else 5)
    thin_cross(m, c, y(17.6), 1.25, f.d)


def thin_cross(m, c, h, height, d, mat=IRON, ends=False):
    """`ends`: small balls on the arms and in the middle."""
    w, middle = height * .3, h + height * .7
    tips = [(c[0] - d[0] * w, middle, c[1] - d[1] * w), (c[0] + d[0] * w, middle, c[1] + d[1] * w), (c[0], h + height, c[1])]
    crucifix(m, mat, c, h, d, height, [(height * .7, w)], .06)
    for p in tips + [(c[0], middle, c[1])] if ends else ():
        ball(m, mat, p, .075, 6)


def aisle(m, low, u0, across, heights):
    """A lower roof against the nave, tall windows under it."""
    (v0, v1), (h0, h1) = across, heights
    e = -1 if v0 < v1 else 1
    f = Frame(uv(LONG, v0), uv(u0, v0)) if e < 0 else Frame(uv(u0, v0), uv(LONG, v0))
    wins = [(s, y(3.4), 1.2, 2.7, .6, 'sash') for s in row(f.length, 4.4, 2.6)]
    wall(m, BODY, f, low, y(h0), wins if e < 0 else [(s, y(4.6), 1.1, 2.2, .55, 'sash') for s in row(f.length, 5, 3)], deep=.4)
    cornice(m, f, y(h0), PALE)
    slope(m, [(u0 - .1, v0 + e * .5, h0 - .15), (LONG + .2, v0 + e * .5, h0 - .15), (LONG + .2, v1, h1), (u0 - .1, v1, h1)])
    for u, out in ((u0, -1), (LONG, 1)):
        a, b = uv(u, v0), uv(u, v1)
        m.face(BODY, [(a[0], low, a[1]), (b[0], low, b[1]), (b[0], y(h1 - .1), b[1]),
                      (a[0], y(h0 - .1), a[1])], (.931 * out, 0, .364 * out))
    if e < 0:
        m.solid(f.a, f.b, .4, low, y(h0))
        f.block(m, RUBBLE, -f.length / 2, f.length / 2, low, y(1.25), -.05, .14)


def scrolls(m, front):
    """Bare walls that fall in a curve from the tower to a flat scroll on either side (photographs 02, 10)."""
    f = Frame(front.at(-3.6, -6.4), front.at(3.6, -6.4))
    curve = ((0, 17.5), (.9, 16.8), (1.9, 15.85), (2.9, 15.2), (3.8, 14.75), (4.6, 14.4), (5.3, 13.95))
    for e, k in ((-1, 1.0), (1, .66)):
        x = lambda d: e * (3.4 + d * k)
        f.shape(m, SCROLL, [(x(-.5), y(8)), (x(6.6), y(8)), (x(6.6), y(12.86)), (x(5.3), y(12.86))] +
                [(x(d), y(h)) for d, h in curve[::-1]] + [(x(-.5), y(17.5))], 0, .8)
        for (d0, h0), (d1, h1) in zip(curve, curve[1:]):
            m.beam(PALE, f.p(x(d0), y(h0), -.4), f.p(x(d1 + .08), y(h1), -.4), 1.0, .2)
        oval = lambda r, steps: [(x(5.95) + a * .82 * k, y(13.42) + b * .54) for a, b in disc(0, 0, r, steps)]
        f.shape(m, SCROLL, oval(1.0, 16 if m.full else 7), .14, 1.08)
        if m.full:
            spiral(m, f, x(5.95), y(13.42), (e * .82 * k, .54))
        f.block(m, STONE, min(x(-.5), x(6.75)), max(x(-.5), x(6.75)), y(12.55), y(12.9), -.95, .16)


def spiral(m, f, s, h, size):
    """The coil of a scroll as a raised band."""
    at = lambda t, r: (s + math.cos(t) * r * size[0], h + math.sin(t) * r * size[1])
    turns = [(.6 + .42 * k, .92 - .72 * k / 34) for k in range(35)]
    for (t, r), (q, g) in zip(turns, turns[1:]):
        f.shape(m, STONE, [at(t, r), at(q, g), at(q, g - .11), at(t, r - .11)], .22, .1)


def chapel(m, low):
    """An eight-sided chapel in the north aisle under a slate dome with a glazed lantern (photo 10)."""
    c, turn, sides = uv(8.6, 4.3), math.pi / 8 + math.atan2(.364, .931), 8
    r = 3.5
    corner = lambda k, r: (c[0] + r * math.cos(turn + math.pi * k / 4), c[1] + r * math.sin(turn + math.pi * k / 4))
    for k in range(8):
        f = Frame(corner(k + 1, r), corner(k, r))
        wall(m, BODY, f, low, y(10.6), [(0, y(8.75), .9, 1.35, .45, 'sash')] if f.n[1] < .5 else (), deep=.25)
    ring(m, PALE, c, [(3.55, y(10.35)), (3.8, y(10.6)), (3.8, y(10.72))], sides, turn=turn, smooth=False)
    annulus(m, PALE, c, 3.3, 3.55, y(10.35), sides, (0, -1, 0), turn)
    rows = [(3.85, 10.7), (3.6, 11.1), (3.3, 11.75), (2.75, 12.5), (1.95, 13.08), (1.25, 13.32)]
    ring(m, DOME, c, [(a, y(h)) for a, h in rows], sides, turn=turn, smooth=False)
    for k in range(8 if m.full else 0):
        for (a, h), (b, g) in zip(rows, rows[1:]):
            p, q = corner(k, a), corner(k, b)
            m.beam(DOME_RIB, (p[0], y(h), p[1]), (q[0], y(g), q[1]), .16, .1)
    lantern(m, c)


def lantern(m, c):
    """Six sides, a wide arched window in each, a bent cap and a pale cross with round ends (photo 10)."""
    turn, r, wall_mat = math.atan2(.364, .931) + math.pi / 6, 1.08, 'plaster_worn__99938a'
    corner = lambda k, r: (c[0] + r * math.cos(turn + math.pi * k / 3), c[1] + r * math.sin(turn + math.pi * k / 3))
    ring(m, DOME_RIB, c, [(1.4, y(13.2)), (1.4, y(13.43)), (1.1, y(13.46))], 8, turn=turn, smooth=False)
    ring(m, wall_mat, c, [(r, y(13.44)), (r, y(15.32)), (1.24, y(15.42)), (1.4, y(15.6))], 6, turn=turn, smooth=False)
    pane = lambda w, foot, top: [(-w, y(foot)), (w, y(foot))] + arc(0, y(top), w, w, 8 if m.full else 2)
    for k in range(6):
        f = Frame(corner(k + 1, r), corner(k, r))
        f.shape(m, 'glass__4a525a', pane(.41, 13.5, 14.85), .02)
        f.shape(m, 'plain__dfe3e2', pane(.31, 13.58, 14.81), .035)
        if m.full:
            m.box(PALE, corner(k, r - .03), f.d, .07, .07, y(13.44), y(14.8))
            m.box(PALE, corner(k, r - .03), f.d, .1, .1, y(14.8), y(14.89), bottom=True)
            for s in (-.15, 0, .15):
                f.block(m, PALE, s - .009, s + .009, y(13.58), y(15.05), .03, .05)
            for h in range(6):
                f.block(m, PALE, -.31, .31, y(13.78 + .2 * h), y(13.798 + .2 * h), .03, .05)
    rows = [(1.6, 15.54), (1.32, 15.75), (1.12, 16.0), (1.0, 16.36), (.78, 16.65), (.45, 16.82), (.12, 16.86)]
    ring(m, DOME, c, [(a, y(h)) for a, h in rows], 6, turn=turn, smooth=False)
    annulus(m, DOME, c, 1.0, 1.6, y(15.54), 6, (0, -1, 0), turn)
    lathe(m, GOLD, c, y(16.82), [(.13, 0), (.2, .1), (.12, .2), (.22, .34), (.16, .48), (.03, .6)], 10)
    thin_cross(m, c, y(17.4), 1.15, (.8, -.6), PALE_METAL, m.full)


def chancel(m, low):
    """The east part with cut corners between buttresses (guess: only the outline is known)."""
    pts = outline(CHURCH)
    plan = [uv(LONG, 0), uv(LONG, 11.2)] + [pts[k] for k in (5, 6, 7, 8)]
    eave = 10.8
    for a, b in zip(plan, plan[1:] + plan[:1]):
        f = Frame(a, b)
        if a == plan[0]:
            f.wall(m, BODY, -f.length / 2, f.length / 2, low, y(eave))
            continue
        south = a == plan[1]
        places = row(f.length, 5.0, 2.6) if f.length > 5 else [0] if f.length > 3.6 else []
        high = (7.0, 2.6) if south else (3.8, 5.2)         # the cells stand against the south wall
        south_wins = [(s, y(high[0] + 1.2 * south), 1.3, high[1] - .4 * south, .65, 'sash') for s in places]
        wall(m, BODY, f, low, y(eave), south_wins, deep=.45)
        cornice(m, f, y(eave), PALE)
        if not south:
            f.block(m, RUBBLE, -f.length / 2, f.length / 2, low, y(1.25), -.05, .14)
            m.solid(a, b, .4, low, y(eave))
            for s in ([-f.length / 2 + .54] + [(p + q) / 2 for p, q in zip(places, places[1:])] if f.length > 8 else
                      [-f.length / 2 + .5, f.length / 2 - .5] if f.length > 5 else []):
                buttress(m, f, s, low)
    roof = old_roofs.Roof(plan, [(0, 0), (1, .74)], .45, [i for i, s in enumerate(old_roofs.edges(old_roofs.outward(plan)))
                                                          if s[4][0] < -.8])
    for i, face in roof.faces():
        n = roof.sides[i][4]
        m.face(SLATE, [(x, y(eave) + h, z) for x, h, z in face], (n[0] * .5, 1, n[1] * .5))
    m.lid(PALE, roof.outline(), y(eave) - .333, (0, -1, 0))
    f = Frame(plan[0], plan[1])
    f.shape(m, BODY, [(-f.length / 2 - .42, y(eave - .37)), (f.length / 2 + .42, y(eave - .37)), (0, y(eave) + roof.top() - .05)],
            .46, .66)                                     # as far out as the roof


def buttress(m, f, s, low):
    """Two steps with sloping stone caps."""
    for half, top, o in ((.45, 5.2, 1.25), (.42, 8.6, .75)):
        f.block(m, BODY, s - half, s + half, low, y(top), -.05, o)
        m.face(PALE, [f.p(s - half - .06, y(top - .02), o + .1), f.p(s + half + .06, y(top - .02), o + .1),
                      f.p(s + half + .06, y(top + .8), .02), f.p(s - half - .06, y(top + .8), .02)], (f.n[0], 1, f.n[1]))
        for e in (-1, 1):
            m.face(BODY, [f.p(s + e * half, y(top - .05), o), f.p(s + e * half, y(top - .05), 0),
                          f.p(s + e * half, y(top + .74), 0)], (e * f.d[0], 0, e * f.d[1]))
    m.solid(f.at(s, .1), f.at(s, 1.25), .45, low, y(8))


def build(m, grade):
    low = min(grade(*p) for p in outline(CHURCH) + outline(CELLS)) - 1.2
    front = Frame(street(END), street(JOINT))
    tower(m, front, low, grade)
    scrolls(m, front)
    body(m, low)
    chapel(m, low)
    chancel(m, low)
    cells(m, grade, JOINT)
    refectory(m, grade)


SIGHTS = {'dominican-monastery': Sight('Домініканський монастир із костелом Святого Миколая', CHURCH, build,
                                       replaces=(CHURCH, CELLS, REFECTORY), reach=60)}
