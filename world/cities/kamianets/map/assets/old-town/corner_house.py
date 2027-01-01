"""The corner of Starobulvarna and Dominikanska (Dominikanska 2-B): peach walls, a tall lopsided gable over the yard.

domm_075 (2017) shows the south gable, the corner with its door under a round canopy and a strip of the street front.
The windows of the gable stand at equal distances, which gave the vanishing point and with it every height here (within
about half a metre). Signs, posters and the names on them are left out. A guess: the street front beyond its corner, the
north side. The end of the low wing towards the park: st 21 (2016), beige over tan under a dark hipped roof.
"""
import math

from bastion_kit import fresh
from market_back_kit import foot_of
from piatnytska_kit import FRAME, eaves, pipe, railing, roof, row
from pink_parts import Arch, wall
from side_kit import skirt, slab
from town_kit import GLASS, IRON, Frame

PEACH, SHADE, YELLOW = 'plaster_worn__dbb490', 'plaster_worn__cba47e', 'plaster_worn__cda558'
RUST, CREAM, FOOT = 'plaster_worn__c98a5e', 'plaster_worn__e2dccb', 'plaster_worn__9a5f4c'
TILE, BEIGE, TAN = 'roof_metal_tile__6e3330', 'plaster_worn__e3c8a4', 'plaster_worn__c08d62'
STONE, ZINC, GREY = 'stone_rubble__a58d66', 'metal_painted__aab0b3', 'plaster_worn__a59c94'
BROWN = 'metal_painted__3a2c28'
NW, NE, E, KNEE, SE, SW = (-169.0, 212.3), (-139.5, 225.2), (-145.1, 236.8), (-156.8, 231.4), (-158.5, 234.8), (-175.6, 227.1)
DEEP = 18.75
UP, HIGH = 4.55, 3.05                                       # the ground floor, the storey over it
GABLE = [(0, 9.4), (3.4, 11.0), (10.3, 12.0), (13.7, 9.7), (18.75, 6.6)]   # metres from the street, over the floor


def corner_house(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    along = Frame(NW, NE)
    back = along.at(-along.length / 2 + DEEP)               # the tall part ends level with its gable
    street, side, north, rear = Frame(NW, SW), Frame(SW, SE), Frame(back, NW), Frame(SE, back)
    foot = foot_of((street, side, north), grade)
    floor = grade(*street.at(0, .5)) + 1.15               # the street falls three metres along the front
    front(m, street, foot, floor)
    gable(m, side, foot, floor, grade)
    blank(m, north, foot, floor, -1)
    blank(m, rear, foot, floor, 0)
    cover(m, street, side, north, floor)
    wing(m, back, foot, floor + 1.5, grade)
    for f in (street, side, north, rear):
        m.solid(f.a, f.b, .25, foot, floor + 7)
    h = street.length / 2
    pipe(m, street, h - .75, grade(*street.at(h - .75, .3)), floor + UP + HIGH, BROWN)
    pipe(m, street, .75 - h, grade(*street.at(.75 - h, .3)), floor + UP + HIGH, BROWN)


def front(m, f, foot, floor):
    """Grooved rust-coloured ground floor, a tiled ledge, peach storey between cream corner strips."""
    h, up = f.length / 2, floor + UP
    skirt(m, f, FOOT, foot, floor, .04)
    bays = (-5.4, -1.8, 1.8, 5.4)
    row(m, f, RUST, -h, h, floor, up, (-5.4, 1.8, 5.4), floor + .85, 1.5, 2.1, FRAME, .12, .4, trim=CREAM,
        more=[Arch(-1.8, floor + .02, 1.3, 2.5, 0, FRAME, .2)])
    row(m, f, PEACH, -h, h, up, up + HIGH, bays, up + .85, 1.1, 1.5, FRAME, .1, trim=CREAM)
    for y in (floor + 3.0, floor + 3.35, floor + 3.7) if m.full else ():
        f.block(m, FOOT, -h, h, y, y + .04, -.02, .015)
    for s in (-1, 1):
        f.block(m, CREAM, *sorted((s * h, s * (h - .55))), up, up + HIGH, -.03, .06)
    ledge(m, f, -h, h, up)
    eaves(m, f, -h, h, up + HIGH, (0, 0), CREAM)
    f.block(m, 'stone_plinth__9d988c', -2.8, -.8, foot, floor - .02, .01, 1.0)
    f.block(m, 'stone_plinth__9d988c', -2.8, -.8, foot, floor - .22, 1.0, 1.35)


def ledge(m, f, a, b, y):
    """The strip of tiles between the storeys on a cream cornice."""
    slab(m, TILE, [f.p(a, y - .06, .55), f.p(b, y - .06, .55), f.p(b, y + .42, .01), f.p(a, y + .42, .01)], CREAM, .08)
    f.block(m, CREAM, a, b, y - .3, y - .1, -.03, .22)


def gable(m, f, foot, floor, grade):
    """s runs from the street corner; the shaped top stands on a straight wall."""
    h, up = f.length / 2, floor + UP
    s = lambda t: t - h
    skirt(m, f, FOOT, foot, floor)
    door = Arch(s(2.3), floor + .02, 1.9, 2.75, .95, 'wood_planks__2a211d', .7)
    wall(m, f, RUST, -h, s(4.6), floor, up, [door], FRAME)
    twins = [Arch(s(t), floor + .75, .7, 1.9, .35, GLASS, .12) for t in (6.6, 8.1)]
    wall(m, f, YELLOW, s(4.6), h, floor, up, twins, 'wood_planks__e6e4de')
    ledge(m, f, -h, s(4.6), up)
    tops = [(s(t), floor + y) for t, y in GABLE]
    low = Arch(s(2.2), up + .85, 1.05, 1.5, 0, GLASS, .16)
    y3 = up + HIGH
    wall(m, f, PEACH, -h, s(4.6), up, y3, [low], FRAME)
    end = floor + GABLE[-1][1]
    wall(m, f, SHADE, s(4.6), h, up, end, (), FRAME)
    # Above: strips between the marks, each a panel under a slanting top.
    marks = [(s(4.6), floor + 11.0 + 1.2 / 6.9)]
    line = sorted(tops + marks)
    for (a, ya), (b, yb) in zip(line, line[1:]):
        base = y3 if b <= s(4.6) + .01 else end
        outline = [(a, base), (b, base), (b, yb), (a, ya)] if yb > base + .01 else [(a, base), (b, base), (a, ya)]
        f.shape(m, PEACH if b <= s(4.6) + .01 else SHADE, outline, 0)
    for t, y in ((2.2, y3 + .75), (6.4, y3 + .75), (10.5, y3 + .7)):
        window(m, f, s(t), y, 1.05 if t < 3 else .95)
    for p, q in zip(tops, tops[1:]):                        # the dark verge
        m.beam(TILE, f.p(p[0], p[1] + .05, .06), f.p(q[0], q[1] + .05, .06), .16, .12)
    for t in (13.6, 14.1):                                  # two steel flues that bend along the wall below
        m.beam(ZINC, f.p(s(t), floor + 3.6, .32), f.p(s(t), floor + 12.1, .32), .17)
        m.beam(ZINC, f.p(s(t), floor + 3.7, .32), f.p(h - .2, floor + 3.0, .32), .17)
        f.block(m, ZINC, s(t) - .22, s(t) + .22, floor + 12.1, floor + 12.2, .1, .54)
    if m.full:
        for k in (0, 1):
            f.block(m, 'metal_painted__d5d6d2', s(4.35), s(5.15), y3 + .45 + .8 * k, y3 + 1.15 + .8 * k, 0, .32)
    stairs(m, f, foot, floor, door, grade)


def window(m, f, c, y, w):
    f.block(m, GREY, c - w / 2 - .1, c + w / 2 + .1, y - .1, y + 1.5, -.02, .03)
    f.block(m, FRAME, c - w / 2, c + w / 2, y, y + 1.4, -.02, .05)
    for a, b in ((-w / 2 + .07, -.03), (.03, w / 2 - .07)):
        f.block(m, GLASS, c + a, c + b, y + .07, y + 1.33, -.02, .06)
    f.block(m, CREAM, c - w / 2 - .2, c + w / 2 + .2, y - .2, y - .1, -.03, .14)


def stairs(m, f, foot, floor, door, grade):
    """Stone steps from the pavement to the corner door and a round sheet canopy over it."""
    left, wide = door.s - 1.1, 1.9
    ground = grade(*f.at(left - 3, 1))
    n = max(2, round((floor - ground) / .16))
    f.block(m, STONE, left, door.s + 1.6, foot, floor - .02, .01, wide)
    for k in range(1, n):
        f.block(m, STONE, left - .28 * k, left - .28 * (k - 1), ground - .8, floor - .02 - .16 * k, .01, wide)
    walk = ((left - .28 * (n - 1), ground + .1), (left, floor - .02), (door.s + 1.6, floor - .02))
    m.deck(wide / 2, *((*f.at(s, wide / 2), y) for s, y in walk))
    y, r, out = floor + 2.55, 1.35, 1.7
    steps = 8 if m.full else 4
    arc = [(door.s - r * math.cos(k * math.pi / steps), y + .95 * math.sin(k * math.pi / steps)) for k in range(steps + 1)]
    for (a, ya), (b, yb) in zip(arc, arc[1:]):
        c = ((a + b) / 2 - door.s, (ya + yb) / 2 - y + .2)
        quad = [f.p(a, ya, .02), f.p(b, yb, .02), f.p(b, yb, out), f.p(a, ya, out)]
        up = (f.d[0] * c[0], c[1], f.d[1] * c[0])
        m.face(BROWN, quad, up)
        m.face(BROWN, quad, tuple(-v for v in up))
        m.beam(ZINC, f.p(a, ya, out), f.p(b, yb, out), .12)
    for u in (-1, 1):
        m.beam(IRON, f.p(door.s + u * r, y, .05), f.p(door.s + u * r, y, out), .07)
        m.beam(IRON, f.p(door.s + u * r, floor + 1.55, .04), f.p(door.s + u * r, y, out - .25), .06)
        f.block(m, CREAM, *sorted((door.s + u * .97, door.s + u * 1.5)), floor + 1.65, floor + 1.9, -.03, .16)
    railing(m, [f.p(door.s + 1.5, floor, .1), f.p(door.s + 1.5, floor, wide - .1), f.p(left, floor, wide - .1),
                f.p(left - .28 * (n - 1), ground + .1, wide - .1)])


def blank(m, f, foot, floor, kind):
    """The sides no photograph shows, with their own line of the roof."""
    h = f.length / 2
    high = floor + (GABLE[-1][1] if not kind else UP + HIGH)
    skirt(m, f, FOOT, foot, floor)
    bays = [-6.4, -2.1, 2.1, 6.4] if kind else [-4.8, 0, 4.8]
    row(m, f, SHADE, -h, h, floor, floor + UP, bays, floor + 2.0, 1.1, 1.35, FRAME, 0)
    row(m, f, PEACH if kind else SHADE, -h, h, floor + UP, high, bays if kind else (), floor + UP + .85, 1.1, 1.4, FRAME, 0)
    if kind:                                                # the mirror of the south gable
        s = lambda t: h - t
        pts = [(s(t), floor + y) for t, y in GABLE]
        f.shape(m, SHADE, [(h, high), *pts[:4], (s(DEEP - 1.42 * 1.0), high)], 0)


def cover(m, street, side, north, floor):
    """The slopes between the two gables: steep over the street, shallow to the ridge, long to the yard."""
    a = lambda t, y, o=.12: side.p(t - side.length / 2, floor + y, o)
    b = lambda t, y, o=.12: north.p(north.length / 2 - t, floor + y, o)
    line = [(-.35, UP + HIGH - .05), (.9, 9.95), *GABLE[1:-1], (DEEP + .4, GABLE[-1][1] - .25)]
    for (t0, y0), (t1, y1) in zip(line, line[1:]):
        slab(m, TILE, [b(t0, y0 + .06), a(t0, y0 + .06), a(t1, y1 + .06), b(t1, y1 + .06)])
    side.block(m, PEACH, -side.length / 2, -side.length / 2 + .75, floor + UP + HIGH, floor + 9.6, -.5, .02)
    for s in (-4.6, 0, 4.6):                                # dormers over the street, a guess
        street.block(m, CREAM, s - .75, s + .75, floor + 7.9, floor + 9.7, -2.6, -.55)
        street.block(m, GLASS, s - .5, s + .5, floor + 8.25, floor + 9.5, -.6, -.52)
        slab(m, TILE, [street.p(s - 1, floor + 9.68, -.2), street.p(s + 1, floor + 9.68, -.2),
                       street.p(s + 1, floor + 10.15, -3.2), street.p(s - 1, floor + 10.15, -3.2)])


def wing(m, back, foot, floor, grade):
    """The lower part to the east: beige over tan, a tiled ledge between, a dark hipped roof."""
    inner = Frame(SE, back).at(-Frame(SE, back).length / 2 + 3.8)
    north, east, south = Frame(NE, back), Frame(E, NE), Frame(inner, E)
    high = floor + 5.9
    for f, bays in ((north, (-4.4, 0, 4.4)), (east, (-3.6, 0, 3.6)), (south, (-4.2, 0, 4.2))):
        h = f.length / 2
        skirt(m, f, FOOT, foot, floor)
        for y0, y1, mat in ((floor, floor + 3.0, TAN), (floor + 3.0, high, BEIGE)):
            row(m, f, mat, -h, h, y0, y1, bays, y0 + .8, 1.05, 1.5, FRAME, .13, trim=CREAM)
        ledge(m, f, -h, h, floor + 3.0)
        eaves(m, f, -h, h, high, (0, 0), CREAM)
        for s in (-h + .2, h - .2):
            f.block(m, CREAM, s - .2, s + .2, floor + 3.4, high - .4, -.03, .06)
        m.solid(f.a, f.b, .25, foot, high)
    roof(m, [back, NE, E, inner], high, TILE, 38, .6)
