"""Polskyi Rynok 3: a plain house of three storeys to the east, of two over a tall cellar to the yard in the west.

s_144 (2015) shows the north gable and the west side over the foundations of the next plot; z_014 the east front and the
north gable, z_020 the south gable and the east front with its canopy, z_016 the front from the square. All numbers of
windows come from them. The real yard climbs one storey round the house; the terrain of the game is flat there, so the
porch in the west is taller than in life. A guess: how the walls behind the birches go on.
"""
from piatnytska_kit import bare_roof, gouge, pipe, roof
from pink_parts import Arch, framed, mould, wall
from side_kit import shade
from town_kit import GLASS, IRON, wall_to
from zarvanska_upper import surround

OCHRE, TRIM, WOOD = 'plaster_worn__d3b592', 'plaster_worn__ddd6c6', 'wood_planks__4b3a30'
FRONT, LOW, PIER = 'plaster_worn__c9a27f', 'plaster_worn__cf9a72', 'plaster_worn__c9cdce'
DOOR, STEP = 'wood_planks__6d2a28', 'stone_plinth__8d857c'
ROOF = 'roof_tin__4a4a49'
LEDGE, ZINC = 'metal_painted__5a4d42', 'metal_painted__8d9496'
UP = 3.2                                                    # the middle storey


def pane(s, y, w=.95, h=1.35):
    return Arch(s, y, w, h, 0, GLASS, .14)


def market_three(m, ring, foot, floor, eave, top, grade):
    north, west = wall_to(ring, (.3, -1)), wall_to(ring, (-1, -.3))
    east, south = wall_to(ring, (1, .3)), wall_to(ring, (-.3, 1))
    for f in (north, west, east, south):
        gouge(m, f, eave)
    for name in [k for k, tris in m.groups.items() if not tris]:    # materials the generator alone had used
        del m.groups[name]
    bare_roof(m, ring, eave, ROOF)                          # the generator bends its ridge on this nearly square plan
    roof(m, ring, eave, ROOF, 27, .4, gables=(north.n, south.n), face=OCHRE)
    foot, belt = foot - .08, floor + UP
    sill = min(grade(*f.at(s, .3)) for f in (north, east, south) for s in (-5, 0, 5)) + .75
    plain_side(m, north, (foot, floor, belt, eave), OCHRE, [Arch(-1.2, sill - .65, 1.0, 1.95, 0, DOOR, .14), pane(2.4, sill)],
               [pane(-1.2, floor + .85), pane(2.4, floor + .85)], [pane(-1.2, belt + .75)])
    gable = [-5.6, -2.9, 1.2]
    plain_side(m, south, (foot, floor, belt, eave), OCHRE, [pane(s, sill, .9, 1.25) for s in gable],
               [pane(s, floor + .75) for s in gable], [pane(s, belt + .7, .95, 1.25) for s in gable], LOW)
    f, h = west, west.length / 2
    door = Arch(2.2, floor, 1.15, 2.2, 0, DOOR, .16)
    low, high = [pane(s, floor + .75) for s in (-3.6, -1.2)], [pane(s, belt + .75) for s in (-3.8, -1.4, .8)]
    wall(m, f, OCHRE, -h, h, foot, floor, [Arch(-5.6, floor - .95, .85, .5, 0, GLASS, .14)], WOOD)
    wall(m, f, OCHRE, -h, h, floor, belt, [*low, door], WOOD)
    wall(m, f, OCHRE, -h, h, belt, eave, high, WOOD)
    for x in (*low, *high):
        surround(m, f, x, .12, TRIM, .03)
    porch(m, f, door.s, floor, grade)
    front(m, east, (foot, floor, belt, eave), sill, grade)
    for f, s in ((east, -h), (east, h), (south, -south.length / 2)):
        pipe(m, f, s + (.18 if s < 0 else -.18), grade(*f.at(s, .3)), eave, ZINC)


def plain_side(m, f, levels, mat, ground, middle, upper, low=None):
    """A gable wall with its openings from the ground up; `low`: another colour under the belt."""
    h = f.length / 2
    for y0, y1, holes, paint in zip(levels, levels[1:], (ground, middle, upper), (low or mat, mat, mat)):
        wall(m, f, paint, -h, h, y0, y1, holes, WOOD)
        for x in holes:
            if x.back == GLASS:
                surround(m, f, x, .12, TRIM, .03)
    if low:
        f.block(m, TRIM, -h, h, levels[1] - .14, levels[1], -.03, .08)
        f.block(m, LEDGE, -h, h, levels[1], levels[1] + .05, -.03, .12)


def front(m, f, levels, sill, grade):
    """Five bays; panels under the middle row, a belt over the salmon ground floor, a white cornice, a canopy."""
    foot, floor, belt, eave = levels
    h = f.length / 2
    bays = [-h + s for s in (2.1, 5.0, 8.0, 10.8, 13.5)]
    door = Arch(bays[0], sill - .7, 1.1, 2.15, 0, GLASS, .16)
    rows = ([pane(s, sill, .95, 1.3) for s in bays[1:]], [pane(s, floor + .85, 1.05, 1.75) for s in bays],
            [pane(s, belt + .62, 1.0, 1.3) for s in bays])
    wall(m, f, LOW, -h, h, foot, floor, [door, *rows[0]], WOOD)
    wall(m, f, FRONT, -h, h, floor, belt, rows[1], WOOD)
    wall(m, f, FRONT, -h, h, belt, eave, rows[2], WOOD)
    for x in (door, *rows[0], *rows[1], *rows[2]):
        surround(m, f, x, .17, TRIM, .05)
    for x in (*rows[1], *rows[2]):                          # a thin brown shelf over every window
        f.block(m, LEDGE, x.s - .75, x.s + .75, x.y + x.h + .2, x.y + x.h + .27, -.03, .14)
    for s in bays:
        framed(m, f, s - .68, s + .68, floor + .12, floor + .7)
    f.block(m, TRIM, -h, h, floor - .14, floor, -.03, .1)
    f.block(m, LEDGE, -h, h, floor, floor + .05, -.03, .15)
    for a, b in ((-h, -h + .55), (h - .45, h)):
        f.block(m, PIER, a, b, foot, floor - .14, -.03, .06)
    mould(m, f, -h, h, eave - .16, [(-.48, -.36, .08), (-.36, -.18, .16), (-.18, 0, .28)], (0, 0), TRIM)
    shade(m, f, bays[0] - .95, bays[1] + .7, floor - .12, 1.25, .28, LEDGE, IRON)
    ground = grade(*f.at(door.s, .6))
    f.block(m, STEP, door.s - .9, door.s + .9, ground - .3, max(ground + .06, door.y - .02), .01, .8)


def porch(m, f, s, floor, grade):
    """A landing before the door; the steps come up along the wall from the north."""
    ground = grade(*f.at(s, .8))
    f.block(m, STEP, s - .75, s + .95, ground - .3, floor - .03, .01, 1.3)
    count = max(1, round((floor - ground) / .17))
    for k in range(1, count):
        f.block(m, STEP, s - .75 - .29 * k, s - .75 - .29 * (k - 1), ground - .3, floor - .03 - .17 * k, .01, 1.3)
    if m.full:
        rail = [f.p(s - .7, floor + .95, 1.24), f.p(s + .9, floor + .95, 1.24), f.p(s + .9, floor + .95, .1)]
        for a, b in zip(rail, rail[1:]):
            m.beam(IRON, a, b, .045)
        for x, y, z in rail:
            m.beam(IRON, (x, floor - .05, z), (x, y, z), .045)
        end = .75 + .29 * (count - 1)
        m.beam(IRON, rail[0], f.p(s - end, ground + .95, 1.24), .045)
        m.beam(IRON, f.p(s - end, ground, 1.24), f.p(s - end, ground + .95, 1.24), .045)
