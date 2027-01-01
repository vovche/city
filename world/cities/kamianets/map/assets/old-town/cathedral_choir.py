"""Choir of the cathedral: stepped buttresses with metal caps, lancets, the crucifix niche, a broken roof.

The south side and the east end follow the photographs: three lancets between two buttresses, a slanted bay with
a wide lancet, a deep block with the niche. The north side is not on any photograph, its bays are a guess.
"""
from math import cos, pi, sin

from old_roofs import Roof, edges
from town_kit import UP, Hole
from cathedral_chapels import lancets, pipe
from cathedral_parts import ROOF, RUBBLE, STONE_DARK, WHITE, YELLOW, Frame, ball, curve, ledge, moulding, rib, tube

WOOD = 'wood_planks__4c2a22'
SIDE, CORNER, END, START = 9.55, -4.6, -1.6, -14.3
BLOCK, FRONT = 2.8, .1
NICHE, SPRING, FLOOR = 1.8, 13.2, 8.5


def roof(m, plan, y, profile, ends=(), over=0.0):
    for _, face in Roof(plan, profile, over, ends).faces():
        m.face(ROOF, [(x, y + h, z) for x, h, z in face], UP)


def verge(m, line, y, out):
    """Metal edge of a roof, which hides the top of the cornice under it; `y` is the edge itself."""
    if m.full:
        moulding(m, ROOF, line, y - .13, [(out - .34, 0), (out, 0), (out, .13)])


def buttress(m, p, look, low, y, half=.36, deep=1.05):
    """Two offsets under sloping metal caps and a flat strip up to the cornice."""
    f = Frame((p[0] - look[1], p[1] + look[0]), (p[0] + look[1], p[1] - look[0]))
    if f.n[0] * look[0] + f.n[1] * look[1] < 0:
        f = Frame(f.b, f.a)
    if not m.full:
        f.block(m, YELLOW, -half, half, low, y + 14.6, -.3, deep * .8)
        return
    f.block(m, RUBBLE, -half - .08, half + .08, low, y + 4.5, -.3, deep + .1)
    f.block(m, YELLOW, -half + .03, half - .03, y + 14.5, y + 16.59, -.3, .24)
    f.block(m, STONE_DARK, -half - .05, half + .05, y + 8.2, y + 8.38, -.3, deep + .09)
    for bottom, top, out, back, rise in ((low, y + 11, deep, deep * .72, .16), (y + 10.95, y + 14.3, deep * .74, .2, .5)):
        f.block(m, YELLOW, -half, half, bottom, top, -.3, out)
        for s in (-half, half):
            m.face(YELLOW, [f.p(s, top, out), f.p(s, top + rise, back), f.p(s, top, back)], (f.d[0] * s, 0, f.d[1] * s))
        over, w = .12, half + .07
        low_edge, high_edge = top - over * rise / (out - back), top + rise
        cap = [(-w, low_edge, out + over), (w, low_edge, out + over), (w, high_edge, back - .02), (-w, high_edge, back - .02)]
        lift = lambda h: [f.p(s, v + h, o) for s, v, o in cap]
        m.face(ROOF, lift(.07), (f.out[0], 1, f.out[2]))
        m.face(ROOF, lift(.02), (-f.out[0], -1, -f.out[2]))
        above, below = lift(.07), lift(.02)
        for i, side in ((0, f.out), (1, (f.d[0], 0, f.d[1])), (3, (-f.d[0], 0, -f.d[1]))):
            j = (i + 1) % 4
            m.face(ROOF, [below[i], below[j], above[j], above[i]], side)


def shell(m, face, y):
    """Rounded back of the niche with a half dome over it."""
    deep, n = 1.4, 8
    at = lambda t, scale, h: face.p(NICHE * scale * cos(t), y + h, -.25 - (deep - .25) * scale * sin(t))
    rings = [(1, FLOOR), (1, SPRING)] + [(cos(k * pi / 8), SPRING + NICHE * sin(k * pi / 8)) for k in (1, 2, 3)] + [
        (.001, SPRING + NICHE)]
    for (s0, h0), (s1, h1) in zip(rings, rings[1:]):
        for k in range(n):
            a, b = pi * k / n, pi * (k + 1) / n
            t = (a + b) / 2
            inward = (-face.d[0] * cos(t) + face.n[0] * sin(t), -.6 * (h0 >= SPRING), -face.d[1] * cos(t) + face.n[1] * sin(t))
            m.face(YELLOW, [at(a, s0, h0), at(b, s0, h0), at(b, s1, h1), at(a, s1, h1)], inward)
    m.face(STONE_DARK, [face.p(NICHE, y + FLOOR, 0)] + [at(pi * k / n, 1, FLOOR) for k in range(n + 1)]
           + [face.p(-NICHE, y + FLOOR, 0)], UP)


def crucifix(m, face, y):
    """A tall wooden cross in the mouth of the niche."""
    o = -.3
    m.beam(WOOD, face.p(0, y + FLOOR, o), face.p(0, y + 13.5, o), .2)
    m.beam(WOOD, face.p(-1, y + 12.55, o), face.p(1, y + 12.55, o), .18)
    at = lambda s, h: face.p(s, y + h, o + .2)
    for sign in (-1, 1):
        tube(m, STONE_DARK, [(at(0, 12.3), .08), (at(sign * .85, 12.56), .05)], 5)
        tube(m, STONE_DARK, [(at(sign * .07, 11.4), .1), (at(sign * .04, 10.4), .05)], 5)
    tube(m, STONE_DARK, [(at(0, 11.3), .14), (at(0, 11.75), .13), (at(0, 12.25), .17), (at(0, 12.4), .07)], 7)
    ball(m, STONE_DARK, at(0, 12.6), .14, 6)


def calvary(m, end, y, low):
    """The deep block at the east end: a rounded niche with the crucifix under a lean-to roof."""
    out = FRONT - END
    face = Frame(end.at(-BLOCK, out), end.at(BLOCK, out))
    niche = Hole(0, y + FLOOR, 2 * NICHE, SPRING - FLOOR + NICHE, NICHE, back='open' if m.full else STONE_DARK, deep=.25)
    face.wall(m, YELLOW, -BLOCK, BLOCK, low, y + 15.5, holes=[niche])
    sides = Frame(end.at(-BLOCK), end.at(-BLOCK, out)), Frame(end.at(BLOCK, out), end.at(BLOCK))
    for side in sides:
        side.wall(m, YELLOW, -out / 2, out / 2, low, y + 15.5)
        side.shape(m, YELLOW, [(-out / 2, y + 15.5), (out / 2, y + 15.5), (-out / 2 if side is sides[1] else out / 2, y + 15.52),
                               (out / 2 if side is sides[1] else -out / 2, y + 16.35)], 0)
        m.solid(side.a, side.b, .3, low, y + 15.5)
    m.solid(face.a, face.b, .3, low, y + 15.5)
    w = BLOCK + .45
    for lift, up in ((.1, 1), (0, -1)):
        m.face(ROOF, [end.p(-w, y + 15.3 + lift, out + .42), end.p(w, y + 15.3 + lift, out + .42),
                      end.p(w, y + 16.45 + lift, -.02), end.p(-w, y + 16.45 + lift, -.02)],
               (end.out[0] * up, up, end.out[2] * up))
    if not m.full:
        return
    face.block(m, ROOF, -w, w, y + 15.29, y + 15.41, .38, .43)
    shell(m, face, y)
    for s in (-NICHE - .42, NICHE + .42):
        face.block(m, STONE_DARK, s - .42, s + .42, y + SPRING - .12, y + SPRING + .1, -.05, .13)
        face.block(m, YELLOW, s - .4, s + .4, y + SPRING - 2, y + SPRING - 1.82, -.05, .08)
    arc = curve(12, NICHE + .1, 0, pi, 0, y + SPRING + .1)
    for p, q in zip(arc, arc[1:]):
        rib(m, STONE_DARK, face, p, q, .04, .14, .2)
    crucifix(m, face, y)


def choir(m, east, y, low):
    """Straight sides, two slanted bays and the block of the niche under one broken roof."""
    apse = [east.at(s, o) for s, o in ((-SIDE, START), (-SIDE, CORNER), (-4.3, END), (4.3, END), (SIDE, CORNER), (SIDE, START))]
    walls = [Frame(a, b) for a, b, *_ in edges(apse)[:-1]]
    windows = (((-.91, 1.5), (1.37, 1.5), (3.65, 1.5)), ((0, 2.4),), (), ((0, 2.4),), ((-2.2, 1.7), (2.2, 1.7)))
    for f, row in zip(walls, windows):
        m.solid(f.a, f.b, .34, low, y + 16.8)
        lancets(m, f, low, y + 16.8, [(s, y + 8.7, w, 6.9) for s, w in row])
    calvary(m, walls[2], y, low)
    Frame(apse[-1], apse[0]).shape(m, YELLOW, [(-9.5, y + 17), (9.5, y + 17), (9.5, y + 17.8), (8, y + 21.1), (0, y + 22.6),
                                               (-8, y + 21.1), (-9.5, y + 17.8)], .02)
    block = [east.at(s, o) for s, o in ((-BLOCK, END), (-BLOCK, FRONT), (BLOCK, FRONT), (BLOCK, END))]
    around = apse[:3] + block + apse[3:]
    if m.full:
        moulding(m, STONE_DARK, around, y + 8.2, ledge(.13, .2, 2))
    moulding(m, RUBBLE, around, low, [(-.05, 0), (.13, 0), (.13, y + 4.5 - low), (-.05, y + 4.58 - low)])
    moulding(m, WHITE, apse, y + 16.6, ledge(.5, 1.05))
    for i in (1, 4):
        u, v = walls[i - 1].n, walls[i].n
        k = (2 * (1 + u[0] * v[0] + u[1] * v[1])) ** .5
        buttress(m, apse[i], ((u[0] + v[0]) / k, (u[1] + v[1]) / k), low, y, .4)
    for f, s in ((walls[0], .23), (walls[0], 2.51), (walls[4], 0)):
        buttress(m, f.at(s), f.n, low, y)
    roof(m, apse, y + 18.2, [(0, 0), (.4, .3), (1.6, 3.2), (SIDE, 4.7)], [5], .63)
    verge(m, apse, y + 18.2 - .45, .6)
    pipe(m, walls[0], -2.1, .12, y + 8.2, y + 17)
    pipe(m, walls[1], -2.5, .12, y + 4, y + 17)
