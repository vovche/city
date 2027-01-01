"""The New Castle of 1617-1621 west of the old one: the stone casemates of its court."""
import math

from castle_kit import STONE, STONE_DARK, STONE_PALE, Hole, lerp
from castle_walls import spaced

# OpenStreetMap: building 274737537, map metres; its ramparts: ../ramparts.
CASEMATES = [(-1008.4, 223.5), (-1030.8, 262.0), (-1040.1, 256.8), (-1016.7, 218.0)]


def casemates(m, ground):
    """Two rows of vaults: wide arched doors and small windows by turns, turf on the roof."""
    a, b, c, d = CASEMATES
    base = min(ground(*p) for p in (a, b, lerp(a, b, 0.5))) - 0.2
    top, length = base + 6.0, math.dist(a, b)
    holes = []
    for k, s in enumerate(spaced(length, 4.7, 2.4)):
        if k % 2:
            holes.append(Hole(s, base + 0.2, 2.5, 3.1, 1.25, deep=2.2, trim=STONE_PALE))
        else:
            holes.append(Hole(s, base + 2.1, 1.3, 1.6, 0.4, deep=0.9, trim=STONE_PALE))
    # The front looks east, to the old castle.
    m.panel(STONE, b, a, base - 4, top, holes)
    for p, q in ((c, b), (d, c), (a, d)):
        m.panel(STONE_DARK, p, q, base - 4, top)
    m.lid('stone_rubble__6e7a4c', CASEMATES, top)
    m.solid(lerp(a, d, 0.5), lerp(b, c, 0.5), math.dist(a, d) / 2, base - 4, top)
    # The outside stair that leads up to the roof beside the middle door.
    mid, n = lerp(a, b, 0.56), ((b[1] - a[1]) / length * -1, (b[0] - a[0]) / length)
    n = (-n[0], -n[1]) if n[0] < 0 else n
    for k in range(6 if m.full else 3):
        step = 6 if m.full else 3
        x, z = mid[0] + n[0] * (0.5 + 5.0 * k / step), mid[1] + n[1] * (0.5 + 5.0 * k / step)
        m.box(STONE_DARK, (x, z), n, 2.5 / step, 0.7, base - 1, base + 3.4 * (1 - k / step))
