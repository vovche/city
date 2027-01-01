"""The Franciscan monastery: four outlines on one yard in Frantsyskanska Street.

Which is which on the map (photographs C = franciscan/NN, nunnery next door = dominican-nuns/NN):
- 274560595 is mapped as a church, but is the west wing of the monastery over the canyon, 71 m of bare rubble under
  a red bent roof (C 14, 15): the photograph 03 shows that roof beyond the street gate;
- 218450999 is the church itself, its pale front with the bells stands on the street (C 03, 05, 08, 13);
- 82674998 is the half ruined house of the cells along the street and the arm north of the yard (C 06, 14);
- 274562446 is the pale house south of the church with a wing to the west (C 07; nunnery 05, 07).
C 00 and 01 (the yellow house of the bishop, number 2) stand further north, 02 is the Dominican church, 04 the church of the
nunnery, 09, 10 and 12 the church of St Catherine: none of them on these outlines, so they are not built here.
Not on the map but on the photographs: a pale ruined wall between the west wing and the church (franciscan_ruins).
Outlines © OpenStreetMap contributors, ODbL. Heights are measured on the photographs, within a metre.
"""
from franciscan_cells import cells
from franciscan_church import church
from franciscan_house import house
from franciscan_kit import Plan
from franciscan_ruins import court_stubs, west_ruin
from franciscan_west import west_wing
from franciscan_yard import yard_gates
from sight_kit import Sight

WEST, CHURCH_WAY, CELLS, HOUSE = 274560595, 218450999, 82674998, 274562446
GRID = Plan((-232.84, 51.07), (-.25889, .96591))          # corner of the west wing and the north arm
CHURCH = Plan((-221.96, 131.72), (.96854, .24888))        # north end of the front
HOME = Plan((-226.69, 151.45), (-.31634, .94865))         # north-east corner of the house


def monastery(m, grade):
    west_wing(m, GRID, grade)
    cells(m, GRID, grade)
    church(m, CHURCH, grade)
    house(m, HOME, grade)
    west_ruin(m, GRID, grade)
    court_stubs(m, GRID, grade)
    yard_gates(m, CHURCH, GRID, HOME, grade)


SIGHTS = {
    'franciscan-monastery': Sight('Францисканський монастир', WEST, monastery,
                                  replaces=(WEST, CHURCH_WAY, CELLS, HOUSE), reach=80),
}
