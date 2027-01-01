"""Symona Petliury street 2, OpenStreetMap way 1507514824: a house of the 1950s built against the corner block
Shevchenka 33.

One photograph shows its western end, a-shev-33/00 (2016), at the left of the corner block. Measured with the camera
fitted for shevchenka_33.py, in the same scale: three storeys, the tall window of a staircase over the door in a
stepped white frame, a panel of rough plaster between them, the next two axes of windows, rough panels under the
second floor, orange ground floor with white joints, dark plinth, band, frieze and cornice, broad posts with rods on
the roof edge, downpipe at the joint. All mouldings lie a third of a metre higher than those of number 33. The shared
wall is the eastern side of number 33: it is not drawn here. As in the photograph the front covers the outer metre of
the pier of number 33 (the outline of the map ends at the edge of that pier) and stands .35 m before it, with a short
wall, string and eaves turned back to the pier; the downpipe of number 33 ends in this roof.

guess: the axes beyond the third; a second staircase at the eastern end, as a mirror (so five axes of windows fill
the mapped length at the pitch of the photograph); the steps before the door, hidden by a car; the eastern and the
courtyard side; the hipped roof behind the posts; chimneys. The board beside the door is left out. The lawn is raised
by a pad of the terrain.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from petliury_2_parts import AHEAD, OVER, cellar, corner, cornice, courtyard, end, landing, roof, street
from shevchenka_33_parts import Wall
from sight_kit import Sight, keep_clear, outline

WAY = 1507514824
Y = 65.7                                                    # the plinth top of number 33, zero of all heights


def build(m, grade):
    ring = outline(WAY)
    near = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    nw, ne, se, sw = near(524.8, -22.1), near(548.7, -20.2), near(547.7, -8.5), near(523.7, -10.4)
    foot = min(grade(*p) for p in (nw, ne, se, sw)) - 1 - Y
    line = Wall(ne, nw, Y, foot)
    ne, nw, inner = line.at(0, AHEAD), line.at(line.length + OVER, AHEAD), line.at(line.length + OVER, -.01)
    north, east, south, west = (Wall(p, q, Y, foot) for p, q in ((ne, nw), (se, ne), (sw, se), (nw, inner)))
    street(m, north)
    corner(m, west)
    end(m, east)
    courtyard(m, south)
    cornice(m, [sw, se, ne, nw, inner], south, Y)
    roof(m, north, east, south)
    landing(m, north, grade)
    cellar(m, north, grade)
    for w in (north, east, south):
        w.solid(m, 0, w.length, 12)
    keep_clear(m, grade, [north.at(s, o) for s, o in ((0, .3), (north.length, .3), (north.length, 4), (0, 4))])


NAME = 'Будинок на вулиці Симона Петлюри, 2'
SIGHTS = {'petliury-2': Sight(NAME, WAY, build, replaces=(WAY,), reach=45)}
