"""The cut corner of Drahomanova street 1: the door in its fluted frame, the balcony with three arches, the pierced attic."""
import math

from drahomanova_1_parts import (DIM, FOOT, GLASS, IRON, PEACH, PVC, SALMON, SHEET, STONE, WHITE, Round, arc, blocks, face,
                                 leaf_door, rail, ribbon, run, sweep)
from rolle_house_parts import BROWN
from shevchenka_17_kit import bracket, spiral

DOOR, SILL, FLOOR = 1.59, -.9, 4.55                         # middle of the corner, threshold, floor of the balcony
ARCHES = (.85, 1.59, 2.33)
STEP = 'stone_plinth__7d4038'


def corner(m, c):
    """The wall itself with its openings and what is drawn on it."""
    holes = [leaf_door(m, c, DOOR, SILL, 1.72, 4.07, 2.3)]
    if m.full:
        rail(m, c, PVC, DOOR - .79, DOOR + .79, 2.2, 2.27, -.3, -.235)
    for s in ARCHES:
        hole = c.hole(s, FLOOR, .46, 1.55, back=DIM if s == DOOR else GLASS, deep=.22)
        holes.append(Round(hole.s, hole.y, hole.w, hole.h, arch=.23, back=hole.back, deep=.22))
        n = 10 if m.full else 4
        ribbon(m, c, WHITE, arc(s, 5.87, .23, .23, steps=n), arc(s, 5.87, .31, .31, steps=n), .06, .06)
        if m.full:
            for a in (s - .23, s + .18):
                rail(m, c, BROWN, a, a + .05, FLOOR, 5.87, -.22, -.16)
            rail(m, c, BROWN, s - .18, s + .18, 5.3, 5.35, -.22, -.17)
    face(m, c, PEACH, 0, c.length, holes)
    for a, b in ((0, DOOR - 1.2), (DOOR + 1.2, c.length)):
        run(m, c, FOOT, a, b, [(.025, c.foot), (.025, .0), (0, .004)])
    frame(m, c)
    left, right = ARCHES[0] - .31, ARCHES[-1] + .31
    for a, b in ((0, left), (right, c.length), *((s + .31, q - .31) for s, q in zip(ARCHES, ARCHES[1:]))):
        run(m, c, WHITE, a, b, [(0, 5.79), (.05, 5.8), (.05, 5.87), (.02, 5.9), (0, 5.91)])
    blocks(m, c, PEACH, 0, 1, (.36, .2), 5.75)
    blocks(m, c, PEACH, c.length, -1, (.36, .2), 5.75)
    balcony(m, c)


def frame(m, c):
    """Three steps of white plaster round the door."""
    for wide, o in ((1.2, .06), (1.1, .1), (.98, .07)) if m.full else ((1.2, .08),):
        top = 3.5 - (1.2 - wide)
        inner = .838
        for a, b in ((DOOR - wide, DOOR - inner), (DOOR + inner, DOOR + wide)):
            c.block(m, WHITE, a, b, SILL - .2, 3.148, -.05, o + .004 * (wide < 1))
        c.block(m, WHITE, DOOR - wide, DOOR + wide, 3.148, top, -.05, o + .004 * (wide < 1))
    if m.full:
        c.block(m, WHITE, DOOR - 1.23, DOOR + 1.23, 3.5, 3.55, -.05, .13)
        for k in (-1, 1):
            c.block(m, WHITE, DOOR + k * 1.03 - .19, DOOR + k * 1.03 + .19, SILL - .21, SILL + .02, -.05, .125)


def balcony(m, c):
    """A slab on two scrolled brackets, square posts of plaster at its corners, bowed forged railings between them."""
    a, b, out = .4, 2.78, .75
    c.block(m, PEACH, a, b, 4.27, FLOOR - .02, -.05, out)
    for s in (a + .16, b - .16):
        c.block(m, PEACH, s - .16, s + .16, FLOOR - .03, 5.42, out - .24, out - .002)
        c.block(m, SHEET, s - .19, s + .19, 5.42, 5.45, out - .27, out + .03)
    if not m.full:
        for y in (4.65, 5.25):
            c.block(m, IRON, a + .3, b - .3, y, y + .05, out - .1, out - .05)
        return
    for s in (a + .14, b - .14):
        bracket(m, c, s, .22, 3.72, 4.275, .58)
        c.block(m, WHITE, s - .14, s + .14, 4.2, 4.272, -.05, .62)
    run(m, c, WHITE, a + .3, b - .3, [(0, 4.08), (.05, 4.1), (.07, 4.18), (.14, 4.22), (.14, 4.272)])
    c.block(m, STONE, a + .32, b - .32, FLOOR - .03, FLOOR + .025, out - .2, out + .03)
    railing(m, lambda t, y, bow: c.p(a + .34 + t, y, out - .1 + bow), b - a - .68, 13)
    for s, side in ((a + .05, -1), (b - .05, 1)):
        railing(m, lambda t, y, bow, s=s, side=side: c.p(s + side * bow, y, .03 + t), out - .28, 4)


def railing(m, at, length, count):
    """Bars that belly out low down, rails, a row of rings and scrolls between the bars."""
    shape = ((4.6, .02), (4.72, .13), (4.88, .16), (5.05, .08), (5.2, 0), (5.33, .02))
    bow = lambda y: next(b0 + (b1 - b0) * (y - y0) / (y1 - y0) for (y0, b0), (y1, b1) in zip(shape, shape[1:]) if y <= y1)
    for k in range(count + 1):
        t = length * k / count
        for (y0, b0), (y1, b1) in zip(shape, shape[1:]):
            m.beam(IRON, at(t, y0, b0), at(t, y1, b1), .016)
    for y, wide in ((4.6, .03), (5.33, .035)):
        m.beam(IRON, at(0, y, .02), at(length, y, .02), wide)
    step = length / count
    for k in range(count):
        middle = step * (k + .5)
        for y in (4.72, 4.82):
            ring = [(middle + .042 * math.cos(q * math.pi / 3), y + .042 * math.sin(q * math.pi / 3)) for q in range(7)]
            for p, q in zip(ring, ring[1:]):
                m.beam(IRON, at(p[0], p[1], bow(p[1])), at(q[0], q[1], bow(q[1])), .009)
        for (y, side) in ((5.0, 1), (5.14, -1)):
            curl = spiral(middle, y - .02, .07, side * (-1) ** k, 0, 1.2, 8)
            for p, q in zip(curl, curl[1:]):
                m.beam(IRON, at(p[0], p[1], bow(p[1])), at(q[0], q[1], bow(q[1])), .009)


def attic(m, c, west, south, cw, cs):
    """A wall with five white bars in its opening, a cornice, three steps on top; wings that sweep down to the parapets."""
    end, thick = c.length, .36
    for a, b, y0, y1 in ((0, end, 6.45, 7.02), (0, end, 7.84, 8.05), (0, .56, 7.02, 7.84), (2.72, end, 7.02, 7.84)):
        c.block(m, PEACH, a, b, y0, y1, -thick, 0)
    for k in range(5):
        s = .56 + 2.16 * (k + 1) / 6
        c.block(m, WHITE, s - .085, s + .085, 7.0, 7.86, -.3, -.02)
    lip = .14
    ends = [west.at(west.length - cw - .3), west.at(west.length - cw), south.at(cs), south.at(cs + .3)]
    profile = [(0, 8.0), (.04, 8.02), (.06, 8.1), (.11, 8.14), (.13, 8.2), (.17, 8.22), (.17, 8.3)]
    sweep(m, WHITE, ends, profile if m.full else [profile[0], profile[-2], profile[-1]], c.y)
    top = [c.at(-lip * .4, lip), c.at(end + lip * .4, lip), c.at(end + .02, -thick - .06), c.at(-.02, -thick - .06)]
    m.lid(SHEET, top, c.y + 8.32)
    m.lid(SHEET, top, c.y + 8.27, (0, -1, 0))
    for p, q in zip(top, top[1:] + top[:1]):
        m.panel(SHEET, p, q, c.y + 8.27, c.y + 8.32)
    for half, y0, y1 in ((1.28, 8.3, 8.55), (.86, 8.55, 8.89), (.36, 8.89, 9.24)):
        c.block(m, PEACH, DOOR - half, DOOR + half, y0, y1 - .02, -thick, 0)
        if m.full:
            c.block(m, WHITE, DOOR - half - .03, DOOR + half + .03, y1 - .13, y1 - .07, -thick - .03, .035)
        c.block(m, WHITE, DOOR - half - .06, DOOR + half + .06, y1 - .07, y1 - .01, -thick - .06, .07)
        c.block(m, SHEET, DOOR - half - .09, DOOR + half + .09, y1 - .01, y1 + .015, -thick - .09, .1)
    for w, start, side, mat in ((west, west.length - cw, -1, PEACH), (south, cs, 1, SALMON)):
        wing(m, w, start, side, mat, thick)


def wing(m, w, start, side, mat, thick):
    """The concave sweep from the attic down to the parapet, under corrugated sheet."""
    n = 9 if m.full else 4
    curve = [(.3, 8.27)] + [(.36 + 1.75 * (1 - math.cos(math.pi / 2 * k / n)), 7.5 + .62 * (1 - math.sin(math.pi / 2 * k / n)))
                            for k in range(n + 1)]
    w.shape(m, mat, [(start + side * s, y) for s, y in [(0, 6.45), (2.11, 6.45), *reversed(curve), (0, 8.27)]], 0, thick)
    d, n = w.f.d, w.f.out
    for (s0, y0), (s1, y1) in zip(curve[1:], curve[2:]):
        q = [w.p(start + side * s, y + h, o) for s, y, h, o in
             ((s0, y0, .03, .1), (s1, y1, .03, .1), (s1, y1, .03, -thick - .1), (s0, y0, .03, -thick - .1))]
        up = (d[0] * side * (y0 - y1), s1 - s0, d[1] * side * (y0 - y1))
        m.face(SHEET, q, up)
        low = [(x, y - .045, z) for x, y, z in q]
        m.face(SHEET, low, tuple(-k for k in up))
        m.face(SHEET, [q[0], q[1], low[1], low[0]], n)
        m.face(SHEET, [q[2], q[3], low[3], low[2]], tuple(-k for k in n))


def steps(m, c, grade):
    """Three steps before the door, their corners cut: red risers, worn grey treads (03)."""
    low = min(grade(*c.at(s, 1)) for s in (0, DOOR, c.length)) - c.y - .6
    inner = 0
    for k, (half, out) in enumerate(((.74, .32), (.84, .64), (.9, .94))):
        top, back = SILL - .02 - .15 * k, half + out
        ring = [c.at(DOOR + s, o) for s, o in ((-back, -.02), (-half, out), (half, out), (back, -.02))]
        for p, q in zip(ring, ring[1:]):
            m.panel(STEP, p, q, c.y + low, c.y + top - .03)
            m.panel(STONE, p, q, c.y + top - .03, c.y + top)
        m.lid(STONE, ring, c.y + top)
        m.deck(.16, *((*c.at(DOOR + s, (inner + out) / 2), c.y + top) for s in (-half - .1, half + .1)))
        inner = out
