"""The mansion on Lesi Ukrainky street 60, a house of the Art Nouveau, OpenStreetMap way 262474936.

Photographs a-lesi-60: 00, 02, 03, 05 (2016), 07 (2014), 04 (2015), 06 (2021), 01 (2024). Cameras were fitted to 00, 01, 03 and 07
together on the mapped 22.3 m: windows, belts, pillars, balconies and the fence come out within some 10 cm. State of 2024.
Street front (east): a wide window, the door under a canopy shaped as a bird between two pillars with vases, a narrow window,
the round turret on the corner. South: two window axes behind a long balcony, a projecting staircase with a small door.
North: one more axis of two storeys, then a one-storey wing behind a gallery of fluted columns, black tarred plinth.
guess: the west and the inner sides, the south wall of the wing, the depth of the two-storey part to the west, the third
storey of the turret behind its upper balcony (a photograph shows only its cone and rail over the eaves), the slope of the roofs.
Left out: house sign, plate at the door. Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_60_kit import (EAVES, OCHRE, PEACH, PINK, PIPE, TAR, WAY, WHITE, Side, Z, at, window)
from lesi_60_bird import bird
from lesi_60_gallery import LOW, gallery_front
from lesi_60_portal import DOOR, PILLARS, door, long_balcony, pillar, small_balcony, surround, triple
from lesi_60_roof import upper, wing
from lesi_60_stair import stair_block
from lesi_60_turret import turret, turret_solids
from lesi_60_yard import fence, garden
from sight_kit import Sight, UP

N, DEEP, STAIR, END = 19.75, 7.85, 10.66, 15.6              # north wall, depth of the north part, the staircase in the south
COLUMNS = (10.8, 13.65, 16.5, 19.35, 22.2, 25.05)
BACK, WEST_END, TERRACE = 17.75, 28.8, 13.0                 # wall behind the gallery, west side, south end of the open terrace


def storeys(m, f, s0, s1, low, high, lower=PINK, foot=-3.4, plinth=TAR):
    """Plinth and both storeys of a wall with its openings."""
    f.wall(m, plinth, s0 - .05, s1 + .05, foot, 0, .05)
    m.face(plinth, [f.p(s0, 0, 0), f.p(s1, 0, 0), f.p(s1, 0, .05), f.p(s0, 0, .05)], UP)
    f.wall(m, lower, s0, s1, 0, 4.8, holes=low)
    f.wall(m, PEACH, s0, s1, 4.8, EAVES + .1, holes=high)
    m.solid(f.at(s0, -.3), f.at(s1, -.3), .3, Z + foot, Z + EAVES)


def belt(m, f, s0, s1):
    """The white band between the storeys."""
    f.block(m, WHITE, s0, s1, 4.7, 5.32, -.05, .05)
    for y0, y1, o in ((4.6, 4.7, .1), (4.78, 4.86, .09), (5.3, 5.42, .13)) if m.full else ():
        f.block(m, WHITE, s0, s1, y0, y1, -.05, o)


def pipe(m, f, s, top=EAVES, foot=-.6):
    m.beam(PIPE, f.p(s, foot, .14), f.p(s, top, .14), .1)


def street(m):
    """The front with the entrance, seen from the east."""
    f = Side(at(0, 0), at(0, N))
    low = [window(m, f, 4.25, .89, 2.05, 2.75, under=.2, panes=5),
           window(m, f, 14.0, .89, 1.2, 2.75, under=.2, panes=5), *door(m, f)]
    high = [window(m, f, 4.25, 5.96, 1.4, 2.7, under=5.5, panes=5),
            window(m, f, 14.0, 5.96, 1.2, 2.7, under=5.5, panes=5), *triple(m, f)]
    f.wall(m, TAR, -.05, DOOR - 1.09, -2.4, 0, .05)
    f.wall(m, TAR, DOOR + 1.09, 16, -2.4, 0, .05)
    f.wall(m, PINK, 0, 16, -.5, 4.8, holes=low)
    left, right = DOOR - 1.4, DOOR + 1.4                    # the triple window stands in one white field
    for s0, s1 in ((0, left), (right, 16)):
        f.wall(m, PEACH, s0, s1, 4.8, EAVES + .1, holes=high)
    f.wall(m, WHITE, left, right, 5.7, 9.05, holes=high)
    f.wall(m, PEACH, left, right, 9.05, EAVES + .1)
    m.solid(f.at(0, -.3), f.at(16, -.3), .3, Z - 2, Z + EAVES)
    belt(m, f, 0, PILLARS[0] - .5)
    belt(m, f, PILLARS[1] + .5, 16)
    for y0, y1 in ((-.1, 4.55), (5.45, 9.55)):              # cut blocks on the south corner
        count = round((y1 - y0) / .41) if m.full else 1
        for k in range(count):
            h = (y1 - y0) / count
            f.block(m, WHITE, -.05, .85, y0 + h * k + (.035 if m.full else 0), y0 + h * (k + 1), -.05, .06)
    for s in PILLARS:
        pillar(m, f, s)
    surround(m, f)
    bird(m, f)
    for s in (6.6, 13.0) if m.full else ():
        pipe(m, f, s)
    return f


def garden_side(m):
    """The south wall behind the long balcony."""
    f = Side(at(STAIR, 0), at(0, 0))
    low = [window(m, f, STAIR - 2.45, .02, 1.25, 3.55, door=True), window(m, f, 1.1, .89, 1.1, 2.68, under=.2)]
    high = [window(m, f, STAIR - 2.45, 5.4, 1.25, 3.05, door=True), window(m, f, 1.1, 5.4, 1.1, 3.05, door=True)]
    storeys(m, f, 0, STAIR, low, high, foot=-1.2, plinth=WHITE)
    f.block(m, WHITE, 0, STAIR, 4.7, 5.0, -.05, .05)
    long_balcony(m, f)
    if m.full:
        small_balcony(m, f, STAIR - 2.45)
        pipe(m, f, 5.0, 5.0)
        pipe(m, f, 5.0, EAVES, 5.32)
    return f


def lane(m):
    """The north wall of two storeys and the blind walls over the wing."""
    f = Side(at(0, N), at(DEEP, N))
    low, high = window(m, f, 5.7, .89, 1.22, 2.75, under=.2, panes=5), window(m, f, 5.7, 5.96, 1.22, 2.7, under=5.5, panes=5)
    storeys(m, f, 2.0, DEEP, [low], [high])
    belt(m, f, 2.0, DEEP)
    west = Side(at(DEEP, N), at(DEEP, 8.5))
    west.wall(m, PEACH, 0, west.length, -3.4, EAVES + .1)
    inner = Side(at(DEEP, 8.5), at(END, 8.5))
    inner.wall(m, PEACH, 0, inner.length, 4, EAVES + .1)
    return f, west, inner


def low_wing(m):
    """One storey behind the gallery, with an open terrace on the north-west corner."""
    front = Side(at(DEEP, N), at(WEST_END, N), DEEP)
    gallery_front(m, front, DEEP, WEST_END, (8.4, *COLUMNS, WEST_END - .38), -4.6, COLUMNS[-1])
    west = Side(at(WEST_END, N), at(WEST_END, TERRACE))
    gallery_front(m, west, 0, west.length, (.38, 3.5, west.length - .38), -4.6, 0, first=1)
    ring = [at(DEEP, N - .1), at(WEST_END - .1, N - .1), at(WEST_END - .1, TERRACE), at(DEEP, TERRACE)]
    m.lid('stone_plinth__8d897d', ring, Z + .06)
    back = Side(at(DEEP, BACK), at(COLUMNS[-1], BACK), DEEP)
    middles = [(a + b) / 2 for a, b in zip((8.6, *COLUMNS), COLUMNS)]
    holes = [window(m, back, s, .89, 1.4, 2.75, panes=5, head=m.full, rich=False) for s in middles]
    back.wall(m, OCHRE, DEEP, COLUMNS[-1], 0, LOW, holes=holes)
    side = Side(at(COLUMNS[-1], BACK), at(COLUMNS[-1], TERRACE))
    side.wall(m, OCHRE, 0, side.length, 0, LOW, holes=[window(m, side, side.length / 2, .1, 1.3, 3.5, door=True)])
    end = Side(at(COLUMNS[-1], TERRACE), at(WEST_END, TERRACE))
    end.wall(m, OCHRE, 0, end.length, 0, LOW, holes=[window(m, end, 1.9, .89, 1.3, 2.75)])
    tail = Side(at(WEST_END, TERRACE), at(WEST_END, .9))
    plain_wall(m, tail, (2.2, 6.0, 9.8))
    south = Side(at(WEST_END, .9), at(END, .9))
    plain_wall(m, south, (2.2, 6.0, 9.8))


def plain_wall(m, f, places):
    """A side of the wing that no photograph shows: the same windows, no gallery."""
    f.wall(m, TAR, -.05, f.length + .05, -4.6, 0, .05)
    m.face(TAR, [f.p(0, 0, 0), f.p(f.length, 0, 0), f.p(f.length, 0, .05), f.p(0, 0, .05)], UP)
    holes = [window(m, f, s, .89, 1.2, 2.75, under=.2, head=m.full, rich=False) for s in places]
    f.wall(m, PINK, 0, f.length, 0, LOW, holes=holes)
    f.block(m, WHITE, 0, f.length, 4.45, LOW + .02, -.05, .06)
    m.solid(f.at(0, -.3), f.at(f.length, -.3), .3, Z - 4.6, Z + LOW)


def build(m, grade):
    front, south, (north, west, inner) = street(m), garden_side(m), lane(m)
    stair, turn = stair_block(m, STAIR, END)
    low_wing(m)
    turret(m)
    turret_solids(m)
    upper(m, [(front, 0, 15.6), (south, 0, south.length, 1.65), (north, 3.4, DEEP), (west, 0, west.length - 1.4),
              (inner, 1.4, inner.length), *stair], turn)
    wing(m)
    fence(m, grade)
    garden(m, grade)


SIGHTS = {'lesi-60': Sight('Особняк на вулиці Лесі Українки, 60', WAY, build, replaces=(WAY,), reach=45)}
