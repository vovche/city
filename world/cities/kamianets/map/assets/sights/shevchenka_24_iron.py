"""The iron stair and ladder and the plastered porch in the yard of the school at Shevchenka street 24.

From photograph s8/03 (25 May 2015), measured with the camera fitted to it. A black fire stair of 28 treads falls along
the wall from a landing at 5.15 m before the door of the upper storey, 4.4 m eastwards; it has a rail on its open side.
A thin ladder leans in the notch from the ground to over the gutter. The porch: a floor .85 m over the foot of the
street front, solid parapets, seven steps between two sloping cheeks and two wider ones below, a bent green sheet
over the door. guess: the western end of the porch, which the picture cuts off.
Walls to bump into stand only at the foot of the stair and the ladder.
"""
from sight_kit import DOWN, UP, shade

from shevchenka_24_court import CREAM

IRON, RUST, GREEN = 'metal_painted__25262a', 'metal_painted__5c6654', 'plain__3f9f7c'
CONCRETE, DARK = 'stone_plinth__9a958c', 'plaster_worn__6f6e6c'
LANDING, HIGH, FOOT = (10.6, 12.5), 5.15, 6.2               # along the wall, over the zero, where the stair ends
NEAR, OUT = .36, 1.08                                       # the two strings of the stair, metres before the wall
FLOOR, DEEP = .85, 1.78                                     # the porch: height and depth of its landing
ENDS, CHEEKS, THICK = (16.65, 22.5), (19.65, 21.9), .22
TOPS, SLOPE_END = 1.52, 3.6
TREAD = .3
POST, SUNK = .45, .27                                       # the end post; how deep the panel beside it lies


def fire_stair(m, w, grade):
    ground = grade(*w.at(FOOT, .6)) - w.y
    a, b = LANDING
    bar = lambda p, q, wide=.035: m.beam(IRON, w.p(*p), w.p(*q), wide)
    w.block(m, IRON, a, b, HIGH - .06, HIGH, .03, OUT + .05)
    slope = (HIGH - ground) / (a - FOOT)
    at = lambda s, o, up=0.0: (s, HIGH - (a - s) * slope + up, o)
    for o in (NEAR, OUT):
        strip(m, w, at(FOOT - .05, o), at(a, o), .2)
    if not m.full:
        for s0, s1 in ((FOOT + .3, FOOT + 1.6), (FOOT + 1.8, a - .3)):
            for turn, d in ((UP, 0), (DOWN, -.03)):
                m.face(IRON, [w.p(*at(s, o, d)) for s, o in ((s0, NEAR), (s0, OUT), (s1, OUT), (s1, NEAR))], turn)
    else:
        treads(m, w, at, a, bar)
    for up in (.5, 1.0) if m.full else (1.0,):
        bar(at(FOOT, OUT, up), at(a, OUT, up), .03)
        bar((a, HIGH + up, OUT), (b, HIGH + up, OUT), .03)
        bar((b, HIGH + up, OUT), (b, HIGH + up, .02), .03)
    for k in range(4 if m.full else 2):
        s = FOOT + .05 + (a - FOOT - .05) * k / (4 if m.full else 2)
        bar(at(s, OUT), at(s, OUT, 1.0), .03)
    for s, o in ((a, OUT), ((a + b) / 2, OUT), (b, OUT), (b, .06)):
        bar((s, HIGH, o), (s, HIGH + 1.0, o), .035)
    w.solid(m, FOOT - .1, FOOT + 1.5, ground - .5, ground + 2.0, (NEAR + OUT) / 2, .5)


def strip(m, w, p, q, high):
    """A flat iron string: a thin board on edge from p to q."""
    for sign in (-1, 1):
        o = .012 * sign
        corners = (p, -high / 2), (q, -high / 2), (q, high / 2), (p, high / 2)
        pts = [w.p(s, y + k, out + o) for (s, y, out), k in corners]
        n = w.f.out
        m.face(IRON, pts, (n[0] * sign, 0, n[2] * sign))
    for k, out in ((high / 2, UP), (-high / 2, DOWN)):
        m.face(IRON, [w.p(p[0], p[1] + k, p[2] - .012), w.p(p[0], p[1] + k, p[2] + .012),
                      w.p(q[0], q[1] + k, q[2] + .012), w.p(q[0], q[1] + k, q[2] - .012)], out)


def treads(m, w, at, top, bar):
    count = 28
    for k in range(1, count):
        s, y, _ = at(FOOT + (top - FOOT) * k / count, 0)
        for turn in (UP, DOWN):
            d = .0 if turn is UP else -.02
            m.face(IRON, [w.p(s - .1, y + d, NEAR), w.p(s - .1, y + d, OUT), w.p(s + .1, y + d, OUT),
                          w.p(s + .1, y + d, NEAR)], turn)
        w.quad(m, IRON, s - .1, s + .1, y - .02, y, OUT - .015)
        d = w.f.d
        m.face(IRON, [w.p(s - .1, y - .02, NEAR), w.p(s - .1, y - .02, OUT), w.p(s - .1, y, OUT), w.p(s - .1, y, NEAR)],
               (-d[0], 0, -d[1]))


def ladder(m, w, grade):
    """The ladder leans against the gutter; it is wider at its foot."""
    if not m.full:
        return
    low = grade(*w.at(4.4, 1.4)) - w.y
    at = lambda t, side: (4.42 - .2 * t + side * (.36 - .1 * t), low - .1 + (11.95 - low) * t, 1.45 - .75 * t)
    for side in (-1, 1):
        m.beam(RUST, w.p(*at(0, side)), w.p(*at(1, side)), .045)
    for k in range(1, 30):
        m.beam(RUST, w.p(*at(k / 30, -1)), w.p(*at(k / 30, 1)), .025)
    w.solid(m, 4.0, 4.85, low - .5, low + 2, 1.3, .27)


def fin(m, w, mat, s0, s1, outline):
    """A wall across the long one, `outline` in (metres out, height), convex."""
    d = w.f.d
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [w.p(s, y, o) for o, y in outline], (d[0] * sign, 0, d[1] * sign))
    c = [sum(p[k] for p in outline) / len(outline) for k in (0, 1)]
    n = w.f.out
    for (o0, y0), (o1, y1) in zip(outline, outline[1:] + outline[:1]):
        u, v = y1 - y0, o0 - o1
        if u * ((o0 + o1) / 2 - c[0]) + v * ((y0 + y1) / 2 - c[1]) < 0:
            u, v = -u, -v
        m.face(mat, [w.p(s0, y0, o0), w.p(s1, y0, o0), w.p(s1, y1, o1), w.p(s0, y1, o1)], (n[0] * u, v, n[2] * u))


def porch(m, w, grade):
    """Its landing, its parapets, the steps and the green sheet over the door."""
    ground = min(grade(*w.at(s, o)) for s in ENDS for o in (.3, 4.4)) - w.y
    low, (e0, e1), (c0, c1) = ground - .5, ENDS, CHEEKS
    w.block(m, CONCRETE, e0 + .05, e1 - .05, low, FLOOR, 0, DEEP - .02)
    for a, b in ((e0, c0 + THICK), (c1 - THICK, e1)):       # the parapets along the front
        w.block(m, CREAM, a, b, low, TOPS, DEEP - THICK, DEEP)
        w.block(m, CREAM, a - .03, b + .03, TOPS, TOPS + .05, DEEP - THICK - .04, DEEP + .04)
        w.solid(m, a, b, low, TOPS + .3, DEEP - THICK / 2, .13)
    w.block(m, CREAM, e0 - .02, e0 + POST, low, TOPS, DEEP - .01, DEEP + SUNK)
    w.block(m, CREAM, e0 - .05, e0 + POST + .03, TOPS + .01, TOPS + .06, DEEP + .02, DEEP + SUNK + .04)
    w.block(m, CREAM, e0 + POST, c0, .66, .78, DEEP - .01, DEEP + SUNK + .02)
    for a in (e0, e1 - THICK):
        w.block(m, CREAM, a, a + THICK, low, TOPS, 0, DEEP - THICK)
        w.solid(m, a + .03, a + THICK - .03, low, TOPS + .3, (DEEP - THICK) / 2, (DEEP - THICK) / 2)
    w.block(m, DARK, c1, e1 + .02, low, ground + .45, DEEP - .3, DEEP + .02)
    for s, grey in (c0, .15), (c1 - THICK, .45):
        cheek(m, w, s, low, ground + grey)
    stairs(m, w, ground, low)
    awning(m, w)
    middle = DEEP / 2 - .1
    m.deck(.6, (*w.at(e0 + THICK, middle), w.y + FLOOR), (*w.at(e1 - THICK, middle), w.y + FLOOR))


def cheek(m, w, s, low, grey):
    """A sloping cheek beside the steps with a foot painted grey up to `grey` and a cap."""
    top = lambda o: 1.36 + (o - DEEP) * (.14 - 1.36) / (SLOPE_END - .28 - DEEP)
    line = [(DEEP, top(DEEP)), (SLOPE_END - .28, .14), (SLOPE_END, .14)]
    fin(m, w, CREAM, s, s + THICK, [(DEEP - .01, low), *line, (SLOPE_END, low)])
    fin(m, w, DARK, s - .02, s + THICK + .02, [(DEEP + .02, low), (DEEP + .02, grey), (SLOPE_END + .02, grey),
                                               (SLOPE_END + .02, low)])
    if m.full:
        for p, q in zip(line, line[1:]):
            far = q[0] + .03 * (q[0] == SLOPE_END)
            fin(m, w, CREAM, s - .03, s + THICK + .03, [p, q, (far, q[1] + .05), (p[0], p[1] + .05)])
    m.solid(w.at(s + THICK / 2, DEEP), w.at(s + THICK / 2, SLOPE_END), .13, w.y + low, w.y + 1.2)


def stairs(m, w, ground, low):
    """Seven steps between the cheeks, two wider ones before them."""
    a, b, count = CHEEKS[0] + THICK, CHEEKS[1] - THICK, 9
    rise, far = (FLOOR - ground) / count, DEEP + TREAD * (count - 1)
    for k in range(count - 1):
        s0, s1 = (a - .55, b + THICK) if k < 2 else (a, b)
        o1 = far - TREAD * k
        w.block(m, shade(CONCRETE, (1, .94)[k % 2]), s0, s1, low, ground + rise * (k + 1), o1 - TREAD - .02, o1)
    c = (a + b) / 2
    m.deck((b - a) / 2 - .05, (*w.at(c, far + .1), w.y + ground), (*w.at(c, DEEP - .1), w.y + FLOOR))


def awning(m, w):
    """A sheet bent over a quarter of a circle on three thin ribs."""
    s0, s1, bend = 19.55, 22.2, [(.05, 4.28), (.5, 4.24), (.9, 4.05), (1.25, 3.74)]
    for (o0, y0), (o1, y1) in zip(bend, bend[1:]):
        for turn, d in ((1, .012), (-1, 0)):
            m.face(GREEN, [w.p(s0, y0 + d, o0), w.p(s1, y0 + d, o0), w.p(s1, y1 + d, o1), w.p(s0, y1 + d, o1)],
                   (0, turn, 0))
    for s in (s0 + .04, (s0 + s1) / 2, s1 - .04) if m.full else ():
        for (o0, y0), (o1, y1) in zip(bend, bend[1:]):
            m.beam(IRON, w.p(s, y0 - .025, o0), w.p(s, y1 - .025, o1), .03)
        m.beam(IRON, w.p(s, 3.72, .02), w.p(s, 3.72, 1.25), .03)
    if m.full:
        m.beam(IRON, w.p(s0, 3.72, 1.24), w.p(s1, 3.72, 1.24), .03)
