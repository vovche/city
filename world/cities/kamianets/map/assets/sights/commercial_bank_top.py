"""Roofs of the former commercial bank: attics over the front, the low tin roofs, the clipped pyramid with its iron crest."""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import BRICK, CREAM, EDGE, PINK, TIN, WHITE, Side, slab
from commercial_bank_yard import hoop, wire
from sight_kit import UP

SHINGLE, SEAM, IRON = 'metal_painted__a4adb4', 'metal_painted__7f8992', 'metal_painted__1f2022'
PLINTH = 'metal_painted__b9c3c8'
FRONT, SOUTHERN = 3.14, (20.43, 26.82)


def crest(m, f, line, o, deep, thick=.18, out=.12):
    """A white moulding under a strip of metal that follows a broken line."""
    low = [(s, y - thick) for s, y in line]
    f.shape(m, WHITE, low + line[::-1], o + out, deep + out * 2)
    f.shape(m, EDGE, line + [(s, y + .05) for s, y in line[::-1]], o + out + .05, deep + out * 2 + .1)


def block(m, f, mat, s0, s1, y0, y1, o0, o1, cap=.07):
    """A piece of an attic with its metal cover."""
    f.block(m, mat, s0, s1, y0, y1, o0, o1)
    if m.full:
        f.block(m, WHITE, s0 - .05, s1 + .05, y1, y1 + .12, o0 - .05, o1 + .05)
    f.block(m, EDGE, s0 - cap - .05, s1 + cap + .05, y1 + .12 * m.full, y1 + .17, o0 - cap - .05, o1 + cap + .05)


def middle_attic(m):
    """Over the door: low wings and a raised field under a curved gable."""
    f = Side((0, 0), (20, 0))
    for s0, s1 in ((9.66, 10.12), (14.45, 14.95)):
        block(m, f, WHITE, s0, s1, 9.9, 10.65, -.42, .12)
    for s0, s1 in ((10.17, 10.7), (13.9, 14.4)):
        block(m, f, PINK, s0, s1, 9.9, 10.5, -.36, -.02, .02)
    f.block(m, PINK, 10.7, 13.9, 9.9, 11.32, -.46, .08)
    for s0, s1 in ((10.7, 11.02), (13.58, 13.9)):
        slab(m, f, WHITE, s0, s1, 9.9, 11.2, .14, .08)
    line = [(10.52, 11.46), (11.1, 11.5), (11.5, 11.62), (11.9, 11.82), (12.3, 11.93), (12.7, 11.82), (13.1, 11.62), (13.5, 11.5),
            (14.08, 11.46)]
    f.shape(m, PINK, [(10.8, 11.28), (13.8, 11.28), (13.5, 11.45), (13.1, 11.56), (12.3, 11.86), (11.5, 11.56), (11.1, 11.45)],
            .07, .46)
    crest(m, f, line, .08, .48, .14)
    if m.full:
        slab(m, f, WHITE, 10.72, 13.88, 11.14, 11.24, .18, .08)
        m.beam(IRON, (12.3, 11.8, -.2), (12.3, 14.0, -.2), .035)
    for s0, s1 in ((4.35, 5.7), (19.15, 20.0)):
        block(m, f, CREAM, s0, s1, 9.9, 10.55, -.42, .1)


def southern_attic(m):
    """Round the southern part; in the middle a field between scrolls under a broken round gable."""
    f = Side((SOUTHERN[0], FRONT), (SOUTHERN[1], FRONT))
    for s0, s1 in ((0, .5), (5.89, 6.39)):
        block(m, f, WHITE, s0, s1, 9.92, 10.65, -.42, .1)
    for s0, s1 in ((.55, 2.05), (4.45, 5.84)):
        block(m, f, PINK, s0, s1, 9.92, 10.5, -.36, -.02, .02)
    f.block(m, PINK, 2.05, 4.45, 9.92, 11.56, -.46, .08)
    for s0, s1 in ((2.05, 2.37), (4.13, 4.45)):
        slab(m, f, WHITE, s0, s1, 9.92, 11.5, .14, .08)
    slab(m, f, WHITE, 2.0, 4.5, 10.5, 10.68, .19, .08)
    slab(m, f, WHITE, 2.37, 4.13, 11.28, 11.5, .12, .08)
    if m.full:
        quad(m, f, WHITE, 2.44, 4.06, 10.74, 11.22, .1)
        quad(m, f, PINK, 2.52, 3.98, 10.8, 11.16, .12)
    slab(m, f, WHITE, 1.95, 4.55, 11.5, 11.7, .24, .08)
    for k in (-1, 1):
        scroll = ((1.2, 10.55), (1.98, 10.55), (1.96, 10.86), (1.76, 10.92), (1.58, 11.08), (1.47, 11.3), (1.42, 11.6),
                  (1.2, 11.6))
        f.shape(m, PINK, [(3.25 + k * x, y) for x, y in scroll], .0, .3)
        for (x, y), (u, v) in zip(scroll[2:6], scroll[3:7]) if m.full else ():      # metal along the curve
            edge = ((x, y), (u, v), (u + .03, v + .03), (x + .03, y + .04))
            f.shape(m, EDGE, [(3.25 + k * p, q) for p, q in edge], .05, .4)
        arch = [(3.25 + k * 1.36 * math.cos(a), 11.72 + .78 * math.sin(a)) for a in (.02, .28, .55, .85, 1.15, 1.48)]
        crest(m, f, arch if k < 0 else arch[::-1], .08, .5, .17)
        field = [(3.25 + k * abs(s - 3.25) * .93, 11.6 + (y - 11.6) * .88) for s, y in arch]
        f.shape(m, PINK, [(3.25 + k * .1, 11.6), *field], .06, .42)
    slab(m, f, WHITE, 3.12, 3.38, 11.7, 12.2, .16, .06)
    for a, b in (((SOUTHERN[0], 0), (SOUTHERN[0], FRONT - .47)), ((SOUTHERN[1], FRONT - .47), (SOUTHERN[1], -2.2))):
        side = Side(a, b)
        block(m, side, PINK, 0, side.length, 9.92, 10.5, -.36, .02, .02)
    if m.full:                                            # bare bricks where the plaster is gone (06)
        for s0, s1, y0, y1, o in ((4.6, 5.6, 10.0, 10.42, .05), (1.2, 1.95, 10.05, 10.3, .05)):
            slab(m, f, BRICK, s0, s1, y0, y1, o, .0)


def attics(m):
    middle_attic(m)
    southern_attic(m)


def hip(m, ring, offset, y, inset, rise):
    """A roof with equal slopes over a ring, flat in the middle."""
    inner = offset(ring, -inset)
    for i, p in enumerate(ring):
        j = (i + 1) % len(ring)
        q, u, v = ring[j], inner[j], inner[i]
        m.face(TIN, [(p[0], y, p[1]), (q[0], y, q[1]), (u[0], y + rise, u[1]), (v[0], y + rise, v[1])], UP)
    m.lid(TIN, inner, y + rise)


def roofs(m, main, back, offset):
    low, high, end = main[0][0], main[3][0], main[4][1]
    hip(m, [(low, 0), (high, 0), (high, end), (low, end)], offset, 9.98, 6.9, 1.9)
    m.lid(TIN, [main[1], main[2], main[3], (high, 0)], 9.99)
    hip(m, back, offset, 9.04, 2.9, .75)


def pyramid(m):
    """The clipped pyramid of diamond shingles over the whole southern part and the iron crest on its platform."""
    (x0, x1), (z0, z1), low, high = (20.5, 26.75), (-1.25, 2.76), 10.5, 13.3
    c, half, deep = (23.45, .95), .68, .5                 # its flat top; measured on 05, 10, 11 and 13
    foot = [(x0, z1), (x1, z1), (x1, z0), (x0, z0)]
    top = [(c[0] - half, c[1] + deep), (c[0] + half, c[1] + deep), (c[0] + half, c[1] - deep), (c[0] - half, c[1] - deep)]
    for k in range(4):
        j = (k + 1) % 4
        f, g = Side(foot[k], foot[j]), Side(top[k], top[j])
        back = (g.a[0] - f.a[0]) * -f.n[0] + (g.a[1] - f.a[1]) * -f.n[1]
        n = (f.n[0] * (high - low), back, f.n[1] * (high - low))
        m.face(SHINGLE, [(*foot[k][:1], low, foot[k][1]), (foot[j][0], low, foot[j][1]), (top[j][0], high, top[j][1]),
                         (top[k][0], high, top[k][1])], n)
        f.panel(m, TIN, 0, f.length, 9.85, low)
        if m.full:
            shift = (g.a[0] - f.a[0]) * f.d[0] + (g.a[1] - f.a[1]) * f.d[1]
            seams(m, f, (0, f.length, shift + g.length, shift), (low, high), back)
    m.box(PLINTH, c, (1, 0), half + .02, deep + .02, high - .02, high + .3)
    m.box(IRON, c, (1, 0), half + .14, deep + .14, high + .3, high + .36, bottom=True)
    y = high + .36
    for k in range(4):
        (ax, az), (bx, bz) = top[k], top[(k + 1) % 4]
        f = Side((ax + (.07 if ax > c[0] else -.07), az + (.07 if az > c[1] else -.07)),
                 (bx + (.07 if bx > c[0] else -.07), bz + (.07 if bz > c[1] else -.07)))
        m.beam(IRON, f.p(0, y), f.p(0, y + 1.1), .04)
        for h in (.08, .52, .86):
            m.beam(IRON, f.p(0, y + h), f.p(f.length, y + h), .024)
        if m.full:
            openwork(m, f, y)


def openwork(m, f, y):
    """Uprights with pointed heads and crossed scrolls of the crest."""
    count = max(3, round(f.length / .17))
    for q in range(1, count):
        s = f.length * q / count
        wire(m, f, (s, y), (s, y + (1.0 if q % 2 else .9)), .022)
    parts = max(2, round(f.length / .4))
    for q in range(parts):
        s0, s1 = f.length * q / parts, f.length * (q + 1) / parts
        wire(m, f, (s0, y + .08), (s1, y + .52), .018)
        wire(m, f, (s1, y + .08), (s0, y + .52), .018)
        hoop(m, f, (s0 + s1) / 2, y + .69, .11, .018, 0, 6)


def seams(m, f, corners, heights, back, step=.37):
    """Edges of the shingles on one slope: two families of slanting lines, cut at its sides. `corners`: places of the lower
    left, lower right, upper right and upper left corner along the foot; `back`: how far the slope leans in."""
    (a, b, u, v), (y0, y1) = corners, heights
    long = math.hypot(back, y1 - y0)
    lift = (.02 * back / long, .02 * (y1 - y0) / long)    # up, out
    at = lambda s, t: f.p(s, y0 + (y1 - y0) * t + lift[0], lift[1] - back * t)
    normal = (f.n[0] * (y1 - y0), back, f.n[1] * (y1 - y0))
    lean = long * .8
    for turn in (1, -1):
        for k in range(math.floor((a - lean) / step), math.ceil((b + lean) / step) + 1):
            s, t0, t1 = k * step, 0.0, 1.0
            for base, slope in ((s - a, turn * lean - (v - a)), (b - s, (u - b) - turn * lean)):
                if abs(slope) < 1e-9:                      # keep where base + slope * t >= 0
                    t1 = t1 if base >= 0 else -1
                elif slope > 0:
                    t0 = max(t0, -base / slope)
                else:
                    t1 = min(t1, -base / slope)
            if t1 - t0 > .03:
                p, q = s + turn * lean * t0, s + turn * lean * t1
                m.face(SEAM, [at(p - .008, t0), at(p + .008, t0), at(q + .008, t1), at(q - .008, t1)], normal)
