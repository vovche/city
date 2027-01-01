"""The taller southern house of Shevchenka 41: outline, walls, roof. Seen: its first bay with the entrance and sunlit
wall up to 7 m over the foot of the columns. guess: everything south and east of that bay, the slopes of the roof."""
import math

from lesi_38_parts import Wall
from shevchenka_41_parts import DARK_ROOF, DULL, FOOT, LEDGE, LOW, WHITE, YELLOW, wall
from shevchenka_41_porch import BAY, EAVE, FRIEZE, OUT, STEP, bay, entrance
from shevchenka_41_roof import hipped

ANNEX = 26.4                                                # from here on outbuildings cover the eastern side


def corners(f, nw, sw, se):
    """The outline with the entrance bay on the line of the arcade; the mapped step of a metre comes after it."""
    g = Wall(nw, sw, f.y)
    along = lambda p: (p[0] - nw[0]) * g.f.d[0] + (p[1] - nw[1]) * g.f.d[1]
    out = lambda p: (p[0] - nw[0]) * g.f.out[0] + (p[1] - nw[1]) * g.f.out[2]
    start, depth = f.at(BAY, OUT), math.dist(sw, se)
    turn = along(f.at(STEP, OUT))
    inner = g.at(turn, out(f.at(STEP, OUT)))
    return start, inner, g.at(turn), sw, se, g.at(along(start), -depth), g, depth


def side(m, a, b, y, mitre=(1, 1)):
    g = Wall(a, b, y)
    g.moulding(m, WHITE, FRIEZE, 0, g.length, mitre)
    g.solid(m, 0, g.length, LOW, EAVE)
    return g


def bays(m, g, mat, limit=99.0):
    """Tall windows between flat pilasters; plain wall beyond `limit`, where an outbuilding stands."""
    count = round(g.length / 5.2)
    step = g.length / count
    for i in range(count):
        a, b = step * i, step * (i + 1)
        if (a + b) / 2 + 1.2 < limit:
            bay(m, g, a, b, mat)
        else:
            wall(m, g, mat, a, b, LOW, EAVE)
        if i and a + .3 < limit:
            g.block(m, WHITE, a - .28, a + .28, LEDGE - .02, 6.32, -.05, .1)
    for a, b in ((0, .5), (g.length - .5, g.length)):
        if b < limit:
            g.block(m, WHITE, a, b, LEDGE - .02, 6.32, -.05, .1)
    g.block(m, FOOT, 0, min(g.length, limit + .6), LOW, LEDGE, -.05, .2)


def hall(m, f, nw, sw, se):
    start, inner, turn, sw, se, ne, g, depth = corners(f, nw, sw, se)
    entrance(m, side(m, start, inner, f.y, (1, -1)))
    small = side(m, inner, turn, f.y, (-1, 1))
    wall(m, small, YELLOW, 0, small.length, LOW, EAVE)
    small.block(m, FOOT, 0, small.length + .2, LOW, LEDGE, -.05, .2)
    bays(m, side(m, turn, sw, f.y), YELLOW)
    bays(m, side(m, sw, se, f.y), YELLOW)
    bays(m, side(m, se, ne, f.y), DULL, ANNEX)
    north = side(m, ne, start, f.y)
    wall(m, north, YELLOW, 0, north.length, LOW, EAVE)
    south = g.at(g.length, -math.dist(inner, turn))
    hipped(m, [start, south, se, ne], f.y + EAVE, .55, .27, DARK_ROOF)
    first = Wall(turn, sw, f.y)                             # the part before the line of the arcade: a second hip
    low = [turn, sw, first.at(first.length, -depth + .04), first.at(0, -depth + .04)]
    hipped(m, low, f.y + EAVE - .012, .55, .27, DARK_ROOF, (0, 3))
