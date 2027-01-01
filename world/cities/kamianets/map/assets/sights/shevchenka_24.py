"""The school at Shevchenka street 24, a former grammar school of two storeys, OpenStreetMap way 103475055.

The street front: photograph a-shev-24/00, the same as s8/02 (16 May 2014). A camera fitted to its lines
and corners (2 pixels of error) stands at 509.9, -315.4 and looks at the northern corner of the mapped street front: so
the front seen is the
eastern wall, 39.04 m, and the sunny ochre side with the gate is the northern one. Axes from the north: 3, then a
middle 21.3 m wide and half a metre forward with 1 + 3 + 1, then 3 again (s8/01, 8 March 2018, frontal); the southern
wing is 8.1 m long against 9.6 m. Ground storey to 5.0 m, windows 1.35 x 2.15 m; upper storey to 9.9 m, windows
1.2 x 2.2 m; cornice 11.15 m; attic
13.1 m over the foot of the white base.
On the northern side: axes every 2.37 m, the fifth is a pair of niches, a bare brick cornice, a zinc pipe, the
paint of the ground storey washed off near the corner (shevchenka_24_worn.py).
White plastic windows there: axes 1 to 4, 6 and 7 above, 6 and 7 below (s8/04, 19 May 2016).
The olive walls to the yard: photograph s8/03 (25 May 2015), see shevchenka_24_west.py, _court.py and _iron.py; two
low brick chimneys over the south wing and a ruined stack at the inner corner show there too. Over the street front only
the northern wing has a dormer (s8/01).
guess: the northern side west of its seventh axis, the southern wall and the west end of the south wing, the storey in
the plinth where the ground falls, the roof, the southern steps. Plates, boards and the flag: shevchenka_24_signs.py.
Left out: aerials, traffic signs on posts, a bin.
The terrain falls 3.5 m along the front where the photograph shows about 1.1 m; a pad makes a terrace before the
house. Another pad levels the yard half a metre under the foot of the white base, as in s8/03.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

import shevchenka_24_iron as iron
from shevchenka_24_court import PIPES, north_of_notch, notch_end, south_wing, west_end_south
from shevchenka_24_front import LONG, NORTH, SOUTH, STEP, front, storeys
from shevchenka_24_kit import GUTTER, SIDE, TIN, TOP, Wall, pipe
from shevchenka_24_iron import fire_stair, ladder
from shevchenka_24_porch import porch
from shevchenka_24_signs import signs
from shevchenka_24_top import EAVES, PITCH, attic, chimney, dormer, roof, ruined_stack
from shevchenka_24_west import west_end
from shevchenka_24_worn import worn
from shevchenka_24_yard import yard
from sight_kit import Sight, shade, walls

WAY = 103475055
ZERO = 64.45                                                # the foot of the white base
PATCH, DRAIN = 'plaster_worn__a9a198', 'metal_painted__a5afb6'
NORTH_AXES = tuple(2.12 + 2.365 * k for k in range(15))
NICHE = NORTH_AXES[4]


def rows(length):
    """Axes of the windows on a wall no photograph shows, in the rhythm of the northern side."""
    count = max(1, round((length - 1.4) / 2.4))
    step = min(2.45, (length - 1.4) / count)
    return [length / 2 + step * (k - (count - 1) / 2) for k in range(count)]


def cellar(w, axes, grade, door=None):
    """Windows in the plinth where the ground lies deep enough: (axes, sill, head)."""
    deep = {c: max(grade(*w.at(c + k, .3)) for k in (-.7, .7)) - w.y for c in axes}
    found = [c for c in axes if deep[c] < -3.0 and c != door]
    return (found, -2.35, -.75) if found else None


def side(m, a, b, mitre, grade, axes=None, way_in=False, **more):
    w = Wall(a, b, ZERO)
    foot = min(grade(*w.at(w.length * k / 8, .2)) for k in range(9)) - ZERO - .9
    axes = rows(w.length) if axes is None else axes
    storeys(m, w, SIDE, axes, foot, mitre,
            cellar=cellar(w, axes, grade, axes[len(axes) // 2] if way_in else None), **more)
    w.moulding(m, TIN, GUTTER, 0, w.length, mitre)
    return w


def northern(m, ring, grade):
    """The side to the gate: pilasters at the corner, niches, repairs of the plaster, a zinc pipe."""
    w = side(m, ring[0], ring[1], (1, 1), grade, NORTH_AXES, pairs=((.06, .55, .72, 1.2),), blind=(NICHE,),
             plastic=NORTH_AXES[:4] + NORTH_AXES[5:7], new=NORTH_AXES[5:7])
    for s in (10.45, 28.6):
        pipe(m, w, s, grade(*w.at(s, .4)) - ZERO, shade(TIN, .75))
    worn(m, w)
    if m.full:
        for s, wide, y, high in ((13.9, .75, 10.21, .28), (8.6, .5, 8.95, .55), (17.6, .9, 4.5, .4)):
            w.shape(m, PATCH, [(s - wide, y), (s + wide * .8, y + .03), (s + wide, y + high * .6), (s + .1, y + high),
                               (s - wide * .8, y + high * .7)], .022)
    return w


def ordered(ring):
    """The eight corners from the north-eastern one, counted against the clock of the map: west first."""
    first = min(range(len(ring)), key=lambda k: math.dist(ring[k], (485.01, -292.09)))
    return ring[first:] + ring[:first]


def courtyard(m, corners, grade):
    """The five olive walls from the drive round the yard to the end of the south wing, and what stands before them."""
    west, north, end, south, last = [Wall(a, b, ZERO) for a, b in zip(corners, corners[1:])]
    west_end(m, west, grade)
    north_of_notch(m, north, grade)
    notch_end(m, end, grade)
    south_wing(m, south, grade)
    west_end_south(m, last, grade)
    ladder(m, end, grade)
    fire_stair(m, south, grade)
    iron.porch(m, south, grade)
    drains = (west, 0, -1), (west, west.length, 1), (end, end.length - .3, 0), *((south, s, 0) for s in PIPES)
    for w, s, corner in drains:
        pipe(m, w, s, grade(*w.at(s, .4)) - ZERO, DRAIN, corner)


def solids(m, line, ring, y):
    points = [line(LONG), line(SOUTH), line(SOUTH, STEP), line(NORTH, STEP), line(NORTH), line(0)]
    for a, b in [*zip(points, points[1:]), *zip(ring, ring[1:])]:
        if math.dist(a, b) > .1:
            w = Wall(a, b, y)
            w.solid(m, 0, w.length, -8.5, 11, -.3 if w.length > 1 else 0, .4 if w.length > 1 else .3)


def build(m, grade):
    ring = ordered(walls(WAY))
    ne, nw, j1, j2, j3, j4, sw, se = ring
    d = [(se[k] - ne[k]) / math.dist(se, ne) for k in (0, 1)]
    line = lambda t, o=0.0: (ne[0] + d[0] * t + d[1] * o, ne[1] + d[1] * t - d[0] * o)
    foot = min(grade(*line(t, .5)) for t in range(0, 40, 3)) - ZERO - 1
    middle = front(m, line, ZERO, foot, grade)
    attic(m, middle)
    porch(m, middle, grade)
    north = northern(m, ring, grade)
    courtyard(m, (nw, j1, j2, j3, j4, sw), grade)
    south = side(m, sw, se, (1, 1), grade, rich=False)
    for w, s in ((south, 17.5), (south, 35.7)):
        pipe(m, w, s, grade(*w.at(s, .4)) - ZERO, shade(TIN, .75))
    eaves = ZERO + TOP + .18
    west = lambda z: (463.26, z)
    wings = [ne, nw, j1, (484.83, -276.76)], [(484.74, -267.8), j4, sw, se]
    roof(m, (*wings, [ne, se, west(se[1] - .2), west(ne[1] - .1)]), eaves)
    street = Wall(line(LONG), line(0), ZERO)
    for w, at in ((street, (LONG - 5.6,)), (north, (8.2, 13.1, 25.5))):
        for s in at:
            dormer(m, w, s, TOP + .18 + PITCH * (EAVES + 1.1 - .12))
    for x in (447.5, 441.3):
        chimney(m, (x, -266.4), (1, 0), eaves + .3, eaves + 2.15, .8)
    ruined_stack(m, 465.3, eaves)
    yard(m, ZERO, grade, ring)
    signs(m, line, north, ZERO)
    solids(m, line, ring, ZERO)


SIGHTS = {'shevchenka-24': Sight('Школа, колишня гімназія на вулиці Шевченка, 24', WAY, build,
                                 replaces=(WAY,), reach=45)}
