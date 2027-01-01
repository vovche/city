"""The plan of the fortress barracks: the outline of way 274565317 cut into its parts."""
from fortress_barracks_parts import meet
from sight_kit import Frame, walls

WAY = 274565317
P = walls(WAY)

# Distances along the west range (u, southwards) of its parts.
D = Frame(P[29], P[38]).d
along = lambda p: p[0] * D[0] + p[1] * D[1]
NORTH, BLOCK, SOUTH = 462.6, (482.9, 494.7), 513.0        # end of the north annex, the raised block, the south annex


def on(a, b):
    """The point `u` along the west range on the line through a and b."""
    f = Frame(a, b)
    return lambda u: f.at((u - along(f.c)) / (f.d[0] * D[0] + f.d[1] * D[1]))


OUT, INN = on(P[29], P[38]), on(P[22], P[6])
SPAV = [meet(P[3], P[2], P[5], P[6]), P[3], P[4], P[5]]
NPAV = [P[25], meet(P[25], P[26], P[22], P[23]), P[23], P[24]]
PASS = [P[19], P[9], P[10], P[18]]
CROSS = [P[21], P[7], P[8], P[20]]
# Where the lines of the west range meet the pavilions: north and south one, the canyon side first.
JOIN = [[meet(P[29], P[38], *line), meet(P[22], P[6], *line)] for line in ((NPAV[1], NPAV[2]), (SPAV[3], SPAV[0]))]
WING = [P[17], P[11], P[12], P[13]]


def side(ring, k):
    return ring[k], ring[(k + 1) % len(ring)]
