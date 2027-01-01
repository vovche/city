"""Beside and before Lesi Ukrainky 69: the annex behind the corner, the cement wall, the gate, pavement, bushes."""
from lesi_38_parts import Wall, sheet
from lesi_69_parts import (BRICK, GREY, IRON, PALE, RAIL, SHEET, SLATE, STONE, square, wall)
from sight_kit import bush, leaves, shade

LINE = .28                                                  # the fence stands a little before the front
PIERS = ((20.02, 20.34), (21.62, 21.96))
GATE = (22.02, 25.3)
END = 26.15                                                 # the corner of the next house


def annex(m, f):
    """The low annex: its slit window looks at the street, the roof falls to the south."""
    s0, s1, front, back = f.length, 22.45, -.65, -5.2
    g = Wall(f.at(s0, front), f.at(s1, front), f.y)
    wall(m, g, PALE, 0, g.length, -2.2, 2.55, 0, [square(m, g, .42, 1.4, 1.76, 2.15, trim=0, leaves=1)])
    g.shape(m, PALE, [(0, 2.55), (g.length, 2.55), (0, 3.24)], 0)
    if m.full:
        for a, b, low, high in ((.34, .42, 1.7, 2.23), (1.4, 1.48, 1.7, 2.23), (.42, 1.4, 2.15, 2.23)):
            g.block(m, 'plaster_worn__8d5a4c', a, b, low, high, 0, .02)
    side, rear = Wall(f.at(s1, front), f.at(s1, back), f.y), Wall(f.at(s1, back), f.at(s0, back), f.y)
    wall(m, side, PALE, 0, side.length, -2.2, 2.55, 0, [square(m, side, 2.6, 3.5, .7, 1.8)])
    wall(m, rear, PALE, 0, rear.length, -2.2, 2.55)
    rear.shape(m, PALE, [(0, 2.55), (rear.length, 2.55), (rear.length, 3.24)], 0)
    y = lambda s: 3.31 - .28 * (s - s0)
    sheet(m, SLATE, [f.p(s, y(s), o) for s, o in ((s0, front + .18), (s1 + .25, front + .18), (s1 + .25,
            back - .15), (s0, back - .15))],
          .06)
    if m.full:                                              # the board under the edge of the roof
        m.beam('wood_raw__8f8a80', f.p(s0 + .02, y(s0) - .12, front + .13), f.p(s1 + .24, y(s1 + .24) - .12,
                front + .13), .04, .13)
    for w in (g, side, rear):
        w.solid(m, 0, w.length, -2.2, 2.6)


def fence(m, f, grade):
    """Two cement piers, a low wall with three brown rails, the gate of brown profiled sheet, a cement end piece."""
    for a, b in PIERS:
        f.block(m, GREY, a, b, -2.2, 1.06, LINE - .17, LINE + .17)
        f.block(m, shade(GREY, 1.1), a - .02, b + .02, 1.06, 1.1, LINE - .19, LINE + .19)
        if m.full:                                          # bare bricks on the side of the pier
            for k in range(23):
                f.block(m, shade(BRICK, 1 - .06 * (k * 5 % 3)), a - .025, a + .02, -.82 + .08 * k, -.752 + .08 * k,
                        LINE - .15, LINE + .13 - .02 * (k % 2))
    f.block(m, shade(GREY, .96), PIERS[0][1], PIERS[1][0], -2.2, .58, LINE - .1, LINE + .09)
    for k in range(4 if m.full else 0):
        f.block(m, RAIL, PIERS[0][1] + .02, PIERS[1][0] - .02, .62 + .1 * k, .7 + .1 * k, LINE - .02, LINE + .02)
    if not m.full:
        f.block(m, RAIL, PIERS[0][1], PIERS[1][0], .6, 1.0, LINE - .02, LINE + .02)
    f.block(m, GREY, GATE[1] + .06, END, -2.2, 1.06, LINE - .12, LINE + .12)
    middle = sum(GATE) / 2
    foot = max(grade(*f.at(s, LINE)) for s in (*GATE, middle)) - f.y + .06
    for a, b in ((GATE[0], middle), (middle, GATE[1])):
        leaf(m, f, a + .015, b - .015, foot, 1.24)
    f.solid(m, f.length, END, -2.2, 1.3, LINE, .15)


def leaf(m, f, s0, s1, y0, y1):
    """One leaf: a black frame, profiled sheet, wire netting below (photograph 00)."""
    split = y0 + .52
    for a, b, low, high in ((s0, s0 + .06, y0, y1), (s1 - .06, s1, y0, y1), (s0 + .06, s1 - .06, y0, y0 + .05),
                            (s0 + .06, s1 - .06, split, split + .05), (s0 + .06, s1 - .06, y1 - .05, y1)):
        f.block(m, IRON, a, b, low, high, LINE - .03, LINE + .03)
    f.block(m, SHEET, s0 + .06, s1 - .06, split + .05, y1 - .05, LINE - .012, LINE + .005)
    if not m.full:
        f.block(m, shade(SHEET, .5), s0 + .06, s1 - .06, y0 + .05, split, LINE - .01, LINE + .01)
        return
    count = round((s1 - s0 - .12) / .115)
    for k in range(count):
        s = s0 + .06 + (s1 - s0 - .12) * (k + .5) / count
        f.block(m, shade(SHEET, 1.12), s - .03, s + .03, split + .05, y1 - .05, LINE - .02, LINE + .022)
    for k in range(1, 24):
        s = s0 + .06 + (s1 - s0 - .12) * k / 24
        f.block(m, IRON, s - .003, s + .003, y0 + .05, split, LINE - .003, LINE + .003)
    for k in range(1, 8):
        y = y0 + .05 + (split - y0 - .05) * k / 8
        f.block(m, IRON, s0 + .06, s1 - .06, y - .003, y + .003, LINE - .005, LINE + .001)


def pavement(m, f, grade):
    """The concrete strip along the southern part (photograph 00) and the path of 2017 before the grass."""
    level = lambda s, o: grade(*f.at(s, o)) - f.y
    top = max(level(s, .2) for s in (16.1, 20)) + .1
    f.block(m, STONE, 16.08, 19.98, -2.2, top, .02, .52)
    top = max(level(s, .2) for s in (0, 3, 5.9)) + .12
    f.block(m, STONE, .02, 6.0, -2.2, top, .02, .34)         # the ledge along the wing (photograph 01)
    rows = (.62, 1.4, 2.3)
    for k in range(27 if m.full else 0):
        for o0, o1 in zip(rows, rows[1:]):
            ring = [(k - .5, o0), (k + .5, o0), (k + .5, o1), (k - .5, o1)]
            m.face('floor_stone_plinth__8b8475', [f.p(s, level(s, o) + .03, o) for s, o in ring], (0, 1, 0))


def green(m, f, grade):
    """The clipped bushes in the grass before the front, as in 2017."""
    rows = ((9.9, 3.4, .32, .6), (10.9, 3.7, .36, .65), (11.6, 4.2, .4, .6), (13.2, 4.2, .42, .6), (14.0, 3.7, .36,
            .7),
            (14.8, 3.6, .28, .55), (16.2, 3.5, .5, .55), (17.6, 3.4, .5, .5), (18.8, 3.0, .45, .35), (19.8, 2.9,
                    .4, .3))
    for k, (s, o, r, h) in enumerate(rows):
        c = f.at(s, o)
        leaves(m, c, grade(*c) - .04, r, h, ('plain__4a6434', 'plain__57733a', 'plain__3f5a30')[k % 3])
    for s, o, h in ((12.4, 4.2, 1.35), (16.9, 3.9, 1.4)):
        bush(m, f.at(s, o), h)
