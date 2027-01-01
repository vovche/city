"""Two mansions of Lesi Ukrainky street: number 55 (OpenStreetMap way 262477048) and number 63 (way 347994051, lesi_55_white).

Number 55. Photographs a-lesi-55/00, 01, 02 (2015), 04 (2016) and 03 (2017) show the same walls. Cameras were fitted to 00, 02
and 04 together, openings come out within a few pixels: a street front of 15.8 m, the bay with its window at the northern
end, three windows, the bay of the door at the southern end. The scale is set by the ordinary size of doors and windows and
by the height of the eyes over the pavement. The mapped outline is 29.2 m long there, nearly twice the front of the
photographs, so the house stands on the southern part of the mapped front line, up to the mapped southern corner, where
the front ends 11 m before the crossing; the rest of the outline is its yard behind the grey sheet-iron gate of 00 and 03.
In 2017 the door was behind a rolled shutter; the carved leaves of 2015 are built.
guess: the place of the house on the mapped line, the depth of 11.2 m (eaves in 00), the south and the yard side, the trim over
the door behind the canopy, the medallion's relief, the fences of the yard; the low building with
a grey roof behind the gate shows only its corner in 00 and 03.
Left out: signs, the street plate, wires, barbed wire. Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_55_carving import garland
from lesi_55_parts import (LEDGE, RED, ROUGH, STONE, TIN, WHITE, Wall, cellar, crazy, disc, doorway, ears, gable, gutter,
                           leaf, pipe, plane, sash)
from lesi_55_top import EAVE_LINES, OVER, attics, roof
from lesi_55_white import WAY as WAY_63, build as build_63
from lesi_55_yard import door, yard
from sight_kit import Sight, keep_clear, shade, walls

WAY = 262477048
Y, FOOT = 81.82, -2.6                                       # the top of the stone foot; how deep the walls go
WIDE, DEEP = 15.76, 11.2
OUT = .12                                                   # how far the bays stand forward
CORNICE = [(0, 4.48), (.06, 4.5), (.08, 4.56), (.2, 4.6), (.3, 4.66), (.42, 4.7), (.44, 4.75), (0, 4.76)]
BASE = [(0, 4.48), (.06, 4.5), (.08, 4.55), (.28, 4.57), (.41, 4.6), (.44, 4.74), (0, 4.76)]       # under the gables
STRING = [(0, 3.94), (.04, 3.95), (.05, 4.02), (.08, 4.05), (.08, 4.08), (0, 4.1)]
BELT = [(0, 4.03), (.03, 4.04), (.07, 4.08), (.07, 4.12), (.04, 4.16), (0, 4.17)]
MIDDLES = (5.33, 8.16, 10.87)
CELLARS = ((1.66, 2.88, -1.13, -.47), (4.83, 6.0, -1.1, -.45), (7.6, 8.74, -1.0, -.43), (10.46, 11.64, -.93, -.42))


def pilaster(m, f, s0, s1):
    """White rustic blocks with sunk joints on a red base."""
    f.block(m, shade(WHITE, .8) if m.full else WHITE, s0 + .012, s1 - .012, .33, 3.92, -.02, OUT + (.05 if m.full else .08))
    if m.full:
        step = 3.57 / 13
        for k in range(13):
            f.block(m, WHITE, s0, s1, .33 + step * k + (.016 if k else 0), .33 + step * (k + 1), -.02, OUT + .08)
    f.block(m, WHITE, s0 - .02, s1 + .02, 3.9, 4.04, -.02, OUT + .11)
    f.block(m, RED, s0 - .05, s1 + .05, 0, .33, -.02, OUT + .12)
    f.block(m, RED, s0 - .01, s1 + .01, 4.17, 4.5, -.02, OUT + .08)


def pediment(m, f, s0, s1):
    """The gable over a bay: a white base, a red triangle and a carved one inside it."""
    c, o, base = (s0 + s1) / 2, OUT + .4, 4.76
    near = OUT + .27                                        # the triangle stands far out, over the edge of the cornice
    f.moulding(m, WHITE, BASE, s0, s1, (0, 0), OUT)
    f.shape(m, WHITE, [(s0 + .1, base - .02), (s1 - .1, base - .02), (c, 5.28)], near, .7)
    if m.full:
        f.shape(m, RED, [(s0 + .5, base + .04), (s1 - .5, base + .04), (c, 5.17)], near + .012, .03)
        f.shape(m, WHITE, [(s0 + .85, base + .04), (s1 - .85, base + .04), (c, 5.06)], near + .025, .03)
        for k in range(-5, 6):                              # a comb along the slopes, a rosette, leaves
            s, y = c + k * .17, 5.01 - abs(k) * .035
            f.block(m, shade(WHITE, .92), s - .035, s + .035, y - .05, y, near + .02, near + .045)
            leaf(m, f, shade(WHITE, .9), s, 4.84 + .02 * (k % 2), 40 if k % 2 else -40, .13, .05, near + .025, .03)
        disc(m, f, WHITE, c, 4.89, .06, near + .06, .04)
    gable(m, f, WHITE, s0 - .02, s1 + .02, base, 5.29, o, .13, TIN, -.12)


def bay(m, f, s0, s1, left, right, window=None, opening=None):
    """A bay forward of the front: a red wall between two pilasters, a carved panel over it, a gable on top."""
    if opening:
        doorway(m, f, RED, WHITE, (s0, s1), opening, 4.6, OUT, .42)
    else:
        plane(m, f, RED, s0, s1, 0, 4.6, OUT, [window], WHITE)
    ears(m, f, RED, s0, s1, 0, 4.6, OUT)
    f.block(m, WHITE, s0 - .02, s1 + .02, 3.9, 4.035, -.02, OUT + .04)
    f.moulding(m, WHITE, BELT, s0 - .02, s1 + .02, (0, 0), OUT + .08)
    f.block(m, RED, s0 - .015, left[0], 0, .3, -.02, OUT + .05)
    f.block(m, RED, right[1], s1 + .015, 0, .3, -.02, OUT + .05)
    for a, b in (left, right):
        pilaster(m, f, a, b)
    garland(m, f, left[1] + .04, right[0] - .04, 4.17, 4.5, OUT + .06)
    pediment(m, f, s0 - .02, s1 + .02)
    c = (left[1] + right[0]) / 2                            # the keystone hangs from the white course over the opening
    f.shape(m, WHITE, [(c - .15, 3.3), (c + .15, 3.3), (c + .28, 3.89), (c - .28, 3.89)], OUT + .05, .06)


def foot(m, f, s0, s1, o, holes=()):
    """The high foot of broken slabs with dark raised joints, a pale ledge on it."""
    plane(m, f, STONE, s0, s1, FOOT, -.02, o, [cellar(m, f, *h, o) for h in holes])
    ears(m, f, STONE, s0, s1, FOOT, -.02, o)
    crazy(m, f, s0, s1, -1.7, -.03, o, holes)
    f.block(m, LEDGE, s0 - .02, s1 + .02, -.035, .018, -.02, o + .06)
    for a, b, y, _ in holes if m.full else ():
        f.block(m, LEDGE, a - .04, b + .04, y - .05, y + .007, o - .05, o + .04)


def trimmed(m, f, c):
    """A window of the middle: a broad white surround with a cornice, ears at the sill, a small red panel below."""
    s0, s1, a, b = c - .6, c + .6, c - 1.06, c + 1.0
    for u, v in ((a, s0), (s1, b)):
        f.block(m, WHITE, u, v, .26, 3.56, -.02, .06)
        f.block(m, WHITE, u - .035, v + .035 if v == b else v, .85, 1.2, -.02, .085)
    f.block(m, WHITE, s0 - .005, s1 + .005, 3.2, 3.56, -.02, .058)
    f.moulding(m, WHITE, [(.04, 3.54), (.08, 3.56), (.09, 3.64), (.15, 3.7), (.15, 3.76), (0, 3.79)], a - .03, b + .03)
    f.block(m, WHITE, s0, s1, .85, .99, -.02, .05)
    f.block(m, TIN, s0 - .03, s1 + .03, .99, 1.015, -.05, .15)
    if m.full:
        f.block(m, RED, s0 + .14, s1 - .14, .36, .74, -.02, .02)
    f.block(m, WHITE, s0 + .27, s1 - .27, .4, .66, -.02, .055)
    return sash(m, f, s0, s1, 1.01, 3.2, 2.42)


def front(m, f):
    end = f.length
    plane(m, f, RED, 4.05, 12.1, 0, 4.6, 0, [trimmed(m, f, c) for c in MIDDLES], WHITE)
    for a, b in ((0, .39), (15.6, end)):
        plane(m, f, RED, a, b, 0, 4.6)
    f.moulding(m, WHITE, CORNICE, 0, end, (1, 1))
    f.moulding(m, WHITE, STRING, 4.05, 12.1)
    f.moulding(m, WHITE, BELT, 0, .4, (1, 0))
    f.moulding(m, WHITE, BELT, 15.6, end, (0, 1))
    for a, b in ((0, .4), (4.05, 12.1), (15.6, end)):
        f.block(m, RED, a + .005, b - .005, .0, .24, -.02, .04)
    window = sash(m, f, 1.57, 2.84, 1.05, 3.28, 2.45, OUT)
    bay(m, f, .39, 4.05, (.715, 1.3), (3.1, 3.65), window)
    f.block(m, RED, 1.44, 2.97, .3, 1.0, OUT - .02, OUT + .035)
    f.block(m, WHITE, 1.92, 2.6, .38, .63, OUT, OUT + .05)
    f.block(m, TIN, 1.5, 2.95, 1.02, 1.058, OUT - .05, OUT + .17)
    bay(m, f, 12.1, 15.6, (12.41, 12.96), (14.76, 15.32), opening=(13.0, 14.72, 3.0))
    door(m, f)
    foot(m, f, 0, .39, .06)
    foot(m, f, .39, 4.05, OUT + .1, CELLARS[:1])
    foot(m, f, 4.05, 12.1, .06, CELLARS[1:])
    foot(m, f, 12.1, 13.0, OUT + .1)
    foot(m, f, 14.72, 15.6, OUT + .1)
    foot(m, f, 15.6, end, .06)
    plane(m, f, STONE, 13.0, 14.72, FOOT, -.88, .02)


def side(m, f, places, corners=(1, 1)):
    """A side without ornament: rough red plaster between white corners, a white cornice, sunk windows."""
    plane(m, f, ROUGH, 0, f.length, 0, 4.6, 0, [sash(m, f, c - .55, c + .55, 1.2, 3.2, 2.45) for c in places], WHITE)
    f.moulding(m, WHITE, CORNICE, 0, f.length, (1, 1))
    f.moulding(m, WHITE, BELT, 0, f.length, (1, 1))
    f.block(m, WHITE, .02, f.length - .02, 4.15, 4.5, -.02, .02)
    for a, b, wanted in ((0, .45, corners[0]), (f.length - .45, f.length, corners[1])):
        if wanted:
            f.block(m, WHITE, a + .01, b - .01, .02, 4.04, -.02, .025)
    foot(m, f, 0, f.length, .06)


def build(m, grade):
    ring = walls(WAY)
    a, b = next((p, q) for p, q in zip(ring, ring[1:] + ring[:1]) if p[0] < 690 and q[0] < 690)
    line = Wall(a, b, Y)
    n, s = line.at(line.length - WIDE), b
    ne, se = line.at(line.length - WIDE, -DEEP), line.at(line.length, -DEEP)
    street, south, east, north = (Wall(p, q, Y) for p, q in ((n, s), (s, se), (se, ne), (ne, n)))
    front(m, street)
    keep_clear(m, grade, [street.at(s, o) for s, o in ((0, .5), (18, .5), (18, 9), (0, 9))])
    side(m, north, (1.9,))
    side(m, south, (3.2, 6.0, 8.8))
    side(m, east, (2.2, 5.1, 8.0, 10.9, 13.6))
    roof(m, (street, south, east, north), [n, s, se, ne])
    attics(m, street)
    for at, o in ((.08, .02), (4.16, .06), (12.02, .06), (15.69, .02)):
        pipe(m, street, at, 4.72, grade(*street.at(at, .3)) - Y, o)
    pipe(m, north, .12, 4.72, grade(*north.at(.12, .3)) - Y, .06)
    gutter(m, street, EAVE_LINES[1][0] + .03, EAVE_LINES[1][1] - .03, 4.79, OVER + .07)
    gutter(m, north, -OVER + .02, north.length + OVER + .06, 4.79, OVER + .07)
    for f in (street, south, east, north):
        f.solid(m, 0, f.length, FOOT, 6)
    yard(m, line, street, grade)


SIGHTS = {'lesi-55': Sight('Особняк на вулиці Лесі Українки, 55', WAY, build, replaces=(WAY,), reach=30),
          'lesi-63': Sight('Будинок на вулиці Лесі Українки, 63', WAY_63, build_63, replaces=(WAY_63,), reach=30)}
