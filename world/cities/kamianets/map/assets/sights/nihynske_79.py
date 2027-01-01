"""The house of 1929 at Nihynske shose 79 (once a technical school): two storeys of bare grey plaster, now flats.

Photographs of May 2016 (00, 01) and May 2017 (02), Сарапулов, CC BY-SA 4.0. Place: a camera fitted to 01 and 02
gives a front of 25 m to 17 m of side, a blank wing set back at the left end and the sun in front only after noon, so
the front looks west. That is OpenStreetMap way 362356233 with its annex 797532174 (© OpenStreetMap contributors,
ODbL), which has the number 59 on the map. The low house behind the yard in 01 is way 362356231, the brick block
beside the south end in 02 is way 362356227.
Heights, openings, steps, pipes, meters and dishes are measured on that fit; `BASE` is the top of the plinth, 0 of all
heights. Front: four windows, the projection with the year 1929, four windows (the last one below was never there).
South: two blind windows, a balcony before a narrowed door, the walled-up entrance over its steps.
guess: the east side, the north wall behind the annex, the ridge (the eaves hide it), the far sides of the annex.
"""
import math

from nihynske_79_parts import (ANNEX, BASE, BELT, CONCRETE, EAVE, GAS, HIGH, LOW, PATCH, PLINTH, PROJ, TIN, TRIM,
                               WALL, WAY, WHITE, WIRE, Wall, downpipe, glaze, hood, meter, pipe, plate, sill,
                               sweep, vent)
from nihynske_79_stairwell import projection
from nihynske_79_top import annex, main_roof
from nihynske_79_yard import yard
from sight_kit import Sight, outline
from skoro_kit import Win

CORNICE = [(0, 7.0), (.06, 7.04), (.06, 7.12), (.02, 7.16), (.02, 7.32), (.12, 7.36), (.15, 7.48), (.3, 7.58),
           (.42, 7.64), (.46, 7.68), (0, 7.69)]
RIGHT, LEFT = (15.65, 18.1, 20.6, 23.1), (1.95, 4.45, 6.95, 9.4)      # windows of the front, metres from its left end
DISH_TURN = (-.68, .38, .63)                       # the dishes look south-west over the street


def upper(s, **more):
    return Win(s, HIGH, 1.22, 1.82, .13, **more)


def lower(s, w=1.24, lift=0.0):
    return Win(s, LOW + lift, w, 1.92 - lift, .12)


def storeys(m, f, grade, low, high, whites=()):
    """One wall with its windows; `whites` are the places of the lower ones with painted reveals."""
    foot = min(grade(*f.at(s)) for s in (0, f.length / 2, f.length)) - .9 - BASE
    f.sheet(m, WALL, 0, f.length, 3.5, EAVE - .1, high, deep=.24)
    cuts = [0, *((a.s + b.s) / 2 for a, b in zip(low, low[1:])), f.length] if low else [0, f.length]
    for k, (a, b) in enumerate(zip(cuts, cuts[1:])) if m.full else ((0, (0, f.length)),):
        wins = [low[k]] if low and m.full else []
        f.sheet(m, WALL, a, b, foot, 3.5, wins, deep=.24, edge=WHITE if wins and wins[0].s in whites else None)
    m.solid(f.at(0, -.3), f.at(f.length, -.3), .3, BASE + foot, BASE + EAVE)
    return foot


def front(m, f, grade):
    """The street side, photographs 01 and 02."""
    low, high = [lower(s) for s in LEFT + RIGHT[:3]], [upper(s) for s in LEFT + RIGHT]
    storeys(m, f, grade, low, high, LEFT + RIGHT[:3])
    for w in (*low, *high):
        glaze(m, f, w)
        sill(m, f, w, WHITE if w.h < 2 else TIN, .04, .06)
    for w in high:
        hood(m, f, w)
    if not m.full:
        return
    for w, grow in ((low[5], .17), (high[5], .1), (high[6], .12), (high[2], .1), (high[3], .1)):      # cement
        line = [(s, max(h, w.h)) for s, h in w.curve(0, 6)]
        edge = [(s, h - (grow if k in (0, 8) else 0)) for k, (s, h) in enumerate(w.curve(grow, 6))]
        f.ribbon(m, PATCH, line, edge, .012)
    for s in (.95, 3.35, 6.0, 8.35, 16.75, 19.25, 21.95):
        meter(m, f, s, (-.1,) if s < 10 else (-.1, .12))      # one pipe at the left end, 02
    for s, turn in ((3.55, -.5), (8.69, .14), (16.95, 0), (19.45, 0), (22.25, 0)):      # pipes up to the second storey
        pipe(m, f, GAS, [(s, 3.17, .15), (s, 3.2, .42), (s, 3.95, .42), (s, 4.0, .04), (s, 5.4, .04),
                         (s + turn, 5.42, .04)])
    for a, b in ((.1, PROJ[0]), (PROJ[1], f.length + .1)):
        pipe(m, f, GAS, [(a, 3.17, .15), (b, 3.17, .15)], .045)
    for s, y in ((2.6, .45), (7.4, .45), (20.9, .35), (3.3, 4.55), (9.5, 4.35), (18.95, 4.5), (22.6, 4.45),
                 (24.4, 2.85)):
        vent(m, f, s, y)
    for s, y in ((5.6, 5.5), (3.72, 2.9), (15.35, 2.85)):
        plate(m, f, s, y, DISH_TURN)
    for s, e in ((17.9, .5), (22.9, .9), (5.4, -.9)):                                 # loose cables
        pipe(m, f, WIRE, [(s, EAVE - .15, .48), (s + e * .3, 5.5, .05), (s + e * .6, 3.9, .4),
                         (s + e * .65, 3.5, .4), (s + e * .75, 2.95, .03)], .014)


def south(m, f, grade):
    """The side with the old entrance, photograph 01."""
    low = [lower(4.05, 1.27), Win(6.75, 1.95, 1.5, .62, .1), *(lower(s, 1.22) for s in (9.8, 12.15, 14.5))]
    blind = [Win(s, HIGH, 1.32, 1.95, .13, back=WALL) for s in (1.6, 4.17)]
    niche = Win(6.75, 3.95, 1.55, 2.68, .14, back=WALL)
    high = [upper(s) for s in (9.9, 12.2, 14.6)]
    storeys(m, f, grade, low, [*blind, niche, *high], (4.05, 6.75))
    for w in low:
        glaze(m, f, w, 'old' if w.s in (9.8, 12.15) else 'pvc')
        sill(m, f, w, WHITE if w.s < 8 else TIN)
    for w in high:
        glaze(m, f, w, 'old')
    for w in (*blind, niche, *high):
        hood(m, f, w)
        if w is not niche:
            sill(m, f, w, TIN, .1, .16)
    # the narrowed door to the balcony, its breast of bare cement on the belt
    f.slab(m, 'plaster_worn__dddcd7', 6.2, 6.84, 4.0, 6.05, -.19, -.24)
    f.quad(m, 'glass__39434b', 6.27, 6.77, 4.1, 5.98, -.18)
    f.block(m, PATCH, 5.63, 8.0, BASE + 3.72, BASE + 4.8, .42, .54)
    for s in (5.63, 7.88):
        f.block(m, PATCH, s, s + .12, BASE + 3.72, BASE + 4.8, .01, .42)
    f.block(m, CONCRETE, 5.7, 7.95, BASE + 3.85, BASE + 3.98, .01, .44)
    if not m.full:
        return
    f.slab(m, TIN, 5.6, 8.03, 4.8, 4.83, .57, .39)
    lathe_ring = [(7.15 + .09 * math.cos(k * math.pi / 5), 5.72 + .09 * math.sin(k * math.pi / 5)) for k in range(10)]
    m.face(WIRE, [f.p(s, y, -.22) for s, y in lathe_ring], f.out)
    f.quad(m, PATCH, 5.97, 7.53, .02, 1.93, .012)                                     # the walled-up entrance
    for s, r in ((5.45, (-.13, .22)), (8.55, (-.14, .1)), (10.88, (-.1, .07)), (13.3, (-.09,)), (15.6, (-.1, .1))):
        meter(m, f, s, r)
    pipe(m, f, GAS, [(-.15, 3.17, .15), (f.length - .8, 3.17, .15)], .045)
    pipe(m, f, GAS, [(.3, 3.97, .1), (5.62, 3.97, .1)], .028)
    for s, top in ((7.85, 5.62), (9.15, 5.62), (13.85, 5.54)):
        pipe(m, f, GAS, [(s, 3.17, .15), (s, 3.2, .57), (s, 3.97, .57), (s, 4.02, .05), (s, top, .05)])
    for s, y in ((4.3, .42), (11.0, .42), (14.6, .35), (10.1, 4.4)):
        vent(m, f, s, y)
    plate(m, f, .5, 5.6, (-.62, .35, .7))
    downpipe(m, f, .2, EAVE, grade(*f.at(.2, .3)) - BASE, lean=.45)


def plain_sides(m, east, north, grade):
    """guess: the rhythm of the front goes on round the back; the ground there stands higher at the north end."""
    for f, places in ((east, (1.95, 4.45, 6.95, 9.45, 12.5, 15.6, 18.1, 20.6, 23.1)), (north, (2.2, 5.1))):
        low = []
        for s in places:
            need = grade(*f.at(s, .3)) - BASE + .3 - LOW
            low.append(lower(s, 1.22, max(0, need)))
        high = [upper(s) for s in places]
        storeys(m, f, grade, low, high)
        for w in (*low, *high):
            glaze(m, f, w)
            sill(m, f, w)
        for w in high:
            hood(m, f, w)
    for f, s in ((east, .2), (east, east.length - .2)):
        downpipe(m, f, s, EAVE, grade(*f.at(s, .3)) - BASE)


def build(m, grade):
    ring = [outline(WAY)[k] for k in (0, 5, 4, 3)]                # the corners without the seam of the annex
    west, side, east, north = (Wall(ring[k], ring[(k + 1) % 4], BASE) for k in range(4))
    front(m, west, grade)
    south(m, side, grade)
    plain_sides(m, east, north, grade)
    moulding = [(o, y + BASE) for o, y in BELT]
    sweep(m, TRIM, ring, moulding if m.full else moulding[::3], True)
    crown = [(o, y + BASE) for o, y in CORNICE]
    sweep(m, TRIM, ring, crown if m.full else [crown[0], crown[6], crown[9]], True)
    if m.full:
        sweep(m, PLINTH, ring, [(.07, BASE - 1.6), (.07, BASE - .04), (0, BASE)], True)
        for s, lean in ((PROJ[0] - .16, -.3), (PROJ[1] + .16, .3)):
            downpipe(m, west, s, EAVE, grade(*west.at(s, .3)) - BASE, lean=lean)
        downpipe(m, north, north.length - .2, EAVE, grade(*north.at(north.length - .2, .3)) - BASE)
    projection(m, west, grade)
    main_roof(m, ring, west)
    annex(m, grade)
    yard(m, west, side, grade)


SIGHTS = {'nihynske-79': Sight('Nihynske shose 79, the house of 1929', WAY, build, replaces=(WAY, ANNEX), reach=40.0)}
