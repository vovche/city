"""Shared by the houses of rows_market_back.py: a plan measured along the house, rough openings, foundations."""
import math

from bastion_kit import low_ground
from pink_parts import Arch
from town_kit import Frame

HOLLOW = 'plain__1c1816'


class Plan:
    """`a` metres along the house from a corner of its outline, `b` metres to the right hand of that."""

    def __init__(self, corner, toward):
        n = math.dist(corner, toward)
        self.o, self.e = corner, ((toward[0] - corner[0]) / n, (toward[1] - corner[1]) / n)

    def at(self, a, b):
        (x, z), (u, v) = self.o, self.e
        return x + u * a - v * b, z + v * a + u * b

    def ring(self, a0, a1, b0, b1):
        return [self.at(a0, b1), self.at(a1, b1), self.at(a1, b0), self.at(a0, b0)]

    def walls(self, a0, a1, b0, b1):
        """The four walls of a rectangle: along `b1`, across `a1`, along `b0`, across `a0`."""
        r = self.ring(a0, a1, b0, b1)
        return [Frame(p, q) for p, q in zip(r, r[1:] + r[:1])]


def rough(bays, y, w, h):
    """Openings of a shell without frames, by their distance from the left end of the wall."""
    return [Arch(s, y, w, h, 0, HOLLOW, .3) for s in bays]


def raw(m, f, mat, y0, y1, holes=()):
    """A whole wall; the openings are counted from its left end."""
    for h in holes:
        h.s -= f.length / 2
    f.wall(m, mat, -f.length / 2, f.length / 2, y0, y1, 0, holes)
    m.solid(f.a, f.b, .25, y0, y1)


def foot_of(frames, grade):
    return min(low_ground(f, grade, 0, .5) for f in frames) - .8
