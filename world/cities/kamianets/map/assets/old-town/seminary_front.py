"""The former Catholic seminary, Polskyi Rynok 18 (s_039, s_113): eight bays, broad windows in the four middle ones.

A guess: the third bay of the upper floors, which a tree hides (it repeats the fourth), the lower window of the
seventh, half behind the signs, the west and north sides. Signs are not copied.
"""
from front_kit import downpipe
from market_parts import clear_seam, ledge, pane
from pink_parts import Arch, mould, wall
from rows_troitska import clear_wall
from town_kit import GLASS, WHITE, wall_to
from zarvanska_upper import surround

CREAM, SALMON, FOOT = 'plaster_worn__e2e1d3', 'plaster_worn__d9bfa6', 'plaster_worn__8a4038'
ORANGE, RUST, WOOD = 'plaster_worn__c98a63', 'plaster_worn__a8735d', 'wood_planks__4a3a33'
DOOR, STEP = 'wood_planks__2e2623', 'stone_plinth__8d857c'
BAYS = (-15.3, -11.05, -5.75, -1.25, 2.4, 7.0, 11.8, 15.55)
PIERS = ((-17.6, .95), (-8.2, .7), (-3.5, .4), (4.95, .5), (9.15, .5), (17.95, .6))


def seminary(m, ring, foot, floor, eave, top, grade):
    f, side = wall_to(ring, (1, .18)), wall_to(ring, (-.18, 1))
    for g in (f, side):
        clear_wall(m, g, floor, eave)
    h, foot, belt, second = f.length / 2, foot - .08, floor + 3.0, floor + 7.1
    door = Arch(BAYS[0], grade(*f.at(BAYS[0], .3)) + .05, 1.15, 2.75, 0, DOOR, .3)
    low = [pane(s, floor + .35, .85, 1.7) for s in BAYS[1:]]
    wall(m, f, FOOT, -h, h, foot, floor, [Arch(door.s, door.y, door.w, floor - door.y, 0, DOOR, .3)])
    wall(m, f, SALMON, -h, h, floor, belt, [*low, Arch(door.s, floor, door.w, door.y + door.h - floor, 0, DOOR, .3)], WOOD)
    clear_seam(m, f, [door], floor)
    first = [pane(s, belt + (.95 if 1 < k < 6 else 1.3), 2.05 if 1 < k < 6 else .8, 2.05 if 1 < k < 6 else 1.55)
             for k, s in enumerate(BAYS)]
    upper = [pane(s, second + 1.15, 1.9 if 1 < k < 6 else 1.2, 1.95) for k, s in enumerate(BAYS)]
    wall(m, f, CREAM, -h, h, belt, second, first, WOOD)
    wall(m, f, CREAM, -h, h, second, eave, upper, WOOD)
    for x in (*first, *upper):
        if x.w > 1.5 and m.full:                        # broad windows have four lights
            for u in (-.25, .25):
                f.block(m, WOOD, x.s + u * x.w - .035, x.s + u * x.w + .035, x.y, x.y + x.h, -.2, -.13)
    for x in low:
        surround(m, f, x, .15, WHITE, .05)
    for x in first:
        if x.w < 1.5:
            surround(m, f, x, .14, WHITE, .04)
        else:
            ledge(m, f, x.s - 1.12, x.s + 1.12, x.y, .09)
    for x in upper:
        ledge(m, f, x.s - x.w / 2 - .08, x.s + x.w / 2 + .08, x.y, .08)
    head = door.y + door.h
    for a, b, y0, y1, o in ((-.92, -.57, foot, head, .09), (.57, .92, foot, head, .09), (-.92, .92, head, head + .5, .09),
                            (-1.0, 1.0, head + .5, head + .62, .2)):
        f.block(m, WHITE, door.s + a, door.s + b, y0, y1, -.03, o)
    f.block(m, GLASS, door.s - .57, door.s + .57, head - .5, head - .05, -.29, -.25)
    f.block(m, STEP, door.s - .9, door.s + .9, foot, door.y - .02, 0, .5)
    for s, half in PIERS:
        for y0, y1 in ((floor - .02, belt - .2), (belt + .05, second - .3), (second + .05, eave - .45)):
            f.block(m, WHITE, s - half, s + half, y0, y1, -.03, .06)
    hs = side.length / 2
    wall(m, side, FOOT, -hs, hs, foot, floor)
    wall(m, side, RUST, -hs, hs, floor, second)
    wall(m, side, ORANGE, -hs, hs, second, eave, [pane(2.2, second + 1.1, 1.1, 1.9)], WOOD)
    for g, turn in ((f, (1, 0)), (side, (0, 1))):
        a, b = -g.length / 2, g.length / 2
        mould(m, g, a, b, second, [(-.28, -.16, .07), (-.16, .04, .15)], turn)
        mould(m, g, a, b, eave, [(-.6, -.46, .08), (-.46, -.32, .18), (-.33, -.18, .34)], turn)
    mould(m, f, -h, h, belt, [(-.2, -.06, .07), (-.07, .04, .13)])
    for s in (-8.95, 4.3, 14.0):
        downpipe(m, f, s, grade(*f.at(s, .3)), eave)
    downpipe(m, side, hs - 1.1, grade(*side.at(hs - 1.1, .3)), eave)
