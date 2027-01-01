"""The low block before the tall hotel, on the corner of Soborna and Ohiienka streets (OpenStreetMap way 337923844).

Photograph hotel/00: boxes 5.8 m wide with an arched window each stand 1.4 m before the wall, from 4.4 to 11.2 m over
the street, and a blank box still further out; shops under them, higher piers between the boxes, black skylights behind
them. A deep entrance is on the side of Soborna street. The fourth arched bay stands before the bank (way 337923975),
in the free strip between its outline and the footway. Shop signs are left out. guess: the sides to the yard, the
windows upstairs to Soborna street.
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import Side
from sight_kit import Hole, flight, keep_clear
from tall_hotel_kit import EDGE, FRAME, ROOF, STONE, STUCCO, cope, frame, window

DARK, PIER, BLUE = 'glass__2b3136', 'plaster_worn__e4e0d2', 'metal_painted__51606b'
WALL, TOP, PIER_TOP, FLOOR = -1.4, 91.4, 92.5, 80.34
WEST = Side((917.23, -274.01), (916.47, -239.52))     # the mapped line, 6.7 m longer for the fourth box
BLOCK = [WEST.at(0, WALL), WEST.at(WEST.length, WALL), (922.4, -239.4), (922.52, -244.9),
         (922.53, -246.15), (924.0, -246.12), (927.12, -251.03), (927.9, -263.38),
         (937.83, -262.76), (938.18, -268.21), (938.63, -275.47), (923.15, -276.44)]
BAYS = (0.0, 14.15, 21.35, 28.6)
PIERS = ((5.64, 6.38), (12.12, 14.1), (19.8, 21.3), (27.0, 28.55))
LIGHTS = ((1.3, 92.3), (.7, 92.2), (.7, 92.2), (3.6, 92.65))     # length and top of the skylights
SOBORNA = 9                                          # the wall with the entrance: from the 10th corner on
WIDE, BLANK = 5.6, (6.4, 12.1)
NICHE = (2.0, 9.4, 2.4)                              # from, to and depth of the entrance


def arched_bay(m, s0, light):
    """A box with a wide window whose middle rises in an arch over white piers."""
    f, s1, mid = WEST, s0 + WIDE, s0 + WIDE / 2
    steps = 10 if m.full else 4
    turns = [math.pi * k / steps for k in range(steps + 1)]
    curve = [(mid - 1.75 * math.cos(t), 88.25 + 1.3 * math.sin(t)) for t in turns]
    f.shape(m, STUCCO, [(s0, 88.25), *curve, (s1, 88.25), (s1, TOP), (s0, TOP)], 0, 1.42)
    f.block(m, STUCCO, s0 + .55, s1 - .55, 84.6, 85.8, WALL - .02, -.1)
    for a, b in ((s0, s0 + .55), (s1 - .55, s1)):
        f.block(m, PIER, a, b, 84.6, 88.24, WALL - .02, -.05)
    quad(m, f, DARK, s0 + .5, s1 - .5, 85.7, 89.7, -.7)
    f.block(m, EDGE, s0, s1, TOP, TOP + .06, WALL, .05)
    if m.full:
        for s in (mid - .78, mid + .78):
            f.block(m, EDGE, s - .035, s + .035, 85.8, 89.42, -.72, -.62)
        f.block(m, EDGE, s0 + .55, s1 - .55, 88.2, 88.3, -.72, -.6)
        f.block(m, 'metal_painted__8a8262', mid - .13, mid + .13, 89.6, 90.0, -.02, .14)      # the spout over the arch
        quad(m, f, 'plaster_worn__a89f7e', mid - .04, mid + .04, 90.0, TOP, .022)
        for y in (86.9,):
            quad(m, f, EDGE, s0 + .55, s1 - .55, y, y + .05, -.68)
    skylight(m, f, s1 - .15, *light)


def skylight(m, f, b, length, top):
    """A black wedge behind the parapet: it rises to the south and ends upright at `b`."""
    a, y, front, back = b - length, TOP - .55, -1.9, -4.3
    m.face(DARK, [f.p(a, y, front), f.p(b, top, front), f.p(b, top, back), f.p(a, y, back)], (0, 1, -1))
    m.face(DARK, [f.p(b, y, front), f.p(b, y, back), f.p(b, top, back), f.p(b, top, front)], (0, 0, 1))
    for o, k in ((front, -1), (back, 1)):
        m.face(DARK, [f.p(a, y, o), f.p(b, y, o), f.p(b, top, o)], (k, 0, 0))


def pier(m, f, s0, s1):
    """The wall rises over the boxes in the gaps between them."""
    f.block(m, STUCCO, s0, s1, TOP - .55, TOP, WALL - 1.5, WALL - .1)
    f.block(m, STUCCO, s0, s1, TOP, PIER_TOP, WALL - 1.5, WALL)
    f.block(m, EDGE, s0 - .04, s1 + .04, PIER_TOP, PIER_TOP + .06, WALL - 1.54, WALL + .05)


def shopfront(m, s0, s1, parts, y0, y1):
    """Panes and doors between thin posts in the wall under a bay; returns the hole."""
    f, w = WEST, (s1 - s0) / parts
    for k in range(parts):
        frame(m, f, s0 + w * (k + .5), y0, w, y1 - y0, WALL - .2, ())
    return Hole((s0 + s1) / 2, y0, s1 - s0, y1 - y0, back=DARK, deep=.25)


def western_wall(m, low):
    """The wall behind the boxes: shops, a blue piece under the blank box, dark glass beside it."""
    f, end = WEST, WEST.length
    holes = [shopfront(m, .5, 5.0, 3, 81.1, 84.4), door(m, 5.95), shopfront(m, 12.7, 13.7, 1, 81.1, 83.2)]
    f.panel(m, STUCCO, 0, 14, low, 84.5, holes, o=WALL, edge=STUCCO)
    holes = [shopfront(m, s0, s1, parts, FLOOR + .02, 83.1)
             for s0, s1, parts in ((14.7, 16.9, 2), (17.5, 19.2, 2), (20.2, 21.6, 1), (22.2, 24.6, 2), (25.2, 27.0, 2),
                               (27.8, 29.5, 2), (30.1, 31.5, 1), (32.0, 34.1, 2))]
    f.panel(m, 'plaster_worn__b9ab96', 14, end, low, 84.5, holes, o=WALL, edge=EDGE)
    f.block(m, 'metal_painted__9a958a', 14.1, end, 83.3, 84.3, WALL, WALL + .1)
    glass = [window(m, f, s, 85.4, w, 3.5, WALL, (), DARK, False) for s, w in ((5.98, .7), (13.1, 1.6))]
    f.panel(m, STUCCO, 0, end, 84.5, TOP, glass, o=WALL, edge=STUCCO)
    f.block(m, BLUE, 6.7, 12.3, low, 83.38, WALL, WALL + .06)
    for s0, s1 in ((0, 5.3), (6.72, 14.18)):
        f.block(m, STONE, s0, s1, low, 80.98, WALL - .02, WALL + .12)


def door(m, s):
    frame(m, WEST, s, 80.98, 1.0, 2.9, WALL - .2, ())
    if m.full:
        quad(m, WEST, FRAME, s - .5, s + .5, 83.15, 83.22, WALL - .19)
    return Hole(s, 80.98, 1.0, 2.9, back=DARK, deep=.25)


def steps(m, grade):
    """Stairs to the door beside the blank box and a kerb before the shops."""
    f, mat = WEST, 'stone_plinth__9a8c74'
    f.block(m, mat, 5.1, 6.9, 79.3, 80.96, WALL, .1)
    m.deck(.85, (*f.at(6.0, .1), 80.96), (*f.at(6.0, WALL + .3), 80.96))
    ground = grade(*f.at(6.0, 1.1))
    flight(m, mat, f.at(6.0, 1.1), f.at(6.0, .1), .9, ground, 80.96, grade=grade)
    f.block(m, mat, 14.2, f.length, 79.3, FLOOR, WALL, .25)
    m.deck(.75, (*f.at(14.3, -.5), FLOOR), (*f.at(f.length - .1, -.5), FLOOR))


def other_walls(m, low):
    """Soborna street with the deep entrance, the cut corner and the yard."""
    ring = BLOCK[1:] + BLOCK[:1]
    for k, (a, b) in enumerate(zip(ring, ring[1:])):
        f = Side(a, b)
        if k in (SOBORNA, SOBORNA + 1):
            f.block(m, STONE, 9.4 if k == SOBORNA else 0, f.length, low, 81.1, -.02, .08)
        if k == SOBORNA:
            entrance(m, f, low)
        elif k == SOBORNA + 1:
            f.panel(m, STUCCO, 0, f.length, low, TOP)
        else:
            count = int(f.length / 3.2)
            places = [f.length * (q + .5) / count for q in range(count)] if k in (5, 6) else []
            up = [window(m, f, s, y, 1.6, 1.9) for s in places for y in (82.2, 86.6)]
            f.panel(m, STUCCO, 0, f.length, low, TOP, up, edge=STUCCO)
        cope(m, f, STUCCO, TOP)
    front, ends = Side(WEST.at(0, WALL), WEST.at(WEST.length, WALL)), [0, *(s for p in PIERS for s in p), WEST.length]
    for s0, s1 in zip(ends[::2], ends[1::2]):
        cope(m, front, STUCCO, TOP, s0, s1)
    m.lid(ROOF, BLOCK, TOP - .5)


def entrance(m, f, low):
    """The wall to Soborna street: wide doors far behind it, tall dark windows upstairs."""
    s0, s1, deep = NICHE
    f.panel(m, STUCCO, 0, f.length, 84.6, TOP, [window(m, f, s, 85.8, 2.6, 3.0, 0, (-.17, .17), DARK)
                                                for s in (2.6, 7.8, 13.0)], edge=STUCCO)
    f.panel(m, STUCCO, s1, f.length, low, 84.6, [window(m, f, 12.5, 81.4, 3.2, 2.7, 0, (-.17, .17), DARK)], edge=STUCCO)
    f.panel(m, STUCCO, 0, s0, low, 84.6)
    f.panel(m, DARK, s0, s1, 80.9, 84.6, o=-deep)
    inner = [f.at(s0, 0), f.at(s1, 0), f.at(s1, -deep), f.at(s0, -deep)]
    m.lid(PIER, inner, 84.6, (0, -1, 0))
    f.block(m, 'stone_plinth__9a8c74', s0, s1, low, 80.9, -deep, .3)
    for s, k in ((s0, 1), (s1, -1)):
        m.face(STUCCO, [f.p(s, 80.8, 0), f.p(s, 80.8, -deep), f.p(s, 84.6, -deep), f.p(s, 84.6, 0)],
               (f.d[0] * k, 0, f.d[1] * k))
    f.block(m, PIER, (s0 + s1) / 2 - .25, (s0 + s1) / 2 + .25, 80.9, 84.6, -.5, -.05)
    for k in range(6):
        w = (s1 - s0) / 6
        frame(m, f, s0 + w * (k + .5), 80.9, w, 3.7, -deep + .03, ())
    m.deck(1.0, (*f.at(s0 + .3, -1.1), 80.9), (*f.at(s1 - .3, -1.1), 80.9))


def solids(m, low):
    """Every outer wall; the deep entrance stays open to its doors."""
    ring = BLOCK[1:] + BLOCK[:1]
    for k, (a, b) in enumerate(zip(BLOCK, ring)):
        f = Side(a, b)
        rows = [(0, 0, f.length, 0)]
        if k == SOBORNA + 1:
            s0, s1, deep = NICHE
            rows = [(0, 0, s0, 0), (s0, 0, s0, -deep), (s0, -deep, s1, -deep), (s1, -deep, s1, 0), (s1, 0, f.length, 0)]
        for s, o, t, q in rows:
            m.solid(f.at(s, o - .3 * (o == q)), f.at(t, q - .3 * (o == q)), .3, low, TOP)


def low_block(m, grade, low):
    f = WEST
    western_wall(m, low)
    other_walls(m, low)
    for s0, light in zip(BAYS, LIGHTS):
        arched_bay(m, s0, light)
    for s0, s1 in PIERS:
        pier(m, f, s0, s1)
    f.block(m, STUCCO, *BLANK, 83.4, 93.55, WALL - .5, 1.2)
    f.block(m, EDGE, BLANK[0] - .04, BLANK[1] + .04, 93.55, 93.62, WALL - .5, 1.25)
    steps(m, grade)
    solids(m, low)
    keep_clear(m, grade, [f.at(-3, 0), f.at(f.length, 0), f.at(f.length, 9), f.at(-3, 9)])
