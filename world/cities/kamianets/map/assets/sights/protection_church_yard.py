"""The yard of the church of the Protection: stairs of the porches, gate, path and fences.

Photograph 01: white gate posts with pointed caps and forged leaves, a low wall with chain link on green posts;
photograph 00: the green forged fence, one straight run with two rows of half-rounds, curls and slanting rods. On the
map its line would cross the footway 1041745167, so here it runs along the inner side of that footway.
guess: how far both fences run and where they meet; the hill side in the north stays open.
"""
import math

from nevsky_parts import arc, bar
from protection_church_parts import BRIGHT, FLOOR, GREY, IRON
from sight_kit import Frame, bench, flight, leaves, ring, vase

GREEN, CONCRETE, PATH = 'metal_painted__4f7a66', 'plaster_worn__a9a59b', 'floor_stone_plinth__94918a'
GATE, LEFT, RIGHT = -14.5, -3.05, 1.05                      # where the gate stands, the middles of its posts
LINK = ((GATE, RIGHT + .3), (GATE, 6.4), (-7.2, 11.0), (9.6, 11.2))      # chain link right of the gate
FORGED = ((9.6, 11.2), (18.0, 11.2), (37.4, 9.4), (37.4, 1.4))


def front_stairs(m, p, y, grade):
    """Steps up to the porch between two blocks with vases."""
    ground = grade(*p.at(-5.6))
    count = max(3, round((y + .3 - ground) / .16))
    end = -3.4 - count * .31
    flight(m, FLOOR, p.at(end), p.at(-3.4), 1.75, ground, y + .3, grade=grade)
    f = Frame(p.at(0, -1), p.at(0, 1))
    for s in (-2.2, 2.2):
        f.block(m, GREY, s - .42, s + .42, ground - .8, y + .4, 3.42, -end - .1)
        m.solid(f.at(s, 3.4), f.at(s, -end - .1), .42, ground - .8, y + .8)
        c = f.at(s, -end - .55)
        vase(m, c, y + .39, .62, BRIGHT)
        if m.full:
            leaves(m, c, y + .84, .19, .2, 'plain__9c3f3c')
    if m.full:
        bench(m, p.at(-1.1, 4.5), grade(*p.at(-1.1, 4.5)), p.n, 2.4, back=False)


def side_step(m, f, y, grade):
    """The side porch lies almost level with the yard: one broad step."""
    ground = min(grade(*f.at(s, 3.3)) for s in (-2, 2))
    f.block(m, FLOOR, -2.2, 2.2, ground - .8, y - .03, 3.02, 3.4)


def yard(m, p, y, grade):
    path(m, p, grade)
    gate(m, p, grade)
    wall_fence(m, p, LINK, grade)
    wall_fence(m, p, ((GATE, -9.0), (GATE, LEFT - .3)), grade)
    for a, b in zip(FORGED, FORGED[1:]):
        forged(m, Frame(p.at(*a), p.at(*b)), grade)


def path(m, p, grade):
    """Paving from the gate to the steps, on the ground."""
    if not m.full:
        return
    ss = [GATE + .1 + k * (8.7 / 5) for k in range(6)]
    width = lambda s: [(-2.7, .7), (-1.9, 1.9)][s > -10]
    put = lambda s, o: (*p.at(s, o)[:1], grade(*p.at(s, o)) + .04, p.at(s, o)[1])
    for a, b in zip(ss, ss[1:]):
        for k in range(2):
            t = lambda s, j: width(s)[0] + (width(s)[1] - width(s)[0]) * j / 2
            pts = [put(a, t(a, k)), put(b, t(b, k)), put(b, t(b, k + 1)), put(a, t(a, k + 1))]
            m.face(PATH, pts[:3], (0, 1, 0))
            m.face(PATH, [pts[0], pts[2], pts[3]], (0, 1, 0))


def gate(m, p, grade):
    """Two square posts under pointed caps, the forged leaves stand open into the yard."""
    for o, sign in ((LEFT, 1), (RIGHT, -1)):
        c = p.at(GATE, o)
        y = grade(*c)
        m.box(GREY, c, p.n, .3, .3, y - .9, y + .45)
        m.box(BRIGHT, c, p.n, .27, .27, y + .45, y + 2.0)
        m.box(BRIGHT, c, p.n, .34, .34, y + 2.0, y + 2.12, bottom=True)
        ring(m, BRIGHT, c, [(.48, y + 2.12), (.02, y + 2.42)], 4, turn=p.az + math.pi / 4, smooth=False)
        m.solid(p.at(GATE - .3, o), p.at(GATE + .3, o), .3, y - 1, y + 2.4)
        if m.full:
            leaf(m, Frame(p.at(GATE + .3, o + sign * .3), p.at(GATE + 2.1, o + sign * .55)), y)


def leaf(m, f, y):
    h = f.length / 2
    top = lambda s: y + 1.75 + .45 * math.sin((s + h) / f.length * math.pi / 2)
    spots = [-h + f.length * k / 9 for k in range(10)]
    for s in spots:
        m.beam(IRON, f.p(s, y + .1), f.p(s, top(s) + (.08 if 0 < s < h else 0)), .035)
    bar(m, IRON, [f.p(s, top(s)) for s in spots], .05)
    for v in (.15, .75):
        m.beam(IRON, f.p(-h, y + v), f.p(h, y + v), .045)
    for s in spots[1::2]:
        bar(m, IRON, [f.p(s + .15 * math.cos(a), y + 1.2 + .22 * math.sin(a)) for a in (math.pi * k / 4 for k in range(9))], .03)


def bays(f, grade, step):
    """(left, right, ground left, ground right) of the bays of a fence."""
    n = max(1, round(f.length / step))
    at = [-f.length / 2 + f.length * k / n for k in range(n + 1)]
    return [(a, b, grade(*f.at(a)), grade(*f.at(b))) for a, b in zip(at, at[1:])]


def slab(m, mat, f, bay, low, high, half):
    """A length of low wall whose top follows the ground."""
    a, b, ya, yb = bay
    for o in (-half, half):
        m.face(mat, [f.p(a, ya + low, o), f.p(b, yb + low, o), f.p(b, yb + high, o), f.p(a, ya + high, o)],
               tuple(v * o for v in f.out))
    m.face(mat, [f.p(a, ya + high, -half), f.p(b, yb + high, -half), f.p(b, yb + high, half), f.p(a, ya + high, half)], (0, 1, 0))
    for s, y, k in ((a, ya, -1), (b, yb, 1)):
        m.face(mat, [f.p(s, y + low, -half), f.p(s, y + low, half), f.p(s, y + high, half), f.p(s, y + high, -half)],
               (f.d[0] * k, 0, f.d[1] * k))


def wire(m, mat, a, b, width):
    """A flat strip seen from both sides."""
    dy = (0, width / 2, 0) if abs(b[1] - a[1]) < math.hypot(b[0] - a[0], b[2] - a[2]) * 1.6 else None
    if dy is None:
        d = math.hypot(b[0] - a[0], b[2] - a[2])
        m.beam(mat, a, b, width) if d < .01 else bar(m, mat, [a, b], width, (0, 2))
        return
    pts = [(a[0], a[1] - dy[1], a[2]), (b[0], b[1] - dy[1], b[2]), (b[0], b[1] + dy[1], b[2]), (a[0], a[1] + dy[1], a[2])]
    n = (b[2] - a[2], 0, a[0] - b[0])
    m.face(mat, pts, n)
    m.face(mat, pts, tuple(-v for v in n))


def wall_fence(m, p, points, grade):
    """A low concrete wall, green posts and chain link between them."""
    for a, b in zip(points, points[1:]):
        f = Frame(p.at(*a), p.at(*b))
        for bay in bays(f, grade, 2.4 if m.full else 7):
            s0, s1, y0, y1 = bay
            slab(m, CONCRETE, f, bay, -.7, .4, .14)
            f.block(m, GREEN, s0 - .05, s0 + .05, y0 + .3, y0 + 1.55, -.05, .05)
            m.solid(f.at(s0), f.at(s1), .15, min(y0, y1) - .6, max(y0, y1) + 1.5)
            if not m.full:
                continue
            for v in (.5, 1.42):
                wire(m, GREEN, f.p(s0, y0 + v), f.p(s1, y1 + v), .035)
            n = round((s1 - s0) / .3)
            for k in range(-2, n):
                for up in (1, -1):
                    lo, hi = (0, 1) if up > 0 else (1, 0)
                    t0, t1 = max(k, 0) / n, min(k + 3, n) / n
                    v = lambda t: .5 + .92 * abs(lo - (t * n - k) / 3)
                    wire(m, 'metal_painted__7f8a84', f.p(s0 + (s1 - s0) * t0, y0 + (y1 - y0) * t0 + v(t0)),
                         f.p(s0 + (s1 - s0) * t1, y0 + (y1 - y0) * t1 + v(t1)), .012)


def forged(m, f, grade):
    """The green forged fence of photograph 00 on a low kerb: thin uprights, half-rounds under the rail and again low down."""
    for bay in bays(f, grade, 2.4 if m.full else 7):
        s0, s1, y0, y1 = bay
        slab(m, CONCRETE, f, bay, -.7, .2, .13)
        m.solid(f.at(s0), f.at(s1), .15, min(y0, y1) - .6, max(y0, y1) + 1.4)
        put = lambda s, v: f.p(s, y0 + (y1 - y0) * (s - s0) / (s1 - s0) + v)
        for v, w in ((1.32, .05), (.3, .04)):
            bar(m, GREEN, [put(s0, v), put(s1, v)], w)
        for s in (s0, s1) if s1 > f.length / 2 - .01 or not m.full else (s0,):
            bar(m, GREEN, [put(s, .15), put(s, 1.3)], .035)
        w = (s1 - s0) / 12
        for k in range(1, 12, 2) if m.full else ():
            lattice(m, put, s0 + k * w, w)
            if k > 1:
                bar(m, GREEN, [put(s0 + (k - 1) * w, .15), put(s0 + (k - 1) * w, 1.3)], .028)
        for k in range(4) if m.full else ():                    # small caps on the rail
            s, y = s0 + (k + .5) * (s1 - s0) / 4, put(s0 + (k + .5) * (s1 - s0) / 4, 1.34)[1]
            f.block(m, GREEN, s - .05, s + .05, y - .01, y + .045, -.018, .018)


def lattice(m, put, s, w):
    """The figure round one upright, `w` metres to its neighbours: curls on a collar, slanting rods, two rows of arches."""
    rod = lambda points, width: bar(m, GREEN, [put(s + a, v) for a, v in points], width, (1, 3))
    bar(m, GREEN, [put(s, .15), put(s, 1.3)], .028)
    for v in (1.15, .8):
        bar(m, GREEN, [put(s, v - .02), put(s, v + .02)], .05, (1, 3))
    for k in (-1, 1):
        rod([(k * w / 2 + a, v) for a, v in arc(w / 2, 1.19, .11, 4)], .026)
        rod([(k * w / 2 + a, v) for a, v in arc(w / 2, .82, .09, 3)], .022)
        rod([(k * w, 1.1), (k * .016, .82)], .02)
        rod([(k * .016, .78), (k * w, .32)], .02)
        rod([(k * a, 1.15 + v) for a, v in ((.02, 0), (.045, -.05), (.08, -.05), (.088, -.012), (.06, .004), (.055, -.02))], .018)
        rod([(k * a, .8 + v) for a, v in ((.02, 0), (.04, -.045), (.07, -.045), (.075, -.01), (.052, -.005))], .018)
