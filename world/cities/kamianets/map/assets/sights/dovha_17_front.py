"""The carved street front of Dovha street 17: fluted pilasters, broken gables, the door case, corbels, the iron balcony.

Places and heights were found by least squares from a-dov-17/00, 01 and 03 together on the mapped front of 11.38 m.
"""
import math

from dovha_17_parts import (BASE, DOOR, IRON, OCHRE, RED, WHITE, band, coil, diamond, disc, leaf, opening, prism, sash, shade)
from dovha_17_balcony import balcony

UPPER = ((.97, 2.26), (3.1, 4.5), (6.15, 7.47), (8.83, 10.11))          # windows of the upper floor, the second is a door
LOWER = ((1.1, 2.2), (3.3, 4.4), (8.89, 9.97))
DOORWAY = (6.17, 7.47)
CORNERS, BAY = ((-.06, .6), (10.7, 11.44)), ((5.42, 5.98), (7.64, 8.2))
CORBELS = (.13, .5, *(1.13 + .928 * k for k in range(11)), 10.9, 11.25)
STRING = [(0, 4.2), (.05, 4.21), (.05, 4.28), (.1, 4.33), (.1, 4.38), (.13, 4.4), (0, 4.43)]
ARCHITRAVE = [(0, 7.6), (.04, 7.61), (.04, 7.66), (.1, 7.69), (.12, 7.73), (.1, 7.78), (.05, 7.8), (0, 7.81)]
CORNICE = [(0, 7.96), (.08, 7.97), (.1, 8.03), (.2, 8.08), (.5, 8.1), (.5, 8.17), (.6, 8.21), (.64, 8.29), (0, 8.32)]
DEEP = shade(WHITE, .84)


def front(m, f):
    end = f.length
    holes = [sash(m, f, (a, b, 4.44 if k != 1 else 3.72, 6.72), 3 if k != 1 else 1, 0, 6.0)
             for k, (a, b) in enumerate(UPPER)]
    holes += [sash(m, f, (a, b, 1.6, 3.24), 1, .12, 2.68) for a, b in LOWER]
    holes.append(opening(f, *DOORWAY, .47, 3.26, .13, back=DOOR, deep=.42))
    f.panel(m, OCHRE, 0, end, -2.2, 8.1, holes, shade(WHITE, .97))
    f.moulding(m, WHITE, ARCHITRAVE, 0, end, (0, 1))
    f.moulding(m, WHITE, CORNICE, 0, end, (0, 1))
    for a, b in ((0, 2.95), (4.68, end)):
        f.moulding(m, WHITE, STRING, a, b, (0, b == end))
    f.moulding(m, WHITE, [(0, 3.5), (.03, 3.51), (.03, 3.57), (.05, 3.59), (0, 3.61)], 0, end)
    f.block(m, BASE, BAY[1][1] + .06, end + .02, -2.2, 1.0, -.05, .06)
    if m.full:                                                         # joints of the painted blocks south of the door
        for k in range(3):
            f.block(m, shade(BASE, .8), BAY[1][1] + .1, 10.6, .27 + .24 * k, .285 + .24 * k, .04, .08)
            for q in range(3):
                s = 8.75 + .72 * q + .36 * (k % 2)
                f.block(m, shade(BASE, .8), s, s + .015, .285 + .24 * k, .51 + .24 * k, .04, .08)
    for a, b in CORNERS:
        pilaster(m, f, a, b, 7.6, 'leaves')
    for a, b in BAY:
        pilaster(m, f, a, b, 6.86, 'scrolls')
        lower_capital(m, f, a, b)
    for k, (a, b) in enumerate(UPPER):
        trim(m, f, a, b, 4.43 if k != 1 else 3.75)
        gable(m, f, (a + b) / 2, *((1.62, .92, 7.0, 7.5) if k == 2 else (1.02, .58, 6.92, 7.32)), mask=k == 2)
    for k, (a, b) in enumerate(LOWER):
        hood(m, f, a, b, k != 1)
        f.block(m, shade(RED, .7), a - .08, b + .08, 1.53, 1.592, -.02, .1)
    door_case(m, f)
    for s in CORBELS:
        corbel(m, f, s)
    balcony_door(m, f)
    balcony(m, f)


def balcony_door(m, f):
    """Two leaves of wood behind the railing, three rows of panes over them."""
    (a, b), low, high = UPPER[1], 3.81, 4.5
    f.block(m, RED, a + .02, b - .02, low, high, -.25, -.19)
    if not m.full:
        return
    for y in (5.0, 5.48):
        f.block(m, RED, a + .07, b - .07, y - .016, y + .016, -.245, -.195)
    for s0, s1 in ((a + .15, (a + b) / 2 - .09), ((a + b) / 2 + .09, b - .15)):
        f.block(m, shade(RED, .8), s0, s1, low + .06, high - .1, -.2, -.17)
        f.block(m, shade(RED, 1.1), s0 + .07, s1 - .07, low + .13, high - .17, -.18, -.145)


def trim(m, f, a, b, low):
    """The flat white frame of an upper window."""
    for s0, s1 in ((a - .15, a), (b, b + .15)):
        f.block(m, WHITE, s0, s1, low, 6.72, -.002, .06)
    f.block(m, WHITE, a - .15, b + .15, 6.72, 6.92, -.002, .06)


def gable(m, f, s, half, kink, y0, y1, mask=False):
    """A small broken gable: level ends, two short slopes that stop before the middle, carving between them."""
    gap = .2 if mask else .13
    f.shape(m, WHITE, [(s - kink - .1, y0 - .02), (s + kink + .1, y0 - .02), (s, y1 - .06)], .07, .1)
    for k in (-1, 1):
        line = [(s + k * half, y0), (s + k * kink, y0 + .02), (s + k * gap, y1)]
        line = line if k > 0 else line[::-1]
        low = [(p, q - .11) for p, q in line]
        if k > 0:
            line, low = line[::-1], low[::-1]
        prism(m, f, WHITE, band(line, .1), .3, .32)
        prism(m, f, shade(WHITE, .93), band(low, .1), .2, .22)
        prism(m, f, 'roof_tin__4f5254', band([(p, q + .025) for p, q in line], .03), .34, .36)
        if m.full:
            beads(m, f, low, .205)
            carving(m, f, s, k, y0, y1, mask)
    if m.full and mask:                                                # a lion's head under a crown between scrolls
        disc(m, f, WHITE, s, y0 + .3, .15, .3, .24, 10)
        disc(m, f, shade(WHITE, .93), s, y0 + .27, .09, .35, .06, 8)
        for k in (-1, 1):
            disc(m, f, DEEP, s + k * .06, y0 + .34, .025, .315, .03, 6)
            coil(m, f, WHITE, s + k * .24, y0 + .24, .14, (100, -300), k, .12, .08, .05, 9)
        for k in range(5):
            leaf(m, f, WHITE, s + .06 * (k - 2), y0 + .47, 90 - 16 * (k - 2), .15, .06, .26, .04)


def beads(m, f, line, o):
    """A row of eggs along a moulding."""
    for (a, b), (c, d) in zip(line, line[1:]):
        n = max(1, round(math.hypot(c - a, d - b) / .085))
        for k in range(n):
            t = (k + .5) / n
            leaf(m, f, DEEP, a + (c - a) * t, b + (d - b) * t - .045, 90, .085, .055, o, .025)


def carving(m, f, s, k, y0, y1, mask):
    wide = 1.5 if mask else 1.0
    coil(m, f, WHITE, s + k * .1 * wide, y0 + .16, .1, (60, 420), k, .08, .05, .035, 9)
    for u, v, a, long in ((.24, .07, 25, .2), (.36, .05, 10, .16), (.26, .15, 45, .14)):
        leaf(m, f, WHITE, s + k * u * wide, y0 + v, k * a, long * wide, .07, .075, .04)


def flutes(m, f, a, b, y0, y1, o):
    """Upright grooves: the ribs between them stand forward."""
    f.block(m, DEEP if m.full else WHITE, a, b, y0, y1, -.05, o - .03 if m.full else o)
    if m.full:
        n, w = 5, (b - a) / 9.6
        for k in range(n):
            s = a + (b - a - w) * k / (n - 1)
            f.block(m, WHITE, s, s + w, y0, y1, o - .04, o)
        for y in ((y0, y0 + .08), (y1 - .08, y1)):
            f.block(m, WHITE, a + .001, b - .001, *y, o - .04, o - .002)


def pilaster(m, f, a, b, top, kind):
    """From the plinth to the string course plain, over it fluted with a capital."""
    capital_y = top - (.56 if kind == 'leaves' else .4)
    f.block(m, WHITE, a, b, 1.0, 4.22, -.05, .1)
    f.block(m, BASE, a - .05, b + .05, -2.2, 1.03, -.05, .16)
    f.moulding(m, WHITE, STRING, a - .04, b + .04, (0, 0), .1)
    f.block(m, WHITE, a - .02, b + .02, 4.42, 4.5, -.05, .15)
    flutes(m, f, a + .03, b - .03, 4.5, capital_y, .11)
    s, half = (a + b) / 2, (b - a) / 2
    f.block(m, WHITE, a, b, capital_y, top + .01, -.05, .1)
    if kind == 'scrolls':
        ionic(m, f, s, half, capital_y, .11)
        return
    f.block(m, WHITE, a - .05, b + .05, top - .1, top, -.05, .2)
    f.block(m, WHITE, a - .02, b + .02, capital_y - .04, capital_y + .02, -.05, .14)
    for k in (-1, 1) if m.full else ():
        coil(m, f, WHITE, s + k * (half - .08), top - .2, .13, (100, -330), k, .11, .09, .045, 11)
        for u, v, long, tilt in ((.12, .13, .24, 82), (.27, .12, .22, 74), (.2, .28, .22, 66), (.05, .3, .2, 85)):
            leaf(m, f, WHITE, s + k * u, capital_y + v, k * tilt, long, .13, .11, .07)


def ionic(m, f, s, half, y, o):
    """Two volutes, a row of eggs and a garland between them."""
    f.block(m, WHITE, s - half - .03, s + half + .03, y + .3, y + .4, -.05, o + .1)
    f.block(m, WHITE, s - half - .01, s + half + .01, y, y + .05, -.05, o + .03)
    if not m.full:
        return
    f.block(m, DEEP, s - half + .08, s + half - .08, y + .14, y + .3, -.05, o + .05)
    for k in (-1, 1):
        disc(m, f, DEEP, s + k * half, y + .2, .125, o + .05, .15, 10)
        coil(m, f, WHITE, s + k * half, y + .2, .14, (95, -420), k, o + .05, .06, .04, 13)
        for u in (.05, .14):
            leaf(m, f, WHITE, s + k * u, y + .22, 90, .14, .07, o + .05, .04)
        leaf(m, f, WHITE, s + k * .1, y + .1, k * 20, .16, .06, o + .01, .03)


def lower_capital(m, f, a, b):
    """The capitals of the door case under its level ends."""
    f.block(m, WHITE, a, b, 3.2, 3.6, -.05, .12)
    ionic(m, f, (a + b) / 2, (b - a) / 2, 3.2, .13)
    f.block(m, WHITE, a - .12, b + .1, 3.58, 3.66, -.05, .34)
    f.block(m, 'roof_tin__4f5254', a - .14, b + .12, 3.66, 3.68, -.05, .37)


def door_case(m, f):
    """A broken round gable over the double door with two oval panes and diamonds."""
    s0, s1 = DOORWAY
    s = (s0 + s1) / 2
    steps = 7 if m.full else 3
    for k in (-1, 1):
        arc = lambda r, h, a: (s + k * r * math.cos(a), 3.62 + h * math.sin(a))
        angles = [1.32 * q / steps for q in range(steps + 1)]
        for r, h, wide, o in ((.93, .74, .1, .3), (.83, .64, .1, .2)):
            for a, b in zip(angles, angles[1:]):
                quad = [arc(r - wide, h - wide, a), arc(r, h, a), arc(r, h, b), arc(r - wide, h - wide, b)]
                prism(m, f, WHITE if o > .25 else shade(WHITE, .93), quad, o, o + .02)
                if o > .25:
                    prism(m, f, 'roof_tin__6f7d86', [arc(r, h, a), arc(r + .025, h + .025, a), arc(r + .025, h + .025, b),
                                                    arc(r, h, b)], .34, .36)
    f.block(m, WHITE, BAY[0][1] - .02, BAY[1][0] + .02, 3.5, 3.6, -.05, .1)
    if m.full:
        for k in (-1, 1):
            for q in range(5):
                leaf(m, f, WHITE, s + k * (.1 + .13 * q), 3.42 - .012 * q * q, k * (15 - 6 * q), .16, .07, .01, .035)
    f.block(m, WHITE, s0 - .2, s0, 1.0, 3.28, -.002, .05)
    f.block(m, WHITE, s1, s1 + .2, 1.0, 3.28, -.002, .05)
    f.block(m, 'stone_plinth__a9a498', s0 - .1, s1 + .1, -.6, .5, -.45, .34)
    m.deck(.6, (*f.at(s, .34), f.y + .5), (*f.at(s, -.3), f.y + .5))
    if not m.full:
        return
    for k in (-1, 1):
        a, b = sorted((s + k * .02, s + k * .6))
        c = (a + b) / 2
        f.block(m, DOOR, a, b, .56, 2.98, -.4, -.33)
        ring = [(c + .19 * math.cos(q * math.pi / 8), 2.5 + .33 * math.sin(q * math.pi / 8)) for q in range(16)]
        f.shape(m, shade(DOOR, 1.12), ring, -.31, .03)
        f.shape(m, 'glass__20262a', [(c + (p - c) * .82, 2.5 + (y - 2.5) * .88) for p, y in ring], -.3, .01)
        for y0, y1 in ((.66, 1.28), (1.36, 2.02)):
            diamond(m, f, shade(DOOR, 1.12), a + .06, b - .06, y0, y1, -.31, 4)
        f.block(m, shade(DOOR, 1.1), a, b, 2.05, 2.12, -.36, -.3)
    f.block(m, shade(DOOR, 1.1), s - .035, s + .035, .56, 2.98, -.36, -.28)
    f.block(m, shade(DOOR, .9), s0 + .02, s1 - .02, 2.98, 3.08, -.4, -.27)
    f.block(m, IRON, s - .12, s - .07, 1.5, 1.72, -.33, -.26)
    disc(m, f, 'plain__e8e6dd', s + .02, 3.12, .08, -.1, .16, 8)


def hood(m, f, a, b, shell):
    """Over a window of the ground floor: a carved frieze on its arch, a small cornice, half a shell under a tin vault."""
    s, half = (a + b) / 2, (b - a) / 2
    arch = [(s + half * 1.28 * t, 3.18 + .13 * (1 - t * t)) for t in (-1, -.6, -.2, .2, .6, 1)]
    prism(m, f, WHITE, [*arch, (s + half * 1.28, 3.5), (s - half * 1.28, 3.5)], .1, .12)
    f.moulding(m, WHITE, [(0, 3.46), (.14, 3.47), (.14, 3.52), (.24, 3.55), (.3, 3.62), (0, 3.65)],
               s - half - .26, s + half + .26)
    f.block(m, 'roof_tin__4f5254', s - half - .28, s + half + .28, 3.65, 3.67, -.05, .32)
    if m.full:
        for k in (-1, 1):
            coil(m, f, WHITE, s + k * half * 1.14, 3.33, .1, (90, -330), k, .1, .06, .035, 9)
            for q in range(4):
                leaf(m, f, WHITE, s + k * (.07 + .12 * q), 3.4 - .01 * q, k * (30 if q % 2 else -30), .15, .07, .1, .035)
        beads(m, f, [(s - half - .1, 3.54), (s + half + .1, 3.54)], .15)
    if not shell:
        return
    n = 8 if m.full else 4
    ring = [(s + .34 * math.cos(math.pi * q / n), 3.66 + .3 * math.sin(math.pi * q / n)) for q in range(n + 1)]
    f.shape(m, WHITE, ring, .24, 0)
    f.shape(m, shade(WHITE, .9), [(s + (p - s) * .74, 3.66 + (y - 3.66) * .74) for p, y in ring], .255, .02 if m.full else 0)
    for (p, y), (q, z) in zip(ring, ring[1:]):
        m.face('roof_tin__6f7d86', [f.p(p, y, .27), f.p(q, z, .27), f.p(q, z, 0), f.p(p, y, 0)],
               (f.f.d[0] * (p + q - 2 * s), y + z - 7.32, f.f.d[1] * (p + q - 2 * s)))
    if m.full:
        for q in range(7):
            a = math.pi * (q + .5) / 7
            leaf(m, f, WHITE, s + .13 * math.cos(a), 3.67 + .12 * math.sin(a), math.degrees(a), .2, .05, .255, .025)


def corbel(m, f, s):
    f.block(m, WHITE, s - .15, s + .15, 7.98, 8.09, -.05, .48)
    if not m.full:
        f.block(m, WHITE, s - .12, s + .12, 7.82, 7.98, -.05, .34)
        return
    f.block(m, WHITE, s - .17, s + .17, 8.06, 8.12, -.05, .54)
    f.block(m, shade(WHITE, .92), s - .12, s + .12, 7.88, 7.98, -.05, .42)
    f.block(m, shade(WHITE, .92), s - .11, s + .11, 7.76, 7.88, -.05, .3)
    for k in (-1, 1):
        coil(m, f, WHITE, s + k * .07, 7.92, .06, (90, -270), k, .42, .035, .025, 7)
        leaf(m, f, WHITE, s + k * .05, 7.8, 90 - k * 12, .16, .08, .3, .06)
    leaf(m, f, WHITE, s, 7.86, 90, .2, .09, .36, .05)
