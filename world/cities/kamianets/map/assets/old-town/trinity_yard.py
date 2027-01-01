"""The precinct of Trinity church: the street wall, the bed of thujas, the railing, the gate and the shrine.

Photographs show two steps on the square: a stone wall as high as a table, a planted bed 1.7 m wide and
behind it a thin railing between stone posts. West of the church one low wall carries the posts. The real
yard is level and as high as the bed; here the map ground stays as it is, so the flight in the street wall
climbs to a landing between the posts and three steps lead from it down to the yard (a guess).
"""
import math

from town_kit import IRON, PALE, Frame, ball, ring
from trinity_mosaic import BLOOM, CAP, LEAF, STONE, triptych

BED, THUJA, SILVER = 'plain__56643f', 'plain__35522c', 'plain__7f8c74'
BOARD, BEAM = 'wood_planks__493229', 'wood_planks__301e19'
FENCE = [(12.05, -144.4), (9.6, -158), (17.4, -163.4), (23.8, -166.8), (36.5, -166.6),
         (45.4, -162.6), (52.8, -156), (56.8, -148.7), (56.1, -131.3)]
DEEP = 1.7
STAIR, MOSAIC = 3, 6


def inner_line():
    """The street line moved into the yard by the width of the bed."""
    sides = [Frame(b, a) for a, b in zip(FENCE, FENCE[1:])]
    line = [sides[0].at(sides[0].length / 2, -DEEP)]
    for f, g in zip(sides, sides[1:]):
        k = -DEEP / (1 + f.n[0] * g.n[0] + f.n[1] * g.n[1])
        line.append((f.a[0] + k * (f.n[0] + g.n[0]), f.a[1] + k * (f.n[1] + g.n[1])))
    return line + [sides[-1].at(-sides[-1].length / 2, -DEEP)]


def wheel(m, f, s, y, r, o=.0):
    """Forged wheel with a cross that widens to its ends."""
    rim = [(s + r * math.cos(math.pi * k / 7), y + r * math.sin(math.pi * k / 7)) for k in range(15)]
    for a, b in zip(rim, rim[1:]):
        m.beam(IRON, f.p(*a, o), f.p(*b, o), .024)
    for k in range(4):
        c, d = round(math.cos(math.pi * k / 2)), round(math.sin(math.pi * k / 2))
        arm = [(.03, -.12), (.72, -.32), (.72, .32), (.03, .12)]
        f.shape(m, IRON, [(s + r * (u * c - v * d), y + r * (u * d + v * c)) for u, v in arm], o + .012, .024)


def railing(m, f, y, height=.72, rise=.3, foot=.09):
    """Thin bars with spear tips; the top rail climbs to a wheel in the middle."""
    if not m.full:
        return
    h = f.length / 2
    top = lambda s: y + height + rise * max(0, 1 - abs(s) / h) ** 1.4
    for t in (foot, foot + .13):
        m.beam(IRON, f.p(-h, y + t), f.p(h, y + t), .022)
    knots = [h * k / 4 for k in range(-4, 5)]
    for s, t in zip(knots, knots[1:]):
        m.beam(IRON, f.p(s, top(s)), f.p(t, top(t)), .026)
    n = round(f.length / .16)
    for k in range(n):
        s = f.length * ((k + .5) / n - .5)
        m.beam(IRON, f.p(s, y - .02), f.p(s, top(s) + .1), .016)
    if f.length > 1.7:
        wheel(m, f, 0, top(0) - .29, .24, .025)


def post(m, f, s, y, top, half=.21, lamp=True):
    """Square stone post with a stepped slab and a small forged finial."""
    f.block(m, STONE, s - half, s + half, y - 1.2, top, -half, half)
    f.block(m, CAP, s - half - .06, s + half + .06, top - .02, top + .08, -half - .06, half + .06)
    if m.full:
        f.block(m, CAP, s - half + .03, s + half - .03, top + .07, top + .13, -half + .03, half - .03)
        if lamp:
            ring(m, IRON, f.at(s), [(.05, top + .12), (.025, top + .17), (.05, top + .22), (.05, top + .3), (.01, top + .37)], 6)
    m.solid(f.at(s - half), f.at(s + half), half, y - 1, top)


def thuja(m, c, y, height):
    tiers = [(.2, 0), (.36, .1), (.42, .3), (.38, .55), (.27, .78), (.12, .94), (.01, 1)]
    if not m.full:
        tiers = [tiers[k] for k in (0, 2, 4, 6)]
    k = .75 + height / 9
    ring(m, THUJA, c, [(r * k, y + t * height) for r, t in tiers], 10 if m.full else 5, turn=height)


def lerp(a, b, t):
    return a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t


def planted_bay(m, grade, street, yard, last, seed):
    """One level piece of the two walls and the bed; `street`, `yard` run left to right seen from outside."""
    f, g = Frame(*street), Frame(*yard)
    h, k = f.length / 2, g.length / 2
    y = (grade(*f.a) + grade(*f.b)) / 2
    f.block(m, STONE, -h, h, y - 1.3, y + 1.03, -.34, 0)
    f.block(m, CAP, -h, h, y + 1.02, y + 1.1, -.37, .05)
    f.block(m, STONE, -h - .19, -h + .19, y - 1.3, y + 1.05, -.3, .06)
    f.block(m, CAP, -h - .22, -h + .22, y + 1.04, y + 1.13, -.4, .1)
    m.solid(f.at(-h, -.17), f.at(h, -.17), .17, y - 1, y + 1.1)
    m.lid(BED, [f.at(-h, -.2), f.at(h, -.2), yard[1], yard[0]], y + .96)
    g.block(m, STONE, -k, k, y - 1.3, y + 1.28, -.15, .15)
    g.block(m, CAP, -k, k, y + 1.27, y + 1.34, -.19, .19)
    m.solid(yard[0], yard[1], .15, y - 1, y + 2.1)
    for s in (-k, k) if last else (-k,):
        post(m, g, s, y, y + 2.24)
    railing(m, g, y + 1.34)
    thuja(m, g.at(-k * .42, .62), y + .9, 1.75 + .16 * math.sin(seed * 2.3))
    if not m.full:
        return
    thuja(m, g.at(k * .5, .5), y + .9, .85 + .2 * math.sin(seed * 1.7))
    for j in range(7):
        s = h * (-.88 + .29 * j)
        o, r = -.62 - .12 * math.sin(4 * j + seed), .15 + .05 * math.sin(3 * j + seed)
        ball(m, SILVER if j % 3 else LEAF, f.p(s, y + .99, o), r, 6)
        if j % 2:
            ball(m, BLOOM if seed % 2 else 'plain__a8302c', f.p(s, y + 1.17, -.75), .05, 5)


def planted(m, grade, i, street, yard, t0, t1):
    n = max(1, round(math.dist(*street) * (t1 - t0) / 3.1))
    cuts = [t0 + (t1 - t0) * k / n for k in range(n + 1)]
    for k, (t, u) in enumerate(zip(cuts, cuts[1:])):
        cut = (lerp(*street, t), lerp(*street, u)), (lerp(*yard, t), lerp(*yard, u))
        planted_bay(m, grade, *cut, k == n - 1 and t1 < 1, i * 5 + k)


def single(m, grade, f, s0, s1, last=True):
    """West of the church: posts on one low wall."""
    n = max(1, round((s1 - s0) / 2.3))
    step = (s1 - s0) / n
    for k in range(n + 1):
        s = s0 + k * step
        if k == n and not last:
            break
        post(m, f, s, grade(*f.at(s)), grade(*f.at(s)) + 1.72, .23)
        if k == n:
            break
        g = Frame(f.at(s), f.at(s + step))
        y = (grade(*g.a) + grade(*g.b)) / 2 + .85
        g.block(m, STONE, -step / 2, step / 2, y - 2.2, y, -.17, .17)
        g.block(m, CAP, -step / 2, step / 2, y - .01, y + .07, -.21, .21)
        m.solid(g.a, g.b, .17, y - 2, y + .75)
        railing(m, Frame(g.at(-step / 2 + .2), g.at(step / 2 - .2)), y + .07, .5, .14)


def leaf(m, f, y, turn, tall=1.72, arch=.62):
    """A gate leaf: a plate with a lattice below, bars and half of the arch above; `turn` is the hinge side."""
    h = f.length / 2
    f.block(m, 'metal_painted__232427', -h, h, y + .07, y + .98, -.02, .02)
    if not m.full:
        return
    top = lambda s: y + tall + arch * math.sin(math.pi / 2 * min(1, (s * turn + h) / f.length)) ** 1.5
    for s in (-h, h):
        m.beam(IRON, f.p(s, y + .03), f.p(s, top(s) + (.08 if s * turn < 0 else .25)), .055)
    for t in (.05, .98, 1.12):
        m.beam(IRON, f.p(-h, y + t), f.p(h, y + t), .045)
    for k in range(-1, 4):
        a, b = -h + k * h / 2, -h + (k + 1.8) * h / 2
        for s, e in ((a, b), (-a, -b)):
            lo, hi = sorted((s, e))
            u, w = max(lo, -h), min(hi, h)
            rise = lambda v: y + .08 + .88 * abs(v - s) / (hi - lo)
            m.beam(IRON, f.p(u, rise(u), .03), f.p(w, rise(w), .03), .018)
    n = round(f.length / .15)
    for k in range(1, n):
        s = -h + f.length * k / n
        m.beam(IRON, f.p(s, y + .98), f.p(s, top(s) + .12), .02)
    for k in range(6):
        s, t = -h + f.length * k / 6, -h + f.length * (k + 1) / 6
        m.beam(IRON, f.p(s, top(s)), f.p(t, top(t)), .035)


def gate(m, grade, f, middle):
    """Two open leaves between heavy posts, an open wicket to their left."""
    y = grade(*f.at(middle)) + .04
    for s in (-1.75, 1.75):
        post(m, f, middle + s, y, y + 2.5, .4, False)
        f.block(m, CAP, middle + s - .3, middle + s + .3, y + 2.57, y + 2.72, -.3, .3)
        hinge = f.at(middle + s * .771, -.1)
        end = (hinge[0] - f.n[0] * 1.3 + f.d[0] * s * .08, hinge[1] - f.n[1] * 1.3 + f.d[1] * s * .08)
        side = Frame(hinge, end)
        leaf(m, side, y, 1)
        if s < 0 and m.full:
            wheel(m, side, .42, y + 1.72, .36, .04)
    left = middle - 3.3
    hinge, end = f.at(left + .3, -.12), f.at(left + .36, -.98)
    leaf(m, Frame(hinge, end), grade(*hinge) + .04, 1, 1.3, .24)
    return left, middle + 2.15


def stair(m, grade, f):
    """Seven steps between sloping walls to a landing as high as the bed, three more down to the yard behind."""
    y, w, rise, tread, back = grade(*f.c), 1.05, .155, .33, -3.1
    points = [(*f.at(0, .8), grade(*f.at(0, .8)))]
    for k in range(7):
        o, top = .42 - tread * k, y + rise * (k + 1)
        f.block(m, CAP, -w, w, y - .9, top, o - tread - .02 if k < 6 else back, o)
        points += [(*f.at(0, o - .02), top), (*f.at(0, o - tread + .06 if k < 6 else back + .02), top)]
    ground = grade(*f.at(0, back - 1.2))
    for k in range(1, 3):
        o, high = back - tread * (k - 1), top + (ground - top) * k / 3
        f.block(m, CAP, -w, w, y - .9, high, o - tread, o + .02)
        points += [(*f.at(0, o - .02), high), (*f.at(0, o - tread + .02), high)]
    m.deck(w - .05, *points, (*f.at(0, back - 1.2), ground))
    for s in (-w - .17, w + .17):
        side = Frame(f.at(s, back), f.at(s, -.1))
        h, bend = side.length / 2, side.length / 2 - DEEP + .1
        side.shape(m, STONE, [(-h, y - 1), (h, y - 1), (h, y + 1.12), (bend, y + 1.88), (-h, y + 1.88)], .16, .32)
        m.beam(CAP, side.p(bend - .02, y + 1.93), side.p(h + .06, y + 1.15), .4, .09)
        m.beam(CAP, side.p(-h - .05, y + 1.925), side.p(bend + .02, y + 1.925), .4, .09)
        m.solid(side.a, side.b, .16, y - 1, y + 1.9)
        post(m, f, s, y, y + 1.3, .24, False)


def shrine(m, c, d, y):
    """The crucifix under a boarded roof on a stone pier."""
    f = Frame((c[0] - d[0], c[1] - d[1]), (c[0] + d[0], c[1] + d[1]))
    f.block(m, STONE, -.3, .3, y - 1, y + 1.2, -.3, .3)
    f.block(m, CAP, -.36, .36, y + 1.19, y + 1.28, -.36, .36)
    m.solid(f.at(-.3), f.at(.3), .3, y - 1, y + 2.6)
    f.shape(m, BOARD, [(-.32, y + 1.27), (.32, y + 1.27), (.62, y + 2.05), (0, y + 2.75), (-.62, y + 2.05)], -.12, .06)
    for s in (-1, 1):
        m.beam(BEAM, f.p(s * .86, y + 1.93, .06), f.p(-s * .03, y + 2.84, .06), .66, .07)
        m.beam(BEAM, f.p(s * .32, y + 1.27, -.08), f.p(s * .62, y + 2.05, -.08), .12)
    m.beam(BEAM, f.p(0, y + 1.27, -.05), f.p(0, y + 2.6, -.05), .1)
    m.beam(BEAM, f.p(-.48, y + 2.12, -.05), f.p(.48, y + 2.12, -.05), .09)
    if m.full:
        m.beam(PALE, f.p(0, y + 1.42, .05), f.p(0, y + 1.8, .07), .09)
        m.beam(PALE, f.p(0, y + 1.78, .06), f.p(0, y + 2.08, .05), .15, .1)
        for s in (-1, 1):
            m.beam(PALE, f.p(s * .04, y + 2.03, .05), f.p(s * .4, y + 2.16, .03), .055)
        ball(m, PALE, f.p(.02, y + 2.17, .08), .075, 7)


def precinct(m, grade):
    """Everything round the church, from the gate to the seminary."""
    line = inner_line()
    for i, (a, b) in enumerate(zip(FENCE, FENCE[1:])):
        f = Frame(b, a)
        h = f.length / 2
        if i == 0:
            left, right = gate(m, grade, f, 3.0)
            single(m, grade, f, -h, left)
            single(m, grade, f, right + .22, h - .23)
        elif i == 1:
            single(m, grade, f, -h, h, False)
        else:
            street, yard = (b, a), (line[i + 1], line[i])
            gap = {STAIR: 1.22, MOSAIC: 2.33}.get(i)
            if gap:
                planted(m, grade, i, street, yard, 0, .5 - gap / f.length)
                planted(m, grade, i, street, yard, .5 + gap / f.length, 1)
            else:
                planted(m, grade, i, street, yard, 0, 1)
        if i == STAIR:
            stair(m, grade, f)
        if i == MOSAIC:
            triptych(m, f, min(grade(*f.at(s, .2)) for s in (-2, 0, 2)))
    for p, q in ((FENCE[2], line[2]), (FENCE[-1], line[-1])):
        y = grade(*p)
        end = Frame(q, p)
        end.block(m, STONE, -end.length / 2, end.length / 2, y - 1.2, y + 1.36, -.16, .16)
        if p == FENCE[2]:
            post(m, end, -end.length / 2, y, y + 2.24)
