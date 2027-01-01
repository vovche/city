"""The shop Kalyna on the corner of Pavla Skoropadskoho and Viktora Prykhodka streets (near number 40).

The front, the porch and the south wall as far as its first corner follow a screenshot of Google Street View of June 2015
that the player who asked for the shop sent for reference (not in the repository): sizes were read from it with the outline of OpenStreetMap way 350428239 (© OpenStreetMap
contributors, ODbL) as the scale. guess: the north and east walls, the low wing behind, the slopes nobody sees from the street.
The outline is 3.5 m longer to the north than the photograph shows; that end is left to the wicket and to the neighbour.

Places in this file: u metres from the north end of the front, h over the pavement at the door, d metres into the house.
"""
import math

from sight_kit import UP, Sight, flight, outline, triangulate
from skoro_kalyna_front import front, porch
from skoro_kit import GLASS, WHITE, Face, Win

WAY, YARD = 350428239, 800119472
CREAM, WINE, BRICK, SOCLE = 'plaster_worn__ecdcb8', 'roof_metal_tile__74232c', 'brick_red__b4633f', 'stone_plinth__9d978b'
RED, PIPE = 'metal_painted__a3262b', 'metal_painted__5b2226'
SOUTH, NORTH = (-443.0, -496.43), (.2286, -.9735)     # the corner at the crossing and the way up the street from it
LONG, DEEP, REAR, FOOT = 13.4, 5.75, 11.4, -1.9
FIN, DOOR, PIER = (9.5, 10.25), 2.5, 13.05            # walls to both sides of the recessed porch
EAVE, RIDGE, RIDGE_D = 5.45, 11.65, 3.2
SLOPE = (RIDGE - EAVE) / (RIDGE_D + .45)


class House:
    """Local places to map metres."""

    def __init__(self, m, base):
        north = tuple(SOUTH[k] + NORTH[k] * LONG for k in (0, 1))
        self.m, self.f = m, Face(north, SOUTH, base)

    def p(self, u, h, d):
        return self.f.p(u - LONG / 2, h, -d)

    def xz(self, u, d):
        return self.f.at(u - LONG / 2, -d)

    def way(self, u, h, d):
        return self.f.d[0] * u - self.f.out[0] * d, h, self.f.d[1] * u - self.f.out[2] * d

    def face(self, mat, pts, out):
        """A flat figure of places (u, h, d) turned to `out`, itself (u, h, d)."""
        self.m.face(mat, [self.p(*q) for q in pts], self.way(*out))

    def across(self, mat, ring, u0, u1, top=None):
        """A wall that runs into the house: figure (d, h) between two u; `top` covers what looks up."""
        self.body(mat, ring, lambda q, t: (t, q[1], q[0]), u0, u1, (1, 0, 0), top)

    def along(self, mat, ring, d0, d1, top=None):
        """A wall along the street: figure (u, h) between two d."""
        self.body(mat, ring, lambda q, t: (q[0], q[1], t), d0, d1, (0, 0, 1), top)

    def body(self, mat, ring, put, t0, t1, axis, top):
        for tri in triangulate(list(ring)):
            for t, k in ((t0, -1), (t1, 1)):
                self.face(mat, [put(q, t) for q in tri], tuple(k * v for v in axis))
        turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:] + ring[:1])) > 0 else -1
        for a, b in zip(ring, ring[1:] + ring[:1]):
            side = ((b[1] - a[1]) * turn, (a[0] - b[0]) * turn)
            out = (side[0], side[1], 0) if axis[2] else (0, side[1], side[0])
            up = top and side[1] > .3 * math.dist(a, b)
            grow = .06 if up else 0
            self.face(top if up else mat, [put((q[0], q[1] + grow), t) for q, t in ((a, t0 - grow), (b, t0 - grow), (b,
                      t1 + grow),
                                                                                (a, t1 + grow))], out)

    def pipe(self, *line, wide=.1):
        for a, b in zip(line, line[1:]):
            self.m.beam(PIPE, self.p(*a), self.p(*b), wide)

    def solid(self, u0, d0, u1, d1, low, high):
        self.m.solid(self.xz(u0, d0), self.xz(u1, d1), .25, self.f.base + low, self.f.base + high)


def sheds(u):
    """Height of the roof behind the tall north end: it falls to the south."""
    return min(11.05, 11.05 - .925 * (u - 2.2))


def roof_at(d):
    return EAVE + SLOPE * (d + .45) if d < RIDGE_D else RIDGE - 1.77 * (d - RIDGE_D)


def walls(w):
    m = w.m
    # the sail over the front: a straight slope and two steps
    w.along(CREAM, [(0, EAVE), (7.2, EAVE), (7.2, 6.9), (6.5, 6.9), (6.5, 7.75), (6.06, 7.75), (2.2, 11.35), (0, 11.55)], 0,
            .35, PIPE)
    w.face(CREAM, [(7.2, EAVE, 0), (FIN[0], EAVE, 0), (FIN[0], roof_at(0), 0), (7.2, roof_at(0), 0)], (0, 0, -1))
    w.across(CREAM, [(0, FOOT), (0, 9.1), (.4, 9.1), (.4, 9.6), (.8, 9.6), (.8, 10.2), (1.7, 10.85), (RIDGE_D, 11.8),
             (RIDGE_D, FOOT)],
             *FIN, PIPE)
    w.across(CREAM, [(2.1, FOOT), (2.1, 9.75), (3.0, 10.9), (3.0, 12.3), (3.5, 12.4), (4.1, 11.7), (4.7, 10.5), (5.2, 9.2),
             (5.6, 7.6),
                     (DEEP, 7.0), (DEEP, FOOT)], PIER, LONG, PIPE)
    south = Face(w.xz(LONG, 2.1), w.xz(LONG, REAR), w.f.base)
    south.slab(m, SOCLE, -south.length / 2, south.length / 2, FOOT, .95, .04)
    # north and east, never photographed
    north = Face(w.xz(0, DEEP), w.xz(0, 0), w.f.base)
    north.sheet(m, CREAM, -DEEP / 2, DEEP / 2, FOOT, 11.05)
    north.slab(m, BRICK, -DEEP / 2, DEEP / 2, FOOT, .8, .04)
    back = Face(w.xz(LONG, DEEP), w.xz(0, DEEP), w.f.base)
    windows = [Win(s, h, 1.2, 1.4) for s in (2.2, 4.8) for h in (1.7, 4.9)] + [Win(s, 5.3, 1.1, 1.2) for s in (-4.6, -2.2)]
    back.sheet(m, CREAM, -LONG / 2, LONG / 2, FOOT, 7.0, windows)
    for win in windows:
        back.glaze(m, win)
        back.sill(m, WHITE, win)
    w.face(CREAM, [(0, 7, DEEP), (6.1, 7, DEEP), (6.1, sheds(6.1), DEEP), (2.2, 11.05, DEEP), (0, 11.05, DEEP)], (0, 0, 1))


def roofs(w):
    # the tall end
    w.face(WINE, [(0, 11.05, .35), (2.2, 11.05, .35), (2.2, 11.05, DEEP + .2), (0, 11.05, DEEP + .2)], (0, 1, 0))
    w.face(WINE, [(2.2, 11.05, .35), (6.1, sheds(6.1), .35), (6.1, sheds(6.1), DEEP + .2), (2.2, 11.05, DEEP + .2)], (.9, 1, 0))
    w.face(CREAM, [(6.1, EAVE, .35), (6.1, EAVE, DEEP), (6.1, sheds(6.1), DEEP), (6.1, sheds(6.1), .35)], (1, 0, 0))
    # the steep roof of tiles, its verge over the tall end
    w.face(CREAM, [(4.4, roof_at(.6), .6), (4.4, RIDGE, RIDGE_D), (4.4, roof_at(DEEP), DEEP)], (-1, 0, 0))
    for a, b in ((.4, RIDGE_D), (RIDGE_D, DEEP)):
        w.m.beam(WHITE, w.p(4.38, roof_at(a) + .05, a), w.p(4.38, roof_at(b) + .05, b), .16)
    for u0, u1, d0 in ((4.4, 6.2, .35), (6.2, FIN[0], -.45), (FIN[1], PIER, 2.0)):
        w.face(WINE, [(u0, roof_at(d0), d0), (u1, roof_at(d0), d0), (u1, RIDGE, RIDGE_D), (u0, RIDGE, RIDGE_D)], (0, 1, -1))
    w.face(WINE, [(4.4, RIDGE, RIDGE_D), (PIER, RIDGE, RIDGE_D), (PIER, roof_at(6), 6), (4.4, roof_at(6), 6)], (0, 1, 1))
    w.face(WHITE, [(6.2, EAVE - .02, -.45), (FIN[0], EAVE - .02, -.45), (FIN[0], EAVE - .02, 0), (6.2, EAVE - .02, 0)], (0,
           -1, 0))
    w.face(WINE, [(6.2, EAVE, -.45), (6.2, roof_at(0), 0), (6.2, EAVE, 0)], (-1, 0, 0))
    w.pipe((6.2, EAVE, -.5), (FIN[0] - .05, EAVE, -.5))
    w.pipe((FIN[0] - .05, EAVE, -.5), (FIN[0] - .05, EAVE - .55, -.1), (FIN[0] - .05, .1, -.1))
    w.m.beam(PIPE, w.p(4.4, RIDGE + .03, RIDGE_D), w.p(PIER, RIDGE + .03, RIDGE_D), .16)
    for u0, u1 in ((8.8, 10.1), (10.6, 11.6)):
        c = w.xz((u0 + u1) / 2, RIDGE_D + .35)
        y = w.f.base
        w.m.box('plaster_worn__e6dcc6', c, w.f.d, (u1 - u0) / 2, .3, y + 10.6, y + 12.55)
        w.m.box(PIPE, c, w.f.d, (u1 - u0) / 2 + .1, .4, y + 12.55, y + 12.65, bottom=True)


def wing(w, grade):
    """The low part behind, with a side door to the lane."""
    m, u0, eave = w.m, 5.7, 4.6
    mid, over = (u0 + LONG) / 2, .35
    ridge = eave + (LONG - mid) * .56
    side, back, north = (Face(w.xz(*a), w.xz(*b), w.f.base) for a, b in (((LONG, DEEP), (LONG, REAR)), ((LONG, REAR), (u0, REAR)),
                                                                         ((u0, REAR), (u0, DEEP))))
    for f, wins in ((side, [Win(-1.4, .1, 1.0, 2.1), Win(1.2, 1.9, 1.3, 1.3)]), (back, [Win(s, 1.9, 1.3, 1.3) for s in (-2, 2)]),
                    (north, [Win(0, 1.9, 1.3, 1.3)])):
        e = f.length / 2
        f.sheet(m, CREAM, -e, e, FOOT, eave, wins)
        for win in wins:
            if win.h < 1:
                f.quad(m, 'metal_painted__7a7d80', win.s - .5, win.s + .5, .1, 2.2, -.1 if m.full else .04)
            else:
                f.glaze(m, win)
                f.sill(m, WHITE, win)
    w.face(CREAM, [(u0, eave, REAR), (LONG, eave, REAR), (mid, ridge, REAR)], (0, 0, 1))
    for u, k in ((u0 - over, -1), (LONG + over, 1)):
        low = eave - over * .56
        w.face(WINE, [(u, low, DEEP), (u, low, REAR + .3), (mid, ridge, REAR + .3), (mid, ridge, DEEP)], (k * .56, 1, 0))
        w.face(WHITE, [(u, low - .03, DEEP), (u, low - .03, REAR + .3), (u - k * over, low - .03, REAR + .3), (u - k * over,
               low - .03, DEEP)],
               (0, -1, 0))
    w.pipe((LONG + over, eave - .2, DEEP), (LONG + over, eave - .25, REAR + .3))
    w.pipe((LONG + over, eave - .22, DEEP + .25), (LONG + .1, eave - .7, DEEP + .2), (LONG + .1, -1.2, DEEP + .2))
    d, top = DEEP + side.length / 2 - 1.4, w.f.base + .08
    a, b = w.xz(LONG, d), w.xz(LONG + .9, d)
    side.block(m, SOCLE, -2.1, -.7, w.f.base + FOOT, top, 0, .9)
    m.deck(.7, (*a, top), (*b, top))
    end = w.xz(LONG + 2.6, d)
    flight(m, SOCLE, b, end, .7, top, grade(*end) + .02, grade=grade)


def lane(w, grade):
    """The low wall beside the lane: red sheets on stone between the wing and a square pillar."""
    m, red = w.m, RED
    a, b, c = w.xz(LONG + .1, 9.6), w.xz(LONG + 4.2, 8.6), w.xz(LONG + 4.6, 14.5)
    for p, q in ((a, b), (b, c)):
        n = max(2, round(math.dist(p, q) / 2.4))
        pts = [tuple(p[k] + (q[k] - p[k]) * i / n for k in (0, 1)) for i in range(n + 1)]
        for s, t in zip(pts, pts[1:]):
            low, y = min(grade(*s), grade(*t)), max(grade(*s), grade(*t))
            f = Face(s, t, 0)
            f.block(m, SOCLE, -f.length / 2, f.length / 2, low - .4, y + .75, -.15, .15)
            f.block(m, red, -f.length / 2 + .03, f.length / 2 - .03, y + .75, y + 1.45, -.03, .03)
        m.solid(p, q, .26, min(grade(*x) for x in pts) - .4, max(grade(*x) for x in pts) + 1.4)
    for x in (b, c):
        y = grade(*x)
        m.box(SOCLE, x, w.f.d, .28, .28, y - .4, y + 1.6)
        m.box('stone_plinth__b9b3a6', x, w.f.d, .35, .35, y + 1.6, y + 1.72, bottom=True)


def paving(w, grade):
    """Grey asphalt with a kerb, on the terrain: before the front and round the corner to the lane."""
    m = w.m
    drop = lambda q: (*q[:1], grade(*q) + .05, q[1])
    for (a, b, c, d), n, k in ((((-1.5, 0), (LONG + .2, 0), (LONG + .2, -3.3), (-1.5, -2.1)), 9, 3),
                               (((LONG, -.1), (LONG, REAR - 2), (LONG + 3.9, REAR - 3), (LONG + 2.4, -2.2)), 7, 3)):
        at = lambda s, t: w.xz(*((a[i] * (1 - s) + b[i] * s) * (1 - t) + (d[i] * (1 - s) + c[i] * s) * t for i in (0, 1)))
        for i in range(n if m.full else 2):
            for j in range(k if m.full else 1):
                p, q = n if m.full else 2, k if m.full else 1
                ring = [at(i / p, j / q), at((i + 1) / p, j / q), at((i + 1) / p, (j + 1) / q), at(i / p, (j + 1) / q)]
                m.lid('floor_stone_plinth__7c7b79', ring, lambda x, z: grade(x, z) + .05)
    line = [w.xz(*q) for q in ((-1.5, -2.1), (LONG - .6, -3.25), (LONG + 1.4, -2.9), (LONG + 2.4, -2.0), (LONG + 3.8, 7.6))]
    for a, b in zip(line, line[1:]):
        n = max(1, round(math.dist(a, b) / 2.5))
        pts = [drop([a[i] + (b[i] - a[i]) * j / n for i in (0, 1)]) for j in range(n + 1)]
        for p, q in zip(pts, pts[1:]) if m.full else ():
            m.beam('stone_plinth__aaa79e', p, q, .15, .2)


def shop(m, grade):
    w = House(m, round(grade(*SOUTH), 2))
    walls(w)
    roofs(w)
    front(w)
    porch(w, grade)
    wing(w, grade)
    lane(w, grade)
    paving(w, grade)
    for u0, d0, u1, d1, low, high in ((0, .25, FIN[1], .25, FOOT, 9), (.25, 0, .25, DEEP, FOOT, 9), (FIN[1] - .27, 0,
                                      FIN[1] - .27, DOOR, FOOT, 9),
                                      (FIN[0], DOOR + .25, LONG, DOOR + .25, 1, 9), (LONG - .25, 2.1, LONG - .25, REAR, FOOT,
                                                                                     4.6),
                                      (0, DEEP - .25, LONG, DEEP - .25, FOOT, 7), (5.95, DEEP, 5.95, REAR, FOOT, 4.6),
                                      (5.7, REAR - .25, LONG, REAR - .25, FOOT, 4.6)):
        w.solid(u0, d0, u1, d1, low, high)
    if m.full:                              # no tree of the generator inside
        m.lid('floor_stone_plinth__6f6c62', [w.xz(*q) for q in ((0, 0), (LONG, 0), (LONG, REAR), (0, REAR))], w.f.base - 2.2, UP)


SIGHTS = {'kalyna': Sight('Kalyna', WAY, shop, replaces=(WAY, YARD), reach=45.0)}
assert len(outline(WAY)) > 4, 'the outline that gave the scale'
