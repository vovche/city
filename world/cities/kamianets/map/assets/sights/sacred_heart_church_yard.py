"""The yard of the Sacred Heart church: gate pillars on the road side, their railings, paving, benches, troughs.

Photographs 01 and 03 give the line of the pillars, 3.3 m before the front: white, with grey sheet caps, two high ones
with small kneeling angels at the drive, a forged leaf standing open, a closed wicket, a railing before the grotto.
06: asphalt south of the church, benches and a white bowl on paving. guess: how far the paving goes; the works of 2016
(heaps of gravel, planks) are left out.
"""
import math

from nevsky_parts import bar, collar
from sacred_heart_church_chapel import bowl, kneeling
from sacred_heart_church_grotto import grotto
from sacred_heart_church_letters import house_number
from sacred_heart_church_parts import WHITE, at, east, ring
from sight_kit import Frame, bench, keep_clear, leaves

IRON, CAP = 'metal_painted__26272a', 'roof_tin__6d747b'
PAVING, ASPHALT, TROUGH = 'floor_stone_plinth__9b9a96', 'floor_asphalt_old__77777a', 'stone_plinth__d9d8d2'
LINE = -3.2                                                       # the pillars stand on this line, before the front
PILLARS = ((8.3, .33, 2.0), (12.85, .33, 2.0), (17.35, .33, 2.05), (18.9, .4, 2.5), (22.95, .4, 2.5), (27.4, .33, 2.0))


def yard(m, grade):
    grotto(m, grade)
    for v, half, high in PILLARS:
        pillar(m, v, half, high, grade)
    railing(m, 8.63, 12.52, grade)
    railing(m, 23.35, 27.07, grade)
    y = grade(*at(LINE, 18))
    f = east(LINE, 18.5, 17.68)
    leaf(m, f, y, 1.75)
    m.solid(at(LINE, 18.5), at(LINE, 17.68), .1, y - .5, y + 2)
    g = Frame(at(LINE + 1.85, 18.35), at(LINE + .1, 18.75))
    leaf(m, g, y, 2.0)
    m.solid(g.a, g.b, .1, y - .5, y + 2)
    floors(m, grade)
    if m.full:
        furniture(m, grade)


def pillar(m, v, half, high, grade):
    """A white pillar with a sunk panel on two sides and a cap of sheet."""
    c = at(LINE, v)
    y = grade(*c)
    m.box(WHITE, c, (0.0, 1.0), half, half, y - .9, y + high)
    square = lambda r: ring((LINE - r, v - r), (LINE + r, v - r), (LINE + r, v + r), (LINE - r, v + r))
    m.box(CAP, c, (0.0, 1.0), half + .1, half + .1, y + high, y + high + .09, bottom=True)
    collar(m, CAP, square(.02), square(half + .1), y + high + .09, y + high + .36, 1)
    m.solid(at(LINE, v - half), at(LINE, v + half), half, y - .9, y + high + .4)
    if not m.full:
        return
    w, top, low = half - .1, y + high - .35, y + .45
    for f in (east(LINE - half, v + 1, v - 1), Frame(at(LINE + 1, v + half), at(LINE - 1, v + half))):
        for s in (-w, w):
            f.block(m, WHITE, s - .015, s + .015, low, top - .12, -.02, .02)
        for y0 in (low, top):
            f.block(m, WHITE, -w + (.1 if y0 == top else 0), w - (.1 if y0 == top else 0), y0 - .015, y0 + .015, -.02,
                    .02)
        for k in (-1, 1):
            m.beam(WHITE, f.p(k * w, top - .12), f.p(k * (w - .1), top), .03)
    if high > 2.3:
        f = east(LINE, v + 1, v - 1)
        f.block(m, WHITE, -.16, .16, y + high + .2, y + high + .42, -.16, .16)
        kneeling(m, f, y + high + .42, 'stone_plinth__e2e0da')
    if v == 18.9:
        house_number(m, east(LINE - half, v + 1, v - 1), y + high - .115)


def railing(m, v0, v1, grade):
    """A low white wall and an iron railing with points and a row of rings."""
    f = east(LINE, v1, v0)
    y, h = min(grade(*f.at(s)) for s in (-2, 2)), f.length / 2
    f.block(m, WHITE, -h, h, y - .8, y + .55, -.14, .14)
    m.solid(at(LINE, v0), at(LINE, v1), .14, y - .8, y + 1.7)
    if not m.full:
        return
    for q in (.68, 1.42, 1.58):
        m.beam(IRON, f.p(-h, y + q), f.p(h, y + q), .035)
    n = round(f.length / .14)
    for k in range(1, n):
        s = -h + f.length * k / n
        bar(m, IRON, [f.p(s, y + .55), f.p(s, y + 1.72)], .02)
        m.face(IRON, [f.p(s - .02, y + 1.7), f.p(s + .02, y + 1.7), f.p(s, y + 1.82)], f.out)
        m.face(IRON, [f.p(s - .02, y + 1.7), f.p(s + .02, y + 1.7), f.p(s, y + 1.82)], tuple(-t for t in f.out))
        if k % 2:
            bar(m, IRON, [f.p(s + .055 * math.cos(a), y + 1.5 + .055 * math.sin(a))
                          for a in (math.pi * j / 4 for j in range(9))], .014)


def leaf(m, f, y, high):
    """A forged leaf: a sheet below, uprights and scrolls above, a wavy top."""
    h = f.length / 2
    f.block(m, IRON, -h, h, y + .1, y + .55, -.012, .012)
    if not m.full:
        return
    top = lambda s: y + high - .25 * (1 - abs(s) / h) ** 2
    for s in (-h, h):
        m.beam(IRON, f.p(s, y + .05), f.p(s, y + high + .06), .055)
    n = max(4, round(f.length / .2))
    for k in range(1, n):
        s = -h + f.length * k / n
        bar(m, IRON, [f.p(s, y + .55), f.p(s, top(s))], .022)
    bar(m, IRON, [f.p(-h + f.length * k / 10, top(-h + f.length * k / 10)) for k in range(11)], .035)
    m.beam(IRON, f.p(-h, y + 1.2), f.p(h, y + 1.2), .035)
    count = max(2, round(f.length / .4))
    for k in range(count):
        s = -h + f.length * (k + .5) / count
        for q in (.88, 1.45):
            for sign in (-1, 1):
                curl = [(s + sign * (.09 - .07 * t / 9 * math.cos(t * .8)),
                         y + q + .16 * (1 - t / 10) * math.sin(t * .8 + .6))
                        for t in range(9)]
                bar(m, IRON, [f.p(a, b) for a, b in curl], .018)


def floors(m, grade):
    """Paving before the front and beside the grotto, asphalt in the yard, laid on the ground in small fields."""
    if not m.full:
        return
    sheet(m, PAVING, (-6.4, -.02), (-8.0, 7.9), grade)
    sheet(m, PAVING, (-2.7, 3.8), (7.3, 10.5), grade)
    sheet(m, PAVING, (3.85, 10.5), (7.25, 10.5), grade)
    sheet(m, PAVING, (5.2, 10.5), (10.5, 16.3), grade)
    sheet(m, ASPHALT, (10.52, 32.6), (10.55, 16.3), grade)
    sheet(m, ASPHALT, (5.2, 32.6), (16.32, 28.0), grade)
    sheet(m, ASPHALT, (-3.0, 5.2), (17.7, 28.0), grade)
    keep_clear(m, grade, [at(*p) for p in ((-9, -9), (0, -9), (0, 9), (-9, 9))])
    keep_clear(m, grade, [at(*p) for p in ((-9, 9), (-3, 9), (-3, 28), (-9, 28))])
    keep_clear(m, grade, [at(*p) for p in ((-3, 7), (5, 7), (5, 18), (-3, 18))])


def sheet(m, mat, us, vs, grade, step=2.5):
    rows = [[a + (b - a) * k / n for k in range(n + 1)] for a, b in (us, vs)
            for n in [max(1, math.ceil((b - a) / step))]]
    put = lambda u, v: (at(u, v)[0], grade(*at(u, v)) + .03, at(u, v)[1])
    for a, b in zip(rows[0], rows[0][1:]):
        for c, d in zip(rows[1], rows[1][1:]):
            m.face(mat, [put(a, c), put(b, c), put(b, d)], (0, 1, 0))
            m.face(mat, [put(a, c), put(b, d), put(a, d)], (0, 1, 0))


def furniture(m, grade):
    """Brown benches in rows on the paving, the bowl, troughs with flowers at the wicket."""
    for u, v in ((6.6, 15.2), (6.6, 13.5), (9.2, 13.5), (6.6, 11.8), (9.2, 11.8)):
        bench(m, at(u, v), grade(*at(u, v)) + .03, (1.0, 0.0), 2.0, 'wood_planks__8a5733', 'wood_planks__7a4b2c')
    bench(m, at(8.6, 7.95), grade(*at(8.6, 7.95)) + .03, (1.0, 0.0), 2.0, 'wood_planks__8a5733', 'wood_planks__7a4b2c')
    bowl(m, at(8.6, 15.3), grade)
    for u, v, tint in ((-4.1, 17.3, '9b3a3a'), (-4.1, 15.7, '55703a'), (-4.4, 19.6, '55703a'), (-3.95, 5.6, '9b3a3a'),
                       (-3.95, -5.6, '9b3a3a')):
        c = at(u, v)
        y = grade(*c)
        m.box(TROUGH, c, (0.0, 1.0), .5, .24, y - .1, y + .36)
        m.box(TROUGH, c, (0.0, 1.0), .55, .29, y + .24, y + .38, bottom=True)
        m.box('wood_planks__4c2f22', c, (0.0, 1.0), .44, .19, y + .3, y + .4)
        for s in (-.28, 0, .28):
            leaves(m, (c[0], c[1] + s), y + .39, .15, .2, f'plain__{tint}')
