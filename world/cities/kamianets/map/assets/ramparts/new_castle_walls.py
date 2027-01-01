"""Ramparts of the New Castle, 1617-1621: a crown of two half-bastions, ditches, grassed earth."""
from shapely import Polygon

from castle_kit import DARK, STONE, Hole
from castle_walls import offset, spaced
from rampart_kit import OLD, OLD_DARK, lay_turf, outward, pieces, plateau, rounded, scarp

# OpenStreetMap ways 274547742-274547748, map metres; the points of `TIP` are read off photographs.
NORTH_FACE = [(-940.8, 208.0), (-1033.7, 139.9)]
NORTH_EAR = [(-1033.7, 139.9), (-1045.7, 194.1), (-1036.5, 199.4), (-1024.6, 186.0), (-1020.9, 191.2)]
CURTAIN = [(-1020.9, 191.2), (-1061.3, 268.6)]
SOUTH_EAR = [(-1061.3, 268.6), (-1068.0, 265.6), (-1061.9, 250.0), (-1070.5, 243.5), (-1106.6, 277.2)]
SOUTH_FACE = [(-1106.6, 277.2), (-1028.9, 316.5), (-944.3, 300.2), (-952.7, 284.5)]
TIP = [(-951.2, 240.3), (-935.0, 253.0), (-922.0, 265.5), (-896.5, 263.0), (-908.0, 240.5), (-940.8, 208.0)]
COURT_SOUTH = [(-952.7, 284.5), (-1015.4, 295.6), (-1005.2, 276.4), (-1030.8, 262.0)]
COURT_NORTH = [(-1001.8, 222.7), (-983.3, 234.3), (-974.9, 221.0), (-951.2, 240.3)]
COUNTER_NORTH = [(-934.1, 192.0), (-943.8, 196.3), (-1044.6, 117.5), (-1048.1, 113.5), (-1053.4, 121.8), (-1059.4, 146.2)]
COUNTER_SOUTH = [(-940.2, 315.5), (-1053.6, 342.3), (-1065.0, 344.9), (-1065.0, 340.8), (-1075.4, 341.3)]


def outer(m, ground):
    """The faces to the field: eight metres of leaning stone, a cordon, a parapet with turf on it."""
    north = rounded(NORTH_FACE[:1] + NORTH_EAR, {2, 3}, 7.0)
    line = outward(north, (-1000.0, 190.0))
    tops = [53.2 if p[0] > -942 else 59.5 for p in line]
    scarp(m, line, tops, ground, OLD_DARK, 1.1, 1.4, turf=None)
    plateau(m, inset([*north[1:], (-1012.0, 187.0), (-1014.0, 168.0), (-1018.0, 152.0)], 0.25), 59.55, [[6.5, (-1036.0, 150.0), (-1036.0, 192.0)], [3.0, (-1030.0, 150.0), (-1026.5, 183.0)]])
    face = [NORTH_FACE[0], NORTH_EAR[0], NORTH_EAR[1]]
    turned = outward(face, (-1000.0, 190.0))
    part = slice(0, 2) if turned[0] == face[0] else slice(1, 3)
    lay_turf(m, turned, [53.2 if p == face[0] else 59.5 for p in turned], 13.0, ground, part)
    scarp(m, outward(CURTAIN, (-1030.0, 240.0)), [60.0, 60.0], ground, OLD_DARK, 0.9, None, turf=7.0)
    south = rounded(SOUTH_EAR + SOUTH_FACE[1:], {2, 3}, 7.0)
    line = outward(south, (-1060.0, 290.0))
    tops = [{-1106.6: 57.6, -1028.9: 58.6, -944.3: 52.6, -952.7: 55.6}.get(p[0], 60.0 - 2.4 * max(0.0, (-1078.0 - p[0]) / 28.6)) for p in line]
    scarp(m, line, tops, ground, OLD_DARK, 1.1, 1.4, turf=None)
    ear = south[:next(k for k, p in enumerate(south) if p == SOUTH_EAR[-1])]
    plateau(m, inset([*ear, (-1088.0, 262.0), (-1078.0, 282.0), (-1062.0, 280.0)], 0.25), 60.05,
            [[6.0, (-1068.0, 252.0), (-1070.0, 276.0)], [4.0, (-1076.0, 254.0), (-1078.0, 272.0)]])
    at = [p for p in line if p[0] in (-1106.6, -1028.9, -944.3, -952.7) or p == ear[-1]]
    lay_turf(m, at, [tops[line.index(p)] for p in at], 13.0, ground)
    line = outward(TIP, (-930.0, 235.0))
    scarp(m, line, [{-951.2: 56.0, -935.0: 55.4, -922.0: 54.4, -896.5: 52.0, -908.0: 53.4, -940.8: 53.2}[p[0]] for p in line], ground, OLD_DARK, 1.6, turf=13.0)
    # Dark mouths of the passages where the ears of the bastions cover the curtain.
    for x, z, dx, dz, y in ((-1028.6, 191.9, -0.67, -0.74, 53.2), (-1064.6, 257.6, -0.93, 0.36, 53.4)):
        m.panel(DARK, (x + dx * 0.3 + dz * 1.5, z + dz * 0.3 - dx * 1.5), (x + dx * 0.3 - dz * 1.5, z + dz * 0.3 + dx * 1.5), y, y + 2.6)


def inset(ring, by):
    """A ring made smaller."""
    return list(Polygon(ring).buffer(-by, join_style='mitre').exterior.coords)[:-1]


def court(m, ground):
    """Retaining walls round the court; doors and windows of the store rooms in the southern one."""
    inner = (-1022.0, 300.0)
    line = outward(COURT_SOUTH, inner)
    holes = {}
    tops = {-952.7: 55.6, -1015.4: 59.4, -1005.2: 60.4, -1030.8: 61.2}
    for k, (a, b) in enumerate(zip(line, line[1:])):
        length = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5
        if length < 25:
            if min(tops[a[0]], tops[b[0]]) > 58.4:
                holes[k] = [Hole(0.0, 55.2, 2.6, 3.0, 1.3, deep=1.4, trim=STONE)]
            continue
        middle = lambda s: (a[0] + (b[0] - a[0]) * (0.5 - s / length), a[1] + (b[1] - a[1]) * (0.5 - s / length))
        holes[k] = []
        for i, s in enumerate(spaced(length, 3.7, 4.0)):
            x, z = middle(s)
            floor = ground(x, z - 1.5)
            if floor + 2.6 > min(tops[a[0]], tops[b[0]]):
                continue
            holes[k].append(Hole(s, floor + 0.15, 1.1, 2.1, deep=0.8, trim=STONE) if i % 2 else
                            Hole(s, floor + 1.0, 0.95, 1.1, deep=0.8, trim=STONE))
    scarp(m, line, [tops[p[0]] for p in line], ground, STONE, 0.25, holes=holes, turf=13.0)
    line = outward(COURT_NORTH, (-975.0, 212.0))
    tops = {-1001.8: 60.8, -983.3: 60.0, -974.9: 59.8, -951.2: 57.6}
    scarp(m, line, [tops[p[0]] for p in line], ground, STONE, 0.4, turf=13.0)


def counterscarps(m, ground):
    """The far sides of the ditches; vaults open in the corner of the northern one."""
    line = outward(COUNTER_NORTH, (-1060.0, 100.0))
    scarp(m, line, [ground(*p) + 0.5 for p in offset(line, -5.5)], ground, OLD_DARK, 0.5, turf=6.0)
    # South of the castle the hill falls away behind the ditch: the wall is left where it still holds earth.
    line, _ = pieces(outward(COUNTER_SOUTH, (-1000.0, 360.0)), [0.0] * len(COUNTER_SOUTH), 8.0)
    tops = [ground(*p) - 0.2 for p in offset(line, -13.0)]
    run = []
    for k, stands in enumerate([*(t - ground(*p) > 1.0 for p, t in zip(line, tops)), False]):
        if stands:
            run.append(k)
        elif run:
            if len(run) > 1:
                part = slice(run[0], run[-1] + 1)
                scarp(m, line[part], tops[part], ground, OLD_DARK, 0.4, turf=13.0)
            run = []
