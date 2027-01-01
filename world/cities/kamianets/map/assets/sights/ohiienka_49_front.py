"""The street front of Ohiienka street 49: two pavilions, the wall between them, its balcony, awnings, steps and pipes."""
import math

from ohiienka_49_kit import (BOARDS, GROOVE, IRON, PINK, PLINTH, RED, RISER, SHUTTER, SOFFIT, STEP, STRING, TILE_DARK, TILE_RED,
                             WHITE, ZINC, Wall, courses, fall, keystone, plate, run, shutter, slab, wall, window)
from shevchenka_17_kit import spiral, wire

# Ends of the pavilions, the whole front, how far the middle steps back.
A, B, WIDTH, G = 3.95, 18.55, 22.66, .73
CORNICE = [(0, 8.38), (.05, 8.4), (.05, 8.5), (.08, 8.52), (.08, 8.6), (.02, 8.64), (.02, 8.76), (.1, 8.8), (.2, 8.85),
           (.32, 8.89), (.34, 8.97), (.38, 9.0)]
CLEAN = [(0, 4.16), (.145, 4.2), (.145, 4.42), (.19, 4.45), (.19, 4.51), (0, 4.54)]    # the renewed string on the right
# left end, right end, depth of the wall, height of the foot of each pilaster upstairs
PILASTERS = ((.2, 1.03, 0, 4.75), (2.64, 3.5, 0, 4.75), (A, 4.88, -G, 4.75), (6.98, 7.86, -G, 4.75), (9.72, 10.57, -G, 4.93),
             (12.01, 12.95, -G, 4.93), (14.84, 15.66, -G, 4.93), (17.7, 18.42, -G, 4.93), (18.93, 19.78, 0, 4.93),
             (21.34, 22.16, 0, 4.93))
WINDOWS = ((1.95, 0), (5.76, -G), (9.1, -G), (13.6, -G), (16.88, -G), (20.57, 0))
DOOR = 11.32


def front(m, f):
    upstairs(m, f)
    downstairs(m, f)
    returns(m, f)
    balcony(m, f)
    awnings(m, f)
    steps(m, f)
    if m.full:
        pipes(m, f)
        for s in (.52, 19.35):
            holder(m, f, s)


def upstairs(m, f):
    """Red wall, white pilasters, seven openings under flat arches."""
    for a, b, o in ((0, A, 0), (A, B, -G), (B, WIDTH, 0)):
        holes = [window(m, f, s, 5.48, 1.2, 2.14, o) for s, depth in WINDOWS if a < s < b and depth == o]
        if a < DOOR < b:
            holes.append(window(m, f, DOOR, 4.8, 1.36, 2.84, o, .74, middle=True, sill=None))
        wall(m, f, RED, a, b, 4.2, 9.0, holes, o)
    for a, b, o, foot in PILASTERS:
        plate(m, f, WHITE, a, b, foot, 8.4, o, o + .05)
        if m.full:                                          # the cornice breaks forward over each of them
            run(m, f, WHITE, a - .06, b + .06, [(q + .06, y) for q, y in CORNICE[:-1]] + [(.38, 9.0)], o)
    for a, b, o in ((.2, 3.5, 0), (A, 7.86, -G)):            # the white band under the first two windows
        plate(m, f, WHITE, a, b, 4.47, 4.75, o, o + .05)
    if m.full:
        for a, b in ((A, 4.88), (6.98, 7.86)):
            run(m, f, WHITE, a, b, [(.05, 5.3), (.075, 5.32), (.075, 5.36), (.05, 5.38)], -G)


def downstairs(m, f):
    """Pink cut courses, shutters under white consoles, a string at the sills, a stone plinth. Dark boards of the cafe right."""
    middle = [(5.72, 1.22, .48, 3.33), (9.16, 1.22, 1.29, 3.32), (11.37, 1.22, 1.29, 3.32), (13.58, 1.22, 1.29, 3.32),
              (16.97, 1.36, .72, 3.33)]
    groups = ((0, A, 0, [(1.97, 1.64, .1, 3.33)]), (A, B, -G, middle), (B, WIDTH, 0, [(20.63, 1.6, .1, 3.35)]))
    for a, b, o, doors in groups:
        wall(m, f, GROOVE if m.full else PINK, a, b, f.foot, 4.2, [shutter(m, f, *door, o) for door in doors], o)
        edges = [a, *(q for s, wide, *_ in doors for q in (s - wide / 2 - .05, s + wide / 2 + .05)), b]
        for k in range(0, len(edges), 2):
            s0, s1 = edges[k], edges[k + 1]
            if s0 >= 17.6:
                planks(m, f, s0, s1, o)
            else:
                courses(m, f, PINK, s0, s1, o, k > 0, k < len(edges) - 2)
        if m.full:
            plate(m, f, PINK, a, b, 3.94, 4.14, o, o + .035)
        for s, wide, low, high in doors:
            if s < 6:                                       # under the red awnings only their feet are seen
                keystone(m, f, WHITE, PINK, s, wide / 2 + .05, o, awning=3.68)
            elif s < 15:
                keystone(m, f, WHITE, PINK, s, wide / 2 + .05, o)
        low = [a, *(q for s, wide, y, _ in doors if y < 1 for q in (s - wide / 2 - .05, s + wide / 2 + .05)), b]
        for s0, s1 in zip(low[::2], low[1::2]):
            run(m, f, PLINTH, s0, s1, [(.07, f.foot), (.07, .4), (0, .43)], o)
            if s0 < 17.6 and m.full:
                plate(m, f, PINK, s0, s1, .45, 1.13, o, o + .03)
                run(m, f, WHITE if o else STRING, s0, s1, [(0, 1.14), (.07, 1.16), (.09, 1.22), (.07, 1.28), (0, 1.3)], o)
    for s in (9.16, 11.4, 13.58) if m.full else ():          # white plates over the vents of the cellar
        plate(m, f, WHITE, s - .5, s + .5, .58, .95, -G + .03, -G + .06)
        plate(m, f, WHITE, s - .43, s + .43, .64, .89, -G + .06, -G + .075)
    run(m, f, WHITE, 15.25, B, CLEAN, -G)
    run(m, f, WHITE, B - .19, WIDTH + .02, CLEAN)
    if m.full:                                              # over the dark awning: a console, blocks on the string
        slab(m, f, WHITE, [(20.45, 3.8), (20.81, 3.8), (20.87, 4.17), (20.39, 4.17)], 0, .07)
        for s, o in ((16.97, -G), (20.63, 0)):
            plate(m, f, WHITE, s - .33, s + .33, 4.23, 4.4, o + .1, o + .17)


def planks(m, w, s0, s1, o=0.0):
    """Dark horizontal boards."""
    count = 14 if m.full else 1
    rows = [(out, .44 + 3.12 * (k + up) / count) for k in range(count) for up, out in ((0, .065), (1, .045))]
    run(m, w, BOARDS, s0, s1, [(0, .44), *rows, (0, 3.57)], o)


def returns(m, f):
    """The short sides of both pavilions."""
    left, right = Wall(f.at(A, 0), f.at(A, -G), f.y, f.foot), Wall(f.at(B, -G), f.at(B, 0), f.y, f.foot)
    for w in (left, right):
        wall(m, w, PINK, 0, G, f.foot, 4.2)
        wall(m, w, RED, 0, G, 4.2, 9.0)
        run(m, w, PLINTH, 0, G, [(.05, f.foot), (.05, .4), (0, .43)])
    courses(m, left, PINK, 0, G - .04)
    planks(m, right, .05, G)
    if m.full:
        run(m, left, STRING, 0, G, [(0, 1.14), (.07, 1.16), (.09, 1.22), (.07, 1.28), (0, 1.3)])
    run(m, right, WHITE, .13, G, CLEAN)


def balcony(m, f):
    """A slab on three curled brackets with a cast railing."""
    s0, s1, o0, o1, low, top = 9.86, 12.76, -G, -G + 1.0, 4.74, 5.78
    f.block(m, IRON, s0, s1, 4.62, low, o0, o1)
    if m.full:
        f.block(m, IRON, s0 - .05, s1 + .05, 4.66, 4.71, o0, o1 + .05)
    corners = [(s0 + .04, o0), (s0 + .04, o1 - .04), (s1 - .04, o1 - .04), (s1 - .04, o0)]
    for (a, b), (c, e) in zip(corners, corners[1:]):
        for y, thick in ((top, .06), (low + .06, .04)):
            m.beam(IRON, f.p(a, y, b), f.p(c, y, e), thick)
        side = Wall(f.at(a, b), f.at(c, e), f.y, 0)
        count = round(side.length / .28)
        for k in range(count):
            baluster(m, side, side.length * (k + .5) / count, low + .08, top - .03)
    for s, o in corners[1:3]:
        m.beam(IRON, f.p(s, low, o), f.p(s, top + .03, o), .07)
    for s in (s0 + .15, DOOR, s1 - .15) if m.full else ():
        w = Wall(f.at(s, o0), f.at(s, o1), f.y, 0)
        m.beam(IRON, w.p(0, 4.6), w.p(.92, 4.6), .05)
        m.beam(IRON, w.p(.02, 4.05), w.p(.02, 4.6), .05)
        for points in ([(.02, 4.1), (.2, 4.14), (.4, 4.28), (.56, 4.46), (.8, 4.56)], spiral(.2, 4.4, .16, 1, 0),
                       spiral(.66, 4.44, .13, -1, 90),
                       spiral(.09, 4.0, .08, 1, 90, 1)):
            wire(m, w, IRON, points, 0, .035)


def baluster(m, w, s, y0, y1):
    """One cast baluster: a flower on top, a wide loop in the middle, a small one at the foot."""
    high = y1 - y0
    if not m.full:
        m.beam(IRON, w.p(s, y0), w.p(s, y1), .07)
        return
    loop = lambda y, a, b, n=8: [(s + a * math.cos(2 * math.pi * k / n),
                                  y + b * math.sin(2 * math.pi * k / n)) for k in range(n + 1)]
    for k in (-1, 1):
        wire(m, w, IRON, [(s + k * .035, y0), (s + k * .035, y1)], 0, .018)
    for y, a, b in ((.88, .085, .07), (.47, .1, .1), (.17, .07, .09)):
        wire(m, w, IRON, loop(y0 + high * y, a, b), 0, .042)
    for y, a in ((.88, .045), (.47, .05), (.66, .05), (.31, .05)):
        ring = [w.p(*p, 0) for p in loop(y0 + high * y, a, a * .8, 6)[:-1]]
        for sign in (1, -1):
            m.face(IRON, ring, tuple(sign * q for q in w.f.out))


def awnings(m, f):
    """Metal tiles over the doors: red ones on the left, dark ones on the right, those run on round the southern corner."""
    wedge(m, f, TILE_RED, -.05, A, 0, .97, 4.08, 3.68)
    wedge(m, f, TILE_RED, A, 8.05, -G, .97, 4.09, 3.68, .85)
    top, low, out, far, back = 3.92, 3.6, .97, WIDTH + .97, -2.1
    wedge(m, f, TILE_DARK, 15.75, B, -G, out, top + G * (top - low - .05) / out, low, ends='left')
    wedge(m, f, TILE_DARK, B, WIDTH, 0, out, top, low, ends='')    # one slope with the piece before
    fall(m, f, TILE_DARK, [(WIDTH, top, 0), (far, low + .05, out), (WIDTH, low + .05, out)])
    fall(m, f, TILE_DARK, [(WIDTH, top, 0), (WIDTH, top, back), (far, low + .05, back), (far, low + .05, out)])
    fall(m, f, SOFFIT, [(WIDTH, low, back), (far, low, back), (far, low, out), (WIDTH, low, out)])
    d, n = f.f.d, f.f.out
    m.face(TILE_DARK, [f.p(WIDTH, low, out), f.p(far, low, out), f.p(far, low + .05, out), f.p(WIDTH, low + .05, out)], n)
    m.face(TILE_DARK, [f.p(far, low, back), f.p(far, low, out), f.p(far, low + .05, out), f.p(far, low + .05, back)],
           (d[0], 0, d[1]))
    m.face(SOFFIT, [f.p(WIDTH, low, back), f.p(far, low, back), f.p(far, low + .05, back), f.p(WIDTH, top, back)],
           tuple(-k for k in n))
    m.beam(IRON, f.p(far - .08, f.foot, back + .1), f.p(far - .08, low, back + .1), .09)
    if m.full:
        for k in range(1, 12):
            o = out - .02 - (out - back) * k / 12
            start = WIDTH + max(0, o)
            m.beam(TILE_DARK, f.p(start, top + (low + .05 - top) * (start - WIDTH) / .97 + .01, o), f.p(far, low + .06, o),
                   .045, .03)


def wedge(m, f, mat, s0, s1, back, out, top, low, hip=0.0, ends='both'):
    """A lean-to awning: tiles above, a flat ceiling, boarded `ends` where they are free: both, left or none.
    `hip`: how much shorter the right end is at the wall."""
    d, n, edge = f.f.d, f.f.out, low + .05
    fall(m, f, mat, [(s0, top, back), (s1 - hip, top, back), (s1, edge, out), (s0, edge, out)])
    fall(m, f, SOFFIT, [(s0, low, back), (s1, low, back), (s1, low, out), (s0, low, out)])
    m.face(mat, [f.p(s0, low, out), f.p(s1, low, out), f.p(s1, edge, out), f.p(s0, edge, out)], n)
    if ends:
        m.face(SOFFIT, [f.p(s0, low, back), f.p(s0, low, out), f.p(s0, edge, out), f.p(s0, top, back)], (-d[0], 0, -d[1]))
    if ends == 'both':
        m.face(mat, [f.p(s1 - hip, top, back), f.p(s1, edge, out), f.p(s1, low, back)],
               (d[0], .3 if hip else 0, d[1]))
        m.face(SOFFIT, [f.p(s1, low, back), f.p(s1, low, out), f.p(s1, edge, out)], (d[0], 0, d[1]))
    count = int((s1 - s0) / .22) if m.full else 0
    for k in range(count):                                  # the waves of the tiles
        s = s0 + (s1 - s0) * (k + .5) / count
        t = min(1, (s1 - s) / hip) if hip else 1
        up = (out + (back - out) * t, edge + (top - edge) * t)
        m.beam(mat, f.p(s, up[1] + .01, up[0]), f.p(s, edge + .01, out + .015), .07, .035)


def steps(m, f):
    """Low tiled steps before both doors of the middle and the threshold slabs of the pavilions."""
    foot = f.foot
    for s0, s1, o, y in ((A, 7.05, .05, .46), (A, 7.35, .36, .3), (A - .1, 7.65, .66, .15), (15.95, B, .05, .7),
                         (15.7, B, .36, .53),
                         (15.4, B, .67, .36), (15.12, B, .98, .18), (1.1, 2.84, .16, .09), (19.78, 21.48, .16, .09)):
        inner = -G if o < .1 else 0 if o < .2 else -G + .3
        f.block(m, STEP, s0 + .02, s1 - .02, foot, y, inner, o)
    for s, y, half in ((5.6, .46, 1.65), (16.95, .7, 1.6)):
        m.deck(half, (*f.at(s, 1.15), f.y), (*f.at(s, .0), f.y + y), (*f.at(s, -G), f.y + y))


def pipes(m, f):
    """Zinc downpipes in both corners of the middle and at both ends, a thin riser."""
    head = lambda s, o: f.block(m, ZINC, s - .11, s + .11, 8.72, 8.98, o - .1, o + .12)
    for s, o in ((-.42, .3), (4.33, -.33), (18.1, -.33), (23.05, .3)):
        head(s, o)
    f.tube(m, ZINC, [(-.42, 8.75, .3), (-.42, 8.5, .3), (-.1, 8.1, .12), (-.1, 4.75, .12), (-.28, 4.45, .26), (-.28, 3.5, .26),
                     (-.12, 3.3, .13),
                     (-.12, .12, .13)], .11)
    f.tube(m, ZINC, [(4.33, 8.75, -.33), (4.33, 8.5, -.33), (4.12, 8.1, -.56), (4.12, 4.75, -.56), (4.3, 4.45, -.45),
                     (4.3, 4.1, -.45)], .1)
    f.tube(m, RISER, [(18.1, 8.75, -.33), (18.1, 8.5, -.33), (18.36, 8.2, -.56), (18.36, 4.8, -.56), (18.12, 4.5, -.42),
                      (18.12, 4.1, -.42)], .1)
    f.tube(m, ZINC, [(23.05, 8.75, .3), (23.05, 8.5, .3), (22.76, 8.0, .1), (22.76, 4.8, .1), (22.9, 4.5, .25),
                     (22.9, 3.8, .25)], .11)
    f.tube(m, RISER, [(7.95, .3, -G + .12), (7.95, 3.7, -G + .12)], .04)
    f.block(m, SHUTTER, 15.55, 16.1, 2.85, 3.3, -G + .12, -G + .42)    # the air conditioner in its cage
    for k in range(9):
        m.beam(IRON, f.p(15.35 + .11 * k, 2.72, -G + .52), f.p(15.35 + .11 * k, 3.42, -G + .52), .018)
    for y in (2.72, 3.42):
        m.beam(IRON, f.p(15.33, y, -G + .52), f.p(16.25, y, -G + .52), .025)
        for s in (15.33, 16.25):
            m.beam(IRON, f.p(s, y, -G), f.p(s, y, -G + .53), .025)


def holder(m, f, s):
    """An old wrought holder of wires on a corner pilaster."""
    for y in (7.86, 8.28):
        m.beam(IRON, f.p(s - .22, y, .16), f.p(s + .3, y, .16), .035)
        m.beam(IRON, f.p(s, y, .04), f.p(s, y, .17), .035)
    m.beam(IRON, f.p(s, 7.8, .16), f.p(s, 8.32, .16), .045)
    for side, y in ((1, 8.14), (1, 7.98), (-1, 8.07)):
        wire(m, f, IRON, spiral(s + side * .13, y, .1, side, 0, 1.2, 8), .16, .025)
