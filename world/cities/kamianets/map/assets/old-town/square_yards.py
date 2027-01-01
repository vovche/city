"""The open timber stand with a tiled canopy (800122587) behind Starobulvarna Street, by the town hall square.

It is right in the foreground of domm_075 (2017): a stone and brick pier, a brick arch, dark timber behind. A guess: the
long back wall, the south end and how deep the room is.
"""
from bastion_kit import fresh, lines, low_ground
from piatnytska_kit import roof
from pink_parts import Arch, wall
from town_kit import Frame

CLAY, RIDGE = 'roof_clay_tile__7c4d40', 'roof_clay_tile__a9714f'
STONE, BRICK, TIMBER = 'stone_rubble__a8987a', 'brick_old__a0694c', 'wood_planks__3a2c25'
NW, NE, SE, SW = (-179.4, 237.0), (-175.4, 238.6), (-180.0, 250.2), (-184.0, 248.6)
ROOM = 1.75


def stand(m, ring, foot, floor, eave, top, grade):
    fresh(m)
    road, south, back, north = lines([NW, SW, SE, NE])
    n, h = north.length / 2, road.length / 2
    # The hill climbs behind the stand: its room is ROOM deep and level with the street, planks shut the rest.
    y = max(grade(*road.at(h * k / 3, -ROOM)) for k in range(-3, 4)) + .05
    high = y + 2.55
    for f in (road, south, back, north):
        low = low_ground(f, grade) - .6
        if low < y - .1:                                            # at the back the hill is higher than the floor
            f.wall(m, STONE, -f.length / 2, f.length / 2, low, y)
            m.solid(f.at(-f.length / 2), f.at(f.length / 2), .1, low, y)
    m.lid('stone_plinth__a59d8c', [NW, SW, SE, NE], y)
    inner = Frame(road.at(-h, -ROOM), road.at(h, -ROOM))
    for f in (inner, back, south, north):
        f.block(m, TIMBER, -f.length / 2 + .05, f.length / 2 - .05, y, high, -.17, -.05)
        for k in range(int(f.length / .31)) if m.full and f is not back else ():        # battens on the planks
            s = -f.length / 2 + .17 + k * .31
            f.block(m, TIMBER, s - .03, s + .03, y, high, -.06, -.01)
    m.solid(inner.at(-h), inner.at(h), .15, y, high)
    base = min(grade(*road.at(h * k / 3, .6)) for k in range(-3, 4))
    count = max(1, round((y - base) / .17))                         # steps along the whole street side
    for k in range(1, count):
        road.block(m, 'stone_plinth__a59d8c', -h, h, base - .5, y - (y - base) * k / count, .01, .3 * k)
    m.deck(h, (*road.at(0, -.1), y), (*road.at(0, .3 * count), base + .03))
    # A brick arch across the stand near its north end, beside the way in.
    f = Frame(road.at(-road.length / 2 + 2.6, -.2), road.at(-road.length / 2 + 5.4, -.2))
    wall(m, f, BRICK, -1.4, 1.4, y, high, [Arch(0, y, 1.9, 2.2, .75, 'wood_planks__241c19', .3)], TIMBER)
    f.block(m, BRICK, -1.4, 1.4, y, high, -.42, -.31)
    for s in (-1.4, 1.4):
        f.block(m, BRICK, s - .02, s + .02, y, high, -.42, 0)
    for s in (-h + .3, .0 + .3, 2.1, 4.0, h - .3):
        road.block(m, TIMBER, s - .09, s + .09, y, high, -.29, -.11)
        for u in (-1, 1) if m.full else ():
            if abs(s + u * .5) < h - .2:
                m.beam(TIMBER, road.p(s, high - .6, -.2), road.p(s + u * .5, high - .05, -.2), .09)
    for a, b in ((.3, 2.1), (4.0, h - .3)):                         # counters between the posts
        road.block(m, TIMBER, a, b, y, y + .9, -.27, -.13)
        road.block(m, 'wood_planks__5d4636', a, b, y + .9, y + .96, -.4, .02)
    low = grade(*NW) - .5                                           # the pier at the street and a low brick wall
    north.block(m, STONE, n - .7, n, low, y + 2.45, -.55, .02)
    north.block(m, STONE, n - ROOM, n - .7, low, y + .75, -.42, -.05)
    north.block(m, BRICK, n - ROOM, n - .7, y + .75, y + 1.0, -.45, -.02)
    for q in (road, south, back, north):
        q.block(m, TIMBER, -q.length / 2 + .02, q.length / 2 - .02, high - .16, high + .04, -.3, -.02)
    line = [(0, 0), (1.35, .98), (2.2, 1.06)]
    r = roof(m, [NW, SW, SE, NE], high + .05, CLAY, 0, .55, line=line)
    if m.full:
        courses(m, [road, south, back, north], r, high + .05)


def courses(m, sides, r, y):
    """The edges of four rows of tiles and the light tiles along the upper edge."""
    for f in sides:
        for k in range(4):
            o = -.12 + .4 * k
            h = f.length / 2 - o
            m.beam(CLAY, f.p(-h, y + r.rise(o) + .06, -o), f.p(h, y + r.rise(o) + .06, -o), .05, .05)
        h = f.length / 2 - 1.35
        m.beam(RIDGE, f.p(-h, y + r.rise(1.35) + .07, -1.35), f.p(h, y + r.rise(1.35) + .07, -1.35), .2, .12)
