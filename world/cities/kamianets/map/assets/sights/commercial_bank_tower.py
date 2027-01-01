"""The round corner of the former commercial bank: two storeys under a zinc dome of diamond shingles.

Its angles are degrees from the street front (0 looks at the street, -90 along the lane). Two storeys of windows look at
the crossing (-50), blind niches stand for them at 19.5 downstairs and towards the lane; measured from photographs
09, 10 and 13 on cameras fitted to five pictures.
"""
import math

from boys_gymnasium_kit import quad
from commercial_bank_parts import COURSES, CREAM, EDGE, ORANGE, PINK, WHITE, Side, console, dentils, garland, slab, turned
from commercial_bank_wear import tower_foot
from commercial_bank_windows import Arch, bars, surround, tall_window
from sight_kit import Hole

C, R = (2.17, -.69), 2.17                          # its axis and the wall
CROSSING, STREET, LANE = -50.0, 19.5, -119.5       # middles of the flat pieces with openings
HALF = 19.4
SHINGLE, SEAM, RIM = 'metal_painted__b1bac0', 'metal_painted__87919a', 'metal_painted__77818a'
DOME = [(2.3, 10.72), (2.23, 10.84), (2.22, 11.2), (2.15, 11.7), (2.0, 12.2), (1.77, 12.68), (1.47, 13.1), (1.1, 13.46),
        (.72, 13.7), (.46, 13.82)]


def spot(g, r=R):
    a = math.radians(g)
    return C[0] + r * math.sin(a), C[1] + r * math.cos(a)


def pieces():
    """Angles of the wall from the front to the side of the house; the flat pieces with openings among them."""
    out, at = [], -172.0
    for mid in (LANE, CROSSING, STREET, None):
        end = mid - HALF if mid is not None else 78.0
        count = max(1, round((end - at) / 9))
        out += [(at + (end - at) * k / count, at + (end - at) * (k + 1) / count, None) for k in range(count)]
        if mid is not None:
            out.append((mid - HALF, mid + HALF, mid))
            at = mid + HALF
    return out


def arc(m, mat, g0, g1, y0, y1, o):
    """A raised curved strip."""
    count = max(1, round((g1 - g0) / 9))
    for k in range(count):
        a, b = (g0 + (g1 - g0) * q / count for q in (k, k + 1))
        f = Side(spot(a), spot(b))
        out = [Side(spot(g), spot(g, R + 1)) for g in (a, b)]
        at = lambda i, y, r: out[i].p(r, y)
        m.face(mat, [at(0, y0, o), at(1, y0, o), at(1, y1, o), at(0, y1, o)], f.out)
        if m.full:
            m.face(mat, [at(0, y1, -.02), at(1, y1, -.02), at(1, y1, o), at(0, y1, o)], (0, 1, 0))
            m.face(mat, [at(0, y0, -.02), at(1, y0, -.02), at(1, y0, o), at(0, y0, o)], (0, -1, 0))


def opening(m, f, mid, upper):
    """The hole of a flat piece with its bars and surround."""
    s = f.length / 2
    if upper:
        size = (s, 4.62, .8, 1.9)
        hole = tall_window(m, f, *size) if mid != LANE else Arch(*size, .4, back=WHITE, deep=.12, trim=WHITE, sill=True)
        slab(m, f, WHITE, s - .08, s + .08, 6.55, 6.78, .12)
        wide = .28
        f.shape(m, WHITE, [(s + x * wide, y) for x, y in ((-1, 7.02), (-.7, 6.92), (.7, 6.92), (1, 7.02), (1, 7.68), (.7, 7.82),
                                                          (-.7, 7.82), (-1, 7.68))], .035, .03 if m.full else 0)
        if m.full:
            slab(m, f, WHITE, s - .07, s + .07, 7.82, 8.14, .09)
            for k in (-1, 1):                              # scrolls beside the head of the plaque
                f.shape(m, WHITE, [(s + k * x, y) for x, y in ((.1, 7.96), (.3, 8.02), (.44, 7.9), (.47, 7.68), (.38, 7.66),
                                                               (.34, 7.82), (.12, 7.86))], .06, .05)
        return hole
    if mid == CROSSING:
        w, h = .87, 2.0
        surround(m, f, s, .78, w, h, .27)
        bars(m, f, s, .78, w, h, [(0, 0, 1.45)], [1.42])
        return Hole(s, .78, w, h, back='glass__38434a', deep=.1)
    return Arch(s, 1.0, .72, 2.0, .36, back=WHITE, deep=.14)


def wall(m, low):
    """The round wall with its white courses."""
    for g0, g1, mid in pieces():
        f = Side(spot(g0), spot(g1))
        for y0, y1, upper in ((low, 3.6, False), (3.6, 8.4, True)):
            holes = [opening(m, f, mid, upper)] if mid is not None else []
            for h in holes:
                h.s -= f.length / 2
            m.panel(ORANGE, f.a, f.b, y0, y1, holes, u0=(g0 + g1) / 2 * math.pi / 180 * R, axis=C)
        if mid is None:
            continue
        for y in (4.98, 5.72):
            for a, b in ((-.02, f.length / 2 - .58), (f.length / 2 + .58, f.length + .02)):
                slab(m, f, WHITE, a, b, y - .12, y + .12, .05)
        if mid != CROSSING:
            for y in COURSES[m.full and mid == LANE:]:       # the lowest course is gone there (07, 13)
                gap = .38 if y < 3 else 0                  # the last course passes over the niche
                for a, b in ((-.02, f.length / 2 - gap), (f.length / 2 + gap, f.length + .02)):
                    slab(m, f, WHITE, a, b, y - .1, y + .1, .05)
        quad(m, f, WHITE, .12, f.length - .12, 3.96, 4.32, .02)
        quad(m, f, ORANGE, .19, f.length - .19, 4.03, 4.25, .04)
    for g0, g1 in ((-172, LANE - HALF), (LANE + HALF, CROSSING - HALF), (CROSSING + HALF, STREET - HALF), (STREET + HALF, 78)):
        for y in COURSES[m.full and g0 == LANE + HALF:]:
            arc(m, WHITE, g0, g1, y - .1, y + .1, .05)
        for y in (4.98, 5.72):
            arc(m, WHITE, g0, g1, y - .12, y + .12, .05)
        arc(m, WHITE, g0 + 3, g1 - 3, 3.96, 4.32, .02)
        arc(m, ORANGE, g0 + 5, g1 - 5, 4.03, 4.25, .04)


def mouldings(m, low):
    turned(m, CREAM, C, [(R + .08, low), (R + .08, .5), (R + .02, .62), (R - .1, .63)])
    turned(m, WHITE, C, [(R - .1, 3.32), (R + .12, 3.38), (R + .15, 3.52), (R + .32, 3.64), (R + .35, 3.76), (R - .1, 3.86)])
    turned(m, WHITE, C, [(R - .1, 4.4), (R + .09, 4.45), (R + .11, 4.53), (R - .1, 4.58)])
    turned(m, WHITE, C, [(R - .1, 8.12), (R + .08, 8.16), (R + .12, 8.36), (R + .2, 8.5), (R + .24, 8.6), (R - .02, 8.66)])
    turned(m, ORANGE, C, [(R, 8.66), (R, 9.42)])
    turned(m, WHITE, C, [(R - .02, 9.36), (R + .14, 9.42), (R + .56, 9.47), (R + .6, 9.6), (R + .78, 9.76), (R + .84, 9.86)])
    turned(m, EDGE, C, [(R + .84, 9.86), (R + .89, 9.87), (R + .89, 9.92), (R + .8, 9.93)])
    turned(m, RIM, C, [(R + .8, 9.93), (R + .1, 10.06)])
    turned(m, PINK, C, [(R + .22, 9.98), (R + .22, 10.38)])
    turned(m, WHITE, C, [(R + .22, 10.38), (R + .3, 10.42), (R + .32, 10.56), (R + .42, 10.62), (R + .42, 10.7), (R, 10.76)])


def frieze(m):
    """Consoles over the sides of the windows, garlands and teeth between them."""
    if not m.full:
        return
    places = sorted(mid + k * 13 for mid in (LANE, CROSSING, STREET) for k in (-1, 1))
    for g in places:
        f = Side(spot(g - 5), spot(g + 5))
        console(m, f, f.length / 2, out=.6)
    for a, b in zip([-168, *places], [*places, 66]):
        a, b = a + 4.5, b - 4.5
        arc(m, WHITE, a + 1, b - 1, 8.7, 8.96, .035)
        for k in range(parts := max(1, round((b - a) / 14))):
            f = Side(*(spot(a + 1 + (b - a - 2) * q / parts) for q in (k, k + 1)))
            garland(m, f, .02, f.length - .02)
        for k in range(teeth := max(1, round((b - a) / 5.2))):
            g = a + (b - a) * (k + .5) / teeth
            f = Side(spot(g - 2), spot(g + 2))
            dentils(m, f, 0, f.length)


def dome(m):
    """Zinc diamonds between spiral seams, a short neck and a flat cap."""
    turned(m, SHINGLE, C, DOME, 40, smooth=True)
    turned(m, RIM, C, [(.47, 13.8), (.42, 13.98), (.5, 14.11), (.68, 14.25), (.69, 14.3)], 24)
    turned(m, SHINGLE, C, [(.69, 14.3), (.3, 14.52), (.02, 14.72)], 24)
    if not m.full:
        return
    count, step = 26, math.pi * 2 / 26
    rows = DOME[1:]
    for turn in (-1, 1):
        for k in range(count):
            for i, ((r0, y0), (r1, y1)) in enumerate(zip(rows, rows[1:])):
                a0, a1 = (2 * math.pi * k / count + turn * step * (i + q) for q in (0, 1))
                pts = []
                for r, y, a, side in ((r0, y0, a0, -1), (r0, y0, a0, 1), (r1, y1, a1, 1), (r1, y1, a1, -1)):
                    d, r = side * .011, r + .022
                    pts.append((C[0] + r * math.sin(a) + d * math.cos(a), y + .008, C[1] + r * math.cos(a) - d * math.sin(a)))
                mid = (a0 + a1) / 2
                m.face(SEAM, pts, (math.sin(mid) * (y1 - y0), r0 - r1, math.cos(mid) * (y1 - y0)))


def tower(m, low):
    wall(m, low)
    mouldings(m, low)
    frieze(m)
    if m.full:
        tower_foot(m, arc, LANE, CROSSING)
    dome(m)
    m.round_solid(C, R, low, 9.8)
