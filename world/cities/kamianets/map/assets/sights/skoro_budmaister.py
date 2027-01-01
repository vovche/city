"""The building-goods shop beside Kalyna and the red wicket between them, Pavla Skoropadskoho Street.

Front, colours and the south gable follow the same Google Street View screenshot of June 2015 as skoro_kalyna.py. OpenStreetMap has no outline
here, so the place is the one the photograph gives, between Kalyna and the sheds behind (way 800827382, which only names the
ground of the model). guess: the back, the north side, the wording of the small box over the door, left out.
"""
import math

from sight_kit import Sight
from skoro_kalyna import CREAM, House, NORTH, LONG, SOUTH
from skoro_kit import WHITE, Face, Win
from skoro_letters import WORDS, write

WAY = 800827382
PEACH, YELLOW, OLIVE, GREY = 'plaster_worn__dfa685', 'plaster_worn__e2d391', 'plaster_worn__b9ae5c', 'metal_painted__8b8f96'
SLATE, PLINTH, QUOIN, RED = 'roof_slate__4b4f50', 'stone_plinth__9a9994', 'stone_plinth__b3b5b6', 'metal_painted__9e2227'
BOARD, CONCRETE, DARK = 'metal_painted__c43c33', 'stone_plinth__a19d94', 'metal_painted__3d3f40'
L, DEEP, EAVE, RIDGE, FOOT = 11.6, 6.0, 4.05, 6.6, -1.2
GAP, UP_STREET = 1.5, (.343, -.939)


class Low(House):
    """Places u from the north end, h over the pavement, d into the house."""

    def __init__(self, m, grade):
        south = tuple(SOUTH[k] + NORTH[k] * (LONG + GAP) for k in (0, 1))
        north = tuple(south[k] + UP_STREET[k] * L for k in (0, 1))
        self.m, self.f = m, Face(north, south, round((grade(*south) + grade(*north)) / 2 + .05, 2))

    def p(self, u, h, d):
        return self.f.p(u - L / 2, h, -d)

    def xz(self, u, d):
        return self.f.at(u - L / 2, -d)


def shop(m, grade):
    w = Low(m, grade)
    f, mid = w.f, L / 2
    window, shut = Win(2.55 - mid, 1.15, 1.35, 1.8), Win(8.85 - mid, 1.1, 2.0, 1.8, back=GREY)
    way = Win(5.65 - mid, .22, 1.05, 2.75, back=GREY)
    f.sheet(m, YELLOW, -mid, mid, FOOT, EAVE, [window, shut, way], deep=.12)
    skin = lambda mat, pts, o: w.face(mat, [(u, h, -o) for u, h in pts], (0, 0, -1))
    if m.full:                              # paint in three colours, the peach one with a point towards the door
        for pts in ([(0, .25), (1.86, .25), (1.86, EAVE), (0, EAVE)], [(1.86, .25), (3.24, .25), (3.24, 1.15), (1.86, 1.15)],
                    [(1.86, 2.95), (3.24, 2.95), (3.24, EAVE), (1.86, EAVE)], [(3.24, .25), (3.45, .25), (4.15, 2.05), (3.45,
                                                                               3.3), (3.24, 3.3)]):
            skin(PEACH, pts, .012)
        skin(OLIVE, [(3.24, .25), (5.1, .25), (5.1, EAVE), (3.24, EAVE)], .006)
        skin(WHITE, [(3.43, .25), (3.5, .25), (4.2, 2.05), (4.13, 2.05)], .018)
        skin(WHITE, [(4.13, 2.05), (4.2, 2.05), (3.5, 3.32), (3.43, 3.3)], .018)
        f.glaze(m, window)
        f.sill(m, WHITE, window)
        f.sill(m, WHITE, shut)
        for k in range(1, 9):               # slats of the shutter
            f.quad(m, 'metal_painted__797d84', shut.s - 1, shut.s + 1, 1.1 + .2 * k - .01, 1.1 + .2 * k + .01, -.09)
        f.slab(m, WHITE, 6.45 - mid, 6.75 - mid, 1.95, 2.35, .02)
    f.slab(m, PLINTH, -mid, 5.05 - mid, FOOT, .25, .03)
    f.slab(m, PLINTH, 6.25 - mid, mid, FOOT, .3, .04)
    f.slab(m, QUOIN, mid - .38, mid, FOOT, EAVE, .06)
    # the board with a hammer and a trowel, the brown box over the door
    s0, s1, y0, y1 = 6.15 - mid, 10.75 - mid, 2.98, 3.88
    f.slab(m, BOARD, s0, s1 - 1.35, y0, y1, .14)
    f.slab(m, 'metal_painted__e6e8ea', s1 - 1.35, s1, y0, y1, .14)
    if m.full:
        write(m, f, 'БудМайстер', 'plain__f7f3ee', s0 + .14, y0 + .24, .5, .15, 2.95 / (WORDS['БудМайстер'][0] / 1000 * .5))
        f.quad(m, 'plain__e8c65a', s0 + .5, s0 + 2.7, y0 + .1, y0 + .16, .15)
        for (a, b), (c, d), wide in (((-1.15, .2), (-.75, .7), .07), ((-.95, .72), (-.6, .55), .14), ((-.5, .25), (-.2, .68),
                                     .16)):
            m.beam('plain__3c4146', f.p(s1 + a, y0 + b, .16), f.p(s1 + c, y0 + d, .16), wide, .02)
    f.block(m, RED, 2.75 - mid, 5.95 - mid, f.base + 3.4, f.base + 3.72, 0, .95)
    f.block(m, 'metal_painted__6b4038', 2.75 - mid, 5.95 - mid, f.base + 3.72, f.base + 4.55, .35, .95)
    # the other walls
    south, back, north = (Face(w.xz(*a), w.xz(*b), f.base) for a, b in (((L, 0), (L, DEEP)), ((L, DEEP), (0, DEEP)), ((0,
                          DEEP), (0, 0))))
    south.sheet(m, 'plaster_worn__cdbb76', -DEEP / 2, DEEP / 2, FOOT, EAVE)
    if m.full:
        for a, b, c, d in ((-.9, .6, 1.5, 2.6), (.4, 1.9, 2.4, 3.3), (-1.8, -.7, .2, 1.2)):
            south.quad(m, 'stone_rubble__9d9270', a, b, c, d, .015)
    wins = [Win(s, 1.2, 1.1, 1.3) for s in (-3.2, 0, 3.2)]
    back.sheet(m, 'plaster_worn__c9c1a8', -L / 2, L / 2, FOOT, EAVE, wins)
    for win in wins:
        back.glaze(m, win)
    north.sheet(m, PEACH, -DEEP / 2, DEEP / 2, FOOT, EAVE)
    w.face('plaster_worn__e4c3a0', [(L, EAVE, 0), (L, EAVE, DEEP), (L, RIDGE, DEEP / 2)], (1, 0, 0))
    roof(w)
    # a slab of concrete along the front
    a, b, y = w.xz(3.4, -.85), w.xz(L, -.85), f.base + .1
    f.block(m, CONCRETE, 3.4 - mid, mid, f.base + FOOT, y, 0, 1.7)
    m.deck(.85, (*a, y), (*b, y))
    f.block(m, CONCRETE, 5.0 - mid, 6.3 - mid, f.base, f.base + .21, 0, .7)
    for u0, d0, u1, d1 in ((0, .25, L, .25), (0, DEEP - .25, L, DEEP - .25), (.25, 0, .25, DEEP), (L - .25, 0, L - .25, DEEP)):
        w.solid(u0, d0, u1, d1, FOOT, EAVE)
    wicket(w, grade)
    if m.full:                              # no tree of the generator inside
        m.lid('floor_stone_plinth__6f6c62', [w.xz(*q) for q in ((0, 0), (L, 0), (L, DEEP), (0, DEEP))], f.base - 1.6)


def roof(w):
    over, k = .32, (RIDGE - EAVE) / (DEEP / 2)
    low, mid, hip = EAVE - over * k, DEEP / 2, 2.9
    e, n = L + .3, -over
    w.face(SLATE, [(n, low, -over), (e, low, -over), (e, RIDGE, mid), (hip, RIDGE, mid)], (0, 1, -1))
    w.face(SLATE, [(n, low, DEEP + over), (e, low, DEEP + over), (e, RIDGE, mid), (hip, RIDGE, mid)], (0, 1, 1))
    w.face(SLATE, [(n, low, -over), (n, low, DEEP + over), (hip, RIDGE, mid)], (-1, 1, 0))
    for d0, d1 in ((-over, 0), (DEEP + over, DEEP)):
        w.face('wood_planks__cfc5b2', [(n, low - .02, d0), (e, low - .02, d0), (e, low - .02, d1), (n, low - .02, d1)], (0,
               -1, 0))
    w.m.beam('wood_planks__d8cbb4', w.p(e, low, -over), w.p(e, RIDGE, mid), .14)
    w.m.beam('wood_planks__d8cbb4', w.p(e, low, DEEP + over), w.p(e, RIDGE, mid), .14)
    w.m.beam('metal_painted__c8c2b4', w.p(n, low - .02, -over - .05), w.p(e, low - .02, -over - .05), .1)
    y = w.f.base
    w.m.box('brick_old__a08672', w.xz(7.6, mid + .5), w.f.d, .4, .3, y + RIDGE - .8, y + RIDGE + .95)
    w.m.box(CONCRETE, w.xz(7.6, mid + .5), w.f.d, .47, .37, y + RIDGE + .95, y + RIDGE + 1.05, bottom=True)
    w.m.beam('metal_painted__e6e3da', w.p(.1, low - .1, -.12), w.p(.1, .1, -.1), .09)
    if w.m.full:                            # an aerial
        w.m.beam(DARK, w.p(5.6, RIDGE - 1.2, 1.7), w.p(5.6, RIDGE + 2.0, 1.7), .04)
        for h, r in ((1.9, .4), (1.6, .55)):
            w.m.beam(DARK, w.p(5.6 - r, RIDGE + h, 1.7), w.p(5.6 + r, RIDGE + h, 1.7), .025)


def wicket(w, grade):
    """Red sheet between the two shops, a little behind their fronts."""
    m, a = w.m, w.xz(L, .5)
    b = tuple(SOUTH[k] + NORTH[k] * LONG - (NORTH[1], -NORTH[0])[k] * -.35 for k in (0, 1))
    g = Face(a, b, 0)
    y = max(grade(*a), grade(*b))
    g.block(m, RED, -g.length / 2, g.length / 2, y - .5, y + 2.15, -.04, .04)
    if m.full:
        for s in (-g.length / 2 + .1, 0, g.length / 2 - .1):
            g.block(m, 'metal_painted__7c1a1f', s - .03, s + .03, y - .5, y + 2.15, .04, .06)
    m.solid(a, b, .26, y - .5, y + 2.2)


SIGHTS = {'budmaister': Sight('BudMaister', WAY, shop, reach=45.0)}
assert math.isclose(math.hypot(*UP_STREET), 1, abs_tol=.01) and CREAM
