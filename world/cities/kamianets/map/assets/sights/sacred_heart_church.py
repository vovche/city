"""The Roman Catholic church of the Sacred Heart on Nihynske highway (OpenStreetMap way 797533879) with its old chapel,
the rubble grotto and the gate, as on the photographs of 2016 and 2017 (built: 2017).

- 03 and 08 look at the front from the road in the east, 01 from the south-east, 06 from the yard at the south side,
  07 and 00 at the south tower over the grotto; 02, 04, 05 show the chapel.
The cameras of 01, 03 and 06 were found on the outline of the map: every measured point falls within a few pixels.
The front looks EAST. Heights come from there and from doors 2 m high: crosses of the towers 26 m, of the lantern 21 m.
The towers are 3.9 m square on all photographs; the map draws them 6 m long to the west, built as photographed. The
south aisle and both arms of the transept stand on the map. guess: the whole north side (the map has no aisle there,
its wall is 4.5 m from the axis; built like the south one, 6.1 m), the west end, the inside of the grotto,
all behind the chapel, the size of the open shelter in the yard. The inscriptions
are in sacred_heart_church_letters and sacred_heart_church_board.
"""
from nevsky_parts import collar, offset, prism
from sacred_heart_church_annex import annex
from sacred_heart_church_board import cable_post, wish_board
from sacred_heart_church_chapel import chapel
from sacred_heart_church_front import V, field, stairs, tower
from sacred_heart_church_parts import (BROWN, GLASS, PLINTH, SHEET, SLATE, SOFFIT, STEEL, TILE, WHITE, Y, YELLOW, Flank,
                                       Peak, at, bell_gable, eave, octagon, pilaster, pipe, sash, west, window)
from sacred_heart_church_shelter import shelter
from sacred_heart_church_yard import yard
from sight_kit import Frame, Sight, ball, cross

WAY = 797533879
NAVE, REAR = 4.2, 4.5                                             # from the axis to the walls
CROSSING, ARM, END = 22.53, 3.85, 33.65                          # middle and half width of the transept; the west end
AISLE = {1: 7.1, -1: 6.1}                                        # the south and the north aisle
FRONT = {1: 7.4, -1: 7.36}                                       # how far its south and north arm reach
EAVE, BREAK, RIDGE = 7.1, 11.5, 12.05
LIGHTS = [17.8 - 2.57 * k for k in range(6)]
SPOTS = LIGHTS[:3] + [10.36] + LIGHTS[4:]                         # pilasters of the aisle, one at the end of the vestry


def build(m, grade):
    low = min(grade(*at(u, v)) for u in (0, 12, 33) for v in (-7, 7)) - 1.0
    for v in (V, -V):
        tower(m, v, low)
    field(m, low)
    stairs(m, grade)
    for k in (1, -1):
        aisle(m, Flank(k), low)
        clerestory(m, Flank(k))
        transept(m, Flank(k), low)
        chancel(m, Flank(k), low)
    nave_roof(m)
    west_end(m, low)
    lantern(m)
    annex(m, grade, low)
    chapel(m, grade)
    wish_board(m)
    yard(m, grade)
    cable_post(m, grade)
    shelter(m, grade)


def aisle(m, side, low):
    """Blind white bays between pilasters under a lean-to roof."""
    u0, u1 = 3.86, CROSSING - ARM
    wide = AISLE[side.k]
    f = side.wall(u0, u1, wide)
    h = f.length / 2
    f.block(m, PLINTH, -h, h, low, Y + .4, -.3, .05)
    f.wall(m, WHITE, -h, h, Y + .4, Y + 4.2)
    f.block(m, YELLOW, -h, h, Y + 3.62, Y + 3.86, -.05, .1)
    for u in SPOTS:
        pilaster(m, f, side.s(f, u), .55, Y + .4, Y + 3.62, .08)
        if m.full:
            f.block(m, YELLOW, side.s(f, u) - .33, side.s(f, u) + .33, Y + 2.6, Y + 2.76, -.03, .13)
    lean(m, f, h, .7, Y + 3.98, NAVE - wide, Y + 5.12)
    ends = at(u0 + .02, side.k * wide), at(u0 + .02, side.k * 6.0)  # the end beside the cut corner of the tower
    g = Frame(*(ends if side.k > 0 else ends[::-1]))
    g.wall(m, WHITE, -g.length / 2, g.length / 2, low, Y + 4.2)
    m.solid(at(u0, side.k * (wide - .4)), at(u1, side.k * (wide - .4)), .4, low, Y + 5)


def lean(m, f, h, o0, y0, o1, y1, mat=TILE):
    """A lean-to roof from (o0, y0) up to the wall at o1, boards below, a gutter; guards against sliding snow."""
    m.face(mat, [f.p(-h, y0, o0), f.p(h, y0, o0), f.p(h, y1, o1), f.p(-h, y1, o1)], (f.n[0], 2, f.n[1]))
    f.wall(m, SHEET, -h, h, y0 - .16, y0, o0)
    m.face(SOFFIT, [f.p(-h, y0 - .16, o0), f.p(h, y0 - .16, o0), f.p(h, y0 - .1, 0), f.p(-h, y0 - .1, 0)], (0, -1, 0))
    for s, k in ((-h, -1), (h, 1)):
        m.face(WHITE, [f.p(s, y0 - .16, o0), f.p(s, y0 - .16, o1), f.p(s, y1, o1), f.p(s, y0, o0)],
               (f.d[0] * k, 0, f.d[1] * k))
    if m.full:
        m.beam(SHEET, f.p(-h, y0 - .04, o0 + .07), f.p(h, y0 - .04, o0 + .07), .13)
        n, t = int(h / .4), .3
        o, y = o0 + (o1 - o0) * t, y0 + (y1 - y0) * t
        for k in range(n):
            s = -h + 2 * h * (k + .5) / n
            f.block(m, SHEET, s - .22, s + .22, y, y + .11, o - .03, o + .03)


def clerestory(m, side):
    f = side.wall(3.86, CROSSING - ARM, NAVE)
    h = f.length / 2
    holes = [window(m, f, side.s(f, u), Y + 5.42, Y + 6.62, .46, .27, .2) for u in LIGHTS]
    f.wall(m, WHITE, -h, h, Y + 4.9, Y + 7.3, 0, holes)
    f.wall(m, SHEET, -h, h, Y + 5.1, Y + 5.2, .035)
    for u in LIGHTS[:5]:
        pilaster(m, f, side.s(f, u - 1.285), .5, Y + 5.2, Y + 7.1, .07, False)
    f.block(m, YELLOW, -h, h, Y + 6.94, Y + 7.1, -.05, .09)
    a, b = side.s(f, 11.4), side.s(f, 18.35)
    for s in (a, b):
        pipe(m, [f.p(s, Y + 6.95, .6), f.p(s, Y + 6.6, .14), f.p(s, Y + 5.35, .14), f.p(s, Y + 5.0, .5)])
    g = side.wall(3.86, CROSSING - ARM, AISLE[side.k])
    for u, foot in ((4.08, .2), (18.4, 3.4 if side.k > 0 else .2)):
        s = side.s(g, u)
        pipe(m, [g.p(s, Y + 3.85, .72), g.p(s, Y + 3.55, .16), g.p(s, Y + foot, .16)])


def nave_roof(m):
    """A mansard of dark tiles, steep below and nearly flat on top, with three dormers a side."""
    u0, u1, half = .7, CROSSING, 2.3
    for k in (1, -1):
        side = Flank(k)
        f = side.wall(u0, u1, NAVE)
        h = f.length / 2
        m.face(TILE, [f.p(-h, Y + EAVE, .6), f.p(h, Y + EAVE, .6), f.p(h, Y + BREAK, half - NAVE),
                      f.p(-h, Y + BREAK, half - NAVE)],
               (f.n[0], .5, f.n[1]))
        m.face(TILE, [f.p(-h, Y + BREAK, half - NAVE), f.p(h, Y + BREAK, half - NAVE), f.p(h, Y + RIDGE, -NAVE),
                      f.p(-h, Y + RIDGE, -NAVE)],
               (f.n[0] * .2, 1, f.n[1] * .2))
        f = side.wall(3.86, CROSSING - ARM, NAVE)
        h = f.length / 2
        f.wall(m, SHEET, -h, h, Y + EAVE - .16, Y + EAVE, .6)
        m.face(SOFFIT, [f.p(-h, Y + EAVE - .16, .6), f.p(h, Y + EAVE - .16, .6), f.p(h, Y + EAVE + .1, 0),
                        f.p(-h, Y + EAVE + .1, 0)],
               (0, -1, 0))
        for u in (16.7, 11.25, 5.75):
            dormer(m, side.wall(u - .5, u + .5, 3.95))
        if m.full:
            m.beam(SHEET, f.p(-h, Y + EAVE - .04, .67), f.p(h, Y + EAVE - .04, .67), .13)
            for j, row in ((k, r) for r in (0, 1) for k in range(24)):
                s = -h + 2 * h * (j + .25 + .5 * row) / 24.2
                y = .5 + .42 * row
                o = .6 - 2.5 * y / (BREAK - EAVE)
                f.block(m, SHEET, s - .17, s + .17, Y + EAVE + y, Y + EAVE + y + .1, o - .1, o + .1)
    f = Frame(at(u0, 2.3), at(u0, -2.3))
    f.shape(m, WHITE, [(-2.3, Y + 9), (2.3, Y + 9), (2.3, Y + BREAK), (0, Y + RIDGE), (-2.3, Y + BREAK)], 0)


def dormer(m, f):
    """A small box with a sheet gable and a brown window."""
    y0, y1, w = Y + 8.0, Y + 9.45, .5
    f.shape(m, SHEET, [(-w, y0), (w, y0), (w, y1), (0, y1 + .42), (-w, y1)], 0, 1.6)
    for k in (-1, 1):
        m.beam(SHEET, f.p(k * (w + .14), y1 - .1, -.65), f.p(0, y1 + .5, -.65), 1.6, .07) if m.full else None
    f.shape(m, GLASS, [(-.31, Y + 8.4), (.31, Y + 8.4), (.31, Y + 9.3), (-.31, Y + 9.3)], .03)
    if m.full:
        for s0, s1, h0, h1 in ((-.4, -.3, 8.3, 9.4), (.3, .4, 8.3, 9.4), (-.3, .3, 8.3, 8.4), (-.3, .3, 9.3, 9.4)):
            f.block(m, BROWN, s0, s1, Y + h0, Y + h1, -.02, .08)


def entablature(m, f, h, spots=()):
    """Architrave string, frieze and a stepped yellow cornice; over the pilasters all stand a little prouder."""
    if not m.full:
        f.block(m, YELLOW, -h, h, Y + 6.75, Y + 7.1, -.05, .24)
        f.wall(m, YELLOW, -h, h, Y + 6.05, Y + 6.2, .03)
        return
    for y0, y1, o in ((6.05, 6.12, .08), (6.12, 6.22, .14), (6.62, 6.75, .1), (6.75, 6.87, .18), (6.87, 7.0, .27)):
        f.block(m, YELLOW, -h - o * .9, h + o * .9, Y + y0, Y + y1, -.05, o)
        for s in spots:
            f.block(m, YELLOW, s - .4, s + .4, Y + y0 + .012, Y + y1 - .012, -.04, o + .09)
    for s in spots:
        f.block(m, YELLOW, s - .33, s + .33, Y + 6.22, Y + 6.63, -.03, .1)
    f.block(m, SHEET, -h - .32, h + .32, Y + 7.0, Y + 7.09, -.05, .36)


def transept(m, side, low):
    """An arm with paired pilasters, a tall window and a bell-shaped gable with a cross."""
    v = FRONT[side.k]
    f = side.wall(CROSSING - ARM, CROSSING + ARM, v)
    f.block(m, PLINTH, -ARM - .05, ARM + .05, low, Y + .4, -.3, .05)
    spots = (-3.05, -1.7, 1.7, 3.05)
    hole = window(m, f, 0, Y + 3.05, Y + 4.95, .72, 0, .2, 2)
    f.wall(m, WHITE, -ARM, ARM, Y + .4, Y + 7.1, 0, [hole])
    f.shape(m, YELLOW, [(-.56, Y + 5.06), (.56, Y + 5.06), (0, Y + 5.95)], .06, .08)
    f.shape(m, WHITE, [(-.22, Y + 5.2), (.22, Y + 5.2), (0, Y + 5.55)], .085)
    for s in spots:
        pilaster(m, f, s, .6, Y + .4, Y + 5.95)
    entablature(m, f, ARM, spots)
    bell_gable(m, f, ARM, v - 2.2)
    niche(m, f)
    cross(m, f.at(0, -.35), Y + 10.9, 1.35, STEEL, f.d)
    for u, sign in ((CROSSING - ARM, 1), (CROSSING + ARM, -1)):
        ends = (at(u, side.k * v), at(u, side.k * NAVE))
        g = Frame(*(ends if side.k * sign > 0 else ends[::-1]))
        g.wall(m, WHITE, -g.length / 2, g.length / 2, low, Y + 7.1)
        g.block(m, PLINTH, -g.length / 2, g.length / 2, low, Y + .38, -.1, .04)
        pilaster(m, g, (g.length / 2 - .62) * (-1 if side.k * sign > 0 else 1), .6, Y + .4, Y + 5.95)
        entablature(m, g, g.length / 2)
    m.solid(at(CROSSING - ARM, side.k * (v - 1.6)), at(CROSSING + ARM, side.k * (v - 1.6)), 1.6, low, Y + 9)


def niche(m, f):
    """The small window of the gable under a triangle with a plain sign in it."""
    hole = Peak(0, Y + 7.68, .5, 1.1, 0, back=GLASS)
    f.shape(m, GLASS, [(-.25, Y + 7.68), (.25, Y + 7.68), (.25, Y + 8.78), (-.25, Y + 8.78)], .03)
    tri = [(-.62, Y + 8.85), (.62, Y + 8.85), (0, Y + 9.95)]
    f.shape(m, YELLOW, tri, .08, .1)
    f.shape(m, 'plain__a08f74', [(-.36, Y + 8.98), (.36, Y + 8.98), (0, Y + 9.62)], .1)
    if m.full:
        for s in (-.33, .33):
            f.block(m, YELLOW, s - .08, s + .08, Y + 7.55, Y + 8.86, -.05, .08)
        f.block(m, SHEET, -.42, .42, Y + 7.5, Y + 7.58, -.05, .14)
        sash(m, f, hole, 1, .06)
        f.block(m, 'plain__8a3d33', -.05, .05, Y + 9.02, Y + 9.4, .09, .13)
        f.block(m, 'plain__8a3d33', -.15, .15, Y + 9.18, Y + 9.27, .09, .125)


def chancel(m, side, low):
    """The part behind the transept, a little lower: pilasters and two pointed windows (guess but for its roof)."""
    f = side.wall(CROSSING + ARM, END, REAR)
    h = f.length / 2
    f.block(m, PLINTH, -h, h, low, Y + .4, -.3, .05)
    holes = [window(m, f, s, Y + 4.3, Y + 5.75, .55, .3, .2) for s in (-1.8, 1.8)]
    f.wall(m, WHITE, -h, h, Y + .4, Y + 7.1, 0, holes)
    spots = (-h + .36, 0, h - .36)
    for s in spots:
        pilaster(m, f, s, .6, Y + .4, Y + 5.95)
    entablature(m, f, h, spots)
    m.solid(at(CROSSING + ARM, side.k * (REAR - 1)), at(END, side.k * (REAR - 1)), 1.0, low, Y + 9)


def west_end(m, low):
    f = west(END, -REAR, REAR)
    f.block(m, PLINTH, -REAR, REAR, low, Y + .4, -.3, .05)
    hole = window(m, f, 0, Y + 3.4, Y + 5.6, .9, .45, .22, 2)
    f.wall(m, WHITE, -REAR, REAR, Y + .4, Y + 7.1, 0, [hole])
    spots = (-REAR + .4, -1.9, 1.9, REAR - .4)
    for s in spots:
        pilaster(m, f, s, .6, Y + .4, Y + 5.95)
    entablature(m, f, REAR, spots)
    bell_gable(m, f, REAR, END - CROSSING)
    m.solid(at(END - .4, -REAR), at(END - .4, REAR), .4, low, Y + 9)


def lantern(m):
    """The square lantern with cut corners over the crossing: three pointed windows a side, a tent roof."""
    c = (CROSSING, 0)
    body = octagon(c, 2.95, .8)
    for a, b in zip(body, body[1:] + body[:1]):
        f = Frame(a, b)
        h, holes = f.length / 2, []
        if f.length > 2:
            holes = [window(m, f, s, Y + 11.0, Y + 12.55, .5, .32, .17) for s in (-.98, 0, .98)]
        else:
            pilaster(m, f, 0, .5, Y + 10, Y + 13.1, .07, False)
        f.wall(m, WHITE, -h, h, Y + 8.5, Y + 13.2, 0, holes)
    edge = eave(m, body, 1.1, Y + 12.95, .22)
    rows = (edge, Y + 12.95), (octagon(c, 3.3, .9), Y + 13.55), (octagon(c, 3.1, .85),
                                                                 Y + 14.25), (octagon(c, .06, .02), Y + 19.0)
    for (a, y0), (b, y1), mat in zip(rows, rows[1:], (SLATE, SHEET, SLATE)):
        collar(m, mat, b, a, y0, y1, 1)
    prism(m, SHEET, offset(rows[2][0], .06), Y + 14.2, Y + 14.27)
    if m.full:
        for a, b in zip(rows[2][0], rows[3][0]):
            m.beam(SHEET, (a[0], Y + 14.25, a[1]), (b[0], Y + 19, b[1]), .08)
    p = at(*c)
    ball(m, STEEL, (p[0], Y + 19.08, p[1]), .17, 8 if m.full else 5)
    cross(m, p, Y + 19.05, 1.95, STEEL, (1.0, 0.0))


SIGHTS = {'sacred-heart-church': Sight('Костел Святійшого Серця Ісуса', WAY, build, replaces=(WAY,), reach=32)}
