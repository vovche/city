"""The one-storey brick house at Lesi Ukrainky street 4 and its newer neighbour. State of May 2017.

Photographs c12-lesi-4: 00 (October 2014) from across the street, 01 (May 2017), 02 and 03 (May 2016) from the
south-east. Cameras fitted to 01, 02 and 03 together agree within 4 pixels; the scale is that of brick courses of
7.65 cm. The front is 21.7 m long and looks east. From south to north: a toothed strip, a walled-up window, a second
strip, six white windows 1.18 m wide and 2.5 m apart, a third strip, a door under a window with blinds, a fourth
strip. Under every window is a sunk panel and a cellar window in the foot of split limestone. The southern gable is
plastered, with a door, a small window and gas pipes; boards above.

The house is not in the map. The corner of the newer house in 02 and 03 stands 3.2 m south of the brick one and .2 m
behind its front; that house is the outline 350138332 (the only one of its size at the street between the crossing
and number 8). Measured from its corner the brick house fills the empty plot north of it, where photograph 00 is
placed as well. The outline 350138332 is the key of this model and is drawn here too (lesi_4_neighbour.py).
guess: the depth of 8.8 m (twice the distance of the ridge), the back, the northern gable, the fence past 17 m.
The house shows no number or street plate; the numbers painted on the lamp post are in lesi_4_marks.py.
Left out: wires, the thin net on the northern mast, the birch cut down before 2017, curtains.
Outlines © OpenStreetMap contributors, ODbL.
"""
from lesi_38_parts import Wall
from lesi_4_marks import post_numbers
from lesi_4_neighbour import WAY, corners, neighbour
from lesi_4_parts import (ARCH, CONCRETE, DARK, EARTH, FROST, GLASS, GREY, IRON, OCHRE, PATCH, PLASTIC, RED, RUSTY,
                          SPRING, STONE, WHITE, cellar, gas, lamp_post, lintel, sash, sheet, strip, under_sill)
from lesi_4_weeds import weeds
from lesi_4_roof import roof
from sight_kit import Sight, keep_clear, lathe, shade
from shevchenka_17_kit import floor

Y = 98.6                                                    # the sills of the street front
LONG, DEEP, GAP, BACK, FOOT = 21.7, 8.8, 3.2, .2, -3.0
WINDOWS = tuple((s, s + 1.18) for s in (4.05, 6.57, 9.09, 11.63, 14.1, 16.54))
CELLARS = tuple(zip(WINDOWS, (-1.62, -1.68, -1.74, -1.78, -1.84, -1.87),
                    ('boards', 'rusty', 'open', 'white', 'white', 'white')))
DOOR = 19.06, 20.36, -1.86, .33, 1.99                       # from, to, threshold, its top, top of the window
STRIPS = (0, .62, .34, .5), (3.33, 3.8, 3.565, .27), (17.98, 18.45, 18.215, .27), (21.08, LONG, 21.36, .5)
FENCE = 'metal_painted__7d8285'


def place():
    """The four walls by the corner of the neighbour: street, south, west, north."""
    ne, _, _, se = corners()
    along = Wall(se, ne, Y)
    at = lambda s, o: along.at(along.length + GAP + s, o + BACK)
    a, b, c, d = at(0, 0), at(LONG, 0), at(LONG, -DEEP), at(0, -DEEP)
    return Wall(a, b, Y), Wall(d, a, Y), Wall(c, d, Y), Wall(b, c, Y)


def cornice(m, f, s0, s1, mat=RED):
    """Rows of corbelled bricks under the eaves."""
    for low, high, o in ((2.46, 2.54, .035), (2.61, 2.69, .085), (2.76, 2.84, .15)):
        f.block(m, mat, s0 - .022, s1 + .022, low, high, -.05, o)
    if not m.full:
        f.block(m, mat, s0 - .022, s1 + .022, 2.5, 2.8, -.05, .03)
        return
    for low, out in ((2.54, .075), (2.69, .14)):
        f.block(m, shade(mat, .8), s0 + .022, s1 - .022, low, low + .07, -.05, out - .05)
        count = round((s1 - s0) / .26)
        for k in range(count):
            s = s0 + (s1 - s0) * (k + .5) / count
            f.block(m, mat, s - .065, s + .065, low, low + .07, out - .061, out)


def front(m, f):
    a, b, low, mid, top = DOOR
    panels = [f.hole(s - .03, t + .06, -.83, -.165, OCHRE, .045) for s, t in WINDOWS]
    panels += [f.hole(s - .11, s + .11, -.74, -.24, RED, .04) for s in (.94, 3.03)]
    sheet(m, f, RED, 0, a, -.85, -.06, 0, panels)
    openings = [f.hole(s, t, 0, SPRING + ARCH, GLASS, .2) for s, t in WINDOWS]
    for h in openings:
        h.arch = ARCH
    sheet(m, f, RED, 0, a, -.06, 2.46, 0, openings, WHITE)
    sheet(m, f, RED, b, LONG, -.85, 2.46)
    sheet(m, f, RED, a, b, top, 2.46)
    sheet(m, f, RED, 0, LONG, 2.46, 2.91)
    for k, (s, t) in enumerate(WINDOWS):
        sash(m, f, s, t, 0, SPRING, -.19, 1.46, ARCH, ajar=k % 3 != 1)
        lintel(m, f, s, t)
        under_sill(m, f, s, t)
    for row in STRIPS:
        strip(m, f, *row)
    cornice(m, f, 0, LONG)
    for s0, s1 in ((-.0, a), (b, LONG)):
        f.block(m, RED, s0, s1, -.13, -.06, -.05, .05)
    walled_up(m, f)
    foot(m, f)
    way_in(m, f)


def walled_up(m, f):
    """The first window, closed with other bricks in grey mortar; its arch of bricks on end is left."""
    s0, s1 = 1.22, 2.72
    for low, high in ((-.84, -.135), (-.055, 2.02)):
        f.shape(m, PATCH, [(s0, low), (s1, low), (s1, high), (s0, high)], .022, .04)
    for k in range(15) if m.full else ():
        a, b = (s0 + (s1 - s0) * q / 15 for q in (k, k + 1))
        rise = lambda s: .16 * (1 - ((s - 1.97) / .75) ** 2)
        ring = [(a, 2.02 + rise(a)), (b, 2.02 + rise(b)), (b + (b - 1.97) * .16, 2.42), (a + (a - 1.97) * .16, 2.42)]
        f.shape(m, shade(PATCH, (1, .86, 1.1)[k % 3]), ring, .044, .06)
    f.shape(m, PATCH, [(s0, 2.02), (s1, 2.02), (2.42, 2.13), (1.97, 2.18), (1.52, 2.13)], .022, .04)


def foot(m, f):
    """Split limestone with the cellar windows."""
    a, b = DOOR[:2]
    holes = []
    for (s, t), low, kind in CELLARS:
        back = {'boards': RUSTY, 'rusty': RUSTY}.get(kind, FROST)
        holes.append(f.hole(s, t, low, -1.18, back, .33))
        holes[-1].arch = .08
        cellar(m, f, s, t, low, kind)
    sheet(m, f, STONE, 0, a, FOOT, -.85, .055, holes)
    sheet(m, f, STONE, b, LONG, FOOT, -.85, .055)
    for s0, s1 in ((0, a), (b, LONG)):
        m.face(STONE, [f.p(s0, -.85, 0), f.p(s1, -.85, 0), f.p(s1, -.85, .055), f.p(s0, -.85, .055)], (0, 1, 0))
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(STONE, [f.p(s, y, o) for y, o in ((FOOT, 0), (FOOT, .055), (-.85, .055), (-.85, 0))],
                   (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def way_in(m, f):
    """The northern door: a dark leaf, a white window with blinds over it, a sheet of tin above, a concrete step."""
    a, b, low, mid, top = DOOR
    for s, sign in ((a, 1), (b, -1)):
        for mat, y0, y1, o in ((STONE, FOOT, -.85, .055), (RED, -.85, top, 0)):
            m.face(mat, [f.p(s, y0, o), f.p(s, y1, o), f.p(s, y1, -.2), f.p(s, y0, -.2)],
                   (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    m.face(RED, [f.p(a, top, 0), f.p(b, top, 0), f.p(b, top, -.2), f.p(a, top, -.2)], (0, -1, 0))
    f.shape(m, DARK, [(a, FOOT), (b, FOOT), (b, mid), (a, mid)], -.16)
    f.shape(m, 'plain__a8916b', [(a, mid), (b, mid), (b, top), (a, top)], -.18)
    f.block(m, CONCRETE, a - .15, b + .5, FOOT, low, -.16, .62)
    sash(m, f, a, b, mid, top, -.18, ajar=False, far=-.18, glass='plain__a8916b')
    if not m.full:
        return
    for k in range(9):                                      # the dark stripes of the blinds
        f.block(m, 'plain__5a4c3a', a + .06, b - .06, mid + .14 + .17 * k, mid + .2 + .17 * k, -.2, -.155)
    f.block(m, shade(DARK, .7), (a + b) / 2 - .012, (a + b) / 2 + .012, low, mid, -.17, -.152)
    lathe(m, IRON, f.at(b - .22, -.135), f.y - .85, [(.03, 0), (.03, .1)], 6)
    f.block(m, 'metal_painted__4a4643', a - .12, b + .12, top + .1, top + .14, -.02, .55)
    for s in (a - .05, b + .05):
        m.beam(IRON, f.p(s, top - .25, .02), f.p(s, top + .1, .5), .03)


def south_side(m, g, grade):
    """Grey plaster with a door and a window in white reveals; the older part to the yard is bare and brown."""
    split, end = DEEP - 4.3, DEEP
    window, door = (end - 2.15, end - 1.28, .19, 1.45), (end - 3.78, end - 2.67, -.84, 1.39)
    sheet(m, g, EARTH, 0, split, FOOT, 2.72, -.03)
    m.face(GREY, [g.p(split, y, o) for y, o in ((FOOT, -.03), (FOOT, 0), (2.72, 0), (2.72, -.03))],
           (-g.f.d[0], 0, -g.f.d[1]))
    sheet(m, g, GREY, split, end, FOOT, 2.72, 0, [g.hole(*window, GLASS, .3), g.hole(*door, DARK, .32)], WHITE)
    sash(m, g, *window, -.29)
    g.block(m, GREY, split, door[0], FOOT, -.88, -.05, .05)
    g.block(m, GREY, door[1], end, FOOT, -.88, -.05, .05)
    if m.full:
        s0, s1, low, high = door
        g.block(m, shade(DARK, 1.2), s0 + .1, s1 - .1, low + .15, low + .95, -.32, -.29)
        g.block(m, shade(DARK, 1.2), s0 + .1, s1 - .1, low + 1.1, high - .15, -.32, -.29)
        lathe(m, PLASTIC, g.at(end - 3.3, .12), g.y + 1.64, [(.02, 0), (.09, .05), (.09, .15), (.02, .2)], 10)
    g.block(m, CONCRETE, end - 4.35, end - 2.5, FOOT, -.85, .02, .55)
    g.block(m, CONCRETE, end - 4.35, end - 2.2, FOOT, -1.0, .5, .95)
    m.deck(.5, (*g.at(end - 4.3, .4), Y - .85), (*g.at(end - 2.55, .4), Y - .85))


def yard_sides(m, west, north):
    """guess: plain brick, five windows and a door to the yard, no opening to the north."""
    spots = (2.0, 5.2, 8.4, 14.6, 18.6)
    door = (11.0, 12.0, -.95, 1.6)
    holes = [west.hole(s, s + 1.1, 0, 1.75, GLASS, .2) for s in spots] + [west.hole(*door, DARK, .25)]
    sheet(m, west, RED, 0, LONG, -1.1, 2.91, 0, holes, WHITE)
    sheet(m, west, STONE, 0, LONG, FOOT, -1.1, .04)
    m.face(STONE, [west.p(s, -1.1, o) for s, o in ((0, 0), (LONG, 0), (LONG, .04), (0, .04))], (0, 1, 0))
    for s in spots:
        sash(m, west, s, s + 1.1, 0, 1.75, -.19, 1.25)
        west.block(m, CONCRETE, s - .06, s + 1.16, -.06, .022, -.05, .07)
    west.block(m, CONCRETE, door[0] - .2, door[1] + .2, FOOT, -.96, .02, .9)
    cornice(m, west, 0, LONG)
    sheet(m, north, RED, 0, DEEP, -.85, 2.72)
    sheet(m, north, STONE, 0, DEEP, FOOT, -.85, .04)
    m.face(STONE, [north.p(s, -.85, o) for s, o in ((0, 0), (DEEP, 0), (DEEP, .04), (0, .04))], (0, 1, 0))


def fence(m, f, grade):
    """Grey profiled sheets 1.4 m high that go on along the street line."""
    o, count = -.3, 9
    for k in range(count):
        s0, s1 = LONG + .02 + 2.0 * k, LONG + 2.0 + 2.0 * k
        low = grade(*f.at((s0 + s1) / 2, o)) - Y
        f.block(m, FENCE, s0, s1, low - .15, low + 1.35, o - .015, o + .015)
        for j in range(8) if m.full else ():
            f.block(m, shade(FENCE, 1.06), s0 + .25 * j + .03, s0 + .25 * j + .13, low - .1, low + 1.34, o, o + .035)
        f.block(m, shade(FENCE, .7), s1 - .04, s1 + .04, low - .5, low + 1.3, o - .1, o - .02)
    f.solid(m, LONG, LONG + 2.0 * count, -3.5, 0, o - .1, .26)


def build(m, grade):
    street, south, west, north = place()
    front(m, street)
    south_side(m, south, grade)
    yard_sides(m, west, north)
    roof(m, street, south, north, DEEP)
    gas(m, street, south, WINDOWS[-1][1])
    neighbour(m, grade, Y)
    fence(m, street, grade)
    foot_of_post = street.at(10.0, 5.4)
    lamp_post(m, foot_of_post, grade(*foot_of_post), street.f.n)
    m.round_solid(foot_of_post, .3, grade(*foot_of_post) - .5, Y + 6)
    if m.full:
        floor(m, street, grade, 'floor_stone_plinth__7e7c77', -GAP - 1.5, LONG + 18, .1, 1.9, .03, 1.5)
        weeds(m, street, grade)
        post_numbers(m, foot_of_post, grade(*foot_of_post), street.f.n)
    for f in (street, south, west, north):
        f.solid(m, 0, f.length, FOOT, 3)
    keep_clear(m, grade, [street.at(s, o) for s, o in ((-12, .2), (LONG, .2), (LONG, 9), (-12, 9))])
    keep_clear(m, grade, [street.at(s, o) for s, o in ((-GAP, -9), (0, -9), (0, .2), (-GAP, .2))])


SIGHTS = {'lesi-4': Sight('Цегляний будинок на вулиці Лесі Українки, 4', WAY, build, replaces=(WAY,), reach=45)}
