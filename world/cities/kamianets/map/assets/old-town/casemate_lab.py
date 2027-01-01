"""Zamkova 1-A, the casemate-laboratory under the Castle Bridge road: a stone block on the slope of the canyon.

After y_001 and y_006 (the west wall from the bridge), y_005 (west and south from below), y_002, y_003 and y_000 (roofs
from above), y_008 (the wall to the yard), y_009 (the tiled roofs from the yard side). The outline was laid over y_001 from
a solved camera: the long wall with the embrasure is its west end.
A guess: the north walls (behind the terraces), the south wall east of the step, the inside of the embrasures.
"""
import math

from bastion_kit import STONE, fresh, lines, low_ground, ragged
from piatnytska_kit import DARK, pot, roof
from town_kit import IRON, Frame, Hole

TILE, BRICK, STEEL = 'roof_clay_tile__9a6248', 'brick_old__a57c62', 'metal_painted__8d9296'
WOOD, SLAB = 'wood_planks__4a352a', 'stone_plinth__a9a18f'
D, C, B, A = (-487.4, 350.3), (-488.4, 357.8), (-475.1, 359.5), (-474.7, 356.7)
K, J, I, H = (-461.1, 356.5), (-461.2, 346.8), (-463.7, 346.8), (-463.7, 345.1)
G, F, E = (-470.4, 345.2), (-470.3, 351.7), (-476.3, 351.8)
SPREAD, KNEE, WALL, RIDGE_X, STEP_X = .8, 18.6, 24.2, -467.5, -463.55


def slope(x, z=0.0):
    """The roof of the east part: a ridge from north to south, a long slope with a step to the yard."""
    if x < RIDGE_X:
        return 25.5 - (RIDGE_X - x) * .185
    return 25.5 - (x - RIDGE_X) * .3 if x < STEP_X else 24.12 - (x - STEP_X) * .36


def battered(m, grade):
    """The foot of the west part spreads towards the canyon."""
    d, c, b, e, f = [(p[0] + u * SPREAD, p[1] + v * SPREAD) for p, u, v in
                     ((D, -1, -1), (C, -1, 1), (B, 0, 1), (E, 0, -1), (F, 0, -1))]
    foot = min(grade(*p) for p in (d, c, b)) - 1.0
    for a0, b0, a1, b1 in ((d, c, D, C), (c, b, C, B), (e, d, E, D), (f, e, F, E)):
        m.panel(STONE, a0, b0, foot, KNEE, a1=a1, b1=b1)
    m.face(STONE, [(B[0], foot, B[1]), (b[0], foot, b[1]), (B[0], KNEE, B[1])], (1, 0, 0))
    return foot


def west(m, f):
    """The wall over the canyon: one deep embrasure, a slit over it, the stub of a chimney with a steel pipe."""
    f.wall(m, STONE, -f.length / 2, f.length / 2, KNEE, WALL,
           holes=[Hole(1.0, 20.2, 2.3, 1.8, .25, deep=1.3)])
    h = f.length / 2
    ragged(m, f, [(-h, 24.75), (-3.1, 25.05), (-2.5, 25.4), (-1.9, 25.8), (-1.3, 26.2), (-.7, 26.55), (.5, 26.75), (1.2, 26.45),
                  (1.8, 26.1), (2.4, 25.85), (2.9, 25.55), (3.35, 25.2), (h, 0)], WALL - .02)
    f.block(m, 'plain__15130f', .1, .72, 23.5, 25.05, -.2, .03)
    f.block(m, SLAB, -.1, 2.1, 19.99, 20.17, -.1, .12)
    if m.full:
        for k in range(5):                                          # flat stones over the slit and the embrasure
            f.block(m, SLAB, -.02 + .17 * k, .13 + .17 * k, 25.06, 25.4 + .06 * (2 - abs(k - 2)), -.1, .05)
        for k in range(11):
            s = -.29 + .235 * k
            f.block(m, SLAB, s, s + .21, 22.02, 22.45, -.1, .045)
    x, z = f.at(-.35, -.05)
    m.box(BRICK, (x, z), f.d, .3, .32, 24.3, 26.75)
    ring, r = 7 if m.full else 4, .16
    pts = [(x + r * math.cos(2 * math.pi * k / ring), z + r * math.sin(2 * math.pi * k / ring)) for k in range(ring)]
    for p, q in zip(pts, pts[1:] + pts[:1]):
        m.face(STEEL, [(p[0], 26.7, p[1]), (q[0], 26.7, q[1]), (q[0], 28.75, q[1]), (p[0], 28.75, p[1])],
               ((p[0] + q[0]) / 2 - x, 0, (p[1] + q[1]) / 2 - z))
    m.lid(STEEL, pts, 28.75)


def yard(m, f, grade):
    """The low wall to the paved yard: two little windows and a plank door in the corner."""
    foot = low_ground(f, grade) - .8
    top = slope(-461.2) - .05
    door = 20.0
    f.wall(m, STONE, -f.length / 2, f.length / 2, foot, top,
           holes=[Hole(-2.9, 21.0, .7, .8, back='glass__20282e', deep=.3), Hole(.3, 21.0, .7, .8, back='glass__20282e', deep=.3),
                  Hole(3.75, door, .95, 2.05, back=WOOD, deep=.25)])
    f.block(m, SLAB, 3.1, 4.4, door - .5, door - .03, -.1, .45)
    if m.full:
        for s, y, w in ((-2.9, 21.8, .7), (.3, 21.8, .7), (3.75, door + 2.05, .95)):
            f.block(m, WOOD, s - w / 2 - .15, s + w / 2 + .15, y + .03, y + .19, -.05, .04)
        for s in (-2.9, .3):
            f.block(m, IRON, s - .02, s + .02, 21.0, 21.8, -.16, -.12)
            f.block(m, IRON, s - .35, s + .35, 21.38, 21.42, -.16, -.12)


def upright(m, f, grade, high, foot=None):
    """A wall whose top follows the roof."""
    foot = foot if foot is not None else low_ground(f, grade) - .8
    marks = sorted({-f.length / 2, f.length / 2, *(s for s in (
        (x - f.c[0]) / f.d[0] for x in (RIDGE_X, STEP_X - .001, STEP_X) if abs(f.d[0]) > .9) if abs(s) < f.length / 2)})
    for a, b in zip(marks, marks[1:]):
        m.face(STONE, [f.p(a, foot, 0), f.p(b, foot, 0), f.p(b, high(*f.at(b)) - .06, 0), f.p(a, high(*f.at(a)) - .06, 0)], f.out)


def tiles(m, x0, x1, z0, z1):
    """One slope of the east part, with its underside."""
    for y, mat, out in ((0, TILE, 1), (-.12, DARK, -1)):
        m.face(mat, [(x, slope(x) + y, z) for x, z in ((x0, z0), (x1, z0), (x1, z1), (x0, z1))], (0, out, 0))
    for z, out in ((z0, -1), (z1, 1)):
        m.face(TILE, [(x0, slope(x0), z), (x1, slope(x1), z), (x1, slope(x1) - .12, z), (x0, slope(x0) - .12, z)], (0, 0, out))


def casemate(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    base = battered(m, grade)
    names = ('w', 's', 'step', 'south', 'yard', 'n1', 'e1', 'n2', 'nw', 'n3', 'n4')
    f = dict(zip(names, lines([D, C, B, A, K, J, I, H, G, F, E])))
    west(m, f['w'])
    h = f['s'].length / 2
    f['s'].wall(m, STONE, -h, h, KNEE, WALL + .2,
                holes=[Hole(s, 20.2, 1.35, 1.4, deep=1.2) for s in (-2.1, 3.3)])
    f['step'].wall(m, STONE, -f['step'].length / 2, f['step'].length / 2, base, WALL + .2)
    f['n4'].wall(m, STONE, -f['n4'].length / 2, f['n4'].length / 2, KNEE, WALL + .2)
    upright(m, f['n3'], grade, slope, KNEE)
    inner = Frame((-475.0, 356.7), E)                               # over the lower roof, under the hip
    inner.wall(m, STONE, -inner.length / 2, inner.length / 2, 23.0, WALL + .2)
    for k in ('south', 'n1', 'e1', 'n2'):
        upright(m, f[k], grade, slope)
    yard(m, f['yard'], grade)
    w = f['nw']
    h = w.length / 2
    w.wall(m, STONE, -h, h, low_ground(w, grade) - .8, 24.2, holes=[Hole(.5, 21.0, .55, .7, deep=.7)])
    ragged(m, w, [(-h, 25.05), (-2.2, 25.2), (-1.1, 25.35), (0, 25.2), (.9, 25.4), (1.9, 25.25), (h, 0)], 24.18, o0=-.55)
    for g in f.values():
        m.solid(g.at(-g.length / 2), g.at(g.length / 2), .3, low_ground(g, grade) - .8, 24.0)
    in_w = [(D[0] + .5, D[1] + .07), (C[0] + .5, C[1] + .07), (B[0] + .3, B[1]), (E[0] + .3, E[1])]
    roof(m, in_w, WALL + .28, TILE, 28, .22, gables=[(-1, 0)], face=STONE)
    s = 351.5                                                       # where the east part begins to reach the west one
    tiles(m, -475.9, RIDGE_X, s, 356.85)
    tiles(m, -469.9, RIDGE_X, 344.95, s)
    tiles(m, RIDGE_X, STEP_X - .001, 344.95, 356.85)
    tiles(m, STEP_X, -460.75, 346.6, 356.85)
    high, low = slope(STEP_X - .001), slope(STEP_X) - .1
    m.face(TILE, [(STEP_X, high, 344.95), (STEP_X, high, 356.85), (STEP_X, low, 356.85), (STEP_X, low, 344.95)], (1, 0, 0))
    if m.full:
        for k in range(28):                                         # ridge tiles
            z = 345.0 + .42 * k
            m.beam(TILE, (RIDGE_X, 25.52, z), (RIDGE_X, 25.55, z + .4), .24, .12)
        pot(m, -466.6, 349.2, 24.6, 26.2, BRICK, .3, .3, (0, 1))
