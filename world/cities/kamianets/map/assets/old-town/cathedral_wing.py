"""The low house at the foot of the bell tower: a hipped annex, a link with a porch and a two-storey pavilion.

The court side follows cbell_009, 014, 016 and ccx_000, the roofs cbell_004. Guess: the whole north side,
the west end of the pavilion, its roof, which only shows its eaves, and where exactly the pavilion begins.
"""
from math import pi

from front_kit import downpipe
from town_kit import DOWN, GLASS, IRON, UP, Hole
from cathedral_parts import RED, RUBBLE, STONE_PALE, WHITE, YELLOW, Frame, curve, ledge, moulding

C, U, N = (-126.7, -54.7), (.967, .254), (.254, -.967)     # middle of the tower, its east, its north
TOWER, WEST, LINK, END = -6.5, -12.45, -18.7, -25.85       # walls across the house, metres east of the middle
SOUTH, COURT, NORTH = -7.2, -1.83, 7.2                     # walls along it, metres north of the middle
OLIVE, TIMBER, SOFFIT = 'plaster_worn__cbb67e', 'wood_planks__5a3226', 'wood_planks__7a5136'
PIPE, BRONZE = 'metal_painted__7e2f28', 'metal_painted__3a2a22'


def at(e, n):
    """Map point `e` metres east and `n` metres north of the middle of the tower, along its walls."""
    return C[0] + U[0] * e + N[0] * n, C[1] + U[1] * e + N[1] * n


def p(e, y, n):
    x, z = at(e, n)
    return x, y, z


def window(s, y, w, h, arch=0.0):
    return Hole(s, y, w, h, arch, back=GLASS, deep=.2)


def joinery(m, f, h, grille=False):
    """Brown frame with a cross, a tin sill, wrought bars before the lower windows."""
    if not m.full:
        return
    a, b, top, mid = h.s - h.w / 2, h.s + h.w / 2, h.y + h.h, h.y + h.h * .62
    for s0, s1, y0, y1 in ((a, a + .07, h.y, top - h.arch), (b - .07, b, h.y, top - h.arch), (a, b, h.y, h.y + .07),
                           (h.s - .035, h.s + .035, h.y, top), (a, b, mid, mid + .07)):
        f.block(m, TIMBER, s0, s1, y0, y1, -.19, -.12)
    f.block(m, PIPE, a - .06, b + .06, h.y - .06, h.y, -.04, .09)
    if grille:
        for k in range(6):
            s = a + h.w * (k + .5) / 6
            m.beam(BRONZE, f.p(s, h.y - .05, .11), f.p(s, top + .06, .11), .03)
        for k in range(4):
            y = h.y + h.h * (k + .3) / 3.6
            m.beam(BRONZE, f.p(a - .08, y, .12), f.p(b + .08, y, .12), .03)
        for s0, s1 in ((a, b), (b, a)):
            m.beam(BRONZE, f.p(s0, h.y, .13), f.p(s1, top, .13), .03)


def wall(m, f, low, top, holes, barred=(), mat=YELLOW):
    f.wall(m, mat, -f.length / 2, f.length / 2, low, top, holes=holes)
    for k, h in enumerate(holes):
        joinery(m, f, h, k in barred)


def pilasters(m, f, low, top, places, half=.3):
    for s in places:
        f.block(m, WHITE, s - half, s + half, low, top, -.05, .1)


def seams(m, a, b, c, d, count):
    """Standing seams of a sheet roof from the eave a-b straight up to the ridge c-d or to the hips."""
    size = sum((v - u) ** 2 for u, v in zip(a, b)) ** .5
    along = [(v - u) / size for u, v in zip(a, b)]
    s0, s1 = (sum((v - u) * w for u, v, w in zip(a, q, along)) for q in (c, d))
    up = [v - u - w * s0 for u, v, w in zip(a, c, along)]
    for k in range(1, count) if m.full else ():
        s = size * k / count
        reach = s / s0 if s < s0 else (size - s) / (size - s1) if s > s1 else 1
        foot = [u + w * s for u, w in zip(a, along)]
        m.beam(RED, foot, [u + v * reach for u, v in zip(foot, up)], .05)


def eave(m, points, y, deep=.12):
    """The front edge of a roof."""
    for a, b in zip(points, points[1:]):
        m.panel(RED, a, b, y - deep, y)


def annex(m, y, low, grade):
    """One tall room against the tower under half a tent of sheet metal with two three-cornered dormers."""
    f, side, back = Frame(at(WEST, NORTH), at(WEST, SOUTH)), Frame(at(WEST, SOUTH), at(TOWER, SOUTH)), None
    back = Frame(at(TOWER, NORTH), at(WEST, NORTH))
    top = y + 5.15
    wall(m, f, low, top, [window(2.75, y + 3.2, 1.3, 1.2), Hole(3.1, y + .35, 1.05, 2.1, back=TIMBER, deep=.25)], (0,))
    wall(m, side, low, top, [window(-.6, y + 3.3, .8, 1.15), window(1.35, y + .9, .8, 1.5)], (1,))
    wall(m, back, low, top, [window(0, y + 1.1, .9, 1.4)], (0,))
    for a, b in ((f.a, f.b), (side.a, side.b), (back.a, back.b)):
        m.solid(a, b, .3, low, top)
    pilasters(m, f, low, top, (f.length / 2 - .34,), .43)
    pilasters(m, side, low, top, (-side.length / 2 + .24, side.length / 2 - .22), .3)
    f.block(m, OLIVE, 4.4, 5.9, y + .5, y + 2.9, -.05, .05)
    f.block(m, RUBBLE, 2.2 + 1.6, f.length / 2 + .12, low, y + .22, -.05, .16)
    moulding(m, WHITE, [back.b, side.a, side.b], top - .42, ledge(.24, .44, 2))
    over, edge = .4, y + 5.2
    corners = [(TOWER, NORTH + over), (WEST - over, NORTH + over), (WEST - over, SOUTH - over), (TOWER, SOUTH - over)]
    tip = p(TOWER, y + 9.9, 0)
    line = [p(e, edge, n) for e, n in corners]
    for a, b, out in zip(line, line[1:], (N, (-U[0], -U[1]), (-N[0], -N[1]))):
        m.face(RED, [a, b, tip], (out[0], 1, out[1]))
        m.face(SOFFIT, [a, b, *(p(e, edge - .02, n) for e, n in ((TOWER, 0),))], DOWN)
        seams(m, a, b, tip, tip, 14 if out[0] < -.5 else 7)
        if m.full:
            m.beam(RED, b, tip, .1) if b is not line[-1] else None
    eave(m, [at(*q) for q in corners], edge)
    for n in (2, -2.2):
        dormer(m, y, n)
    downpipe(m, side, -side.length / 2 + .75, grade(*at(WEST, SOUTH)), y + 5.2, PIPE)
    chimney(m, TOWER - .75, 6.35, y + 5.2, y + 8.3)


def dormer(m, y, n):
    """A three-cornered hood on the west slope with a louvred front."""
    slope = lambda e: y + 5.2 + (e - WEST + .4) * 4.7 / (TOWER - WEST + .4)
    e, half, high = -10.7, .72, 1
    foot, top = slope(e), slope(e) + high
    back = WEST - .4 + (top - y - 5.2) * (TOWER - WEST + .4) / 4.7
    front = [p(e, foot, n + half), p(e, foot, n - half), p(e, top, n)]
    m.face(GLASS, front, (-U[0], 0, -U[1]))
    for s in (-1, 1):
        a, b, c = p(e - .15, foot - .11, n + s * (half + .12)), p(e - .15, top + .05, n), p(back + .1, top + .05, n)
        d = p(e + .1, foot + .05, n + s * (half + .12))
        m.face(RED, [a, b, c, d], (N[0] * s, .7, N[1] * s))
        if m.full:
            m.beam(RED, a, b, .1)


def chimney(m, e, n, low, high):
    m.box(WHITE, at(e, n), U, .32, .55, low, high)
    m.box(STONE_PALE, at(e, n), U, .4, .63, high, high + .12)
    for k in (-.33, 0, .33) if m.full else ():
        m.box(BRONZE, at(e, n + k), U, .1, .1, high + .12, high + .42)


def porch(m, y, low):
    """A little sheet roof on forged brackets and red posts in the corner between the link and the annex."""
    e0, n0, n1, edge = WEST - 1.75, -4.95, COURT - .12, y + 2.72
    a, b, c, d = p(e0, edge, n1), p(e0, edge, n0), p(WEST, edge + .34, n0), p(WEST, edge + .34, n1)
    m.face(RED, [a, b, c, d], UP)
    m.face(SOFFIT, [(x, h - .09, z) for x, h, z in (a, b, c, d)], DOWN)
    for q, r in ((a, b), (b, c), (d, a)):
        side = Frame((q[0], q[2]), (r[0], r[2])).out
        m.face(RED, [q, r, (r[0], r[1] - .09, r[2]), (q[0], q[1] - .09, q[2])], side)
    for n in (n0 + .12, n1 - .15):
        m.beam(PIPE, p(e0 + .12, low, n), p(e0 + .12, edge - .05, n), .1)
    m.box(STONE_PALE, at((e0 + WEST) / 2, (n0 + n1) / 2), U, (WEST - e0) / 2 - .02, (n1 - n0) / 2, low, y + .33)
    if m.full:
        for n in (n0 + .12, n1 - .15):
            turn = [(e0 + .14 + .55 * (1 - q[0]), y + 2.05 + .5 * q[1]) for q in curve(7, 1, 0, pi / 2)]
            for q, r in zip(turn, turn[1:]):
                m.beam(IRON, p(q[0], q[1], n), p(r[0], r[1], n), .035)


def link(m, y, low):
    """One low storey with barred windows between the annex and the pavilion."""
    f, back, top = Frame(at(LINK, COURT), at(WEST, COURT)), Frame(at(WEST, NORTH), at(LINK, NORTH)), y + 3.3
    wall(m, f, low, top, [window(s, y + .3, 1.15, 1.75) for s in (-1.95, .55, 2.35)], (0, 1, 2))
    wall(m, back, low, top, [window(s, y + .9, 1, 1.3) for s in (-1.6, 1.6)], (0, 1))
    pilasters(m, f, low, top, (-.72, 1.48), .22)
    for w in (f, back):
        m.solid(w.a, w.b, .3, low, top)
    over, middle, edge, ridge = .45, (COURT + NORTH) / 2, top + .06, y + 4.95
    for n, sign in ((COURT - over, -1), (NORTH + over, 1)):
        a, b = p(LINK, edge, n), p(WEST, edge, n)
        c, d = p(WEST, ridge, middle), p(LINK, ridge, middle)
        m.face(RED, [a, b, c, d], (N[0] * sign, 2, N[1] * sign))
        m.face(SOFFIT, [p(LINK, edge - .1, n), p(WEST, edge - .1, n), p(WEST, edge - .1, n - sign * over),
                        p(LINK, edge - .1, n - sign * over)], DOWN)
        eave(m, [at(LINK, n), at(WEST, n)][::-sign], edge, .1)
        seams(m, a, b, d, c, 10)


def pavilion(m, y, low):
    """Two storeys in three bays between white pilasters, an arched window in the middle, wide boarded eaves."""
    top = y + 5.65
    corners = [at(END, COURT), at(LINK, COURT), at(LINK, NORTH), at(END, NORTH)]
    f, east, back, west = (Frame(a, b) for a, b in zip(corners, corners[1:] + corners[:1]))
    small = [window(s, y + 3.25, .8, 1.35) for s in (-2.25, 2.25)] + [window(0, y + 3.15, 1.2, 1.65, .6)]
    barred = [window(s, y + .2, 1.1, 1.75) for s in (-2.25, 0, 2.25)]
    wall(m, f, low, top, small + barred, (3, 4, 5))
    wall(m, east, y + 2.9, top, [])
    wall(m, back, low, top, [window(s, y + h, .9, 1.4) for s in (-1.8, 1.8) for h in (.7, 3.3)], (0, 2))
    wall(m, west, low, top, [window(s, y + 3.3, .9, 1.35) for s in (-2.4, 2.4)])
    for w in (f, back, west):
        h = w.length / 2
        pilasters(m, w, low, top, (-h + .3, *((-1.15, 1.15) if w is f else ()), h - .3), .32)
        m.solid(w.a, w.b, .3, low, top)
    moulding(m, WHITE, corners, top - .45, ledge(.3, .48, 2), True)
    over, edge, ridge = .75, top + .08, y + 7.35
    ring = [(END - over, COURT - over), (LINK + over, COURT - over), (LINK + over, NORTH + over), (END - over, NORTH + over)]
    e, n = (END + LINK) / 2, (COURT + NORTH) / 2
    a, b = p(e, ridge, n - 1.2), p(e, ridge, n + 1.2)
    q = [p(u, edge, v) for u, v in ring]
    for face, out in (([q[0], q[1], a], (-N[0], -N[1])), ([q[1], q[2], b, a], U), ([q[2], q[3], b], N),
                      ([q[3], q[0], a, b], (-U[0], -U[1]))):
        m.face(RED, face, (out[0], 1.5, out[1]))
        seams(m, face[0], face[1], face[-1], face[-1] if len(face) == 3 else face[2], 11)
    plan = [at(*v) for v in ring]
    eave(m, plan + plan[:1], edge, .16)
    m.lid(SOFFIT, plan, edge - .16, DOWN)
    chimney(m, LINK - 1.4, 4.6, y + 6, y + 8)


def wing(m, y, low, grade):
    annex(m, y, low, grade)
    porch(m, y, low)
    link(m, y, low)
    pavilion(m, y, low)
