"""The shopping centre at the corner of Lesi Ukrainky and Soborna streets, Lesi Ukrainky 30, OpenStreetMap way 337928157, as in June 2015.

Cream walls with a row of round gables before a steep wine-red roof, a square tower with a hipped cap at the corner, the word
"Фуршет" on it, tall boards, a brown basement storey to Soborna street where the ground falls, low shop windows to Lesi Ukrainky.
A screenshot of Google Street View of that year was looked at and measured, nothing of it is in the repository: its camera was found from the
two street sides of the outline (error 1 px), so what it shows is within 0.2 m.
guess: the west and north sides, the back, the flat roof, all of the east front beyond the sixth gable (a tree hides it), the
door of the shop. The boards carry pictures and words of this game: no trade marks, no faces. Outline (c) OpenStreetMap
contributors, ODbL.
"""
from boys_gymnasium_kit import guard, offset, quad
from commercial_bank_parts import Side, place, slab
from lesi_30_fronts import CREAM, EAVE, GLASS, LILAC, PLINTH, ROOF, STUCCO, east, rise, south, tower
from lesi_30_street import landing, pavement, street
from sight_kit import Sight, walls

WAY = 337928157
CORNER, NORTH = (689.4, -305.0), (690.2, -351.4)
FLOOR = 78.3
RIDGE, IN = 16.25, 1.2                                      # the steep roof: its top edge and how far it leans back


def build(m, grade):
    line = Side(CORNER, NORTH)
    spot = lambda x, z: tuple((x - CORNER[0]) * d[0] + (z - CORNER[1]) * d[1] for d in (line.d, line.n))
    ground = lambda s, o: grade(*line.at(s, o)) - FLOOR
    ring = [spot(*p) for p in walls(WAY)]
    start = min(range(len(ring)), key=lambda i: ring[i][0] ** 2 + ring[i][1] ** 2)
    ring = [(0.0, 0.0), *ring[start + 1:], *ring[:start]]     # from the corner north, then round the back
    ring = [p for a, p, b in zip([ring[-1], *ring], ring, [*ring[1:], ring[0]]) if abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 3]
    own = type(m)(m.full)
    own.south, own.east = Side(ring[-1], ring[0]), Side(ring[0], ring[1])
    if abs(ring[1][1]) > 1:
        raise SystemExit('the outline does not start along Lesi Ukrainky street')
    south(own, own.south.length, lambda w: ground(*own.south.at(own.south.length - w, 1.5)))
    east(own, own.east.length, lambda s: ground(s, 3.2))
    back(own, ring)
    cap(own, ring)
    tower(own)
    landing(own, ground)
    street(own, ground, spot)
    pavement(own, ground, spot)
    guard(own, ring, -5.0, EAVE)
    place(m, own, line, FLOOR)


def back(m, ring):
    """guess: plain walls with two rows of windows."""
    for a, b in list(zip(ring, ring[1:]))[1:]:
        f = Side(a, b)
        quad(m, f, CREAM, 0, f.length, PLINTH, EAVE, 0)
        quad(m, f, LILAC, 0, f.length, -5.0, PLINTH, 0)
        count = int(f.length / 5)
        for k in range(count):
            s = f.length * (k + .5) / count
            for y in (2.2, 7.6):
                slab(m, f, STUCCO, s - 1.1, s + 1.1, y - .1, y + 2.3, .05)
                quad(m, f, GLASS, s - 1.0, s + 1.0, y, y + 2.2, .06)


def cap(m, ring):
    """The steep roof round the house, flat on top."""
    inner = offset(ring, -IN)
    for i, a in enumerate(ring):
        j = (i + 1) % len(ring)
        b = ring[j]
        f = Side(a, b)
        m.face(ROOF, [(a[0], EAVE, a[1]), (b[0], EAVE, b[1]), (inner[j][0], RIDGE, inner[j][1]), (inner[i][0], RIDGE, inner[i][1])],
               (f.out[0], .4, f.out[2]))
        slab(m, f, STUCCO, 0, f.length, EAVE - .12, EAVE + .04, .16)
    m.lid('roof_felt__5d5a55', inner, RIDGE)


SIGHTS = {'lesi-30': Sight('Торговий центр на розі Соборної, Лесі Українки, 30, стан 2015 року', WAY, build, reach=60)}
