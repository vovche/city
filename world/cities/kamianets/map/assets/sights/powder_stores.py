"""The powder stores of Jan de Witte below the Ruska street, OpenStreetMap way 446305899: one long body of rubble in
which vaulted stores lie side by side, all of it under a roof of earth and weeds.

From photographs: the portal in a gabled front 5.4 m wide which stands .8 m before the walls beside it, with a door of
1.27 x 2.35 m in a stone frame, the motto NON IN CAVA FUTURI over it, a slab between two strips up to the gable and
a mossy raking cornice, 5.3 m over the sill (02, 05); low arches in the walls beside it (02); the wall towards the
river, 6 m high, with arched niches 2.5 m wide, 4.25 m high and 1.9 m deep, one every 5 m, a small door in one of
them (03; scale from the eye of the photographer, 1.65 m); eight of them fill the outline exactly; the deep doorway,
the worn plaster of the vaulted hall and the retaining wall over the yard seen through the door (04); a pit with
walls of masonry in the grass of the roof, by its coordinates between the stores (00, 06).
The terrain model has a slope where the yard is: pads of site.json level it at 11.9 m.
guess: the second portal (one is photographed, two stores are described), the number and the full width of the low
arches, the length of the halls, the end walls and the place of the steps into the yard (01 shows steps of such slabs
higher up the hill).
"""
import math

import powder_stores_hall as rooms
import powder_stores_parts as parts
import powder_stores_plants as plants
import powder_stores_yard as yard
from powder_stores_parts import DOOR, FLOOR, GREY, PALE, RING, STONE, WORN, Arch, Low, chance
from sight_kit import UP, Frame, Hole, Sight, walls

WAY = 446305899
PORTALS = (-10.7, 10.7)
HALF, STEP = 2.7, .8                                     # a gabled front: half of its width, how far it stands out
APEX, FALL, RAKE = 17.43, .4, 2.95                       # top of the raking cornice, its slope and half width
WING = 15.7                                              # top of the walls beside the portals
WORN_PALE = 'stone_rubble__b0aa9b'
LOW = [-15.95, -5.45, 0, 5.45, 15.95]                    # middles of the low arches
PIT = (-6.1, -.9, 7.6, 12.4)                             # s0, s1, t0, t1
PROFILE = [(0, 15.64), (.7, 15.64), (3, 16.8), (8, 17.75), (14, 17.8), (20.6, 17.3)]
SIDES = {round(math.atan2(f.n[1], f.n[0]) / math.pi * 2) % 4: f
         for f in (Frame(a, b) for a, b in zip(walls(WAY), walls(WAY)[1:] + walls(WAY)[:1]))}
EAST, SOUTH, WEST, NORTH = (SIDES[k] for k in range(4))
DEEP = EAST.length


def waves(s, t):
    """The unevenness of the earth."""
    return .1 + .09 * math.sin(1.3 * s + .7 * t) + .08 * math.sin(.9 * t - 1.9 * s)


def roof(s, t):
    """Height of the grass `s` along the south front and `t` metres behind it."""
    for (t0, y0), (t1, y1) in zip(PROFILE, PROFILE[1:]):
        if t <= t1:
            break
    y = y0 + (y1 - y0) * (t - t0) / (t1 - t0) + (waves(s, t) if 2 < t < 19 else 0)
    ds = min(abs(s - p) for p in PORTALS)
    return max(y, APEX + (.03 if t > 0 else -.05) - FALL * ds) if ds <= RAKE + .01 else y


def earth(m):
    """The roof: a sheet of grass over the vaults, open over the pit, tongues of it on the gabled fronts.
    Returns the points round the pit."""
    step, edge = (1.1, SOUTH.length / 2 - .45) if m.full else (5.5, SOUTH.length / 2 - .45)
    own = {-edge, edge, *PIT[:2], *(p + d for p in PORTALS for d in (-RAKE - .1, -RAKE, 0, RAKE, RAKE + .1))}
    rows = [.68, 1.6, 3, 4.5, 6.2, 7.6, 8.8, 10, 11.2, 12.4, 14, 16, 18] if m.full else [.68, 3, 7.6, 12.4]
    rows.append(DEEP - .45)
    free = [-edge + step * k for k in range(1, int(2 * edge / step))]
    cols = sorted(own | {s for s in free if min(abs(s - q) for q in own) > step * .45})
    at = lambda s, t: (SOUTH.at(s, -t)[0], roof(s, t), SOUTH.at(s, -t)[1])

    def cell(s0, s1, t0, t1):
        a, b, c, d = at(s0, t0), at(s1, t0), at(s1, t1), at(s0, t1)
        m.face('green_lawn', [a, b, c], UP)
        m.face('green_lawn', [a, c, d], UP)
    for s0, s1 in zip(cols, cols[1:]):
        for t0, t1 in zip(rows, rows[1:]):
            if not (PIT[0] <= s0 < PIT[1] and PIT[2] <= t0 < PIT[3]):
                cell(s0, s1, t0, t1)
        if min(abs((s0 + s1) / 2 - p) for p in PORTALS) < RAKE:
            cell(s0, s1, -.12, .68)
    across, along = [s for s in cols if PIT[0] <= s <= PIT[1]], [t for t in rows if PIT[2] <= t <= PIT[3]]
    return [(s, PIT[2]) for s in across[:-1]] + [(PIT[1], t) for t in along[:-1]] + \
        [(s, PIT[3]) for s in across[:0:-1]] + [(PIT[0], t) for t in along[:0:-1]]


def wings(m, foot):
    """The recessed walls between and beside the gabled fronts with their low arches and a plain cornice."""
    end = SOUTH.length / 2
    edges = [-end, *(p + d for p in PORTALS for d in (-HALF, HALF)), end]
    for s0, s1 in zip(edges[::2], edges[1::2]):
        middle = (s0 + s1) / 2
        inside = [c for c in LOW if s0 < c < s1]
        holes = [Low(c - middle, 11.7, 3.6, 2.4, .75, back=WORN, deep=1.8) for c in inside]
        SOUTH.wall(m, STONE, s0, s1, foot, WING - .1, -STEP, holes)
        SOUTH.block(m, WORN, s0 + .02, s1 - .02, WING - .25, WING, -STEP - .5, -STEP + .25)
        if m.full:
            SOUTH.block(m, WORN, s0 + .02, s1 - .02, WING - .42, WING - .23, -STEP - .3, -STEP + .12)
            for c, hole in zip(inside, holes):
                parts.voussoirs(m, SOUTH, c, hole, -STEP, .105, (STONE, WORN_PALE), .01)
        parts.stop(m, SOUTH, s0, s1, [(c, 3.6) for c in inside], STEP, 1.8)


def portal(m, p, foot, motto):
    """A gabled front with its stone doorway; `p`: its middle along the south side."""
    line = lambda ds, down=0: APEX - down - FALL * abs(ds)
    holes = [Hole(0, FLOOR - .02, DOOR[0], DOOR[1] + .02, back='open' if m.full else 'dark', deep=.39)]
    if m.full:
        holes.append(Hole(-1.75, 13.5, .36, .8, back=WORN, deep=.16))
    SOUTH.wall(m, STONE, p - HALF, p + HALF, foot, 15.9, 0, holes)
    under = .3 if m.full else .12                        # the light model has no mouldings to close the gap
    SOUTH.shape(m, STONE, [(p - HALF, 15.9), (p + HALF, 15.9), (p + HALF, line(HALF, under)), (p, line(0, under)),
                           (p - HALF, line(HALF, under))], 0)
    for a, b in ((SOUTH.at(p - HALF, -STEP), SOUTH.at(p - HALF)), (SOUTH.at(p + HALF), SOUTH.at(p + HALF, -STEP))):
        m.panel(STONE, a, b, foot, line(HALF, .1))
    parts.raking_cornice(m, SOUTH, p, line)
    for side in (-1, 1):                                 # masonry under the turf behind the ends of the cornice
        a, b, c = (p + side * ds for ds in (2.5, 2.94, 3.04))
        SOUTH.shape(m, WORN, [(a, 15.6), (c, 15.6), (b, line(2.94, .06)), (a, line(2.5, .06))], -.55, 2)
    parts.doorway(m, SOUTH, p, line, motto)
    for s0, s1 in ((-HALF, -DOOR[0] / 2), (DOOR[0] / 2, HALF)):
        m.solid(SOUTH.at(p + s0, -.75), SOUTH.at(p + s1, -.75), .75, foot, 17)
    if m.full:
        parts.quoins(m, SOUTH, p, HALF)
        rooms.hall(m, SOUTH, p)


def river_top(s):
    """The wall to the river ends in an almost straight line."""
    return 17.42 + .05 * math.sin(.7 * s) + .035 * math.sin(4.1 * s)


def river_side(m, grade):
    """The high wall with eight arched niches, its top crumbled."""
    end = NORTH.length / 2
    foot = min(grade(*NORTH.at(s)) for s in (-end, 0, end)) - 1.2
    middles = [-end + 3.85 + (2 * end - 7.7) * k / 7 for k in range(8)]
    holes = [Arch(c, 11.1, 2.5, 4.5, 1.25, back=WORN, deep=1.9) for c in middles]
    if m.full:
        holes[3].back = 'open'
        parts.green_door(m, NORTH, middles[3])
        for c in middles:
            parts.voussoirs(m, NORTH, c, holes[0], 0, .15, (RING, PALE, STONE), .03)
        parts.brick_chips(m, NORTH, middles)
    NORTH.wall(m, GREY, -end, end, foot, 17.2, 0, holes)
    parts.crest(m, GREY, NORTH, .03 - end, end - .03, 17.2, river_top)
    plants.on_river_wall(m, NORTH, river_top, middles, grade)
    parts.stop(m, NORTH, -end, end, [(c, 2.5) for c in middles], 0, 1.9)


def ends(m, grade):
    """The end walls, rising with the earth behind them."""
    for f, seed in ((EAST, 1), (WEST, 2)):
        behind = lambda s: (lambda x, z: (SOUTH.c[0] - x) * SOUTH.n[0] + (SOUTH.c[1] - z) * SOUTH.n[1])(*f.at(s))
        half = f.length / 2
        s0, s1 = (-half + STEP, half) if behind(-half) < 1 else (-half, half - STEP)
        foot = min(grade(*f.at(s)) for s in (s0, 0, s1)) - 1.2
        f.wall(m, STONE, s0, s1, foot, 15.6)
        edge = SOUTH.length / 2 * (1 if f is EAST else -1)
        parts.crest(m, STONE, f, s0, s1, 15.6, lambda s: roof(edge, behind(s)) + .1 + .09 * chance(round(s, 2), seed))
        m.solid(f.at(s0, -.4), f.at(s1, -.4), .4, foot, 17.5)


def build(m, grade):
    foot = 10.6
    for p in PORTALS:
        portal(m, p, foot, p < 0)
    wings(m, foot)
    river_side(m, grade)
    ends(m, grade)
    brink = yard.pit(m, SOUTH, earth(m), roof)
    yard.retaining_wall(m, grade)
    yard.steps(m, grade)
    if m.full:
        yard.fallen_lump(m, SOUTH, PORTALS[0])
        plants.on_roof(m, SOUTH, brink, PORTALS, roof)
        plants.in_yard(m, SOUTH, PORTALS, grade)


SIGHTS = {'powder-stores': Sight('Порохові склади', WAY, build, replaces=(WAY,), reach=35)}
