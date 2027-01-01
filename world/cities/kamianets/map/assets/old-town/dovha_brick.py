"""Two brick houses on the edge of the canyon off Dovha Street as they stood in October 2015: roofed, without windows.

Both are in t_004, seen from the far end of the bridge. Its camera was solved from the town hall, Trinity Church,
Zarvanska 5 and Dovha 2/2; only these two outlines lie there between the town hall and the church.
`tiled`: windows and tall doors over the canyon, a brick gable to the north. `terrace`: a blind wall under a steep
roof with two dark holes, a concrete terrace on posts, a low brick shell beside it.
In the photograph two more storeys stand below, on the slope; the ground of the map hides them.
A guess: the walls towards Dovha, the half of the long wall behind a tree, the roofs away from the canyon.
"""
from bastion_kit import fresh
from market_back_kit import HOLLOW, Plan, foot_of, raw, rough
from piatnytska_kit import roof
from town_kit import Frame

BRICK, OLD_BRICK = 'brick_old__b98a68', 'brick_old__b0866a'
TILE, SLAB = 'roof_clay_tile__a5694c', 'stone_plinth__a9a297'


def tiled(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    plan, wide, long = Plan((125.2, -82.1), (138.5, -79.0)), 13.66, 17.97
    south, east, north, west = walls = plan.walls(0, wide, 0, long)
    foot = foot_of(walls, grade)
    raw(m, east, BRICK, foot, eave, [*rough((2.1, 5.8, 8.9, 12.2, 15.9), floor + .8, .95, 1.6),
                                     *rough((3.9, 14.1), floor + .03, .95, 2.5)])
    raw(m, north, BRICK, foot, eave, rough((5.7, 8.4), floor + .8, .95, 1.65))
    raw(m, west, BRICK, foot, eave, rough((2.4, 5.7, 9.0, 12.3, 15.6), floor + .8, .95, 1.6))
    raw(m, south, BRICK, foot, eave)
    for f in walls:                                         # the edge of the floor shows between the storeys
        f.block(m, SLAB, -f.length / 2, f.length / 2, floor - .24, floor, -.05, .035)
    r = roof(m, plan.ring(0, wide, .36, long), eave, TILE, 32, .3, [north.n], BRICK)
    h, rise = wide / 2, r.rise(wide / 2)
    line = [(-h, eave), (h, eave), (h, eave + .55), (2.4, eave + rise - .75), (0, eave + rise + .32),
            (-2.4, eave + rise - .75), (-h, eave + .55)]
    north.shape(m, BRICK, line, 0, .3)                      # the gable stands before the tiles as a fire wall
    for s in (5.7 - h, 8.4 - h):
        north.block(m, HOLLOW, s - .35, s + .35, eave + .8, eave + 1.75, -.1, .04)


def terrace(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    plan = Plan((120.4, -62.3), (142.0, -59.5))
    south, east, north, west = plan.walls(0, 21.78, 0, 10.66)
    back, side, _, street = plan.walls(0, 17.85, 10.66, 20.1)
    low = [plan.walls(0, 17.8, 20.1, 26.1)[k] for k in (0, 1, 3)]
    foot = foot_of([east, north, west, side, street, *low], grade)
    for f in (east, north, south):
        raw(m, f, BRICK, foot, eave)
    raw(m, west, BRICK, foot, eave, rough((2.6, 6.0), floor + .8, 1.0, 1.6))
    raw(m, street, BRICK, foot, eave, rough((2.4, 6.4), floor + .8, 1.0, 1.6))
    raw(m, back, BRICK, foot, eave, rough((13.4,), floor + .8, 1.2, 1.5))
    raw(m, side, BRICK, foot, eave, rough((2.0,), floor + .03, 2.2, 2.6))
    m.face('plain__3a2a22', [(x, eave - .1, z) for x, z in plan.ring(0, 17.85, 10.7, 20.1)], (0, -1, 0))
    steep = [(0, 0), (2.2, 3.7), (5.33, 4.5)]
    roof(m, plan.ring(0, 17.85, 1.5, 20.1), eave, TILE, 26, .3, (), BRICK, [(0, 0), (8.92, 4.4)])
    roof(m, plan.ring(0, 21.78, 0, 10.66), eave, TILE, 40, .3, (), BRICK, steep)
    for s, y in ((-.7, 1.35), (2.7, 1.3)):                  # two holes left in the tiles over the blind wall
        lean = y * 2.2 / 3.7
        east.block(m, HOLLOW, s - .3, s + .3, eave + y - .45, eave + y + .5, -lean - .9, -lean + .24)
    posts_and_slabs(m, plan, floor, eave, foot)
    shell(m, low, floor, foot)


def posts_and_slabs(m, plan, floor, eave, foot):
    """The concrete terrace: two slabs, posts between them, a brick parapet and a set back brick wall."""
    a0, a1, b0, b1 = 17.9, 23.9, 10.72, 20.06
    edge = Frame(plan.at(a1, b1), plan.at(a1, b0))
    h, deep = edge.length / 2, a1 - a0
    edge.block(m, SLAB, -h, h, floor - .3, floor, -deep, 0)
    edge.block(m, SLAB, -h, h, eave - .32, eave - .02, -deep, 0)
    edge.block(m, OLD_BRICK, -h + .1, h - .1, foot, floor - .3, -deep, -.25)
    m.solid(edge.a, edge.b, .25, foot, floor + 1)
    for s in (.3 - h, 3.1 - h, 5.7 - h, h - .3):
        for o in (-.4, .3 - deep):
            edge.block(m, SLAB, s - .22, s + .22, floor, eave - .32, o - .22, o + .22)
    edge.block(m, OLD_BRICK, .52 - h, 5.48 - h, floor, floor + 1.05, -.5, -.3)
    edge.block(m, BRICK, 5.92 - h, h - .52, floor, eave - .32, -.75, -.5)


def shell(m, walls, floor, foot):
    """Brick walls broken off above the first openings, a bare concrete floor inside."""
    for f, bays, l, r in zip(walls, ((2.5, 6.6, 10.8, 15.0), (1.7, 4.2), (3.0,)), (0, .35, 0), (0, 0, .35)):
        h = f.length / 2
        for s in bays:
            f.block(m, HOLLOW, s - h - .45, s - h + .45, foot + .2, floor - .35, -.2, .04)
        f.block(m, BRICK, l - h, h - r, foot, floor + 1.55, -.35, 0)
        m.solid(f.a, f.b, .25, foot, floor + 1.5)
    a, b, c = walls
    m.lid(SLAB, [a.a, a.b, b.b, c.a], floor + .02)
