"""The wing of number 33 along Shevchenka street, three storeys, between the corner block and number 35.

guess: copied from Petliury 2, the neighbour on the left of a-shev-33/00: the same storeys, its cornice, the posts on the roof
edge, ground floor windows of the usual width over a high plinth, a door under a panel and one tall window of a staircase.
"""
from shevchenka_33_parts import (BROWN, DOOR, FIELD, GLASS, JOINTS, PEACH, PIER, PLINTH, RED, SOFFIT, TIN, TRIM, WHITE, WINE,
                                 face, frame, joints, panel, pipe, posts, rail, rough, run, window)
from shevchenka_33_tower import FLOORS
from shevchenka_35_parts import course
from sight_kit import UP, flight, shade

FOOT, RIDGE = .5, 14.35                                     # top of the plinth, top of the roof
BAND = [(0, 10.95), (.04, 10.98), (.04, 11.06), (.1, 11.12), (.1, 11.2), (0, 11.22)]
CORNICE = [(0, 11.72), (.06, 11.75), (.08, 11.85), (.2, 11.98), (.4, 12.3), (.46, 12.33), (.46, 12.45), (.55, 12.52), (0, 12.53)]
EDGE = [(0, 12.535), (.55, 12.52), (.6, 12.52), (.6, 12.6), (0, 12.64)]
STAIRS = (3, 8)                                             # the bays of the courtyard with staircases


def wing(m, west, south, back, grade):
    street(m, west)
    courtyard(m, back, grade)
    panel(m, south, FIELD, 0, south.length, south.foot, 12.6)
    south.shape(m, FIELD, [(-.6, 12.6), (south.length + .6, 12.6), (south.length / 2, RIDGE)], 0)
    roof(m, west, south, back)
    for w in (west, back):
        w.solid(m, 0, w.length, 12)


def bays(f, count):
    return [f.length * (k + .5) / count for k in range(count)]


def street(m, f):
    middles = bays(f, 11)
    holes, low, gaps = [], [], []
    for k, s in enumerate(middles):
        for row, (y0, y1) in enumerate(FLOORS[:2]):
            holes.append(window(m, f, s, y0, y1, paint=(WINE, BROWN, WINE, WHITE)[(k * 3 + row) % 4]))
        rough(m, f, s - .7, s + .7, FLOORS[1][0] - 1.08, FLOORS[1][0] - .64)
        low.append(window(m, f, s, .86, 2.68, 1.22, BROWN, WHITE, plain=True))
        gaps.append((s - .75, s + .75, .7, 2.82))
    panel(m, f, FIELD, 0, f.length, 3.6, 12.2, holes)
    panel(m, f, PEACH, 0, f.length, FOOT, 3.12, low)
    panel(m, f, RED, 0, f.length, 3.12, 3.6)
    foot(m, f, 0, f.length)
    joints(m, f, 0, f.length, gaps, JOINTS[1:])
    for s in (.35, f.length / 11 * 4, f.length / 11 * 8, f.length - .3):
        pipe(m, f, s, 12.6, 3.98, reach=.52)
        pipe(m, f, s, 3.45, -.75, reach=.1)


def foot(m, f, s0, s1):
    panel(m, f, PLINTH, s0, s1, f.foot, FOOT - .05, (), .04)
    run(m, f, WHITE, s0, s1, [(.04, FOOT - .05), (.06, FOOT - .04), (.06, FOOT + .02), (0, FOOT + .03)])


def courtyard(m, f, grade):
    """Bays from the south: windows without panels, two staircases."""
    middles = bays(f, 11)
    holes, walls = [], []
    at = 0
    for k, s in enumerate(middles):
        if k in STAIRS:
            holes += [staircase(m, f, s), door(m, f, s, grade)]
            foot(m, f, at, s - 1.02)
            at = s + 1.02
            continue
        for y0, y1 in ((.86, 2.68), *FLOORS[:2]):
            walls.append(window(m, f, s, y0, y1, plain=True, paint=(BROWN, WHITE, WINE)[(k + int(y0)) % 3]))
    foot(m, f, at, f.length)
    # the plinth stops at the doors, so the plaster of these two bays goes down to the ground
    step = f.length / 11
    edges = [0, *(middles[k] + side * step / 2 for k in STAIRS for side in (-1, 1)), f.length]
    for k, (a, b) in enumerate(zip(edges, edges[1:])):
        panel(m, f, FIELD, a, b, f.foot if k % 2 else 0, 12.2, [h for h in holes + walls if a < h.s < b])
    run(m, f, WHITE, 0, f.length, [(0, 3.5), (.08, 3.58), (.14, 3.74), (.14, 3.84), (0, 3.9)])
    for s in (.4, step * 5, f.length - .4):
        pipe(m, f, s, 12.6, -.9, reach=.52)


def staircase(m, f, s):
    """The tall window: three panes wide, rails in groups."""
    low, top, half = 5.06, 10.55, .62
    if m.full:
        frame(m, f, TRIM, s - half - .25, s + half + .25, low, top + .3, .14, .08)
        frame(m, f, TRIM, s - half - .12, s + half + .12, low, top + .18, .18, .04)
        f.block(m, TRIM, s - half - .3, s + half + .3, low - .14, low - .01, -.05, .15)
        for a in (-half + .035, -.2, .2, half - .035):
            rail(m, f, BROWN, s + a - .03, s + a + .03, low, top, -.2, -.12)
        for k in range(11):
            y = low + (top - low) * k / 10
            wide = .06 if k in (0, 2, 4, 8, 10) else .025
            rail(m, f, BROWN, s - half, s + half, max(low, y - wide), min(top, y + wide), -.2, -.11)
    else:
        face(m, f, TRIM, s - half - .2, s + half + .2, low - .1, top + .25, .02)
    return f.hole(s, low, 2 * half, top - low, back=GLASS, deep=.22)


def door(m, f, s, grade):
    """Two dark red leaves in a white frame, a rough panel over them, a landing with steps where the yard lies lower."""
    low, top, half = -.62, 1.76, .72
    if m.full:
        frame(m, f, WHITE, s - half - .3, s + half + .3, low, top + .3, .14, .09)
        frame(m, f, WHITE, s - half - .17, s + half + .17, low, top + .17, .18, .05)
        frame(m, f, WHITE, s - 1.02, s + 1.02, 2.2, 3.05, .13, .06, sill=True)
        face(m, f, 'stone_rubble__cfa08c', s - .89, s + .89, 2.33, 2.92, .025)
        rail(m, f, shade(DOOR, .6), s - .02, s + .02, low, 1.3, -.2, -.15)
        rail(m, f, shade(DOOR, .8), s - half, s + half, 1.3, 1.38, -.2, -.14)
        for side in (-1, 1):
            a, b = sorted((s + side * .12, s + side * .6))
            for c, d in ((-.45, .2), (.35, 1.18)):
                rail(m, f, shade(DOOR, 1.25), a, b, c, d, -.2, -.17)
        rail(m, f, 'metal_painted__9b9a94', s + .06, s + .09, .3, .5, -.2, -.13)
    ground = grade(*f.at(s, 2)) - f.y
    f.block(m, 'stone_plinth__97948d', s - 1.1, s + 1.1, f.foot, low, 0, 1.3, sunk=True)
    m.deck(1.1, (*f.at(s, 0), f.y + low), (*f.at(s, 1.3), f.y + low))
    if ground < low - .1:
        flight(m, 'stone_plinth__97948d', f.at(s, 1.28), f.at(s, 1.3 + .3 * round((low - ground) / .16)), 1.1, f.y + low,
               f.y + ground + .02, .16, grade)
    return f.hole(s, low, 2 * half, top - low, back=DOOR, deep=.2)


def roof(m, west, south, back):
    """Cornices along both long sides, a low roof of tin, posts with rods on the edge of the street side."""
    y = west.y
    for f in (west, back):
        path = [f.f.a, f.f.b]
        course(m, TRIM, path, y, BAND if m.full else [BAND[0], BAND[4], BAND[5]])
        course(m, SOFFIT, path, y, CORNICE if m.full else [CORNICE[0], *CORNICE[-2:]])
        course(m, TIN, path, y, EDGE)
    ridge = south.p(south.length / 2, RIDGE), west.p(0, RIDGE, -south.length / 2)
    out = .6
    m.face(TIN, [west.p(0, 12.6, out), west.p(west.length, 12.6, out), ridge[0], ridge[1]], UP)
    m.face(TIN, [back.p(0, 12.6, out), back.p(back.length, 12.6, out), ridge[1], ridge[0]], UP)
    for f, s, sign in ((west, 0, -1), (back, back.length, 1)):    # the open ends of the eaves beside the corner block
        m.face(TIN, [f.p(s, 12.6, 0), f.p(s, 12.6, out), f.p(s, 12.77, 0)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    step = west.length / 11
    spans = [(step * k - .38, step * k + .38) for k in range(1, 11)] + [(west.length - 1.5, west.length - .05)]
    posts(m, west, [(.15, 1.0), *spans], 12.55, .84)
    for k in (2, 5, 8) if m.full else ():
        s = back.length * (k + .1) / 11
        back.block(m, 'brick_old__9a6a50', s - .35, s + .35, 13, 15, -3.2, -2.5, sunk=False)
        back.block(m, PIER, s - .42, s + .42, 15, 15.12, -3.27, -2.43, sunk=False)
