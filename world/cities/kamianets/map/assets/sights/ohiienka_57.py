"""Apartment house of the 1950s at the corner of Ohiienka street 57 (OpenStreetMap way 337923670) and Kniaziv
Koriatovychiv street 5 (way 337923669), one body on two outlines.

Photograph a-ohi-57/00 (May 2017, stitched) is the only one: it looks from the square at the southern front, both
outlines together, 49.7 m. The tower on the corner stands on the south of 337923670, the wing behind the recess on the
rest of it and on 337923669. From the photograph: the tower of four storeys, three axes, balconies on the middle axis
of both streets; it stands about a metre behind the wings; the wing of three storeys with thirteen axes, two curved
gables with round eyes over breaks in the cornice, four columns of balconies, tiled quoins, a cornice on consoles with
a fluted cove, an iron rail on the eaves, brick posts, stone surrounds of the windows, the shops below: grilles between
grey-brown piers and a bent fascia; a pale shop on a terrace; rose and cream plaster over rubble; two ways into
stairwells under the gables. Of the wing on Ohiienka street only the end of the cornice is seen, on the same height,
as far in front of the tower: it repeats the rhythm. Storey 3.15 m, windows 1.2 by 1.5 m (measured by the windows).
guess: the front on Ohiienka street, the northern end, the yard, the roofs, the depth of the veranda, the door of
the pale shop, the shutter taken for the door of the cream shop. Left out: signs, adverts, aerials, dishes, wires; the
turquoise and yellow of the shops are muted.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from ohiienka_57_balconies import balconies, rounded
from ohiienka_57_parts import (BAND, BRICK, CORNER, CORNICE, CROWN, EAVES, FOOT, GAP, HIGH, LOW, ROWS, TOP, UP, Wall,
                               cornice, fence, gable, pier, pipe, plane, quoin, shade, storeys)
from ohiienka_57_shops import (JOINT, ROSE, SAND, STONE, band, corner_shop, entrance, front,
                               landing_shop, pale_shop)
from sight_kit import Sight, keep_clear

WAY, SOUTH_WAY = 337923670, 337923669
CORNER_XZ, EAST_XZ, NORTH_XZ = (914.01, -155.58), (963.71, -153.99), (915.15, -190.47)
SET, INNER = 1.1, 11.0                                      # the recess of the tower, its far end
EAST, NORTH, WIDE, DEEP = 49.72, 34.91, 13.4, 10.77         # fronts and depths of the two wings
NEXT = 1.8                                                 # the neighbour in the east begins behind this
AXES = (3.4, 6.05, 8.7)
SOUTH_AXES = (13.5, 16.3, 18.75, 21.9, 25.05, 28.4, 31.1, 33.8, 36.55, 39.2, 42.3, 45.0, 47.3)
WEST_AXES = (13.5, 16.3, 18.75, 21.9, 25.05, 28.0, 30.9)
SOUTH_FRAMES = ('wwwbwwwwwbbwb', 'wwwbwwbwbbwww')              # storeys 2 and 3 of the southern wing
SLATE, SLOPE, ZINC = 'roof_slate__77736d', .2, 'metal_painted__9a9c9b'


class Plan:
    """Metres (east along the southern front, north along Ohiienka street) from the mapped south-western corner."""
    zero = 79.2

    def __init__(self):
        unit = lambda p: tuple((p[k] - CORNER_XZ[k]) / math.dist(p, CORNER_XZ) for k in (0, 1))
        self.u, self.v = unit(EAST_XZ), unit(NORTH_XZ)

    def __call__(self, u, v):
        return tuple(CORNER_XZ[k] + self.u[k] * u + self.v[k] * v for k in (0, 1))

    def wall(self, a, b):
        return Wall(self(*a), self(*b), self.zero)


def tower(m, plan):
    """Four storeys on the corner, its two plain sides over the roofs of the wings."""
    south, west = plan.wall((SET, SET), (INNER, SET)), plan.wall((SET, INNER), (SET, SET))
    axes = [u - SET for u in AXES]
    for f in (south, west):
        turned = [f.length - s for s in axes] if f is west else axes
        storeys(m, f, turned, TOP, (turned[1],), ('b', 'w', 'b'), rows=(*ROWS, HIGH))
        corner = (0, CORNER) if f is south else (f.length - CORNER, f.length)
        far = (f.length - .75, f.length) if f is south else (0, .75)
        quoin(m, f, *corner, BAND + .1, LOW)
        for a, b in (corner, far):
            quoin(m, f, a, b, 11.8, UP, joints=False)
        mitre = (1, -1) if f is south else (-1, 1)
        cornice(m, f, LOW, 0, f.length, mitre)
        balconies(m, f, ((turned[1], 1, 'warm'), (turned[1], 0, 'shop' if f is south else 'roof')))
    corner_shop(m, plan, south, west)
    north, east = plan.wall((INNER, INNER), (SET, INNER)), plan.wall((INNER, SET), (INNER, INNER))
    for f in (north, east):
        plane(m, f, BRICK, 0, f.length, 11.0, TOP)
    for f in (south, west, north, east):
        cornice(m, f, UP, 0, f.length, (1, 1), CROWN)
        fence(m, f, .9, f.length - .9, 15.05, 15.72, .2)
        pier(m, f, .02, .8, 14.95, 16.15, -.62, .1)
    if m.full:
        c = plan(INNER + .42, SET + .1)
        m.beam(ZINC, (c[0], plan.zero + 11.75, c[1]), (c[0], plan.zero + 15.0, c[1]), .12)


def ground_south(m, plan, f, grade):
    """Shops and stairwells along the southern wing."""
    at = lambda u: u - INNER
    front(m, f, 0, at(14.9), STONE, [(at(12.75), at(14.3), 1.35, 3.95, 'shut')], JOINT, past=(1, 0))
    pale_shop(m, plan, f, grade)
    low = grade(*plan(21.9, -.5)) - plan.zero + .12
    front(m, f, at(21), at(22.8), SAND, [(at(21.28), at(22.52), low, 3.2, 'door')])
    entrance(m, f, at(21.9), low)
    front(m, f, at(22.8), at(29.75), ROSE, [(at(u - .55), at(u + .55), 2.35, 3.75, 'window') for u in (25.05, 28.3)],
          shade(ROSE, .8), 1.5)
    landing_shop(m, plan, f, grade)
    low = grade(*plan(39.2, -.5)) - plan.zero + .12
    front(m, f, at(38.2), f.length, SAND, [(at(38.58), at(39.82), low, 3.45, 'iron')] + [
        (at(u - .55), at(u + .55), 2.45, 3.8, 'window') for u in (42.3, 45.0, 47.3)], shade(SAND, .75), 1.7, (0, 1))
    entrance(m, f, at(39.2), low, portal=False)


def ground_west(m, plan, f, grade):
    """guess: a plain rusticated storey with windows, the way into the stairwell under the gable."""
    at = lambda v: NORTH - v
    low = grade(*plan(-.5, 21.9)) - plan.zero + .12
    front(m, f, 0, f.length, SAND, [(at(22.52), at(21.28), low, 3.3, 'door')] + [
        (at(v + .55), at(v - .55), 2.35, 3.75, 'window') for v in WEST_AXES if v != 21.9],
          shade(SAND, .75), 1.75, (1, 1))
    entrance(m, f, at(21.9), low)


def upper(m, f, axes, doors, gables, frames, mitre):
    """Two storeys of a wing on the street, its cornice broken under each gable."""
    storeys(m, f, axes, EAVES, doors, frames)
    start = 0
    for g in (*gables, None):
        end = f.length if g is None else g - GAP
        cornice(m, f, LOW, start, end, (mitre[0] if start == 0 else 0, mitre[1] if g is None else 0))
        fence(m, f, start + (1.25 if start else .9), end - (1.25 if g else .9), 11.72, 12.4)
        if g is not None:
            gable(m, f, g)
            start = g + GAP


def wings(m, plan, grade):
    """Both wings on the streets with the short returns beside the tower."""
    south, west = plan.wall((INNER, 0), (EAST, 0)), plan.wall((0, NORTH), (0, INNER))
    axes = [u - INNER for u in SOUTH_AXES]
    upper(m, south, axes, (axes[1], axes[5], axes[7], axes[11]), (axes[3], axes[9]), SOUTH_FRAMES, (1, 1))
    ground_south(m, plan, south, grade)
    balconies(m, south, ((axes[1], 1, 'brown'), (axes[5], 1, 'yellow'), (axes[5], 0, 'wine'),
                         (axes[7], 1, 'open'), (axes[7], 0, 'blue'), (axes[11], 1, 'open'), (axes[11], 0, 'open')))
    rounded(m, plan, SOUTH_AXES[1], plan.zero + 4.55, plan.zero + 5.62)
    back = [NORTH - v for v in WEST_AXES]
    upper(m, west, back, (back[1], back[5]), (back[3],), ('wwbw', 'bww'), (1, 1))
    ground_west(m, plan, west, grade)
    balconies(m, west, ((back[1], 1, 'open'), (back[1], 0, 'open'), (back[5], 1, 'brown'), (back[5], 0, 'open')))
    a, b = plan.wall((INNER, SET), (INNER, 0)), plan.wall((0, INNER), (SET, INNER))
    for f, mitre in ((a, (-1, 1)), (b, (1, -1))):
        plane(m, f, BRICK, 0, f.length, BAND, EAVES)
        plane(m, f, STONE, -.06 * (f is b), f.length + .06 * (f is a), FOOT, BAND, .06)
        cornice(m, f, LOW, 0, f.length, mitre)
        s = .55 if f is a else 0
        pier(m, f, s, s + .55, 11.7, 12.62, -.75, .05)
    for f, s in ((south, 0), (south, south.length - CORNER), (west, 0), (west, west.length - CORNER)):
        quoin(m, f, s, s + CORNER, BAND + .1, LOW)
    band(m, south, 1.7, south.length, (0, 1))
    band(m, west, 0, west.length, (1, 0))
    for f, s in ((south, 3.6), (south, 18.75), (south, 35.25), (west, 8.4), (west, 19.9)):
        low = 1.35 if s == 3.6 else grade(*f.at(s, .4)) - plan.zero       # the first one ends over the steps
        pipe(m, f, s, 11.72, low, .09)


def ends(m, plan, grade):
    """guess: the northern end and the yard in the same brick without surrounds, doors of the stairwells."""
    north = plan.wall((WIDE, NORTH), (0, NORTH))
    storeys(m, north, (3.4, 6.7, 10.0), EAVES)
    front(m, north, 0, north.length, SAND, [(s - .55, s + .55, 2.35, 3.75, 'window') for s in (3.4, 6.7, 10.0)],
          shade(SAND, .75), 1.75, (1, 1))
    cornice(m, north, LOW, 0, north.length, (0, 1))
    band(m, north, 0, north.length, (1, 1))
    quoin(m, north, north.length - CORNER, north.length, BAND + .1, LOW)
    yard, back = plan.wall((WIDE, DEEP), (WIDE, NORTH)), plan.wall((EAST, DEEP), (WIDE, DEEP))
    for f, count in ((yard, 7), (back, 11)):
        axes = [f.length * (k + .5) / count for k in range(count)]
        doors = axes[3::5]
        storeys(m, f, axes, EAVES, trim=False)
        holes = [(s - .55, s + .55, 1.95, 3.45, 'window') for s in axes if s not in doors]
        for s in doors:
            low = grade(*f.at(s, .7)) - plan.zero + .12
            holes.append((s - .6, s + .6, low, low + 2.15, 'door'))
            if m.full:
                f.block(m, shade(CORNICE, .8), s - .95, s + .95, low + 2.45, low + 2.57, 0, 1.1)
                f.block(m, shade(CORNICE, .8), s - .9, s + .9, low - .9, low + .02, 0, 1.0)
        front(m, f, 0, f.length, shade(BRICK, .97), holes, past=(0, int(f is yard)))
        f.moulding(m, shade(BRICK, .9), [(.06, 4.49), (.09, 4.5), (.09, 4.54), (0, 4.6)], 0, f.length,
                   (-1, 1) if f is yard else (0, -1))
        mitre = (-1, 0) if f is yard else (0, -1)
        f.moulding(m, CORNICE, [(0, 11.2), (.2, 11.3), (.2, 11.42), (.45, 11.5), (.45, 11.7), (0, 11.76)],
                   0, f.length, mitre)
        s = .5 if f is yard else f.length - 1.2
        pipe(m, f, s, 11.7, grade(*f.at(s, .4)) - plan.zero, .09)
    east = plan.wall((EAST, 0), (EAST, DEEP))
    plane(m, east, BRICK, 0, east.length, FOOT, EAVES)
    cornice(m, east, LOW, 0, 1.6, (1, 0))
    front(m, east, 0, NEXT, SAND, [], shade(SAND, .75), 1.7, (1, 0))
    band(m, east, 0, NEXT, (1, 0))
    quoin(m, east, 0, CORNER, BAND + .1, LOW)


def roofs(m, plan):
    """guess: low slate roofs, hidden from the street by the eaves; the southern one ends at the taller neighbour."""
    y = plan.zero + 11.74
    p = lambda u, v, h=0.0: (plan(u, v)[0], y + h, plan(u, v)[1])
    v0, v1 = -.05, DEEP + .5
    ridge, rise = (v0 + v1) / 2, (v1 - v0) / 2 * SLOPE
    m.face(SLATE, [p(INNER, v0), p(EAST, v0), p(EAST, ridge, rise), p(INNER, ridge, rise)], (0, 1, 0))
    m.face(SLATE, [p(INNER, v1), p(EAST, v1), p(EAST, ridge, rise), p(INNER, ridge, rise)], (0, 1, 0))
    m.face(BRICK, [p(EAST, v0, -.02), p(EAST, v1, -.02), p(EAST, ridge, rise)], (plan.u[0], 0, plan.u[1]))
    u0, u1, n = -.05, WIDE + .5, NORTH + .05
    comb, lift = (u0 + u1) / 2, (u1 - u0) / 2 * SLOPE
    for u in (u0, u1):
        m.face(SLATE, [p(u, INNER), p(u, n), p(comb, n - (u1 - u0) / 2, lift), p(comb, INNER, lift)], (0, 1, 0))
    m.face(SLATE, [p(u0, n), p(u1, n), p(comb, n - (u1 - u0) / 2, lift)], (0, 1, 0))
    m.face(BRICK, [p(INNER, INNER, -.02), p(u1, INNER, -.02), p(INNER, INNER, (u1 - INNER) * SLOPE)],
           tuple(-k for k in (plan.v[0], 0, plan.v[1])))
    top = plan.zero + TOP + .01
    a, b = SET - .05, INNER + .05
    q = lambda u, v, h=0.0: (plan(u, v)[0], top + h, plan(u, v)[1])
    c = (a + b) / 2
    for (s, t), (u, v) in (((a, a), (b, a)), ((b, a), (b, b)), ((b, b), (a, b)), ((a, b), (a, a))):
        m.face(SLATE, [q(s, t), q(u, v), q(c, c, (b - a) / 2 * .16)], (0, 1, 0))
    for u, v, low, high in ((8.2, 3.6, TOP, 16.5), (17.5, 6.6, 12.4, 14.2), (29.7, 6.6, 12.4, 14.2),
                            (41.5, 6.6, 12.4, 14.2), (8.4, 19, 12.6, 14.4), (8.4, 28, 12.6, 14.4)):
        m.box(shade(BRICK, .9), plan(u, v), plan.u, .8, .3, plan.zero + low, plan.zero + high)
        if m.full:
            m.box(shade(BRICK, .72), plan(u, v), plan.u, .86, .36, plan.zero + high, plan.zero + high + .1, bottom=True)


def build(m, grade):
    plan = Plan()
    tower(m, plan)
    wings(m, plan, grade)
    ends(m, plan, grade)
    roofs(m, plan)
    line = ((SET, SET), (INNER, SET), (INNER, 0), (EAST, 0), (EAST, DEEP), (WIDE, DEEP), (WIDE, NORTH), (0, NORTH),
            (0, INNER), (SET, INNER))
    for a, b in zip(line, line[1:] + line[:1]):
        f = plan.wall(a, b)
        f.solid(m, 0, f.length, FOOT, 12)
    keep_clear(m, grade, [plan(*q) for q in ((-3, -4), (EAST, -4), (EAST, -1.8), (-3, -1.8))])
    keep_clear(m, grade, [plan(*q) for q in ((-3, -1), (-1.1, -1), (-1.1, NORTH), (-3, NORTH))])


SIGHTS = {'ohiienka-57': Sight('Житловий будинок на вулиці Огієнка, 57', WAY, build,
                               replaces=(WAY, SOUTH_WAY), reach=55)}
