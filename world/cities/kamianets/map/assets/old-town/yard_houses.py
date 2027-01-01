"""Houses behind the street fronts: Zarvanska 7 and the L-shaped one by it, Dovha 2/2, two yard houses off Troitska.

Seen on photographs: the south gable of Dovha 2/2 at the left edge of t_091; the red roof with white dormers of the
yard house at the left edge of s_110; the corner of Zarvanska 7 with its attic at the left edge of tri_027.
Guess: every other wall, all doors, the whole house 343681928 and the whole house 218450232.
"""
from front_kit import patch, sash
from rows_troitska import axes, deepen, frames
from town_kit import GLASS, IRON, PALE, UP, WHITE, Hole

BRICK, OCHRE = 'brick_old__97604a', 'plaster_worn__c79f6c'
RED, RIDGE = 'roof_metal_tile__983d30', 'metal_painted__9c3a2b'
CREAM, TILE = 'plaster_worn__ece4cf', 'roof_metal_tile__8c2f2b'


def bays(f, step, own=1.0, count=None):
    """Stations of the windows as the generator sets them."""
    return axes(f, count or max(1, round((f.length - 2 * min(1.1, f.length * .16)) / (step * own))))


def lower_steps(m, f, s, floor, foot, grade):
    """Continue the two standard treads down the hillside."""
    for k in range(2, 9):
        y, o = floor - .02 - .17 * k, .3 * k
        if y < grade(*f.at(s, o)):
            break
        f.block(m, PALE, s - .81, s + .81, foot, y, o + .22, o + .57)


def head(low, storey, h):
    """Top of a window of the generator in a storey that begins at `low`."""
    return low + min(.95, (storey - h) * .45) + h


def lintels(m, f, stations, y, half=.78):
    """Straight hoods on two small consoles over a row of windows."""
    for s in stations:
        f.block(m, WHITE, s - half - .14, s + half + .14, y + .24, y + .36, -.03, .2)
        for u in (-half + .06, half - .06) if m.full else ():
            f.block(m, WHITE, s + u - .07, s + u + .07, y + .02, y + .24, -.03, .13)


def attic(m, f, s, half, eave, high, mat):
    """A piece of parapet over the cornice with a pier at both ends."""
    f.block(m, mat, s - half, s + half, eave + .02, eave + high, -.62, .02)
    f.block(m, PALE, s - half - .1, s + half + .1, eave + high, eave + high + .14, -.72, .12)
    for u in (-half, half):
        f.block(m, mat, s + u - .34, s + u + .34, eave + .02, eave + high + .42, -.68, .08)
        f.block(m, PALE, s + u - .43, s + u + .43, eave + high + .42, eave + high + .56, -.77, .17)


def corners(m, ring, foot, floor, mat='stone_rubble__8f897c'):
    """Close the open corners of the generator's projecting stone foot."""
    walls = frames(ring)
    for f, g in zip(walls, walls[1:] + walls[:1]):
        if f.d[0] * g.n[0] + f.d[1] * g.n[1] > .3:
            a, b = f.at(f.length / 2, .06), g.at(-g.length / 2, .06)
            m.panel(mat, a, b, foot, floor)
            m.face(mat, [(p[0], floor, p[1]) for p in (a, b, f.b)], UP)


def zarvanska_seven(m, ring, foot, floor, eave, top, grade):
    """Two tall worn storeys: attics over both ends of the street front, brick where the plaster is gone."""
    deepen(m, foot)
    corners(m, ring, foot, floor)
    west, south, north = (frames(ring)[k] for k in (4, 5, 3))
    rows = {west: bays(west, 3.4), south: bays(south, 3.4, 1.3), north: bays(north, 3.4, 1.3)}
    for f in rows:
        lintels(m, f, rows[f], head(floor + 4.1, 3.9, 1.85))
    h = west.length / 2
    attic(m, west, 3.6 - h, 2.9, eave, 1.0, OCHRE)
    attic(m, west, h - 3.6, 2.9, eave, 1.0, OCHRE)
    attic(m, north, north.length / 2 - 3.2, 2.5, eave, 1.0, OCHRE)
    for k in (3, 9):
        lower_steps(m, west, rows[west][k], floor, foot, grade)
    for f, k, y, half, rise in ((west, 0, 3.2, .55, .5), (west, 2, .7, .7, .55), (west, 5, 2.4, .55, .9), (west, 7, 6.2, .5, .9),
                                (west, 9, 5.6, .5, 1), (north, 1, 1.5, .5, .9), (north, 4, 6.1, .5, .8), (north, 6, 2.6, .55, .6),
                                (south, 1, 1.8, .5, .8), (south, 2, 6, .5, .7)):
        patch(m, f, BRICK, (rows[f][k] + rows[f][k + 1]) / 2, floor + y, half, rise)


def corner_house(m, ring, foot, floor, eave, top, grade):
    """A modest one-storey stone house on the slope; nothing of it is seen on the photographs."""
    deepen(m, foot)
    corners(m, ring, foot, floor)
    south = frames(ring)[1]
    lower_steps(m, south, bays(south, 3.3)[1], floor, foot, grade)


def gable_end(m, f, foot, eave, line, strips=True):
    """A blank white gable of Dovha 2/2: corner strips with a flat head, red verge boards along the roof."""
    h = f.length / 2
    for u in (-1, 1):
        for half, low, high, out in ((.33, foot, eave - .22, .1), (.42, eave - .22, eave - .02, .2)) if strips else ():
            f.block(m, 'plaster_worn__f1efe8', u * (h - .3) - half, u * (h - .3) + half, low, high, -.05, out)
        pts = [(u * (h + .2), eave - .42), *((u * (h - d), eave + y) for d, y in line[:2]), (0, eave + line[2][1])]
        for (s0, y0), (s1, y1) in zip(pts, pts[1:]):
            m.beam(RIDGE, f.p(s0, y0 + .02, .12), f.p(s1, y1 + .02, .12), .1, .26)


LINES = {274562406: ((0, 0), (1.3, 3.2), (6.3, 5.9)), 274562422: ((0, 0), (1.2, 2.9), (4.9, 4.8))}


def dovha(way, gable, other, front, count, door):
    """A single storey under a broken roof; `gable` and `other` are the end walls, `front` has the door."""
    def build(m, ring, foot, floor, eave, top, grade):
        deepen(m, foot)
        corners(m, ring, foot, floor)
        walls = frames(ring)
        gable_end(m, walls[gable], foot, eave, LINES[way])
        gable_end(m, walls[other], foot, eave, LINES[way], other != 3)          # the wall 3 is shared
        a, b = walls[gable].c, walls[other].c
        m.beam(RIDGE, (a[0], top + .05, a[1]), (b[0], top + .05, b[1]), .26, .1)
        lower_steps(m, walls[front], axes(walls[front], count)[door], floor, foot, grade)
    return build


def white_dormer(m, f, s, eave, back=.5):
    """A white dormer with a round-headed window, small shoulders and a steep red gable (s_110).
    It stands where the lower slope comes up to its sill; the feet of the cheeks stay under the tiles."""
    y, half = eave + .62, .72
    f.wall(m, WHITE, s - half, s + half, y - .25, y + 1.5, -back, [Hole(0, y + .2, .82, 1.22, .41, GLASS, .08)])
    f.shape(m, WHITE, [(s - half, y + 1.5), (s + half, y + 1.5), (s, y + 2.3)], -back)
    if m.full:
        sash(m, f, s, y + .2, .82, .8, back + .07, 'wood_planks__e2ddd0')
        f.block(m, WHITE, s - half - .12, s + half + .12, y - .1, y + .06, -back - .4, -back + .14)
        for u in (-1, 1):
            f.block(m, WHITE, s + u * (half - .08) - .1, s + u * (half - .08) + .1, y + .06, y + 1.5, -back - .1, -back + .06)
    for u in (-1, 1):
        side = tuple(k * u for k in (f.d[0], 0, f.d[1]))
        cheek, edge = s + u * half, s + u * (half + .16)
        m.face(CREAM, [f.p(cheek, y - .25, -back), f.p(cheek, y + 1.5, -back), f.p(cheek, y + 1.5, -1.25)], side)
        roof = [f.p(edge, y + 1.36, .16 - back), f.p(s, y + 2.42, .16 - back), f.p(s, y + 2.42, -2.6), f.p(edge, y + 1.36, -1.6)]
        m.face(TILE, roof, (side[0], 1, side[2]))
        m.face(TILE, [(p[0], p[1] - .05, p[2]) for p in roof], (-side[0], -1, -side[2]))
        m.beam(WHITE, f.p(s + u * (half + .14), y + 1.34, .15 - back), f.p(s, y + 2.36, .15 - back), .06, .14)


def red_roof(m, ring, foot, floor, eave, top, grade):
    """White dormers and brick stacks with red hoods on the hipped roof; hoods over the windows."""
    corners(m, ring, foot, floor)
    walls = frames(ring)
    for f, n in ((walls[0], 5), (walls[2], 5), (walls[3], 2), (walls[1], 2)):
        for k in range(n):
            white_dormer(m, f, f.length * ((k + .5) / n - .5) * .86, eave)
    for f in walls:
        lintels(m, f, bays(f, 3.25), head(floor + 3.55, 3.45, 1.65))
    long, deep = walls[0], walls[3].length / 2
    for s in (-3.2, 2.2, 6):
        long.block(m, BRICK, s - .55, s + .55, top - 1.6, top + .95, -deep - .1, -deep + .75)
        long.block(m, RIDGE, s - .68, s + .68, top + .95, top + 1.07, -deep - .23, -deep + .88)
        for u in (-.5, .5):
            long.block(m, BRICK, s + u - .06, s + u + .06, top + 1.07, top + 1.3, -deep, -deep + .65)
        long.block(m, RIDGE, s - .7, s + .7, top + 1.3, top + 1.38, -deep - .25, -deep + .9)


def plain_yard(m, ring, foot, floor, eave, top, grade):
    """The other yard house: hoods over the upper windows and a porch on two posts."""
    corners(m, ring, foot, floor)
    walls = frames(ring)
    for f, own in ((walls[0], 1), (walls[7], 1.3)):
        lintels(m, f, bays(f, 3.2, own), head(floor + 3.45, 3.4, 1.65))
    f = walls[0]
    s = bays(f, 3.2)[3]
    f.block(m, 'roof_seam__85898a', s - 1.15, s + 1.15, floor + 2.75, floor + 2.87, .02, 1.35)
    low = grade(*f.at(s, 1.2)) - .3
    for u in (-1, 1):
        m.beam(IRON, f.p(s + u, low, 1.22), f.p(s + u, floor + 2.76, 1.22), .07)
