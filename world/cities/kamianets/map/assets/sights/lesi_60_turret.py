"""The round corner turret of the mansion on Lesi Ukrainky street 60: three storeys, two balconies, a tiled cone."""
import math

from lesi_60_kit import (EAVES, GREY, IRON, PEACH, PINK, RADIUS, TURRET, WHITE, Side, Z, at, coffer, console, polar, ribbon,
                         window)
from sight_kit import DOWN, UP, lathe

SPAN = (-64.0, 144.0)                                       # the part of the circle outside of the walls
BALCONY, BALCONY_UP = 4.3, 3.5
RUST = 'plaster_worn__69645a'
TILE = 'roof_clay_tile__94504a'
WINDOWS = (0, 45, 90)


def arc(r, a0, a1, step):
    n = max(1, round((a1 - a0) / step))
    return [a0 + (a1 - a0) * k / n for k in range(n + 1)]


def drum(m, mat, r, a0, a1, y0, y1, step=9):
    """A smooth curved wall."""
    axis = at(*TURRET)
    angles = arc(r, a0, a1, step if m.full else 26)
    for p, q in zip(angles, angles[1:]):
        m.panel(mat, polar(r, p), polar(r, q), Z + y0, Z + y1, axis=axis)


def flat_ring(m, mat, r0, r1, a0, a1, y, out, step=9):
    angles = arc(r1, a0, a1, step if m.full else 26)
    for p, q in zip(angles, angles[1:]):
        m.lid(mat, [polar(r0, p), polar(r1, p), polar(r1, q), polar(r0, q)], Z + y, out)


def moulding(m, r, a0, a1, y0, y1, proud=.06, mat=WHITE):
    drum(m, mat, r + proud, a0, a1, y0, y1)
    flat_ring(m, mat, r - .1, r + proud, a0, a1, y1, UP)
    flat_ring(m, mat, r - .1, r + proud, a0, a1, y0, DOWN)


def storey(m, mat, y0, y1, r, span, middles, sill, high, wide=.9, door=None, under=None):
    """Walls between the windows and a flat bay for each of them."""
    half = math.degrees(math.asin(.5 / r))
    edges = [span[0]] + [a + k * half for a in middles for k in (-1, 1)] + [span[1]]
    for a0, a1 in zip(edges[::2], edges[1::2]):
        drum(m, mat, r, a0, a1, y0, y1)
    for a in middles:
        f = Side(polar(r, a - half), polar(r, a + half), -.5)
        is_door = a == door
        low = y0 + .14 if is_door else sill
        hole = window(m, f, 0, low, wide, high - low, under=None if is_door else under, door=is_door,
                      panes=3, leaves=2 if is_door else 1)
        f.wall(m, mat, -.5, .5, y0, y1, holes=[hole])


def railing(m, r, a0, a1, y, high, count, webs=True):
    """Bent iron: posts, a rail, fans of stems over spider webs."""
    angles = [a0 + (a1 - a0) * k / count for k in range(count + 1)]
    for k, (p, q) in enumerate(zip(angles, angles[1:])):
        a, b = polar(r, p), polar(r, q)
        f = Side(a, b, -math.dist(a, b) / 2)
        w = f.length / 2
        for h, t in ((high, .045), (.08, .03)):
            m.beam(IRON, f.p(-w, y + h), f.p(w, y + h), t)
        m.beam(IRON, f.p(-w, y - .02), f.p(-w, y + high + (.06 if k else 0)), .04)
        if not m.full:
            ribbon(m, IRON, f, [(-w, y + high / 2), (w, y + high / 2)], 0, .22)
            continue
        for t in (-1, 1):
            arch = ((1, .96), (.7, .84), (.35, .6), (.1, .3), (0, .08))
            ribbon(m, IRON, f, [(t * w * q, y + high * h) for q, h in arch], 0, .022)
            ribbon(m, IRON, f, [(0, y + .08), (t * w * .45, y + .22), (t * w * .82, y + .46), (t * w, y + .74)], 0, .022)
            ribbon(m, IRON, f, [(0, y + .08), (t * w * .13, y + .55), (t * w * .42, y + high - .04)], 0, .02)
        ribbon(m, IRON, f, [(0, y + .08), (0, y + high)], 0, .022)
        for q in (.14, .25) if webs else ():
            ribbon(m, IRON, f, [(-q, y + .12 + q * .5), (-q * .6, y + .2 + q), (0, y + .16 + q * 1.1), (q * .6, y + .2 + q),
                                (q, y + .12 + q * .5)], .004, .022)
        ribbon(m, IRON, f, [(-.07, y + .74), (0, y + .66), (.07, y + .74), (0, y + .84), (-.07, y + .74)], .004, .05)
    m.beam(IRON, (*polar(r, a1)[:1], Z + y, polar(r, a1)[1]), (*polar(r, a1)[:1], Z + y + high, polar(r, a1)[1]), .04)


def slab(m, r, a0, a1, y0, y1, brackets, reach, tall):
    """A round balcony with a weathered edge, flower fields and scrolled consoles below."""
    flat_ring(m, RUST, RADIUS - .3, r, a0, a1, y1, UP, 7)
    flat_ring(m, WHITE, RADIUS - .3, r - .08, a0, a1, y0, DOWN, 7)
    drum(m, RUST, r, a0, a1, y0 + .1, y1, 7)
    flat_ring(m, RUST, r - .1, r, a0, a1, y0 + .1, DOWN, 7)
    drum(m, WHITE, r - .08, a0, a1, y0, y0 + .1, 7)
    for a in brackets:
        foot, tip = polar(RADIUS - .04, a), polar(RADIUS + 1, a)
        d = math.dist(foot, tip)
        console(m, foot, ((tip[0] - foot[0]) / d, (tip[1] - foot[1]) / d), y0, reach, .32, tall)
    for a, b in zip(brackets, brackets[1:]) if m.full else ():
        mid = (a + b) / 2
        c, e = polar((RADIUS + r) / 2, mid), polar((RADIUS + r) / 2, mid + 1)
        d = math.dist(c, e)
        coffer(m, c, ((e[0] - c[0]) / d, (e[1] - c[1]) / d), y0, .62, (r - RADIUS) * .36)


def turret(m):
    lowest = -3.2
    drum(m, GREY, RADIUS + .08, *SPAN, lowest, .02)
    flat_ring(m, GREY, RADIUS - .1, RADIUS + .08, *SPAN, .02, UP)
    if m.full:
        moulding(m, RADIUS, *SPAN, .03, .11, .035, PINK)
    storey(m, PINK, 0, 4.72, RADIUS, SPAN, WINDOWS, .89, 3.8, under=.24)
    storey(m, PEACH, 5.0, EAVES + .1, RADIUS, SPAN, WINDOWS, 5.96, 8.64, door=45, under=5.32)
    if m.full:
        for a in (22.5, 67.5):                              # the heads of the windows are tied by a band
            moulding(m, RADIUS, a - 5, a + 5, 3.05, 3.28, .05)
        for y in (4.62, 9.72):
            moulding(m, RADIUS, SPAN[0] - 4, SPAN[1] + 4, y - .12, y + .02, .05)
            moulding(m, RADIUS, SPAN[0] - 4, SPAN[1] + 4, y + .02, y + .12, .1)
    slab(m, BALCONY, -72, 155, 4.72, 5.06, (-58, -23, 22.5, 67.5, 113, 141), 1.32, 1.05)
    railing(m, BALCONY - .12, -71, 153, 5.06, 1.02, 18 if m.full else 8)
    slab(m, BALCONY_UP, -100, 190, EAVES, EAVES + .36, [-50, -20, 22.5, 67.5, 110, 138], .74, .9)
    top(m)


def top(m):
    """The third storey behind the upper balcony and the cone; only the cone and the rail are seen in a photograph."""
    floor, r, eave = EAVES + .36, 2.45, 14.7
    windows = (-45, 0, 45, 90, 135)
    storey(m, PEACH, floor - .1, eave, r, (-180, 180), windows, floor + .75, floor + 2.9, .82, door=45)
    railing(m, BALCONY_UP - .1, -98, 188, floor, .95, 13 if m.full else 8, webs=False)
    axis = at(*TURRET)
    if m.full:
        for y, proud in ((eave - .75, .05), (eave - .3, .1)):
            moulding(m, r, -180, 180, y, y + .14, proud)
    lathe(m, WHITE, axis, Z + eave - .16, [(r - .05, 0), (r + .22, .02), (r + .34, .14), (r + .36, .26)], 28)
    lathe(m, TILE, axis, Z + eave + .1, [(r + .3, 0), (r + .42, 0), (r + .02, .5), (1.72, 1.45),
                                                  (1.12, 2.7), (.62, 3.85), (.27, 4.65)], 28)
    lathe(m, 'roof_tin__8b8b8a', axis, Z + eave + 4.7, [(.34, 0), (.34, .1), (.2, .16), (.24, .34), (.06, .5), (.03, 1.0)], 10)


def turret_solids(m):
    m.round_solid(at(*TURRET), RADIUS + .05, Z - 3, Z + 9)
