"""The communications house with the main post office, Soborna street 9, OpenStreetMap way 337924033; opened on 22 April 1982.

A slab of four storeys: three bands of windows between steel ribs, folded sheets over and under every window, a deep canopy
on widening columns before the glazed ground floor, "БУДИНОК ЗВЯЗКУ" in letters on the roof (without an apostrophe, as they
stand there). The yellow board "ПОШТА" marks the door of the post office, the blue band belongs to the telephone company.
At the west end the unfinished red-brick block with a steel spire (communications_house_block.py). Photographs: Commons "Ялина колюча 01" (2017?, from the
south-east), "Ялина колюча по вулиці Соборній, 9" (from the south), k-p.net.ua 3538 (panorama) and 3517 (night, 2013).
Measured: the outline (map), 55 bays of 1.5 m counted on the photographs, a column to every fourth bay; heights from the
bays: 3.35 m a storey. The map says five storeys, the photographs show four.
guess: the back, the doors under the canopy, the roof. Left out: advertisements,
the marks of the companies, the digital clock. Outlines (c) OpenStreetMap contributors, ODbL.
"""
from block_letters import write
from boys_gymnasium_kit import quad
from commercial_bank_parts import Side, place, slab
from communications_house_block import brick_block
from communications_house_parts import (BAY, CURTAIN, FELT, FRAME, GLASS, GRANITE, HIGH, JOINT, RIB, SHEET, SILLS, STEEL,
                                        STEP, WALL, column, lattice, layers, rail, window_band)
from sight_kit import DOWN, UP, Sight

WAY = 337924033
WEST, EAST = (803.4, -327.1), (886.3, -326.1)          # the ribbed front on the map
FLOOR = 81.7
LONG, DEEP, TOP = 82.9, 12.0, 16.15
EDGE = .2                                              # what is left of the front beside 55 bays
CANOPY, REACH, UNDER, OVER = (10.0, 70.0), 5.7, 3.4, 4.75
RECESS = -2.4
POST, PHONE = 27.4, 50.0                               # middles of the two doors
YELLOW, INK, BLUE = 'metal_painted__ecd23c', 'plain__23211c', 'metal_painted__1f58a8'
WHITE, LETTER = 'metal_painted__eceeea', 'metal_painted__d9d9d2'


def ribs(m, f, y0, y1, step=1):
    for k in range(0, 56, step):
        s = EDGE + k * BAY
        slab(m, f, RIB, s - .045, s + .045, y0, y1, .2)


def front(m):
    f = Side((0, 0), (LONG, 0))
    bands = [(y, HIGH) for y in SILLS]
    layers(m, f, WALL, 0, LONG, UNDER, TOP, bands)
    for k, y in enumerate(SILLS):
        window_band(m, f, EDGE, LONG - EDGE, y, HIGH, BAY, range(1, 54), k)
        if m.full:                                       # the wall goes round the ends of the band
            for s0, s1 in ((0, EDGE), (LONG - EDGE, LONG)):
                quad(m, f, WALL, s0, s1, y, y + HIGH, 0)
        else:
            for low in (y - .46, y + HIGH - .14):
                quad(m, f, SHEET, EDGE + BAY, LONG - EDGE - BAY, low, low + .52, .08)
    if m.full:
        ribs(m, f, UNDER + 1.4, TOP + .03)
        for s, y in ((15.1, 8.0), (33.4, 11.2), (59.2, 7.9), (74.0, 11.3)):
            f.block(m, WHITE, s - .42, s + .42, y, y + .6, .1, .45)
    slab(m, f, RIB, 0, LONG, TOP - .02, TOP + .1, .24)
    ends(m, f)


def ends(m, f):
    """The ground floor beside the canopy: large windows over red granite."""
    for s0, s1 in ((0, CANOPY[0]), (CANOPY[1], LONG)):
        layers(m, f, WALL, s0, s1, .9, UNDER, [(1.0, 2.1)])
        quad(m, f, GRANITE, s0, s1 + (.05 if s0 else 0), -1.6, .9, .06 if m.full else 0)
        bays = round((s1 - s0) / 2.5)
        window_band(m, f, s0, s1, 1.0, 2.1, (s1 - s0) / bays, seed=5)
        for k in range(1, bays) if m.full else ():
            s = s0 + (s1 - s0) * k / bays
            slab(m, f, GRANITE, s - .2, s + .2, .9, UNDER, .08)


def ground_floor(m):
    """The glazed wall under the canopy, set back behind the front; doors of four leaves at the post and the telephones."""
    s0, s1 = CANOPY
    f = Side((s0, RECESS), (s1, RECESS))
    long = s1 - s0
    quad(m, f, GRANITE, 0, long, 0, .35, .03)
    quad(m, f, WALL, 0, long, 2.95, UNDER, .03)
    doors = [d - s0 for d in (POST, PHONE)]
    quad(m, f, GLASS, 0, long, .35, 2.95, 0)
    for s in doors:
        quad(m, f, CURTAIN if m.full else FRAME, s - 1.9, s + 1.9, .02, 2.95, .05)
        for k in range(5) if m.full else ():
            slab(m, f, WHITE, s - 1.9 + k * .95 - .06, s - 1.9 + k * .95 + .06, 0, 2.95, .13)
        for y in (.02, 1.0, 2.2, 2.85) if m.full else ():
            slab(m, f, WHITE, s - 1.9, s + 1.9, y, y + .1, .11)
        for k in (-.12, .06) if m.full else ():
            f.block(m, STEEL, s + k, s + k + .05, .85, 1.35, .13, .2)
    for k in range(41) if m.full else ():
        s = k * 1.5
        if all(abs(s - d) > 1.95 for d in doors):
            slab(m, f, GRANITE if k % 4 == 0 else FRAME, s - (.28 if k % 4 == 0 else .05), s + (.28 if k % 4 == 0 else .05),
                 .35, 2.95, .1)
    if m.full:                                           # the plate beside the door of the post office
        s = doors[0] + 3.0
        slab(m, f, YELLOW, s - .75, s + .75, 1.45, 2.05, .16, .1)
        write(m, f, INK, 'УКРПОШТА', s - .66, 1.65, .13, .2, .17, .165, bold=.034)
    for s, k in ((s0, 1), (s1, -1)):                      # the cheeks of the recess
        side = Side((s, 0), (s, RECESS)) if k > 0 else Side((s, RECESS), (s, 0))
        quad(m, side, GRANITE, 0, -RECESS, -.1, UNDER, 0)


def canopy(m):
    s0, s1 = CANOPY
    f = Side((s0, REACH), (s1, REACH))
    long = s1 - s0
    ring = [(s0, REACH), (s1, REACH), (s1, 0), (s0, 0)]
    m.lid('plaster_worn__9c968a', [(s0, REACH), (s1, REACH), (s1, RECESS), (s0, RECESS)], UNDER, DOWN)
    m.lid(FELT, ring, OVER)
    for a, b in ((ring[0], ring[1]), (ring[1], ring[2]), (ring[3], ring[0])):
        side = Side(a, b)
        quad(m, side, SHEET, 0, side.length, UNDER, OVER, 0)
        for k in range(round(side.length / .3)) if m.full else ():
            quad(m, side, 'metal_painted__7a766f', k * .3, k * .3 + .12, UNDER, OVER, .012)
        slab(m, side, STEEL, -.02, side.length + .02, OVER - .06, OVER + .04, .05)
    slab(m, f, YELLOW, POST - s0 - 2.6, POST - s0 + 2.6, UNDER + .05, OVER + .1, .12)
    write(m, f, INK, 'ПОШТА', POST - s0 - 1.62, UNDER + .33, .56, .82, .67, .13)
    for k in (-1, 1) if m.full else ():                   # the round marks beside the word stay blank
        s, y = POST - s0 + k * 2.12, UNDER + .74
        f.shape(m, INK, [(s + .27 * u, y + .27 * v) for u, v in ((1, 0), (.7, .7), (0, 1), (-.7, .7), (-1, 0), (-.7, -.7), (0, -1),
                                                                (.7, -.7))], .13)
    blue = (38.0 - s0, 63.5 - s0)
    slab(m, f, BLUE, *blue, UNDER - .05, OVER + .15, .14)
    write(m, f, BLUE, 'УКРТЕЛЕКОМ', blue[0] + 5.2, OVER + .3, 1.0, 1.35, 1.24, -.5, .16)
    for k in range(11):
        column(m, (s0 + long * k / 10 + (.6 if k == 0 else -.6 if k == 10 else 0), REACH - 1.3), 0, UNDER)


def porch(m, street, ground):
    """The floor under the canopy and the stairs along its whole front, down to the ground."""
    s0, s1 = CANOPY
    edge, count = REACH - .7, 6
    low = min(ground(s, edge + 2) for s in (s0, (s0 + s1) / 2, s1))
    m.lid(STEP, [(s0, edge), (s1, edge), (s1, RECESS), (s0, RECESS)], 0)
    rise = -(low + .02) / count
    for k in range(count):
        z, y = edge + .33 * k, -rise * k
        f = Side((s0, z), (s1, z))
        quad(m, f, GRANITE, 0, s1 - s0, y - rise, y, 0)
        if k:
            m.lid(STEP, [(s0, z), (s1, z), (s1, z - .33), (s0, z - .33)], y)
    foot = edge + .33 * (count - 1)
    near, far, long = 1.9, 3.5, 8.4                       # the ramp at the east end: its two edges, its length
    for s, k, back in ((s0, -1, 0), (s1, 1, far)):        # granite cheeks beside the stairs, the floor behind them
        m.box(GRANITE, (s + k * .3, (foot + back) / 2 + .3), (0, 1), (foot - back) / 2 + .3, .3, low - 1, .32)
        m.solid((s + k * .3, back), (s + k * .3, foot + .6), .3, low - 1, .32)
        rail(m, [(s + k * .3, .32, back), (s + k * .3, .32, foot + .5)])
    end = ground(s1 + long, (near + far) / 2) + .02
    m.face(STEP, [(s1, 0, far), (s1 + long, end, far), (s1 + long, end, near), (s1, 0, near)], UP)
    for z, k in ((far, 1), (near, -1)):
        m.face(GRANITE, [(s1, low - 1, z), (s1 + long, low - 1, z), (s1 + long, end, z), (s1, 0, z)], (0, 0, k))
        rail(m, [(s1 + .1, 0, z - k * .08), (s1 + long, end, z - k * .08)])
    at = lambda s, z, y: (*street.at(s, z), y + FLOOR)
    middle = (s0 + s1) / 2
    slope = (near + far) / 2
    return [((s1 - s0) / 2, at(middle, RECESS + .3, 0), at(middle, edge, 0), at(middle, foot + .33, low)),
            ((far - near) / 2, at(s1 - .8, slope, 0), at(s1, slope, 0), at(s1 + long, slope, end))]


def back_and_ends(m, ground):
    """guess: the back has the same bands without the sheets; the east end is blank but for its joints."""
    east, back, west = Side((LONG, 0), (LONG, -DEEP)), Side((LONG, -DEEP), (0, -DEEP)), Side((0, -DEEP), (0, 0))
    m.panel(WALL, (LONG, 0), (LONG, -DEEP), .9, TOP)
    quad(m, east, GRANITE, -.06, DEEP, -1.6, .9, .05)
    for y in (2.5, 4.2, 5.85, 7.5, 9.2, 10.85, 12.5, 14.2) if m.full else ():
        quad(m, east, JOINT, 0, DEEP, y, y + .035, .012)
    slab(m, east, RIB, -.05, .1, .9, TOP + .05, .1)
    rows = [(1.0, 2.1)] + [(y, HIGH) for y in SILLS]
    layers(m, back, WALL, 0, LONG, -1.6, TOP, rows)
    for k, (y, high) in enumerate(rows):
        window_band(m, back, 0, LONG, y, high, LONG / 28, seed=k + 6)
    m.panel(WALL, (0, -DEEP), (0, 0), -1.6, TOP)
    slab(m, west, RIB, 0, DEEP, TOP - .02, TOP + .1, .1)
    slab(m, east, RIB, 0, DEEP, TOP - .02, TOP + .1, .1)
    slab(m, back, RIB, 0, LONG, TOP - .02, TOP + .1, .1)
    m.lid(FELT, [(0, 0), (LONG, 0), (LONG, -DEEP), (0, -DEEP)], TOP + .1)
    x0, x1, z1 = 67.0, 71.9, -19.75                       # the passage to the telephone exchange
    for a, b in (((x1, -DEEP), (x1, z1)), ((x0, z1), (x0, -DEEP))):
        side = Side(a, b)
        layers(m, side, WALL, 0, side.length, -1.6, 7.2, [(1.0, 1.9), (4.4, 1.9)])
        for y in (1.0, 4.4):
            window_band(m, side, 0, side.length, y, 1.9, side.length / 3, seed=3)
        m.solid((x0 + .3 if a[0] == x0 else x1 - .3, -DEEP), (x0 + .3 if a[0] == x0 else x1 - .3, z1), .3, -1.6, 7.2)
    m.lid(FELT, [(x0, -DEEP), (x1, -DEEP), (x1, z1), (x0, z1)], 7.2)


def on_the_roof(m):
    f = Side((0, -.5), (LONG, -.5))
    y = TOP + .75
    write(m, f, LETTER, 'БУДИНОК ЗВЯЗКУ', 25.6, y, 1.4, 1.85, 2.04, .12, .24, .27)
    for k in range(14) if m.full else ():
        if k != 7:
            for u in (.3, 1.1):
                s = 25.6 + 2.04 * k + u
                m.beam(STEEL, (s, TOP, -.5), (s, y + .3, -.5), .06)
                m.beam(STEEL, (s, TOP, -1.7), (s, y + 1.2, -.55), .05)
    if m.full:
        m.beam(STEEL, (25.4, y - .08, -.5), (54.0, y - .08, -.5), .08)
        rail(m, [(63, TOP, -.7), (81, TOP, -.7)], 1.3, STEEL)
    mast = (75.0, -8.5)
    lattice(m, STEEL, mast, TOP, TOP + 13, .42, .3, 13, 3, .07)
    m.beam(STEEL, (mast[0], TOP + 12.5, mast[1]), (mast[0], TOP + 15, mast[1]), .07)
    for k, (u, v) in enumerate(((1, 0), (-.5, .87), (-.5, -.87))):
        m.beam(WHITE, (mast[0] + u * .7, TOP + 11.3, mast[1] + v * .7), (mast[0] + u * .7, TOP + 13.2, mast[1] + v * .7), .24, .16)
        if m.full:
            m.beam(STEEL, (mast[0] + u * 6.5, TOP + .1, mast[1] + v * 3.3), (mast[0] + u * .3, TOP + 9, mast[1] + v * .3), .025)


def build(m, grade):
    street = Side(WEST, EAST)
    ground = lambda x, z: grade(*street.at(x, z)) - FLOOR
    own = type(m)(m.full)
    front(own)
    ground_floor(own)
    canopy(own)
    decks = porch(own, street, ground)
    back_and_ends(own, ground)
    on_the_roof(own)
    brick_block(own)
    s0, s1 = CANOPY
    for a, b, z in ((0, s0, 0), (s0, s1, RECESS), (s1, LONG, 0)):
        own.solid((a, z - .3), (b, z - .3), .3, -1.6, UNDER)
    own.solid((0, -.3), (LONG, -.3), .3, UNDER, TOP)
    for x in (s0, s1):
        own.solid((x, 0), (x, RECESS), .3, -1.6, UNDER)
    own.solid((LONG - .3, 0), (LONG - .3, -DEEP), .3, -1.6, TOP)
    own.solid((0, .3 - DEEP), (LONG, .3 - DEEP), .3, -1.6, TOP)
    own.solid((s0, REACH / 2), (s1, REACH / 2), REACH / 2, UNDER, OVER)
    place(m, own, street, FLOOR)
    for half, *points in decks:
        m.deck(half, *points)


SIGHTS = {'communications-house': Sight("Будинок зв'язку, головне поштове відділення, Соборна, 9", WAY, build,
                                        replaces=(WAY,), reach=40)}
