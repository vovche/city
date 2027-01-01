"""The timber kiosk on Trinity Square and the open shelter beside it, from t_082.

A guess: the back and the end walls, the depth of both, the exact line of the low concrete wall.
"""
import math

from old_roofs import Roof
from town_kit import DOWN, GLASS, UP, Frame, Hole, circle, ring
from troitska_walls import solids, sweep

TIMBER, OAK, PLANK = 'wood_planks__45271f', 'wood_planks__7a4a33', 'wood_planks__5e3427'
TILE, CREAM, STRIPE = 'roof_metal_tile__5f3230', 'plain__e4dac3', 'plain__75604f'
GILT, PAINTED, PLASTIC = 'plain__c9a24a', 'wood_planks__9a7b52', 'plain__cdb596'
CONCRETE = 'plaster_worn__95938c'


def main_roof(m, f, y):
    """A saddle with slightly leaning ends."""
    eave, ridge = y + 2.62, y + 3.97
    low = [f.p(s, eave, o) for s, o in ((-3.42, .45), (3.42, .45), (3.42, -4.45), (-3.42, -4.45))]
    left, right = f.p(-3.05, ridge, -2), f.p(3.05, ridge, -2)
    for pts, out in (([low[0], low[1], right, left], f.n), ([low[2], low[3], left, right], (-f.n[0], -f.n[1])),
                     ([low[1], low[2], right], f.d), ([low[3], low[0], left], (-f.d[0], -f.d[1]))):
        m.face(TILE, pts, (out[0], 1, out[1]))
    for a, b in zip(low, low[1:] + low[:1]):
        m.panel(TIMBER, (a[0], a[2]), (b[0], b[2]), eave - .16, eave)
    m.face(TIMBER, [(x, eave - .16, z) for x, _, z in low], DOWN)
    m.beam(TILE, f.p(-3.1, ridge + .02, -2), f.p(3.1, ridge + .02, -2), .2, .1)


def gable(m, f, y):
    """The little pediment over the counter with a white edge and carved boards."""
    w, foot, top = 1.52, y + 2.6, y + 3.86
    f.shape(m, TIMBER, [(-w + .1, foot), (w - .1, foot), (0, top - .08)], .46, .1)
    for sign in (-1, 1):
        m.face(TILE, [f.p(sign * w, foot, .7), f.p(0, top, .7), f.p(0, top, -1.86), f.p(sign * w, foot, .46)],
               (f.d[0] * sign, 1, f.d[1] * sign))
        m.face(TIMBER, [f.p(sign * w, foot - .03, o) for o in (.7, .4)] + [f.p(0, top - .03, o) for o in (.4, .7)],
               (-f.d[0] * sign, -1, -f.d[1] * sign))
        m.beam(TIMBER, f.p(sign * (w + .02), foot - .06, .62), f.p(0, top - .06, .62), .16, .1)
        if m.full:
            m.beam(CREAM, f.p(sign * (w - .02), foot - .02, .72), f.p(0, top - .02, .72), .03, .06)
            m.beam(OAK, f.p(sign * .5, foot + .02, .5), f.p(sign * .5, foot + .78, .5), .07)
            m.beam(OAK, f.p(sign * 1.25, foot + .1, .5), f.p(sign * .55, foot + .42, .5), .06)
    f.block(m, OAK, -w, w, foot - .06, foot + .06, .4, .55)
    if m.full:
        m.beam(OAK, f.p(0, foot + .04, .5), f.p(0, top - .15, .5), .08)


def turret(m, f, y):
    """Eight painted panels under a swept hat; a carved sun looks at the street."""
    c, turn = f.at(0, -1.95), math.atan2(f.n[1], f.n[0]) + math.pi / 8
    ring(m, PAINTED, c, [(.62, y + 3.6), (.62, y + 4.72)], 8, turn=turn, smooth=False)
    hat = [(.86, 4.66), (.84, 4.73), (.42, 5.02), (.2, 5.35), (.03, 5.72)]
    ring(m, TILE, c, [(r, y + h) for r, h in hat], 8, turn=turn, smooth=False)
    m.lid(TIMBER, circle(c, .86, 8, turn), y + 4.66, DOWN)
    if not m.full:
        return
    for x, z in circle(c, .63, 8, turn):
        m.beam(OAK, (x, y + 3.8, z), (x, y + 4.68, z), .08)
    corners = circle(c, .62, 8, turn)
    for k, (a, b) in enumerate(zip(corners, corners[1:] + corners[:1])):
        g = Frame(a, b)
        if g.n[0] * f.n[0] + g.n[1] * f.n[1] > .99:
            sun(m, g, y + 4.36)
        else:
            g.block(m, 'plain__8d9a84', -.15, .15, y + 4.08, y + 4.58, -.02, .025)
            g.block(m, 'plain__b5633f' if k % 2 else GILT, -.06, .06, y + 4.24, y + 4.44, .0, .05)


def sun(m, g, y):
    disc = [(.075 * math.cos(math.pi * k / 4), y + .075 * math.sin(math.pi * k / 4)) for k in range(8)]
    g.shape(m, GILT, disc, .07, .08)
    for k in range(14):
        a, r = 2 * math.pi * k / 14, .2 if k % 2 else .16
        m.beam(GILT, g.p(.07 * math.cos(a), y + .07 * math.sin(a), .035), g.p(r * math.cos(a), y + r * math.sin(a), .035), .028)


def counter(m, f, y):
    """Four panes, two narrow lights at the ends, a shelf and crossed boards under it."""
    posts = (-3.0, -2.2, -1.1, 0, 1.1, 2.2, 3.0)
    f.block(m, OAK, -3.12, 3.12, y + .87, y + .95, -.02, .32)
    f.block(m, OAK, -3.05, 3.05, y + 2.12, y + 2.24, -.02, .09)
    for s in posts:
        f.block(m, OAK, s - .05, s + .05, y - .4, y + 2.46, -.03, .07)
    if not m.full:
        return
    f.block(m, OAK, -3.05, 3.05, y - .05, y + .05, -.02, .085)
    for a, b in zip(posts, posts[1:]):
        for v0, v1 in ((.06, .85), (.85, .06)):
            m.beam(OAK, f.p(a + .05, y + v0, .035), f.p(b - .05, y + v1, .035), .05, .07)
        for v in (.97, 2.06):
            f.block(m, PLANK, a + .05, b - .05, y + v, y + v + .06, -.06, .045)
        for s in (a + .05, b - .11):
            f.block(m, PLANK, s, s + .06, y + 1.02, y + 2.07, -.06, .045)


def awning(m, f, y):
    """A striped blind with a scalloped edge."""
    n, w = 22, 1.76
    for k in range(n if m.full else 1):
        a = -w + 2 * w * k / (n if m.full else 1)
        b = a + 2 * w / (n if m.full else 1)
        mat = STRIPE if k % 2 else CREAM
        top, low = (y + 2.44, .1), (y + 2.24, .78)
        quad = [f.p(a, *top), f.p(b, *top), f.p(b, *low), f.p(a, *low)]
        m.face(mat, quad, UP)
        m.face(mat, [(x, v - .02, z) for x, v, z in quad], DOWN)
        c = (a + b) / 2
        f.shape(m, mat, [(a, y + 2.24), (a, y + 2.1), (c, y + 2.03), (b, y + 2.1), (b, y + 2.24)], .78, .015)


def furniture(m, f, grade):
    """Two tables with four plastic chairs each on the pavement."""
    def leg(s, o, y, high):
        f.block(m, PLASTIC, s - .02, s + .02, y - .1, y + high, o - .02, o + .02)
    for c in (-1.25, 1.35) if m.full else ():
        y = grade(*f.at(c, 1.75))
        f.block(m, PLASTIC, c - .4, c + .4, y + .7, y + .74, 1.35, 2.15)
        for s in (-.33, .33):
            for o in (1.42, 2.08):
                leg(c + s, o, y, .7)
        m.solid(f.at(c - .4, 1.75), f.at(c + .4, 1.75), .4, y - .1, y + .74)
        for sign in (-1, 1):
            for o in (1.5, 2.02):
                s = c + sign * .68
                a, b = sorted((s + sign * .2, s + sign * .24))
                f.block(m, PLASTIC, s - .21, s + .21, y + .42, y + .46, o - .21, o + .21)
                f.block(m, PLASTIC, a, b, y + .45, y + .86, o - .2, o + .2)
                for u, v in ((-.18, -.18), (.18, -.18), (-.18, .18), (.18, .18)):
                    leg(s + u, o + v, y, .43)


def shelter(m, f, y):
    """Four pairs of posts under a hipped roof, a rail and a bench along the back."""
    west, east, front, back = -8.1, -3.45, -.35, -3.65
    outline = [f.at(west, front), f.at(east, front), f.at(east, back), f.at(west, back)]
    roof = Roof(outline, [(0, 0), (1, .34)], .28)
    for _, face in roof.faces():
        m.face(TILE, [(x, y + 2.2 + h, z) for x, h, z in face], UP)
    edge, eave = roof.outline(), y + 2.2 - .28 * .34
    for a, b in zip(edge, edge[1:] + edge[:1]):
        m.panel(TIMBER, a, b, eave - .14, eave)
    m.lid(TIMBER, edge, eave - .14, DOWN)
    for k in range(4):
        s = west + .12 + k * (east - west - .24) / 3
        for o in (front - .08, back + .08):
            f.block(m, TIMBER, s - .06, s + .06, y - 1.4, eave - .13, o - .06, o + .06)
            m.solid(f.at(s - .06, o), f.at(s + .06, o), .06, y - 1.4, y + 2.1)
            if m.full:
                for sign in (-1, 1):
                    if west < s + sign * .4 < east:
                        m.beam(TIMBER, f.p(s + sign * .04, eave - .55, o), f.p(s + sign * .4, eave - .16, o), .06)
    o = back + .08
    for v in (.95, .62):
        f.block(m, OAK, west + .12, east - .12, y + v, y + v + .07, o - .03, o + .03)
    for k in range(3 if m.full else 1):
        f.block(m, OAK, west + .2, east - .2, y + .43, y + .47, o + .1 + .14 * k, o + .22 + .14 * k)
    for s in (west + .5, (west + east) / 2, east - .5):
        f.block(m, TIMBER, s - .04, s + .04, y - .4, y + .44, o + .14, o + .46)
    m.solid(f.at(west, o + .2), f.at(east, o + .2), .25, y - .3, y + .95)


def low_wall(m, grade, f):
    """Grey concrete, knee high, from the lantern at the bus stop to the back of the shelter."""
    path = [f.at(-10.2, -2.9), f.at(-9.7, -3.86), f.at(-3.25, -3.86)]
    sweep(m, grade, path, CONCRETE, [(.13, -.9), (.12, .55), (.09, .6), (-.09, .6), (-.12, .55), (-.13, -.9)])
    solids(m, grade, path, .13, -.9, .6)


def kiosk(m, grade):
    f = Frame((83, -188), (89, -188))
    y = max(grade(*f.at(s, .1)) for s in (-3, 0, 3))
    low = min(grade(*f.at(s, o)) for s in (-3, 3) for o in (0, -4)) - .9
    outline = [f.a, f.b, f.at(3, -4), f.at(-3, -4)]
    panes = [Hole(s, y + 1.0, w, 1.1, back=GLASS, deep=.12) for s, w in
             ((-2.59, .6), (-1.65, .92), (-.55, .92), (.55, .92), (1.65, .92), (2.59, .6))]
    door = [Hole(.6, y + .1, .95, 2.05, back=PLANK, deep=.1)]
    for a, b, holes in zip(outline, outline[1:] + outline[:1], (panes, door, [], [])):
        m.panel(TIMBER, a, b, low, y + 2.5, holes)
        m.solid(a, b, .1, low, y + 2.6)
    for s in (-3, 3):
        for o in (0, -4):
            f.block(m, OAK, s - .09, s + .09, low, y + 2.46, o - .09, o + .09)
    main_roof(m, f, y)
    gable(m, f, y)
    turret(m, f, y)
    counter(m, f, y)
    awning(m, f, y)
    furniture(m, f, grade)
    shelter(m, f, y)
    low_wall(m, grade, f)
