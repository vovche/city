"""The Armenian quarter church of Saint Nicholas on Piatnytska Street: the bell tower with the museum court north of it
(armenian_church_tower.py, _court.py), the arcade of the street, the yard walls and the ruined church (_arcade.py, _yard.py).
"""
from sight_kit import Sight
from armenian_church_tower import tower
from armenian_church_court import court
from armenian_church_arcade import arcade
from armenian_church_yard import yard


def belltower(m, grade):
    tower(m, grade)
    court(m, grade)


def church(m, grade):
    arcade(m, grade)
    yard(m, grade)


SIGHTS = {
    'armenian-belltower': Sight('Вірменська дзвіниця', 193661520, belltower, (193661520,)),
    'armenian-church': Sight('Вірменська церква Святого Миколая: аркада й руїни', 679754045, church,
                             (679754045,)),
}
