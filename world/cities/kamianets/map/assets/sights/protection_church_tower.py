"""The bell tower and the corner turrets of the church of the Protection.

The tower: a square foot on the attic, two tiers with cut corners, small gables over the four openings, a tent of
cherry-red diamond sheets, a lantern of blue glass, a gilded onion (photographs 01 and 02; in 2013 the openings had
shutters, in 2021 the bells were seen through them)."""
import math

from nevsky_parts import bar, collar, moulding, offset, polar, prism
from protection_church_parts import BLUE, BRIGHT, GILT, RED, TENT, WHITE, crowned, onion, sides
from sight_kit import DOWN, UP, Hole, annulus, circle, lathe, ring
from sky import drawn, knit, sky

HALF, FLAT = 2.15, 1.6
LEDGE = ((7.0, 7.2, .09), (7.2, 7.42, .18))                  # the cornice of the belfry: from, to, how far out


def cut(p, s, half, flat):
    """A square with cut corners round (s, 0)."""
    pts = ((-half, -flat), (-half, flat), (-flat, half), (flat, half), (half, flat), (half, -flat), (flat, -half), (-flat, -half))
    return p.ring(*((s + a, b) for a, b in pts))


def tower(m, p, s, y):
    """y: the eave of the attic; the bells hang 4 m over it."""
    foot = p.ring((s - 2.45, -2.35), (s - 2.45, 2.35), (s + 2.45, 2.35), (s + 2.45, -2.35))
    prism(m, WHITE, foot, y - .6, y + 1.5)
    m.lid(RED, offset(foot, .08), y + 1.55)
    prism(m, RED, offset(foot, .08), y + 1.48, y + 1.55)
    collar(m, RED, foot, offset(foot, .08), y + 1.48, y + 1.48, -1)
    low, up = cut(p, s, HALF + .08, FLAT + .05), cut(p, s, HALF, FLAT)
    prism(m, WHITE, low, y + 1.5, y + 2.95)
    moulding(m, WHITE, low, y + 2.9, y + 3.08, .14)
    moulding(m, WHITE, low, y + 3.08, y + 3.3, .3)
    for f, _, _ in sides(low):
        if f.length > 2 and m.full:
            for a, b in ((-.95, -.5), (-.42, .42), (.5, .95)):
                frame(m, f, a, b, y + 1.98, y + 2.6)
    collar(m, WHITE, offset(up, -.05), offset(low, .3), y + 3.3, y + 3.42, 1)
    for k, side in enumerate(sides(up)):
        (bell_side if k % 2 == 0 else narrow_side)(m, side, y)
    if m.full:
        m.lid('wood_planks__6b5643', offset(up, -.3), y + 3.45)
        m.lid(WHITE, offset(up, -.3), y + 6.9, DOWN)
        bells(m, p, s, y)
    tent(m, p, s, y, offset(up, .15))


def frame(m, f, a, b, y0, y1):
    """A sunk panel shown by its raised rim."""
    for s0, s1, h0, h1 in ((a, b, y0, y0 + .07), (a, b, y1 - .07, y1), (a, a + .07, y0 + .07, y1 - .07),
                           (b - .07, b, y0 + .07, y1 - .07)):
        f.block(m, BRIGHT, s0, s1, h0, h1, -.02, .05)


def bell_side(m, side, y):
    """An opening with a pointed top under a small gable."""
    f, h = side[0], side[0].length / 2
    hole = Hole(0, y + 3.72, 1.7, 2.6, .5, back='open', deep=.3, trim=BRIGHT, pointed=True)
    f.wall(m, WHITE, -h, h, y + 3.3, y + 7.0, 0, [hole])
    f.shape(m, WHITE, [(-h, y + 7.0), (h, y + 7.0), (h, y + 7.25), (1.2, y + 7.25), (0, y + 8.45), (-1.2, y + 7.25),
                       (-h, y + 7.25)], 0)
    if m.full:
        a, b = f.at(h, -.3), f.at(-h, -.3)
        m.panel(WHITE, a, b, y + 3.4, y + 7.0, [Hole(0, y + 3.72, 1.7, 2.6, .5, back='open', deep=.01, pointed=True)])
        for s0, s1 in ((-h, -1.03), (1.03, h)):
            f.block(m, BRIGHT, s0, s1, y + 5.42, y + 5.52, -.02, .06)
        for s0, s1 in ((-.85, -.05), (.05, .85)):
            frame(m, f, s0, s1, y + 3.36, y + 3.52)
        for h0, k in ((.2, .1), (0, .24)):                      # a rail before the bells
            f.block(m, GILT if h0 else 'metal_painted__5a5d60', -.85, .85, y + 4.4 + h0, y + 4.44 + h0, -.2, -.16)
    for y0, y1, o in LEDGE if m.full else LEDGE[1:]:
        for sign in (-1, 1):
            f.block(m, BRIGHT, *sorted((sign * 1.15, sign * (h + (o * .41)))), y + y0, y + y1, -.05, o)
    for sign in (-1, 1):
        m.beam(BRIGHT, f.p(sign * 1.28, y + 7.16, .035), f.p(0, y + 8.46, .035), .23, .3)


def narrow_side(m, side, y):
    """A cut corner with a slim framed panel."""
    f, h = side[0], side[0].length / 2
    f.wall(m, WHITE, -h, h, y + 3.3, y + 7.25)
    for y0, y1, o in LEDGE if m.full else LEDGE[1:]:
        f.block(m, BRIGHT, -h - o * .41, h + o * .41, y + y0, y + y1 - .004, -.05, o - .004)
    if m.full:
        frame(m, f, -.17, .17, y + 3.6, y + 5.3)
        f.block(m, BRIGHT, -h, h, y + 5.42, y + 5.52, -.02, .06)


def bells(m, p, s, y):
    """A great bell and two small ones on a beam."""
    m.beam('wood_raw__5b4838', (*p.at(s, -1.8)[:1], y + 6.0, p.at(s, -1.8)[1]), (*p.at(s, 1.8)[:1], y + 6.0, p.at(s, 1.8)[1]),
           .18)
    for o, r in ((-.95, .3), (0, .48), (.95, .3)):
        c = p.at(s, o)
        top = y + 5.92
        lathe(m, 'metal_painted__6a5630', c, top - r * 2.1, [(r, 0), (r * .8, r * .35), (r * .6, r * 1.3), (r * .45, r * 1.8),
                                                             (.04, r * 2.1)], 12)


def tent(m, p, s, y, eave):
    """Eight slopes; the four wide ones open round the small gables. Then lantern, onion and cross."""
    c, low, high = p.at(s), y + 7.42, y + 15.1
    top = cut(p, s, .36, .15)
    for k, (f, _, _) in enumerate(sides(eave)):
        g, h = sides(top)[k][0], f.length / 2
        back = math.dist(f.c, g.c)
        slope = lambda v: -back * (v - low) / (high - low)
        n = (f.n[0], .3, f.n[1])
        a, b = f.p(-h, low), f.p(h, low)
        d, e = g.p(g.length / 2, high), g.p(-g.length / 2, high)
        if k % 2:
            m.face(TENT, [a, b, d, e], n)
            continue
        apex = y + 8.72
        tip, mid = f.p(0, apex, slope(apex)), g.p(0, high)
        for sign, corner, end in ((-1, a, e), (1, b, d)):
            foot = f.p(sign * 1.4, low)
            m.face(TENT, [corner, foot, tip, mid, end], n)
            m.face(RED, [foot, f.p(0, apex, .05), tip], (f.d[0] * sign, 1, f.d[1] * sign))
            m.face(WHITE, [f.p(sign * 1.4, low - .05), f.p(0, apex - .05, .05), f.p(0, apex - .05, -.36),
                           f.p(sign * 1.4, low - .05, -.36)],
                   (-f.d[0] * sign, -1, -f.d[1] * sign))
            m.face(RED, [foot, f.p(0, apex, .05), f.p(0, apex - .05, .05), f.p(sign * 1.4, low - .05)], f.out)
    if m.full:
        for a, b in zip(eave, top):                             # ridges of folded sheet
            m.beam(RED, (a[0], low, a[1]), (b[0], high, b[1]), .07)
    had = drawn(m)
    ring(m, GILT, c, [(.44, high - .15), (.44, high + .12), (.36, high + .16)], 8, turn=p.az + math.pi / 8, smooth=False)
    ring(m, BLUE, c, [(.33, high + .1), (.33, high + .95)], 8, turn=p.az + math.pi / 8, smooth=False)
    for q in circle(c, .35, 8, p.az + math.pi / 8) if m.full else ():
        m.beam(GILT, (q[0], high + .1, q[1]), (q[0], high + .95, q[1]), sky(m, .07))
    ring(m, GILT, c, [(.36, high + .92), (.52, high + 1.08), (.52, high + 1.16)], 8, turn=p.az + math.pi / 8, smooth=False)
    onion(m, c, high + 1.16, .62, 1.75, p.az, 16)
    crowned(m, p, c, high + 3.15, 2.9)
    knit(m, had, GILT)                      # the rims of the lantern stay with the cross


def scallops(m, c, r, y, count, rise=.28, turn=0.0):
    """A string of small arches round a drum."""
    if not m.full:
        return
    step = 2 * math.pi / count
    for k in range(count):
        spots = [(polar(c, r + .02, turn + (k + i / 6) * step), y + rise * math.sin(math.pi * i / 6) ** .6) for i in range(7)]
        bar(m, BRIGHT, [(x, h, z) for (x, z), h in spots], .08)


def small_dome(m, p, c, y):
    """One of the four corner turrets: a low octagon, a blind drum with scallops, a gilded onion."""
    turn = p.az + math.pi / 8
    ring(m, WHITE, c, [(1.2, y - .5), (1.2, y + .72)], 8, turn=turn, smooth=False)
    collar(m, RED, circle(c, .9, 8, turn), circle(c, 1.28, 8, turn), y + .7, y + .84, 1)
    ring(m, RED, c, [(1.28, y + .64), (1.28, y + .7)], 8, turn=turn, smooth=False)
    n = 20 if m.full else 8
    ring(m, WHITE, c, [(1.0, y + .7), (1.0, y + 2.6), (1.04, y + 2.7), (1.2, y + 3.0), (1.2, y + 3.12)], n)
    annulus(m, WHITE, c, 1.0, 1.2, y + 3.11, n, UP)
    scallops(m, c, 1.0, y + 2.05, 9, turn=p.az)
    onion(m, c, y + 3.12, 1.28, 2.6, p.az, 20)
    crowned(m, p, c, y + 5.93, 2.0)
