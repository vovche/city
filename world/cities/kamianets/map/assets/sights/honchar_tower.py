"""The Potters' tower (Honcharska) on the edge of the canyon, OpenStreetMap way 234868869: round, 13 m across.

Facts from photographs of 2014-2024 (scale: the 13 m of the map). The eaves are 11.9 m over the sill of the door in the
west and 22 m over the slope in the east. Towards the canyon four rows of gun loops under flat arches of pale stone,
sills 6.1, 11.1, 15.5 and 20.7 m under the eaves, every row half a step aside from the next one; under the eaves a ring of
upright slits in a thinner parapet behind a crumbled edge. In the west the same masonry curves in up to the eaves. Shingle
roof in two steps: 6.85 m, round at the eaves and eight-sided at the top, an eight-sided timber lantern of 1.2 m, a cap of
3.2 m, a vane; a stone chimney in the south-western slope. In the west a round-arched oak door behind a small timber bridge,
a walled-up window and a blank niche under a cornice above each other over it; right of it a paved yard level with the sill,
closed by an iron railing over the slope. No photograph shows a town wall that touches the tower.
guess: the yard and its railing are stretched to the 8 m the map leaves between tower and house (about 3 m in life), so the
retaining wall under the railing is up to 3 m high; which way the tower is turned (the azimuths agree between five
photographs within 5 degrees, their common zero comes from the street and the house).
"""
import math

from sight_kit import Sight
from honchar_tower_parts import chimney, lantern_and_cap, roof
from honchar_tower_wall import plants, plates, shell
from honchar_tower_yard import bridge, yard

C = (170.78, 150.72)
R = 6.5
SILL = 39.7                                               # of the door
EAVE = SILL + 11.9


def build(m, grade):
    foot = min(grade(C[0] + (R + 1) * math.cos(k * .3), C[1] + (R + 1) * math.sin(k * .3)) for k in range(21)) - 1.5
    shell(m, C, R, foot, SILL, EAVE)
    roof(m, C, EAVE)
    chimney(m, C, EAVE)
    lantern_and_cap(m, C, EAVE + 6.85)
    bridge(m, C, R, SILL, grade)
    yard(m, C, R, SILL, grade)
    if m.full:
        plants(m, C, R, EAVE)
        plates(m, C, R, SILL)
    m.round_solid(C, R, foot, EAVE)


SIGHTS = {'honchar-tower': Sight('Гончарська башта', 234868869, build, replaces=(234868869,), reach=40)}
