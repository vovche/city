"""The yard of the cathedral: the round chapel and the iron fence with its west gate.

The fence stands on way 1164484195; photographs show dark iron with spear heads between white posts, and over
the west gate an iron arch with the monogram of Christ and a cross. guess: the distance of the posts and the plain
gaps where the service roads pass. The chapel is known from the edge of one photograph (15): eight arched
bays with gilded rims, white walls on a dark foot, a mosaic over the entrance, a drum above.
"""
import math

from nevsky_doors import stairs
from nevsky_parts import (GILT, GOLD, GRANITE, IRON, WHITE, archivolt, bar, bars, bay, big_cross, collar, dome,
                          drum, gold, hood, offset, polar, prism)
from sight_kit import Frame, lathe, outline, ring

FENCE = 1164484195
GATES = (((542.45, -238.0), 2.3), ((553.4, -285.4), 2.8), ((631.6, -178.2), 2.8))   # middle, half width
DARK, BRONZE = 'metal_painted__35302c', 'metal_painted__6d5644'
BLUE, WOOD = 'metal_painted__2f3f78', 'wood_planks__3b2c26'


def chapel(m, grade, c):
    """Eight bays, the north one open to the yard, a drum with small windows and a gilded dome."""
    step = math.pi / 4
    y = max(grade(*polar(c, 3.6, k * step)) for k in range(8)) + .35
    low = min(grade(*polar(c, 3.6, k * step)) for k in range(8)) - 1
    north = 5                                               # number of the bay that looks north
    for k in range(8):
        a = -step / 2 + (k + 1) * step
        f = Frame(polar(c, 3.3, a + step / 2 + step / 2), polar(c, 3.3, a))
        open_door = k == north
        window = (1.8, y + .05, y + 4.1) if open_door else (.9, y + 1.15, y + 3.65)
        bay(m, f, y - .1, y + 5.2, y + 6.25, window, deep=.4, n=6)
        hood(m, f, GILT, y + 5.2, y + 6.25, c, 2.3, y + 6.7, a + step, a, 6)
        if open_door:
            entrance(m, f, y)
            stairs(m, grade, f, y, -.2, 1.0, 1.1, 0)
        else:
            f.block(m, WHITE, -.62, .62, y + .97, y + 1.13, -.1, .12)
            bars(m, f, 0, y + 1.2, y + 3.6, .9, -.3, 5)
        if m.full:
            f.block(m, WHITE, -1.22, 1.22, y + 4.85, y + 5.0, -.05, .14)
        for s in (-1, 1) if m.full else ():
            f.block(m, WHITE, *sorted((s * 1.26, s * .95)), y + .3, y + 4.85, -.05, .1)
        m.solid(f.at(-f.length / 2, -.4), f.at(f.length / 2, -.4), .45, low, y + 6)
    foot = [polar(c, 3.45, step / 2 - k * step) for k in range(8)]
    ring(m, GRANITE, c, [(3.45, low), (3.45, y + .45)], 8, turn=step / 2, smooth=False)
    for a, b, p, q in zip(foot, foot[1:] + foot[:1], offset(foot, -.2), offset(foot, -.2)[1:] + offset(foot, -.2)[:1]):
        m.face(GRANITE, [(a[0], y + .45, a[1]), (b[0], y + .45, b[1]), (q[0], y + .47, q[1]), (p[0], y + .47, p[1])], (0, 1, 0))
    ring(m, WHITE, c, [(2.45, y + 6.5), (2.45, y + 6.85), (2.0, y + 7.0)], 16)
    drum(m, c, 2.05, 8, -step / 2, step, y + 6.9, y + 8.5, y + 9.05, (.42, y + 7.3, y + 8.6),
         (GOLD[1], 2.0, y + 9.25), n=5)
    dome(m, c, 2.03, y + 9.22, 1.75, 24, 7, gold, -step / 2)
    big_cross(m, c, y + 10.95, 2.0)


def entrance(m, f, y):
    """A large dark doorway with a blue edge; a mosaic fills the round gable over it. guess: the figure on it."""
    half = lambda a, b, h, n: [(a * math.cos(math.pi * i / n), h + b * math.sin(math.pi * i / n)) for i in range(n + 1)]
    f.shape(m, 'metal_painted__9c7f45', half(1.06, .84, y + 5.14, 10), .05)
    if not m.full:
        return
    f.shape(m, 'plain__5b4a6e', half(.46, .5, y + 5.16, 6), .08)
    f.shape(m, 'plain__8a4a3c', half(.24, .4, y + 5.18, 6), .1)
    head = [(.13 * math.cos(math.pi * i / 4), y + 5.68 + .15 * math.sin(math.pi * i / 4)) for i in range(8)]
    f.shape(m, 'plain__caa27c', head, .11)
    archivolt(m, f, BLUE, 0, y + 3.2, .9, .9, .1, .05)
    for s in (-1, 1):
        f.block(m, BLUE, *sorted((s * .87, s * 1.0)), y + .05, y + 3.2, -.05, .05)
        f.block(m, WOOD, *sorted((s * .03, s * .86)), y + .06, y + 3.1, -.36, -.3)
    f.block(m, BLUE, -.9, .9, y + 3.1, y + 3.2, -.38, -.28)


def rod(m, f, s, y0, y1):
    """A thin flat bar with a spear head, seen from both sides."""
    for out in (f.out, tuple(-v for v in f.out)):
        m.face(DARK, [f.p(s - .02, y0), f.p(s + .02, y0), f.p(s + .02, y1), f.p(s - .02, y1)], out)
        m.face(DARK, [f.p(s - .055, y1), f.p(s + .055, y1), f.p(s, y1 + .2)], out)


def post(m, p, along, y, tall=2.05):
    if not m.full:
        m.box(WHITE, p, along, .25, .25, y - 1, y + tall)
        return
    square = lambda r: [(p[0] + along[0] * u * r - along[1] * v * r, p[1] + along[1] * u * r + along[0] * v * r)
                        for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    prism(m, WHITE, square(.25), y + .33, y + tall)
    prism(m, GRANITE, square(.3), y - 1.2, y + .3)
    collar(m, GRANITE, square(.25), square(.3), y + .3, y + .33, 1)
    m.box(WHITE, p, along, .32, .32, y + tall, y + tall + .1, bottom=True)


def section(m, grade, a, b):
    """Two rails that follow the ground and bars with spear heads, on a low stone foot."""
    f = Frame(a, b)
    ya, yb = grade(*a), grade(*b)
    h = f.length / 2 - .25
    at = lambda s: (ya + yb) / 2 + (yb - ya) * s / f.length
    top = lambda s: max(at(s), grade(*f.at(s)))
    crest = max(top(-h), top(0), top(h)) + .12
    m.box(GRANITE, f.c, f.d, h, .14, min(ya, yb) - .8, crest)
    if not m.full:
        for out in (f.out, tuple(-v for v in f.out)):
            m.face(DARK, [f.p(-h, at(-h) + 1.5), f.p(h, at(h) + 1.5), f.p(h, at(h) + 1.7), f.p(-h, at(-h) + 1.7)], out)
        return
    for y in (.35, 1.55):
        a0, b0, c0, d0 = f.p(-h, at(-h) + y), f.p(h, at(h) + y), f.p(h, at(h) + y + .05), f.p(-h, at(-h) + y + .05)
        push = lambda p, o: (p[0] + f.n[0] * o, p[1], p[2] + f.n[1] * o)
        for o in (-.025, .025):
            m.face(DARK, [push(p, o) for p in (a0, b0, c0, d0)], tuple(v * o for v in f.out))
        if y > 1:
            m.face(DARK, [push(a0, -.025), push(b0, -.025), push(b0, .025), push(a0, .025)], (0, -1, 0))
        m.face(DARK, [push(d0, -.025), push(c0, -.025), push(c0, .025), push(d0, .025)], (0, 1, 0))
    count = max(2, round(2 * h / .63))
    for k in range(count):
        s = -h + 2 * h * (k + .5) / count
        rod(m, f, s, at(s) + .1, at(s) + 1.78)


def fence(m, grade):
    """Posts every six metres; the gates stay open."""
    points = outline(FENCE)
    for a, b in zip(points, points[1:] + points[:1]):
        f = Frame(a, b)
        half = f.length / 2
        cuts, taken = [(-half, half)], []
        for (x, z), wide in GATES:
            s = (x - f.c[0]) * f.d[0] + (z - f.c[1]) * f.d[1]
            if abs(s) < half - wide and abs((x - f.c[0]) * f.n[0] + (z - f.c[1]) * f.n[1]) < 1.5:
                cuts = [(-half, s - wide), (s + wide, half)]
                if wide < 2.5:
                    gate(m, grade, f, s, wide)
                    taken = [s - wide, s + wide]              # the gate brings its own posts
        for s0, s1 in cuts:
            count = max(1, round((s1 - s0) / (6 if m.full else 8)))
            marks = [s0 + (s1 - s0) * k / count for k in range(count + 1)]
            for s in marks[:None if s1 < half else -1]:
                if not any(abs(s - e) < .01 for e in taken):
                    post(m, f.at(s), f.d, grade(*f.at(s)))
            for p, q in zip(marks, marks[1:]):
                section(m, grade, f.at(p), f.at(q))
            for p, q in zip(marks[::2], marks[2::2] + ([marks[-1]] if count % 2 else [])):
                a1, b1 = f.at(p), f.at(q)
                m.solid(a1, b1, .3, min(grade(*a1), grade(*b1)) - 1, max(grade(*a1), grade(*b1)) + 1.9)


def gate(m, grade, f, s, wide):
    """The iron arch in front of the bell tower: a crescent of two double bows with the monogram, a cross on
    top (photographs 13 and 14); its leaves are swung into the yard."""
    y = grade(*f.at(s))
    for e in (-1, 1):
        post(m, f.at(s + e * wide), f.d, y, 2.9)
    if not m.full:
        return
    count = 14
    for low, rise, t in ((2.72, .8, .07), (2.86, .8, .045), (3.0, 1.78, .045), (3.13, 1.78, .07)):
        bow = [f.p(s - wide * math.cos(math.pi * k / count), y + low + rise * math.sin(math.pi * k / count))
               for k in range(count + 1)]
        bar(m, DARK, bow, t)
    hub = y + 4.22
    coil(m, f, s, hub, .53, .53, 0, 1, 16, .06)
    coil(m, f, s, hub, .44, .44, 0, 1, 16, .035)
    for u, v in ((.3, .3), (-.3, .3)):                       # the monogram: chi, and rho with its loop
        m.beam(BRONZE, f.p(s - u, hub - v), f.p(s + u, hub + v), .07)
    m.beam(BRONZE, f.p(s, hub - .42), f.p(s, hub + .42), .07)
    right = 1 if f.at(1)[1] > f.at(0)[1] else -1              # legible from the street
    coil(m, f, s + right * .12, hub + .29, .12, .12, 0, 1, 8, .05)
    for e in (-1, 1):
        coil(m, f, s + e * .95, hub - .1, .34, .06, .25, 1.4, 14, .045)
        coil(m, f, s + e * 1.5, hub - .42, .26, .05, .0, 1.4, 12, .04)
        coil(m, f, s + e * .42, y + 5.07, .12, .04, .75, 1.2, 8, .035)
        m.beam(DARK, f.p(s + e * .42, y + 5.17), f.p(s, y + 5.0), .04)
    flared_cross(m, f, s, y + 5.55)
    inward = 1 if f.at(0, 1)[0] > f.at(0)[0] else -1
    for e in (-1, 1):
        a, b = f.at(s + e * (wide - .3), inward * .3), f.at(s + e * (wide - .3), inward * 2.3)
        g = Frame(a, b)
        for h in (.2, 1.1, 1.6):
            m.beam(DARK, g.p(-1, y + h), g.p(1, y + h), .05)
        for k in range(9):
            rod(m, g, -1 + k * .25, y + .2, y + 1.8)
        for k in range(4):                                   # half rings under the top rail
            coil(m, g, -.75 + k * .5, y + 1.36, .22, .22, 0, .5, 8, .035)
        lathe(m, IRON, g.at(-1), y - .2, [(.05, 0), (.05, 2.1), (.09, 2.2), (.01, 2.4)], 6)
        m.solid(a, b, .15, y - .5, y + 1.8)


def coil(m, f, s, y, r0, r1, start, turns, n, t):
    """A forged ring or scroll: from the radius r0 to r1 in so many turns."""
    line = []
    for i in range(n + 1):
        a, r = 2 * math.pi * (start + turns * i / n), r0 + (r1 - r0) * i / n
        line.append(f.p(s + r * math.cos(a), y + r * math.sin(a)))
    bar(m, DARK, line, t, (1, 3))


def flared_cross(m, f, s, y):
    """A cross whose arms widen towards their ends, with small knobs on the tips."""
    back = Frame(f.b, f.a)
    for turn, reach in ((0, .52), (1, .42), (2, .52), (3, .42)):
        c, d = math.cos(turn * math.pi / 2), math.sin(turn * math.pi / 2)
        arm = [(u * c - v * d, u * d + v * c) for u, v in ((-.06, 0), (.06, 0), (.16, reach), (-.16, reach))]
        for g, side_, mid in ((f, 1, s), (back, -1, -s)):
            g.shape(m, BRONZE, [(mid + side_ * p, y + q) for p, q in arm], .035)
        for (p, q), (u, v) in zip(arm[1:], arm[2:] + arm[:1]):
            m.face(BRONZE, [f.p(s + p, y + q, -.035), f.p(s + u, y + v, -.035), f.p(s + u, y + v, .035), f.p(s + p, y + q, .035)],
                   (f.d[0] * (p + u), q + v, f.d[1] * (p + u)))
        for p, q in arm[2:]:
            m.box(BRONZE, f.at(s + p), f.d, .06, .05, y + q - .06, y + q + .06, bottom=True)
