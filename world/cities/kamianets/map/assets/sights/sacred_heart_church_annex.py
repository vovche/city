"""The low vestry along the south side with its porch: photograph 06, one storey, 20 m long, on the outline of the map.

From the west: window, saint, porch with a round opening and a bell, narrow window, saint, barred window, barred door.
"""
import math

from nevsky_parts import bar
from sacred_heart_church_letters import notice
from sacred_heart_church_parts import (BROWN, DOOR, GLASS, GUTTER, IRON, SHEET, SOFFIT, STEEL, WHITE, YELLOW, Flank,
                                       Peak, Y, at,
                                       band, pilaster, pipe, sash)
from sight_kit import Frame, Hole, ball, cross, lathe, statue

EAST, WEST, FACE = 10.65, 30.65, 10.15                           # along the axis; from the axis to its wall
PORCH, HALF, OUT, DEEP = 21.1, 2.3, .8, 1.25                     # porch: middle, half width, before the wall, depth
TRANSEPT = 26.42                                                 # its west side
TIN, STONES, PALE, BASE = 'roof_seam__3f424a', 'stone_rubble__b3aca0', 'stone_plinth__dcd8cd', 'stone_plinth__b9b3a6'
TOP = 2.5


def annex(m, grade, low):
    side = Flank(1)
    f = side.wall(EAST, WEST, FACE)
    ground = lambda u: grade(*at(u, FACE + .3))
    s = lambda u: side.s(f, u)
    h = f.length / 2
    m_door = ground(12.2) + .06
    glazed = ((27.7, .62, .55, 1.65), (18.35, .5, .5, 1.6), (15.4, 1.0, .5, 1.6))
    holes = [Hole(s(u), Y + y0, w, y1 - y0, back=GLASS, deep=.22) for u, w, y0, y1 in glazed]
    holes += [Hole(s(12.2), m_door, .82, Y + 1.98 - m_door, back=IRON, deep=.3)]
    holes += [Hole(s(u), Y + .1, .85, 2.1, back=WHITE, deep=.22) for u in (25.05, 17.25)]
    gate = (s(PORCH) - HALF, s(PORCH) + HALF)
    f.wall(m, WHITE, -h, gate[0], Y - .5, Y + TOP, 0, [shift(q, -h, gate[0]) for q in holes if q.s < gate[0]])
    f.wall(m, WHITE, gate[1], h, Y - .5, Y + TOP, 0, [shift(q, gate[1], h) for q in holes if q.s > gate[1]])
    f.wall(m, STONES, -h, h, low, Y - .5)
    for hole in holes[:3]:
        glazing(m, f, hole, hole is holes[2])
    lattice(m, f, holes[3])
    for u in (30.2, 26.1, 24.1, 17.9, 16.55, 14.1, 11.35):
        pilaster(m, f, s(u), .5 if u != 11.35 else .8, Y - .3, Y + TOP - .2, .08, False)
    for a, b in ((-h, gate[0]), (gate[1], h)):
        f.block(m, YELLOW, a, b, Y + TOP - .22, Y + TOP - .02, -.05, .1)
        if m.full:
            f.block(m, STONES, a, b, Y - 1.0, Y - .3, -.05, .12)
    for u in (25.05, 17.25):
        saint(m, f, s(u), ground(u), u > 20)
    roof(m, f, h, gate)
    ends(m, low)
    porch(m, side, low, grade)
    m.solid(at(EAST, 8.4), at(WEST, 8.4), 1.75, low, Y + 3)


def shift(hole, a, b):
    """The panel of a part of the wall counts from its own middle."""
    return Hole(hole.s - (a + b) / 2, hole.y, hole.w, hole.h, back=hole.back, deep=hole.deep)


def glazing(m, f, hole, barred):
    if not m.full:
        return
    sash(m, f, Peak(hole.s, hole.y, hole.w, hole.h, 0), 1, -.12)
    f.block(m, BROWN, hole.s - .04, hole.s + .04, hole.y, hole.y + hole.h, -.18, -.12)
    f.block(m, SHEET, hole.s - hole.w / 2 - .06, hole.s + hole.w / 2 + .06, hole.y - .06, hole.y + .02, -.12, .12)
    for k in range(1, 8) if barred else ():
        s = hole.s - hole.w / 2 + hole.w * k / 8
        m.beam(IRON, f.p(s, hole.y + .02, -.05), f.p(s, hole.y + hole.h, -.05), .018)


def lattice(m, f, hole):
    """A dark door behind a brass-coloured diamond grille."""
    if not m.full:
        return
    left, right, y0, y1 = hole.s - hole.w / 2, hole.s + hole.w / 2, hole.y, hole.y + hole.h
    for k in range(7):
        for flip in (0, 1):
            y = y0 + (y1 - y0) * k / 7
            a, b = (left, right) if flip else (right, left)
            m.beam('metal_painted__b98d3c', f.p(a, y, -.26 + .02 * flip), f.p(b, min(y + .56, y1), -.26 + .02 * flip),
                   .018)
    for s in (left + .03, right - .03):
        f.block(m, BROWN, s - .03, s + .03, y0, y1, -.29, -.2)


def saint(m, f, s, y, dark):
    """A pale stone figure on a pedestal before a shallow niche, a shell-shaped bowl at its foot."""
    f.block(m, PALE, s - .3, s + .3, y - .4, Y + .28, -.1, .42)
    f.block(m, PALE, s - .36, s + .36, Y + .28, Y + .38, -.12, .48)
    statue(m, f.at(s, .16), Y + .38, 1.3, 'stone_plinth__a58d78' if dark else 'stone_plinth__d6cfbf', f.n)
    if m.full:
        lathe(m, PALE, f.at(s, .75), y - .1, [(.14, 0), (.08, .2), (.3, .42), (.24, .4)], 10)


def roof(m, f, h, gate):
    """Dark ribbed sheet against the transept and the aisle, small parapets at both ends; the porch stands in it."""
    y0, y1, back = Y + TOP + .02, Y + 3.4, 7.0 - FACE
    for a, b in ((-h + .3, gate[0]), (gate[1], h - .3)):
        m.face(TIN, [f.p(a, y0, .4), f.p(b, y0, .4), f.p(b, y1, back), f.p(a, y1, back)], (0, 1, 0))
        f.wall(m, SHEET, a, b, y0 - .12, y0, .4)
        m.face(SOFFIT, [f.p(a, y0 - .12, .4), f.p(b, y0 - .12, .4), f.p(b, y0 - .1, 0), f.p(a, y0 - .1, 0)], (0, -1, 0))
        if m.full:
            m.beam(GUTTER, f.p(a, y0 - .02, .47), f.p(b, y0 - .02, .47), .12)
    m.face(TIN, [f.p(gate[0], y0 + .1, 0), f.p(gate[1], y0 + .1, 0), f.p(gate[1], y1, back), f.p(gate[0], y1, back)],
           (0, 1, 0))
    rear = lambda o: y0 + (y1 - y0) * (.4 - o) / (.4 - back)
    a, b, o = -h, Flank(1).s(f, TRANSEPT), 4.45 - FACE         # behind the transept it goes on to the chancel
    m.face(TIN, [f.p(a + .3, y1, back), f.p(b, y1, back), f.p(b, rear(o), o), f.p(a + .3, rear(o), o)], (0, 1, 0))
    for s in (h - .15, -h + .15):
        pipe(m, [f.p(s, y0 - .1, .46), f.p(s, y0 - .4, .16), f.p(s, Y - .3, .16)])


def ends(m, low):
    """The short walls; the roof stops against a low parapet with a yellow string."""
    for u, k in ((EAST, 1), (WEST, -1)):
        inner = 7.0 if k > 0 else 4.5
        ends_at = (at(u, FACE), at(u, inner))
        f = Frame(*(ends_at if k > 0 else ends_at[::-1]))
        h = f.length / 2
        f.wall(m, WHITE, -h, h, low, Y + TOP)
        a, b = -h, h
        f.block(m, WHITE, a, b, Y + TOP - .1, Y + 3.2, -.32, 0)
        f.block(m, SHEET, a - .04, b + .04, Y + 3.2, Y + 3.28, -.38, .06)
        f.block(m, YELLOW, -h, h, Y + TOP - .22, Y + TOP - .04, -.05, .1)
        if k < 0:                                                # the roof rises over the parapet to the chancel
            f.shape(m, WHITE, [(-h, Y + 3.1), (h - 2.35, Y + 3.1), (h - 2.35, Y + 3.2), (-h, Y + 4.02)], -.3, .02)


def porch(m, side, low, grade):
    """A gable with a round top, cut flat above, a round opening with the bell, a door deep inside."""
    f = side.wall(PORCH - HALF, PORCH + HALF, FACE + OUT)
    y = max(grade(*f.at(s, .3)) for s in (-1, 1)) + .05
    n = 14 if m.full else 6
    spring, half = Y + 3.3, HALF - .1
    curve = [(-half * math.cos(t), spring + 2.05 * math.sin(t))
             for t in (math.pi * k / (2 * n) for k in range(2 * n + 1))]
    left, right = ([p for p in curve if p[1] < Y + 5.08 and p[0] * k > 0] for k in (-1, 1))
    top = [*left, (left[-1][0], Y + 5.3), (right[0][0], Y + 5.3), *right]
    disc = [(.66 * math.cos(a), Y + 3.68 + .66 * math.sin(a)) for a in (2 * math.pi * k / 20 for k in range(20))]
    if m.full:
        halves(m, f, top, disc)
        f.shape(m, YELLOW, [(.67 * math.cos(a), Y + 3.68 + .67 * math.sin(a))
                            for a in (2 * math.pi * k / 20 for k in range(20))], -.62)
        rim(m, f, disc)
        bell(m, f)
    else:
        f.shape(m, WHITE, [(HALF, Y + 3.0), (-HALF, Y + 3.0), *top][::-1], 0)
        f.shape(m, 'plain__8d8558', disc, .03)
    door(m, f, y, low)
    for part in (left, right):
        inner = [(s * .86, Y + 3.3 + (q - Y - 3.3) * .9) for s, q in part]
        band(m, f, YELLOW, inner, part, .06, close=False)
    barrel(m, f, top)
    f.shape(m, WHITE, [(HALF, Y + 2.4), (-HALF, Y + 2.4), *top][::-1], -DEEP, .02)
    pipe(m, [f.p(HALF + .06, Y + 3.3, -DEEP + .1), f.p(HALF + .06, Y + 2.75, -DEEP + .1)])
    f.block(m, YELLOW, -.11, .11, Y + 4.34, Y + 5.3, -.05, .05)
    f.block(m, YELLOW, -.11, .11, Y + 2.2, Y + 3.02, -.05, .05)
    for k in (-1, 1):
        s0, s1 = sorted((k * (HALF - .3), k * (HALF + .1)))
        f.block(m, YELLOW, s0, s1, Y + 3.0, Y + 3.3, -DEEP - .03, .14)
        f.block(m, SHEET, s0 - .05, s1 + .05, Y + 3.3, Y + 3.37, -DEEP - .1, .2)
        lamp(m, f, k)
        a, b = f.at(k * HALF, 0), f.at(k * HALF, -DEEP)
        g = Frame(b, a) if k < 0 else Frame(a, b)
        g.wall(m, WHITE, -g.length / 2, g.length / 2, low, Y + 3.0)
        m.solid(f.at(k * 1.7, -.3), f.at(k * HALF, -.3), .5, low, Y + 3)
        f.block(m, STONES, *sorted((k * 1.1, k * (HALF + .05))), low, y + .12, -.1, .05)
    cross(m, f.at(0, -.3), Y + 5.3, 1.1, STEEL, f.d)


def halves(m, f, top, disc):
    """The gable round its opening, in a left and a right half."""
    n = len(disc)
    for k in (-1, 1):
        row = [p for p in top if p[0] * k > 0]
        row = row if k < 0 else row[::-1]
        hole = sorted((p for p in disc if p[0] * k > 1e-6), key=lambda p: -p[1])
        out = [(0, Y + 3.0), (k * HALF, Y + 3.0), *row, (0, Y + 5.3), (0, disc[n // 4][1]), *hole,
               (0, disc[3 * n // 4][1])]
        f.shape(m, WHITE, out, 0)


def rim(m, f, disc):
    for a, b in zip(disc, disc[1:] + disc[:1]):
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Y - 3.68)
        m.face(YELLOW, [f.p(*a, 0), f.p(*b, 0), f.p(*b, -.63), f.p(*a, -.63)],
               (-f.d[0] * mid[0], -mid[1], -f.d[1] * mid[0]))


def bell(m, f):
    m.beam(IRON, f.p(-.45, Y + 3.98, -.3), f.p(.6, Y + 3.98, -.3), .06)
    c = f.at(.2, -.3)
    lathe(m, 'metal_painted__3a352c', c, Y + 3.5, [(.17, 0), (.13, .1), (.1, .3), (.06, .4), (.02, .46)], 10)
    ball(m, IRON, (c[0], Y + 3.47, c[1]), .035, 6)


def door(m, f, y, low):
    """The recess of the entrance: yellow edges, splayed white walls, a brown door with one leaf open."""
    for k in (-1, 1):
        s0, s1 = sorted((k * 1.05, k * HALF))
        f.wall(m, WHITE, s0, s1, low, Y + 3.0)
        f.block(m, YELLOW, *sorted((k * .8, k * 1.06)), low, Y + 2.2, -OUT - .02, .02)
    f.wall(m, WHITE, -1.05, 1.05, Y + 2.19, Y + 3.0)
    m.face(WHITE, [f.p(-1.05, Y + 2.19), f.p(1.05, Y + 2.19), f.p(1.05, Y + 2.19, -OUT), f.p(-1.05, Y + 2.19, -OUT)],
           (0, -1, 0))
    f.wall(m, 'plain__241c18', -.8, .8, low, Y + 2.2, -OUT + .02)
    f.block(m, DOOR, .02, .78, y, Y + 2.1, -OUT, -OUT + .1)
    f.block(m, 'stone_plinth__9a958c', -.8, .8, low, y, -OUT, .02)
    m.deck(.75, (*f.at(0, .5), y), (*f.at(0, -OUT), y))
    if m.full:
        f.block(m, DOOR, -.79, -.71, y + .02, Y + 2.1, -OUT + .05, -.05)
        for a, b in ((.15, .8), (1.0, Y + 1.9 - y)):
            f.block(m, DOOR, .14, .66, y + a, y + b, -OUT + .05, -OUT + .13)
        notice(m, f)


def barrel(m, f, top):
    """The bent sheet roof behind the gable, no deeper than the porch; the window of the transept is seen beside it."""
    line = [(s * 1.03, y + .07) for s, y in top]
    for a, b in zip(line, line[1:]):
        out = ((a[1] - b[1]) * f.d[0], b[0] - a[0], (a[1] - b[1]) * f.d[1])
        m.face(SHEET, [f.p(*a, .12), f.p(*b, .12), f.p(*b, -DEEP - .1), f.p(*a, -DEEP - .1)], out)
        c, d = [(s / 1.03, y - .07) for s, y in (a, b)]
        m.face(SHEET, [f.p(*a, .12), f.p(*b, .12), f.p(*d, .12), f.p(*c, .12)], f.out)
        m.face(SHEET, [f.p(*c, .12), f.p(*d, .12), f.p(*d, 0), f.p(*c, 0)], tuple(-v for v in out))
        rear = [f.p(*a, -DEEP - .1), f.p(*b, -DEEP - .1), f.p(*d, -DEEP - .1), f.p(*c, -DEEP - .1)]
        m.face(SHEET, rear, tuple(-v for v in f.out))


def lamp(m, f, k):
    """A wall lantern under a small round shade with a rosette."""
    if not m.full:
        return
    s = k * 1.52
    f.shape(m, YELLOW, [(s + .24 * math.cos(a), Y + 2.72 + .24 * math.sin(a))
                        for a in (2 * math.pi * j / 14 for j in range(14))],
            .06, .08)
    f.shape(m, PALE, [(s + .13 * math.cos(a), Y + 2.72 + .13 * math.sin(a))
                      for a in (2 * math.pi * j / 8 for j in range(8))], .09, .04)
    bar(m, IRON, [f.p(s, Y + 2.02, 0), f.p(s, Y + 2.0, .14), f.p(s, Y + 2.1, .22)], .03)
    c = f.at(s, .22)
    lathe(m, IRON, c, Y + 2.06, [(.03, 0), (.08, .05)], 6)
    lathe(m, 'plain__e9e6d6', c, Y + 2.11, [(.07, 0), (.11, .24)], 6)
    lathe(m, IRON, c, Y + 2.35, [(.14, 0), (.09, .08), (.02, .16)], 6)
