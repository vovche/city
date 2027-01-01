"""The front of the Sacred Heart church: two towers with needle spires and the field of mosaic between them.

Photographs 01, 03, 07, 08: each tower is a square with cut corners, on every side one tall window under a small dark
hood, a disc and a string course that jumps over it, a skirt of tiles, a belfry with two pointed niches a side.
"""
import math

from nevsky_parts import arc, collar, offset, prism
from sacred_heart_church_letters import name_board
from sacred_heart_church_mosaic import mosaic
from sacred_heart_church_parts import (BROWN, DOOR, GLASS, PLINTH, SHEET, SLATE, STEEL, TILE, WHITE, Y, YELLOW, Peak,
                                       at, band,
                                       eave, east, octagon, outline_of, sash, surround, window)
from sight_kit import Frame, ball, cross, flight

HALF, CUT, V = 1.93, .5, 5.09                                    # of a tower; V: from its middle to the axis
STONE, STAIR = 'stone_plinth__7a4a40', 'stone_plinth__8f9092'
INNER, ARCH = 2.7, 1.55                                          # half widths of the mosaic and of its arch
FIELD = .3                                                       # the field lies this far behind the towers


def sides(body):
    return [Frame(a, b) for a, b in zip(body, body[1:] + body[:1])]


def tower(m, v, low):
    c = (HALF, v)
    body, foot = octagon(c, HALF, CUT), octagon(c, HALF + .06, CUT)
    prism(m, PLINTH, foot, low, Y + .4, PLINTH)
    for f in sides(body):
        wide = f.length > 1.5
        shaft_side(m, f) if wide else corner(m, f, Y + .4, Y + 11.9)
    edge = eave(m, body, .5, Y + 11.62, .3)
    up = octagon(c, 1.46, .4)
    collar(m, TILE, offset(up, .02), edge, Y + 11.62, Y + 12.75, 1)
    for f in sides(up):
        belfry_side(m, f) if f.length > 1 else corner(m, f, Y + 12.5, Y + 15.9, .24)
    edge = eave(m, up, .58, Y + 15.55, .32)
    mid, tip = octagon(c, 1.17, .4), octagon(c, .07, .025)
    collar(m, SLATE, mid, edge, Y + 15.55, Y + 16.5, 1)
    collar(m, SLATE, tip, mid, Y + 16.5, Y + 24.0, 1)
    if m.full:
        for a, b in zip(mid, tip):
            m.beam(SHEET, (a[0], Y + 16.5, a[1]), (b[0], Y + 24, b[1]), .07)
    p = at(*c)
    ball(m, STEEL, (p[0], Y + 24.1, p[1]), .17, 8 if m.full else 5)
    cross(m, p, Y + 24.1, 2.1, STEEL, (0.0, 1.0))
    for dv in (-HALF / 2, HALF / 2):
        m.solid(at(0, v + dv), at(2 * HALF, v + dv), HALF / 2, low, Y + 12)


def corner(m, f, y0, y1, w=.34):
    """A cut corner: white with a proud yellow strip."""
    f.wall(m, WHITE, -f.length / 2, f.length / 2, y0, y1)
    if m.full:
        f.block(m, YELLOW, -w / 2, w / 2, y0, y1, -.05, .06)
    else:
        f.wall(m, YELLOW, -w / 2, w / 2, y0, y1, .03)


def shaft_side(m, f):
    """One tall window with five panes, a disc, the string course jumping over it."""
    h, glass = f.length / 2, window(m, f, 0, Y + 1.5, Y + 9.05, .54, .42, .22, 6, .3, sill=False)
    f.wall(m, WHITE, -h, h, Y + .4, Y + 11.9, 0, [glass])
    roof = [(-.62, Y + 8.72), (-.62, Y + 8.84), (0, Y + 9.52), (.62, Y + 8.84), (.62, Y + 8.72), (0, Y + 9.4)]
    f.shape(m, SHEET, roof, .16, .16 if m.full else 0)
    line = lambda g: [(-h, Y + 10.42 + g), (-.42 - g, Y + 10.42 + g),
                      *((s, y) for s, y in arc(.42 + g, Y + 10.66, .42 + g, 10)),
                      (.42 + g, Y + 10.42 + g), (h, Y + 10.42 + g)]
    if m.full:
        band(m, f, YELLOW, line(-.17), line(0), .08, close=False)
        band(m, f, SHEET, line(0), line(.07), .14, close=False)
        f.shape(m, YELLOW, [(.2 * math.cos(a), Y + 9.95 + .2 * math.sin(a))
                            for a in (math.pi * k / 8 for k in range(16))], .05, .06)
    else:
        f.wall(m, YELLOW, -h, h, Y + 10.25, Y + 10.45, .03)


def belfry_side(m, f):
    h, holes = f.length / 2, []
    for s in (-.4, .4):
        hole = Peak(s, Y + 13.25, .27, 1.75, .3, back='plaster_worn__b9ad78' if m.full else YELLOW, deep=.22)
        holes.append(hole)
        if m.full:
            surround(m, f, hole, .1, .05)
            f.shape(m, 'plain__2b2a28', outline_of(Peak(s, Y + 13.42, .13, 1.45, .2), 0), -.19)
        else:
            f.shape(m, YELLOW, outline_of(hole, .08), .03)
    f.wall(m, WHITE, -h, h, Y + 12.5, Y + 15.9, 0, holes)


def field(m, low):
    """The wall between the towers: frame, mosaic, round window, portal, the barrel behind the arch."""
    f = east(FIELD, V - HALF, HALF - V)
    h, n = f.length / 2, 20 if m.full else 8
    f.block(m, PLINTH, -h - .3, h + .3, low, Y + .4, -.4, .06)
    f.wall(m, WHITE, -h - .3, h + .3, Y + .4, Y + 3.2)
    f.shape(m, WHITE, [(-h - .3, Y + 3.2), (h + .3, Y + 3.2), (h + .3, Y + 11.65), (-h - .3, Y + 11.65)], 0, .3)
    for s0, s1 in ((-h - .3, -1.95), (1.95, h + .3)):
        f.block(m, SHEET, s0, s1, Y + 11.65, Y + 11.73, -.36, .02)
        f.block(m, SHEET, *((-h, -2.14) if s0 < 0 else (2.14, h)), Y + 10.5, Y + 10.57, -.02, .22)
    arch = arc(2.17, Y + 10.5, 2.2, n)
    f.shape(m, WHITE, [*arch, (2.17, Y + 9.9), (-2.17, Y + 9.9)][::-1], .03, .33)
    cap(m, f, n)
    back_of(m, f, n)
    inner = [(-INNER, Y + 3.24), (-INNER, Y + 9.75), (-ARCH, Y + 9.75), *arc(ARCH, Y + 10.35, ARCH, n),
             (ARCH, Y + 9.75), (INNER, Y + 9.75), (INNER, Y + 3.24)]
    outer = [(-h, Y + 2.8), (-h, Y + 10.5), (-2.15, Y + 10.5), *arc(2.15, Y + 10.55, 2.15, n), (2.15, Y + 10.5),
             (h, Y + 10.5), (h, Y + 2.8)]
    middle = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(inner, outer)]
    band(m, f, YELLOW, inner, outer, .17, close=False)
    if m.full:
        band(m, f, YELLOW, inner, middle, .09 + .15, close=False, back=.1)
    steps(m, f)
    rose(m, f)
    mosaic(m, f, inner)
    portal(m, f)
    c = at(FIELD + .25, 0)
    cross(m, c, Y + 12.8, 1.75, STEEL, (0.0, 1.0))
    m.solid(at(FIELD + .3, -h), at(FIELD + .3, h), .3, low, Y + 12)


def cap(m, f, n):
    """The barrel of dark sheet behind the arch."""
    line = arc(2.25, Y + 10.5, 2.31, n)
    for a, b in zip(line, line[1:]):
        mid = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - Y - 10.5)
        out = (f.d[0] * mid[0], mid[1], f.d[1] * mid[0])
        m.face(SHEET, [f.p(*a, .2), f.p(*b, .2), f.p(*b, -2.4), f.p(*a, -2.4)], out)
        c, d = [(s * .955, y - .1) for s, y in (a, b)]
        m.face(SHEET, [f.p(*a, .2), f.p(*b, .2), f.p(*d, .2), f.p(*c, .2)], f.out)
        m.face(SHEET, [f.p(*c, .2), f.p(*d, .2), f.p(*d, 0), f.p(*c, 0)], tuple(-v for v in out))


def steps(m, f):
    """The lower edge of the frame climbs in steps to the neck of the round window."""
    low = [(INNER, 2.8), (1.47, 2.8), (1.47, 3.62), (.72, 3.62), (.72, 4.5), (.05, 4.5), (.05, 5.95)]
    high = [(INNER, 3.24), (1.85, 3.24), (1.85, 4.05), (1.13, 4.05), (1.13, 4.92), (.47, 4.92), (.47, 5.95)]
    for k in (-1, 1):
        a, b = ([(k * s, Y + y) for s, y in row] for row in (low, high))
        band(m, f, YELLOW, a, b, .17, close=False)
        f.wall(m, YELLOW, *sorted((k * INNER, k * f.length / 2)), Y + 2.8, Y + 3.24, .145)
    f.wall(m, WHITE, -1.49, 1.49, Y + 2.8, Y + 3.63, .1)
    f.wall(m, WHITE, -.74, .74, Y + 3.6, Y + 4.52, .1)
    f.block(m, STONE, -.68, .68, Y + 3.68, Y + 4.46, .08, .138)
    name_board(m, f)
    if m.full:
        f.block(m, WHITE, -.05, .05, Y + 4.45, Y + 5.6, .08, .15)


def rose(m, f):
    n, c = 28 if m.full else 12, Y + 7.12
    pts = lambda r: [(r * math.cos(2 * math.pi * k / n), c + r * math.sin(2 * math.pi * k / n)) for k in range(n)]
    f.shape(m, GLASS, pts(.98), .07)
    band(m, f, YELLOW, pts(.96), pts(1.42), .21)
    if m.full:
        band(m, f, YELLOW, pts(1.12), pts(1.3), .26, back=.2)
        band(m, f, 'metal_painted__b98d3c', pts(.88), pts(.96), .2, back=.06)
        for a in (0, math.pi / 4, math.pi / 2, 3 * math.pi / 4):
            s, y = .88 * math.cos(a), .88 * math.sin(a)
            m.beam(BROWN, f.p(-s, c - y, .09), f.p(s, c + y, .09), .045)


def back_of(m, f, n):
    f.shape(m, SHEET, [(s, y) for s, y in arc(2.23, Y + 10.5, 2.29, n)][::-1], -2.38, .03)


def portal(m, f):
    """Brown stone round a glazed door in a deep recess; broad low steps before it."""
    y0, y1 = Y + .3, Y + 3.38
    for s0, s1 in ((-1.42, -.98), (.98, 1.42)):
        f.block(m, STONE, s0, s1, y0 - .1, y1, -.1, .3)
    f.block(m, STONE, -.98, .98, Y + 2.85, y1, -.1, .3)
    f.block(m, STONE, -1.52, 1.52, y1, y1 + .1, -.1, .38)
    f.wall(m, DOOR, -.98, .98, y0 - .05, Y + 2.86, .03)
    if m.full:
        f.block(m, STONE, -.16, .16, Y + 2.8, y1 + .16, .2, .42)
        for s in (-.49, .49):
            hole = Peak(s, y0 + .15, .74, 2.2, 0, back=GLASS)
            f.shape(m, GLASS, [(s - .37, y0 + .15), (s + .37, y0 + .15), (s + .37, y0 + 2.35), (s - .37, y0 + 2.35)],
                    .05)
            sash(m, f, hole, 2, .1)
        f.block(m, BROWN, -.04, .04, y0, Y + 2.85, .02, .12)
        f.block(m, STEEL, -.12, -.07, y0 + .9, y0 + 1.3, .1, .16)


def stairs(m, grade):
    """A landing along the whole front and three low steps."""
    low = grade(*at(-2.2, 0))
    f = east(0, 3.1, -3.1)
    f.block(m, STAIR, -3.1, 3.1, low - .8, Y + .3, -FIELD, 1.1)
    m.deck(3.1, (*at(FIELD, 0), Y + .3), (*at(-1.1, 0), Y + .3))
    flight(m, STAIR, at(-2.15, 0), at(-1.1, 0), 3.1, low, Y + .3, .11, grade)
