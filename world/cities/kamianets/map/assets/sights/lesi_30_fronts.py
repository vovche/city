"""The two street fronts and the corner tower of the shopping centre at Lesi Ukrainky street 30.

Heights from the pavement at the corner; on the front to Soborna street `w` counts metres west of the corner.
"""
import math

import lesi_30_boards as boards
from boys_gymnasium_kit import arc, archivolt, band, quad
from commercial_bank_parts import Side, slab
from furshet_boards import word

CREAM, LIGHT, SHADE, MAUVE = 'plaster_worn__e4d9b6', 'plaster_worn__ece4cf', 'plaster_worn__d9cca2', 'plaster_worn__a89d9c'
STUCCO, LILAC = 'plaster_worn__efeae0', 'plaster_worn__b9b1b3'
GLASS, FRAME, ROOF = 'glass__4a5a5c', 'metal_painted__9fb0aa', 'metal_profiled__6e2c2c'
DARK, BROWN, TAN, FASCIA = 'metal_painted__2f2b2a', 'plaster_worn__8a5a34', 'plaster_worn__a5905a', 'metal_painted__8d4a3a'
SPRING, CROWN, PLINTH, EAVE = 13.15, 14.5, 1.27, 13.1
TOWER, TOP = 6.0, 17.25
WEST = [8.75 + 3.28 * k for k in range(8)]                # middles of the round gables west of the corner
EAST = [10.1 + 3.1 * k for k in range(11)]                # and north of it; seen are the first six


def gable(m, f, s, stucco=STUCCO):
    """A half round gable that stands before the roof."""
    steps = 10 if m.full else 5
    f.shape(m, CREAM, arc(s, SPRING, 1.32, steps), .12, .9 if m.full else 0)
    archivolt(m, f, stucco, s, SPRING, 1.2, 1.44, .22)
    if m.full:
        slab(m, f, stucco, s - 1.75, s - 1.2, SPRING - .16, SPRING + .04, .24)
        slab(m, f, stucco, s + 1.2, s + 1.75, SPRING - .16, SPRING + .04, .24)


def framed(m, f, s0, s1, y0, y1, bars=1, cross=None, o=.05):
    """A window in a thin frame."""
    quad(m, f, GLASS, s0, s1, y0, y1, .02)
    if not m.full:
        return
    for k in range(bars + 2):
        s = s0 + (s1 - s0) * k / (bars + 1)
        slab(m, f, FRAME, s - .045, s + .045, y0, y1, o, .02)
    for y in (y0, y1 - .08, *((cross,) if cross else ())):
        slab(m, f, FRAME, s0, s1, y, y + .08, o, .02)


def slit(m, f, s, mat=GLASS):
    """The narrow round-headed window under a gable."""
    quad(m, f, mat, s - .26, s + .26, 11.15, 12.6, .02)
    f.shape(m, mat, arc(s, 12.6, .26, 6), .02)
    archivolt(m, f, CREAM, s, 12.6, .26, .36, .08)
    slab(m, f, STUCCO, s - .36, s + .36, 11.03, 11.15, .12)


def quoins(m, f, s):
    """The banded half column between two gables."""
    if not m.full:
        return quad(m, f, STUCCO, s - .22, s + .22, 10.1, SPRING - .1, .1)
    for k in range(9):
        y = 10.1 + .33 * k
        slab(m, f, STUCCO, s - .24, s + .24, y, y + .25, .14)


def south(m, long, foot):
    """The front to Soborna street, `long` metres from the corner to its west end; `foot(w)` the ground."""
    f = m.south
    at = lambda w: long - w
    low = foot(long) - .6
    quad(m, f, CREAM, 0, long, PLINTH, EAVE, 0)
    quad(m, f, LILAC, 0, long, low, PLINTH, .06)
    for y in (1.27, .9, .3, -.3, -.9) if m.full else (1.27,):    # dark joints of the plinth
        slab(m, f, 'plaster_worn__6e6668', 0, long, y - .035, y + .035, .1)
    for w in WEST:
        gable(m, f, at(w))
        slit(m, f, at(w))
    for w in (WEST[0] - 1.64, *(w + 1.64 for w in WEST)):
        quoins(m, f, at(w))
    for k in range(4):                                     # four bays: a show window, the board over it, two windows, a lintel
        a, b = at(12.75 + 6.36 * k), at(7.75 + 6.36 * k)
        slab(m, f, MAUVE, a - .1, b + .1, 9.3, 9.62, .1)
        for s0, s1 in ((a + .1, a + 1.95), (b - 2.0, b - .1)):
            framed(m, f, s0, s1, 6.3, 9.28)
        framed(m, f, a + .15, b - .15, 1.78, 5.33, 2, 3.95)
        slab(m, f, STUCCO, a, b, 1.6, 1.76, .16)
        for s in (a - .35, b + .35):
            slab(m, f, CREAM, s - .2, s + .2, PLINTH, 9.3, .12)
    boards.shoes(m, f, at(32.6), at(7.7), 5.63, 8.08, boards.DUSK, True)
    basement(m, f, at, foot)
    west_bay(m, f, at)


def basement(m, f, at, foot):
    """The brown storey under the show windows, a dark porch in its middle."""
    s0, s1 = at(33.1), at(7.75)
    low = foot(33) - .5
    slab(m, f, BROWN, s0, s1, .5, PLINTH + .02, .14)
    quad(m, f, TAN, s0, s1, low, .5, .12)
    slab(m, f, BROWN, s0, s1, -1.1, -.55, .14)
    for w in (10.0, 12.2, 14.4, 26.4, 28.6, 30.8):
        quad(m, f, GLASS, at(w) - .35, at(w) + .35, -.4, .32, .13)
        slab(m, f, TAN, at(w) - .45, at(w) + .45, .32, .42, .2)
    a, b, step = at(24.2), at(16.9), foot(20.5)
    f.block(m, DARK, a, b, 1.2, 1.55, .1, 1.3)
    for s in (a + .12, b - .12):
        f.block(m, DARK, s - .12, s + .12, step - .5, 1.2, .1, 1.25)
        m.solid(f.at(s, .1), f.at(s, 1.2), .15, step - .5, 1.5)
    quad(m, f, DARK, a, b, step - .3, 1.2, .15)
    middle = (a + b) / 2
    slab(m, f, 'metal_painted__7a4a2e', middle - 1.1, middle + 1.1, step + .02, step + 2.15, .2)
    for k in (-.55, .55):
        quad(m, f, GLASS, middle + k - .42, middle + k + .42, step + .35, step + 2.0, .22)
    quad(m, f, boards.RED, middle - 1.9, middle - .1, 1.24, 1.52, 1.32)
    quad(m, f, boards.WHITE, middle + .2, middle + 1.9, 1.24, 1.52, 1.32)


def west_bay(m, f, at):
    """The last bay: a tall mauve panel that steps in twice, a gable, a high narrow window."""
    s0, s1 = at(42.4), at(33.5)
    slab(m, f, MAUVE, s0, s0 + 1.5, PLINTH, EAVE, .1)
    middle = at(36.6)
    slab(m, f, MAUVE, middle - 2.4, middle + 2.4, PLINTH, 5.2, .06)
    slab(m, f, MAUVE, middle - 1.3, middle + 1.3, 5.2, 10.9, .06)
    gable(m, f, middle)
    slit(m, f, middle)
    framed(m, f, middle - .45, middle + .45, 5.6, 9.2, 0, 7.4, .12)
    quoins(m, f, s1)


def east(m, long, foot):
    """The front to Lesi Ukrainky street with the shop windows that stand out of it. guess: everything north of the sixth gable."""
    f = m.east
    quad(m, f, LIGHT, 0, long, PLINTH, EAVE, 0)
    quad(m, f, LILAC, 0, long, -1.6, PLINTH, .06)
    for y in (1.27, .9, .3) if m.full else (1.27,):
        slab(m, f, 'plaster_worn__6e6668', 0, 7.0, y - .035, y + .035, .1)
    for s in EAST:
        gable(m, f, s)
    for k in range(12):
        s = 9.1 + 2.87 * k
        slab(m, f, STUCCO, s, s + 2.6, 8.2, 9.2, .06)
        quad(m, f, 'glass__c9cfcf', s + .08, s + 2.52, 8.28, 9.12, .07)
        slab(m, f, STUCCO, s + 2.68, s + 2.8, 5.3, 9.3, .06)
    boards.shoes(m, f, 6.9, 21.0, 9.8, 12.75, boards.PURPLE)
    boards.red_board(m, f, 21.15, 28.2, 9.8, 12.75)
    boards.household(m, f, 6.85, 12.0, 5.5, 8.05)
    boards.red_board(m, f, 18.6, 23.4, 5.5, 7.6)
    shop(m, f, 7.1, min(long - 5, 38.0), foot)


def shop(m, f, s0, s1, foot):
    """The low glazed part 2 m before the wall under a red-brown fascia; its door in the third bay. guess: the door."""
    out, head = 2.0, 4.65
    g = Side(f.at(s0, out), f.at(s1, out))
    long, count = g.length, 5
    low = -1.2
    door = 2
    for a, b in ((f.at(s0, 0), f.at(s0, out)), (f.at(s1, out), f.at(s1, 0))):
        side = Side(a, b)
        quad(m, side, LILAC, 0, side.length, low, head, 0)
    for k in range(count):
        a, b = long * k / count, long * (k + 1) / count
        sill = 1.78
        if k == door:
            sill = max(foot(s0 + a), foot(s0 + b)) + .12
            g.block(m, 'stone_plinth__8b8884', a + .3, b - .3, low, sill, 0, .9)
            m.deck(.7, g.p(a + .4, sill, .45), g.p(b - .4, sill, .45))
        quad(m, g, STUCCO, a, b, low, sill, 0)
        quad(m, g, GLASS, a, b, sill, head, 0)
        parts = 5
        for n in range(parts + 1) if m.full else ():
            s = a + .35 + (b - a - .7) * n / parts
            slab(m, g, FRAME, s - .04, s + .04, sill, head, .05)
        if m.full:
            slab(m, g, FRAME, a, b, 3.65, 3.75, .05)
        for s in (a, b):
            slab(m, g, STUCCO, max(0, s - .35), min(long, s + .35), low, head, .1)
        if k != door and m.full:                           # pictures of food behind the glass
            for n, mat in enumerate(('metal_painted__c8b48a', 'metal_painted__7f9f5c', 'metal_painted__c98a4a', 'metal_painted__b9a27a')):
                s = a + .5 + (b - a - 1.0) * n / 4
                quad(m, g, mat, s + .12, s + (b - a - 1.0) / 4 - .12, sill + .15, 3.55, .012)
        if k == door:
            for n in (1.4, 2.2, 3.0) if m.full else ():
                slab(m, g, 'metal_painted__e8e8e4', a + n + .5, a + n + .62, sill, 3.65, .08)
    for y in (.45, 1.0) if m.full else ():
        slab(m, g, 'plaster_worn__6e6668', 0, long * door / count, y - .03, y + .03, .04)
    fascia = [(s0 - .25, 0), (s0 - .25, out + .85), (s1 + .25, out + .85), (s1 + .25, 0)]
    ring = [f.at(s, o) for s, o in fascia]
    for a, b in zip(ring, ring[1:]):
        side = Side(a, b)
        quad(m, side, FASCIA, 0, side.length, head, head + .6, 0)
        if m.full:
            slab(m, side, 'metal_painted__b0675a', 0, side.length, head + .2, head + .3, .04)
    m.lid(FASCIA, ring, head + .6)
    m.lid('plaster_worn__d8d2c6', ring, head, (0, -1, 0))
    m.solid(f.at(s0, out - .35), f.at(s1, out - .35), .35, low, head + .6)
    for s in (s0 + .3, s1 - .3):
        m.solid(f.at(s, 0), f.at(s, out), .3, low, head + .6)


def tower(m):
    """The square corner tower: boards round the corner, a niche with a round window, the word, a roof of two parts."""
    ring = [(0, 0), (TOWER, 0), (TOWER, -TOWER), (0, -TOWER)]
    sides = [Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    for f in sides:
        quad(m, f, LIGHT if f is sides[0] else CREAM, 0, TOWER, EAVE - .5, TOP - .5, .04)
        niche(m, f)
    band(m, STUCCO, ring, [(.04, 16.35), (.14, 16.45), (.14, 16.7), (.38, 17.0), (.42, TOP), (-.3, TOP + .06)])
    roof(m)
    corner(m, sides[3], True)
    corner(m, sides[0], False)


def niche(m, f):
    """White blocks at the corners, a mauve field with an arched window between them."""
    c = TOWER / 2 + .1
    quad(m, f, MAUVE, c - 1.35, c + 1.35, 12.9, 16.0, .06)
    archivolt(m, f, STUCCO, c, 14.05, 1.12, 1.24, .12)
    f.shape(m, GLASS, [(c - .55, 12.95), (c + .55, 12.95), *arc(c, 13.25, .55, 8)], .08)
    archivolt(m, f, CREAM, c, 13.25, .55, .68, .14)
    for s0, s1 in ((-.12, c - 1.05), (c + 1.05, TOWER + .12)):
        slab(m, f, STUCCO, s0, s1, 14.1, 14.72, .2)
        slab(m, f, STUCCO, s0 + .1, s1 - .25, 13.2, 13.95, .12)
    if m.full:
        for k in range(5):                                 # dentils under the cornice
            slab(m, f, SHADE, .25 + 1.2 * k, 1.05 + 1.2 * k, 16.22, 16.36, .1)


def roof(m):
    """A flared lower part, a lip, a hipped top with a short ridge along Lesi Ukrainky street."""
    c = TOWER / 2
    square = lambda r: [(c - r, -c - r), (c - r, -c + r), (c + r, -c + r), (c + r, -c - r)]
    rows = [(c + .1, TOP + .05), (c - 1.1, TOP + .4), (c - 1.5, TOP + .95), (c - 1.55, TOP + 1.75)]
    for (r0, y0), (r1, y1) in zip(rows, rows[1:]):
        rise(m, ROOF, square(r0), square(r1), y0, y1)
    rise(m, STUCCO, square(c - 1.25), square(c - 1.2), TOP + 1.75, TOP + 1.95)
    m.lid(STUCCO, square(c - 1.25), TOP + 1.75, (0, -1, 0))
    low, y0, y1 = square(c - 1.2), TOP + 1.95, TOP + 4.3
    ridge = [(c - .55, -c), (c + .55, -c)]
    a, b, d, e = low
    for face in ([a, b, ridge[0]], [b, d, ridge[1], ridge[0]], [d, e, ridge[1]], [e, a, ridge[0], ridge[1]]):
        pts = [(x, y1 if (x, z) in ridge else y0, z) for x, z in face]
        mid = [sum(p[i] for p in pts) / len(pts) for i in (0, 2)]
        m.face(ROOF, pts, (mid[0] - c, 1.2, mid[1] + c))
    for x, z in ridge if m.full else ():
        m.beam(DARK, (x, y1 - .05, z), (x, y1 + 1.0, z), .04)


def rise(m, mat, low, high, y0, y1):
    """The four sloping sides between two squares."""
    for i in range(4):
        j = (i + 1) % 4
        pts = [(low[i][0], y0, low[i][1]), (low[j][0], y0, low[j][1]), (high[j][0], y1, high[j][1]), (high[i][0], y1, high[i][1])]
        n = ((low[i][0] + low[j][0]) / 2 - TOWER / 2, .4, (low[i][1] + low[j][1]) / 2 + TOWER / 2)
        m.face(mat, pts, n)


def corner(m, f, to_south):
    """The boards and the tall windows of the tower, below its cornice."""
    if to_south:
        boards.technics_south(m, f, .0, TOWER, 5.8, 12.88)
        a, b = TOWER - 3.25, TOWER - 1.75
        slab(m, f, MAUVE, a - 1.15, b + .7, 1.35, 5.5, .06)
    else:
        boards.technics_east(m, f, .0, TOWER, 5.8, 12.88)
        word(m, f, 1.15, 15.32, .3, .41)
        f.shape(m, boards.WHITE, [(.25, 15.75), (.85, 15.75), (.55, 16.3)], .25)
        a, b = 2.6, 3.95
        slab(m, f, MAUVE, a - .6, b + .7, 1.35, 5.5, .06)
    framed(m, f, a, b, 1.75, 5.05, 1, 3.9, .12)
    quad(m, f, GLASS, a, b, 1.75, 5.05, .08)
    if to_south:
        return
    boards.pharmacy(m, _forward(f, .1), (a + .1, b - .1, 1.85, 4.95), (.25, .75))


def _forward(f, o):
    """The same wall `o` metres further out."""
    return Side(f.at(0, o), f.at(f.length, o))
