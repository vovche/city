"""The Armenian bell tower, OpenStreetMap way 193661520: 11.9 x 9.3 m, four storeys between string courses, each a
little narrower than the one below, round turrets on the corners and a shingle roof with a copper lantern.

Heights come from the camera of photograph 17, found by least squares over the outline of the map (photograph 20 agrees
within a metre): strings 7.1, 13.7 and 19.35 m, foot of the lantern 27.5, its eaves 30.5, ball 34.2 m over the yard.
guess: the stage at the ground of the western side below its lantern.
"""
import math

from sight_kit import DOWN, Frame, Hole, annulus, ball, circle, flight, lathe, ring, walls
from castle_parts import Opening
from town_kit import GLASS, IRON
from sky import crucifix

PLASTER, WORN, BARE = 'plaster_worn__d9c9ac', 'plaster_worn__b9aa90', 'stone_rubble__a2967f'
STRING, QUOIN = 'stone_plinth__9c8f76', 'stone_plinth__d3c19b'
SHINGLE, COPPER, BALL = 'wood_shingle__51473d', 'metal_painted__4c625a', 'metal_painted__7a5238'
FRAME, OAK, PLANKS = 'wood_raw__4a3426', 'door_oak__4d3f31', 'wood_planks__6b5643'
WHITE = 'plaster_worn__e6e2d8'
CORNERS = [p for p in walls(193661520) if p != (-53.45, 471.8)]            # a point in the middle of the southern side
BASE = 54.9
S1, S2, S3, EAVE = BASE + 7.1, BASE + 13.7, BASE + 19.35, BASE + 21.75
STAGES = ((None, S1, 0.0, .1), (S1, S2, .2, .3), (S2, S3, .42, .52), (S3, EAVE, 1.0, 1.0))
SOUTH, EAST, NORTH, WEST = range(4)
R = 1.28                                                                    # of the turrets


def turned():
    """Corners south-west, south-east, north-east, north-west."""
    first = min(range(4), key=lambda k: math.dist(CORNERS[k], (-59.8, 470.32)))
    ring4 = CORNERS[first:] + CORNERS[:first]
    return ring4 if ring4[1][0] > -50 else [ring4[0], *reversed(ring4[1:])]


BOX = turned()
AXIS = Frame(BOX[0], BOX[1])
HALF = (AXIS.length / 2, math.dist(BOX[1], BOX[2]) / 2)
C = (sum(p[0] for p in BOX) / 4, sum(p[1] for p in BOX) / 4)


def rect(u, v):
    """Corners of a rectangle with these half sides on the axes of the tower."""
    (dx, dz), (nx, nz) = AXIS.d, AXIS.n
    return [(C[0] + dx * u * a + nx * v * b, C[1] + dz * u * a + nz * v * b) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]


def plan(inset):
    return rect(HALF[0] - inset, HALF[1] - inset)


def side(k, inset):
    p = plan(inset)
    return Frame(p[k], p[(k + 1) % 4])


def mould(m, mat, rows):
    """Mitred mouldings and roofs: rows of (half length, half width, height), up and round the profile."""
    for (u0, v0, y0), (u1, v1, y1) in zip(rows, rows[1:]):
        low, high = rect(u0, v0), rect(u1, v1)
        for k in range(4):
            j = (k + 1) % 4
            n = (AXIS.n, AXIS.d, tuple(-q for q in AXIS.n), tuple(-q for q in AXIS.d))[k]
            step = (v1 - v0) if k % 2 == 0 else (u1 - u0)
            pts = [(low[k][0], y0, low[k][1]), (low[j][0], y0, low[j][1]),
                   (high[j][0], y1, high[j][1]), (high[k][0], y1, high[k][1])]
            m.face(mat, pts, (n[0] * (y1 - y0), -step, n[1] * (y1 - y0)))


def course(m, mat, inset, y, out=.28, high=.34, back=.3):
    """A string course: a hollow below, a weathered slope above."""
    rows = ((.02, -.12), (-out * .55, -.02), (-out, .02), (-out, .14), (back, high))
    if not m.full:
        rows = ((0, 0), (-out, 0), (back, high))
    mould(m, mat, [(HALF[0] - inset - o, HALF[1] - inset - o, y + h) for o, h in rows])


def windows(k, stage):
    """Openings of one side, offsets from its middle: the same column on every side, photographs 11, 13, 17, 20."""
    s = .35 if k == EAST else 0
    if stage == 0:
        if k == EAST:
            return [Hole(s, BASE + 2.85, 1.05, 1.9, .75, back=GLASS, deep=.45, trim=QUOIN, pointed=True, sill=True)]
        if k == SOUTH:
            return [Hole(.5, BASE + .1, 1.0, 2.15, back=OAK, deep=.45, trim=WHITE),
                    Hole(-4.2, BASE + 2.6, .9, 2.0, back=OAK, deep=.4)]
        return [Hole(2.0, BASE + .5, 2.1, 2.9, .9, back=WORN, deep=.22)] if k == NORTH else []
    if stage == 1:
        loop = Hole(s, S2 - 1.95, 1.35, 1.05, .3, deep=.5)
        return [loop] if k == NORTH else [loop, Hole(s, S1 + .42, .95, 1.75, .475, deep=.55)]
    if stage == 2:
        return [Hole(s, S2 + 2.1, 1.3, 2.3, .65, back=GLASS, deep=.3)]
    return [Hole(s, S3 + .7, 1.1, .85, deep=.45)]


def shell(m, foot):
    for stage, (y0, y1, a, b) in enumerate(STAGES):
        low, high = plan(a), plan(b)
        for k in range(4):
            j = (k + 1) % 4
            mid = [low[k], low[j]]
            m.panel(PLASTER, *mid, foot if y0 is None else y0, y1, windows(k, stage), high[k], high[j])
            if m.full:
                details(m, k, stage, side(k, (a + b) / 2))
    for k in range(4):
        a, b = side(k, .45), side(k, 0).length / 2
        m.solid(a.at(-b), a.at(b), .45, foot, S1)
    course(m, STRING, .1, S1)
    course(m, STRING, .3, S2)
    course(m, STRING, .52, S3, back=.52)


def details(m, k, stage, f):
    s = .35 if k == EAST else 0
    if stage == 2:                                         # panes and the rusticated frame of the upper window
        y = S2 + 2.1
        f.block(m, FRAME, s - .04, s + .04, y, y + 2.25, -.32, -.2)
        for h in (.06, .62, 1.18, 1.7):
            f.block(m, FRAME, s - .62, s + .62, y + h - .03, y + h + .03, -.33, -.22)
        for q in range(5):
            for d in (-1, 1):
                f.block(m, QUOIN, *sorted((s + d * .7, s + d * 1.02)), y - .1 + q * .36, y + .22 + q * .36, -.1, .1)
        for q in range(7):
            a0, a1 = (math.pi * (q + e) / 7 for e in (.05, .95))
            f.shape(m, QUOIN, [(s + r * math.cos(a), y + 1.68 + r * math.sin(a))
                               for r, a in ((.72, a0), (1.05, a0), (1.05, a1), (.72, a1))], .1, .2)
    if stage == 0 and k == EAST:
        for d in (-.3, 0, .3):
            f.block(m, IRON, s + d - .015, s + d + .015, BASE + 2.85, BASE + 4.6, -.24, -.21)
        for h in (.4, .8, 1.2):
            f.block(m, IRON, s - .5, s + .5, BASE + 2.85 + h - .015, BASE + 2.85 + h + .015, -.2, -.17)
    if stage in (1, 3):                                    # the sill and the cheeks of the wide loops lead to a dark opening
        y, w, h, deep = (S2 - 1.95, 1.35, 1.05, .47) if stage == 1 else (S3 + .7, 1.1, .85, .42)
        near, far, up, drop = w / 2 - .01, w / 2 - .14, .3 * h, .27 if stage == 1 else .01   # under the arch
        f_at = lambda q, high, o: f.p(s + q, y + high, o)
        m.face(WORN, [f_at(-near, .02, -.07), f_at(near, .02, -.07), f_at(far, up, -deep), f_at(-far, up, -deep)],
               (f.out[0] * .5, 1, f.out[2] * .5))
        for d in (-1, 1):
            m.face(WORN, [f_at(d * near, .02, -.07), f_at(d * far, up, -deep), f_at(d * far, h - drop / 2, -deep),
                          f_at(d * near, h - drop, -.07)],
                   (f.out[0] * .3 - d * f.d[0], 0, f.out[2] * .3 - d * f.d[1]))


def quoins(m):
    """Corner stones, by turns long and short, and the engaged columns of the third storey."""
    for y0, y1, a, b in ((BASE + 1.0, S1 - .3, 0, .1), (S1 + .4, S2 - .3, .2, .3), (S2 + 4.2, S3 - .3, .47, .52)):
        count = round((y1 - y0) / .47)
        for q in range(count):
            y = y0 + (y1 - y0) * q / count
            inset = a + (b - a) * (y - y0) / (y1 - y0)
            for k in range(4):
                f = side(k, inset)
                h = f.length / 2
                wide = .95 if (q + k) % 2 else .5
                for d in (-1, 1):
                    long = wide if d > 0 else 1.45 - wide
                    f.block(m, QUOIN, *sorted((d * (h - long), d * (h + .035))), y, y + (y1 - y0) / count - .03, -.1, .035)
    for p in plan(.55):
        lathe(m, QUOIN, p, S2, [(.3, .3), (.3, .45), (.24, .5), (.24, 1.2), (.29, 1.25), (.29, 1.35), (.24, 1.4), (.22, 3.5),
                                (.28, 3.6), (.28, 3.75), (.4, 3.95), (.4, 4.12), (.05, 4.3)], 8)


def patches(m):
    """Places where the plaster has fallen, and the bare courses at the foot."""
    for k, y, inset, blots in ((SOUTH, S2, .45, ((-3.6, 2.6, 1.0), (3.4, 2.9, 1.1), (2.7, 1.2, .9))),
                               (NORTH, S1, .25, ((3.3, 2.5, 1.0), (.9, 2.7, .95), (1.9, 4.2, .35))),
                               (EAST, S2, .45, ((-.2, 4.9, .8),)), (WEST, S1, .24, ((-2.2, 2.8, .7),))):
        f = side(k, inset)
        for s, h, r in blots:
            rim = [(s + r * (1 + .16 * math.sin(q * 2.3 + s)) * math.cos(q * math.pi / 8),
                    y + h + r * (.72 + .16 * math.sin(q * 1.9 + s)) * math.sin(q * math.pi / 8)) for q in range(16)]
            f.shape(m, BARE, rim, .05, .1)
    for k in range(4):
        f = side(k, 0)
        h = f.length / 2 + .05
        for s0, s1 in ([(-h, -.35), (1.35, h)] if k == SOUTH else [(-h, .7), (3.3, h)] if k == NORTH else [(-h, h)]):
            f.block(m, BARE, s0, s1, BASE - 1.6, BASE + .85, -.1, .05)


def turrets(m):
    for p in plan(.62 + R):
        sides = 16 if m.full else 8
        holes = [Opening(a, S3 + 1.2, .16, .3, deep=.3) for a in range(10, 360, 60)] if m.full else ()
        ring(m, QUOIN, p, [(R + .06, S3 + .1), (R, S3 + .5)], sides)
        ring(m, PLASTER, p, [(R, S3 + .5), (R, S3 + 2.0)], sides, holes)
        ring(m, STRING, p, [(R, S3 + 2.0), (R + .22, S3 + 2.3), (R + .24, S3 + 2.45)], sides)
        y = S3 + 2.45
        annulus(m, FRAME, p, R - .1, R + .4, y, sides, DOWN)
        ring(m, SHINGLE, p, [(R + .4, y), (R + .1, y + .3), (.95, y + .75), (.6, y + 1.3), (.5, y + 1.31)], sides)
        y += 1.3
        ring(m, COPPER, p, [(.6, y), (.6, y + .14), (.42, y + .15), (.42, y + .3), (.2, y + .31)], 8, smooth=False)
        if m.full:
            for c in circle(p, .4, 8):
                m.box(COPPER, c, (1, 0), .05, .05, y + .3, y + 1.15)
            ring(m, 'plain__2a2926', p, [(.27, y + .3), (.27, y + 1.15)], 6)
        else:
            ring(m, 'plain__2a2926', p, [(.4, y + .3), (.4, y + 1.15)], 6)
        ring(m, COPPER, p, [(.44, y + 1.1), (.62, y + 1.16), (.34, y + 1.45), (.16, y + 1.9), (.06, y + 2.25)], 8, smooth=False)
        annulus(m, COPPER, p, .3, .62, y + 1.155, 8, DOWN)
        ball(m, BALL, (p[0], y + 2.3, p[1]), .12, 6)
        vane(m, p, y + 2.3, .85)


def vane(m, c, y, high):
    crucifix(m, IRON, c, y, (1, 0), high, [(high * .78, high * .22)], .035)


def crown(m):
    """Eaves, the swept shingle roof, and the eight-sided lantern with its copper spire."""
    u, v = HALF
    mould(m, STRING, [(u - 1.02, v - 1.02, EAVE - .35), (u - .8, v - .8, EAVE - .1), (u - .78, v - .78, EAVE + .02)])
    a, b, top = u - .62, v - .62, 1.15
    rows = [(1.0, 0), (.85, .4), (.64, 1.35), (.42, 2.8), (.2, 4.4), (0, 5.75)]
    grow = lambda t, half: top + (half - top) * t
    mould(m, FRAME, [(u - 1.0, v - 1.0, EAVE + .02), (a, b, EAVE + .02)])
    rows = rows if m.full else rows[::2] + rows[-1:]
    mould(m, SHINGLE, [(a, b, EAVE + .02), *[(grow(t, a), grow(t, b), EAVE + .1 + h) for t, h in rows]])
    y, turn = EAVE + 5.65, math.atan2(AXIS.d[1], AXIS.d[0]) + math.pi / 8
    ring(m, COPPER, C, [(1.72, y), (1.72, y + .2), (1.34, y + .55)], 8, turn=turn, smooth=False)
    face = math.degrees(turn - math.pi / 8)
    holes = [Opening(face + 90 * k, y + .75, .72, 1.75, .36, back=GLASS, deep=.25) for k in range(4)]
    ring(m, COPPER, C, [(1.34, y + .55), (1.34, y + 2.85)], 8, holes, turn, False)
    if m.full:
        for k in range(8):                                 # pilasters on the edges, bars of the windows
            m.box(COPPER, circle(C, 1.31, 8, turn)[k], (1, 0), .1, .1, y + .5, y + 2.85)
        for k in range(4):
            q = math.radians(face + 90 * k)
            d, w = (math.cos(q), math.sin(q)), (-math.sin(q), math.cos(q))
            at = lambda s, h: (C[0] + d[0] * 1.06 + w[0] * s, y + h, C[1] + d[1] * 1.06 + w[1] * s)
            m.beam(FRAME, at(0, .75), at(0, 2.5), .06)
            for h in (1.3, 1.95):
                m.beam(FRAME, at(-.36, h), at(.36, h), .05)
    annulus(m, COPPER, C, 1.1, 1.72, y + 2.8, 8, DOWN, turn)
    ring(m, COPPER, C, [(1.72, y + 2.8), (1.72, y + 2.95), (1.28, y + 3.25), (1.05, y + 3.6), (.75, y + 3.85),
                        (.38, y + 3.95)], 8, turn=turn, smooth=False)
    ring(m, COPPER, C, [(.3, y + 3.9), (.55, y + 4.15), (.6, y + 4.35), (.42, y + 4.65), (.3, y + 4.72), (.36, y + 4.8),
                        (.16, y + 6.0), (.06, y + 6.8)], 8, turn=turn, smooth=False)
    ball(m, BALL, (C[0], y + 6.95, C[1]), .24, 8 if m.full else 5)
    vane(m, C, y + 7.0, 1.75)


def landing(m, grade):
    """The wooden stairs to the upper door in the south-western corner, photographs 17 and 19."""
    f = side(SOUTH, 0)
    y = BASE + 2.55
    f.block(m, PLANKS, -4.95, -3.45, y - .12, y, .06, 1.45)
    for s in (-4.85, -3.55):
        f.block(m, FRAME, s - .06, s + .06, grade(*f.at(s, 1.35)) - .5, y + .95, 1.29, 1.41)
    for h in (.45, .88):
        f.block(m, FRAME, -4.85, -3.55, y + h, y + h + .07, 1.31, 1.39)
        f.block(m, FRAME, -4.9, -4.8, y + h, y + h + .07, .08, 1.35)
    if m.full:
        low = grade(*f.at(-.3, .75))
        flight(m, PLANKS, f.at(-.3, .75), f.at(-3.5, .75), .45, low, y, .2)
        m.beam(FRAME, f.p(-.4, low + .95, 1.28), f.p(-3.55, y + .92, 1.28), .07)
        m.beam(FRAME, f.p(-.4, low - .3, 1.28), f.p(-.4, low + .98, 1.28), .09)
        m.deck(.2, (*f.at(-3.4, .75), y), (*f.at(-4.6, .75), y))


def bracket(m):
    """The street lantern on the western side, photograph 10."""
    f = side(WEST, .05)
    y = BASE + 4.6
    p = f.p(1.6, y, .9)
    m.beam(IRON, f.p(1.6, y - .5, .0), f.p(1.6, y + .3, .1), .05)
    m.beam(IRON, f.p(1.6, y + .3, .1), f.p(1.6, y + .3, .9), .05)
    c = (p[0], p[2])
    ring(m, 'plain__f1ead0', c, [(.12, y - .5), (.2, y - .1)], 4, smooth=False)
    ring(m, IRON, c, [(.25, y - .1), (.1, y + .1), (.03, y + .3)], 4, smooth=False)


def tower(m, grade):
    foot = min(grade(*p) for p in plan(-.5)) - 1.0
    shell(m, foot)
    turrets(m)
    crown(m)
    if m.full:
        quoins(m)
        patches(m)
        landing(m, grade)
        bracket(m)
