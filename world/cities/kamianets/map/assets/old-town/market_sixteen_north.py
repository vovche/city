"""The north side of Polskyi Rynok 16-A towards the square: the side of the corner tower and the plain wing behind it.

Commons, Starobulvarna street (29 April 2012), taken from the corner of the park: a grilled arch in banded masonry, two
narrow windows between pilasters, two more under the mansard, then a gutter pipe and a wing whose windows stand one over the
other between white strips; a stack with a tiled cap. A guess: the wing past its first window axis.
"""
from front_kit import downpipe
from market_parts import Round, key, part, rustic
from pink_parts import Arch, mould, wall
from rows_troitska import clear_wall
from side_kit import slab
from town_kit import GLASS, IRON, WHITE, wall_to
from zarvanska_upper import surround

BEIGE, SAND, SEAM = 'plaster_worn__c9bfa6', 'plaster_worn__d2c5a0', 'plaster_worn__94896c'
STONE, FRAME, TILE, PIPE = 'stone_plinth__c9bd9c', 'wood_planks__3a2a26', 'roof_metal_tile__7f2a2b', 'metal_painted__dcdad2'
DEEP, OUT = 4.15, .1                                        # the side of the tower and how far it stands out


def north_side(m, ring, foot, floor, belt, eave, grade, pier, pair):
    n = wall_to(ring, (.3, -1))
    clear_wall(m, n, floor, eave)
    h = n.length / 2
    tower = part(n, -h, -h + DEEP, OUT)
    tower_side(m, tower, foot, floor, belt, eave, pier, pair)
    edge = part(n, -h + DEEP - .05, -h + DEEP + .05)
    edge.block(m, BEIGE, -.05, .05, foot, eave, -.05, OUT)
    wing(m, n, -h + DEEP, h, foot, floor, belt, eave)
    s = -h + DEEP + .45
    downpipe(m, n, s, grade(*n.at(s, .3)), eave, PIPE)
    s = -h + DEEP + .7                                      # the stack behind the tower
    n.block(m, 'plaster_worn__d9b093', s - .5, s + .5, eave - .3, belt + 8.1, -1.6, -.7)
    n.block(m, WHITE, s - .58, s + .58, belt + 7.7, belt + 7.85, -1.68, -.62)
    for u in (-1, 1):
        slab(m, TILE, [n.p(s, belt + 8.75, -.45), n.p(s + u * .75, belt + 8.05, -.45), n.p(s + u * .75, belt + 8.05, -1.85),
                       n.p(s, belt + 8.75, -1.85)])
    n.shape(m, WHITE, [(s - .55, belt + 8.1), (s + .55, belt + 8.1), (s, belt + 8.65)], -.7)


def tower_side(m, f, foot, floor, belt, eave, pier, pair):
    h, y = f.length / 2, floor + .85
    arch = Round(.1, y, 1.75, 2.55, .875, GLASS, .3)
    m.panel(STONE, f.a, f.b, foot, y, edge=SAND)
    m.panel(SEAM if m.full else SAND, f.a, f.b, y, belt, [arch], edge=SAND)
    rustic(m, f, SAND, y, belt - .14, [(arch, .02)], .46)
    key(m, f, arch.s, arch.y + arch.h + .03, belt - .2 - arch.y - arch.h, .2, .07, SAND)
    f.block(m, STONE, arch.s - 1.05, arch.s + 1.05, y - .14, y, -.03, .14)
    if m.full:                                              # a grille of close bars with two rails
        spring = arch.y + arch.h - arch.arch
        for k in range(11):
            s = arch.s + (k / 10 - .5) * arch.w * .96
            top = spring + max(0, arch.arch ** 2 - (s - arch.s) ** 2) ** .5
            m.beam(IRON, f.p(s, arch.y, -.06), f.p(s, top, -.06), .03)
        for v in (arch.y + .1, arch.y + .8, spring):
            m.beam(IRON, f.p(arch.s - arch.w / 2, v, -.06), f.p(arch.s + arch.w / 2, v, -.06), .04)
    mould(m, f, -h, h, belt, [(-.2, -.08, .1), (-.09, .04, .2)])
    wall(m, f, BEIGE, -h, h, belt, eave, [Arch(u, belt + .9, .82, 1.7, .14, GLASS, .1) for u in (-.58, .78)], FRAME)
    pair(m, f, .1, belt)
    for s in (-h + .3, h - .3):
        pier(m, f, s, .27, belt, 3.78)


def wing(m, n, a, b, foot, floor, belt, eave):
    y = floor + .6
    n.wall(m, STONE, a, b, foot, y)
    n.block(m, STONE, a, b, y - .08, y, -.03, .05)
    spots = (a + 3.0, a + 6.6, a + 10.2)
    low = [Arch(s, floor + 1.45, .8, 1.6, 0, GLASS, .12) for s in spots]
    high = [Arch(s, belt + 1.1, .8, 1.6, 0, GLASS, .12) for s in spots]
    wall(m, n, BEIGE, a, b, y, belt, low, FRAME)
    wall(m, n, BEIGE, a, b, belt, eave, high, FRAME)
    for x in (*low, *high):
        surround(m, n, x, .14)
        key(m, n, x.s, x.y + x.h + .02, .3, .08, .1)
    for s in spots:                                         # white strips on both sides of every window axis
        for u in (-1, 1):
            n.block(m, WHITE, s + u * .95 - .12, s + u * .95 + .12, y, eave - .5, -.03, .05)
    for v in (belt - .55, belt + .55):
        n.block(m, WHITE, a, b, v, v + .07, -.03, .07)
    mould(m, n, a, b, eave, [(-.5, -.39, .08), (-.4, -.1, .14), (-.12, .03, .28)])
