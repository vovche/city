"""The front block of the People's House: six Corinthian columns under a pediment, side bays,
balustrades (a-shev-20/00, 04, 06)."""
from boys_gymnasium_kit import quad, tube
from commercial_bank_parts import Side, slab
from pushkin_house_parts import (CREAM, FRAME, IRON, LAMP, PIPE, ROOF, ROSE, RUBBLE, WHITE, capital, column, gable, parapet,
                                 rows, run,
                                 teeth)
from pushkin_house_windows import border, door, fan, square
from pushkin_house_wing import EAST, SOUTH, crown, foot, grille, return_bay
from sight_kit import DOWN, ring

WALL, END, BAY_END = 33.4, 34.3, 39.73               # the front wall, the far end of the block, the end of the low bay
MID, HALF = (END - SOUTH) / 2, 9.07                  # middle of the front, half the width of the part that stands forward
AHEAD, EDGE_O = 1.4, 3.55                            # that part and the face of the entablature before the front wall
COLUMN_O, STEP_M = 3.1, 3.28                         # axis of the columns, the distance between the bays
BEAM, TOP, SIDE_BAY = 9.8, 11.5, 11.75               # soffit (over it beam .3, frieze .6, cornice .8 m), top, side bays from MID
CORNICE = [(0, 10.7), (.05, 10.74), (.05, 10.88), (.2, 10.9), (.24, 11.0), (.46, 11.08), (.5, 11.3), (.62, 11.46), (0, 11.48)]
BAYS = [k * STEP_M for k in range(-2, 3)]


def upper(m, f, s, o=0.0, sides=False):
    """A square window under a half-round one between a sill band and a moulded beam; `sides`: narrow lights beside it."""
    wide = 1.55 if sides else 1.16
    for y0, y1, up in ((5.2, 5.5, .07), (5.5, 5.62, .13), (8.12, 8.4, .07), (8.4, 8.58, .13)):
        slab(m, f, ROSE, s - wide - .1, s + wide + .1, y0, y1, o + up, o)
    holes = [square(m, f, s, 5.65, 1.24 if sides else 1.33, 2.34, o), fan(m, f, s, 8.6, .64, o)]
    posts = [.62, 1.2] if sides else [.68]
    for k in (-1, 1):
        for p in posts:
            a, b = sorted((s + k * p, s + k * (p + .2)))
            slab(m, f, ROSE, a, b, 5.62, 8.12, o + .07, o)
        if sides:
            holes.append(square(m, f, s + k * 1.01, 5.65, .36, 2.34, o, post=False))
    return holes


def lamp(m, f, s, y, o=0.0):
    """A wall lantern on a scrolled bracket."""
    if not m.full:
        return
    m.beam(IRON, f.p(s, y - .5, o + .03), f.p(s, y + .35, o + .03), .04)
    m.beam(IRON, f.p(s, y - .35, o + .04), f.p(s, y + .02, o + .34), .03)
    m.beam(IRON, f.p(s, y + .02, o + .04), f.p(s, y + .02, o + .36), .03)
    c = f.at(s, o + .34)
    ring(m, IRON, c, [(.03, y - .06), (.06, y + .06)], 5)
    ring(m, LAMP, c, [(.07, y + .06), (.13, y + .36)], 4, smooth=False)
    ring(m, IRON, c, [(.17, y + .36), (.06, y + .5), (.01, y + .62)], 4, smooth=False)


def recessed(m, f, low):
    """The two side bays: glazed doors, windows in three lights, corner strips."""
    for k in (-1, 1):
        s = MID + k * SIDE_BAY
        a, b = sorted((MID + k * HALF, MID + k * MID))
        f.panel(m, CREAM, a, b, low, 4.6, [door(m, f, s, 1.65, 2.93, glazed=k > 0)], edge=ROSE)
        f.panel(m, CREAM, a, b, 4.6, TOP, upper(m, f, s, sides=True), edge=FRAME)
        border(m, f, s, 0, 2.93, 1.65, .32, foot=False)
        for p, q in ((MID - .99, MID), (HALF + .02, HALF + .84)):
            p, q = sorted((MID + k * p, MID + k * q))
            rows(m, f, ROSE, p, q, .52, 10.7, .54, .07)
            slab(m, f, RUBBLE, p, q, low, .5, .05)
        for p, q in ((HALF + .86, SIDE_BAY - 1.16), (SIDE_BAY + 1.16, MID - 1.0)):
            p, q = sorted((MID + k * p, MID + k * q))
            slab(m, f, RUBBLE, p, q, low, .5, .05)
        lamp(m, f, s, 4.35)


def porch_wall(m, f, low):
    """The wall behind the columns: three doors and two windows below, five arched groups above, pilasters."""
    o, below, above = AHEAD, [], []
    for k, e in enumerate(BAYS):
        s = MID + e
        above += upper(m, f, s, o)
        if k in (0, 4):
            below.append(square(m, f, s, 1.05, 1.33, 2.33, o))
            border(m, f, s, 1.05, 3.38, 1.33, .28, o)
        else:
            below.append(door(m, f, s, 1.5, 3.35, o=o))
            border(m, f, s, 0, 3.35, 1.5, .28, o, foot=False)
        lamp(m, f, s, 4.4, o)
    f.panel(m, CREAM, MID - HALF, MID + HALF, low, 4.6, below, o, ROSE)
    f.panel(m, CREAM, MID - HALF, MID + HALF, 4.6, TOP, above, o, FRAME)
    marks = [(e - .47, e + .47) for e in (-1.5 * STEP_M, -.5 * STEP_M, .5 * STEP_M, 1.5 * STEP_M)]
    marks += [(-HALF, -HALF + .95), (HALF - .95, HALF)]
    for a, b in marks:
        rows(m, f, ROSE, MID + a, MID + b, .52, 8.5, .54, .07, back=o)
        slab(m, f, RUBBLE, MID + a, MID + b, low, .5, o + .05, o)
        slab(m, f, ROSE, MID + a, MID + b, 8.5, BEAM, o + .05, o)
        capital(m, f, MID + (a + b) / 2, o + .06, 8.5, .42, 1.28, 1.12, .75, front=True)
    for k in (0, 4):
        for a, b in ((-1.16, -.0), (0.0, 1.16)):
            slab(m, f, RUBBLE, MID + BAYS[k] + a, MID + BAYS[k] + b, low, .5, o + .04, o)
    for k in (-1, 1):
        a, b = f.at(MID + k * HALF, 0), f.at(MID + k * HALF, o)
        side = Side(b, a) if k > 0 else Side(a, b)
        side.panel(m, CREAM, 0, side.length, low, TOP)
        p, q = (0, .95) if k > 0 else (side.length - .95, side.length)
        rows(m, side, ROSE, p, q, .52, 10.7, .54, .06)
        slab(m, side, RUBBLE, 0, side.length, low, .5, .04)


def portico(m, f):
    """Six columns, the entablature, the ceiling with beams, the pediment."""
    places = [MID + (k - 2.5) * STEP_M * .99 for k in range(6)]
    for s in places:
        column(m, f, s, COLUMN_O, 8.55)
        capital(m, f, s, COLUMN_O, 8.52, .43, 1.28)
        if m.full:                                       # a beam of the ceiling from the column to its pilaster
            f.block(m, CREAM, s - .28, s + .28, BEAM - .22, BEAM + .02, AHEAD + .3, COLUMN_O - .3)
    a, b = MID - 8.6, MID + 8.6
    line = [f.at(a, AHEAD), f.at(a, EDGE_O), f.at(b, EDGE_O), f.at(b, AHEAD)]
    for p, q in zip(line, line[1:]):
        m.panel(CREAM, p, q, BEAM, TOP)
    slab(m, f, WHITE, a + .02, b - .02, BEAM - .01, 9.95, EDGE_O + .03, EDGE_O)          # the pale beam, on the front only
    slab(m, f, WHITE, a + .02, b - .02, 9.95, 10.08, EDGE_O + .06, EDGE_O)
    for s, k in ((a, -1), (b, 1)):                       # the pale blocks over the corner columns
        side = Side(f.at(s, AHEAD), f.at(s, EDGE_O)) if k < 0 else Side(f.at(s, EDGE_O), f.at(s, AHEAD))
        p, q = (side.length - .8, side.length) if k < 0 else (0, .8)
        rows(m, side, ROSE, p, q, BEAM - .01, 10.7, .44, .04)
    m.face(WHITE, [f.p(s, BEAM, o) for s, o in ((a, AHEAD), (b, AHEAD), (b, EDGE_O), (a, EDGE_O))], DOWN)
    gable(m, f, a, b, TOP, 14.62, -2.3, EDGE_O, .62, .5)     # a screen 1.2 m deep, a flat roof behind it (00, 06)
    m.lid(ROOF, [f.at(a, AHEAD - .02), f.at(a, EDGE_O - .1), f.at(b, EDGE_O - .1), f.at(b, AHEAD - .02)], TOP + .05)
    m.beam(IRON, f.p(MID, TOP, 2.05), f.p(MID, 20.1, 2.05), .05 if m.full else .08)       # a bare mast (00, 01, 02, 06)
    m.lid(ROOF, [f.at(MID - HALF, -.02), f.at(MID - HALF, AHEAD), f.at(MID + HALF, AHEAD), f.at(MID + HALF, -.02)], TOP + .07)


def cornice(m, f):
    """The main cornice follows every step of the front and both ends of the block."""
    at = lambda e, o: f.at(MID + e, o)
    line = [(EAST + .1, END), (WALL, END), at(-HALF, 0), at(-HALF, AHEAD), at(-8.6, AHEAD), at(-8.6, EDGE_O), at(8.6,
            EDGE_O), at(8.6, AHEAD),
            at(HALF, AHEAD), at(HALF, 0), (WALL, SOUTH), (EAST + .1, SOUTH)]
    run(m, ROSE, line, CORNICE)
    run(m, ROOF, line, [(0, 11.46), (.7, 11.46), (.7, 11.52), (0, 11.6)])
    teeth(m, ROSE, line, 10.74, .05, .17, tall=.13)


def ends(m, low):
    """The end towards the street with two windows, the end over the low bay."""
    f = Side((WALL, SOUTH), (EAST, SOUTH))
    s = 1.98
    f.panel(m, CREAM, 0, f.length, low, 4.6, [square(m, f, s, 1.0, 1.47, 2.38)], edge=ROSE)
    f.panel(m, CREAM, 0, f.length, 4.6, TOP, upper(m, f, s), edge=FRAME)
    border(m, f, s, 1.0, 3.38, 1.47, .3)
    rows(m, f, ROSE, 0, .92, .52, 10.7, .54, .07)
    rows(m, f, CREAM, 3.3, f.length - .02, .52, 8.4, .54, .03)
    slab(m, f, RUBBLE, 0, f.length, low, .5, .05)
    g = Side((EAST, END), (WALL, END))
    g.panel(m, CREAM, 0, g.length, low, TOP)
    rows(m, g, ROSE, g.length - .92, g.length, 8.6, 10.7, .54, .07)


def balustrades(m, f):
    """Square blocks at the corners and beside the pediment, turned balusters between them."""
    for k in (-1, 1):
        at = lambda e, o: f.at(MID + k * e, o)
        turned_ = lambda *line: list(line) if k > 0 else list(line)[::-1]
        parapet(m, turned_(at(13.0, .12), at(14.4, .12)), 11.5, 12.72, .8)
        parapet(m, turned_(at(9.75, .12), at(10.4, .12)), 11.5, 12.6, .5)
        parapet(m, turned_(at(8.55, 1.3), at(9.5, 1.3)), 11.5, 12.85, .9)
        a, b = sorted((MID + k * 10.4, MID + k * 13.0))
        slab(m, f, CREAM, a, b, 11.5, 11.66, .1, -.16)
        slab(m, f, CREAM, a, b, 12.28, 12.42, .1, -.16)
        for q in (11.5, 12.28):
            quad(m, Side(f.at(b, -.16), f.at(a, -.16)), CREAM, 0, b - a, q, q + .15, 0)
        slab(m, f, ROOF, a, b, 12.42, 12.45, .12, -.18)
        count = 9 if m.full else 0
        for i in range(count):
            s = a + (b - a) * (i + .5) / count
            ring(m, WHITE, f.at(s, -.03), [(.05, 11.66), (.09, 11.84), (.045, 12.1), (.07, 12.28)], 6)


def low_bay(m, low):
    """The bay beyond the block, as high as the wing: a strong corner, one window over another, a block and iron above."""
    f = Side((WALL - .8, BAY_END), (WALL - .8, END))
    return_bay(m, f, 4.1, low, (0, 1.38))
    g = Side((EAST + .28, BAY_END), (WALL - .8, BAY_END))
    return_bay(m, g, 1.5, low, (g.length - .55, g.length))
    line = [(EAST + .28, BAY_END), (WALL - .8, BAY_END), (WALL - .8, END)]
    crown(m, line)
    foot(m, line, low, .5, .05)
    parapet(m, [(WALL - 2.4, BAY_END - .3), (WALL - 1.1, BAY_END - .3), (WALL - 1.1, BAY_END - 1.75)], 9.12, 10.45, .6)
    grille(m, (WALL - 1.0, BAY_END - 1.75), (WALL - 1.0, END + .05))
    tube(m, PIPE, [f.p(1.62, .3, .16), f.p(1.62, 8.05, .16), f.p(1.45, 8.95, .7)])


def front(m, low):
    f = Side((WALL, END), (WALL, SOUTH))
    recessed(m, f, low)
    porch_wall(m, f, low)
    portico(m, f)
    cornice(m, f)
    ends(m, low)
    balustrades(m, f)
    low_bay(m, low)
