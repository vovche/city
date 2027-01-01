"""The corner house at Lesi Ukrainky street 34, OpenStreetMap way 345897307: two storeys, the north-east corner cut off.

Photographs: a-lesi-34/00 (2016) is the state built here, 01 (2014) shows the same walls from nearer. Cameras were fitted to
both together on the mapped sides of 21.05 and 14.63 m, the openings come out within a few pixels: the cut takes 2.0 m off
each side and is 2.83 m wide. Zero of the heights is the top of the stone plinth: ground floor windows .46 to 2.77 m, the
white belt with teeth at 4.0, upper windows 4.8 to 7.0, eaves at 8.8, attic wings 10.1, the rounded crown over the cut 11.2 m.
Ground floor: brick painted dark red, white wedge lintels with stepped keystones, white reveals. Upper floor: bare brick,
fanned lintels, diamonds, white blocks in the flat piers, a cornice of corbelled courses under a white strip. North side:
four windows. East side: windows (the last one below has a white plastic frame), then two white arches with a door under a
second balcony at the southern end; behind the leaves the balcony is a closed dark mass, no scrollwork.
guess: windows 4 and 5 of the east side upstairs and the fourth below, the boarded railing of the second balcony (trees hide
them), the south side and the side to the yard, the southern and western slopes of the roof.
Left out: signs, letters of the shop board, plaques, cash machines, wires; the street door is drawn shut, as in 01.
Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_34_corner import attic, balcony, closed_balcony, corner
from lesi_34_parts import (BRICK, CUT, DARK, FOOT, FRAME, IRON, PAINT, PLINTH, PVC, STONE, WHITE, WING_E,
                           WING_N, ZINC, Wall, arch, belt, cornice, courses, diamond, ground_window, lintel, pier, upper_window)
from lesi_34_roof import roof
from sight_kit import Sight, shade, walls

WAY = 345897307
Y = 68.85                                                   # the top of the plinth
MITRE = .4142                                               # mouldings round the blunt corners of the cut
EAST = (3.35, 6.0, 9.0, 11.8, 14.6)                         # middles of the windows, metres from the uncut corner
EAST_PIERS = ((4.2, 5.12), (7.16, 7.92), (10.0, 10.8), (12.83, 13.58), (15.55, 16.3), (20.5, 21.05))
PLASTIC = 14.6                                              # the one window with a white plastic frame
ARCHES = (17.44, 19.28)
NORTH = (3.48, 6.65, 9.95, 13.1)
NORTH_PIERS = ((4.52, 5.48), (7.94, 8.68), (11.1, 11.95), (14.08, 14.63))


def plinth(m, f, s0, s1, vents=()):
    """Grey blocks .06 m in front of the wall; `vents` (middle, low, high): walled up openings of the cellar."""
    low = Wall(f.at(s0, .06), f.at(s1, .06), f.y)
    holes = [low.hole(s - s0 - .32, s - s0 + .32, y0, y1, DARK, .055) for s, y0, y1 in vents] if m.full else []
    low.panel(m, STONE, 0, low.length, FOOT, -.07, holes, DARK)
    for s, y0, y1 in vents if m.full else ():
        f.block(m, shade(STONE, .93), s - .27, s + .27, y0 - .02, y1 - .025, -.02, .032)
    f.moulding(m, PLINTH, [(0, -.071), (.075, -.07), (.075, -.02), (0, .02)], s0, s1)


def pipe(m, f, s, grade):
    """A rainwater pipe that leans out under the eaves."""
    if not m.full:
        return
    low = grade(*f.at(s, .2)) - f.y + .15
    f.tube(m, ZINC, [(s, low, .3), (s, low + .16, .17), (s, 7.6, .17), (s, 8.4, .68), (s, 8.7, .72)], .11)
    f.block(m, ZINC, s - .13, s + .13, 8.5, 8.74, .69, .87)
    for y in (.5, 2.4, 4.6, 6.5):
        f.block(m, IRON, s - .08, s + .08, y, y + .035, .0, .24)


def storeys(m, f, below, above, s0=0.0, s1=None):
    """The two faces of a side with their openings."""
    s1 = s1 or f.length
    f.panel(m, PAINT, s0, s1, FOOT, 4.0, below, WHITE)
    f.panel(m, BRICK, s0, s1, 4.0, 8.9, above)


def street_side(m, f, place, windows, piers, arches=()):
    """A side to the street; `place` turns metres from the uncut corner into metres along the wall."""
    below, above = [], []
    for d in windows:
        s = place(d)
        below.append(ground_window(m, f, s, frame=PVC if d == PLASTIC else FRAME))
        above += upper_window(m, f, s)
        lintel(m, f, s)
    for d in arches:
        below.append(arch(m, f, place(d), d == ARCHES[1]))
        above += upper_window(m, f, place(d), balcony=True)
    storeys(m, f, below, above)
    for a, b in piers:
        pier(m, f, *sorted((place(a), place(b))))
    corner_pier = sorted((place(CUT), place(CUT + .5)))
    pier(m, f, *corner_pier, blocks=False)
    for y in (7.62, 6.46, 6.06, 4.6):
        diamond(m, f, sum(corner_pier) / 2, y, .11, .065)


def plain_side(m, f, windows, door=None):
    """guess: the same storeys without keystones and tiles."""
    below = [ground_window(m, f, s, door=s == door) for s in windows]
    above = [h for s in windows for h in upper_window(m, f, s, rich=False)]
    storeys(m, f, below, above)
    for s in windows:
        lintel(m, f, s, key=False)
    for a, b in ((0, .55), (f.length - .55, f.length)):
        pier(m, f, a, b, blocks=False)


def build(m, grade):
    ne, nw, sw, se = sorted_corners()
    along = lambda a, b, d: tuple(p + (q - p) * d / ((b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2) ** .5 for p, q in zip(a, b))
    c0, c1 = along(ne, se, CUT), along(ne, nw, CUT)
    east, cut, north, west, south = (Wall(a, b, Y) for a, b in ((se, c0), (c0, c1), (c1, nw), (nw, sw), (sw, se)))
    from_corner = lambda d: east.length + CUT - d
    street_side(m, east, from_corner, EAST, EAST_PIERS, ARCHES)
    street_side(m, north, lambda d: d - CUT, NORTH, NORTH_PIERS)
    plain_side(m, south, (2.2, 5.6, 9.0, 12.4))
    plain_side(m, west, (2.2, 5.53, 8.86, 12.19, 15.52, 18.85), 8.86)
    corner(m, cut, grade)
    door = from_corner(ARCHES[1])
    plinth(m, east, -.06, door - .705)
    plinth(m, east, door + .705, east.length + .025)
    plinth(m, north, -.025, north.length + .06, ((1.43, -.58, -.38), *((s, -.62, -.33) for s in (4.65, 7.9, 11.1))))
    plinth(m, south, -.06, south.length + .06)
    plinth(m, west, -.06, 8.86 - .56)
    plinth(m, west, 8.86 + .56, west.length + .06)
    for f, mitre in ((east, (1, MITRE)), (cut, (MITRE, MITRE)), (north, (MITRE, 1)), (west, (1, 1)), (south, (1, 1))):
        belt(m, f, mitre)
        courses(m, f, mitre, smooth=f is cut)
        cornice(m, f, mitre, f is cut)
        f.solid(m, 0, f.length, FOOT, 9)
    s = from_corner(18.36)
    closed_balcony(m, east, s, 1.85, .95)
    for k in (-1.4, 1.4):
        east.block(m, IRON, s + k - .07, s + k + .07, 3.75, 3.97, -.05, .8)
    for low, high, out in ((-1.2, -.2, .75), (-1.2, -.33, 1.1)):   # the steps of the arched door
        east.block(m, PLINTH, door - .85 - (out > 1) * .15, door + .85 + (out > 1) * .1, low, high, -.05, out)
    east.block(m, PLINTH, door - .7, door + .7, -.24, -.16, -.17, .02)
    west.block(m, PLINTH, 8.86 - .52, 8.86 + .52, -.26, -.17, -.25, .02)
    yard = west.at(8.86, .9)
    west.block(m, PLINTH, 8.86 - .8, 8.86 + .8, grade(*yard) - Y - .6, -.2, -.05, .9)
    west.block(m, PLINTH, 8.86 - .95, 8.86 + .95, grade(*yard) - Y - .6, -.42, -.05, 1.25)
    attic(m, east, cut, north, WING_E - CUT, WING_N - CUT, MITRE)
    roof(m, ne, along(ne, se, 1), along(ne, nw, 1), east.length + CUT, north.length + CUT, Y)
    pipe(m, east, from_corner(4.82), grade)
    pipe(m, east, from_corner(15.77), grade)
    pipe(m, north, 5.14 - CUT, grade)
    pipe(m, north, 11.3 - CUT, grade)


def sorted_corners():
    """North-east, north-west, south-west, south-east: the order in which walls look outwards here."""
    ring = walls(WAY)
    k = max(range(4), key=lambda i: ring[i][0] - ring[i][1])
    return ring[k:] + ring[:k]


SIGHTS = {'lesi-34': Sight('Наріжний будинок на вулиці Лесі Українки, 34', WAY, build, replaces=(WAY,), reach=60)}
