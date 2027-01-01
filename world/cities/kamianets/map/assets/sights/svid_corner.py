"""The bend of Svidnytskoho Street near number 7: gates and fences, a picket fence with a garden, weeds, two poles.

All of it follows a screenshot of Google Street View of June 2015 that a player sent for reference (not in the repository); places are read from it with the houses of
OpenStreetMap as marks, so they are true to a metre or two. guess: what stands in the beds, the ends of the wires.
The people, the car and its number are left out.
"""
import math
import random

from sight_kit import Sight, leaves
from skoro_fences import CAP, panel, post
from skoro_kit import Face
from svid_white_house import white_house

WHITE_SHEET, GREEN, OLD_GREEN = 'metal_painted__dfe0dc', 'metal_painted__2f7f5f', 'wood_planks__6a9a7c'
PICKET, POLE, WOOD, WIRE = 'wood_planks__a0604a', 'plaster_worn__e3e0d8', 'wood_planks__6b5444', 'metal_painted__3b3c3d'
PICKETS = ((-703.1, -215.2), (-693.5, -206.1), (-687.0, -202.7), (-672.0, -196.0))
LAMP, POST, FAR_POLE = (-703.7, -215.2), (-719.0, -203.6), (-720.0, -225.6)
BEHIND = (-672.5, -197.0), (-690.5, -190.5)          # guess: the poles that the wires over the camera lead to


def boards(m, a, b, grade):
    """Pointed boards on two rails, one post painted white."""
    f = Face(a, b, 0)
    e = f.length / 2
    count = round(f.length / 2.4)
    for k in range(count):
        s0, s1 = (-e + f.length * i / count for i in (k, k + 1))
        y0, y1 = grade(*f.at(s0)), grade(*f.at(s1))
        if not m.full:
            for way in (1, -1):
                m.face(PICKET, [f.p(s0, y0 + .05), f.p(s1, y1 + .05), f.p(s1, y1 + 1.1), f.p(s0, y0 + 1.1)],
                       (f.out[0] * way, 0, f.out[2] * way))
            continue
        for h in (.35, .85):
            m.beam('wood_planks__6e3c2c', f.p(s0, y0 + h, -.05), f.p(s1, y1 + h, -.05), .05, .08)
        n = 14
        for i in range(n):
            s = s0 + (s1 - s0) * (i + .5) / n
            y = y0 + (y1 - y0) * (i + .5) / n
            top = 1.06 + .1 * math.sin(7.3 * (k * n + i)) * math.cos(2.1 * i)
            for way in (1, -1):
                m.face(PICKET, [f.p(s - .055, y + .04, .012 * way), f.p(s + .055, y + .04, .012 * way), f.p(s + .055,
                       y + top - .1, .012 * way),
                                f.p(s, y + top, .012 * way), f.p(s - .055, y + top - .1, .012 * way)], (f.out[0] * way, 0,
                                                                                                        f.out[2] * way))
        m.box('plaster_worn__dcd8cf' if k == 5 else 'wood_planks__7a4633', f.at(s0, -.1), f.d, .05, .05, y0 - .3, y0 + 1.2)
    m.solid(a, b, .26, min(grade(*a), grade(*b)) - .4, max(grade(*a), grade(*b)) + 1.1)


def sheets(m, line, grade, mat, high, brace=CAP):
    for a, b in zip(line, line[1:]):
        f = Face(a, b, 0)
        count = max(1, round(f.length / 2.4))
        for k in range(count):
            s0, s1 = (-f.length / 2 + f.length * i / count for i in (k, k + 1))
            panel(m, f, s0, s1, grade, mat, high)
            post(m, f, s0, grade, brace, high + .05)
        post(m, f, f.length / 2, grade, brace, high + .05)
        ys = [grade(*f.at(s)) for s in (-f.length / 2, 0, f.length / 2)]
        m.solid(a, b, .26, min(ys) - .3, max(ys) + high)


def gates(m, a, b, grade):
    """White double gates with a bowed head between two pillars, and a wicket of the same kind."""
    f = Face(a, b, 0)
    e, y = f.length / 2, max(grade(*a), grade(*b))
    for s0, s1, rise in ((-e, e - 1.6, .28), (e - 1.3, e, .2)):
        mid, half, n = (s0 + s1) / 2, (s1 - s0) / 2 - .12, 8 if m.full else 4
        curve = [(mid + half * (2 * k / n - 1), y + 1.55 + rise * (1 - (2 * k / n - 1) ** 2)) for k in range(n + 1)]
        for o, way in ((.03, 1), (-.03, -1)):
            for p, q in zip(curve, curve[1:]):
                m.face(WHITE_SHEET, [f.p(p[0], y - .2, o), f.p(q[0], y - .2, o), f.p(*q, o), f.p(*p, o)], (f.out[0] * way, 0,
                       f.out[2] * way))
        if m.full:
            for s in (mid - half * .5, mid, mid + half * .5) if half > 1 else (mid,):
                f.block(m, 'metal_painted__9ba09f', s - .02, s + .02, y, y + 1.6, .03, .05)
        for s in (s0, s1):
            m.box('plaster_worn__d6d4cd', f.at(s), f.d, .16, .16, y - .5, y + 1.85)
            m.box(CAP, f.at(s), f.d, .21, .21, y + 1.85, y + 1.95, bottom=True)
    m.solid(a, b, .26, y - .5, y + 1.8)


def pole(m, c, grade, high, mat, lamp=None, arms=1):
    y = grade(*c)
    m.beam(mat, (c[0], y - .5, c[1]), (c[0], y + high, c[1]), .24 if mat == POLE else .2)
    m.round_solid(c, .3, y - .4, y + 3)
    for k in range(arms):
        h = y + high - .35 - .45 * k
        m.beam(WIRE, (c[0] - .28, h, c[1] - .62), (c[0] + .28, h, c[1] + .62), .08)
        if m.full:
            for u in (-1, 0, 1):
                m.box('plain__f0efe8', (c[0] + .24 * u, c[1] + .55 * u), (1, 0), .04, .04, h + .04, h + .16, bottom=True)
    if lamp:
        tip = (c[0] + lamp[0], y + high - .7, c[1] + lamp[1])
        m.beam(WIRE, (c[0], y + high - 1.1, c[1]), tip, .06)
        m.box('metal_painted__d5d8d8', (tip[0], tip[2]), (lamp[0] / math.hypot(*lamp), lamp[1] / math.hypot(*lamp)), .32, .12,
              tip[1] - .08,
              tip[1] + .06, bottom=True)
    return y + high - .3


def wires(m, a, ya, b, yb):
    """Three wires that sag between two poles."""
    if not m.full:
        return
    for u in (-1, 0, 1):
        p, q = ((c[0] + .24 * u, y, c[1] + .55 * u) for c, y in ((a, ya), (b, yb)))
        n = 6
        pts = [tuple(p[k] + (q[k] - p[k]) * i / n - (.55 * (1 - (2 * i / n - 1) ** 2) if k == 1 else 0) for k in (0, 1,
               2)) for i in range(n + 1)]
        for s, t in zip(pts, pts[1:]):
            m.beam(WIRE, s, t, .022)


def green(m, grade):
    """Weeds on the bank to the left, burdock beside the lane, beds and flowers behind the pickets."""
    r = random.Random(7)
    inside = lambda q, ring: sum((a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]
                                 for a, b in zip(ring, ring[1:] + ring[:1])) % 2
    bank = [(-720.0, -202.9), (-713.8, -203.0), (-701.0, -200.6), (-697.5, -199.8), (-688.0, -195.6), (-690.0, -192.5),
            (-705.0, -194.5), (-720.0, -196.0)]
    done = 0
    while done < (120 if m.full else 26):
        c = (r.uniform(-720, -688), r.uniform(-203, -192.5))
        if not inside(c, bank):
            continue
        done += 1
        tall = r.uniform(.25, .5) if c[0] > -702 else r.uniform(.4, .85)
        leaves(m, c, grade(*c) - .05, r.uniform(.4, .8), tall, r.choice(('plain__5f7740', 'plain__748048', 'plain__4f6b38',
               'plain__7b8450')))
    for k in range(34 if m.full else 12):   # the overgrown garden behind the beds
        c = (-703 + (k * 7.7) % 21, -221 + (k * 4.3) % 12)
        if (c[1] + 215.2) * 31.1 - (c[0] + 703.1) * 19.2 < -90:
            leaves(m, c, grade(*c) - .05, r.uniform(.8, 1.4), r.uniform(1.0, 2.1), r.choice(('plain__4c6b34', 'plain__5d7f3d',
                   'plain__47632f')))
    for k in range(40 if m.full else 12):
        f = Face(*PICKETS[k % 3:k % 3 + 2], 0)
        s, o = r.uniform(-.45, .45) * f.length, -r.choice((1.2, 1.4, 3.4, 5.4))
        c = f.at(s, o)
        y = grade(*c)
        leaves(m, c, y - .03, r.uniform(.3, .5), r.uniform(.35, .75), r.choice(('plain__4c6b34', 'plain__5d7f3d',
               'plain__6f8a45')))
        if m.full and o > -2:               # hollyhocks and peonies along the fence
            for j in range(3):
                p = (c[0] + r.uniform(-.3, .3), c[1] + r.uniform(-.3, .3))
                high = r.uniform(.8, 1.5)
                m.beam('plain__5d7f3d', (p[0], y, p[1]), (p[0], y + high, p[1]), .025)
                for h in (high, high - .16, high - .32):
                    m.box(r.choice(('plain__b8397f', 'plain__d9a3c4', 'plain__e9e4ee')), p, (.8, .6), .038, .038, y + h - .035,
                          y + h + .035, bottom=True)


def corner(m, grade):
    white_house(m, grade)
    for a, b in zip(PICKETS, PICKETS[1:]):
        boards(m, a, b, grade)
    sheets(m, [(-703.1, -215.4), (-708.6, -222.3), (-712.2, -225.4)], grade, 'wood_planks__8f877a', 1.2)     # weathered boards
    sheets(m, [(-708.6, -222.3), (-705.4, -225.6)], grade, 'wood_planks__8f877a', 1.2)
    sheets(m, [(-721.8, -192.0), (-722.1, -206.3)], grade, WHITE_SHEET, 1.45, 'plaster_worn__d6d4cd')
    gates(m, (-722.1, -206.4), (-722.3, -211.6), grade)
    sheets(m, [(-722.3, -211.8), (-721.2, -222.8)], grade, OLD_GREEN, 1.25)
    sheets(m, [(-721.2, -222.8), (-721.2, -231.5)], grade, GREEN, 1.4)
    tops = {c: pole(m, c, grade, *rest) for c, *rest in ((POST, 9.9, WOOD), (LAMP, 9.0, POLE, (-1.3, .6), 2),
                                                         (FAR_POLE, 8.2, POLE),
                                                         (BEHIND[0], 9.0, POLE), (BEHIND[1], 9.0, WOOD))}
    for a, b in ((LAMP, POST), (LAMP, FAR_POLE), (LAMP, BEHIND[0]), (POST, BEHIND[1])):
        wires(m, a, tops[a], b, tops[b])
    green(m, grade)


# 800119573 stands on the map where the photograph shows the garden, so it is left out.
SIGHTS = {'svid-corner': Sight('Bend of Svidnytskoho Street', 513932014, corner, replaces=(513932014, 800119573), reach=60.0)}
