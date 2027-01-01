"""The telephone exchange behind the communications house, along Ohiienka street, OpenStreetMap way 337924032.

Three tall storeys of pale pebble-dash with wide bands of windows, a thin pipe at every bay of three metres, a plinth of red
granite, stairs with curved railings to a white door near the south end. Photographs: Commons "Ялина колюча 02", "03" (from
the south-east), "Клен гостролистий 01" and "IMG 8123" (the north end). Measured: the outline (map), the bays counted on the
photographs, heights from the bays. The map says nine storeys, the photographs show three.
guess: the back, both ends, the roof, the place of the door along the front (the photographs show the stairs from the side).
Outlines (c) OpenStreetMap contributors, ODbL.
"""
from boys_gymnasium_kit import quad
from commercial_bank_parts import Side, place, slab
from communications_house_parts import FELT, FRAME, GRANITE, RIB, STEP, layers, rail, window_band
from sight_kit import Sight

WAY = 337924032
SOUTH, NORTH = (883.5, -346.4), (884.5, -397.7)        # the front on the map, looked at from the street
FLOOR = 82.5                                           # the threshold; the ground lies 1.1 m lower
LONG, DEEP, LOW, TOP = 51.3, 20.6, -2.2, 12.4
EDGE, BAY = .5, 2.96                                   # 17 bays
BANDS = [(.8, 1.95), (4.65, 1.95), (8.5, 1.95)]
PLAIN = 'plaster_worn__c9b794'
WHITE, DARK = 'metal_painted__eceeea', 'glass__39454c'
DOOR = EDGE + BAY * 1.5
LANDING, STEPS = 1.7, 7


def long_wall(m, f, door=None, seed=0):
    layers(m, f, PLAIN, 0, LONG, .35, TOP, BANDS)
    quad(m, f, GRANITE, -.05, LONG + .05, LOW, .35, .06 if m.full else 0)
    for k, (y, high) in enumerate(BANDS):
        window_band(m, f, EDGE, LONG - EDGE, y, high, BAY / 2, seed=seed + k)
        for s0, s1 in ((0, EDGE), (LONG - EDGE, LONG)) if m.full else ():
            quad(m, f, PLAIN, s0, s1, y, y + high, 0)
    for k in range(18):
        s = EDGE + k * BAY
        if m.full and door is not None and abs(s - door) < .1:
            continue
        slab(m, f, RIB, s - .04, s + .04, .35, TOP, .12)
    for s, y in ((8.6, 7.7), (17.9, 3.85), (29.4, 7.7), (41.0, 3.85), (44.1, 7.7)) if m.full else ():
        f.block(m, WHITE, s, s + .85, y, y + .6, .08, .42)


def entrance(m, f):
    """A white door of two leaves in a porch frame, a plain blue plate beside it."""
    s0, s1 = DOOR - 1.05, DOOR + 1.05
    slab(m, f, WHITE, s0 - .15, s1 + .15, 0, 2.95, .16)
    quad(m, f, DARK, s0, s1, .1, 2.8, .165)
    for s in (s0 + .04, DOOR, s1 - .04) if m.full else ():
        slab(m, f, WHITE, s - .06, s + .06, 0, 2.8, .2)
    for y in (0, 1.0, 2.15) if m.full else ():
        slab(m, f, WHITE, s0, s1, y, y + .1, .19)
    slab(m, f, 'metal_painted__1f58a8', s1 + .35, s1 + 1.15, 1.25, 1.8, .2)
    slab(m, f, FRAME, s0 - .5, s1 + .5, 3.0, 3.12, 1.3)


def stairs(m, ground):
    half, low = 1.7, ground(DOOR, LANDING + 2.3)
    s0, s1, rise = DOOR - half, DOOR + half, -(low + .02) / STEPS
    foot = LANDING + .32 * (STEPS - 1)
    m.lid(STEP, [(s0, LANDING), (s1, LANDING), (s1, 0), (s0, 0)], 0)
    for k in range(STEPS):
        z, y = LANDING + .32 * k, -rise * k
        quad(m, Side((s0, z), (s1, z)), GRANITE, 0, s1 - s0, y - rise, y, 0)
        if k:
            m.lid(STEP, [(s0, z), (s1, z), (s1, z - .32), (s0, z - .32)], y)
    for s, k in ((s0, -1), (s1, 1)):
        side = Side((s, 0), (s, foot)) if k < 0 else Side((s, foot), (s, 0))
        quad(m, side, GRANITE, 0, side.length, low - .8, low + .02, 0)
        ring = [(z, y) for z, y in [(0, 0), (LANDING, 0)] + [(LANDING + .32 * i, -rise * i) for i in range(1, STEPS)]]
        for (z0, y0), (z1, y1) in zip(ring, ring[1:]):   # the cheek of the stairs, a strip under every step
            m.face(GRANITE, [(s, low, z0), (s, low, z1), (s, y1, z1), (s, y1, z0)], (k, 0, 0))
        e = s - k * .08
        rail(m, [(e, 0, .1), (e, 0, LANDING), (e, low + rise, foot), (e + k * .35, low, foot + .5)], .95, 'plain__23211c')
        m.solid((s - k * .1, 0), (s - k * .1, LANDING), .3, LOW, .95)
    at = lambda z, y: (DOOR, z, y)
    return half - .45, [at(.35, 0), at(LANDING, 0), at(foot + .32, low)]


def build(m, grade):
    street = Side(SOUTH, NORTH)
    ground = lambda x, z: grade(*street.at(x, z)) - FLOOR
    own = type(m)(m.full)
    f, back = Side((0, 0), (LONG, 0)), Side((LONG, -DEEP), (0, -DEEP))
    long_wall(own, f, DOOR)
    long_wall(own, back, seed=7)
    entrance(own, f)
    for a, b in (((LONG, 0), (LONG, -DEEP)), ((0, -DEEP), (0, 0))):
        end = Side(a, b)
        own.panel(PLAIN, a, b, .35, TOP)
        quad(own, end, GRANITE, -.06, DEEP + .06, LOW, .35, .05 if own.full else 0)
        for k in range(1, 7) if own.full else ():
            slab(own, end, RIB, k * 2.96 - .04, k * 2.96 + .04, .35, TOP, .1)
    ring = [(0, 0), (LONG, 0), (LONG, -DEEP), (0, -DEEP)]
    own.lid(FELT, ring, TOP + .06)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        side = Side(a, b)
        slab(own, side, FRAME, -.1, side.length + .1, TOP - .08, TOP + .08, .14)
    if own.full:
        own.box(PLAIN, (30, -11), (1, 0), 2.2, 1.6, TOP, TOP + 2.3, FELT)
        for s in (12, 24, 47):
            own.beam(FRAME, (s, TOP, -2), (s, TOP + 2.6, -2), .05)
            own.beam(FRAME, (s - .7, TOP + 2.3, -2), (s + .7, TOP + 2.3, -2), .04)
    half, points = stairs(own, ground)
    for a, b in (((0, -.3), (LONG, -.3)), ((0, .3 - DEEP), (LONG, .3 - DEEP)), ((.3, 0), (.3, -DEEP)),
                 ((LONG - .3, 0), (LONG - .3, -DEEP))):
        own.solid(a, b, .3, LOW, TOP)
    place(m, own, street, FLOOR)
    m.deck(half, *((*street.at(s, z), y + FLOOR) for s, z, y in points))


SIGHTS = {'telephone-exchange': Sight('Автоматична телефонна станція, вулиця Огієнка', WAY, build, replaces=(WAY,), reach=40)}
