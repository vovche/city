"""What the models of the Old Town share: a frame along a wall, statues, balustrades, lanterns.

Faces, openings and export come from ../old-castle (castle_kit, castle_parts, castle_glb), houses
from the generator (tools/world-builder/map/generator/old_houses.py). Map metres throughout.
"""
import math
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE.parent / 'old-castle'), str(HERE.parents[5] / 'tools/world-builder/map/generator')]
sys.path.append(str(HERE.parent / 'sights'))       # last: only sky.py is wanted

from castle_kit import DOWN, UP, Hole, Mesh, triangulate  # noqa: E402,F401
from castle_parts import annulus, ball, circle, ring  # noqa: E402,F401
from old_roofs import edges  # noqa: E402
from sky import crucifix, drawn, knit, pole, thread  # noqa: E402,F401

STATUE, PALE = 'stone_plinth__b9b09a', 'stone_plinth__cdc7b7'
WHITE, GLASS = 'plaster_worn__e9e5da', 'glass__20282e'
IRON, GOLD = 'metal_painted__1d1e20', 'metal_painted__d8a63a'
RUBBLE, LAMP = 'stone_rubble__9a9282', 'plain__f1ead0'
FAR = 'far'


class Frame:
    """A wall line: `at(s, o)` is `s` metres from its middle to the right and `o` metres out."""

    def __init__(self, a, b):
        self.a, self.b, self.length = a, b, math.dist(a, b)
        self.d = ((b[0] - a[0]) / self.length, (b[1] - a[1]) / self.length)
        self.n = (-self.d[1], self.d[0])
        self.out = (self.n[0], 0.0, self.n[1])
        self.c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)

    def at(self, s, o=0.0):
        return self.c[0] + self.d[0] * s + self.n[0] * o, self.c[1] + self.d[1] * s + self.n[1] * o

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, y, z

    def wall(self, m, mat, s0, s1, y0, y1, o=0.0, holes=()):
        m.panel(mat, self.at(s0, o), self.at(s1, o), y0, y1, holes)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        """A box between two distances from the wall."""
        m.box(mat, self.at((s0 + s1) / 2, (o0 + o1) / 2), self.d, (s1 - s0) / 2, (o1 - o0) / 2, y0, y1, bottom=m.full)

    def shape(self, m, mat, outline, o, deep=0.0):
        """A flat figure [(s, y), ...] on the wall, `deep` metres thick."""
        for tri in triangulate(outline):
            m.face(mat, [self.p(s, y, o) for s, y in tri], self.out)
            if deep:
                m.face(mat, [self.p(s, y, o - deep) for s, y in tri], tuple(-k for k in self.out))
        if deep:
            turn = 1 if sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(outline, outline[1:] + outline[:1])) > 0 else -1
            for (s0, y0), (s1, y1) in zip(outline, outline[1:] + outline[:1]):
                side = ((y1 - y0) * turn, (s0 - s1) * turn)
                m.face(mat, [self.p(s0, y0, o), self.p(s1, y1, o), self.p(s1, y1, o - deep), self.p(s0, y0, o - deep)],
                       (self.d[0] * side[0], side[1], self.d[1] * side[0]))


def wall_to(ring, side):
    """The longest wall that looks towards a direction (x, z)."""
    a, b = max(edges(ring), key=lambda e: e[2] * max(0.0, e[4][0] * side[0] + e[4][1] * side[1]) ** 2)[:2]
    return Frame(a, b)


def lathe(m, mat, c, y, rows, sides=8, turn=0.0):
    """A turned body: rows of (radius, height above y)."""
    ring(m, mat, c, [(max(r, 0.01), y + h + k * 1e-4) for k, (r, h) in enumerate(rows)], sides if m.full else 5, turn=turn)


def statue(m, c, y, height=2.3, mat=STATUE, look=(0.0, 1.0)):
    """A standing figure in a long robe, one arm raised to the breast."""
    k = height / 2.3
    lathe(m, mat, c, y, [(.42 * k, 0), (.46 * k, .12 * k), (.36 * k, .7 * k), (.3 * k, 1.15 * k), (.36 * k, 1.55 * k),
                         (.31 * k, 1.78 * k), (.12 * k, 1.9 * k)])
    ball(m, mat, (c[0], y + 2.06 * k, c[1]), .17 * k, 8 if m.full else 5)
    if m.full:
        side = (-look[1], look[0])
        for s in (-1, 1):
            a = (c[0] + side[0] * s * .34 * k, y + 1.68 * k, c[1] + side[1] * s * .34 * k)
            b = (c[0] + side[0] * s * .4 * k + look[0] * .2 * k, y + 1.3 * k, c[1] + side[1] * s * .4 * k + look[1] * .2 * k)
            e = (c[0] + side[0] * s * .08 * k + look[0] * .4 * k, y + (1.5 if s > 0 else 1.28) * k, c[1] + look[1] * .4 * k)
            m.beam(mat, a, b, .17 * k)
            m.beam(mat, b, e, .14 * k)


def vase(m, c, y, height=1.2, mat=STATUE):
    k = height / 1.2
    lathe(m, mat, c, y, [(.26 * k, 0), (.12 * k, .2 * k), (.36 * k, .55 * k), (.34 * k, .75 * k), (.14 * k, .9 * k),
                         (.18 * k, 1.05 * k), (.02, 1.2 * k)])


def cross(m, c, y, height=1.3, mat=IRON, along=(1.0, 0.0)):
    """One piece, or the game hides its bars long before the balls beside them (see sky.py)."""
    crucifix(m, mat, c, y, along, height, [(height * .68, height * .3)], .08)


def balustrade(m, mat, a, b, y, height=1.0, post=2.4, ends=True):
    """Turned balusters between square posts, a rail on top. a and b are (x, z)."""
    f = Frame(a, b)
    h, n = f.length / 2, max(1, round(f.length / post))
    f.block(m, mat, -h, h, y + height - .16, y + height, -.14, .14)
    f.block(m, mat, -h, h, y, y + .14, -.12, .12)
    for k in range(n + 1):
        if ends or 0 < k < n:
            s = -h + f.length * k / n
            f.block(m, mat, s - .15, s + .15, y, y + height + .04, -.17, .17)
    if not m.full:
        return
    count = max(1, round(f.length / .32))
    for k in range(count):
        s = -h + f.length * (k + .5) / count
        if min(abs(s + h - f.length * j / n) for j in range(n + 1)) > .22:
            ring(m, mat, f.at(s), [(.05, y + .14), (.1, y + .34), (.05, y + .62), (.07, y + height - .16)], 5)


def lantern(m, c, y, arms=2, turn=0.0, height=4.3):
    """Cast-iron street lamp of the squares: a fluted post and lanterns on scrolls."""
    had = drawn(m)
    lathe(m, IRON, c, y, [(.2, 0), (.2, .3), (.12, .45), (.12, 1.2), (.07, 1.3), (.055, height - .9), (.09, height - .8), (.04, height - .6)])
    heads = [(c, y + height)] if arms != 2 else []
    for k in range(arms if arms > 1 else 0):
        a = turn + 2 * math.pi * k / arms
        d = (math.cos(a), math.sin(a))
        p = (c[0] + d[0] * .62, c[1] + d[1] * .62)
        m.beam(IRON, (c[0], y + height - .75, c[1]), (c[0] + d[0] * .4, y + height - .9, c[1] + d[1] * .4), .05)
        m.beam(IRON, (c[0] + d[0] * .4, y + height - .9, c[1] + d[1] * .4), (p[0], y + height - .45, p[1]), .05)
        heads.append((p, y + height - .4))
    if arms != 2:
        m.beam(IRON, (c[0], y + height - .7, c[1]), (c[0], y + height, c[1]), .06)
    for p, h in heads:
        ring(m, LAMP, p, [(.12, h), (.2, h + .42)], 4, smooth=False)
        ring(m, IRON, p, [(.25, h + .42), (.1, h + .62), (.02, h + .78)], 4, smooth=False)
        out = [(c[0] + (p[0] - c[0]) * t, y + height - v, c[1] + (p[1] - c[1]) * t) for t, v in ((0, .75), (.645, .9), (1, .45))]
        thread(m, LAMP, [(c[0], y + height - 1.75, c[1]), *(out if p != c else [(c[0], h, c[1])])])
    knit(m, had, IRON, LAMP)                # post, arms and roofs, or the lamps hang in the air from afar (see sky.py)
