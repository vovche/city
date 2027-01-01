"""Parts of the houses at Lesi Ukrainky street 31a: walls with openings, windows, ribbed pilasters, roof sheets, stairs.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house.
"""
import math

from lesi_38_parts import Wall
from sight_kit import DOWN, UP, Hole, shade

GLASS, IRON = 'glass__2f3a40', 'metal_painted__2e2c2b'
PVC = 'metal_painted__dfe2e2'
STONE = 'stone_plinth__8a857c'


class Site:
    """A house by metres along (s) and out of (o) one line of the map; o is positive on its outer side."""

    def __init__(self, a, b, y):
        self.w, self.y = Wall(a, b, y), y

    def at(self, s, o):
        return self.w.at(s, o)

    def p(self, s, y, o):
        return self.w.p(s, y, o)

    def wall(self, a, b):
        """The wall from (s, o) to (s, o), left to right seen from outside."""
        return Wall(self.at(*a), self.at(*b), self.y)


def plane(m, f, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
    """A wall face `o` metres out of the line of the wall; the openings are counted from its left end."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=edge)


def curve(s0, s1, spring, rise, steps=6):
    """The arc over an opening from right to left."""
    c, r = (s0 + s1) / 2, (s1 - s0) / 2
    return [(c + r * math.cos(math.pi * k / steps), spring + rise * math.sin(math.pi * k / steps))
            for k in range(steps + 1)]


def arc(m, f, mat, inner, outer, spring, o, deep):
    """A band between two arcs, each (from, to, rise)."""
    a, b = (curve(s0, s1, spring, rise) for s0, s1, rise in (inner, outer))
    for k in range(len(a) - 1):
        f.shape(m, mat, [a[k], b[k], b[k + 1], a[k + 1]], o, deep)


def window(m, f, s0, s1, y0, y1, o=0.0, mat=PVC, arch=0.0, deep=.24, posts=(.5,), rail=None, bars=False, thick=.07):
    """A sunk window with a frame, posts at shares of its width, a crossbar; returns its opening."""
    hole = Hole((s0 + s1) / 2, f.y + y0, s1 - s0, y1 - y0, arch, back=GLASS, deep=deep)
    if not m.full:
        return hole
    back, near, t = o - deep + .012, o - deep + .1, thick
    spring = y1 - arch
    f.block(m, mat, s0, s0 + t, y0, spring, back, near)
    f.block(m, mat, s1 - t, s1, y0, spring, back, near)
    f.block(m, mat, s0 + t, s1 - t, y0, y0 + t, back, near)
    if arch:
        arc(m, f, mat, (s0 + t, s1 - t, arch - t), (s0, s1, arch), spring, near, .08)
    else:
        f.block(m, mat, s0 + t, s1 - t, y1 - t, y1, back, near)
    line = y0 + (y1 - y0) * rail if rail else None
    if rail:
        f.block(m, mat, s0 + t, s1 - t, line - .045, line + .045, back, near + .02)
    for q in posts:
        c = s0 + (s1 - s0) * q
        f.block(m, mat, c - .045, c + .045, y0 + t, line - .045 if rail else y1 - t, back, near - .005)
    if bars:
        for k in range(1, 6):
            c = s0 + (s1 - s0) * k / 6
            m.beam(IRON, f.p(c, y0 + .01, o - .06), f.p(c, y1 - .01, o - .06), .016)
        for q in (.12, .5, .88):
            y = y0 + (y1 - y0) * q
            m.beam(IRON, f.p(s0, y, o - .045), f.p(s1, y, o - .045), .016)
    return hole


def door(m, f, s0, s1, y0, y1, mat, o=0.0, arch=0.0, deep=.25, leaves=2):
    """A panelled door with one or two leaves; returns its opening."""
    if m.full:
        back = o - deep + .012
        wide = (s1 - s0) / leaves
        top = y1 - arch - .02
        for k in range(leaves):
            a = s0 + wide * k
            for q0, q1 in ((.06, .3), (.36, .62), (.68, .95)):
                f.block(m, shade(mat, 1.18), a + .1, a + wide - .1, y0 + (top - y0) * q0, y0 + (top - y0) * q1,
                        back, back + .035)
            f.block(m, shade(mat, .75), a + wide - .015, a + wide + .015, y0, top, back, back + .05)
        if arch:
            f.block(m, shade(mat, .75), s0, s1, top - .05, top + .03, back, back + .07)
        m.beam(IRON, f.p(s0 + wide - .1, y0 + 1.0, back + .06), f.p(s0 + wide - .1, y0 + 1.2, back + .06), .035)
    return Hole((s0 + s1) / 2, f.y + y0, s1 - s0, y1 - y0, arch, back=mat, deep=deep)


def pilaster(m, f, s0, s1, white, ground, top=3.3):
    """A pilaster of four ribs over a foot of eight fine ones; a heavy capital with two square blocks."""
    if not m.full:
        f.block(m, white, s0, s1, 0, top, -.02, .1)
        return
    wide = s1 - s0
    f.block(m, ground, s0, s1, 0, 2.62, -.02, .045)
    for count, y0, y1, out, share in ((4, .44, 2.62, .1, .62), (8, .0, .44, .08, .6)):
        step = wide / count
        for k in range(count):
            c = s0 + step * (k + .5)
            f.block(m, white, c - step * share / 2, c + step * share / 2, y0, y1, .03, out)
    f.block(m, white, s0 - .02, s1 + .02, 2.62, top, -.02, .115)
    for a, b in ((s0 + .02, s0 + wide * .36), (s1 - wide * .36, s1 - .02)):
        f.block(m, white, a, b, 2.98, top - .02, .1, .17)
    f.block(m, shade(white, .93), s0 + wide * .41, s1 - wide * .41, 2.82, top - .03, .1, .145)


def slab(m, mat, pts, thick=.07, under=None):
    """A roof sheet: points (x, y, z), its edges and its underside."""
    low = [(x, y - thick, z) for x, y, z in pts]
    c = [sum(p[k] for p in pts) / len(pts) for k in (0, 2)]
    m.face(mat, pts, UP)
    m.face(under or shade(mat, .7), low, DOWN)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        m.face(mat, [low[i], low[j], pts[j], pts[i]],
               ((pts[i][0] + pts[j][0]) / 2 - c[0], 0, (pts[i][2] + pts[j][2]) / 2 - c[1]))


def steps(m, mat, site, a, b, half, y0, y1, rise=.17):
    """Concrete stairs with an open underside from (s, o) a at y0 up to b at y1; y counts from the zero of the site."""
    f = Wall(site.at(*a), site.at(*b), site.y)
    count = max(1, round((y1 - y0) / rise)) if m.full else 3
    run, up = f.length / count, (y1 - y0) / count
    for k in range(count):
        top = y0 + up * (k + 1)
        f.block(m, mat, run * k, run * (k + 1) + .02, top - up - .06, top, -half, half)
    m.beam(shade(mat, .85), f.p(-.05, y0 - .06, 0), f.p(f.length, y1 - .06 - up, 0), half * 2 - .04, .2)
    m.deck(half, (*site.at(*a), site.y + y0), (*site.at(*b), site.y + y1))


def rail(m, site, points, high=.95, posts=1.3):
    """Two iron bars on posts along (s, o, y of the floor)."""
    mat = 'metal_painted__9a9fa1'
    for a, b in zip(points, points[1:]):
        for h in (high, high * .5):
            m.beam(mat, site.p(a[0], a[2] + h, a[1]), site.p(b[0], b[2] + h, b[1]), .045 if m.full else .07)
        count = max(1, round(math.dist(a[:2], b[:2]) / posts))
        for k in range(count + 1):
            s, o, y = (p + (q - p) * k / count for p, q in zip(a, b))
            m.beam(mat, site.p(s, y - .05, o), site.p(s, y + high, o), .045)
