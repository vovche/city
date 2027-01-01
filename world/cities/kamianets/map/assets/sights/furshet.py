"""The supermarket "Фуршет" at Stepana Bandery street 43 as it stood in June 2015, OpenStreetMap way 337464398.

A long low house with a waving yellow cornice, the name in red letters, a row of boards, windows with red and yellow strips,
the entrance across the south-east corner under a round canopy with a dome; a blue annex and yellow shops to the north
(way 800118413). Another supermarket stands there today: the player who grew up here asked for the one of 2015.
A screenshot of Google Street View of that year was looked at and measured, nothing of it is in the repository: its camera was found from
the corners of the brick tower behind (map), so lengths are within 0.5 m and heights within 0.3 m.
guess: the south, west and north sides, the roof, the back of the annex, most of the neighbour. The boards carry pictures and
words of this game, no trade marks and no faces. Outlines (c) OpenStreetMap contributors, ODbL.
"""
import math

import furshet_boards as boards
from boys_gymnasium_kit import guard, quad
from commercial_bank_parts import Side, place, slab
from furshet_parts import (DARK, FELT, GLASS, GREY, HIGH, LOW, POSTS, STEEL, STONE, UNDER, WHITE, YELLOW, annex, canopy,
                           neighbour, wave)
from sight_kit import Sight, flight

WAY, SHOPS = 337464398, 800118413
SOUTH, NORTH = (1094.2, -553.6), (1091.2, -599.2)      # the street front on the map
FLOOR, SHOPS_FLOOR = 80.35, 80.35
DEEP, CUT, END = 40.0, 8.3, 39.0
WEST, SIDE = 3.9, -4.4                                  # the south side stands under the canopy, inside the outline on the map
FOOT, BACK, SILL, HEAD, ROOF = -1.6, -2.6, .22, 2.95, 7.0
PANEL, BOARD, CLEAR = 3.08, 5.32, 6.13                 # foot and head of the boards, head of the narrow windows over them
EDGE, PAVING = 9.0, 'floor_paving__9b968c'
PICTURES = (boards.bread_board, boards.juice_board, boards.cheese_board, boards.fruit_board, boards.greens_board, boards.drinks_board)
BLUE_STEEL = 'metal_painted__33588f'


def front(m):
    f = Side((0, 0), (POSTS[-1], 0))
    quad(m, f, YELLOW, CUT, POSTS[0], PANEL, HIGH, 0)
    quad(m, f, GREY, CUT, POSTS[1], SILL, PANEL, 0)
    quad(m, f, STONE, CUT, END, FOOT, SILL, .08 if m.full else 0)
    m.lid(STONE, [f.at(CUT, .08), f.at(END, .08), f.at(END, 0), f.at(CUT, 0)], SILL)
    windows(m, f)
    for k, ((a, b), picture) in enumerate(zip(zip(POSTS, POSTS[1:]), PICTURES)):
        quad(m, f, UNDER, a, b, PANEL - .15, LOW + .1, 0)
        slab(m, f, UNDER, a, b, BOARD - .02, BOARD + .14, .2)
        slab(m, f, UNDER, a, b, PANEL - .15, PANEL, .12)
        quad(m, f, GLASS, a + .15, b - .15, BOARD + .16, CLEAR, .02)
        for n in range(1, 3) if m.full else ():
            s = a + (b - a) * n / 3
            slab(m, f, WHITE, s - .06, s + .06, BOARD + .14, CLEAR, .06)
        picture(m, boards.Fitted(f, a + .12, b - .12, PANEL + .03, BOARD - .05), 0, boards.Fitted.WIDE, 0, boards.Fitted.HIGH, .1)
        if m.full:
            for s in (a + (b - a) * .3, a + (b - a) * .72):   # lamps over the boards
                f.block(m, DARK, s - .1, s + .1, BOARD + .12, BOARD + .3, .2, .5)
            post(m, f, b)
    post(m, f, POSTS[0])
    boards.triangle(m, f, 11.65, 6.12, 1.95)
    boards.word(m, f, 14.0, 5.95, 2.0)
    if m.full:
        for s in (12.2, 13.3, 15.1, 17.6, 19.8, 22.0):
            m.beam(DARK, f.p(s, 6.6, 0), f.p(s, 6.6, 1.95), .06)
        for s in (POSTS[0] + .12, POSTS[2], POSTS[3], END - .1):      # white rainwater pipes
            m.beam(WHITE, f.p(s, SILL - .3, .16), f.p(s, PANEL, .16), .11)


def post(m, f, s):
    """The blue brackets that hold the cornice."""
    m.beam(BLUE_STEEL, f.p(s, BOARD + .1, .16), f.p(s, LOW, .16), .14)
    if m.full:
        m.beam(BLUE_STEEL, f.p(s, BOARD + .3, .2), f.p(s, LOW, .7), .08)


def windows(m, f):
    """Twelve windows: a pane above, two below with strips of cloth behind them."""
    s0, s1 = POSTS[1], END
    quad(m, f, GLASS, s0, s1, SILL, HEAD, -.02 if m.full else .01)
    count = 12
    for k in range(count):
        a, b = s0 + (s1 - s0) * k / count, s0 + (s1 - s0) * (k + 1) / count
        boards.strips(m, f, a + .1, b - .1, SILL + .17, 2.3, 0 if m.full else .03, k // 3 + k % 2 * 2)
        if m.full:
            slab(m, f, WHITE, a - .09, a + .09, SILL, HEAD, .07)
            slab(m, f, WHITE, (a + b) / 2 - .035, (a + b) / 2 + .035, SILL, 2.45, .05)
    for y, high in ((SILL, .1), (2.4, .1), (HEAD - .06, .12)):
        slab(m, f, WHITE, s0, s1, y, y + high, .06)


def entrance(m):
    """The cut corner: a glass front with a door of two leaves, two tall boards over it."""
    f = Side((WEST, SIDE), (CUT, 0))
    long, head = f.length, 3.2
    s0, s1 = long - 5.75, long - .3
    quad(m, f, YELLOW, 0, long, head, HIGH - .2, 0)
    quad(m, f, GREY, 0, s0, 0, head, 0)
    quad(m, f, GREY, s1, long, 0, head, 0)
    quad(m, f, GLASS, s0, s1, 0, head, 0)
    door = (s0 + 1.75, s0 + 3.75)
    for s in (s0, s0 + .85, *door, s1 - .8, s1):
        slab(m, f, WHITE, s - .06, s + .06, 0, head, .09)
    for y in (0, 2.15, head - .11):
        slab(m, f, WHITE, s0, s1, y, y + .11, .08)
    if m.full:
        middle = sum(door) / 2
        for s in (middle, door[0] + .35, door[1] - .35):
            slab(m, f, WHITE, s - .04, s + .04, 0, head, .1)
        quad(m, f, WHITE, *door, .1, .75, .07)
        for s in (middle - .16, middle + .12):
            f.block(m, STEEL, s, s + .05, 1.0, 1.5, .1, .17)
        for s in (s0 + .43, s0 + 1.3, middle - .32, middle + .32, s1 - 1.3, s1 - .4):
            quad(m, f, boards.YELLOW if s < middle else boards.RED, s - .24, s + .24, .85, 1.95, .03)
        for s in (door[0] - .3, door[1] + .3):               # bins beside the door
            f.block(m, DARK, s - .18, s + .18, 0, .7, .25, .6)
    slab(m, f, WHITE, long - 5.2, long - .05, 3.38, 7.05, .1)
    boards.cooler_boards(m, f, long - 5.1, long - .15, 3.48, 6.95, .12)


def other_sides(m):
    """guess: grey sheets under a yellow band; a few windows to the car park in the south."""
    ring = [(END, 0), (END, -DEEP), (WEST, -DEEP), (WEST, SIDE)]
    for k, (a, b) in enumerate(zip(ring, ring[1:])):
        f = Side(a, b)
        quad(m, f, GREY, 0, f.length, SILL, 5.4, 0)
        quad(m, f, STONE, 0, f.length, BACK, SILL, .05 if m.full else 0)
        quad(m, f, YELLOW, 0, f.length, 5.4, HIGH - .2, .12 if m.full else 0)
        if k == 2:
            for n in range(5):
                s = f.length - 9 - 5 * n
                slab(m, f, WHITE, s - 1.7, s + 1.7, .8, 2.9, .06)
                for u in (-1, 1):
                    quad(m, f, GLASS, s + u * .82 - .74, s + u * .82 + .74, .92, 2.78, .07)
        elif k == 1:
            for s in (8.0, 26.0):
                slab(m, f, 'metal_painted__9a9c9c', s - 1.5, s + 1.5, -.8, 2.4, .08)
    roof = [(CUT, 0), *ring]
    m.lid(FELT, roof, ROOF)
    if m.full:
        for a, b in zip(roof, roof[1:] + roof[:1]):
            quad(m, Side(b, a), UNDER, 0, math.dist(a, b), ROOF, HIGH - .2, .12)
        for x, z in ((14, -14), (27, -26), (34, -10)):
            m.box(STEEL, (x, z), (1, 0), 1.3, .8, ROOF, ROOF + 1.2)


def overhang(m):
    """The last bay runs on past the house, over the way to the annex."""
    m.lid(UNDER, [(END, 0), (POSTS[-1], 0), (POSTS[-1], -2.6), (END, -2.6)], PANEL - .15, (0, -1, 0))
    for a, b in (((POSTS[-1], 0), (POSTS[-1], -2.6)), ((POSTS[-1], -2.6), (END, -2.6))):
        quad(m, Side(a, b), YELLOW, 0, math.dist(a, b), PANEL - .15, HIGH - .02, 0)
    m.lid(FELT, [(END, -.2), (POSTS[-1], -.2), (POSTS[-1], -2.6), (END, -2.6)], HIGH - .02)
    for z in (-.15, -2.4):
        m.box(WHITE, (POSTS[-1] - .15, z), (1, 0), .1, .1, FOOT, PANEL)
        m.solid((POSTS[-1] - .45, z), (POSTS[-1] + .15, z), .3, FOOT, PANEL)
    m.solid((END, -1.3), (POSTS[-1], -1.3), 1.3, PANEL - .15, HIGH)


def terrace(m, ground):
    """Level paving before the house behind a low wall of rubble, with stairs down to the south; to the north the street comes up."""
    west, back, end = -4.5, -9.5, 45.5
    m.lid(PAVING, [(west, back), (west, EDGE), (end, EDGE), (end, -2.6), (END, -2.6), (END, 0), (CUT, 0), (WEST, SIDE), (WEST, back)], 0)
    for a, b in (((west, EDGE), (end, EDGE)), ((end, EDGE), (end, -2.6)), ((WEST, back), (west, back))):
        f = Side(a, b)
        quad(m, f, STONE, 0, f.length, FOOT, 0, 0)
    wall = Side((west, EDGE - .5), (end, EDGE - .5))
    wall.block(m, STONE, 0, wall.length, FOOT, .12, 0, .55)
    middle, half = (EDGE + back) / 2, (EDGE - back) / 2
    low = min(ground(west - 2.6, z) for z in (back, middle, EDGE))
    flight(m, 'stone_plinth__8f8c86', (west - 2.6, middle), (west, middle), half, low, 0)
    m.deck(EDGE / 2, (west, EDGE / 2, 0), (end, EDGE / 2, 0))
    m.deck(half - EDGE / 2, (west, back / 2, 0), (WEST, back / 2, 0))
    m.deck(2.2, ((WEST + CUT) / 2, -2.2, 0), (CUT, 0, 0))
    m.deck((EDGE + 2.6) / 2, (end, (EDGE - 2.6) / 2, 0), (end + 2.5, (EDGE - 2.6) / 2, ground(end + 2.5, 3)))   # down to the ground


def build(m, grade):
    street = Side(SOUTH, NORTH)
    ground = lambda x, z: grade(*street.at(x, z)) - FLOOR
    own = type(m)(m.full)
    front(own)
    entrance(own)
    other_sides(own)
    overhang(own)
    wave(own)
    canopy(own)
    annex(own, ground)
    terrace(own, ground)
    guard(own, [(END, 0), (END, -DEEP), (WEST, -DEEP), (WEST, SIDE), (CUT, 0)], BACK, HIGH)
    place(m, own, street, FLOOR)
    neighbour(m, SHOPS, SHOPS_FLOOR)


SIGHTS = {'furshet': Sight('Супермаркет «Фуршет», Степана Бандери, 43, стан 2015 року', WAY, build, replaces=(WAY, SHOPS), reach=75)}
