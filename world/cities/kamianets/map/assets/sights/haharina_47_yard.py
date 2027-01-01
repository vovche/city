"""Before Haharina street 47: whitewashed piers, the iron fence, the green gate and its wicket, grass, three bushes."""
import math

from haharina_47_parts import FOOT, GREEN
from shevchenka_17_kit import floor
from sight_kit import bush, keep_clear, shade

LIME, ASPHALT = 'plaster_worn__d9d8d2', 'floor_stone_plinth__86847f'
LINE = -.3                                                   # the fence stands a little behind the front
TALL, LOW = (-11.85, -8.4, -7.2), (-4.82, -2.55, 25.15, 27.68, 30.2)
SHRUBS = ((-2.8, 1.8), (1.35, 1.6), (3.0, 1.7))              # metres along the front, height (photograph 00)


def yard(m, f, grade, wing, back):
    """`f`: the front wall of the middle; `wing`: width of a wing; `back`: how far behind the front its wall stands."""
    long, end = f.length, f.length + wing
    for s in TALL:
        pier(m, f, s, 1.72, 1.86, .27)
    for s in LOW:
        pier(m, f, s, 1.32, 1.66, .25)
    for a, b in ((-6.93, -5.07), (-4.57, -2.8), (-2.3, -.02), (long + .02, 24.9), (25.4, 27.43), (27.93, 29.95)):
        fence(m, f, a, b)
    leaf(m, f, -11.57, -10.14, (1.77, 1.95))
    leaf(m, f, -10.1, -8.68, (1.95, 1.77))
    leaf(m, f, -8.12, -7.48, (1.66, 1.66), arch=.14)
    f.solid(m, -12.1, -.05, FOOT, 1.9, LINE, .26)
    f.solid(m, long + .05, 30.45, FOOT, 1.7, LINE, .26)
    floor(m, f, grade, ASPHALT, -12.1, 30.4, .08, 2.1, .03, 3)
    floor(m, f, grade, ASPHALT, -11.5, -8.7, -4.0, .06, .035, 3)
    for a, b in ((-6.9, -.1), (long + .1, end)):
        floor(m, f, grade, 'green_lawn', a, b, .1 - back, LINE - .2, .04, 3)
    floor(m, f, grade, 'green_lawn', -7.0, 7.6, 3.9, 4.9, .04, 3)
    for s, high in SHRUBS:
        bush(m, f.at(s, 4.4), high)
    ring = lambda a, b, c, d: [f.at(a, c), f.at(b, c), f.at(b, d), f.at(a, d)]
    keep_clear(m, grade, ring(4.6, 30.0, .1, 5.2))
    keep_clear(m, grade, ring(long, end + 1.2, -27.5, -.1))
    keep_clear(m, grade, ring(-12.0, 0, -8.0, -.1))


def pier(m, f, s, high, top, half):
    """Whitewashed brick: a foot, courses, a cap with four slopes."""
    far = half + .04
    sides = [(s - far, LINE - far), (s + far, LINE - far), (s + far, LINE + far), (s - far, LINE + far)]
    f.block(m, LIME, s - half, s + half, FOOT, high - .02, LINE - half, LINE + half)
    if m.full:
        f.block(m, LIME, s - half - .03, s + half + .03, FOOT, .36, LINE - half - .03, LINE + half + .03)
        for k in range(1, 6):
            y = .36 + (high - .42) * k / 6
            wide = half + .021
            f.block(m, shade(LIME, .8), s - wide, s + wide, y, y + .014, LINE - wide, LINE + wide)
        f.block(m, LIME, s - half - .04, s + half + .04, high - .08, high, LINE - half - .04, LINE + half + .04)
    apex = f.p(s, top, LINE)
    for (a, b), (c, d) in zip(sides, sides[1:] + sides[:1]):
        x, z = (p - q for p, q in zip(f.at((a + c) / 2, (b + d) / 2), f.at(s, LINE)))
        m.face(LIME, [f.p(a, high - .001, b), f.p(c, high - .001, d), apex], (x, .3, z))


def fence(m, f, a, b):
    """Pointed iron bars on a low whitened kerb."""
    f.block(m, LIME, a - .04, b + .04, FOOT, .15, LINE - .14, LINE + .14)
    if not m.full:
        for y in (.24, .92, 1.06):
            f.block(m, GREEN, a, b, y, y + .04, LINE - .02, LINE + .02)
        count, wide = max(2, round((b - a) / .4)), .03
    else:
        for y in (.24, .9, 1.04):
            m.beam(GREEN, f.p(a - .06, y, LINE), f.p(b + .06, y, LINE), .032)
        count, wide = round((b - a) / .13), .018
    for k in range(count):
        s = a + (b - a) * (k + .5) / count
        m.beam(GREEN, f.p(s, .14, LINE), f.p(s, 1.24, LINE), wide)
        if m.full:
            for turn in (0, 1):
                u, v = (.018, 0) if turn else (0, .018)
                tip = [f.p(s - u, 1.24, LINE - v), f.p(s + u, 1.24, LINE + v), f.p(s, 1.32, LINE)]
                for sign in (1, -1):
                    n = f.f.out if turn else (f.f.d[0], 0, f.f.d[1])
                    m.face(GREEN, tip, tuple(sign * q for q in n))


def leaf(m, f, a, b, tops, arch=.05):
    """A leaf of the gate: a steel sheet with a raised panel, above it rings and crossed bars under a bowed rail."""
    sheet = 1.33
    bow = lambda t: tops[0] + (tops[1] - tops[0]) * t * t * (3 - 2 * t) + arch * math.sin(math.pi * t)
    if tops[0] > tops[1]:
        bow = lambda t: tops[1] + (tops[0] - tops[1]) * (1 - t) ** 2 * (1 + 2 * t) + arch * math.sin(math.pi * t)
    f.block(m, GREEN, a, b, .14, sheet, LINE - .02, LINE + .02)
    if not m.full:
        f.block(m, GREEN, a, b, (tops[0] + tops[1]) / 2, sum(tops) / 2 + .05, LINE - .02, LINE + .02)
        for s in (a + .03, (a + b) / 2, b - .03):
            f.block(m, GREEN, s - .02, s + .02, sheet, sum(tops) / 2, LINE - .02, LINE + .02)
        return
    at = lambda s, y: f.p(s, y, LINE)
    wide = b - a
    for s, t in ((a + .025, 0), (b - .025, 1)):
        m.beam(GREEN, at(s, .1), at(s, tops[t]), .05)
    for k in range(10):
        m.beam(GREEN, at(a + wide * k / 10, bow(k / 10)), at(a + wide * (k + 1) / 10, bow((k + 1) / 10)), .035)
    m.beam(GREEN, at(a, sheet + .02), at(b, sheet + .02), .04)
    cells = 2 if wide > 1 else 1
    for k in range(cells):
        lattice(m, at, bow, a, wide, sheet + .03, (k + .06) / cells, (k + .94) / cells)
    if wide > 1:
        panel(m, f, a + .2, b - .2, .45, .98)


def lattice(m, at, bow, a, wide, low, t0, t1):
    """One field over the sheet: upright bars, two diagonals that stop at a ring."""
    c, r = (t0 + t1) / 2, .085
    s0, s1, cs = a + wide * t0, a + wide * t1, a + wide * c
    y0, y1 = bow(t0), bow(t1)
    cy = (low + bow(c)) / 2
    for s, y in ((s0, y0), (s1, y1)):
        m.beam(GREEN, at(s, low), at(s, y), .022)
    for s, y in ((s0, low), (s1, low), (s0, y0), (s1, y1)):
        long = math.dist((s, y), (cs, cy))
        m.beam(GREEN, at(s, y), at(cs + (s - cs) * r / long, cy + (y - cy) * r / long), .018)
    rim = [(cs + r * math.cos(math.pi * k / 6), cy + r * math.sin(math.pi * k / 6)) for k in range(12)]
    for p, q in zip(rim, rim[1:] + rim[:1]):
        m.beam(GREEN, at(*p), at(*q), .02)


def panel(m, f, a, b, y0, y1):
    """The raised line on the sheet: an oblong with notched corners."""
    k = .1
    pts = [(a + k, y0), (b - k, y0), (b - k, y0 + k), (b, y0 + k), (b, y1 - k), (b - k, y1 - k), (b - k, y1),
           (a + k, y1), (a + k, y1 - k), (a, y1 - k), (a, y0 + k), (a + k, y0 + k)]
    for p, q in zip(pts, pts[1:] + pts[:1]):
        m.beam(shade(GREEN, .8), f.p(*p, LINE + .02), f.p(*q, LINE + .02), .03)
