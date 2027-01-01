"""The yard of the Armenian church stands level behind its street wall while the street falls; the terrain of the game is a
slope there. `level` is the height of the yard: a lawn at 54 m where the terrain is lower. Worn walls come from ../ramparts."""
import math
import sys

from sight_kit import HERE, Frame
sys.path.append(str(HERE.parent / 'ramparts'))
from rampart_kit import chance, outward, ruin as worn  # noqa: E402,F401

LEVEL = 54.0
# The street wall of way 234868867. At its southern corner the middle of the street is 1.9 m away on the map, the roadway of the
# game is 7 m wide: the corner stands 2.3 m further into the yard, so that every face keeps 3.6 m from that middle.
NORTH_END, CORNER, HOUSE = (-53.45, 471.8), (-57.95, 490.65), (-53.0, 498.2)
WALL = Frame(NORTH_END, CORNER)                               # seen from the street, north on the left
BY_HOUSE, EAST_END = (-50.24, 496.6), (-40.0, 497.8)          # the southern edge of the lawn, until the terrain is as high
SPLIT = (-50.24, 477.0)
WEST_LAWN = [WALL.at(-5.5, -.5), WALL.at(WALL.length / 2, -.3), HOUSE, BY_HOUSE, SPLIT]           # both halves are convex
EAST_LAWN = [SPLIT, BY_HOUSE, EAST_END, (-40.0, 480.0)]
LAWN = WEST_LAWN[:4] + EAST_LAWN[2:] + [SPLIT]


def inside(x, z):
    odd = False
    for (x0, z0), (x1, z1) in zip(LAWN, LAWN[1:] + LAWN[:1]):
        if (z0 > z) != (z1 > z) and x < x0 + (z - z0) * (x1 - x0) / (z1 - z0):
            odd = not odd
    return odd


def level(grade):
    return lambda x, z: max(LEVEL, grade(x, z)) if inside(x, z) else grade(x, z)


def paved(grade):
    """The level yard for pavements: the terrain is drawn in triangles, so a square of its grid may stand over grade()."""
    ground, g = level(grade), grade.g

    def high(x, z):
        fx, fz = (x - g['x0']) / g['step'], (z - g['z0']) / g['step']
        i, j = math.floor(fx), math.floor(fz)
        u, v = fx - i, fz - j
        (a, b), (c, d) = (g['rows'][j + k][i:i + 2] for k in (0, 1))
        one = a + (b - a) * u + (d - b) * v if u > v else a + (d - c) * u + (c - a) * v
        two = a + (b - a) * u + (c - a) * v if u + v < 1 else d + (c - d) * (1 - u) + (b - d) * (1 - v)
        return max(ground(x, z), one, two)
    return high


def ruin(m, path, thick, high, grade, mat, holes=None, lean=0.0, level=False, north=False):
    """A worn wall; its openings look into the yard of the church, `north` from a wall on the northern side."""
    beyond = (path[0][0], path[0][1] - 60) if north else (60, 470)
    worn(m, outward(path, beyond), thick, high, grade, mat, holes, lean, level=level)
