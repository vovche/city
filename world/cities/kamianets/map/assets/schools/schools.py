"""School descriptions: `seen` ones follow photographs (seen.py), the others are a typical school."""
from copy import deepcopy

from seen import lyceum, school1, school11, school5, school8, school9, special, sport

TYPICAL = dict(wall='brick_silicate__d2cbb9', roof='flat', frame='metal_painted__e9e9e4',
               bay=3.0, window=[1.9, 1.9], sill=.9, storey=3.3, panes=[3, .72],
               doors=[dict(edge='longest', s=.5, kind='main', canopy=True, columns=2)])


def entry(name, osm, storeys, seen=False, **changes):
    return dict(name=name, osm=osm, seen=seen, spec={**deepcopy(TYPICAL), 'storeys': storeys, **changes})


SCHOOLS = {
    'school-1': entry('Школа №1', ['way', 193652307], 4, seen=True, **school1()),
    'gymnasium-2': entry('Гімназія №2', ['way', 274377143], 3),
    'school-3': entry('Школа №3', ['way', 348920527], 3),
    'school-5': entry('Школа №5', ['way', 347993370], 4, seen=True, **school5()),
    'school-8': entry('Школа №8', ['way', 103475055], 2, seen=True, **school8()),
    'school-9': entry('Школа №9', ['relation', 2615551], 4, seen=True, **school9()),
    'school-11': entry('Школа №11', ['way', 513935346], 2, seen=True, **school11()),
    'school-13': entry('Школа №13', ['way', 274499795], 3),
    'school-14': entry('Школа №14', ['way', 345905373], 4),
    'lyceum': entry('Ліцей', ['way', 194271674], 3, seen=True, **lyceum()),
    'special-school': entry('Спеціальна школа', ['way', 274500306], 3, seen=True, **special(True)),
    'special-school-22': entry('Спеціальна школа, корпус 22', ['way', 1418034959], 3, seen=True, **special(False)),
    'sport-school': entry('Спортивна школа', ['way', 345899408], 2, seen=True, **sport()),
}

# The same house stands on the map as ../sights/shevchenka-24: this model is kept, but not placed.
SUSPENDED = {'school-8'}
