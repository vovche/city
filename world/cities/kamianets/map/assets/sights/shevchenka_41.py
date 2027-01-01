"""The long yellow house with a portico at Shevchenka street 41, OpenStreetMap ways 800123012, 800120160 and
347269486.

Which ways: the map has no address. A camera fitted to 16 points of the photograph a-shev-41/00 (28 March 2013) and
set to the mapped northern corner of way 800123012 stands on the western footway of the street, its eye 1.9 m over
it. Then the shaded northern wall is 14.2 m deep (mapped 14.42), the boarded gable behind the front as wide as way
800123012 (8.65), and the pilasters of the entrance stand 24.4 m from the corner, where the map has its step of one
metre between way 800120160 (24.42) and way 347269486. The gate closes the gap to number 37. So the portico, the
blank wall and the arcade belong to the two northern ways and the entrance begins way 347269486, of which the rest
is hidden behind spruces.

The front of the entrance stands only .15 m before the arcade in the photograph, so the mapped step comes after that
bay. The foot of the columns lies 2.6 m over the street there; the ground needs the pads of site.json.

Seen: four half columns with arched blind niches between them, an entablature under corrugated sheets, an attic with
a gable in the middle, a brown foot, a white frieze and a parapet at the corner, a blank wall, a low arcade, the
pilasters of the entrance, orange steel gates by a pier, a concrete wall that holds a terrace over the street.
guess: the southern house beyond its door (tall arched windows after the niches, a height of 7 m after a sunlit
patch between the branches), the eastern sides, the outbuildings of the yard, the slopes of the roofs, the stairs
opposite the door, the southern end of the terrace. Left out: the street plate, scribbles on the gate, the spruces
before the arcade. Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from lesi_38_parts import Wall
from shevchenka_41_front import BLANK, front
from shevchenka_41_hall import hall
from shevchenka_41_porch import BAY, arcade
from shevchenka_41_roof import DEEP, NORTH, behind, east, eaves, main, north, seams, wing
from shevchenka_41_yard import yard
from sight_kit import Sight, outline, walls

WAY, NORTHERN, MIDDLE = 347269486, 800123012, 800120160
Y = 66.55                                                   # the foot of the columns


def near(ring, x, z):
    return min(ring, key=lambda p: math.dist(p, (x, z)))


def build(m, grade):
    m.zero = Y
    ring = walls(WAY)
    corner, joint = near(outline(NORTHERN), 500.5, 109.8), near(outline(MIDDLE), 499.4, 134.2)
    line = Wall(corner, joint, Y)
    end = BAY                                               # up to the wall of the southern house
    f = Wall(corner, line.at(end), Y)
    side = Wall(f.at(0, -DEEP), f.at(0), Y)
    back = Wall(f.at(end, -DEEP), f.at(0, -DEEP), Y)
    front(m, f, side, end)
    arcade(m, f, BLANK, end)
    f.solid(m, 0, BLANK, -3, 5)
    main(m, f, end)
    eaves(m, f, 9.55, end)
    seams(m, f, end)
    behind(m, f)
    north(m, side)
    east(m, back, end)
    hall(m, f, near(ring, 498.4, 134.4), near(ring, 496.7, 169.8), near(ring, 516.5, 170.7))
    a, b = near(ring, 514.3, 127.3), near(ring, 521.35, 127.6)
    c, d = near(ring, 527.1, 133), near(ring, 526.65, 143.3)
    w = Wall(b, a, Y)                                       # its northern side
    wing(m, [a, w.at(w.length, -15.5), w.at(0, -15.5), b], 66.1, 3.7)
    v = Wall(d, c, Y)
    wing(m, [v.at(v.length, -5.9), v.at(0, -5.9), d, c], 66.6, 3.0)
    yard(m, f, grade)


SIGHTS = {'shevchenka-41': Sight('Будинок з портиком на вулиці Шевченка, 41', WAY, build,
                                 replaces=(WAY, NORTHERN, MIDDLE), reach=40)}
