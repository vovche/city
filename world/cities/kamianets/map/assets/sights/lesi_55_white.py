"""The white house at Lesi Ukrainky street 63, OpenStreetMap way 347994051, at the corner of Sitsynskoho street.

Photograph a-lesi-63/00 (2015) shows the street front; a camera fitted to it repeats every opening within two pixels. One
storey on a black foot: a bay with a gable, pilasters and a red double door at the northern (left) end, then windows every
2.59 m under gables and flat hoods in turn, pairs of small consoles below, dentils, posts with sheet-metal caps and a light
iron lattice on the eaves, a low red roof.
guess: the sixth window (firs hide the right end), the other sides (plain windows in the same rhythm, one with the dentils),
the colours, which were read through the shade of a cloudy day.
Left out: the signs, the house number, wires. Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from lesi_55_parts import Wall, dentils, disc, doorway, ears, gable, hipped, plane, sash
from sight_kit import flight, shade, walls

WAY = 347994051
Y, FOOT, EAVES = 88.95, -2.7, 5.2                          # the top of the black foot
WHITE, DIM, BLACK = 'plaster_worn__e9ebea', 'plaster_worn__d3d6d5', 'plaster_worn__2b2b2c'
RED, DOOR, CAP = 'wood_planks__7e2f2b', 'wood_planks__741f1f', 'roof_tin__8f979c'
ROOF, RUST, IRON = 'roof_tin__9a5a55', 'roof_tin__8a5146', 'metal_painted__5b2f2c'
OUT, BAY, STEP = .12, 4.05, 2.589
MIDDLES = [5.48 + STEP * k for k in range(6)]
CORNICE = [(0, 4.66), (.12, 4.68), (.14, 4.78), (.3, 4.86), (.42, 4.9), (.46, 5.0), (0, 5.02)]
STRING = [(0, 4.02), (.04, 4.04), (.07, 4.1), (.07, 4.14), (0, 4.17)]
SILL = [(0, .58), (.05, .6), (.08, .66), (.08, .72), (0, .74)]


def window(m, f, c, kind):
    """A red window between strips with brackets; kind: 'gable', 'flat' or 'plain'."""
    s0, s1 = c - .61, c + .61
    for a, b in ((s0 - .2, s0), (s1, s1 + .2)):
        f.block(m, WHITE, a, b, .74, 3.27, -.02, .07)
        if m.full:
            f.block(m, WHITE, a - .02, b + .02, 3.0, 3.27, -.02, .11)
            f.block(m, WHITE, a - .015, b + .015, 2.52, 2.56, -.02, .095)
            f.block(m, WHITE, a - .015, b + .015, 2.6, 2.64, -.02, .095)
            middle = (a + b) / 2                            # a little pyramid on the bracket
            tips = [(a + .02, 3.05), (b - .02, 3.05), (b - .02, 3.23), (a + .02, 3.23)]
            for p, q in zip(tips, tips[1:] + tips[:1]):
                m.face(WHITE, [f.p(*p, .11), f.p(*q, .11), f.p(middle, 3.14, .17)], f.f.out)
    f.block(m, WHITE, s0, s1, 2.97, 3.27, -.02, .045)
    a, b = s0 - .33, s1 + .33
    if kind != 'plain':
        f.moulding(m, WHITE, [(0, 3.25), (.11, 3.27), (.13, 3.33), (.2, 3.36), (.21, 3.42), (0, 3.43)], a, b)
    if kind == 'gable':
        f.shape(m, WHITE, [(a + .1, 3.4), (b - .1, 3.4), (c, 3.78)], .08, .1)
        if m.full:
            f.shape(m, DIM, [(a + .4, 3.45), (b - .4, 3.45), (c, 3.66)], .09, .02)
        gable(m, f, WHITE, a, b, 3.42, 3.85, .16, .1, RUST, -.02, .03)
    elif kind == 'flat':
        f.block(m, RUST, a - .03, b + .03, 3.43, 3.455, -.02, .25)
        f.block(m, WHITE, a + .15, b - .15, 3.45, 3.68, -.02, .035)
    f.block(m, RED, s0 - .02, s1 + .02, .87, .937, -.06, .13)
    for s in (s0 - .1, s1 + .1) if m.full else ():          # consoles under the sill moulding
        f.block(m, WHITE, s - .11, s + .11, .5, .58, -.02, .14)
        f.block(m, WHITE, s - .09, s + .09, .36, .5, -.02, .1)
        f.block(m, WHITE, s - .1, s + .1, .23, .36, -.02, .12)
    return sash(m, f, s0, s1, .93, 2.97, 2.38, 0, RED, .2, 'plain__cfccc4')


def courses(m, f, s0, s1):
    """Shallow rustic courses between the windows."""
    if not m.full or s1 - s0 < .15:
        return
    edges = (.76, 1.15, 1.47, 1.79, 2.11, 2.4, 2.7, 3.01, 3.33, 3.66)
    for a, b in zip(edges, edges[1:]):
        f.block(m, WHITE, s0, s1, a + .012, b - .012, -.02, .022)


def black_foot(m, f, s0, s1, o=.0):
    f.block(m, BLACK, s0, s1, FOOT, -.01, -.2, o + .03)


def pilaster(m, f, s0, s1):
    f.block(m, WHITE, s0, s1, .6, 3.34, -.02, OUT + .08)
    for grow, u, v, o in ((.03, 3.32, 3.42, .1), (.0, 3.42, 3.56, .09), (.05, 3.56, 3.64, .13), (.08, 3.64, 3.75, .16)):
        f.block(m, WHITE, s0 - grow, s1 + grow, u, v, -.02, OUT + o)
    f.block(m, WHITE, s0 - .06, s1 + .05, .66, 1.62, -.02, OUT + .13)
    f.block(m, WHITE, s0 - .1, s1 + .1, .0, .3, -.02, OUT + .2)
    f.block(m, WHITE, s0 - .05, s1 + .05, .3, .64, -.02, OUT + .16)


def surround(m, f):
    """A broad moulded frame with ears round the door, a scrolled keystone in the middle."""
    s0, s1 = 1.33, 2.85
    for a, b, sign in ((1.05, s0, -1), (s1, 3.13, 1)):
        f.block(m, WHITE, a, b, 0, 3.05, -.02, OUT + .05)
        f.block(m, WHITE, a - (.06 if sign < 0 else 0), b + (.06 if sign > 0 else 0), 2.7, 3.4, -.02, OUT + .06)
        if m.full:
            edge = a if sign < 0 else b
            f.block(m, WHITE, *sorted((edge, edge - sign * .07)), .25, 2.7, -.02, OUT + .09)
            f.block(m, WHITE, a - .02, b + .02, 0, .25, -.02, OUT + .1)
    f.block(m, WHITE, 1.05, 3.13, 3.05, 3.4, -.02, OUT + .055)
    f.block(m, WHITE, .97, 3.21, 3.4, 3.47, -.02, OUT + .11)
    f.shape(m, WHITE, [(1.95, 3.0), (2.23, 3.0), (2.32, 3.7), (1.86, 3.7)], OUT + .17, .19)
    if m.full:
        f.block(m, WHITE, 1.84, 2.34, 3.6, 3.7, -.02, OUT + .21)
        f.block(m, DIM, 2.0, 2.18, 3.08, 3.52, OUT, OUT + .19)


def door(m, f):
    """Red leaves with a small gable on the upper panels, tall and low panels, a board over them (photograph 00)."""
    s0, s1, low, back = 1.33, 2.85, -.7, -.2
    c = (s0 + s1) / 2
    if not m.full:
        f.block(m, DOOR, s0, s1, low, 3.02, -.05, OUT + .02)
        return
    for s, sign in ((s0, 1), (s1, -1)):
        m.face(BLACK, [f.p(s, low, back - .02), f.p(s, low, OUT + .06), f.p(s, 0, OUT + .06), f.p(s, 0, back - .02)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    part = lambda a, b, u, v, o, mat=DOOR: f.block(m, mat, a, b, u, v, back - .02, back + o)
    lit, deep = shade(DOOR, 1.18), shade(DOOR, .7)
    part(s0, s1, low, 3.03, .0, deep)
    for a, b in ((s0, s0 + .07), (s1 - .07, s1), (c - .035, c + .035)):
        part(a, b, low, 2.24, .08, lit if a > s0 and b < s1 else DOOR)
    part(s0, s1, 2.24, 2.34, .12, lit)
    part(s0, s1, 2.34, 3.03, .05)
    part(s0 + .1, s1 - .1, 2.44, 2.94, .065, deep)
    part(s0 + .15, s1 - .15, 2.49, 2.89, .085)
    for a, b in ((s0 + .07, c - .035), (c + .035, s1 - .07)):
        part(a, b, low, 2.24, .03)
        middle = (a + b) / 2
        for u, v in ((1.68, 2.16), (.3, 1.46), (-.02, .2), (-.6, -.12)):
            part(a + .05, b - .05, u, v, .05, lit)
            part(a + .08, b - .08, u + .03, v - .03, .055, deep)
            part(a + .13, b - .13, u + .08, v - .08, .08)
        for y in (.25, 1.57, -.07):
            part(a, b, y - .04, y + .04, .085, lit)
        f.shape(m, lit, [(a + .1, 1.9), (b - .1, 1.9), (b - .1, 1.95), (middle, 2.1), (a + .1, 1.95)], back + .1, .05)


def bay(m, f):
    """The bay of the door: entablature with dentils, a gable with dentils along its slopes, an attic behind."""
    doorway(m, f, WHITE, WHITE, (0, BAY), (1.33, 2.85, 3.05), 4.7, OUT, .34)
    ears(m, f, WHITE, 0, BAY, 0, 4.7, OUT)
    pilaster(m, f, .36, .84)
    pilaster(m, f, 3.36, 3.84)
    surround(m, f)
    door(m, f)
    f.block(m, WHITE, .02, BAY - .02, 3.75, 3.9, -.02, OUT + .06)
    f.moulding(m, WHITE, STRING, 0, BAY, (1, 0), OUT)
    f.moulding(m, WHITE, SILL, 0, .3, (1, 0), OUT)
    dentils(m, f, WHITE, .02, BAY, 4.38, 4.56, OUT, .2, .1)
    f.moulding(m, WHITE, [(0, 4.55), (.13, 4.56), (.3, 4.58), (.41, 4.61), (.44, 4.74), (0, 4.76)], 0, BAY + .1, (0, 0), OUT)
    a, b, c = -.38, BAY + .36, BAY / 2
    f.shape(m, WHITE, [(a + .2, 4.7), (b - .2, 4.7), (c, 5.66)], OUT + .15, .6)
    if m.full:
        f.shape(m, WHITE, [(a + 1.1, 4.8), (b - 1.1, 4.8), (c, 5.2)], OUT + .18, .05)
        for k in range(1, 9):
            for sign in (-1, 1):
                s, y = c + sign * .21 * (k - .5), 5.42 - .087 * (k - .5)
                f.block(m, WHITE, s - .055, s + .055, y - .15, y, OUT + .1, OUT + .24)
    gable(m, f, WHITE, a, b, 4.76, 5.76, OUT + .4, .2, shade(CAP, .75), -.12)
    f.block(m, WHITE, .14, 4.68, 4.8, 5.92, -.75, -.22)
    for s0, s1 in ((.12, .6), (4.1, 4.7)):          # the ends of the attic stand forward
        f.block(m, WHITE, s0, s1, 4.8, 5.92, -.78, -.15)
    f.block(m, CAP, .04, 4.8, 5.92, 6.11, -.88, -.07)
    if m.full:
        f.block(m, DIM, .8, 3.9, 5.2, 5.75, -.3, -.2)


def dies(m, f, places):
    """Posts with sunk panels under sheet-metal caps on the eaves, an iron lattice with rosettes between them."""
    for s in places:
        f.block(m, WHITE, s - .46, s + .46, 4.95, 5.72, -.72, -.1)
        f.block(m, WHITE, s - .5, s + .5, 5.62, 5.72, -.76, -.06)
        if m.full:
            f.block(m, DIM, s - .3, s + .3, 5.25, 5.55, -.2, -.085)
        low = [f.p(s + u * .62, 5.72, -.41 + v * .5) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        top = [f.p(s + u * .46, 5.9, -.41 + v * .33) for u, v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        middle = f.p(s, 5.7, -.41)
        for i in range(4):
            j = (i + 1) % 4
            m.face(CAP, [low[i], low[j], top[j], top[i]], ((low[i][0] + low[j][0]) / 2 - middle[0], .3,
                                                          (low[i][2] + low[j][2]) / 2 - middle[2]))
        m.face(CAP, top, (0, 1, 0))
        m.face(shade(CAP, .7), low, (0, -1, 0))
    if not m.full:
        return
    for a, b in zip([BAY - .4, *places], places):
        a, b, o = a + .47, b - .47, -.35
        for y in (5.24, 5.78):
            f.tube(m, IRON, [(a, y, o), (b, y, o)], .025)
        count = max(1, round((b - a) / .38))
        for k in range(count):
            u, v = (a + (b - a) * q / count for q in (k, k + 1))
            f.tube(m, IRON, [(u, 5.05, o), (u, 5.8, o)], .022)
            f.tube(m, IRON, [(u, 5.24, o), (v, 5.78, o)], .016)
            f.tube(m, IRON, [(u, 5.78, o), (v, 5.24, o)], .016)
            disc(m, f, IRON, (u + v) / 2, 5.51, .06, o + .02, .04, 6)


def dressed(m, f, s0, s1, mitre, tooth=True):
    f.moulding(m, WHITE, CORNICE, s0, s1, mitre)
    f.moulding(m, WHITE, STRING, s0, s1, mitre)
    f.moulding(m, WHITE, SILL, s0, s1, mitre)
    if tooth:
        dentils(m, f, WHITE, s0 + .02, s1 - .02, 4.48, 4.65, 0, .21, .1)


def front(m, f):
    kinds = ['gable', 'flat'] * 3
    end = f.length
    plane(m, f, WHITE, BAY, end, 0, 4.7, 0, [window(m, f, c, k) for c, k in zip(MIDDLES, kinds)])
    edges = [BAY + .02, *(q for c in MIDDLES for q in (c - .83, c + .83)), end - .02]
    for a, b in zip(edges[::2], edges[1::2]):
        courses(m, f, a, b)
    dressed(m, f, BAY, end, (0, 1))
    bay(m, f)
    dies(m, f, [(a + b) / 2 for a, b in zip(MIDDLES, MIDDLES[1:])] + [end - .55])
    black_foot(m, f, -.03, 1.33, OUT)
    black_foot(m, f, 2.85, BAY, OUT)
    black_foot(m, f, BAY, end + .03)
    f.block(m, BLACK, 1.33, 2.85, FOOT, -.71, -.3, .0)


def side(m, f, kind, tooth=False, mitre=(1, 1)):
    """guess: windows in the rhythm of the front, plainer."""
    count = max(1, int((f.length - 1.2) / STEP))
    first = (f.length - STEP * (count - 1)) / 2
    plane(m, f, WHITE, 0, f.length, 0, 4.7, 0, [window(m, f, first + STEP * k, kind) for k in range(count)])
    dressed(m, f, 0, f.length, mitre, tooth)
    black_foot(m, f, 0, f.length)


def build(m, grade):
    ring = walls(WAY)
    k = next(i for i, p in enumerate(ring) if math.dist(p, (671.05, 560.37)) < .5)
    nw, sw, s1, inner, se, ne = ring[k:] + ring[:k]
    corners = (nw, sw, s1, inner, se, ne, nw)
    west, south, notch, yard, east, north = (Wall(a, b, Y) for a, b in zip(corners, corners[1:]))
    front(m, west)
    side(m, north, 'flat', True)
    side(m, south, 'plain')
    side(m, notch, 'plain', mitre=(1, -1))
    side(m, yard, 'plain', mitre=(-1, 1))
    side(m, east, 'plain')
    corner = north.at(north.length - math.dist(sw, s1))     # the main body, then the wing along the side street
    over, pitch = .5, .335
    hipped(m, ROOF, [nw, sw, s1, corner], Y + EAVES, over, pitch, west, ((BAY + .34, 99),))
    wing = [north.at(north.length - 6), ne, se, yard.at(-6.4)]
    hipped(m, ROOF, wing, Y + EAVES - .03, over, pitch, west, ())
    foot = grade(*west.at(2.09, 1.4)) + .02
    flight(m, 'stone_plinth__a9a69c', west.at(2.09, 1.35), west.at(2.09, .1), .95, foot, Y - .7, grade=grade)
    for f in (west, south, notch, yard, east, north):
        f.solid(m, 0, f.length, FOOT, 6)
