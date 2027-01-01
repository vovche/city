"""The terrace round the south-west of the former State bank: stone wall, fence, lawn; lanterns, benches and shrubs before it.

Photographs a-kor-1/00, 02, 03, 05, 06: low wall of big irregular stones with a concrete coping, on it pale posts with
pyramid tops 3.4 m apart, a white groove down their faces; between them iron panels: lattice, a row of rings, points, in every
second panel a round ornament. Its south line stands 4.5 m before the wings (found together with the house).
guess: the western line runs closer to the house in the north than it may do, to stay clear of the mapped walk; the northern
end with its opening; the eastern end behind the shrubs (05, 06 show the fence up to there).
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import Side
from land_bank_parts import IRON
from sight_kit import UP, bench, bush, lathe, ring
from sky import drawn, knit, thread

WALL, COPING, POST, GROOVE = 'stone_rubble__b8ae97', 'stone_plinth__a39e92', 'plaster_worn__aca798', 'plaster_worn__e6e2d6'
LAWN, LAMP, GLOBE = 'green_lawn', 'metal_painted__1f4a45', 'plain__f1ead0'
NORTH, CORNER, STEP, EAST = (-4.0, -29.6), (-7.1, 4.5), (16.6, 4.5), (26.8, 4.5)
LOW, MIDDLE, HIGH = -1.88, -1.75, -1.45                   # top of the wall: west, south, south-east
LINES = ((NORTH, CORNER, LOW, 10), (CORNER, STEP, MIDDLE, 7), (STEP, EAST, HIGH, 3), (EAST, (26.8, .75), HIGH, 1),
         ((-1.5, -29.6), NORTH, LOW, 1))                  # (from, to) seen from outside, height, panels


def post(m, c, d, y):
    """A concrete post with a pyramid on a small cornice and a white groove."""
    half, top = .2, y + 1.1
    m.box(POST, c, d, half, half, y - .05, top)
    m.box(POST, c, d, half + .05, half + .05, top, top + .06, bottom=m.full)
    n, e = (-d[1], d[0]), half + .05
    loop = [(c[0] + (d[0] * u + n[0] * v) * e, top + .06, c[1] + (d[1] * u + n[1] * v) * e) for u, v in
            ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for k, (a, b) in enumerate(zip(loop, loop[1:] + loop[:1])):
        way = ((a[0] + b[0]) / 2 - c[0], .3, (a[2] + b[2]) / 2 - c[1])
        m.face(POST, [a, b, (c[0], top + .22, c[1])], way)
    if m.full:
        for k in (-1, 1):
            f = Side((c[0] - k * d[0], c[1] - k * d[1]), (c[0] + k * d[0], c[1] + k * d[1]))
            quad(m, f, GROOVE, .95, 1.05, y + .2, y + .92, half + .012)


def strap(m, f, a, b, half=.011, o=0.0):
    """A thin flat bar in the plane of the fence between (s, y) a and b, seen from both sides."""
    n = math.dist(a, b)
    u, v = -(b[1] - a[1]) / n * half, (b[0] - a[0]) / n * half
    pts = [f.p(a[0] - u, a[1] - v, o), f.p(b[0] - u, b[1] - v, o), f.p(b[0] + u, b[1] + v, o), f.p(a[0] + u, a[1] + v, o)]
    for sign in (1, -1):
        m.face(IRON, pts, tuple(sign * k for k in f.out))


def hoop(m, f, s, y, r, sides, half=.011, o=0.0, turns=1.0, end=1.0):
    """A ring or a spiral of flat iron."""
    count = round(sides * turns)
    at = lambda k: (s + r * (1 + (end - 1) * k / count) * math.cos(2 * math.pi * k / sides),
                    y + r * (1 + (end - 1) * k / count) * math.sin(2 * math.pi * k / sides))
    for k in range(count):
        strap(m, f, at(k), at(k + 1), half, o)


def panel(m, f, s0, s1, y, ornament):
    """One iron panel: frame, lattice, rings between the two upper bars, points; a round ornament in the middle."""
    base, high, top = y + .1, y + .68, y + .82
    for h in (base, high, top) if m.full else (base, top):
        m.beam(IRON, f.p(s0, h), f.p(s1, h), .03)
    if not m.full:
        return
    for s in (s0 + .02, s1 - .02):
        m.beam(IRON, f.p(s, y), f.p(s, y + .95), .03)
    wide, tall, step = s1 - s0, high - base, .235
    for k in range(int((wide + tall) / step) + 1):
        c = s0 + k * step                                 # a bar up to the left and its mirror image
        a, b = max(c - tall, s0), min(c, s1)
        if b - a > .04:
            strap(m, f, (b, base + c - b), (a, base + c - a), .008)
            strap(m, f, (s0 + s1 - b, base + c - b), (s0 + s1 - a, base + c - a), .008, .012)
    count = round(wide / .36)
    for k in range(count):
        s = s0 + wide * (k + .5) / count
        hoop(m, f, s, (high + top) / 2, .062, 6)
        strap(m, f, (s, top), (s, top + .13), .008)
    if ornament:
        s, c = (s0 + s1) / 2, (base + high) / 2
        hoop(m, f, s, c, .29, 14, .016, .02)
        strap(m, f, (s, base), (s, high), .014, .025)
        for k in (-1, 1):
            for j in (-1, 1):
                hoop(m, f, s + k * .12, c + j * .13, .1, 7, .012, .022, 1.2, .4)


def fence(m, ground):
    """The wall with its coping, posts and panels."""
    for n, (a, b, y, panels) in enumerate(LINES):
        f = Side(a, b)
        low = min(ground(*f.at(f.length * k / 8, o)) for k in range(9) for o in (-.3, .3)) - .7
        m.box(WALL, f.at(f.length / 2), f.d, f.length / 2 + .19, .19, min(low, y - .6), y - .07)
        m.box(COPING, f.at(f.length / 2), f.d, f.length / 2 + .26, .26, y - .075 - .002 * n, y - .002 * n, bottom=m.full)
        m.solid(a, b, .22, min(low, y - .6), y + 1.0)
        for k in range(panels + 1):
            s = f.length * k / panels
            if k < panels:                                # the next line, or the house, begins at its end
                post(m, f.at(s), f.d, y)
            if k < panels:
                panel(m, f, s + .22, s + f.length / panels - .22, y, k % 2 == 1)


def lawn(m):
    """Grass of the terrace, level with the foot of the house, a little lower at the fence."""
    rows = [((-3.8, -29.4), (-.05, -29.4), LOW - .03, -1.7), ((-6.88, 4.3), (-.05, 4.3), LOW - .03, MIDDLE - .03)]
    (a, b, ya, yb), (c, d, yc, yd) = rows
    pts = [(a[0], ya, a[1]), (b[0], yb, b[1]), (.6, yb, b[1]), (.6, -1.7, -.3), (d[0], yd, d[1]), (c[0], yc, c[1])]
    m.face(LAWN, [pts[0], pts[1], (-.05, -1.7, -.3), pts[5]], UP)
    m.face(LAWN, [pts[5], (-.05, -1.7, -.3), pts[4]], UP)
    m.face(LAWN, [(-.05, yb, -24.2), (.6, yb, -24.2), (.6, -1.7, -19.9), (-.05, -1.7, -19.9)], UP)
    low, high, rise = MIDDLE - .03, HIGH - .03, STEP[0] + 5
    m.face(LAWN, [(-.05, low, 4.3), (STEP[0], low, 4.3), (STEP[0], -1.7, -.1), (-.05, -1.7, -.1)], UP)
    m.face(LAWN, [(STEP[0], low, 4.3), (rise, high, 4.3), (STEP[0], -1.7, -.1)], UP)       # it rises to the higher wall
    m.face(LAWN, [(rise, high, 4.3), (rise, high, -.1), (STEP[0], -1.7, -.1)], UP)
    m.face(LAWN, [(rise, high, 4.3), (26.6, high, 4.3), (26.6, high, -.1), (rise, high, -.1)], UP)
    m.deck(1.7, (-2.0, -29.4, -1.8), (-2.4, -9.6, -1.8))
    m.deck(.5, (-3.9, -8.9, -1.85), (-5.2, -8.2, -1.88), (-5.6, -2.6, -1.88))        # between the stairs and the fence
    m.deck(1.5, (-5.0, -2.7, -1.85), (-5.2, 2.4, -1.85))
    m.deck(2.0, (-6.6, 2.4, -1.85), (16.6, 2.4, -1.74))
    m.deck(2.0, (16.6, 2.4, -1.74), (21.6, 2.4, -1.47), (26.5, 2.4, -1.47))
    m.box(COPING, (-.75, -29.75), (1, 0), .62, .2, -2.6, -1.95)      # the step in the opening at the northern end


def lantern(m, c, y, turn):
    """A park lamp of four white balls: one on the post, three on arms round it."""
    had = drawn(m)
    lathe(m, LAMP, c, y, [(.17, -.3), (.17, .12), (.11, .3), (.1, .7), (.055, .85), (.045, 2.5), (.07, 2.55), (.03, 2.8)], 8)
    heads = [(c, y + 2.8)]
    for k in range(3):
        a = turn + 2 * math.pi * k / 3
        p = c[0] + .36 * math.cos(a), c[1] + .36 * math.sin(a)
        if m.full:
            m.beam(LAMP, (c[0], y + 2.4, c[1]), (p[0], y + 2.45, p[1]), .035)
            thread(m, GLOBE, [(c[0], y + 2.4, c[1]), (p[0], y + 2.45, p[1])])
        heads.append((p, y + 2.45))
    for p, h in heads:
        ring(m, GLOBE, p, [(.05, h), (.13, h + .06), (.16, h + .16), (.13, h + .26), (.01, h + .32)], 8 if m.full else 5)
    if m.full:
        knit(m, had, LAMP, GLOBE)
    m.round_solid(c, .15, y - .3, y + 2.6)


def before(m, ground):
    """Lanterns and benches along the walk, lanterns at the edge of the lawn, shrubs before the middle part."""
    for x, z in ((-10.7, -4.5), (-8.3, -13.0), (-11.0, 15.2), (.9, 20.3), (12.5, 12.2)):
        lantern(m, (x, z), ground(x, z), .3 * x)
    for x, z in ((-9.9, -8.5), (-7.4, -16.5), (-5.2, -23.0)):
        bench(m, (x, z), ground(x, z) + .02, (-.09, .996), 1.9)
    for x, z, h in ((13.6, 7.3, 3.8), (18.6, 7.4, 3.0), (20.3, 7.0, 3.4), (16.6, 7.9, 1.4), (30.2, 3.6, 3.2), (31.6, 5.0, 3.8),
                    (32.2, 2.6, 3.0), (30.4, 6.6, 1.5)):
        bush(m, (x, z), h)


def yard(m, ground):
    fence(m, ground)
    lawn(m)
    before(m, ground)
