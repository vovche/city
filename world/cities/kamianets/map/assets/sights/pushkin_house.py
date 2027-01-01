"""The Pushkin People's House, now the city House of Culture, Shevchenka street 20 (OpenStreetMap way 343681938).

Two houses in one. To the street (north-east) stands the older low wing: three small gables, arched windows, blind
arches, cut corners, a rubble foot (a-shev-20/00-03). To the square (south-east) looks the later block: six Corinthian
columns 9.8 m high under a pediment, a side bay at either end (00, 04, 06). Behind them rise the hall and the stage with
blind arcades; a low wing with pairs of narrow windows runs beside the garden (memory-square/11, 04 far left).
Places and heights were found by least squares from 00, 01, 03, 04, 06 and memory-square/11 together (about 200 points,
mean error 1.5-3 pixels), the mapped outline gave the scale: portico floor to its cornice 11.5 m, to its tip 14.6 m.
Colours are those of 2024 (03): cream walls, rose-beige trim and corner stones, dark brown metal on the eaves; in
2014-2016 the house was yellow and white. Only the wing and the edge of the front block are seen in 2024.
The square stands on pads of the terrain (it falls 0.6 m along the portico): four low steps die out towards the street
(06), a low rubble wall and an open outer stair over a cellar door close the garden side (memory-square/11, 04).
Left out: plaques, the notice boards, flags, signs, the pink paint of one bay.
guess: white columns after the repaint, brown roofs of wing and front (grey sheet in 2014), the yard side (north-west),
the far end, how deep the cellar door goes, roofs that no view shows, how the hall meets the wing.
The bust before the house is a model of its own.
Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

from commercial_bank_parts import Side, place
from pushkin_house_front import BAY_END, COLUMN_O, END, MID, STEP_M, WALL, front
from pushkin_house_parts import COPING, PAVING, RUBBLE, STEP, run
from pushkin_house_rear import REAR, STAGE, WING_X, rear
from pushkin_house_wing import EAST, SOUTH, WEST_END, wing
from sight_kit import DOWN, UP, Frame, Mesh, Sight, lantern, walls

WAY, FLOOR = 343681938, 89.05
EDGE_X, FIRST = 39.9, 9.3                            # the edge of the paved floor and where it begins
RISE, TREAD, STEPS, STEP_END = .15, .4, 4, 34.0      # low steps that die out in the ground towards the street (06)
CORNER = [(EDGE_X, STEP_END), (38.2, 39.3), (31.12, 41.7)]      # the rubble wall of the garden side (memory-square/11, 04)


def forecourt(m):
    """The paved floor under the portico and four low steps before it; the ground rises to its street end, where the mapped
    footway cuts its corner."""
    x0, cut = WALL - .75, lambda x: max(FIRST, 12.5 + (x - EDGE_X) * 1.083)
    knee = EDGE_X - (12.5 - FIRST) / 1.083
    m.lid(STEP, [(x0, FIRST), (knee, FIRST), (knee, STEP_END), (x0, STEP_END)], 0)
    for mat, a, b in ((STEP, knee, 38.2), (PAVING, 38.2, 39.4), (STEP, 39.4, EDGE_X)):
        m.lid(mat, [(a, cut(a)), (b, cut(b)), (b, STEP_END), (a, STEP_END)], 0)
    m.lid(STEP, [(x0, STEP_END), *CORNER, (31.12, 42.1), (WING_X - .1, 42.1), (WING_X - .1, BAY_END - .1), (x0, BAY_END - .1)], 0)
    m.panel(STEP, (knee, FIRST), (x0, FIRST), -1.2, 0)
    m.panel(STEP, (EDGE_X, cut(EDGE_X)), (knee, FIRST), -1.2, 0)
    for k in range(STEPS + 1):
        x, y = EDGE_X + TREAD * k, -RISE * k
        low = y - RISE if k < STEPS else -1.6
        m.panel(STEP, (x, STEP_END), (x, cut(x)), low, y)
        if k:
            m.lid(STEP, [(x - TREAD, cut(x - TREAD)), (x, cut(x)), (x, STEP_END), (x - TREAD, STEP_END)], y)
            m.panel(STEP, (x, cut(x)), (x - TREAD, cut(x - TREAD)), -1.6, y)
            m.panel(STEP, (x - TREAD, STEP_END), (x, STEP_END), -1.6, y)
    middle, last = (x0 + EDGE_X) / 2, (12.5 + STEP_END) / 2
    m.deck((knee - x0) / 2, ((x0 + knee) / 2, FIRST, 0), ((x0 + knee) / 2, 12.5, 0))
    m.deck((EDGE_X - x0) / 2, (middle, 12.5, 0), (middle, STEP_END, 0))
    m.deck((38.2 - x0) / 2, ((x0 + 38.2) / 2, STEP_END, 0), ((x0 + 38.2) / 2, 39.3, 0))
    m.deck(.95, (WING_X, 40.7, 0), (35, 40.0, 0))
    m.deck((STEP_END - 12.5) / 2, (EDGE_X, last, 0), (EDGE_X + TREAD * STEPS, last, -RISE * STEPS))


def garden_wall(m):
    """The low rubble wall under a pale coping round the garden side of the floor; beside the outer stair it slopes down."""
    for a, b in zip(CORNER, CORNER[1:]):
        f = Side(b, a)
        f.panel(m, RUBBLE, 0, f.length, -2.4, 0)
    run(m, COPING, CORNER[::-1], [(0, -.07), (.07, -.07), (.07, .05), (-.3, .05), (-.3, 0)])
    m.panel(RUBBLE, (WING_X, 42.1), (31.12, 42.1), -2.4, 0)
    top = lambda z: .05 - max(z - 41.9, 0) * .5
    for z0, z1 in ((41.66, 41.9), (41.9, 44.0)):         # the sloping cheek between the stair and the grass
        for x, k in ((31.06, -1), (31.32, 1)):
            m.face(RUBBLE, [(x, -2.4, z0), (x, -2.4, z1), (x, top(z1) - .1, z1), (x, top(z0) - .1, z0)], (k, 0, 0))
        m.face(COPING, [(31.0, top(z0), z0), (31.38, top(z0), z0), (31.38, top(z1), z1), (31.0, top(z1), z1)], UP)
        for x, k in ((31.0, -1), (31.38, 1)):
            m.face(COPING, [(x, top(z0) - .1, z0), (x, top(z1) - .1, z1), (x, top(z1), z1), (x, top(z0), z0)], (k, 0, 0))
        m.face(COPING, [(31.0, top(z0) - .1, z0), (31.38, top(z0) - .1, z0), (31.38, top(z1) - .1, z1),
                        (31.0, top(z1) - .1, z1)], DOWN)
    m.panel(RUBBLE, (31.06, 44.0), (31.32, 44.0), -2.4, top(44) - .1)
    m.panel(COPING, (31.0, 44.0), (31.38, 44.0), top(44) - .1, top(44))
    m.panel(COPING, (31.38, 41.66), (31.0, 41.66), -.05, .05)
    for a, b in ((CORNER[0], CORNER[1]), (CORNER[1], CORNER[2]), ((31.19, 41.7), (31.19, 44.0))):
        m.solid(a, b, .1, -2.4, 0)


def guards(m, low):
    """Nobody walks through walls and columns."""
    line = [(EAST, SOUTH), (EAST, 1.77), (27.0, 0), (2.0, 0), (0, 1.75), (0, WEST_END), (-7.2, WEST_END), (-7.2, 42.07), (0,
            42.07),
            (0, 56.85), (6.2, 56.85), (6.2, 67.49), (-7.97, 67.49), (-7.97, REAR), (WING_X, REAR), (WING_X, BAY_END),
            (WALL - .8, BAY_END), (WALL - .8, END), (WALL, END), (WALL, END - 5.42), (WALL + 1.4, END - 5.42),
            (WALL + 1.4, SOUTH + 5.42), (WALL, SOUTH + 5.42), (WALL, SOUTH)]
    for a, b in zip(line, line[1:] + line[:1]):
        f = Frame(a, b)
        m.solid(f.at(-f.length / 2, -.3), f.at(f.length / 2, -.3), .3, low, 9.2 if min(a[1], b[1]) < 56 else 4.3)
    for k in range(6):
        m.round_solid((WALL + COLUMN_O, END - MID - (k - 2.5) * STEP_M * .99), .6, -.5, 9)


def build(m, grade):
    corners = [min(walls(WAY), key=lambda p: math.dist(p, q)) for q in ((455.03, -801.44), (476.7, -782.09))]
    line = Frame(*corners)
    street = Frame(line.at(-line.length / 2), line.at(line.length / 2))
    ground = lambda x, z: grade(*street.at(x - street.length / 2, z)) - FLOOR
    own = Mesh(m.full)
    foot = lambda *places: min(ground(*p) for p in places) - .85
    wing(own, foot((EAST, 0), (0, 0), (0, WEST_END), (EAST, SOUTH)), ground)
    front(own, foot((WALL, SOUTH), (WALL, END), (WALL, BAY_END), (EAST, BAY_END)))
    rear(own, foot((WING_X, BAY_END), (WING_X, REAR), (-7.97, REAR), (0, 42), (STAGE[0], 67)))
    forecourt(own)
    garden_wall(own)
    for x, z, turn in ((34.4, 1.6, 0), (47.3, 21.0, math.pi / 2), (36.4, 37.8, math.pi / 2)):
        y = max(ground(x, z), 0) if FIRST < z < 39 and x < EDGE_X else ground(x, z)
        lantern(own, (x, z), y, turn=turn, height=4.1)
        own.round_solid((x, z), .2, y - .3, y + 4)
    guards(own, -2.6)
    place(m, own, street, FLOOR)


SIGHTS = {'pushkin-house': Sight("Пушкінський народний дім, міський Будинок культури", WAY, build, replaces=(WAY,), reach=45)}
