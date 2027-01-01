"""Shared by the houses along Starobulvarna Street: hipped roofs with dormers, bays with little iron balconies, canopies."""
import math

import old_houses
from old_roofs import Roof
from piatnytska_kit import DARK
from side_kit import slab
from town_kit import IRON, Hole


def over(m, ring, eave, tile, pitch, out=.5, gables=(), wall=None, edge='metal_painted__e6e3da'):
    """A roof over a ring whose upright ends are the walls `gables` (their numbers in the ring). Returns the Roof."""
    r = Roof(ring, [(0, 0), (1, math.tan(math.radians(pitch)))], out, gables)
    for i, pts in r.faces():
        n = r.sides[i][4]
        m.face(tile, [(x, eave + y + .04, z) for x, y, z in pts], (n[0] * .4, 1, n[1] * .4))
        m.face(DARK, [(x, eave + y - .08, z) for x, y, z in pts], (-n[0] * .4, -1, -n[1] * .4))
    line, low = r.outline(), eave + r.rise(-out)
    for i, (a, b) in enumerate(zip(line, line[1:] + line[:1])):
        if i not in r.gables:
            m.panel(edge, a, b, low - .12, low + .05)
    for i in r.gables:
        a, b, length, d, n = r.sides[i]
        up = [(a[0] + d[0] * s, eave + h, a[1] + d[1] * s) for s, h in r.gable(i)]
        m.face(wall, up, (n[0], 0, n[1]))
        top = max(up, key=lambda p: p[1])
        for p in (up[0], up[-1]):
            m.beam(edge, tuple(v + k * out for v, k in zip(p, (n[0], 0, n[1]))),
                   tuple(v + k * out for v, k in zip(top, (n[0], 0, n[1]))), .08, .2)
    return r


def side_like(r, f):
    """The wall of a roof that looks where the frame `f` does."""
    return max(r.sides, key=lambda e: e[4][0] * f.n[0] + e[4][1] * f.n[1])


def dormers(m, r, f, spots, eave, wall, tile, half=.85, tall=1.6, back=.45):
    """Little houses on the slope over `f`, at distances along `f`."""
    a, _, _, d, n = side_like(r, f)
    shift = (f.c[0] - a[0]) * d[0] + (f.c[1] - a[1]) * d[1]
    for s in spots:
        old_houses.dormer(m, r, {'wall': wall, 'roof': tile}, a, d, n, shift + s, eave, Hole, half, tall, back, .8)


def bloom(m, c, r, mat):
    """A tuft of leaves or flowers: eight small faces."""
    x, y, z = c
    for u in (-1, 1):
        for v in (-1, 1):
            for w in (-1, 1):
                m.face(mat, [(x + u * r, y, z), (x, y + v * r, z), (x, y, z + w * r)], (u, v, w))


def balcony(m, f, s, y, half, flowers=True):
    """A slab before a tall window with an iron rail and a box of geraniums."""
    f.block(m, 'plaster_worn__ece8df', s - half, s + half, y - .16, y, -.02, .36)
    if not m.full:
        f.block(m, IRON, s - half, s + half, y + .85, y + .95, .28, .36)
        return
    rails = [(s - half + .04, .32), (s + half - .04, .32)]
    for h in (.08, .95):
        m.beam(IRON, f.p(rails[0][0], y + h, .32), f.p(rails[1][0], y + h, .32), .035)
        for a, o in rails:
            m.beam(IRON, f.p(a, y + h, 0), f.p(a, y + h, o), .03)
    n = max(4, round(half * 2 / .2))
    for k in range(n + 1):
        a = rails[0][0] + (rails[1][0] - rails[0][0]) * k / n
        m.beam(IRON, f.p(a, y, .32), f.p(a, y + .95, .32), .022)
    if flowers:
        f.block(m, 'wood_planks__a0522d', s - .3, s + .3, y + .72, y + .9, .34, .5)
        f.block(m, 'plain__4c6b34', s - .32, s + .32, y + .9, y + 1.0, .32, .52)
        for k in range(5):
            bloom(m, f.p(s - .26 + .13 * k, y + 1.02 + .04 * (k % 2), .4 + .06 * (k % 3)), .07, 'plain__a8322a')


def arched_canopy(m, f, s, half, y, deep, mat='metal_painted__453f3c'):
    """A bowed sheet over a door on two posts, scrolls in its front."""
    steps = 8 if m.full else 4
    arc = [(s - half * math.cos(k * math.pi / steps), y + half * .5 * math.sin(k * math.pi / steps)) for k in range(steps + 1)]
    for (a, ya), (b, yb) in zip(arc, arc[1:]):
        slab(m, mat, [f.p(a, ya, .02), f.p(b, yb, .02), f.p(b, yb, deep), f.p(a, ya, deep)], mat, .04)
        m.beam(IRON, f.p(a, ya, deep), f.p(b, yb, deep), .07)
    m.beam(IRON, f.p(s - half, y, deep), f.p(s + half, y, deep), .06)
    for k in range(1, steps) if m.full else ():
        m.beam(IRON, f.p(arc[k][0], y, deep), f.p(*arc[k], deep), .03)
    for u in (-1, 1):
        m.beam(IRON, f.p(s + u * half, y, .02), f.p(s + u * half, y, deep), .06)
        m.beam(IRON, f.p(s + u * half, y - 1.0, .04), f.p(s + u * half, y, deep - .2), .05)


def slotted(m, c, along, w, d, low, high, mat, cap=None):
    """A whitewashed stack with a row of flues under its cap."""
    m.box(mat, c, along, w, d, low, high)
    m.box(mat, c, along, w + .06, d + .06, high - .66, high - .58)
    n = max(3, round(w * 2 / .3))
    for k in range(n) if m.full else ():
        s = (k - (n - 1) / 2) * 2 * w / n
        m.box('plain__1c1816', (c[0] + along[0] * s, c[1] + along[1] * s), along, .07, d + .02, high - .45, high - .12)
    m.box(cap or mat, c, along, w + .12, d + .12, high, high + .1)
