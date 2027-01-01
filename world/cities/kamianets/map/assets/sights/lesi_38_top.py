"""What stands on the eaves of Lesi Ukrainky 38: the tin hip roof, both attics, a round dormer, the canopy of the side door."""
import math

from lesi_38_parts import (BLUE, FRAME, GLASS, GREY, IRON, ORNAMENT, TIN, WHITE, coil, disc, leaf, sheet)
from sight_kit import DOWN, UP, shade

DEPTH, OVER, EAVES, PITCH = 17.39, .55, 4.98, .29
RIDGE = (9.0, 11.2)                                         # 7.66 m high: photographs 00 and 05


def main_roof(m, f):
    """Four slopes with a short ridge, as photograph 05 shows its top behind the southern attic."""
    y = EAVES + PITCH * (DEPTH / 2 + OVER)
    x0, x1, z0, z1 = -OVER, f.length + OVER, OVER, -DEPTH - OVER
    ring = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]
    a, b = f.p(RIDGE[0], y, -DEPTH / 2), f.p(RIDGE[1], y, -DEPTH / 2)
    p = [f.p(x, EAVES, z) for x, z in ring]
    for face in ([p[0], p[1], b, a], [p[1], p[2], b], [p[2], p[3], a, b], [p[3], p[0], a]):
        m.face(TIN, face, UP)
    for i in range(4):
        q, r = p[i], p[(i + 1) % 4]
        c = f.p(f.length / 2, 0, -DEPTH / 2)
        m.face(shade(TIN, .8), [q, r, (r[0], r[1] - .05, r[2]), (q[0], q[1] - .05, q[2])],
               ((q[0] + r[0]) / 2 - c[0], 0, (q[2] + r[2]) / 2 - c[2]))
    m.lid(shade(TIN, .7), [f.at(*q) for q in ring], f.y + EAVES - .05, DOWN)
    if m.full:                                              # tin caps on ridge and hips
        for q, r in ((a, b), (p[0], a), (p[3], a), (p[1], b), (p[2], b)):
            m.beam(shade(TIN, .9), q, r, .07)


def slab(m, f, mat, s0, s1, o, panels, step=0.0, back=-.32):
    """A stretch of attic: a grey foot, a body with sunk panels, a cap in two steps."""
    top = 5.74
    f.block(m, GREY, s0 - step, s1 + step, 4.94, 5.17, back, o + .05)
    holes = [f.hole(a, b, 5.26, 5.6, back=ORNAMENT, deep=.035) for a, b in panels]
    f.block(m, mat, s0, s1, 5.17, top, back, o - .06)
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + 5.17, f.y + top, shift(holes, (s0 + s1) / 2))
    for s, u, v in ((s0, -.06, 0), (s1, 0, -.06)):
        m.panel(mat, f.at(s, o + u), f.at(s, o + v), f.y + 5.17, f.y + top)
    f.block(m, WHITE, s0 - step - .02, s1 + step + .02, top, 5.83, back - .02, o + .06)
    f.block(m, GREY, s0 - step - .06, s1 + step + .06, 5.83, 5.92, back - .06, o + .13)
    f.block(m, TIN, s0 - step - .08, s1 + step + .08, 5.92, 5.94, back - .08, o + .15)


def shift(holes, middle):
    for h in holes:
        h.s -= middle
    return holes


def scrolls(m, f, s, o, wide):
    """The dense leafy scrollwork that fills the end panels."""
    if not m.full:
        return
    k, h, o = wide / 1.07, 5.43, o - .026
    disc(m, f, WHITE, s, h + .01, .05, o + .04, .04)
    for q in (-1, 1):
        coil(m, f, WHITE, s + q * .19 * k, h - .02, .105 * k, (90, -430), q, o, .035, .034, 11)
        coil(m, f, WHITE, s + q * .39 * k, h + .035, .085 * k, (-100, 340), q, o, .035, .03, 9)
        for u, v, a, long in ((.07, .1, 65, .14), (.07, -.1, -55, .14), (.17, .115, 10, .15), (.29, .1, -40, .13),
                              (.3, -.09, 20, .16), (.21, -.135, -8, .14), (.36, -.115, -15, .15), (.47, -.08, 40, .15),
                              (.49, .1, 60, .1), (.1, 0, 20, .1), (.46, -.13, -10, .11)):
            leaf(m, f, ORNAMENT, s + q * u * k, h + v, a if q > 0 else 180 - a, long, .058, o, .035)


def attics(m, f):
    slab(m, f, BLUE, 0, 1.43, .14, ((.18, 1.25),))
    slab(m, f, BLUE, 1.43, 5.17, .09, ((1.55, 2.24), (2.56, 4.02), (4.32, 5.02)))
    slab(m, f, BLUE, 5.17, 6.6, .14, ((5.35, 6.42),))
    scrolls(m, f, 5.885, .14, 1.07)
    end = f.length
    for s0, s1 in ((-.014, .01), (end - .07, end - .046)):  # white ends with a small panel
        f.block(m, WHITE, s0, s1, 5.18, 5.73, -.31, .13)
        if m.full:
            f.block(m, ORNAMENT, s0 - .008, s1 + .008, 5.27, 5.63, -.22, .03)
    for a, b in ((12.85, 14.1), (end - 1.36, end - .06)):
        slab(m, f, BLUE, a, b, .14, ((a + .17, b - .17),))
        scrolls(m, f, (a + b) / 2, .14, b - a - .34)
    slab(m, f, BLUE, 14.1, end - 1.36, .06, ())
    hood(m, f, 16.3)


def hood(m, f, c):
    """The raised middle: a pedestal, two short piers, an arch under half a barrel of tin."""
    half, spring, rise = 1.52, 6.74, .93
    f.block(m, WHITE, c - half - .08, c + half + .08, 5.93, 6.12, -.72, .16)
    f.block(m, BLUE, c - half + .1, c + half - .1, 6.12, 6.62, -.62, .02)
    for k in (-1, 1):
        a, b = sorted((c + k * half, c + k * (half - .42)))
        f.block(m, WHITE, a, b, 6.12, 6.56, -.66, .08)
        f.block(m, WHITE, a - .05, b + .05, 6.56, 6.62, -.7, .13)
    f.block(m, WHITE, c - half - .1, c + half + .1, 6.62, spring, -.74, .18)
    n = 14 if m.full else 6
    cos, sin = (lambda k: math.cos(math.pi * k / n)), (lambda k: math.sin(math.pi * k / n))
    arc = lambda grow: [(c + (half + grow) * cos(k), spring + (rise + grow) * sin(k)) for k in range(n + 1)]
    f.shape(m, BLUE, arc(-.02), .05)
    m.face(BLUE, [f.p(s, y, -.69) for s, y in arc(-.02)], tuple(-v for v in f.f.out))
    rim, inner = arc(.05), arc(-.16)
    for k in range(n):
        out = (f.f.d[0] * cos(k + .5), sin(k + .5), f.f.d[1] * cos(k + .5))
        (s0, y0), (s1, y1), (u0, v0), (u1, v1) = rim[k], rim[k + 1], inner[k], inner[k + 1]
        m.face(TIN, [f.p(s0, y0, .22), f.p(s1, y1, .22), f.p(s1, y1, -.76), f.p(s0, y0, -.76)], out)
        for o, sign in ((.22, 1), (-.76, -1)):
            m.face(WHITE, [f.p(s0, y0, o), f.p(s1, y1, o), f.p(u1, v1, o), f.p(u0, v0, o)], tuple(sign * v for v in f.f.out))
        for o0, o1 in ((.22, .04), (-.76, -.7)):
            m.face(WHITE, [f.p(u0, v0, o0), f.p(u1, v1, o0), f.p(u1, v1, o1), f.p(u0, v0, o1)], tuple(-v for v in out))
    if m.full:
        disc(m, f, ORNAMENT, c, spring + .36, .2, .1, .06, 12)
        for k in (-1, 1):
            for u, v, a, long in ((.42, .3, -20, .42), (.75, .17, -30, .4), (.5, .5, 20, .3), (1.05, .1, 0, .25)):
                leaf(m, f, ORNAMENT, c + k * u, spring + v, k * a, long, .12, .05, .05)


def dormer(m, f):
    """The half-round louvred window on the northern slope, red-brown; its tin runs out into the roof behind."""
    s, z, wide = 15.9, -10.0, .72
    slope = PITCH * (DEPTH / 2 + OVER) / (f.length + OVER - RIDGE[1])
    tail = f.p(s - 3.4, EAVES + slope * (f.length + OVER - s + 3.4) - .02, z)
    low = EAVES + slope * (f.length + OVER - s) - .02
    n = 10 if m.full else 5
    at = lambda k, r, o: (s + o, low + r * 1.55 * math.sin(math.pi * k / n), z - r * math.cos(math.pi * k / n))
    p = lambda q: f.p(q[0], q[1], q[2])
    across, along = f.f.out, (f.f.d[0], 0, f.f.d[1])
    for k in range(n):
        a = math.pi * (k + .5) / n
        out = (-across[0] * math.cos(a), math.sin(a), -across[2] * math.cos(a))
        m.face(shade(FRAME, .8), [p(at(k, wide, .3)), p(at(k + 1, wide, .3)), tail], out)
        m.face(FRAME, [p(at(k, wide, .3)), p(at(k + 1, wide, .3)), p(at(k + 1, wide - .1, .3)), p(at(k, wide - .1, .3))], along)
        m.face(shade(FRAME, .6), [p(at(k, wide - .1, .3)), p(at(k + 1, wide - .1, .3)), p(at(k + 1, wide - .1, .1)),
                                  p(at(k, wide - .1, .1))], tuple(-v for v in out))
        m.face(GLASS, [p(at(k, wide - .1, .1)), p(at(k + 1, wide - .1, .1)), f.p(s + .1, low, z)], along)
    for k in range(-4, 5) if m.full else ():
        x = z + k * .13
        high = 1.5 * math.sqrt(max(0, .33 - (k * .13) ** 2))
        m.beam(shade(FRAME, 1.3), f.p(s + .2, low - .1, x), f.p(s + .2, low + high, x), .04)


def canopy(m, f, c):
    """A small gable of tin on forged brackets over the side door, a crest on its ridge."""
    low, top, half, reach = 2.92, 3.52, .95, 1.15
    for k in (-1, 1):
        pts = [f.p(c + k * half, low, .02), f.p(c + k * half, low, reach), f.p(c, top, reach), f.p(c, top, .02)]
        sheet(m, 'roof_tin__6d4f42', pts, .04)
        if not m.full:
            continue
        x = c + k * (half - .08)
        f.tube(m, IRON, [(x, low - .02, .02), (x, low - .02, reach - .05)], .035)
        f.tube(m, IRON, [(x, low - .8, .02), (x, low - .45, .3), (x, low - .02, reach - .15)], .03)
        ring = [(x, low - .3 + .13 * math.cos(q * math.pi / 5), .22 + .13 * math.sin(q * math.pi / 5)) for q in range(11)]
        f.tube(m, IRON, ring, .018)
        f.tube(m, IRON, [(c, top - .03, reach - .04), (x, low - .02, reach - .04)], .035)
        curl = [(c + k * (.05 + .14 * math.sin(q * .6)), top + .05 + .055 * q, reach - .02) for q in range(6)]
        f.tube(m, IRON, curl, .018)
    if m.full:
        f.tube(m, IRON, [(c - half + .08, low - .02, reach - .04), (c + half - .08, low - .02, reach - .04)], .035)
        for q in range(-3, 4):
            f.tube(m, IRON, [(c + q * .22, low, reach - .04), (c + q * .22, top - .05 - abs(q) * .14, reach - .04)], .016)
        f.tube(m, IRON, [(c, top, reach - .02), (c, top + .5, reach - .02)], .022)
        disc(m, f, IRON, c, top + .5, .035, reach, .04, 6)
