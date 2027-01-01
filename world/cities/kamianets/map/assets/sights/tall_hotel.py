"""The tall hotel of the 1980s, Soborna street 10 (OpenStreetMap way 337923667), as in 2012.

From photograph hotel/00, taken from the footway of Soborna street west of the crossing (the camera was found by
least squares from the mapped corners, 8 pixels at worst): a tower that steps back to the south by three times 3.15
m. Storeys of 3.18 m. Northern part and the two steps: six storeys of balconies, a row of windows under them, a blank
attic, top 38.5 m over the street. Main front: seven storeys of balconies, two rows of windows, attic, top 45 m; with
the three storeys behind the low block and the attic these are the 12 of the map. Bays of two rooms stand between
pairs of pale blue fins with a darker web behind; a strip of small windows and a blank slab at the southern end, 47
m. The box of the lifts has a grey band round it, left without its letters. The low block with arched windows is way
337923844 on the photograph, so it is drawn here too.

guess: the southern, eastern and northern sides, all that is under 91.7 m behind the low block, the low wing in the
yard and the canopy at the forecourt. Outlines (c) OpenStreetMap contributors, ODbL.
"""
from boys_gymnasium_kit import guard
from sight_kit import Sight
from tall_hotel_block import BLOCK, low_block
from tall_hotel_kit import (CREAM, GREY, PANEL, PLAIN, ROOF, STONE, cope, front, level, plain_wall, side, spot,
                            window)
from tall_hotel_top import superstructure
from tall_hotel_wing import WING, forecourt, wing

WAY = 337923667
BASE, LOWER, UPPER, SLAB_TOP = 91.75, 119.05, 125.5, 127.85
NORTH, END, BACK, CORE = -21.95, 26.55, -14.1, -12.75
REAR = .3                                            # back of the northern part
RING = [(NORTH, 9.5), (-7.1, 9.5), (-7.1, 6.35), (-3.55, 6.35), (-3.55, 3.2), (0, 3.2), (0, 0), (END, 0), (END, BACK)]


def base(m, low):
    """The public storeys up to the roof of the low block: they stand on the mapped outline."""
    ring = [(CORE, REAR), (NORTH, REAR)] + RING
    for a, b in zip(ring, ring[1:]):
        f = side(*a, *b)
        count = int(f.length / 2.9)
        places = [f.length * (k + .5) / count for k in range(count)] if f.length > 3 else []
        plain_wall(m, f, CREAM, low, BASE, places, (82.2, 85.4, 88.5), (1.7, 1.9))
        f.block(m, STONE, 0, f.length, low, 81.1, -.02, .06)
    ledge = [(0, .2), (0, 3.2), (-3.55, 3.2), (-3.55, 6.35), (-7.1, 6.35), (-7.1, 9.5), (NORTH, 9.5), (NORTH, REAR)]
    m.lid(ROOF, [spot(*p) for p in ledge], BASE)
    m.lid(ROOF, [spot(*p) for p in ((0, .2), (END - 4.1, .2), (END - 4.1, 0), (0, 0))], BASE)
    m.lid(ROOF, [spot(*p) for p in ((0, 0), (END - 4.1, 0), (END - 4.1, -2), (0, -2))], BASE)


def western_fronts(m):
    """The northern part, the two steps and the main front."""
    low = BASE
    front(m, side(-22.1, 9.5, -7.1, 9.5), [([1.55, 4.2, 7.07], (-1, 1)), ([8.5, 11.35, 14.1], (-1, 1))],
          [(1.3, 1.55), (7.07, 7.3), (8.25, 8.5), (14.1, 14.35)], [(.15, 1.3), (7.3, 8.25), (14.35, 15)],
          0, 6, low, LOWER)
    for u, v in ((-7.1, 6.35), (-3.55, 3.2)):
        front(m, side(u, v, u + 3.55, v), [([0, 2.6], (1,))], [(2.6, 2.82)], [(2.82, 3.55)],
              0, 6, low, LOWER)
    front(m, side(0, 0, END, 0),
          [([0, 3.26, 6.1], (1,)), ([7.7, 10.42, 13.3], (-1, 1)), ([14.96, 17.6, 20.4], (-1, 1))],
          [(6.1, 6.35), (7.45, 7.7), (13.3, 13.55), (14.7, 14.96), (20.4, 20.65)],
          [(6.35, 7.45), (13.55, 14.7), (20.65, 21.35)], 1, 8, low, UPPER)


def returns(m):
    """Walls between the fronts, the northern end and the back of the northern part."""
    f = side(NORTH, .9, NORTH, 8.15)                     # up to the back of the blue strip
    f.panel(m, GREY, 0, f.length, BASE, LOWER)
    cope(m, f, GREY, LOWER)
    pier = [(NORTH + .4, -.6), (NORTH - .45, -.6), (NORTH - .45, .9), (NORTH + .4, .9)]
    for a, b in zip(pier, pier[1:] + pier[:1]):
        side(*a, *b).panel(m, PANEL, 0, side(*a, *b).length, 79.4, 119.7)
    m.lid(ROOF, [spot(*p) for p in pier], 119.7)
    for u, v0, v1 in ((-7.1, 8.15, 5.0), (-3.55, 5.0, 1.85), (0, 1.85, -1.35)):
        f = side(u, v0, u, v1)
        f.panel(m, GREY, 0, f.length, BASE, LOWER)
        cope(m, f, GREY, LOWER, 0, 1.8)
    side(0, 0, 0, -1.35).panel(m, GREY, 0, 1.35, LOWER, level(8) + .1)     # beside the top balcony
    f = side(CORE, REAR, NORTH + .4, REAR)
    rows = [level(k) + 1.1 for k in range(-1, 6)]
    plain_wall(m, f, PLAIN, BASE, LOWER, (1.6, 4.4, 7.2), rows, (1.7, 1.6))
    cope(m, f, PLAIN, LOWER)
    f = side(CORE, BACK + 4.6, CORE, REAR)
    plain_wall(m, f, PLAIN, 79.4, 118.6, (6.5,), rows, (1.5, 1.6))


def southern_end(m):
    """The strip of small windows, the blank slab that rises over the roof and the southern wall."""
    f, slab = side(0, 0, END, 0), END - 4.1
    strip = [window(m, f, slab - .52, level(k) + .95, .62, 1.7, -1.3, ()) for k in range(-1, 9)]
    f.panel(m, CREAM, slab - 1.1, slab, BASE, SLAB_TOP, strip, o=-1.3, edge=CREAM)
    f.panel(m, CREAM, 19.2, slab - 1.1, UPPER - .6, SLAB_TOP, o=-1.3)
    side(19.2, BACK, 19.2, -1.3).panel(m, GREY, 0, -1.3 - BACK, UPPER - .6, SLAB_TOP)
    side(slab, -1.32, slab, 0).panel(m, CREAM, 0, 1.32, BASE, SLAB_TOP)
    f.panel(m, PLAIN, slab, END, BASE, SLAB_TOP)
    south = side(END, 0, END, BACK)
    plain_wall(m, south, PLAIN, BASE, SLAB_TOP, (south.length / 2,), [level(k) + 1.1 for k in range(-1, 9)], (1.6, 1.6))
    east = side(END, BACK, 19.2, BACK)
    east.panel(m, PLAIN, 0, east.length, 79.4, SLAB_TOP)
    if m.full:
        for wall, s0, s1 in ((f, slab, END), (south, 0, south.length), (east, 0, east.length)):
            for y in (101.4, 110.9, 120.4):
                wall.block(m, GREY, s0, s1, y, y + .03, -.02, .022)
    for a, b in (((19.2, BACK), (19.2, -1.3)), ((slab, 0), (END, 0)), ((END, 0), (END, BACK)),
                 ((END, BACK), (19.2, BACK)), ((19.2, -1.3), (slab, -1.3)), ((slab, -1.3), (slab, 0))):
        cope(m, side(*a, *b), PLAIN, SLAB_TOP)
    ring = [(19.2, -1.3), (slab, -1.3), (slab, 0), (END, 0), (END, BACK), (19.2, BACK)]
    m.lid(ROOF, [spot(*p) for p in ring], SLAB_TOP - .5)


def eastern_front(m):
    """The yard side of the main part: the same balconies between fins (guess)."""
    f = side(19.2, BACK, 0, BACK)
    f.panel(m, CREAM, 0, 19.2, 79.4, BASE)
    m.lid(ROOF, [f.at(0, 0), f.at(19.2, 0), f.at(19.2, -2), f.at(0, -2)], BASE)
    side(0, BACK + 1.35, 0, BACK).panel(m, GREY, 0, 1.35, BASE, 123.0)      # the ends of the balconies
    side(19.2, BACK, 19.2, BACK + 1.35).panel(m, GREY, 0, 1.35, BASE, UPPER - .6)
    front(m, f, [([0, 2.9, 5.8], (1,)), ([7.4, 10.1, 12.8], (-1, 1)), ([14.4, 16.8, 19.2], (-1,))],
          [(5.8, 6.05), (7.15, 7.4), (12.8, 13.05), (14.15, 14.4)], [(6.05, 7.15), (13.05, 14.15)],
          1, 8, BASE - .1, UPPER)


def roofs(m):
    lower = [(NORTH, REAR), (CORE, REAR), (CORE, -.05), (0, -.05), (0, 2.1), (-3.55, 2.1), (-3.55, 5.25), (-7.1, 5.25),
             (-7.1, 8.4), (NORTH, 8.4)]
    m.lid(ROOF, [spot(*p) for p in lower], LOWER - .5)
    m.lid(ROOF, [spot(*p) for p in ((0, -1.1), (19.3, -1.1), (19.3, BACK + 1.1), (0, BACK + 1.1))], UPPER - .5)
    f, head = side(0, BACK, 0, 0), level(8)              # the main part over the roof of the steps
    f.panel(m, CREAM, 0, -BACK, LOWER, head)
    f.panel(m, CREAM, 1.25, -BACK - 1.25, head, UPPER)   # the ends of both attics close the rest
    cope(m, f, CREAM, UPPER, 1.28, -BACK - 1.28)


def build(m, grade):
    ring = [spot(*p) for p in [(NORTH, REAR)] + RING] + WING + [spot(CORE, REAR)]
    low = min(grade(*p) for p in ring + BLOCK) - .9
    base(m, low)
    western_fronts(m)
    returns(m)
    southern_end(m)
    eastern_front(m)
    roofs(m)
    superstructure(m)
    wing(m, low)
    low_block(m, grade, low)
    forecourt(m, grade)
    guard(m, ring, low, BASE)


SIGHTS = {'tall-hotel': Sight('Висотний готель на Соборній, 10', WAY, build,
                              replaces=(WAY, 337923844), reach=45)}
