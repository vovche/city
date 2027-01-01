"""Turret, gate, iron stair and sacristy of the church of the Dominican nuns, see dominican_nuns.py."""
import math

from sight_kit import Frame, Hole, ball, ring
from dominican_nuns_parts import (DARK, FRONT, GREEN, IRON, LANDING, LEAF, OLD, PALE, PLASTER, RAIL, RED_BAR, RIDGE, ROOF,
                                  RUBBLE, RUST, SHEET, SOUTH, barrier, foot_of, pierced, sheet)
from dominican_nuns_decay import STAIN, bare
from sky import crucifix


def turret(m, c):
    """Eight-sided: a sheet-covered foot, a skirt, an open lantern of eight posts, a small helmet and a cross."""
    y, turn, n = RIDGE, math.pi / 8, 8 if m.full else 6
    ring(m, ROOF, c, [(.82, y - .9), (.76, y + 1.35)], n, turn=turn, smooth=False)
    ring(m, IRON, c, [(.78, y + 1.33), (1.05, y + 1.38), (1.05, y + 1.46), (.6, y + 1.72)], n, turn=turn, smooth=False)
    if m.full:
        for k in range(8):
            a = turn + k * math.pi / 4
            p, d = (c[0] + .5 * math.cos(a), c[1] + .5 * math.sin(a)), (math.cos(a), math.sin(a))
            m.box(ROOF, p, d, .08, .08, y + 1.6, y + 2.85)
        ring(m, ROOF, c, [(.61, y + 2.5), (.62, y + 2.86)], n, turn=turn, smooth=False)
        ring(m, DARK, c, [(.16, y + 1.6), (.16, y + 2.8)], 6)
    else:
        ring(m, ROOF, c, [(.52, y + 1.6), (.52, y + 2.85)], n, turn=turn, smooth=False)
    ring(m, IRON, c, [(.6, y + 2.8), (.86, y + 2.86), (.86, y + 2.94)], n, turn=turn, smooth=False)
    ring(m, ROOF, c, [(.86, y + 2.94), (.66, y + 3.3), (.55, y + 3.75), (.3, y + 4.1), (.1, y + 4.35), (.05, y + 4.55)], n,
         turn=turn, smooth=False)
    ball(m, IRON, (c[0], y + 4.62, c[1]), .13, 8 if m.full else 5)
    d, top = FRONT.d, y + 6.25
    arm = [(c[0] + e * d[0] * .42, top - .55, c[1] + e * d[1] * .42) for e in (-1, 1)]
    crucifix(m, IRON, c, y + 4.6, d, 1.65, [(1.1, .42)], .06)
    for p in (*arm, (c[0], top, c[1])) if m.full else ():
        ball(m, IRON, p, .07, 6)


def gate(m, grade, foot):
    """The thick lower part with the red gate, its ledge, the landing and the stair of rusty sheet (04)."""
    f, g, o = FRONT, max(grade(*FRONT.at(s, .4)) for s in (-1, 0, 1)), .36
    hole = Hole(0, g - .5, 2.3, 57.5 - g + .5, 1.1, back=LEAF, deep=.3, trim=PLASTER)
    pierced(m, f, OLD, -3.9, 3.9, foot, 57.95, o, [hole])
    loop = [(1.15, hole.y), *hole.top(), (-1.15, hole.y)]
    for p, q in zip(loop, loop[1:]) if m.full else ():     # the inner edge of the frame
        out = (p[1] - q[1], q[0] - p[0])
        m.face(PLASTER, [f.p(*p, o), f.p(*q, o), f.p(*q, o + .06), f.p(*p, o + .06)], (f.d[0] * out[0], out[1], f.d[1] * out[0]))
    for a, b in ((f.at(-3.9), f.at(-3.9, o)), (f.at(3.9, o), f.at(3.9))):
        m.panel(OLD, a, b, foot, 57.95)
    f.block(m, PALE, -4.0, 4.0, 57.93, LANDING + .06, -.05, o + .12)
    fan = [(1.15 * math.cos(k * math.pi / 6), 56.4 + 1.1 * math.sin(k * math.pi / 6)) for k in range(7)]
    f.shape(m, GREEN, fan, o - .24 if m.full else o + .06)
    if m.full:
        f.block(m, RED_BAR, -1.14, 1.14, 56.32, 56.44, o - .3, o - .2)
        f.block(m, RED_BAR, -.05, .05, g - .3, 56.32, o - .3, o - .23)
    stair(m, grade)


def stair(m, grade):
    """About 48 degrees, a little steeper than on 04: a walker leaves its foot sideways, before the small house."""
    f, o0, o1 = FRONT, .52, 1.4
    s0, s1 = 1.35, 5.1
    f.block(m, RUST, -2.35, s0, LANDING - .1, LANDING + .04, .2, o1)
    m.deck((o1 - .2) / 2, (*f.at(-2.35, (o1 + .2) / 2), LANDING + .04), (*f.at(s0, (o1 + .2) / 2), LANDING + .04))
    for s in (-2.2, 1.28) if m.full else ():
        m.beam(IRON, f.p(s, LANDING - .1, o1 - .1), f.p(s, 57.0, o_wall(s)), .07)
    low, middle = grade(*f.at(s1, 1.0)), (o0 + o1) / 2
    n = 19 if m.full else 5
    at = lambda k: s0 + (s1 - s0) * k / n
    for k in range(n):                                     # sheet closes the side down to the ground
        top = LANDING + .04 - (LANDING + .04 - low) * (k + 1) / (n + 1)
        f.block(m, RUST, at(k), at(k + 1), low - .8, top, o0, o1 + .003 * (k % 2))
    m.deck((o1 - o0) / 2, (*f.at(s0, middle), LANDING + .04), (*f.at(s1, middle), low))
    for k in range(4):                                     # nobody walks through it from the side
        a, b = s0 + (s1 - s0) * k / 5, s0 + (s1 - s0) * (k + 1) / 5
        m.solid(f.at(a, middle), f.at(b, middle), (o1 - o0) / 2, low - .8, LANDING - (LANDING - low) * (k + 1) / 5 - .35)
    if m.full:
        rail(m, [(-2.3, .5), (-2.3, o1 - .05), (s0, o1 - .05), (s1, o1 - .05)], [LANDING + .04] * 3 + [low])


def o_wall(s):
    return .33 if abs(s) < 3.9 else 0.0


def rail(m, points, heights):
    """Pale iron: posts, two rails and rings with rays between them."""
    f, up = FRONT, .95
    for (a, b), (y0, y1) in zip(zip(points, points[1:]), zip(heights, heights[1:])):
        for h in (.12, up):
            m.beam(RAIL, f.p(a[0], y0 + h, a[1]), f.p(b[0], y1 + h, b[1]), .045)
        count = max(1, round(math.dist(a, b) / 1.0))
        spot = lambda t, h: f.p(a[0] + (b[0] - a[0]) * t, y0 + (y1 - y0) * t + h, a[1] + (b[1] - a[1]) * t)
        for k in range(count + 1):
            m.beam(RAIL, spot(k / count, -.05), spot(k / count, up), .045)
        for k in range(count):
            t, r = (k + .5) / count, .26 / math.dist(a, b)
            loop = [spot(t + r * math.cos(q * math.pi / 5), .42 + .26 * math.sin(q * math.pi / 5)) for q in range(11)]
            for p, q in zip(loop, loop[1:]):
                m.beam(RAIL, p, q, .025)
            for q in (2, 5, 8):
                m.beam(RAIL, loop[q], spot(t + 1.7 * r * math.cos(q * math.pi / 5), .5 + .4 * math.sin(q * math.pi / 5)), .02)


def sacristy(m, grade):
    """The low many-sided body in the first bay and over the foot of the second buttress, plastered,
    under a pale tin cone that leans on the nave (06, 11)."""
    f = SOUTH
    x = lambda v: v - f.length / 2
    line = [(x(.45), 0), (x(.5), 1.5), (x(2.0), 2.75), (x(4.7), 2.75), (x(6.25), 1.5), (x(6.3), 0)]
    pts = [f.at(*p) for p in line]
    foot, eave = foot_of(grade, *pts), 59.45
    for k, (a, b) in enumerate(zip(pts, pts[1:])):
        g = Frame(a, b)
        door = Hole(.1, grade(*g.at(.1, .3)) - .1, .95, 2.1, back='wood_planks__8f9088', deep=.25)
        g.wall(m, PLASTER if k != 1 else OLD, -g.length / 2, g.length / 2, foot, eave, 0, [door] if k == 1 else ())
        h, top = g.length / 2, eave - .02
        for mat, pts in {1: [(RUBBLE, [(.1, top), (.3, 57.3), (h, 57.6), (h, top)])],
                         2: [(RUBBLE, [(-h, top), (-h, foot), (-.2, foot), (-.4, 55.8), (.1, 57.6), (-.3, top)]),
                             (OLD, [(.5, foot), (h, foot), (h, 55.6), (.7, 56.4)])],
                         3: [(OLD, [(-h, top), (-h, 58.3), (-.2, 57.9), (h, 58.8), (h, top)]),
                             (RUBBLE, [(-.3, foot), (h, foot), (h, 54.6), (.2, 53.9)])]}.get(k, ()):
            bare(m, g, mat, pts, STAIN)
        barrier(m, g, foot, eave, half=.25)
    wide = [f.at(x(3.375) + (s - x(3.375)) * 1.12, o * 1.12) for s, o in line]
    tip = f.p(x(3.3), 61.75, -.02)
    for a, b in zip(wide, wide[1:]):
        sheet(m, SHEET, [(a[0], eave - .02, a[1]), (b[0], eave - .02, b[1]), tip], .08)
