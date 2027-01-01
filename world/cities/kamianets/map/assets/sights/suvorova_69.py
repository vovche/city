"""House of bare red brick at Suvorova (now Pavla Skoropadskoho) street 69, OpenStreetMap way 513932092.

Photograph a-suv-69/00 (May 2016) is the only one: it looks up the street at the south-western corner over a green shed.
A camera fitted to 45 of its points without the map, scaled by the courses of brick, comes out on the roadway 35 m south
of the house and gives a street front of at least 18.3 m; the mapped one is 20.3 m, and the mapped corner of the next
house (way 513932093, the beige one) falls beside its place in the picture. From the photograph, metres off the corner:
windows in axes at 1.36, 3.28, 5.09, 7.0 and 8.95, rusticated strips at the corner and between the first three, a canopy
from 9.6 to 13.4, a pier without teeth at 12.4, downpipes at 4.5 and 12.7, a curved attic from 0.3 to 4.6 whose left
shoulder is lower, a cornice 4.6 m over the plinth with two rows of teeth, blind windows on the south side, a hipped
roof of pale rusty tin, a concrete chimney behind its southern peak, two pipes, a capped vent, the fence of green sheets
with rhombs, which ends at the green post of an open gate level with the corner (it falls there at 4.1 m off the front).
guess: everything on the front past 13.4 m (hidden by trees; the bay of the corner repeated without its attic), the
door and the steps under the canopy, the south side past the second niche and its cellar windows, the yard side with its
cellar storey where the ground falls, the north side, the fence north of the picture, the second leaf
of the gate. Left out: the green shed and the beige house (other houses), wires, the aerial, the dish.
Outline © OpenStreetMap contributors, ODbL.
"""
from sight_kit import Hole, Sight, bush, flight, keep_clear, lathe, shade, walls
from suvorova_69_parts import (BASE, BRICK, BROWN, DARK, EAVE, FOOT, FRIEZE, GLASS, LEDGE, OAK, OVER, RAISED, ROOF,
                               STONE, TIN, ZINC, Wall, attic, blind, chimney, cornice, fence, leaf, pipe, plane, plinth,
                               quad, slope, strip, surround, window)

WAY = 513932092
ZERO = 40.0
FRAMES = {0: OAK, 1: OAK, 3: BROWN}
AXES = (1.36, 3.28, 5.09, 7.0, 8.95, 14.7, 17.03, 18.95)    # metres from the south-western corner
DOOR = (10.75, 12.15)
NICHES = (1.86, 4.83, 7.8)
PIER = (12.42, 13.38)
STEP, TOP = 1.4, 4.1                                        # height of the landing at the door, head of the door
RIDGE, HIP = 8.35, 6.5                                      # height of the ridge; how far its ends lie from the walls


def street(m, f):
    """The street front; `at` turns metres from the southern corner into metres of the wall."""
    at = lambda s: f.length - s
    holes = [window(m, f, at(c), FRAMES.get(k, DARK)) for k, c in enumerate(AXES)]
    low, high = at(DOOR[1]), at(DOOR[0])
    holes.append(Hole((low + high) / 2, f.y + STEP, high - low, TOP - STEP, back=DARK, deep=.35))
    plane(m, f, BRICK, 0, f.length, BASE, FRIEZE, 0, holes if m.full else ())
    for c in AXES:
        surround(m, f, at(c))
    strip(m, f, at(.62), f.length, (0, 1))
    strip(m, f, 0, .62, (1, 0))
    for s in (2.03, 3.97, 15.75, 17.7):
        strip(m, f, at(s + (.56 if s > 3 else .58)), at(s))
    f.block(m, RAISED, at(PIER[1]), at(PIER[0]), BASE + .01, 5.55, -.02, .15)
    door(m, f, low, high)
    canopy(m, f, at(13.4), at(9.72))
    plinth(m, f, FOOT)
    cornice(m, f, (((at(PIER[1]) - .15), at(PIER[0]) + .15),))
    attic(m, f, at)
    for s in (4.52, 12.72):
        pipe(m, f, at(s), 1.3 if s > 9 else -.2, .45)


def door(m, f, s0, s1):
    """Two panelled leaves under a light."""
    if not m.full:
        quad(m, f, DARK, s0, s1, STEP, TOP, .04)
        return
    c, rail, back = (s0 + s1) / 2, 3.55, -.33
    for a, b, y0, y1 in ((s0, s0 + .08, STEP, TOP), (s1 - .08, s1, STEP, TOP), (s0 + .08, s1 - .08, rail, rail + .1),
                         (s0 + .08, s1 - .08, TOP - .08, TOP), (c - .05, c + .05, STEP, rail)):
        f.block(m, DARK, a, b, y0, y1, back, back + .12)
    f.block(m, GLASS, s0 + .08, s1 - .08, rail + .1, TOP - .08, back, back + .03)
    for a, b in ((s0 + .17, c - .12), (c + .12, s1 - .17)):
        for y0, y1 in ((STEP + .15, STEP + .85), (STEP + 1.0, rail - .12)):
            f.block(m, shade(DARK, 1.2), a, b, y0, y1, back, back + .06)
    f.block(m, LEDGE, s0 + .004, s1 - .004, STEP - .06, STEP + .02, back, .09)
    m.beam(ZINC, f.p(c + .15, STEP + 1.0, back + .14), f.p(c + .15, STEP + 1.2, back + .14), .035)


def canopy(m, f, s0, s1):
    """A wooden canopy over the door, a tin sheet on it, two struts."""
    f.block(m, DARK, s0, s1, 4.17, 4.31, .02, 1.25)
    top = [f.p(s0 - .06, 4.43, .07), f.p(s1 + .06, 4.43, .07), f.p(s1 + .06, 4.33, 1.32), f.p(s0 - .06, 4.33, 1.32)]
    slope(m, TIN, top, f.f.n)
    m.face(shade(TIN, .8), top, (0, -1, 0))
    for s in (s0 + .2, s1 - .2) if m.full else ():
        m.beam(DARK, f.p(s, 3.45, .1), f.p(s, 4.19, 1.05), .09)
        f.block(m, DARK, s - .05, s + .05, 3.3, 4.19, .0, .12)


def south(m, f):
    """Blind windows between strips; the wall steps out over them."""
    holes = [blind(m, f, c) for c in NICHES]
    plane(m, f, BRICK, 0, f.length, BASE, FRIEZE, 0, holes if m.full else ())
    f.block(m, RAISED, .64, 9.3, 4.73, FRIEZE - .004, -.02, .05)
    for c in NICHES:
        surround(m, f, c)
    strip(m, f, 0, .64, (1, 0))
    strip(m, f, 9.3, f.length, (0, 1))
    if not m.full:
        for c in NICHES:
            quad(m, f, GLASS, c - .4, c + .4, -.1, .75, .12)
    plinth(m, f, FOOT, holes=[cellar(m, f, c) for c in NICHES])
    cornice(m, f)
    if m.full:                                              # the cut-off pipe that hangs at the corner
        f.block(m, ZINC, -.42, -.16, 5.7, 5.94, .3, .56)
        f.tube(m, ZINC, [(-.29, 5.75, .43), (-.05, 5.2, .2), (.02, 4.15, .17)], .12)


def plain_side(m, f, places, cellars=()):
    """A side to the yard: the same windows and cornice, strips at the corners only, rubble under the plinth."""
    holes = [window(m, f, c) for c in places]
    plane(m, f, BRICK, 0, f.length, BASE, FRIEZE, 0, holes if m.full else ())
    for c in places:
        surround(m, f, c)
    strip(m, f, 0, .62, (1, 0))
    strip(m, f, f.length - .62, f.length, (0, 1))
    if not m.full:
        for c in cellars:
            quad(m, f, GLASS, c - .4, c + .4, -.1, .75, .12)
    plinth(m, f, FOOT, STONE, [cellar(m, f, c) for c in cellars])
    cornice(m, f)


def cellar(m, f, c):
    """A small window of the cellar storey with a stone sill."""
    if not m.full:
        return None
    for a, b, y0, y1 in ((c - .4, c + .4, -.1, -.04), (c - .4, c + .4, .69, .75), (c - .4, c - .34, -.04, .69),
                         (c + .34, c + .4, -.04, .69), (c - .03, c + .03, -.04, .69)):
        f.block(m, DARK, a, b, y0, y1, -.17, -.1)
    f.block(m, LEDGE, c - .46, c + .46, -.18, -.102, .08, .14)
    return Hole(c, f.y - .1, .8, .85, back=GLASS, deep=.25)


def roof(m, west, side):
    """A hipped roof of tin sheets, the concrete chimney on the ridge, two pipes and a small capped vent."""
    long, wide, over, eave = west.length, side.length, OVER, ZERO + EAVE

    def q(s, t, y):                                         # s from the south, t from the street
        x, z = west.at(long - s, -t)
        return x, y, z

    sw, se = q(-over, -over, eave), q(-over, wide + over, eave)
    ne, nw = q(long + over, wide + over, eave), q(long + over, -over, eave)
    a, b = q(HIP, wide / 2, ZERO + RIDGE), q(long - HIP, wide / 2, ZERO + RIDGE)
    n, e = west.f.n, side.f.n
    slope(m, ROOF, [nw, sw, a, b], n)
    slope(m, ROOF, [se, ne, b, a], (-n[0], -n[1]))
    slope(m, ROOF, [sw, se, a], e)
    slope(m, ROOF, [ne, nw, b], (-e[0], -e[1]))
    for p, r in ((sw, a), (se, a), (ne, b), (nw, b), (a, b)) if m.full else ():
        m.beam(shade(ROOF, .8), p, r, .07)
    x, _, z = q(HIP + .5, wide / 2 + .4, 0)
    chimney(m, (x, z), west.f.d, ZERO + 7.6, ZERO + 9.47)
    for s, t, high in ((6.4, 7.62, 8.34), (6.6, 7.98, 8.69)) if m.full else ():
        x, _, z = q(s, t, 0)
        lathe(m, 'plaster_worn__b9b6ae', (x, z), ZERO + 7, [(.11, 0), (.11, high - 7)], 8)
        lathe(m, ZINC, (x, z), ZERO + high, [(.14, -.02), (.17, .04), (.17, .09), (.02, .16)], 8)
    if m.full:
        x, _, z = q(8.35, wide / 2, 0)
        lathe(m, ZINC, (x, z), ZERO + 8.2, [(.07, 0), (.07, .32), (.19, .31), (.02, .5)], 8)


def porch(m, f, grade):
    """The landing at the door and its steps down to the yard."""
    c = f.length - sum(DOOR) / 2
    foot, y = grade(*f.at(c, 2.6)), ZERO + STEP
    f.block(m, LEDGE, c - .95, c + .95, foot - ZERO - .7, STEP, .1, 1.15)
    m.deck(.95, (*f.at(c, .1), y), (*f.at(c, 1.15), y))
    run = max(.6, (y - foot) * 1.45)
    flight(m, LEDGE, f.at(c, 1.15 + run), f.at(c, 1.15), .95, grade(*f.at(c, 1.15 + run)), y, grade=grade)


def yard(m, f, grade):
    """The fence along the street, 3.7 m off its axis, with an open gate by the corner; a few bushes behind it."""
    at = lambda s, o: f.at(f.length - s, o)
    line, south_end = 4.1, -2.5
    fence(m, grade, at(south_end, line), at(-5.6, line))
    fence(m, grade, at(20.2, line), at(0, line))
    for s, side in ((0, -1), (south_end, 1)):
        leaf(m, grade, at(s, line - .1), at(s, line - 1.25), side)
    keep_clear(m, grade, [at(-2, .2), at(-2, 3.4), at(20.3, 3.4), at(20.3, .2)])
    keep_clear(m, grade, [at(-2.6, 2.4), at(-2.6, 5), at(.1, 5), at(.1, 2.4)])
    for s, o, high in ((-4.8, 2.7, 2.2), (-3.7, 1.5, 1.7), (6.6, 2.9, 1.4), (15.2, 2.8, 1.6), (18.6, 2.8, 2.0)):
        bush(m, at(s, o), high)


def build(m, grade):
    ring = walls(WAY)
    sw, nw = sorted(sorted(ring)[:2], key=lambda p: -p[1])
    ne, se = sorted((p for p in ring if p not in (sw, nw)), key=lambda p: p[1])
    west, side, east, north = (Wall(a, b, ZERO) for a, b in ((nw, sw), (sw, se), (se, ne), (ne, nw)))
    street(m, west)
    south(m, side)
    plain_side(m, east, [1.4 + 2.5 * k for k in range(8)], [2.65 + 2.5 * k for k in range(7)])
    plain_side(m, north, (2.2, 5.38, 8.56))
    roof(m, west, side)
    porch(m, west, grade)
    yard(m, west, grade)
    for f in (west, side, east, north):
        f.solid(m, 0, f.length, FOOT, 6)


SIGHTS = {'suvorova-69': Sight('Цегляний будинок на вулиці Суворова, 69', WAY, build, replaces=(WAY,), reach=30)}
