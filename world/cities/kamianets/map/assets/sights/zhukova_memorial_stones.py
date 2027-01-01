"""Tombstones of the New Jewish cemetery after photographs c12-zhuk-33/00, 04 and 05: plain shapes without epitaphs."""
import math

from sight_kit import lathe, shade, triangulate


class Stone:
    """A stone at c, its face along the azimuth `look`, leaning back: at(s, h, o) is to the right, up and out."""

    def __init__(self, m, grade, c, look, lean=0.0, tilt=0.0):
        a = math.radians(look)
        self.m, self.c, self.lean, self.tilt = m, c, lean, tilt
        self.n, self.y = (math.sin(a), -math.cos(a)), grade(*c)
        self.d = (self.n[1], -self.n[0])

    def at(self, s, h, o):
        s, o = s + h * self.tilt, o - h * self.lean
        return (self.c[0] + self.d[0] * s + self.n[0] * o, self.y + h, self.c[1] + self.d[1] * s + self.n[1] * o)

    def prism(self, mat, ring, o0, o1):
        """A figure [(s, h), ...] with its points in order, from o0 behind to o1 before."""
        n, d = self.n, self.d
        middle = [sum(p[k] for p in ring) / len(ring) for k in (0, 1)]
        for tri in triangulate(ring):
            self.m.face(mat, [self.at(s, h, o1) for s, h in tri], (n[0], 0, n[1]))
            self.m.face(mat, [self.at(s, h, o0) for s, h in tri], (-n[0], 0, -n[1]))
        for a, b in zip(ring, ring[1:] + ring[:1]):
            out = [(a[k] + b[k]) / 2 - middle[k] for k in (0, 1)]
            self.m.face(mat, [self.at(*a, o0), self.at(*b, o0), self.at(*b, o1), self.at(*a, o1)],
                        (d[0] * out[0], out[1], d[1] * out[0]))

    def stop(self, half, deep, high):
        if high > .45:
            along = [(self.c[0] + self.d[0] * s, self.c[1] + self.d[1] * s) for s in (-half, half)]
            self.m.solid(*along, deep / 2, self.y - .4, self.y + high)


def arch_stone(m, grade, c, look, wide, high, deep, mat, lean):
    """A slab with a round head, a darker sunken field on its face."""
    t, r = Stone(m, grade, c, look, lean), wide / 2
    turn = lambda r, top, a: (r * math.cos(a), top - r * .5 + r * .5 * math.sin(a))
    head = lambda r, top, n: [turn(r, top, math.pi * k / n) for k in range(n + 1)]
    t.prism(mat, [(-r, -.4), (r, -.4), *head(r, high, 8 if m.full else 3)], -deep / 2, deep / 2)
    if m.full and high > .7:
        ring = [(-r + .05, .05), (r - .05, .05), *head(r - .05, high - .06, 8)]
        for tri in triangulate(ring):
            m.face(shade(mat, .85), [t.at(s, h, deep / 2 + .02) for s, h in tri], (t.n[0], 0, t.n[1]))
    t.stop(r, deep, high)


def block_stone(m, grade, c, look, wide, high, deep, mat, lean):
    """A broken, sunken slab."""
    t, r = Stone(m, grade, c, look, lean, lean * .3), wide / 2
    ring = [(-r, -.4), (r, -.4), (r * .97, high * .8), (r * .3, high), (-r * .5, high * .93), (-r, high * .7)]
    t.prism(mat, ring, -deep / 2, deep / 2)
    t.stop(r, deep, high)


def trunk_stone(m, grade, c, look, high, mat):
    """A felled tree in stone: a rough trunk on roots, lopped boughs, a small tablet on its breast."""
    k = high / 1.6
    y = grade(*c)
    rows = [(.2, -.4), (.24, 0), (.2, .12), (.14, .3), (.15, .5), (.11, .62), (.125, .9), (.1, 1.1), (.12, 1.35),
            (.1, 1.58), (.01, 1.6)]
    lathe(m, mat, c, y, [(r * k, h * k) for r, h in rows], 7)
    t = Stone(m, grade, c, look)
    w = .17 * k
    tablet = ((-1, .84), (-.6, .74), (.6, .74), (1, .84), (1, 1.1), (.6, 1.2), (-.6, 1.2), (-1, 1.1))
    t.prism(shade(mat, 1.15), [(s * w, h * k) for s, h in tablet], .05, .19 * k)
    for s, h in ((-1, .45), (1, .6), (1, 1.4)) if m.full else ():
        m.beam(shade(mat, .9), t.at(s * .08 * k, h * k, 0), t.at(s * .21 * k, (h + .09) * k, .03), .09 * k)
    t.stop(.22, .44, high)


def scroll_stone(m, grade, c, look, mat):
    """The leaning stone with two scrolls on its head, a dark niche below and a carved oval in it."""
    t = Stone(m, grade, c, look, .05, .1)
    t.prism(mat, [(-.28, -.4), (.28, -.4), (.25, 1.05), (-.25, 1.05)], -.16, .16)
    head = ((.24, 1.05), (.3, 1.12), (.3, 1.24), (.1, 1.33))
    t.prism(mat, [*head, *((-s, h) for s, h in head[::-1])], -.18, .18)
    if m.full:
        dark = shade(mat, .5)
        turns = [math.pi * k / 6 for k in range(12)]
        circle = lambda x, y, r, q: [(x + r * math.cos(a), y + r * q * math.sin(a)) for a in turns]
        for s in (-.22, .22):
            t.prism(shade(mat, .9), circle(s, 1.14, .1, 1), -.2, .21)
            t.prism(shade(mat, .7), circle(s, 1.14, .05, 1), .2, .24)
        t.prism(dark, [(-.21, .1), (.21, .1), (.2, .62), (-.2, .62)], .1, .18)
        t.prism(shade(mat, .75), [(-.21, .68), (.21, .68), (.2, 1.0), (-.2, 1.0)], .1, .18)
        t.prism(shade(mat, 1.1), circle(.09, .36, .11, 1.9), .1, .22)
        t.prism(shade(mat, .8), circle(.09, .36, .07, 2.1), .1, .245)
    t.stop(.28, .36, 1.33)


def obelisk(m, grade, c, half, high, block, mat):
    """A four-sided pillar that narrows to a blunt point, on a square block of height `block`."""
    y = grade(*c)
    d = (1.0, 0.0)
    m.box(mat, c, d, half + .11, half + .11, y - .4, y + .1)
    m.box(mat, c, d, half + .05, half + .05, y + .1, y + block)
    rows = ((half, block), (half * .55, high - .09), (.02, high))
    for (r0, h0), (r1, h1) in zip(rows, rows[1:]):
        for (p, q), out in zip((((-1, -1), (1, -1)), ((1, -1), (1, 1)), ((1, 1), (-1, 1)), ((-1, 1), (-1, -1))),
                               ((0, -1), (1, 0), (0, 1), (-1, 0))):
            at = lambda s, r, h: (c[0] + s[0] * r, y + h, c[1] + s[1] * r)
            m.face(mat, [at(p, r0, h0), at(q, r0, h0), at(q, r1, h1), at(p, r1, h1)], (out[0], .15, out[1]))
    m.solid((c[0] - half, c[1]), (c[0] + half, c[1]), half, y - .4, y + high)
