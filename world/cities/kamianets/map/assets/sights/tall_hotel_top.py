"""What stands on the roofs of the tall hotel: the tan storey, the box of the lifts, flues and aerials.

Places from photograph hotel/00: the box is 8.6 m wide, its top 56 m over the street; three lattice masts end at 148,
149 and 142 m. The band round the box is left plain. guess: its back, the eastern half.
"""
from boys_gymnasium_kit import quad
from sight_kit import DOWN, Hole, lathe
from tall_hotel_kit import (EDGE, GREY, MID, PLAIN, ROOF, STEEL, TAN, WEB, cope, level, plain_wall, side, spot,
                            window)

TOP, NORTH, SOUTH = 136.3, -12.79, -4.2
FRONT, STRIP, REAR = -9.0, -14.6, -19.6              # western face of the box, the blue strip, its back
BAND, TINT, WHITE = 'metal_painted__b0b2b3', 'metal_painted__b7aaa8', 'metal_painted__d5d7d6'


def tan_storey(m):
    """The set back storey over the northern part and an open terrace beside the main part."""
    f = side(-12.75, .0, 0, .0)
    holes = [Hole(9.15, 120.9, .75, .75, back='metal_painted__7d3b35', deep=.08),
             window(m, f, 11.0, 119.3, 1.7, 1.9, 0, (-.17, .17))]
    f.panel(m, TAN, 0, 10.05, 118.4, 123.05, holes[:1], edge=TAN)
    f.panel(m, TAN, 10.05, 12.75, 118.4, 121.9, holes[1:], edge=TAN)
    cope(m, f, TAN, 123.05, 0, 10.05)
    cope(m, f, TAN, 121.9, 10.05, 12.75)
    north = side(-12.75, FRONT - .1, -12.75, 0)
    north.panel(m, TAN, 0, north.length, 118.6, 123.05)
    cope(m, north, TAN, 123.05)
    side(-2.7, 0, -2.7, -6).panel(m, GREY, 0, 6, 121.4, 123.05)
    cope(m, side(-2.7, 0, -2.7, -6), GREY, 123.05, .3)
    m.lid(ROOF, [spot(*p) for p in ((-12.75, 0), (-2.7, 0), (-2.7, -6), (0, -6), (0, -14.1), (-12.75, -14.1))], 122.5)
    m.lid(ROOF, [spot(*p) for p in ((-2.7, 0), (0, 0), (0, -6), (-2.7, -6))], 121.4)
    side(-4.6, -3, 0, -3).block(m, 'plain__4b4a45', 0, 4.6, 121.4, 125.0, -.15, 0)
    side(-4.6, -3, 0, -3).block(m, PLAIN, 0, 4.6, 125.0, 125.25, -4, 2.8)
    for s in (.3, 2.4):
        side(-4.6, -.35, 0, -.35).block(m, PLAIN, s - .1, s + .1, 121.4 if s > 1.9 else 122.5, 125.0, -.1, .1)
    east = side(0, -14.1, SOUTH, -14.1)
    plain_wall(m, east, PLAIN, 79.4, 123.05, (2.1,), [level(k) + 1.1 for k in range(-1, 8)], (1.5, 1.6))
    cope(m, east, PLAIN, 123.05)


def lift_box(m):
    """Pale walls with upright joints, a blue recess on the northern side."""
    west, north = side(NORTH, FRONT, SOUTH, FRONT), side(NORTH, STRIP, NORTH, FRONT)
    strip = side(NORTH + .5, REAR, NORTH + .5, STRIP)
    west.panel(m, GREY, 0, west.length, 122.0, TOP)
    north.panel(m, PLAIN, 0, north.length, 79.4, TOP)
    side(NORTH + .5, STRIP, NORTH, STRIP).panel(m, PLAIN, 0, .5, 79.4, TOP - 1.2)
    strip.panel(m, WEB, 0, strip.length, 79.4, TOP - 1.2)
    back = side(SOUTH, REAR, NORTH + .5, REAR)
    plain_wall(m, back, PLAIN, 79.4, TOP - 1.2, (back.length / 2,), [level(k) + 1.1 for k in range(-1, 11)], (1.2, 1.5))
    side(SOUTH, FRONT, SOUTH, REAR).panel(m, GREY, 0, FRONT - REAR, 79.4, TOP - 1.2)
    side(SOUTH, FRONT, SOUTH, STRIP).panel(m, GREY, 0, FRONT - STRIP, TOP - 1.2, TOP)
    side(SOUTH, STRIP, NORTH, STRIP).panel(m, GREY, 0, SOUTH - NORTH, TOP - 1.2, TOP)
    m.lid(ROOF, [spot(*p) for p in ((NORTH, FRONT), (SOUTH, FRONT), (SOUTH, STRIP), (NORTH, STRIP))], TOP)
    m.lid(ROOF, [spot(*p) for p in ((NORTH + .5, STRIP), (SOUTH, STRIP), (SOUTH, REAR), (NORTH + .5, REAR))], TOP - 1.2)
    for f in (west, north):
        f.block(m, EDGE, -.05, f.length + .05, TOP, TOP + .1, -.3, .07)
    for s in (1.55, 3.3, 4.75, 5.85) if m.full else ():
        west.block(m, MID, s - .06, s + .06, 122.4, TOP, -.05, .06)
    if m.full:
        for y in (125.5, 129.0):
            quad(m, west, MID, 0, west.length, y, y + .03, .022)


def grey_band(m):
    """The ribbed metal box round the walls."""
    y0, y1, out = 129.3, 133.1, 1.1
    ring = [(NORTH - out, REAR), (NORTH - out, FRONT + out), (SOUTH + .5, FRONT + out), (SOUTH + .5, FRONT)]
    inner = [(NORTH + .5, REAR), (NORTH + .5, FRONT - .2), (SOUTH + .5, FRONT - .2)]
    m.lid(EDGE, [spot(*p) for p in ring + inner[::-1]], y0, DOWN)
    m.lid(BAND, [spot(*p) for p in ring + inner[::-1]], y1)
    ends = [(NORTH + .5, REAR)] + ring + [(SOUTH, FRONT)]
    for k, (a, b) in enumerate(zip(ends, ends[1:])):
        f = side(*a, *b)
        f.panel(m, BAND, 0, f.length, y0, y1)
        count = int(f.length / .42) if m.full and k in (1, 2) else 0
        for q in range(count):
            s = f.length * (q + .5) / count
            f.block(m, 'metal_painted__9da0a2', s - .05, s + .05, y0 + .04, y1 - .04, -.02, .05)


def flues(m):
    """Two bright steel pipes beside the box."""
    for k in (0, 1):
        foot, c = spot(-3.0 + .85 * k, -8.3), spot(-3.65 + .8 * k, -8.3)
        lathe(m, STEEL, foot, 122.4, [(.26, 0), (.26, 3.4)], 8)
        m.beam(STEEL, (foot[0], 125.6, foot[1]), (c[0], 127.2, c[1]), .42)
        lathe(m, STEEL, c, 127.0, [(.26, 0), (.26, 9.2), (.3, 9.3), (.3, 9.5), (.01, 9.52)], 8)


def mast(m, u, v, y0, y1, colours, wide=.32):
    """A square lattice mast in coloured lengths."""
    c = spot(u, v)
    if not m.full:
        m.beam(colours[0], (c[0], y0, c[1]), (c[0], y1, c[1]), wide * .7)
        return
    legs = [(c[0] + a * wide / 2, c[1] + b * wide / 2) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]
    count = round((y1 - y0) / .8)
    for k in range(count):
        low, high = y0 + (y1 - y0) * k / count, y0 + (y1 - y0) * (k + 1) / count
        mat = colours[k // 3 % len(colours)]
        for q, p in enumerate(legs):
            nxt = legs[(q + 1) % 4]
            m.beam(mat, (p[0], low, p[1]), (p[0], high, p[1]), .06)
            m.beam(mat, (p[0], low, p[1]), (nxt[0], high, nxt[1]), .035)


def aerials(m):
    """Three masts with panels or rods, wires of the tallest, small rods on the box."""
    mast(m, -10.0, -11.5, TOP, 146.6, (STEEL,))
    mast(m, 10.7, -6.7, 125.0, 148.8, (STEEL, TINT))
    mast(m, 23.45, -7.0, 127.3, 140.8, (STEEL,))
    for u, v, y in ((-10.0, -11.5, 145.2), (23.45, -7.0, 139.6)):
        for du, dv in ((.4, 0), (-.4, 0), (0, .4), (0, -.4)):
            m.box(WHITE, spot(u + du, v + dv), (1.0, 0.0), .13, .08, y, y + 2.6, bottom=True)
        m.beam(STEEL, (*spot(u, v)[:1], y + 1, spot(u, v)[1]), (*spot(u, v)[:1], y + 3.4, spot(u, v)[1]), .07)
    if not m.full:
        return
    for u, v, h in ((-12.2, -11.5, 2.9), (-11.6, -12.6, 2.3), (-4.6, -11.7, 2.9), (-5.0, -12.6, 1.8),
                    (-6.3, -11.0, 1.6)):
        c = spot(u, v)
        m.beam(STEEL, (c[0], TOP, c[1]), (c[0], TOP + h, c[1]), .08)
        m.beam(STEEL, (c[0], TOP + .1, c[1]), (c[0] + .6, TOP + .1, c[1]), .06)
        if h > 2.5:
            m.box(WHITE, c, (1.0, 0.0), .13, .1, TOP + h - 1.5, TOP + h - .2, bottom=True)
    c = spot(10.7, -6.7)
    for y in (139.2, 142.3, 145.2, 148.2):
        p = spot(9.3, -6.7)
        m.beam(STEEL, (c[0], y, c[1]), (p[0], y, p[1]), .05)
        for t in (.35, .65, 1):
            x, z = (c[k] + (p[k] - c[k]) * t for k in (0, 1))
            m.beam(STEEL, (x, y - .35, z), (x, y + .35, z), .035)
    for u, v in ((1.2, -2.0), (1.2, -12.4), (18.6, -2.0), (18.6, -12.4)):
        p = spot(u, v)
        for y in (134.0, 141.0, 147.0):
            m.beam(STEEL, (c[0], y, c[1]), (p[0], 125.0, p[1]), .025)


def superstructure(m):
    tan_storey(m)
    lift_box(m)
    grey_band(m)
    flues(m)
    aerials(m)
