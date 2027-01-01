"""Fence, path and the two black frames of the memorial at Vasylieva 15.

Posts of pale silicate brick .38 m square, 1.1 m high, a grey hipped cap on each (c12-vas-15/01, a-vas-15/01); one and a
half bricks wide, hence the size; 2.05 m from post to post (gap of 4.4 post widths). Between them two iron rails that
sag to the middle like a chain, and upright bars with points. Path of concrete slabs in two rows along the inside of
the southern fence (00). """
import math

from sight_kit import UP, Frame, shade
from vasylieva_memorial_stone import body

BRICK, CAP = 'brick_old__ddd3c6', 'plaster_worn__a09b91'
IRON = 'metal_painted__26282c'
SLABS = tuple(f'floor_plaster_worn__{c}' for c in ('96918b', '8b8681', 'a19c95'))
BED = 'floor_plaster_worn__5e574b'
PITCH, TALL = 2.05, 1.02


def post(m, c, d, y):
    f = Frame(c, (c[0] + d[0] * .01, c[1] + d[1] * .01))
    if not m.full:
        body(m, BRICK, f, 0, 0, [(.2, .2, y - .4), (.2, .2, y + TALL + .06)])
        return
    body(m, BRICK, f, 0, 0, [(.19, .19, y - .8), (.19, .19, y + TALL - .06)])
    f.block(m, CAP, -.21, .21, y + TALL - .07, y + TALL + .01, -.21, .21)
    body(m, CAP, f, 0, 0, [(.21, .21, y + TALL + .008), (.03, .03, y + TALL + .1)])


def spear(m, f, s, y0, y1, r=.008):
    """An upright bar of three sides, cut aslant at the top."""
    ring = [(r * math.cos(a), r * math.sin(a)) for a in (math.pi / 2, math.pi * 7 / 6, math.pi * 11 / 6)]
    top = y1, y1 + .035, y1 + .035
    for k in range(3):
        (a, b), (c, d) = ring[k], ring[(k + 1) % 3]
        out = (f.d[0] * (a + c) + f.n[0] * (b + d), 0, f.d[1] * (a + c) + f.n[1] * (b + d))
        m.face(IRON, [f.p(s + a, y0, b), f.p(s + c, y0, d), f.p(s + c, top[(k + 1) % 3], d),
                      f.p(s + a, top[k], b)], out)


def rod(m, p, q, n, r=.011):
    """A square rail without ends: they lie in the posts and in one another."""
    loop = [(-r, -r), (r, -r), (r, r), (-r, r)]
    at = lambda c, u, v: (c[0] + n[0] * u, c[1] + v, c[2] + n[1] * u)
    for (a, b), (c, d) in zip(loop, loop[1:] + loop[:1]):
        m.face(IRON, [at(p, a, b), at(q, a, b), at(q, c, d), at(p, c, d)], (n[0] * (a + c), b + d, n[1] * (a + c)))


def panel(m, a, b, ya, yb):
    """The iron between two posts."""
    f = Frame(a, b)
    half = f.length / 2 - .18
    rail = lambda s: (ya + yb) / 2 + (yb - ya) * s / f.length + .75 + .17 * abs(s) / half
    for drop in (0, .18):
        for side in (-1, 1):
            p, q = (f.p(s, rail(s) - drop) for s in (0, side * half))
            if m.full:
                rod(m, p, q, f.n)
            else:
                for sign in (-1, 1):
                    m.face(IRON, [(p[0], p[1] - .03, p[2]), (q[0], q[1] - .03, q[2]), (q[0], q[1] + .03, q[2]),
                                  (p[0], p[1] + .03, p[2])], (f.n[0] * sign, 0, f.n[1] * sign))
    for k in range(15) if m.full else ():
        s = half * (k - 7) / 7.3
        spear(m, f, s, (ya + yb) / 2 + (yb - ya) * s / f.length + .08, rail(s) + .05)


def side(m, grade, a, b, gate=None):
    """One side of the fence from the corner a to b, its last post left to the next side; `gate`: number of an open
    bay."""
    f = Frame(a, b)
    count = round(f.length / PITCH)
    at = [f.at(-f.length / 2 + f.length * k / count) for k in range(count + 1)]
    for k in range(count):
        post(m, at[k], f.d, grade(*at[k]))
        if k != gate:
            panel(m, at[k], at[k + 1], grade(*at[k]), grade(*at[k + 1]))
    for first, last in ((0, count),) if gate is None else ((0, gate), (gate + 1, count)):
        for k in range(first, last, 6):                   # the wall of the game follows the ground in pieces
            p, q = at[k], at[min(k + 6, last)]
            low, high = sorted((grade(*p), grade(*q)))
            m.solid(p, q, .1, low - .5, high + 1.1)
    if gate is not None:
        for p in (at[gate], at[gate + 1]):
            m.solid((p[0] - .2, p[1]), (p[0] + .2, p[1]), .2, grade(*p) - .5, grade(*p) + 1.1)


def sheet(m, mat, f, grade, s0, s1, o0, o1, lift):
    """A flat stone of the path on the ground."""
    edge = (s0, o0), (s1, o0), (s1, o1), (s0, o1)
    m.face(mat, [(x, grade(x, z) + lift, z) for x, z in (f.at(*p) for p in edge)], UP)


def path(m, f, grade, s0, s1, o0, o1, rows=2, long=1.02):
    """Slabs in `rows` rows with open joints over a bed of earth."""
    beds = max(1, round((s1 - s0) / 2.5))
    for k in range(beds):
        a, b = (s0 + (s1 - s0) * q / beds for q in (k, k + 1))
        sheet(m, BED if m.full else SLABS[0], f, grade, a, b, o0, o1, .022 if m.full else .05)
    if not m.full:
        return
    count, wide = max(1, round((s1 - s0) / long)), (o1 - o0) / rows
    for k in range(count):
        for r in range(rows):
            a, b = (s0 + (s1 - s0) * q / count for q in (k, k + 1))
            tilt = .006 * ((k * 5 + r * 3) % 4)
            low = o0 + r * wide
            mat = SLABS[(k * 7 + r * 4) % 5 % 3]
            sheet(m, mat, f, grade, a + .012, b - .012, low + .02, low + wide - .02, .046 + tilt)


def black_frame(m, grade, c, towards):
    """Two square posts 1.85 m high under a bar with eight points; a flat band hangs
    between them in the shape of a U."""
    x, z = towards[0] - c[0], towards[1] - c[1]
    n = math.hypot(x, z)
    f = Frame((c[0] - z / n * -.4, c[1] + x / n * -.4), (c[0] + z / n * -.4, c[1] - x / n * -.4))
    y = grade(*c)
    for s in (-.39, .39):
        f.block(m, IRON, s - .035, s + .035, y - .5, y + 1.79, -.035, .035)
    f.block(m, IRON, -.425, .425, y + 1.785, y + 1.85, -.037, .037)
    steps = 12 if m.full else 5
    turns = [math.pi * k / steps for k in range(steps + 1)]
    loop = [(.335 * math.cos(t), y + .95 - .33 * math.sin(t)) for t in turns]
    for p, q in zip([(.335, y + 1.79), *loop], [*loop, (-.335, y + 1.79)]):
        m.beam(shade(IRON, .8), f.p(*p), f.p(*q), .07, .03)
    for k in range(8) if m.full else ():
        spear(m, f, -.38 + .76 * k / 7, y + 1.84, y + 1.92)
    m.solid(f.at(-.42), f.at(.42), .05, y - .4, y + 2)
