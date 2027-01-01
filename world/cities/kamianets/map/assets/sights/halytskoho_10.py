"""The corner house on Danyla Halytskoho street 10 and Lesi Ukrainky street, OpenStreetMap way 348383600. State of
2016.

Two photographs were fitted together with a camera each on the mapped corners (errors of one to six pixels of 1280):
a-dan-10/00 (August 2016) shows the western front on Lesi Ukrainky street and the southern side in the gap to the
next house, 01 (May 2015) the northern front on Halytskoho street and the eastern end. Two storeys of plaster painted
orange and pink, stucco trim, plinth 0.4 to 0.65 m, belts at 3.0 and 4.3 m, cornice from 7.1 m, wavy asbestos roofs
to 11 m over the ground.
West: 20.5 m, five axes, two white quoined strips at 4.7 and 15.2 m, doors at 10.5 and 17.9 m, two wide roller
shutters.
North: 18.6 m, five axes, the two left arches bricked round small windows; an old window behind bars, a brown double
door, a window, a shop door under a tin awning, a window. South: three axes, bare grey plaster behind them.
East: the tall end is 3.7 m long, with a balcony of wine-red sheets on iron rings under a tin awning, a brown pipe
and a concrete box at the corner; the southern 2.7 m are a lower white annex under a roof of its own at 5.2 m.
Left out: shop signs, adverts, posters, the scrawls on the wall, wires, the two big trees of the pavement.
guess: the northern bay of the western front above its ground floor and the middle axes (a tree hides them), the
sides to the yard, the roof of the annex behind its eaves, the door behind the balcony, how deep the box is, the
plain sheet beside the gate.
The planters stand 2 m nearer to the wall than in 00: the mapped footway runs there.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from halytskoho_10_end import annex, over_annex, tall_end
from halytskoho_10_fronts import north_front, south_side, west_front
from halytskoho_10_parts import FOOT, Wall
from halytskoho_10_roof import corner_pipe, end_pipe, meet, pipe, roof
from halytskoho_10_yard import yard, yard_side
from sight_kit import Sight, walls

WAY = 348383600
Y = 82.85                                                   # zero of all heights: the top of the plinth
CORNERS = ((722.5, -492.2), (741.1, -492.6), (741.3, -486.3), (735.3, -486.1), (735.6, -472.0), (723.0, -471.7))
ANNEX = 2.7                                                 # length of the lower part of the east side
NEXT = (723.24, -467.85)                                    # the corner of the house beyond the gate


def build(m, grade):
    outline = [min(walls(WAY), key=lambda p: math.dist(p, c)) for c in CORNERS]
    nw, ne, east, inner, se, sw = outline
    for a, b in zip(outline, outline[1:] + outline[:1]):
        Wall(b, a, Y).solid(m, 0, math.dist(a, b), FOOT, 8)
    t = ANNEX / math.dist(east, ne)
    middle = tuple(p + (q - p) * t for p, q in zip(east, ne))
    inside = meet(se, inner, middle, tuple(q - (p - r) for p, q, r in zip(east, middle, inner)))
    walled = ((nw, sw), (sw, se), (se, inside), (inside, middle), (middle, ne), (ne, nw))
    around = [Wall(a, b, Y) for a, b in walled]
    west, south, long, over, end, north = around
    for f in around:
        f.inner = {id(long): 'right', id(over): 'left'}.get(id(f))
    west_front(m, west, grade)
    north_front(m, north, grade)
    south_side(m, south)
    tall_end(m, end, grade)
    over_annex(m, over)
    annex(m, Wall(east, middle, Y), Wall(inner, east, Y), grade)
    yard_side(m, long, math.dist(se, inner))
    roof(m, Y, (nw, ne, middle, inside, se, sw, east, inner), around)
    if m.full:
        foot = lambda f, s: grade(*f.at(s, .3)) - Y
        pipe(m, north, .3, foot(north, .3), corner=-.72)
        pipe(m, north, north.length + .02, foot(north, north.length))
        pipe(m, long, 7.0, foot(long, 7.0))
        corner_pipe(m, south, .1, foot(south, .1))
        end_pipe(m, end, .08, foot(end, .08))
    yard(m, west, north, end, NEXT, grade)


SIGHTS = {'halytskoho-10': Sight('Будинок на вулиці Данила Галицького, 10', WAY, build, replaces=(WAY,),
                                 reach=40)}
