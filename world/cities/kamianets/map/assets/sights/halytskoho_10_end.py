"""The east end of the corner house (photograph a-dan-10/01): the tall painted end with its balcony over iron rings, a
concrete box at the corner, the lower whitewashed annex beside it, and the walls over the roof of that annex."""
from halytskoho_10_parts import (BLACK, CORNICE, FOOT, GLASS, GREY, IRON, ORANGE, PLASTIC, SALMON, SHEET, STONE, WHITE,
                                 Wall, mouldings)
from shevchenka_17_kit import arc, rail, wire
from sight_kit import UP, lathe, shade, sprout

WINE, BOARD = 'metal_painted__561c26', 'wood_planks__a9794a'
CONCRETE, OCHRE = 'stone_plinth__8b867d', 'metal_painted__a97c36'
FLOWERS = ('plain__b8322f', 'plain__7a4aa0', 'plain__d4683c')
ANNEX_TOP = 5.3


def tall_end(m, f, grade):
    """Orange plaster between pale strips, white boards behind the balcony, bare pink plaster under it."""
    end, right = f.length, f.length - .42
    door = f.opening(1.55, 3.12, .95, 2.3, back=PLASTIC, deep=.12)
    f.panel(m, WHITE, .42, right, 2.97, 6.1, [door])
    for a, b, y in ((0, .42, 2.97), (right, end, 2.97), (.42, right, 6.1)):
        f.panel(m, ORANGE, a, b, y, 7.58)
    f.panel(m, SALMON, 0, end, FOOT, 2.97)
    if m.full:
        f.block(m, GLASS, 1.22, 1.88, 4.1, 5.25, -.12, -.09)
        for a, b, c, d in ((1.08, 1.2, 3.12, 5.42), (1.9, 2.02, 3.12, 5.42), (1.2, 1.9, 3.95, 4.08)):
            f.block(m, PLASTIC, a, b, c, d, -.12, -.05)
        for a, b in ((2.42, 2.48), (2.98, 3.04)):           # the white louvred leaf at the corner
            f.block(m, PLASTIC, a, b, 3.1, 5.5, 0, .06)
        for k in range(20):
            rail(m, f, shade(PLASTIC, .93), 2.48, 2.98, 3.13 + .118 * k, 3.22 + .118 * k, 0, .035)
    for a, b in ((0, .4), (end - .4, end)):
        f.block(m, STONE, a, b, 0, 7.12, 0, .05)
    mouldings(m, f, (STONE,), ((0, end, 0),), (), (1, 1))
    f.block(m, BLACK, 0, end + .085, FOOT, -.005, 0, .09)
    balcony(m, f, .5, 3.25)
    box(m, f, 2.3, 3.5, grade)
    if m.full:                                              # the gas pipe at the corner
        f.tube(m, OCHRE, [(.55, 2.38, .05), (3.42, 2.62, .05), (3.6, 2.62, .08), (3.6, 1.66, .1)], .035)
        f.tube(m, OCHRE, [(3.6, 1.7, .1), (3.6, -.3, .1)], .035)


def box(m, f, s0, s1, grade):
    """The concrete box with its sloping lid."""
    low = min(grade(*f.at(s, 1)) for s in (s0, s1)) - f.y - .6
    f.block(m, CONCRETE, s0, s1, low, 1.2, .02, 1.12)
    pale, a, b, out = shade(CONCRETE, 1.15), s0 - .07, s1 + .05, 1.2
    f.block(m, pale, a, b, 1.2, 1.32, .02, out)
    m.face(pale, [f.p(a, 1.32, out), f.p(b, 1.32, out), f.p(b, 1.55, .02), f.p(a, 1.55, .02)], UP)
    for s, sign in ((a, -1), (b, 1)):
        m.face(pale, [f.p(s, 1.32, .02), f.p(s, 1.32, out), f.p(s, 1.55, .02)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    m.solid(f.at(s0, .55), f.at(s1, .55), .55, f.y + low, f.y + 1.6)


def bracket(m, f, s):
    """One of the iron brackets under the floor: a ring on the wall, a larger one over it, a scroll that runs out."""
    g = Wall(f.at(s, 0), f.at(s, 1.1), f.y)
    ring = lambda o, y, r, steps=14: wire(m, g, IRON, arc(o, y, r, r, 0, 360, steps), 0, .022)
    ring(.2, 2.4, .165)
    ring(.23, 2.68, .2)
    ring(.31, 2.77, .1, 10)
    ring(.5, 2.72, .15)
    tail = [(.36, 2.5), (.55, 2.55), (.75, 2.62), (.92, 2.72), (.98, 2.82), (.92, 2.88), (.84, 2.86), (.82, 2.8)]
    wire(m, g, IRON, tail, 0, .022)
    wire(m, g, IRON, [(.02, 2.89), (1.0, 2.89)], 0, .035)


def awning_scroll(m, f, s):
    """The S of bent iron that holds the awning, over a straight rod."""
    g = Wall(f.at(s, 0), f.at(s, 1.2), f.y)
    line = [(.17, 5.74), (.2, 5.67), (.13, 5.66), (.05, 5.72), (.03, 5.62), (.09, 5.5), (.2, 5.45), (.36, 5.5),
            (.58, 5.64), (.78, 5.76), (.91, 5.76), (.97, 5.68), (.94, 5.58), (.86, 5.57), (.84, 5.64), (.89, 5.67)]
    wire(m, g, IRON, line, 0, .024)
    wire(m, g, IRON, [(.24, 5.46), (1.14, 5.58)], 0, .02)


def balcony(m, f, s0, s1):
    """Boards on curled iron, ribbed wine-red sheets for a railing, a tin awning on thin posts, pots of flowers."""
    y0, y1, out = 3.02, 4.4, 1.05
    f.block(m, BOARD, s0 + .04, s1 - .04, y0 - .1, y0, .0, out - .04)
    for a, b, c, d in ((s0, s1, out - .03, out), (s0, s0 + .03, .02, out - .03), (s1 - .03, s1, .02, out - .03)):
        f.block(m, WINE, a, b, y0 - .12, y1, c, d)
    high, low, far = 6.1, 5.82, 1.2
    top = [f.p(s0 - .12, high, .03), f.p(s1 + .12, high, .03), f.p(s1 + .12, low, far), f.p(s0 - .12, low, far)]
    m.face(SHEET, top, UP)
    m.face(PLASTIC, [(x, y - .04, z) for x, y, z in top], (0, -1, 0))
    if not m.full:
        return
    count = round((s1 - s0) / .2)
    for k in range(1, count):
        s = s0 + (s1 - s0) * k / count
        rail(m, f, shade(WINE, .75), s - .02, s + .02, y0 - .1, y1 - .02, out, out + .012)
    for k in range(1, 6):
        o = out * k / 6
        for s, side in ((s1, 1), (s0, -1)):
            f.block(m, shade(WINE, .75), *sorted((s, s + side * .012)), y0 - .1, y1 - .02, o - .015, o + .015)
    for p, q in ((top[3], top[2]), (top[0], top[3]), (top[1], top[2])):
        m.beam(SHEET, (p[0], p[1] - .02, p[2]), (q[0], q[1] - .02, q[2]), .05)
    for s in (s0 + .03, s1 - .03):
        f.tube(m, IRON, [(s, y1, out - .03), (s, low + .02, out - .03)], .03)
    for k in range(int((s1 - s0) / .16)):                   # the sawn fringe of the awning
        s = s0 + .16 * k
        for sign in (1, -1):
            m.face(SHEET, [f.p(s, low - .02, far), f.p(s + .16, low - .02, far), f.p(s + .08, low - .14, far)],
                   tuple(sign * v for v in f.f.out))
    for k in range(5):
        bracket(m, f, s0 + .12 + (s1 - s0 - .24) * k / 4)
    for s in (s0 + .1, s1 - .1):
        awning_scroll(m, f, s)
    flowers(m, f, s0, s1)


def flowers(m, f, s0, s1):
    """Pots on the railing and two hanging bowls."""
    spots = ((s1 - .3, .72, 5.0), (s1 - .5, 1.13, 4.5), (s1 - .95, 1.13, 4.5), (s1 - 1.5, 1.13, 4.5),
             (s1 - .65, .85, 5.05), (s0 + .4, 1.13, 4.5))
    for k, (s, o, y) in enumerate(spots):
        c = f.at(s, o)
        clay = 'plain__a5532f' if k == 4 else PLASTIC
        lathe(m, clay, c, f.y + y - .13, [(.02, 0), (.085, .005), (.15, .15), (.12, .15), (.02, .12)], 9)
        for j in range(3):
            sprout(m, FLOWERS[1 if k == 0 else (j + k) % 3], c, f.y + y, .2, .14 + .04 * j, 6, k + j)
        sprout(m, 'plain__4f6b34', c, f.y + y - .02, .22, .12, 7, k)
        if y > 4.9:
            f.tube(m, IRON, [(s, y, o), (s, 5.86, o)], .012)


def annex(m, east, south, grade):
    """The lower part under its own roof; its height and the small dark window of 01. guess: the side to the yard."""
    window = east.opening(.6, 1.3, .6, .6, deep=.14)
    east.panel(m, WHITE, 0, east.length, FOOT, ANNEX_TOP, [window], GREY)
    if m.full:
        rail(m, east, PLASTIC, .58, .62, 1.3, 1.9, -.13, -.09)
    rows = [south.opening(s, y, 1.0, h, deep=.2) for s, y, h in ((1.7, .7, 1.4), (1.7, 3.3, 1.35), (4.2, 3.3, 1.35))]
    door = south.opening(4.2, -.3, .95, 2.2, back='wood_planks__6b382f', deep=.18)
    south.panel(m, WHITE, 0, south.length, FOOT, ANNEX_TOP, [*rows, door], WHITE)
    for h, s, y in ((1.4, 1.7, .7), (1.35, 1.7, 3.3), (1.35, 4.2, 3.3)) if m.full else ():
        for a, b, c, d in ((s - .5, s - .43, y, y + h), (s + .43, s + .5, y, y + h), (s - .43, s + .43, y, y + .07),
                           (s - .43, s + .43, y + h - .07, y + h), (s - .04, s + .04, y + .07, y + h - .07)):
            rail(m, south, PLASTIC, a, b, c, d, -.19, -.1)
        south.block(m, GREY, s - .6, s + .6, y - .08, y + .012, -.18, .1)
    low = min(grade(*south.at(s, .6)) for s in (3.4, 5)) - south.y
    south.block(m, CONCRETE, 3.5, 4.9, low - .5, -.32, .02, .8)
    east.block(m, BLACK, -.085, east.length, FOOT, -.005, 0, .085)
    for a, b in ((0, 3.72), (4.68, south.length + .085)):
        south.block(m, BLACK, a, b, FOOT, -.005, 0, .085)


def over_annex(m, f):
    """guess: the side of the tall end that shows over the roof of the annex."""
    f.panel(m, SALMON, 0, f.length, 4.7, 7.58)
    f.moulding(m, GREY, CORNICE, 0, f.length, (0, 1))
