"""What is left of the walls round the Old Town: the works over the Ruska gate and single stretches."""
import math

from castle_kit import STONE, STONE_DARK, STONE_PALE, Hole, lerp
from castle_walls import spaced
from rampart_kit import OLD, OLD_DARK, outward, rock, ruin

# OpenStreetMap ways 274565519, 274565522, 274565524, 274565526, 274565520, 274565518, 274565525, 234868867,
# 274562449, 234868855, 446305895, map metres.
HLOVER = [(-276.8, 513.7), (-280.8, 506.3), (-311.5, 471.0), (-326.8, 472.4), (-350.0, 449.5), (-386.1, 415.7),
          (-389.4, 417.8), (-400.2, 405.5), (-399.1, 403.6), (-426.2, 384.8)]
RUSKA = ([(-338.5, 483.1), (-348.1, 478.7), (-350.0, 476.1)], [(-327.9, 486.8), (-318.5, 506.1), (-294.6, 536.2)])
SOUTH = [(-183.8, 660.3), (-191.2, 650.9), (-191.5, 638.1), (-205.2, 633.0), (-205.6, 616.9), (-197.0, 611.1),
         (-209.6, 591.3), (-263.8, 513.3)]
BARRACKS = [(-128.9, 740.9), (-86.0, 711.1), (-61.6, 693.6), (-111.0, 614.9), (-107.0, 612.5), (-114.0, 601.8),
            (-121.5, 603.6), (-198.0, 582.1), (-209.6, 591.3)]
INNER = ([(-139.2, 454.9), (-117.7, 474.7), (-110.2, 481.4), (-97.3, 489.8),
          (-90.1, 493.8), (-77.0, 470.3), (-52.4, 422.5)],
         [(-110.2, 481.4), (-117.5, 490.8), (-133.7, 505.0), (-149.0, 517.0), (-117.4, 550.5), (-103.1, 525.2),
          (-111.6, 519.0)])
UPPER = [(-313.4, 199.7), (-329.7, 230.8), (-352.0, 243.6), (-359.3, 247.8)]
LANE = [(-302.6, 326.4), (-309.8, 324.5), (-332.6, 341.3), (-336.2, 345.4), (-337.3, 350.5), (-336.8, 358.1),
        (-333.5, 364.8), (-320.2, 384.5), (-308.5, 400.1), (-294.6, 421.4)]
CLIFF_TOP = [(-230.9, -515.2), (-206.1, -534.4)]


def ports(line, ground, pitch, up, w=1.5, h=1.15):
    """Gun ports under flat arches, `up` metres over the ground in front of the wall."""
    holes = {}
    for k, (a, b) in enumerate(zip(line, line[1:])):
        length = math.dist(a, b)
        if length > pitch:
            low = min(ground(*a), ground(*b))
            holes[k] = [Hole(s, max(low, ground(*lerp(a, b, 0.5 - s / length))) + up, w, h, 0.4, deep=1.1, trim=STONE_PALE)
                        for s in spaced(length, pitch, 2.4)]
    return holes


def hlover(m, ground):
    """Works of Christian Hlover over the Ruska gate: a broken line of battery walls on the slope."""
    line = outward(HLOVER, (-310.0, 430.0))
    for a, b in zip(line, line[1:]):
        # Every side is level: the ports must fit under its crest.
        length = math.dist(a, b)
        n = max(1, round(length / 17))
        for k in range(n):
            p, q = lerp(a, b, k / n), lerp(a, b, (k + 1) / n)
            top = max(ground(*p), ground(*q)) + 4.6
            part = [p, q]
            ruin(m, part, 1.8, [top, top], ground, OLD, ports(part, lambda x, z: top - 4.6, 5.6, 2.5), 0.5, level=True)
    for path in RUSKA:
        ruin(m, outward(path, (-310.0, 430.0)), 1.6, 5.0, ground, STONE)


def southern(m, ground):
    """The southern line down to the barracks and the walls of the bastions behind the monasteries."""
    ruin(m, outward(SOUTH, (-180.0, 600.0)), 1.5, 3.4, ground, OLD_DARK)
    ruin(m, outward(BARRACKS, (-160.0, 660.0)), 1.5, 3.2, ground, OLD_DARK)


def inner(m, ground):
    for path in INNER:
        ruin(m, outward(path, (-70.0, 440.0)), 1.1, 2.7, ground, STONE)


def northern(m, ground):
    ruin(m, outward(UPPER, (-300.0, 260.0)), 1.3, 3.0, ground, OLD_DARK)
    ruin(m, outward(LANE, (-290.0, 360.0)), 1.0, 3.2, ground, STONE)
    ruin(m, outward(CLIFF_TOP, (-200.0, -500.0)), 1.3, 3.0, ground, STONE_DARK)


# Ways 274741661 and 274557694: the round works at both ends of the Castle bridge. The outcrops at its foot
# are on photographs from the south: (from x, to x, top, how far out).
BRIDGE_EAST = [(-557.5, 331.0), (-557.2, 333.6), (-555.0, 335.6), (-551.5, 336.2), (-530.0, 334.4), (-510.5, 333.0)]
BRIDGE_WEST = [(-656.3, 333.5), (-661.5, 333.1), (-663.6, 331.9), (-665.7, 330.2), (-668.9, 330.1), (-671.1, 331.9),
               (-673.2, 336.1)]
# Between them stay the steps (way 191675162) and the path to the bridge (191675165).
# (x0, x1, front, top, reach): the ledge at 12.3 m runs over the first three, the others stand behind it or beside.
OUTCROPS = ((-593.0, -580.0, 336.6, 11.9, 2.6), (-581.0, -567.0, 337.6, 11.9, 3.2), (-609.0, -602.5, 335.0, 11.5, 1.6),
            (-588.0, -574.0, 333.6, 16.5, 1.4), (-576.0, -567.5, 334.2, 20.5, 1.6), (-633.0, -618.5, 335.4, 15.5, 5.5))
# Bedded rock under the grass at the upper stair: a front of [x, z] and its top.
CRAGS = (([(-542.0, 346.0), (-540.0, 347.0), (-536.0, 347.2), (-534.0, 346.2)], 22.0, 2.6),
         ([(-536.0, 346.2), (-533.0, 347.2), (-528.0, 347.4), (-525.0, 346.4)], 24.8, 2.8),
         ([(-527.0, 346.2), (-520.0, 347.4), (-508.0, 347.2), (-501.0, 345.0)], 27.0, 2.8))


def bridge_ends(m, ground):
    """Round retaining works where the Castle bridge meets its banks, and the rock it is built against."""
    ruin(m, outward(BRIDGE_EAST, (-535.0, 326.0)), 1.2, [31.3] * len(BRIDGE_EAST), ground, STONE, lean=0.7, level=True)
    ruin(m, outward(BRIDGE_WEST, (-665.0, 340.0)), 1.1, [33.2] * len(BRIDGE_WEST), ground, STONE, lean=0.6, level=True)
    for x0, x1, front, top, reach in OUTCROPS:
        path = [(x0, 331.0), (x0 + 1.5, front), (x1 - 1.5, front), (x1, 331.0)]
        rock(m, outward(path, ((x0 + x1) / 2, 331.0)), top, ground, reach, 7)
        foot = ground((x0 + x1) / 2, 338.0)
        m.solid((x0, front + reach * 0.4), (x1, front + reach * 0.4), reach * 0.4, foot - 1, top - 1)
    for path, top, reach in CRAGS:
        rock(m, outward(path, (path[1][0], 335.0)), top, ground, reach, 8)
        for a, b in zip(path, path[1:]):
            m.solid(a, b, 0.8, ground(*a) - 2, top - 0.5)
