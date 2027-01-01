"""Cathedral of Saints Peter and Paul on Tatarska Street.

The west front, the south side and the apse follow the photographs; bays are counted on them and
heights are taken in the scale of the measured outline. The ground falls four metres from the choir
to the front, heights count from the front. The north side follows ccx_097 near the
minaret; its aisle behind the domed chapel is a guess.
"""
from math import dist, pi

from castle_kit import lerp
from town_kit import GLASS, IRON, UP, Hole, cross, lathe
import cathedral_belfry
from cathedral_chapels import FRAME, bust, lancets, pier, pipe, porch, vestry
from cathedral_choir import choir, verge
from cathedral_facade import facade
from cathedral_garden import garden
from cathedral_gate import column, gate, wall
from cathedral_minaret import domed_chapel, minaret
from cathedral_parts import (CREAM, GRES_DARK, ROOF, RUBBLE, STONE, STONE_PALE, WHITE, YELLOW, Frame, ashlar, curve, disc,
                             ledge, moulding)

A, B, C = (-136.3, -37.7), (-179.8, -48.6), (-185.5, -18.9)
D, E, F = (-158, -11.3), (-155.3, -21.8), (-141.3, -18.3)
WEST, EAST = Frame(B, C), Frame(F, A)
NAVE = [WEST.at(-9.8), WEST.at(9.8), EAST.at(-13.6, -14.4), EAST.at(9.5, -14.4)]
FLOOR = 'floor_stone_rubble__918a7c'


def paving(m, grade, low):
    """Rough flags out to the surveyed outline, whose corners the apse cuts off."""
    n = EAST.at(10, -15)
    e = EAST.at(-10, -14.4)
    at = lambda u, v: (lambda p: (p[0], grade(*p) + .06, p[1]))(lerp(lerp(A, n, u), lerp(F, e, u), v))
    for i in range(3 if m.full else 1):
        for j in range(4 if m.full else 1):
            u0, u1, v0, v1 = (i / (3 if m.full else 1), (i + 1) / (3 if m.full else 1), j / (4 if m.full else 1),
                              (j + 1) / (4 if m.full else 1))
            a, b, c, d = at(u0, v0), at(u1, v0), at(u1, v1), at(u0, v1)
            m.face(FLOOR, [a, b, c], UP)
            m.face(FLOOR, [a, c, d], UP)
            for p, q, edge in ((a, b, v0 == 0), (c, d, v1 == 1), (d, a, u0 == 0)):
                if edge:
                    m.face(FLOOR, [p, q, (q[0], low, q[2]), (p[0], low, p[2])], (p[2] - q[2], 0, q[0] - p[0]))


def bell_cote(m, f, y):
    """A small open arch with a bell on the east gable."""
    n = 8 if m.full else 3
    f.block(m, GRES_DARK, -.85, .85, y - .5, y + .35, -.4, .4)
    for s in (-.52, .52):
        f.block(m, GRES_DARK, s - .17, s + .17, y + .3, y + 1.75, -.26, .26)
    f.shape(m, GRES_DARK, curve(n, .72, 0, pi, 0, y + 1.72) + curve(n, .36, 0, pi, 0, y + 1.72)[::-1], .28, .56)
    if not m.full:
        return
    for s in (-.72, .72):
        f.block(m, STONE, s - .1, s + .1, y + 1.62, y + 1.76, -.3, .3)
    m.beam(IRON, f.p(-.4, y + 1.55), f.p(.4, y + 1.55), .06)
    lathe(m, IRON, f.c, y, [(.27, .95), (.2, 1.1), (.15, 1.35), (.05, 1.5)], 10)
    lathe(m, GRES_DARK, f.c, y, [(.3, 2.38), (.14, 2.55), (.03, 2.8)], 8)
    cross(m, f.c, y + 2.7, .9, along=f.d)


def dormer(m, p, look):
    """A small rounded hood of metal on a slope; `p` is the middle of its foot."""
    if not m.full:
        return
    f = Frame((p[0] - look[1], p[2] + look[0]), (p[0] + look[1], p[2] - look[0]))
    f = f if f.n[0] * look[0] + f.n[1] * look[1] > 0 else Frame(f.b, f.a)
    front = [(-.42, p[1] - .2), (.42, p[1] - .2)] + curve(6, .42, 0, pi, 0, p[1] + .35)
    f.shape(m, ROOF, front, .55, 1.5)
    f.shape(m, IRON, [(s * .72, p[1] + .1 + (h - p[1]) * .72) for s, h in front], .57)


def gable(m, top):
    """The east gable: straight up at the corners, then along the rake; white strips where the choir begins."""
    g = Frame(NAVE[2], NAVE[3])
    w, peak = g.length / 2, top + 7
    g.shape(m, YELLOW, [(-w, top - .1), (w, top - .1), (w, top + 1.35), (0, peak), (-w, top + 1.35)], 0, .6)
    if m.full:
        g.shape(m, WHITE, [(s, h) for s, h in ((-w + 2.75, top - .05), (-w + 3.35, top - .05), (-w + 3.35, top + 2.9),
                                             (-w + 2.75, top + 2.62))], .06, .1)
    for sign in (-1, 1):
        m.beam(ROOF, g.p(sign * (w + .3), top + 1.28, -.28), g.p(0, peak + .08, -.28), .95, .13)
    bell_cote(m, Frame(g.at(-1, -.3), g.at(1, -.3)), peak + .3)


def nave(m, y):
    """The tall middle under a steep roof; it is wider than the choir, so its south corner stands free."""
    top = y + 17.7
    for i, low in ((1, y + 8), (2, y - 1), (3, y - 1)):
        f = Frame(NAVE[i], NAVE[(i + 1) % 4])
        lancets(m, f, low, top, [(f.length / 2 - s, y + 3.7, 1.6, 4.3) for s in (8.5, 4.3)] if i == 3 else [])
    south, north = [NAVE[1], NAVE[2], EAST.at(-9.6, -14.4)], [NAVE[3], NAVE[0]]
    for line in (south, north):
        moulding(m, WHITE, line, y + 16.6, ledge(.5, 1.05))
    if m.full:
        moulding(m, ROOF, south[1:], top - .06, [(.44, 0), (.56, 0), (.56, .05), (-.02, .16)])
    verge(m, south[:2], top + .1, .62)
    verge(m, north, top + .1, .62)
    ridge = (WEST.at(0, -.5), lerp(NAVE[2], NAVE[3], .5))
    p = lambda q, up: (q[0], top + up, q[1])
    for a, b in ((WEST.at(10.46, -.5), EAST.at(-14.26, -14.7)), (WEST.at(-10.46, -.5), EAST.at(10.16, -14.7))):
        m.face(ROOF, [p(a, .1), p(b, .1), p(ridge[1], 6.3)], UP)
        m.face(ROOF, [p(a, .1), p(ridge[1], 6.3), p(ridge[0], 6.3)], UP)
    side = Frame(NAVE[1], NAVE[2])
    dormer(m, side.p(-3, top + 1.9, -3), side.n)
    gable(m, top)


def south(m, grade, y, low):
    """Four bays of chapels between piers; the porch takes the second bay from the west."""
    top = y + 13.1
    corner, f, side = WEST.at(9.8), Frame(C, D), Frame(D, EAST.at(-13.65, -14.42))
    h = f.length / 2
    wing = Frame(corner, C)
    wing.wall(m, YELLOW, -wing.length / 2, wing.length / 2, low, top,
              holes=[Hole(.35, y + 4.7, 1.9, 3.7, .4, back=GLASS, deep=.45, trim=WHITE, sill=True)])
    if m.full:
        for k in (-.45, .15, .75, 1.25):
            wing.block(m, FRAME, k - .02, k + .02, y + 4.8, y + 8, -.06, -.02)
        for k in range(5):
            wing.block(m, FRAME, -.6, 1.3, y + 5.1 + k * .62, y + 5.14 + k * .62, -.09, -.03)
    wing.block(m, WHITE, -.6, 1.3, y + 2.45, y + 3.75, -.05, .03 if m.full else .06)
    ashlar(m, wing, -wing.length / 2, wing.length / 2 - .03, low, y + 1.7, .12, course=.56)
    wing.block(m, STONE_PALE, -wing.length / 2, wing.length / 2 - .03, y + 1.68, y + 1.82, -.05, .16)
    lancets(m, f, low, top, [(-10.7, y + 4.9, 2.3, 6.6), (3.5, y + 5.4, 2.3, 6.2), (10.5, y + 6, 2.3, 5.7)])
    blind = Hole(.3, y + 6.2, 1.9, 5.6, 1.5, back=YELLOW, deep=.14, trim=WHITE, pointed=True)
    side.wall(m, YELLOW, -side.length / 2, side.length / 2, low, top, holes=[blind] if m.full else [])
    disc(m, side, GLASS, .3, y + 10.4, .3, -.1, 0, 10)
    for a, b in ((corner, C), (C, D), (D, side.b)):
        m.solid(a, b, .34, low, top)
    moulding(m, STONE, [corner, C], top - .55, ledge(.4, .6))
    moulding(m, WHITE, [C, D, side.b], top - .55, ledge(.4, .6))
    verge(m, [C, D, side.b], top + .12, .5)
    moulding(m, RUBBLE, [D, side.b], low, [(-.05, 0), (.12, 0), (.12, y + 4.4 - low), (-.05, y + 4.5 - low)])
    moulding(m, RUBBLE, [C, D], low, [(-.05, 0), (.12, 0), (.12, y + 2.4 - low), (-.05, y + 2.5 - low)])
    tan = 'plaster_smooth__b9a985'
    pier(m, f, -h + .62, low, top, mat=tan, bishop=True)
    for s in (-7.3, 0, 7):
        pier(m, f, s, low, top, mat=tan if s < -1 else YELLOW)
    pier(m, Frame((D[0] - .85, D[1] + .5), (D[0] + .85, D[1] - .5)), 0, low, top)
    porch(m, f, -3.55, grade)
    one, two = lerp(corner, NAVE[2], .14), lerp(corner, NAVE[2], .79)
    c, d, k = f.at(-h - .4, .53), f.at(h + .53, .53), EAST.at(-13.62, -13.88)
    p = lambda q, up: (q[0], top + up, q[1])
    for face in ([p(WEST.at(9.8, -.3), .1), p(c, .1), p(one, 2.8)], [p(c, .1), p(d, .1), p(two, 2.9)],
                 [p(c, .1), p(two, 2.9), p(one, 2.8)], [p(d, .1), p(k, .1), p(two, 2.9)]):
        m.face(ROOF, face, UP)
    for s in (-3.4, 4.2):
        dormer(m, f.p(s, top + 1.15, -1.7), f.n)
    vestry(m, Frame(NAVE[2], EAST.at(-10, -14.4)), Frame(E, F), grade, low, y)
    for s in (-6.3, 6.1):
        pipe(m, f, s, .12, y + 3, top)
    corner = wing.at(-wing.length / 2 + .45, .05)
    wing.block(m, STONE, -wing.length / 2 + .1, -wing.length / 2 + .8, top, top + .3, -.3, .4)
    bust(m, corner, top + .4, wing.n)


def north(m, y, low):
    """A low aisle between the domed chapel and the choir."""
    end, begin = lerp(B, A, .68), lerp(B, A, .4)
    top = y + 8.3
    row, inner = Frame(end, begin), lerp(NAVE[0], NAVE[3], .565)
    out = row.length / 2
    lancets(m, row, low, top, [(3.4 - out, y + 4.3, 1.7, 3), (7.2 - out, y + 4.3, 1.7, 3)])
    Frame(begin, inner).wall(m, YELLOW, *(k * dist(begin, inner) / 2 for k in (-1, 1)), low, top + .1)
    m.face(YELLOW, [(q[0], top + h, q[1]) for q, h in ((begin, .1), (inner, .1), (inner, 2.6))], (-1, 0, 0))
    m.solid(end, begin, .34, low, top)
    moulding(m, CREAM, [end, begin], top - .4, ledge(.3, .45, 2))
    p = lambda q, up: (q[0], top + up, q[1])
    eave = [row.at(out, .35), row.at(-out, .35)]
    m.face(ROOF, [p(eave[0], .1), p(eave[1], .1), p(NAVE[3], 2.6)], UP)
    m.face(ROOF, [p(eave[0], .1), p(NAVE[3], 2.6), p(inner, 2.6)], UP)


def build(m, grade):
    y = grade(*WEST.c)
    low = min(grade(*p) for p in (A, B, C, D, E, F)) - 1.4
    facade(m, WEST, y, low)
    nave(m, y)
    choir(m, EAST, y, low)
    south(m, grade, y, low)
    north(m, y, low)
    paving(m, grade, y + 1.5)
    minaret(m, WEST, grade)
    domed_chapel(m, WEST, Frame(NAVE[3], NAVE[0]), grade)
    gate(m, grade)
    wall(m, grade)
    column(m, grade)
    garden(m, WEST, Frame(E, F), grade)


ASSETS = {'cathedral': ('Кафедральний костел Святих Петра і Павла', 170317508, build, [800120381]),
          **cathedral_belfry.ASSETS}
