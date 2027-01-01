"""Upper parts of the south block of the Cleopatra hotel: its roofs, the south dormers, the bay over the porch."""
import math

from cleopatra_parts import SHEET, bracket, iron_balcony, pilaster, slab, stack
from cleopatra_roof import BROW, CREAM, HIP, STEEP, TILE, WEST, WING, dormer, meet, roof, skylight, small_dormer
from town_kit import GLASS, UP, WHITE, Frame, Hole, balustrade

TOP = 16.2
SLABS = {1: 4.05, 2: 8.8, 3: 12.05}                  # floors of the balconies
RECESS, STEP = 4.8, 4.6                              # depth of the porch, width of the low west end
ATTIC, RIDGE, DEEP = 3.8, 11.4, 20.65                # attic eaves, ridge over the main cornice, raised west end


def side_of(f, p):
    """The line through p square to a wall."""
    return Frame(p, (p[0] + f.n[0], p[1] + f.n[1]))


def south_dormers(m, f, y, foot):
    """Three gabled dormers with balconies; the west one runs north as the raised end of the block."""
    west, low = -f.length / 2, y + ATTIC - .3
    for s, deep in ((STEP + 1.45, DEEP), (11.2, 9), (16.4, 9)):
        front = Frame(f.at(west + s - 1, .5), f.at(west + s + 1, .5))
        dormer(m, front, low, 1.45, 2.75, 1.35, deep, [Hole(0, low + .12, 1.45, 1.85, back=GLASS, deep=.2)], WHITE,
               CREAM if deep == DEEP else WHITE, .45)
        if deep == DEEP:
            m.panel(CREAM, front.at(1.45, -deep), front.at(-1.45, -deep), y + 1.2, low + 2.75)
        slab(m, front, 0, low + .08, 1.5, 1.45, 1.0)
        for a, b in (((-1.38, .1), (-1.38, .9)), ((-1.38, .9), (1.38, .9)), ((1.38, .9), (1.38, .1))):
            balustrade(m, WHITE, front.at(*a), front.at(*b), low + .08, .95, 9, a[0] != b[0])
        if m.full:
            for u in (-1.05, 1.05):
                bracket(m, front, u, low + 1.55)
                front.block(m, WHITE, u - .12, u + .12, low - .85, low - .32, -.55, .3)
    stack(m, f, west + 3.15, west + 4.2, .06, 1.0, foot, y + 6.4)
    stack(m, f, west + 18.05, west + 19.25, -10, -4.9, y + 8, y + 13)
    for o in (-5.5, -8.3, -11.4):
        stack(m, f, west + 8.0, west + 8.9, o - .75, o, y + 7.5, y + 9.6)


def south_roof(m, t, at, plan):
    """The raised roof with a high ridge, the low hip west of its plain gable wall, the hip of the entrance."""
    v, deep = plan, math.dist(at['entry'], at['notch'])
    south, west, court = (Frame(v[i + 1], v[i]) for i in (0, 1, 8))
    line = lambda s: side_of(south, south.at(s - south.length / 2))
    north = lambda s: meet(line(s), court, 0, 0)
    step = south.at(STEP - south.length / 2)
    knee = ATTIC + 1.75
    steep, gentle = ((ATTIC + .82, 1.1), (knee - .81, .95)), ((ATTIC + .82, 1.1), (knee - .51, .6))
    roof(m, [step, v[1], at['inner_w'], north(STEP + .25)], t, (HIP, WEST, STEEP, None))
    roof(m, [v[0], step, north(STEP), at['inner_e']], t, (gentle, ((6.0, .5),), STEEP, steep), RIDGE,
         eaves=(1, 0, 1, 1), lips=(3,))
    wall = Frame(north(STEP), step)
    h, back = wall.length / 2, wall.length / 2 - DEEP + .5
    m.panel(CREAM, wall.at(back), wall.b, t - .2, t + ATTIC - .3)
    foot, high = STEEP                               # the end of the wall follows the slope towards the court
    edge = [(s - h, base + rise * s - .01) for (base, rise), s in ((foot, 0), (foot, .9), (high, (5.91 - high[0]) / high[1]))]
    m.face(CREAM, [wall.p(s, t + up) for s, up in ((-h, -.2), *edge, (back, 5.9), (back, -.2))], wall.out)
    raised_end(m, wall, t)
    cross = lambda p, q: tuple(a + (b - a) * (1 + 3.6 / deep) for a, b in zip(p, q))
    roof(m, [v[9], at['entry'], cross(at['entry'], at['notch']), cross(v[9], at['inner_e'])], t,
         (BROW, STEEP, None, STEEP), 99, .03, lips=(0,))
    w = Frame(at['link_s'], v[3])
    roof(m, [w.at(w.length / 2, -13), v[3], at['link_s'], w.at(-w.length / 2, -13)], t, (HIP, WING, HIP, None), 7.5, .04)
    for f, spots in ((west, (-2.3, 2.3)), (court, (-7.2, -2.6)), (w, (0,)), (south, (1.86 - south.length / 2,))):
        for s in spots:
            small_dormer(m, f, s, t)
    skylight(m, west, 0, 2.9, t, WEST[1])


def raised_end(m, wall, t):
    """The roof of the raised west end stops at the slope towards the court: a hip closes it in the plane of that slope."""
    ridge, eave = 7.76, 6.15                         # tops of its two tile slopes, see south_dormers()
    slope = (ridge - eave) / 1.73
    inner = (ridge + 1.45 * slope - 6) / (slope + .5)                       # its east slope meets the big roof here
    down = lambda h: (h - STEEP[1][0]) / STEEP[1][1]
    at = lambda s, u, h: wall.p(s - wall.length / 2, t + h, -u)
    last = wall.length - DEEP + .5
    on = lambda u, h: at(down(h), u, h)
    m.face(TILE, [on(-.28, eave - .16), on(0, 6), on(inner, 6 + inner * .5), on(1.45, ridge), on(-.28, eave)],
           (-wall.d[0], .87, -wall.d[1]))
    m.face(TILE, [at(last, 1.45, ridge), on(1.45, ridge), on(-.28, eave), at(last, -.28, eave)], (wall.n[0], 1, wall.n[1]))
    m.face(SHEET, [at(last, -.28, eave), on(-.28, eave), on(-.28, eave - .16), at(last, -.28, eave - .16)], wall.out)
    m.face(TILE, [at(last, 1.45, ridge), on(1.45, ridge), on(inner, 6 + inner * .5), at(last, inner, 6 + inner * .5)], UP)


def porch_bay(m, f, y):
    """The bay that looks into the recess of Tatarska Street: forged balconies under a deep pointed gable."""
    s = f.length / 2 - RECESS / 2
    for k in (2, 3):
        iron_balcony(m, f, s, y + SLABS[k] - .03, 1.7)
    front = Frame(f.at(s - 1, .3), f.at(s + 1, .3))
    low = y + TOP - .12
    dormer(m, front, low, 2.2, .9, 3.1, 5, [], CREAM, WHITE, .95)
    front.block(m, WHITE, -2.1, 2.1, low + .25, low + .62, -.02, .09)
    medal = [(math.cos(k * math.pi / 6) * .5, low + 2.0 + math.sin(k * math.pi / 6) * .5) for k in range(12)]
    front.shape(m, WHITE, medal, .07, .06)
    for u in (-1.75, 1.75):
        pilaster(m, f, s + u, y + 8.75, y + 11.9)
        pilaster(m, f, s + u, y + 12.1, y + 15.0)
