"""The Armenian manor Dovha street 11, OpenStreetMap way 274565432 (named and numbered 11 in the map).

Photograph: a-dov-12/01 (2017), its title says 12, its camera tag lies behind the house. Fitted to the mapped sides of
13.6 and 10.2 m the camera stands on the street at (25.6, 676.8), 1.6 m over the ground, and sees the southern corner.
No other house here has the street climbing along a short side with a yard on the long one. Rubble rises 4.6 m over
that corner; the plastered upper floor stands .4 m back over a strip of shingles; its gallery runs round the southern
corner; at the western end the plaster comes down flush to the foot. A porch on a rubble base, a lean-to of fresh
timber, a gate of corrugated sheets, a grape vine.
guess: the north-eastern and north-western sides, the ridge and the slopes seen only from below, the door and the
steps of the porch, the lower window in the plaster, the wall behind the gallery, how far the fence runs.
Outlines © OpenStreetMap contributors, ODbL.
"""
from armenian_manor_gallery import gallery
from armenian_manor_parts import (BACK, FACE, GAP, LINE, LONG, SHORT, TOP, WHITE, casement, plaster, pent, quoins,
                                  rough, stone_window, wall)
from armenian_manor_roof import main_roof
from armenian_manor_yard import yard
from sight_kit import Sight

WAY = 274565432
LOW = -2.2


def street_side(m):
    """The short side along the climbing street: three windows and a hatch in the rubble, two windows over them."""
    f = wall(0, 0, 0, SHORT)
    holes = [stone_window(m, f, c, 2.9, 3.88) for c in (2.2, 5.35, 8.3)]
    f.panel(m, FACE, 0, SHORT, LOW, TOP, [*holes, f.hole(8.05, 8.6, 1.05, 1.62, 'plain__15130f', .4)])
    rough(m, f, SHORT, LOW + 1.6, 230, 1, [(c, 3.4, 1.0, .9) for c in (2.2, 5.35, 8.3)] + [(8.3, 1.3, .5, .5)])
    pent(m, f, 0, SHORT, (1, 1))
    up = wall(BACK, GAP, BACK, SHORT - BACK)
    middles = [5.35 - GAP, 8.1 - GAP]
    plaster(m, up, TOP, 7.08, [casement(m, up, c, 5.28, 6.25) for c in middles])


def yard_side(m):
    """Rubble under the gallery, plaster down to the foot in the west."""
    f = wall(LONG, 0, 0, 0)
    s = lambda u: LONG - u
    a = wall(LINE, 0, 0, 0)
    holes = [stone_window(m, a, LINE - 2.3, 2.85, 3.95)]
    a.panel(m, FACE, 0, LINE, LOW, TOP, holes)
    rough(m, a, LINE, LOW + 1.4, 170, 2, [(LINE - 2.3, 3.4, 1.0, .9), (LINE - 5, 2.8, 2.2, 1.9)])
    pent(m, a, 0, LINE, (0, 1))
    b = wall(LONG, 0, LINE, 0)
    wide = LONG - LINE
    b.panel(m, 'stone_rubble__aaa08a', 0, wide, LOW - .6, .7)
    windows = [casement(m, b, s(11.4), 5.5, 6.4, .8), casement(m, b, s(10.6), 2.9, 3.8, .8)]
    plaster(m, b, .7, 6.84, windows)
    b.block(m, 'stone_plinth__c9bfa8', s(11.4) - .56, s(11.4) - .4, 5.4, 6.5, -.05, .03)
    b.block(m, 'stone_plinth__c9bfa8', s(11.4) + .4, s(11.4) + .56, 5.4, 6.5, -.05, .03)
    turn = wall(LINE, 0, LINE, BACK + .02)                    # the plaster steps back to the gallery
    plaster(m, turn, TOP - .02, 6.84)
    turn.shape(m, WHITE, [(0, 6.84), (turn.length, 6.84), (turn.length, 7.1)], 0)
    return f


def rear_sides(m):
    """guess: the same rubble and plaster with fewer windows."""
    f = wall(0, SHORT, LONG, SHORT)
    f.panel(m, FACE, 0, LONG, LOW, TOP, [stone_window(m, f, c, 2.9, 3.88) for c in (3.0, 7.0, 11.0)])
    rough(m, f, LONG, 1.0, 90, 3, [(c, 3.4, 1.0, .9) for c in (3.0, 7.0, 11.0)])
    pent(m, f, 0, LONG, (1, 0))
    up = wall(BACK, SHORT - BACK, LONG, SHORT - BACK)
    plaster(m, up, TOP, 6.93, [casement(m, up, c, 5.28, 6.25) for c in (2.6, 6.6, 10.6)])
    up.panel(m, WHITE, 0, up.length - .25, 6.93, 7.08)       # the last corner lies under the hip
    g = wall(LONG, SHORT, LONG, 0)
    g.panel(m, FACE, 0, SHORT, LOW - .4, TOP, [stone_window(m, g, c, 2.9, 3.88) for c in (3.0, 7.2)])
    rough(m, g, SHORT, .6, 70, 4, [(c, 3.4, 1.0, .9) for c in (3.0, 7.2)])
    g.shape(m, WHITE, [(0, TOP), (BACK, TOP), (BACK, TOP + .34)], 0)
    high = wall(LONG, SHORT - BACK, LONG, 0)
    plaster(m, high, TOP, 6.84, [casement(m, high, c - BACK, 5.28, 6.25) for c in (3.0, 7.2)])
    return f, g


def build(m, grade):
    street_side(m)
    front = yard_side(m)
    rear = rear_sides(m)
    quoins(m)
    gallery(m)
    main_roof(m)
    yard(m, grade)
    for f in (front, wall(0, 0, 0, SHORT), *rear):
        f.solid(m, 0, f.length, LOW, 7)


NAME = 'Вірменська садиба на Довгій, 11'
SIGHTS = {'armenian-manor': Sight(NAME, WAY, build, replaces=(WAY,), reach=40)}
