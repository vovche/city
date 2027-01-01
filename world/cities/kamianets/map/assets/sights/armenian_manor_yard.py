"""The yard of the manor: the porch on its rubble base, a lean-to of fresh timber, the gate of corrugated sheets, the
vine.
"""
import math

from armenian_manor_parts import FACE, QUOIN, SHINGLE, TIMBER, Y, at, p, tabs, wall
from armenian_manor_roof import shingled
from dovha_17_parts import IVY, Wall, chance, ivy, opening, planks, shade, sheet
from sight_kit import bush, flight, keep_clear, leaves, sprout

BASE, DEEP = 1.6, 2.2                                        # the floor of the porch, its depth
CELLAR = 3.5                                                 # how far out the rubble runs under the lean-to
P0, P1 = 3.2, 7.2                                          # its ends, metres from the southern corner
VINE, FRESH = 'wood_raw__7a6250', 'wood_planks__b87a3e'
SHEET, RUST, POST = 'metal_painted__98a6b8', 'metal_painted__4a2f28', 'metal_painted__2a2b30'


def yard(m, grade):
    porch(m, grade)
    shelter(m, grade)
    fence(m, grade)
    keep_clear(m, grade, [at(*q) for q in ((-6.5, -10), (13, -10), (13, -.4), (-6.5, -.4))])
    keep_clear(m, grade, [at(*q) for q in ((-6.5, 0), (-.5, 0), (-.5, 11), (-6.5, 11))])
    vine(m, grade)
    if m.full:
        weeds(m, grade)
    for u, v, h in ((9.4, -4.6, 2.4), (11.5, -2.6, 2.0), (3.6, -11.6, 2.2), (6.5, -10.8, 1.9)):
        bush(m, at(u, v), h)


def porch(m, grade):
    """Rubble with an arched cellar door, posts with braces, a hipped roof of shingles against the wall."""
    front, side, end = wall(P1, -DEEP, P0, -DEEP), wall(P0, -DEEP, P0, 0), wall(P1, 0, P1, -DEEP)
    cellar(m)
    front.panel(m, FACE, 0, front.length, -2.4, BASE - .1)
    end.panel(m, FACE, 0, DEEP, -2.4, BASE - .1)
    sheet(m, 'wood_planks__6a5a4a', [p(u, v, BASE) for u, v in ((P1 + .05, 0), (P1 + .05, -DEEP - .08),
                                                                (P0 - .08, -DEEP - .08),
                                                               (P0 - .08, 0))], .1)
    front.block(m, TIMBER, 0, front.length, 3.3, 3.46, -.2, -.04)
    side.block(m, TIMBER, 0, DEEP, 3.3, 3.46, -.2, -.04)
    end.block(m, TIMBER, 0, DEEP, 3.3, 3.46, -.2, -.04)
    for s in (.12, 1.42, 2.72, front.length - .12):
        front.block(m, TIMBER, s - .09, s + .09, BASE, 3.3, -.21, -.03)
        for k in (-1, 1):
            if m.full and 0 < s + k * .5 < front.length:
                m.beam(TIMBER, front.p(s + k * .06, 2.75, -.12), front.p(s + k * .55, 3.32, -.12), .1, .12)
    for h in (2.42, 2.0):
        front.block(m, shade(TIMBER, 1.1), .1, front.length - .1, h, h + .09, -.16, -.08)
    broken_side(m)
    door = wall(6.6, -.02, 5.6, -.02)
    door.block(m, 'wood_planks__5a4030', 0, 1, BASE, 3.5, -.1, .06)
    porch_roof(m)
    foot, head = at(P1 + 1.9, -1.15), at(P1 + .02, -1.15)
    flight(m, 'stone_plinth__a39a88', foot, head, .62, grade(*foot) + .02, Y + BASE - .02, grade=grade)
    m.deck(.75, (*at(P1 + .2, -1.15), Y + BASE), (*at(P0 + .8, -1.15), Y + BASE))
    m.solid(at(P0, -DEEP + .15), at(P1, -DEEP + .15), .2, Y - 2, Y + 3)
    m.solid(at(P0 + .15, -DEEP), at(P0 + .15, 0), .2, Y - 2, Y + 3)
    m.solid(at(P0, -(DEEP + CELLAR) / 2), at(P0 + 2.6, -(DEEP + CELLAR) / 2), (CELLAR - DEEP) / 2, Y - 2, Y + 1.5)


def cellar(m):
    """The rubble towards the street, carried on under the lean-to; the arched door is in that part."""
    side = wall(P0, -CELLAR, P0, 0)
    door = opening(side, .32, .94, -.6, .95, .28, 'wood_planks__3b2318', .45)
    side.panel(m, FACE, 0, CELLAR, -2.4, BASE - .1, [door])
    front, end = wall(P0 + 2.6, -CELLAR, P0, -CELLAR), wall(P0 + 2.6, -DEEP, P0 + 2.6, -CELLAR)
    front.panel(m, FACE, 0, front.length, -2.4, BASE - .1)
    end.panel(m, FACE, 0, end.length, -2.4, BASE - .1)
    sheet(m, FACE, [p(u, v, BASE - .1) for u, v in ((P0 + 2.6, -DEEP), (P0 + 2.6, -CELLAR), (P0, -CELLAR),
                                                    (P0, -DEEP))], .05)
    for k in range(34 if m.full else 0):                     # slabs out of the courses, voussoirs over the door
        s, y = .3 + 3.0 * chance(k, 51), -.5 + 1.8 * chance(k, 52)
        if not (s < 1.35 and y < 1.4):
            out = .02 + .02 * chance(k, 53)
            side.block(m, shade((QUOIN, FACE)[k % 2], .9), s - .15, s + .15, y, y + .08, -.04, out)
    for k in range(9 if m.full else 0):
        a, b = (math.pi * (q / 9) for q in (k, k + .95))
        ends = ((.31, a), (.5, a), (.5, b), (.31, b))
        ring = [(.63 + r * 1.08 * math.cos(t), .67 + r * math.sin(t)) for r, t in ends]
        side.shape(m, shade(FACE, .9), ring, .025, .03)


def broken_side(m):
    """The side of the porch towards the street: an open frame, crooked rails, the last of its boards, dark behind."""
    f = wall(P0 + .02, -DEEP + .1, P0 + .02, 0)
    long = f.length
    back = wall(P0 + 2.36, 0, P0 + .06, 0)                    # old dark boards on the wall of the house
    planks(m, back, 'wood_planks__2c251f', 0, back.length, BASE, 3.42, .05, .19)
    for s, w in ((.05, .09), (.98, .07), (long - .1, .08)):
        f.block(m, TIMBER, s - w, s + w, BASE, 3.3, -.16, -.01)
    for s0, y0, s1, y1, w in ((0, 2.42, long, 2.5, .1), (.05, 2.02, long, 1.94, .08), (0, 2.98, 1.05, 2.86, .07),
                              (.9, 2.74, long, 2.8, .07)):
        m.beam(shade(TIMBER, 1.2), f.p(s0, y0, .02), f.p(s1, y1, .02), .05, w)
    if not m.full:
        return
    for k, (s, w, top, lean) in enumerate(((.2, .13, 2.3, .02), (.37, .11, 2.05, -.03), (.62, .14, 2.55, .04),
                                           (1.18, .12, 2.12, .05), (1.33, .13, 2.62, -.02), (1.6, .1, 1.95, .03),
                                           (1.78, .12, 2.4, 0))):
        ring = [(s, BASE), (s + w, BASE), (s + w + lean, top - .07 * (k % 3)), (s + w * .4 + lean, top + .03),
                (s + lean, top - .05)]
        f.shape(m, shade('wood_planks__4c4037', .8 + .1 * (k % 4)), ring, -.03, .03)


def porch_roof(m):
    low, high, out = 3.5, 4.46, DEEP + .4
    a, b = (P1 + .4, -out, low), (P0 - .3, -out, low)
    c, d = (P0 + .9, 0, high), (P1 - .5, 0, high)
    shingled(m, (a, b, c, d), 8, 21)
    for corners in ((b, (P0 - .1, 0, low + .06), c, c), ((P1 + .3, 0, low + .06), a, d, d)):
        shingled(m, corners, 7, 22)
    if not m.full:
        return
    tabs(m, p(*a), p(*b), 31)
    tabs(m, p(*b), p(P0 - .1, 0, low + .06), 32)
    m.beam('metal_painted__3d2b26', p(a[0], a[1] - .07, low - .05), p(b[0], b[1] - .07, low - .08), .12)
    m.beam('metal_painted__8d9aa8', p(P0 - .15, -.03, low + .16), p(P0 + .9, -.03, high + .08), .05, .14)
    for k in range(6):
        u = P0 + .95 + k * .5
        m.beam(TIMBER, p(u, -out + .1, low - .1), p(u, -.1, high - .16), .08, .1)


def shelter(m, grade):
    """A small roof of new timber before the base, over the way into the cellar."""
    u0, u1, v0, v1 = P0 - .1, P0 + 2.9, -DEEP - .1, -DEEP - 2.7
    y0, y1 = 1.98, 1.42
    corners = ((u1, v1, y1), (u0, v1, y1), (u0, v0, y0), (u1, v0, y0))
    shingled(m, corners, 8, 41)
    for u in (u0 + .06, (u0 + u1) / 2, u1 - .06):
        m.beam(FRESH if u < u0 + 1 else TIMBER, p(u, v0 - .02, y0 - .15), p(u, v1 + .04, y1 - .15), .07, .15)
    for u in (u0 + .15, u1 - .15):
        x, z = at(u, v1 + .35)
        m.box(FRESH, (x, z), (1, 0), .065, .065, grade(x, z) - .4, Y + y1 - .1)
    m.beam(FRESH, p(u0, v1 + .35, y1 - .13), p(u1, v1 + .35, y1 - .13), .1, .12)


def fence(m, grade):
    """The gate and the fence carry on the line of the street side: two leaves that meet at 2.2 m, a post at
    3 m, then three more bays, stepping down."""
    tops = [(0, 1.42), (2.2, 1.42), (3.0, 1.42), (5.2, 1.42), (7.3, 1.0), (9.3, .75)]
    f = Wall(at(.8, -1.6 - 9.3), at(.8, -1.6), Y)    # seen from the street, the post by the house on the right
    s = lambda o: f.length - o
    ground = lambda o: grade(*f.at(s(o))) - Y
    for k, (o, top) in enumerate(tops):
        wide = .085 if k in (0, 2, 5) else .05
        if k == 1:                                           # here the two leaves meet, on their own stiles
            continue
        f.block(m, POST, s(o) - wide, s(o) + wide, ground(o) - .6, top + (.12 if k == 0 else .03), -wide, wide)
    for (o0, _), (o1, top) in zip(tops, tops[1:]):
        a, b = s(o1) + (.045 if o1 == 2.2 else .1), s(o0) - (.045 if o0 == 2.2 else .1)
        low = max(ground(o0), ground(o1)) + .04
        foot = min(ground(o0), ground(o1)) + .02
        edge = lambda q: ground(o1) + .05 + (ground(o0) - ground(o1)) * (q - a) / (b - a)
        f.shape(m, SHEET, [(a, edge(a)), (b, edge(b)), (b, top - .62), (a, top - .62)], .03, .02)
        for y in (top - .06, foot + .35, top - .7):
            f.block(m, RUST, a - .03, b + .03, y - .025, y + .025, -.03, .008 if y < top - .1 else .02)
        for q in (a, b):
            f.block(m, RUST, q - .03, q + .03, low, top, -.03, .035)
        for k in range(round((b - a) / .17) if m.full else 0):
            c = a + .09 + .17 * k
            rib = [(c - .035, edge(c - .035) + .004), (c + .035, edge(c + .035) + .004), (c + .035, top - .625),
                   (c - .035, top - .625)]
            f.shape(m, shade(SHEET, 1.1), rib, .052, .03)
        for k in range(round((b - a) / .27) if m.full else 0):
            c = a + .14 + .27 * k
            f.block(m, RUST, c - .011, c + .011, top - .7, top + .2, -.012, .012)
            f.shape(m, RUST, [(c - .035, top + .2), (c + .035, top + .2), (c, top + .3)], .01, .02)
    f.solid(m, 0, f.length, -2, 2, 0, .1)
    if m.full:                                               # broken kerb stones between the post and the house
        for k in range(4):
            o = .15 + .36 * k
            x, z = at(.75, -o)
            m.box(shade(QUOIN, .9), (x, z), tuple(f.f.d), .17, .13, grade(x, z) - .3,
                  grade(x, z) + .08 + .03 * (k % 2))


def vine(m, grade):
    """An old grape vine: twisted stems out of the yard, a green curtain over the gallery and the porch."""
    side, front = wall(8, 0, 0, 0), wall(P1, -DEEP, P0, -DEEP)
    root = grade(*at(2.2, -.9)) - Y
    stems = (((2.5, -1.1, root - .2), (2.45, -1.15, root + .55), (2.85, -1.35, .75), (3.0, -1.2, 1.15),
              (2.5, -.65, 1.55), (2.06, -.36, 2.3), (1.94, -.32, 3.05), (1.88, -.32, 3.9), (1.45, -.38, 4.7),
              (.7, .15, 5.4), (.35, .2, 6.2)),
             ((3.04, -1.7, 1.95), (3.0, -.8, 2.0), (2.7, -.38, 2.75), (2.3, -.34, 3.25), (1.92, -.34, 3.7)),
             ((3.0, -1.2, 1.15), (2.95, -1.7, 1.4), (3.04, -2.15, 2.1), (3.06, -2.4, 2.9), (3.3, -2.5, 3.3)))
    for n, row in enumerate(stems if m.full else ()):
        row = [curve(row, k / 4) for k in range(4 * len(row) - 3)]
        for k, (a, b) in enumerate(zip(row, row[1:])):
            m.beam(VINE, p(*a), p(*b), max(.03, (.1, .055, .06)[n] - .002 * k))
    for u0, u1, y0, y1, o, n in ((.1, 1.7, 4.55, 6.2, .02, 330), (1.3, 3.0, 4.3, 5.7, .1, 180),
                                 (2.8, 4.8, 5.2, 6.2, -.05, 100),
                                 (4.6, 6.4, 4.6, 5.9, .0, 90), (.9, 2.0, 2.6, 4.5, .15,
                                                                90), (1.0, 3.1, -.2, 1.3, .3, 170)):
        ivy(m, side, 8 - u1, 8 - u0, y0, y1, o, n, round(u0 * 10), .15)
    ivy(m, wall(0, 0, 0, 3), .1, 1.6, 4.5, 6.3, -.1, 260, 5, .15)
    s = lambda u: P1 - u
    for u0, u1, y0, y1, o, n in ((3.0, 4.2, 1.5, 3.7, .3, 260), (4.4, 7.4, 1.2, 2.7, .3, 440),
                                 (3.0, 4.9, 3.5, 4.0, .1, 110)):
        ivy(m, front, s(u1), s(u0), y0, y1, o, n, round(u0 * 10 + 3), .16)
    ivy(m, wall(P0 - .1, -DEEP, P0 - .1, 0), 0, .75, 1.0, 3.5, .06, 210, 9, .16)
    ivy(m, wall(P0 - .1, -DEEP, P0 - .1, 0), .7, 2.1, 1.3, 3.2, .04, 60, 10, .14)


def curve(row, t):
    """A point of a smooth line through all the points of `row`, its number `t` counted from the first one."""
    k = min(int(t), len(row) - 2)
    t -= k
    a, b, c, d = (row[min(max(q, 0), len(row) - 1)] for q in (k - 1, k, k + 1, k + 2))
    return tuple(.5 * (2 * v + (w - u) * t + (2 * u - 5 * v + 4 * w - x) * t * t + (3 * v - u - 3 * w + x) * t ** 3)
                 for u, v, w, x in zip(a, b, c, d))


def weeds(m, grade):
    """Tufts along the foot of the street side, one bush of them against the wall."""
    x, z = at(-.45, 3.3)
    leaves(m, (x, z), grade(x, z) - .1, .42, 1.0, IVY[2])
    for k in range(34):
        v = .3 + 9.6 * chance(k, 3)
        x, z = at(-.18 - .5 * chance(k, 5), v)
        sprout(m, IVY[k % 3], (x, z), grade(x, z) - .03, .13 + .12 * chance(k, 6), .14 + .24 * chance(k, 7), 6,
               6.28 * chance(k, 8))
    for k in range(16):
        x, z = at(.2 + 2.4 * chance(k, 13), -.3 - 1.0 * chance(k, 15))
        sprout(m, IVY[k % 3], (x, z), grade(x, z) - .03, .2, .2 + .3 * chance(k, 17), 6, k)
