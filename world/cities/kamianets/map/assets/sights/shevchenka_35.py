"""Shevchenka street 37 with its wrought iron gate towards number 35, OpenStreetMap way 345897311. State of 2016 and 2017.

The way holds number 37 alone: its mapped 32.86 m carry the whole front of the photographs a-shev-37/03 (2016) and a-ohi-20a/04
(2017), one window, four, the porch, four, one, with two pixels of error. The gate of a-shev-37/00 to 02 (2014 to 2017) closes
the gap to the southern wall of way 345897313; so number 35 is the southern end of that way, see shevchenka_35_green.py.

A long house of one storey: cream blocks with painted joints, white mouldings, a brown plinth, wine red windows under flat
arches, white niches, posts and iron railings on the parapet, an arched brown door under a curved gable. Sides yellow. A level
terrace with a rubble wall, stairs, a lawn with a flower bed. Zero of all heights: the plinth top. The terrain is levelled to the
terrace by a pad. By the map this house stands 3.4 m nearer to the street than number 35, by the photographs both are in line:
the gate begins at the corner of number 37, as there, and turns back towards the corner of number 35; a short plastered wall
fills what the map has too much. Left out: the name board, the flag, house numbers, the crooked spruce before the house.
guess: the back, the southern side, two windows of the yellow side, the slope of the roof, the southern end of the terrace, the
short wall beside the gate.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from shevchenka_35_front import DEEP, LONG, house
from shevchenka_35_gate import WIDTH, gate, pier
from shevchenka_35_parts import Wall
from shevchenka_35_porch import porch
from shevchenka_35_yard import solids, yard
from sight_kit import Sight, keep_clear, walls

WAY = 345897311
TERRACE = 65.55                                             # the pad of the terrain
Y = TERRACE + .72
GATE = (-5.36, -3.7), (-.06, -.36)                          # where its line meets the southern wall of number 35 and this house


def build(m, grade):
    ring = walls(WAY)
    corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    f = Wall(corner(502.9, 58.5), corner(500.1, 91.3), Y, min(grade(*p) for p in ring) - 1 - Y)
    at = f.at
    corners = [at(LONG), at(LONG, -DEEP), at(0, -DEEP), at(0)]
    south, back, north = (Wall(a, b, Y, f.foot) for a, b in zip(corners, corners[1:]))
    sides = [north, back, south]
    house(m, f, sides)
    porch(m, f)
    line = Wall(at(*GATE[0]), at(*GATE[1]), Y, f.foot)
    split = line.at(line.length - WIDTH)
    pier(m, Wall(line.at(0), split, Y, f.foot))
    gate(m, Wall(split, line.at(line.length), Y, f.foot), -.8)
    yard(m, f, grade)
    keep_clear(m, grade, [(495, 44), (509, 45), (508, 60), (494, 60)])                      # the lawn before the gate of 00
    solids(m, f, sides, line)


SIGHTS = {'shevchenka-37': Sight('Будинок на вулиці Шевченка, 37 з кованою брамою', WAY, build, replaces=(WAY,), reach=40)}
