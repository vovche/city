"""Shevchenka street 33 and 35: OpenStreetMap way 345897313 is one outline round two houses that touch.

Number 35, green, with the corner turret, holds the southern 28.5 m: shevchenka_35_green.py. Number 33, the northern 48 m, is a
house of the 1950s in brown and orange plaster at the corner of Petliury street. One photograph shows it, a-shev-33/00 (2016),
taken from the park on the north. Seen there and measured with a fitted camera (error under a pixel): the northern front of the
corner block, four storeys, three axes between four flat piers, three balconies with scrolled iron, panels of rough plaster, a
broad cornice that breaks forward over the piers, posts with rods on the roof edge; an orange ground floor with white joints, two
wide windows; the terrace with its wall of rubble and the stairs along it. The black board on the ground floor is left blank.

The front of the map is 11.8 m wide. Storeys would then be 4.2 m high; the cars of the photograph speak for 3.3. The model takes
the width of the map and heights of 3.6 m a storey, between the two; windows, balconies and panels of the northern front keep
their share of the width (the map may well follow the edge of the roof, 0.6 m beyond the walls on every side).

guess: the western front of the corner block (as the northern one, without balconies); the wing of three storeys between it and
number 35, copied from the neighbour Petliury 2 in the same photograph (the map says three storeys); the courtyard side with two
staircases; all roofs behind the posts; the western end of the terrace; the lawn, raised by a pad of the terrain.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from shevchenka_33_parts import Wall
from shevchenka_33_terrace import terrace
from shevchenka_33_tower import string, tower
from shevchenka_33_wing import wing
from shevchenka_35_green import LONG, green_house
from sight_kit import Sight, outline

WAY = 345897313
Y = 65.7                                                    # plinth top of number 33
Y35 = 66.27                                                 # plinth top of numbers 35 and 37, see shevchenka_35.py
SOUTH = 11.6                                                # depth of the wing where it meets number 35


def build(m, grade):
    ring = outline(WAY)
    corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    nw, ne, se = corner(513.1, -23), corner(524.8, -22.1), corner(523.7, -10.4)
    line = Wall(nw, corner(506.8, 53.4), Y, 0)              # the whole western side, both houses
    deep = math.dist(ne, se)
    sw = line.at(deep)
    a, b = line.at(line.length - LONG), line.at(line.length - LONG, -SOUTH)
    foot = min(grade(*p) for p in (nw, ne, se, sw, a, b)) - 1 - Y
    wall = lambda p, q: Wall(p, q, Y, foot)
    north = wall(ne, nw)
    tower(m, [north, wall(nw, sw), wall(sw, se), wall(se, ne)])
    wing(m, wall(sw, a), wall(a, b), wall(b, se), grade)
    string(m, [ne, nw, a], Y)
    terrace(m, north, grade)
    green_house(m, Y35)


SIGHTS = {'shevchenka-33': Sight('Будинки на вулиці Шевченка, 33 і 35', WAY, build, replaces=(WAY,), reach=45)}
