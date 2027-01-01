"""Barracks of the fortress (18th-19th century) over the canyon of the Smotrych, way 274565317.

A west range on the edge of the canyon with four towers before it, a pavilion at each end and a raised block in the
middle; a cross range from there to the pavilion with the passage; a wing behind it on the street.
Facts from photographs (ref/barracks): from the courts three storeys in the pavilions and two in the ranges, ochre
plaster on rubble, pale string courses and frames (05, 12, 13); from the canyon a basement and a leaning rubble foot more,
bare stone (06, 10, 11, 15). Passage pavilion: five axes, the arch in the middle one, a door left of it, barred windows and a
ladder right of it, four chimneys and a wooden vent (02, 13). Canyon: pavilions of three axes, ranges of five and four with
one row walled up, towers of one axis, the two staircase towers with windows between the floors (06, 11, 15). The raised
block has gables to the north and south and a lean-to on the south (04, 11). Corrugated sheets, red-brown tin on the
south pavilion; the north one has a single ridge up to its pediment (06, 15). The west end of the north court front has
smaller, closer windows over grey patched plaster (04). Scale: the passage front is 27.9 m on the map, so one storey is
3.9 m and the eaves are at 12.4 m.
guess: the south side of the cross range, the court side of the west range, the north front of the passage pavilion under
its first floor, the wing by the street but for its south side, FLOOR (26 m of the map; needs the level courts of the pads).
"""
import math

from fortress_barracks_parts import (BRICK, DARK, FLOOR, FOOT, GREY, HIGH, IRON, LEAN, OCHRE, OCHRE_GREY, OCHRE_LOW, PALE,
                                     PATCHY, RUST, STACK, STONE, STRING, TIN, UPPER, VAULT, Facade, corner, cornice, even,
                                     front, meet, moulding, pipe)
from fortress_barracks_plan import BLOCK, CROSS, INN, JOIN, NORTH, NPAV, OUT, P, PASS, SOUTH, SPAV, WAY, WING, side
from fortress_barracks_roofs import chimney, gable, lean_to, roof, step
from sight_kit import UP, Frame, Hole, Sight, lathe

LOW, TOWER = 7.7, 7.95                                    # eaves of the ranges and of the towers
PATH = 'floor_stone_plinth__9d978c'
YELLOW = [(STRING, OCHRE_LOW), (LOW, OCHRE)]
TALL = [(STRING, OCHRE_LOW), (UPPER, OCHRE), (HIGH, OCHRE)]
BARE = [(STRING, FOOT), (UPPER, STONE), (HIGH, STONE)]
SEAM = 21.3                                               # of the two halves of the north front of the cross range


def canyon(m, grade):
    """The front to the canyon: pavilions, ranges and the raised block on one leaning foot."""
    lines = [side(NPAV, 3), side(NPAV, 0), (OUT(456.8), OUT(BLOCK[0])), side(SPAV, 0), side(SPAV, 1)]
    spots = [Frame(a, b).at(s, 1.5) for a, b in lines for s in (-8, -4, 0, 4, 8)]
    base = min(grade(*p) for p in spots) - FLOOR - 1.0
    wall = lambda a, b, bands: Facade(m, grade, a, b, bands, LEAN, base)
    three = lambda f: even(3, f.f.length, 3.4)
    north = wall(*lines[0], BARE)
    north.row('T', three(north), 'ege').row('U', three(north), 'eee')
    north.row('G', three(north), 'ebe').row('B', three(north), 'e-e').build()
    west = wall(*lines[1], BARE)
    west.row('T', three(west), 'eee').row('U', three(west), 'gee').row('G', three(west), 'eee')
    west.row('B', three(west), 'eee').build()
    a = wall(*lines[2], [(STRING, FOOT), (LOW, STONE)])
    places = [u - (456.8 + BLOCK[0]) / 2 for u in (464.2, 467.3, 470.4, 473.5, 476.6)]
    for key, states in (('U', 'egbeg'), ('G', 'eebee'), ('B', 'eebee')):
        a.row(key, places, states)
    a.build()
    block = wall(OUT(BLOCK[0]), OUT(BLOCK[1]), [(STRING, FOOT), (UPPER, STONE), (HIGH, OCHRE_GREY)])
    for key, states in (('T', 'eeg'), ('U', 'eee'), ('G', 'eee'), ('B', 'ebe')):
        block.row(key, (-3.4, 0, 3.4), states)
    block.build()
    b = wall(OUT(BLOCK[1]), OUT(518.5), [(STRING, FOOT), (LOW, STONE)])
    places = [u - (BLOCK[1] + 518.5) / 2 for u in (502.2, 505.8, 509.4, 513.0)]
    for key, states in (('U', 'eebe'), ('G', 'gebe'), ('B', 'eebe')):
        b.row(key, places, states)
    b.build()
    west2, south = wall(*lines[3], BARE), wall(*lines[4], BARE)
    west2.row('T', three(west2), 'eee').row('U', three(west2), 'eee')
    west2.row('G', three(west2), 'eee').row('B', three(west2), 'eee').build()
    south.row('T', three(south), 'eee').row('U', three(south), 'eeg')
    south.row('G', three(south), 'ebe').row('B', three(south), 'eee').build()
    east, inner = Facade(m, grade, *side(SPAV, 2), TALL, base=base), Facade(m, grade, *side(NPAV, 2), TALL, base=base)
    four, court = even(4, east.f.length, 2.6), even(3, inner.f.length, 3.4)
    east.row('T', four, 'egee').row('U', four, 'geee').row('G', four, 'erdr').build().flakes(9, 4, .4, 3)
    inner.row('T', court, 'eeg').row('U', court, 'ege').row('G', court, 'rde').build().flakes(9, 5, .4, 3)
    for w1, w2, p, mats in ((north, west, P[25], (FOOT, FOOT)), (inner, north, P[24], (OCHRE_LOW, FOOT)),
                            (west2, south, P[3], (FOOT, FOOT)), (south, east, P[4], (FOOT, OCHRE_LOW))):
        corner(m, *mats, p, w1, w2, base)
    for f, s in ((west2, west2.h - .3), (south, south.h - .4), (north, north.h - .3)):
        if m.full:
            for y0, y1 in ((HIGH - .8, STRING), (STRING, -6.0)):
                m.beam(IRON, f.at(s, y0, .22), f.at(s, y1, .22), .13)


def towers(m, grade):
    """Four towers: each three walls, a cornice and a hipped roof that runs into the slope of the range."""
    for ks, fronts, sides in (
            ((26, 27, 28, 29), [(3.0, 1.1, 2.2, 'g'), (-1.4, 1.1, 2.2, 'g')], [(5.9, 1.0, 1.35, 'e'), (-3.2, 1.0, .8, 'r')]),
            ((30, 31, 32, 33), [(4.65, 1, 2, 'g'), (.7, 1, 1.9, 'g'), (-3.3, 1, 1.9, 'g')], []),
            ((34, 35, 36, 37), [(4.65, 1, 2, 'g'), (.7, 1, 1.9, 'g'), (-3.3, 1, 1.9, 'e')],
             [(4.65, 1.1, 2, 'g'), (.7, 1.1, 1.95, 'e'), (-3.3, 1.1, 1.95, 'g')]),
            ((38, 0, 1, 2), [(5.65, .9, 1.45, 'b'), (2.8, 1, 2.35, 'e'), (-1.1, 1, 2.0, 'e')], [])):
        line = [P[k] for k in ks]
        for k in range(3):
            f = Facade(m, grade, line[k], line[k + 1], [(-5.0, FOOT), (TOWER, STONE)])
            for y, w, h, state in (fronts if k == 1 else sides if k == 2 else ()):
                f.add(0.0 if k == 1 else -.8, y, w, h, state)
            f.build()
        cornice(m, line, TOWER, deep=.55)
        foot = min(grade(*p) for p in line) - FLOOR - 1.0
        if foot < -6:
            moulding(m, FOOT, line, foot, -5.4, .22)
        deep = Frame(line[1], line[2]).n
        ring = [(line[1][0] - deep[0] * 10.5, line[1][1] - deep[1] * 10.5), line[1], line[2],
                (line[2][0] - deep[0] * 10.5, line[2][1] - deep[1] * 10.5)]
        roof(m, ring, TOWER, .36, gables=(3,))
        if ks[0] == 30 and m.full:                         # the end of a stove pipe over the lowest window (06, 10, 15)
            f = Frame(line[1], line[2])
            pipe(m, f, 1.1, FLOOR - .5, -.05, .4, .25)


def upper_west(m, grade):
    """Over the west range: the ends of the pavilions with their pediments, and the raised block with its lean-to."""
    free = dict(base=LOW, solid=False)
    (nw, ne), (sw, se) = JOIN
    for ring, open_side in (([nw, OUT(NORTH), INN(NORTH), ne], 1), ([OUT(SOUTH), sw, se, INN(SOUTH)], 3)):
        wall = Facade(m, grade, *side(ring, 0), [(HIGH, STONE)], **free).build()
        Facade(m, grade, *side(ring, 2), [(HIGH, OCHRE)], **free).build()
        a, b = side(ring, open_side)
        Facade(m, grade, a, b, [(HIGH, OCHRE)], base=LOW - .8, solid=False).build()
        if open_side == 1:
            wide, zero0 = roof(m, NPAV, HIGH, .36, gables=(1,))
            pitch = .36 * (math.dist(NPAV[1], NPAV[2]) / 2 + .45) / (math.dist(a, b) / 2 + .45)       # one ridge (06, 15)
            body, zero = roof(m, ring, HIGH, pitch, gables=(1, 3))
            step(m, Frame(*side(NPAV, 1)), (wide, zero0, (STONE, OCHRE)), (body, zero, None))
            ridge = Frame(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), ((nw[0] + ne[0]) / 2, (nw[1] + ne[1]) / 2))
            for s, half in ((1.2 - ridge.length / 2, .5), (ridge.length / 2 + .6, .7)):
                chimney(m, ridge.at(s), ridge.d, HIGH + 2, zero - FLOOR + body.top() + .85, half, .38, STACK)
        else:                                              # it runs on into the slope of the pavilion
            body, zero = roof(m, [ring[0], OUT(525.5), INN(525.5), ring[3]], HIGH, .42, TIN, gables=(1, 3))
            y = FLOOR + HIGH                               # brick where the facing has gone (15)
            wall.f.shape(m, BRICK, [(-1.2, y - 3.6), (.2, y - 3.6), (.8, y - 2.4), (1.6, y - 1.6), (1.5, y - .85), (-.3, y - .85),
                                    (-.4, y - 1.8), (-1.1, y - 2.7)], .02)
        gable(m, Frame(a, b), OCHRE, body, zero, HIGH)
        cornice(m, [ring[0], a, b, ring[3]] if open_side == 1 else [ring[2], a, b, ring[1]], HIGH - .03)
    # The pavilions step out before the line of the range.
    for a, b in ((NPAV[1], nw), (sw, SPAV[0])):
        Facade(m, grade, a, b, [(UPPER, STONE), (HIGH, STONE)], base=STRING, solid=False).build()
    ring = [OUT(BLOCK[0]), OUT(BLOCK[1]), INN(BLOCK[1]), INN(BLOCK[0])]
    south = Facade(m, grade, *side(ring, 1), [(HIGH, OCHRE)], base=LOW - .8, solid=False).build()
    south.flakes(5, 9, 10.8, 11.6)
    east = Facade(m, grade, *side(ring, 2), [(HIGH, OCHRE)], base=LOW - .8, solid=False)
    east.add(-3.6, 10.05, 1.0, 1.2, 'e').add(3.1, 9.45, 1.0, 1.9, 'e').build().flakes(6, 8, 10.2, 11.6, BRICK)
    north = Facade(m, grade, *side(ring, 3), [(HIGH, OCHRE_GREY)], base=LOW - .8, solid=False)
    for s, state in ((-1.9, 'e'), (.5, 's'), (2.9, 's')):
        north.add(s, 10.4, 1.0, 1.2, state)
    north.build()
    body, zero = roof(m, ring, HIGH, .47, gables=(1, 3))
    gable(m, south.f, OCHRE, body, zero, HIGH)
    gable(m, north.f, BRICK, body, zero, HIGH, BRICK)
    cornice(m, ring, HIGH, closed=True)
    moulding(m, PALE, side(ring, 0), UPPER - .2, UPPER, .09)
    east.f.block(m, BRICK, -.7, .3, FLOOR + 9.6, FLOOR + 14.6, .02, .75)
    lean_to(m, south.f)


def courts(m, grade):
    """Court fronts of the two ranges: ochre plaster, two storeys."""
    line = Frame(P[20], P[21])
    at = lambda s: line.at(s - line.length / 2)
    east, west = (Facade(m, grade, at(a), at(b), bands) for a, b, bands in (
        (0, SEAM, YELLOW), (SEAM, line.length, [(4.75, PATCHY), (LOW, OCHRE_LOW)])))
    places = [s - east.h for s in (2.0, 6.3, 10.6, 14.9, 19.2)]                  # 04: a wide and a close rhythm
    east.row('U', places, 'egeee').row('G', places, 'r-er-').build().flakes(8, 1, .5, 3)
    places = [s - SEAM - west.h for s in (23.4, 26.1, 28.8, 31.5, 34.2, 36.9)]
    west.row('H', places, 'egeeee').row('G', places, '-er-e-').build().flakes(9, 5, .5, 4.2, OCHRE_LOW).flakes(9, 8, .5, 4.2)
    for s in (22.0, 24.75, 27.45, 30.15, 32.85, 35.55, 38.2):
        line.block(m, PALE, s - line.length / 2 - .2, s - line.length / 2 + .2, FLOOR + 5.0, FLOOR + LOW - .6, -.05, .1)
    south = Facade(m, grade, P[7], P[8], YELLOW)
    places = even(9, south.f.length, 2.6)
    south.row('U', places, 'eegeeegee').row('G', places, 'rerdrrere').build().flakes(16, 2, .5, 3)
    for a, b, seed in ((P[21], P[22], 3), (P[6], P[7], 6)):
        f = Facade(m, grade, a, b, YELLOW)
        places = even(6, f.f.length, 2.4)
        f.row('U', places, 'eegeee').row('G', places, 'redrer').build().flakes(12, seed, .5, 3)
    for line in ((P[20], P[21], P[22]), (P[6], P[7], P[8])):
        cornice(m, line, LOW, deep=.65)
    for line in ((OUT(NORTH), OUT(BLOCK[0])), (OUT(BLOCK[1]), OUT(SOUTH))):
        cornice(m, line, LOW, deep=.65)
    # Where the pavilions step out of the line of the west range.
    Facade(m, grade, P[22], P[23], TALL).build()
    Facade(m, grade, P[5], P[6], TALL).build()


def passage(m, grade):
    """The pavilion with the arched passage; both fronts have the arch in the middle of five axes."""
    front_wall, back_wall = Frame(*side(PASS, 1)), Frame(*side(PASS, 3))
    axis = meet(front_wall.c, front_wall.at(0, -1), back_wall.a, back_wall.b)          # the outline is not quite square
    skew = (axis[0] - back_wall.c[0]) * back_wall.d[0] + (axis[1] - back_wall.c[1]) * back_wall.d[1]
    for k, low in ((1, '-d-rr'), (3, 'r--re')):
        a, b = side(PASS, k)
        f = Facade(m, grade, a, b, TALL, solid=False)
        places = even(5, f.f.length, 3.15)
        f.row('T', places, 'eegee' if k == 1 else 'geeee').row('U', places, 'eeeee' if k == 1 else 'egeee')
        f.row('G', places, low)
        gate = Hole(skew if k == 3 else 0, FLOOR - .02, 2.75, 3.12, 1.35, back='open',
                    deep=math.dist(front_wall.c, axis) / 2 + .06)
        f.bands, base = f.bands[1:], f.base
        parts = ((-f.h, -2.2), (2.2, f.h))
        for s0, s1 in parts:
            mid = (s0 + s1) / 2
            piece = Facade(m, grade, f.f.at(s0), f.f.at(s1), TALL[:1], base=base)
            piece.holes = [(h[0] - mid, *h[1:]) for h in f.holes if h[1] < STRING and s0 < h[0] < s1]
            piece.build().flakes(9 if k == 1 else 5, 20 + k, .3, 3.2)
        full, m.full = m.full, True                        # open in the light model too
        m.panel(OCHRE_LOW, f.f.at(-2.2), f.f.at(2.2), FLOOR - .02, FLOOR + STRING, [gate], edge=VAULT)
        m.full = full
        f.base, f.holes = STRING, [h for h in f.holes if h[1] > STRING]
        f.build().flakes(7, 30 + k, 4.4, 11, PALE)
        if k == 1:
            front(m, f)
    for k in (0, 2):
        Facade(m, grade, *side(PASS, k), TALL).build()
    a, b = front_wall, back_wall
    for s in (-1, 1):                                      # sides of the passage
        m.solid(a.at(s * 1.8), b.at(skew - s * 1.8), .42, FLOOR - 1, FLOOR + 3)
    m.face(PATH, [f.p(mid + s, FLOOR + .03, .3) for f, mid in ((a, 0), (b, skew)) for s in (-1.37, 1.37)], UP)
    body, zero = roof(m, PASS, HIGH, .47)
    crown = zero - FLOOR + body.top()
    ridge = Frame(((a.a[0] + b.b[0]) / 2, (a.a[1] + b.b[1]) / 2), ((a.b[0] + b.a[0]) / 2, (a.b[1] + b.a[1]) / 2))
    for s, half in ((-7.2, .42), (-2.2, .32), (2.9, .32), (7.6, .85)):
        chimney(m, ridge.at(s, .6), ridge.d, HIGH + 2, crown + 1.05, half, .36)
    if m.full:                                             # the wooden vent on the ridge
        ridge.block(m, GREY, .1, 1.5, FLOOR + crown - .7, FLOOR + crown + .75, -.1, 1.1)
        for s, y0, y1 in ((-.1, .75, 1.25), (.8, 1.25, .75)):
            m.beam(DARK, ridge.p(s, FLOOR + crown + y0, .5), ridge.p(s + .95, FLOOR + crown + y1, .5), 1.6, .06)


def wing(m, grade):
    """The wing on the street: two storeys, the lower one mostly behind the bank."""
    for a, b, n, seed in ((P[11], P[12], 4, 41), (P[12], P[14], 5, 42), (P[14], P[15], 2, 43), (P[15], P[16], 3, 44),
                          (P[16], P[17], 2, 45)):
        f = Facade(m, grade, a, b, YELLOW)
        places = even(n, f.f.length, 2.1)
        f.row('U', places, 'eegee'[:n]).row('G', places, 'errer'[:n]).build().flakes(4, seed, 4.6, 6.6)
    cornice(m, (P[11], P[12], P[14], P[15], P[16], P[17]), LOW, deep=.65)
    roof(m, WING, LOW, .47, gables=(0,))
    f = Frame(P[16], P[13])
    deep = lambda p: (p[0] - f.n[0] * -4.4, p[1] - f.n[1] * -4.4)
    roof(m, [P[15], deep(P[16]), deep(P[13]), P[14]], LOW, .464, gables=(1,))
    f = Frame(P[11], P[12])                                # one grey chimney, a rusty flue nearer to the pavilion (02, 05)
    chimney(m, f.at(-.4, -4.6), f.d, LOW + 1.4, LOW + 3.4, .55, .4, STACK)
    if m.full:
        lathe(m, RUST, f.at(-3.4, -4.0), FLOOR + LOW + 1.5, [(.13, 0), (.13, 2.0), (.24, 2.02), (.24, 2.2), (.02, 2.32)], 9)


def roofs(m):
    """Roofs of the pavilions and the ranges, their chimneys."""
    body, zero = roof(m, SPAV, HIGH, .36, TIN)
    f, c = Frame(*side(SPAV, 0)), tuple(sum(p[k] for p in SPAV) / 4 for k in (0, 1))
    for s, o in ((-3, -1), (1.5, .5), (3.2, 1.2)):
        at = (c[0] + f.d[0] * s + f.n[0] * o, c[1] + f.d[1] * s + f.n[1] * o)
        chimney(m, at, f.d, HIGH + 1.6, zero - FLOOR + body.top() + 1.0, .45, .4)
    for ring in (NPAV, SPAV):
        cornice(m, ring, HIGH, closed=True)
        moulding(m, PALE, ring, UPPER - .2, UPPER, .09, closed=True)
    for u0, u1 in ((NORTH, BLOCK[0]), (BLOCK[1], SOUTH)):
        roof(m, [OUT(u0), OUT(u1), INN(u1), INN(u0)], LOW, .4, gables=(1, 3))
    body, zero = roof(m, CROSS, LOW, .4, gables=(0, 2))
    n = Frame(P[20], P[21])
    for s, o, w, h in ((-9, -1.8, .8, 2.2), (-1, -2.4, .7, 2.6), (3, -1.2, .9, 1.4), (12, -2.6, .9, 2.8), (15, -1.4, .8, 2.0)):
        spot = lambda a, b: (*n.at(s + a, o + b),)
        ring = [spot(*q) for q in ((-w / 2, 0), (w / 2, 0), (w / 2 + .3, -h), (-w / 2 + .3, -h))]
        if m.full:                                         # rusty sheets among the slate (04)
            m.face(RUST, [(x, zero + body.rise(body.inset(3, (x, z))) + .03, z) for x, z in ring], UP)
    cornice(m, PASS, HIGH, closed=True)
    moulding(m, PALE, PASS, UPPER - .2, UPPER, .09, closed=True)
    moulding(m, PALE, P, STRING - .22, STRING, .09, closed=True, skip=(0, 20, 27))
    moulding(m, PALE, (P[20], Frame(P[20], P[21]).at(SEAM - Frame(P[20], P[21]).length / 2)), STRING - .22, STRING, .09)


def paths(m, grade):
    """Broken concrete before and behind the arch, laid on the level court (05, 13)."""
    for k, line in ((1, [(0, .3), (.1, 6), (.5, 11), (1.6, 15), (2.4, 19)]), (3, [(0, .3), (0, 8), (-.3, 14)])):
        f = Frame(*side(PASS, k))
        for (s0, o0), (s1, o1) in zip(line, line[1:]):
            pts = [f.at(s0 - .9, o0), f.at(s0 + .9, o0), f.at(s1 + .9, o1), f.at(s1 - .9, o1)]
            m.face(PATH, [(x, max(grade(x, z), FLOOR - .5) + .03, z) for x, z in pts], UP)


def build(m, grade):
    canyon(m, grade)
    towers(m, grade)
    upper_west(m, grade)
    courts(m, grade)
    passage(m, grade)
    wing(m, grade)
    roofs(m)
    paths(m, grade)


SIGHTS = {'fortress-barracks': Sight('Казарми фортеці', WAY, build, replaces=(WAY,), reach=40)}
