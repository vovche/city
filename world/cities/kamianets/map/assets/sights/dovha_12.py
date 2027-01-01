"""The cottage Dovha street 12, OpenStreetMap way 274565423, which has this number in the map.

Photograph: a-dov-12/00 (2015); it carries no place, the plate on the wall says 12. Its camera was fitted to the gable
of 8.0 m: the slates over the eave then end 13.1 m away (the map: 12.28 m and their overhang), the lean-to 11.4 m; a
later part runs on behind the mapped outline (dovha_12_rear). The nameless neighbour 274565469 is 14.3 m long.
The eye is 1.7 m over the street up the slope, which falls to the left as seen here. The gable looks at the street;
the lean-to stands outside the outline, along the northern side, 1.6 m deep. Ochre plaster between white pilasters
over a grey rough foot, three windows (one still in brown wood), a gable of old boards under slates; a lean-to of
boards with a broken window of six panes, a red-brown door, rusty sheets; a creeper on the corner.
guess: the southern and the western side, the end of the lean-to and of the rear part.
Left out: the plate with the number, scribbles, the aerial.
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_12_leanto import leanto
from dovha_12_rear import rear
from dovha_12_parts import (APEX, EAVE, FOOT, LOW, OCHRE, SOUTH_EAVE, WHITE, boarded_gable, cables, cornice, frame,
                            roof, scars,
                            stones, trim)
from dovha_17_parts import Wall, chance, ivy
from sight_kit import Sight, keep_clear, sprout, walls

WAY = 274565423
Y = 42.45                                                   # the top of the grey foot
GLASS = 'glass__4a565c'


def corners():
    """The outline from the street corner in the south, seen from outside: gable, north, west, south."""
    pts = walls(WAY)
    k = max(range(4), key=lambda q: pts[q][0] + pts[(q + 1) % 4][0])
    return [pts[(k + q) % 4] for q in range(4)]


def body(m, f, holes):
    f.panel(m, FOOT, 0, f.length, LOW, 0)
    f.panel(m, OCHRE, 0, f.length, 0, 2.62, holes, WHITE)
    f.block(m, FOOT, -.06, f.length + .06, LOW, .02, -.05, .06)
    for s0, s1 in ((-.03, .24), (f.length - .4, f.length + .03)):
        f.block(m, WHITE, s0, s1, .02, 2.62, -.05, .045)


def street_gable(m, f):
    """Three windows of different age, their white trims partly broken away."""
    boxes = [(1.3, 1.92, .9, 2.12), (3.74, 4.56, .86, 2.16), (6.12, 6.98, .88, 2.2)]
    paints = ('wood_planks__a5602c', 'plain__e4e6e4', 'plain__e4e6e4')
    body(m, f, [frame(m, f, box, paint, GLASS) for box, paint in zip(boxes, paints)])
    trim(m, f, boxes[0], 'lrt')
    trim(m, f, boxes[1], 'lt')
    trim(m, f, boxes[2], 'ltb')
    cornice(m, f, 0, f.length)
    boarded_gable(m, f)
    scars(m, f)
    if m.full:
        cables(m, f)


def other_sides(m, north, west, south):
    north.panel(m, OCHRE, 0, north.length, LOW, EAVE + .1)
    for f, places in ((west, (2.2, 5.6)), (south, (2.2, 6.1, 10.0))):
        boxes = [(c - .45, c + .45, .9, 2.15) for c in places]
        body(m, f, [frame(m, f, box, 'wood_planks__a5602c', GLASS) for box in boxes])
        for box in boxes:
            trim(m, f, box, 'lrtb')
    cornice(m, west, 0, west.length)
    boarded_gable(m, west)
    south.panel(m, OCHRE, 0, south.length, 2.6, SOUTH_EAVE + .1)


def plants(m, f, north, grade):
    """The creeper over the boards and down the northern corner; weeds along the walls."""
    for s0, s1, y0, y1, n in ((3.6, 4.7, 3.4, 4.8, 330), (4.5, 5.6, 3.3, 4.3, 270), (5.4, 6.4, 2.9, 3.8, 270),
                              (5.9, 6.9, 2.35, 3.4, 260), (7.0, 8.2, 2.6, 3.2, 110), (7.65, 8.15, 1.2, 2.8, 110),
                              (7.6, 8.1, -.75, .75, 130)):
        ivy(m, f, s0, s1, y0, y1, .07, n, round(s0 * 10 + y0), .13)
    for k in range(18):                                      # dry stems
        s = 4.0 + 2.6 * chance(k, 3)
        top = APEX - .7 * abs(s - 4) - .55
        m.beam('wood_raw__8d7d6c', f.p(s, top, .09), f.p(s + .5 * (chance(k, 5) - .4),
                                                         max(2.3, top - .6 - 1.2 * chance(k, 4)), .3), .016)
    m.beam('wood_raw__7d6a58', f.p(7.8, -.8, .1), f.p(7.95, 2.9, .1), .04)
    for k in range(150):
        g, long, near, out = (f, 9.5, .2, .9) if k % 2 else (north, 10.0, 1.85, 3.6)
        s = -.2 + long * chance(k, 13)
        if g is f:                                           # the street comes close to the northern half
            out -= .5 * min(1, max(0, s / 4))
        o = near + (out - near) * chance(k, 15)
        if g is north and 1.6 < s < 4.8 and o < 3.0:
            continue
        x, z = g.at(s, o)
        mat = ('plain__4d7030', 'plain__5f8438', 'plain__6f8f3c')[k % 3]
        sprout(m, mat, (x, z), grade(x, z) - .03, .16 + .14 * chance(k, 17), .16 + .28 * chance(k, 19), 7, k)


def build(m, grade):
    se, ne, nw, sw = corners()
    gable, north, west, south = (Wall(a, b, Y) for a, b in ((se, ne), (ne, nw), (nw, sw), (sw, se)))
    street_gable(m, gable)
    other_sides(m, north, west, south)
    roof(m, gable, north.length)
    leanto(m, gable, grade)
    rear(m, gable, grade)
    stones(m, gable, grade)
    if m.full:
        plants(m, gable, north, grade)
    keep_clear(m, grade, [gable.at(*q) for q in ((-2.5, .1), (13, .1), (13, 7), (-2.5, 7))])
    keep_clear(m, grade, [north.at(*q) for q in ((0, 1.7), (9, 1.7), (9, 6), (0, 6))])
    for f in (gable, north, west, south):
        f.solid(m, 0, f.length, LOW, 3)


SIGHTS = {'dovha-12': Sight('Хатина на Довгій, 12', WAY, build, replaces=(WAY,), reach=40)}
