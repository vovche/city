"""The convent of the Dominican nuns round its church.

The small house beside the front (04, 05, 07, 08): two storeys with a belt between them, a low hipped roof of pale sheet,
on the street side two windows and a red door between short pilasters. The wing over the canyon (03, 11): 65 m of bare
rubble, two rows of empty windows, a blank torn end, sheet laid over it. The link with bricked windows between them (06),
the court with a bricked window at its end (10), the wing to the street under red metal tiles (05, 07) with a stone shed.
guess: the inner side and the north end of the canyon wing, the street end of the red wing, the roofs between the wings
and the nave.
"""
import math

from sight_kit import Frame, Hole, ball, old_roofs
from dominican_nuns_decay import STAIN, bare, house_walls
from dominican_nuns_parts import (BACK, CEMENT, DAMP, DARK, GLASS, HOUSE, LEAF, OLD, P, PALE, PLASTER, RUBBLE, SASH, SHEET,
                                  TILE, TIMBER, barrier, bent, bricked, foot_of, hipped, patch, rnd, sash, sheet, side)

BELT = 56.95                                               # of the small house
LINK, CANYON, INNER = 59.6, 60.1, 60.5                     # eaves of the link and of the canyon wing
CREST, HIGH = 62.4, 61.85                                  # its ridge by the court; the high edge of its south end
RED = 60.5
RED_BRICK = 'brick_red__a8553d'


def convent(m, grade):
    small_house(m, grade)
    link(m, grade)
    canyon_wing(m, grade)
    red_wing(m, grade)
    shed(m, grade)


def small_house(m, grade):
    ring = P[8:13]
    foot = foot_of(grade, *ring, ring[0])
    window = lambda s, y, w, h: Hole(s, y, w, h, back=GLASS, deep=.3)
    south, street, court = side(8), side(9), side(10)
    x = lambda v: v - street.length / 2
    rows = {8: [window(.9, 57.9, 1.0, 1.55), window(.9, 55.2, 1.0, 1.1), Hole(-1.7, 58.5, .32, .35)],
            9: [window(x(3.1), 57.95, 1.0, 1.55), window(x(10.7), 57.95, 1.0, 1.55),
                Hole(x(6.7), 57.12, 1.1, 2.55, back=LEAF, deep=.2), Hole(x(6.7), 54.7, 1.05, 2.0, back=SASH, deep=.3)],
            10: [window(-1.2, 57.9, 1.0, 1.5), window(-1.2, 54.2, .95, 1.5), window(2.4, 57.9, 1.0, 1.5)], 11: []}
    for k, holes in rows.items():
        f = side(k)
        f.wall(m, OLD if k in (8, 9) else RUBBLE, -f.length / 2, f.length / 2, foot, HOUSE + .08, 0, holes)
        for h in holes:
            if h.back == GLASS:
                sash(m, f, h.s, h.y, h.w, h.h, .3)
                if m.full:
                    f.block(m, PALE, h.s - .62, h.s + .62, h.y - .1, h.y + .01, -.1, .07)
        f.block(m, PALE, -f.length / 2 + .05, f.length / 2 - .05, BELT - .1, BELT + .06, -.05, .13)
        barrier(m, f, foot, HOUSE)
    if m.full:
        street.wall(m, GLASS, x(6.2), x(7.2), 59.1, 59.6, -.16)
        street.block(m, SASH, x(6.68), x(6.72), 57.12, 59.1, -.19, -.17)
    for v, w in ((.35, .6), (5.35, .5), (8.05, .5), (13.2, .6)):       # short pilasters with cartouches (08)
        street.block(m, PLASTER, x(v) - w / 2, x(v) + w / 2, BELT + .06, HOUSE - .4, -.05, .1)
        if m.full:
            cartouche(m, street, x(v), 59.42)
    for f, s in ((south, south.length / 2 - .35), (south, -.6), (south, 2.3), (court, -court.length / 2 + .35)):
        f.block(m, PLASTER, s - .3, s + .3, foot, HOUSE - .4 if f is south else HOUSE - .1, -.05, .08)
    patch(m, court, PLASTER, 1.2, 55.6, 3.0, 1.8)
    house_walls(m, foot)
    for f in (street, south):                              # the cornice of red brick, course over course (05, 08)
        for low, high, o in ((.47, .32, .13), (.32, .16, .19), (.16, 0, .15)) if m.full else ((.47, 0, .17),):
            f.block(m, RED_BRICK, -f.length / 2 - (o if f is street else 0), f.length / 2 + o - .011, HOUSE - low,
                    HOUSE - high, -.1, o)
    hipped(m, SHEET, old_roofs.Roof(ring, [(0, 0), (10, 3.4)], .4), HOUSE + .12)


def cartouche(m, f, s, y):
    """A small worn shield with curled edges; no arms on it."""
    f.block(m, PALE, s - .3, s + .3, y + .38, y + .5, 0, .2)
    f.shape(m, PALE, [(s + a, y + b) for a, b in ((0, -.42), (.2, -.2), (.27, .1), (.24, .36), (-.24, .36), (-.27, .1), (-.2,
                                                                                                                         -.2))],
            .19, .1)
    ball(m, PLASTER, f.p(s, y + .08, .17), .13, 6)


def link(m, grade):
    """Between the canyon wing and the church: a front of two bays with bricked windows, a passage behind the nave."""
    f, court = side(4), side(12)
    for g in (f, side(5), court):
        foot = foot_of(grade, g.a, g.b)
        holes = {f: [Hole(1.0, grade(*g.at(1.0, .3)) - .1, .95, 2.1, back='wood_planks__c3c6c4', deep=.2)],
                 court: [Hole(s, 57.0, 1.0, 1.6, back=DARK, deep=.35) for s in (-7, -3, 1, 5)] +
                        [Hole(-1, 52.0, 1.3, 2.6, .3, back=SASH, deep=.35)]}.get(g, [])
        g.wall(m, RUBBLE, -g.length / 2, g.length / 2, foot, LINK, 0, holes)
        barrier(m, g, foot, LINK)
    for s in (-2.6, 1.0):
        bricked(m, f, s, 55.7, 1.15, 2.7)
    bricked(m, f, -2.6, grade(*f.at(-2.6)) + .7, 1.15, 1.9)
    patch(m, court, PLASTER, 3, 54.5, 5, 2.6)
    at = lambda p, y: (p[0], y, p[1])
    n = f.n
    south = [(p[0] + n[0] * .35, p[1] + n[1] * .35) for p in (P[4], P[5])]
    yard_side = [(p[0] + court.n[0] * .35, p[1] + court.n[1] * .35) for p in (P[12], P[13])]
    g = Frame(P[4], P[13])
    wing = [g.at(e * g.length / 2, -.1 if g.n[0] > 0 else .1) for e in (-1, 1)]             # under the canyon wing's eave
    top = (*BACK[:1], 62.3, BACK[1])
    nave = (P[6][0], LINK + .02, P[6][1])
    for pts in ([at(south[0], LINK), at(south[1], LINK), top], [at(south[1], LINK), nave, top],
                [at(wing[1], LINK), at(wing[0], LINK), top], [at(wing[0], LINK), at(south[0], LINK), top],
                [at(yard_side[1], LINK), at(wing[1], LINK), top], [at(yard_side[0], LINK), at(yard_side[1], LINK), top],
                [at(P[8], 61.2), at(yard_side[0], LINK), top]):
        sheet(m, SHEET, pts)


def station(t):
    """The canyon wing cut across: points on its canyon wall and on its inner wall, t = 0 in the south, 1 in the north."""
    a, b = P[2], P[1]
    wall = (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    line = [P[3], P[4], P[13], P[14], P[0]]
    size = [0.0]
    for p, q in zip(line, line[1:]):
        size.append(size[-1] + math.dist(p, q))
    d = t * size[-1]
    k = next(i for i in range(4) if d <= size[i + 1] + 1e-6)
    u = (d - size[k]) / (size[k + 1] - size[k])
    return wall, tuple(line[k][i] + (line[k + 1][i] - line[k][i]) * u for i in (0, 1))


def canyon_wing(m, grade):
    f, end, inner = side(1), side(2), side(3)
    foot = foot_of(grade, P[1], P[2])
    spots = [f.length / 2 - v for v in (1.8, 4.0, *(7.6 + 3.25 * k for k in range(17)))]
    empty = lambda s, y, h: Hole(s, y, 1.0, h, back=DARK, deep=.45)
    f.wall(m, RUBBLE, -f.length / 2, f.length / 2, foot, CANYON, 0,
           [empty(s, y, 1.7) for k, s in enumerate(spots) for y in (55.0, 58.0) if rnd(k, y) > .14])
    for k, s in enumerate(spots):
        for y in (55.0, 58.0):
            if rnd(k, y) <= .14:
                bricked(m, f, s, y, 1.0, 1.7)
            elif m.full:
                f.block(m, PALE, s - .62, s + .62, y - .12, y + .01, -.1, .08)
                f.block(m, DAMP, s - .66, s + .66, y + 1.715, y + 1.88, -.1, .08)
    f.block(m, DAMP, -f.length / 2, f.length / 2 + .02, foot, 52.6, -.2, .3)                 # the foot over the canyon
    for k, (s, q) in enumerate(zip(spots[1:], spots[2:])):  # pale strips of plaster left between the windows (03)
        low, high = 52.62 + 2.4 * rnd(k, 1), 59.95 - 2.6 * rnd(k, 2)
        if rnd(k, 3) > .35:
            bare(m, f, OLD, [(q + .7, low), (s - .7, low + .5), (s - .7, high - .4), ((s + q) / 2, high),
                             (q + .7, high - .7)], STAIN)
    foot2 = foot_of(grade, P[2], P[3])
    end.wall(m, RUBBLE, -end.length / 2, end.length / 2, foot2, CANYON, 0, [Hole(-3.6, 55.6, .5, .4), Hole(-2.9, 55.2, .7, .75,
                                                                                                           .3)])
    bare(m, end, OLD, [(-5.4, 58.4), (-5.0, 56.3), (-2.3, 56.2), (-2.2, 54.6), (1, 54.2), (5.4, 54.9), (5.8, 57.6), (3.4, 58.3),
                       (.8, 57.4), (-1.8, 58.2)], STAIN)
    foot3 = foot_of(grade, P[3], P[4])
    door = Hole(5.2, grade(*inner.at(5.2, .3)) - .1, 1.3, 2.3, .3, back=SASH, deep=.35)
    inner.wall(m, RUBBLE, -inner.length / 2, inner.length / 2, foot3, INNER, 0,
               [door] + [empty(s, 57.4, 1.7) for s in (-7.5, -4, -.5, 3, 6.5)] + [empty(s, 53.2, 1.6) for s in (-7.5, -4, -.5)])
    for a, b, low in ((P[4], P[13], 58.0), (P[14], P[0], 58.0)):
        Frame(a, b).wall(m, RUBBLE, -math.dist(a, b) / 2, math.dist(a, b) / 2, low, INNER)
    court_end(m, grade)
    north = side(0)
    north.wall(m, RUBBLE, -north.length / 2, north.length / 2, foot_of(grade, P[0], P[1]), CANYON, 0,
               [empty(s, 57.4, 1.7) for s in (-2.5, 2.5)])
    for g in (f, end, inner, north, side(13)):
        barrier(m, g, foot_of(grade, g.a, g.b), CANYON)
    canyon_roof(m)


def court_end(m, grade):
    """The end of the court: a tall window closed with brick under a flat arch, a white door below (10)."""
    f = side(13)
    y = grade(*f.at(0, .3))
    f.wall(m, RUBBLE, -f.length / 2, f.length / 2, foot_of(grade, P[13], P[14]), INNER, 0,
           [Hole(.4, y - .1, 1.0, 2.2, .2, back='wood_planks__c3c6c4', deep=.25), Hole(-1.4, y - .1, 1.3, 2.4, .2, back=SASH,
                                                                                       deep=.25)])
    bricked(m, f, .4, 57.0, 1.1, 2.1)
    patch(m, f, PLASTER, 1.6, 55.4, 1.4, 2.6)


def across(t):
    """The canyon wing at t: a function (share of its width, metres on outwards) -> (x, z)."""
    a, b = station(t)
    d = math.dist(a, b)
    return lambda u, more=0.0: tuple(a[k] + (b[k] - a[k]) * (u + more / d) for k in (0, 1))


def rib(t, south, sag=0.0):
    """The roof cut at t, [(x, y, z), ...] from the canyon to the court: one slope in the south, a ridge further on."""
    spot, f = across(t), side(1)
    end = .35 if t == 0 else -.3 if t == 1 else 0          # over the blank ends
    rows = ((0, -.35, CANYON + .02), (.72, 0, CANYON + .02 + .74 * (HIGH - CANYON) + sag), (1, .3, HIGH + .05)) if south else (
        (0, -.35, CANYON + .02), (.72, 0, CREST + sag), (1, .3, INNER - .05))
    return [(p[0] + f.d[0] * end, y, p[1] + f.d[1] * end) for p, y in ((spot(u, more), y) for u, more, y in rows)]


def canyon_roof(m):
    """Old sheet over the ruin. The south end is one slope that rises from the canyon to the church, shut with sheet under
    its high edges (11; open between posts in 03); by the court a ridge and a short slope behind a stone gable (03, 10, 11)."""
    line = [P[3], P[4], P[13], P[14], P[0]]
    size = [math.dist(p, q) for p, q in zip(line, line[1:])]
    change, count = size[0] / sum(size), 16 if m.full else 4
    marks = sorted({k / count for k in range(count + 1) if abs(k / count - change) > .02} | {change})
    sag = lambda t: .07 * math.sin(t * 37) if m.full else 0
    for t0, t1 in zip(marks, marks[1:]):
        south = t1 < change + 1e-6
        p, q = rib(t0, south, sag(t0)), rib(t1, south, sag(t1))
        for (a, b), (c, d) in zip(zip(p, p[1:]), zip(q, q[1:])):
            bent(m, SHEET, a, c, d, b)
    a, b = across(change)(0), across(change)(1)
    g = Frame(a, b)
    h = g.length / 2
    g.shape(m, RUBBLE, [(-h, 58), (h, 58), (h, HIGH + .2), (.334 * 2 * h, 61.75), (.22 * 2 * h, CREST + .2), (-h, CANYON + .2)],
            .2, .4)
    end, inner, north = side(2), side(3), side(0)
    h = end.length / 2
    end.shape(m, SHEET, [(-h, CANYON - .1), (h, CANYON - .1), (h, HIGH - .06), (-h, CANYON + .06)], .03, .2)
    inner.shape(m, SHEET, [(-inner.length / 2, INNER - .1), (inner.length / 2, INNER - .1), (inner.length / 2, HIGH - .06),
                           (-inner.length / 2, HIGH - .06)], .03, .2)
    for g, count, y in ((end, 8, CANYON), (inner, 12, INNER)) if m.full else ():              # posts and the plate on the wall
        rise = (HIGH - CANYON - .1) / g.length if g is end else 0
        g.block(m, TIMBER, -g.length / 2 + .02, g.length / 2 - .02, y, y + .08, -.02, .09)
        for k in range(1, count):
            s = -g.length / 2 + g.length * k / count
            top = CANYON + (s + g.length / 2) * rise if g is end else HIGH - .1
            if top > y + .3:
                g.block(m, TIMBER, s - .05, s + .05, y + .05, top, -.02, .07)
    h = north.length / 2
    north.shape(m, RUBBLE, [(-h, CANYON - .1), (h, CANYON - .1), (-.22 * 2 * h, CREST - .06), (-h, INNER - .1)], .02, .2)


def red_wing(m, grade):
    """From the court to the street; the street end is taller under a hipped roof of its own."""
    p14, p15, p16, p17, p18, p0 = P[14], P[15], P[16], P[17], P[18], P[0]
    south, street = side(15), side(16)
    west = side(14)
    west.wall(m, PLASTER, -west.length / 2, west.length / 2, foot_of(grade, p14, p15), RED, 0,
              [Hole(s, 57.3, 1.0, 1.6, back=GLASS, deep=.3) for s in (-6, 0, 6)])
    patch(m, west, RUBBLE, -3, 54.5, 6, 3)
    patch(m, west, RUBBLE, 4.5, 54.6, 4, 2.2)
    south.wall(m, CEMENT, -south.length / 2, south.length / 2, foot_of(grade, p15, p16), RED)
    south.block(m, CEMENT, -south.length / 2 + .1, south.length / 2 + .1, RED - .45, RED - .1, -.05, .12)
    south.block(m, TILE, .1, .2, 57.3, RED - .1, .02, .12)                                   # a red downpipe (05)
    street.wall(m, CEMENT, -street.length / 2, street.length / 2, foot_of(grade, p16, p17), RED, 0,
                [Hole(s, 57.3, 1.0, 1.5, back=GLASS, deep=.3) for s in (-1.7, 1.7)])
    for g, s in ((west, -6), (west, 0), (west, 6), (street, -1.7), (street, 1.7)):
        sash(m, g, s, 57.3, 1.0, 1.55, .3)
    for g in (side(17), side(18)):
        g.wall(m, RUBBLE, -g.length / 2, g.length / 2, foot_of(grade, g.a, g.b), RED, -.05)
    for g in (west, south, street, side(17), side(18)):
        barrier(m, g, foot_of(grade, g.a, g.b), RED)
    middle = lambda a, b, t: (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)
    a, b = middle(p15, p16, .42), middle(p18, p17, .46)
    hipped(m, TILE, old_roofs.Roof([a, p16, p17, b], [(0, 0), (4, 3.1)], .35), RED)
    # The lower roofs: one ridge along the middle of the wing, bent with it; it ends inside the taller one.
    south_line, north_line = [p14, p15, middle(p15, p16, .44)], [p0, p18, middle(p18, p17, .48)]
    ridge = [middle(p14, p0, .5), middle(p15, p18, .5), middle(middle(p15, p16, .6), middle(p18, p17, .6), .5)]
    a, b = station(1 - math.dist(p14, p0) / 2 / 64.8)
    d = math.dist(a, b)                                    # the ridge runs on under the slope of the canyon wing
    under = (ridge[0][0] + (a[0] - b[0]) / d * 2.4, RED + 1.31, ridge[0][1] + (a[1] - b[1]) / d * 2.4)
    for p, q, o in ((p14, p15, .3), (p0, p18, -.3)):
        x, z = Frame(p, q).at(-math.dist(p, q) / 2, o)
        sheet(m, SHEET, [(x, RED - .12, z), (ridge[0][0], RED + 1.31, ridge[0][1]), under])
    for k, mat in ((0, SHEET), (1, TILE)):
        for line in (south_line, north_line):
            g = Frame(line[k], line[k + 1])
            sign = 1 if line is south_line else -1
            low = [(g.at(s, .3 * sign)) for s in (-g.length / 2, g.length / 2)]
            drop = .04 * (k == 0)
            bent(m, mat, *[(low[0][0], RED - .08 - drop, low[0][1]), (low[1][0], RED - .08 - drop, low[1][1]),
                             (ridge[k + 1][0], RED + 1.35 - drop, ridge[k + 1][1]), (ridge[k][0], RED + 1.35 - drop,
                                                                                     ridge[k][1])])


def shed(m, grade):
    """A stone lean-to on the red wing by the street under grey corrugated sheet (05, 07)."""
    f, deep, long = side(15), 2.8, 6.4
    s1 = f.length / 2 - .05
    s0 = s1 - long
    a, b, c, d = f.at(s0, 0), f.at(s0, deep), f.at(s1, deep), f.at(s1, 0)
    foot = foot_of(grade, a, b, c, d)
    low, high = 57.9, 59.0
    for p, q, y0, y1 in ((a, b, high, low), (c, d, low, high)):
        g = Frame(p, q)
        up = .22 if p == c else 0                          # the wall towards the street stands over the roof
        g.shape(m, RUBBLE, [(-deep / 2, foot), (deep / 2, foot), (deep / 2, y1 + up), (-deep / 2, y0 + up)], 0, .4 if up else 0)
        barrier(m, g, foot, low, half=.2)
    g = Frame(b, c)
    g.wall(m, RUBBLE, -long / 2, long / 2, foot, low, 0, [Hole(.8, grade(*g.at(.8, .3)) - .1, 1.5, 1.9, back=SASH, deep=.25)])
    barrier(m, g, foot, low, half=.2)
    sheet(m, SHEET, [f.p(s0 - .2, low + .02, deep + .3), f.p(s1 - .42, low + .02, deep + .3), f.p(s1 - .42, high + .06, .02),
                     f.p(s0 - .2, high + .06, .02)])
