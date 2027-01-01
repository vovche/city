"""Parts of the house on Petliury street 2: its fronts, staircase windows, doors, cornice, roof, landing.

`s` runs from the left end of a wall seen from outside, heights over the plinth top of number 33. On the street the
measures of the photograph count from the joint with number 33, the right end; there the front turns back to the pier
of number 33 with a short wall.
"""
from shevchenka_33_parts import (BROWN, DOOR, FIELD, GLASS, LEDGE, PIER, PLINTH, SOFFIT, TIN, TRIM, WHITE, WINE, ZINC,
                                 face, frame, joints, panel, pipe, posts, rail, rough, run, window, wire)
from shevchenka_35_parts import course
from sight_kit import UP, flight, lathe, shade

ORANGE, FRIEZE, ROSE = 'plaster_worn__e0845b', 'plaster_worn__b97c52', 'stone_rubble__cfa08c'
STONE, FLOOR, PORCELAIN = 'stone_plinth__97948d', 'floor_stone_plinth__8b8a86', 'plaster_worn__e9e5dc'
FOOT, LOW, EAVES, RIDGE = .47, 3.38, 13.02, 14.8            # plinth, orange storey, tin edge, ridge
FLOORS = ((5.06, 6.95), (8.8, 10.63))
SHOP = 1.39, 3.3                                            # windows of the ground floor
JOINTS = (1.12, 1.69, 2.22, 2.81, 3.35)
STAIR, FIRST = 2.65, 6.15                                   # from the joint: the staircase, the first axis of windows
HALF = .83                                                  # half width of the doors
DOORS = (-.16, 1.79), (-.62, 1.79)                          # threshold and head: guess in the east, photograph
HOOD = 2.54, 3.35                                           # the rough panel over the door
STEPS = 2.05                                                # the foot of the steps before the wall
UPPER = 1.4                                                 # width of the windows
STRING = [(0, 3.8), (.06, 3.82), (.08, 3.9), (.2, 4.0), (.26, 4.07), (0, 4.08)]
SLAB = [(0, 4.07), (.26, 4.07), (.32, 4.08), (.32, 4.22), (0, 4.28)]
BAND = [(0, 11.35), (.04, 11.38), (.04, 11.46), (.1, 11.52), (.1, 11.62), (0, 11.64)]
CORNICE = [(0, 12.12), (.06, 12.15), (.08, 12.25), (.2, 12.4), (.4, 12.62), (.46, 12.65)]
BOARD = [(.46, 12.65), (.46, 12.85), (.55, 12.94), (0, 12.95)]
AHEAD, OVER = .35, 1.0                                      # the front before the line of number 33, over its pier
DYING = 1.2                                                 # how far the courtyard eaves run into the wing's roof
EDGE = [(0, 12.955), (.55, 12.94), (.6, 12.94), (.6, EAVES), (0, 13.06)]


def axes(f):
    """The middles of the two staircases and of the five windows between them."""
    a, b = f.length - FIRST, FIRST
    return (STAIR, f.length - STAIR), [b + (a - b) * k / 4 for k in range(5)]


def street(m, f):
    stairs, middles = axes(f)
    high, low, gaps = [], [], []
    for k, s in enumerate(middles):
        for row, (y0, y1) in enumerate(FLOORS):
            paint = (BROWN, WHITE)[row] if k == 4 else (WINE, BROWN, WINE, WHITE)[(k * 3 + row) % 4]
            high.append(window(m, f, s, y0, y1, UPPER, paint=paint))
        rough(m, f, s - .87, s + .87, 7.71, 8.19)
        low.append(low_window(m, f, s))
        gaps.append((s - .77, s + .77, SHOP[0] - .3, SHOP[1]))
    for s, (sill, top) in zip(stairs, DOORS):
        high.append(staircase(m, f, s))
        low.append(door(m, f, s, sill, top))
        gaps += [(s - 1.32, s + 1.32, 0, 2.21), (s - 1.32, s + 1.32, *HOOD)]
    panel(m, f, FIELD, 0, f.length, 3.8, 12.2, high)
    panel(m, f, FRIEZE, 0, f.length, LOW, 3.8)
    panel(m, f, ORANGE, 0, f.length, f.foot, LOW, low)
    edges = [0, *(s + side * HALF for s in stairs for side in (-1, 1)), f.length]
    for a, b in zip(edges[::2], edges[1::2]):
        plinth(m, f, a, b)
    joints(m, f, 0, f.length, gaps, JOINTS)
    pipe(m, f, .4, EAVES, 4.3, reach=.52)
    pipe(m, f, .4, 3.75, -.5, reach=.1)
    joint_pipe(m, f)
    if m.full:
        cable(m, f, f.length - .9)


def corner(m, f):
    """The short wall from the front back to the pier of number 33."""
    for mat, y0, y1 in ((FIELD, 3.8, 12.2), (FRIEZE, LOW, 3.8), (ORANGE, f.foot, LOW)):
        panel(m, f, mat, 0, f.length, y0, y1)
    joints(m, f, -.025, f.length, (), JOINTS)
    f.block(m, PLINTH, -.04, f.length, f.foot, FOOT - .05, -.05, .04)
    run(m, f, WHITE, -.06, f.length, [(.04, FOOT - .05), (.06, FOOT - .04), (.06, FOOT + .02), (0, FOOT + .03)])


def joint_pipe(m, f):
    """A funnel before the eaves, a slanting piece back into the corner on number 33, an elbow under the string."""
    top, wall = f.length + .3, (f.length + .08, .19 - AHEAD)
    down = [f.p(top, 12.75, .7), f.p(top, 11.95, .7), f.p(wall[0], 9.8, wall[1]), f.p(wall[0], 4.2, wall[1])]
    for a, b in zip(down, down[1:]):
        m.beam(ZINC, a, b, .1)
    if m.full:
        lathe(m, ZINC, f.at(top, .7), f.y, [(.05, 12.7), (.1, 12.9), (.11, 13.0), (.02, 12.99)], 8)
        for y in (9.6, 7.5, 5.4):
            lathe(m, ZINC, f.at(*wall), f.y, [(.05, y), (.08, y + .01), (.08, y + .05), (.05, y + .06)], 7)
        m.beam(ZINC, f.p(f.length + .15, 3.9, .1), f.p(f.length + .15, 3.5, .1), .1)
        m.beam(ZINC, f.p(f.length + .15, 3.53, .1), f.p(f.length + .24, 3.4, .16), .1)


def plinth(m, f, s0, s1):
    f.block(m, PLINTH, s0, s1, f.foot, FOOT - .05, -.05, .04)
    run(m, f, WHITE, s0, s1, [(.04, FOOT - .05), (.06, FOOT - .04), (.06, FOOT + .02), (0, FOOT + .03)])


def low_window(m, f, s):
    """Ground floor: no frame of plaster but a white edge, two leaves under a light, a thick white sill."""
    low, top = SHOP
    left, right, light = s - .72, s + .72, top - .62
    f.block(m, WHITE, left - .15, right + .15, low - .2, low - .005, -.05, .15)
    if m.full:
        for a, b, c, d in ((left - .05, left, low, top), (right, right + .05, low, top),
                           (left - .05, right + .05, top, top + .04)):
            rail(m, f, WHITE, a, b, c, d, 0, .018)
        bar = lambda a, b, c, d, k=0.0: rail(m, f, WINE, a, b, c, d, -.2, -.12 + k)
        for a, b in ((left, left + .08), (right - .08, right)):
            bar(a, b, low, top)
        for a, b in ((low, low + .08), (top - .07, top)):
            bar(left + .08, right - .08, a, b)
        bar(left + .08, right - .08, light - .05, light + .05, .02)
        bar(s - .06, s + .06, low + .08, light - .05, .01)
        for a, b in ((left + .08, s - .06), (s + .06, right - .08)):
            bar(a, b, light - .4, light - .36, -.02)
    return f.hole(s, low, 1.44, top - low, back=GLASS, deep=.22)


def staircase(m, f, s):
    """The tall window: three panes wide, with heavy rails under the top light and twice below."""
    low, top, half = 5.4, 10.74, .72
    if m.full:
        frame(m, f, TRIM, s - half - .37, s + half + .37, low, top + .34, .13, .085)
        frame(m, f, TRIM, s - half - .24, s + half + .24, low, top + .21, .11, .055)
        frame(m, f, TRIM, s - half - .13, s + half + .13, low, top + .1, .13, .03)
        f.block(m, TRIM, s - half - .45, s + half + .45, low - .16, low - .005, -.05, .16)
        for a in (-half + .04, -.24, .24, half - .04):
            rail(m, f, BROWN, s + a - .035, s + a + .035, low, top, -.2, -.12)
        for t in (0, .08, .18, .29, .41, .51, .61, .71, .84, .92, 1):
            wide = .06 if t in (0, .18, .41, .84, 1) else .02
            y = low + (top - low) * t
            rail(m, f, BROWN, s - half, s + half, max(low, y - wide), min(top, y + wide), -.2,
                 -.11 if wide > .02 else -.13)
    else:
        face(m, f, TRIM, s - half - .35, s + half + .35, low - .12, top + .32, .02)
    return f.hole(s, low, 2 * half, top - low, back=GLASS, deep=.22)


def door(m, f, s, sill, top):
    """Two dark red leaves under a fixed board, a stepped white frame down to the plinth, a rough panel above."""
    if m.full:
        frame(m, f, WHITE, s - 1.32, s + 1.32, FOOT, top + .42, .12, .1)
        frame(m, f, WHITE, s - 1.2, s + 1.2, FOOT, top + .3, .14, .07)
        frame(m, f, WHITE, s - 1.06, s + 1.06, FOOT, top + .16, .23, .045)
        frame(m, f, WHITE, s - 1.32, s + 1.32, *HOOD, .13, .07, sill=True)
        face(m, f, ROSE, s - 1.19, s + 1.19, HOOD[0] + .13, HOOD[1] - .13, .025)
        rail(m, f, shade(DOOR, .6), s - .02, s + .02, sill, 1.3, -.2, -.15)
        rail(m, f, shade(DOOR, .8), s - HALF, s + HALF, 1.28, 1.36, -.2, -.14)
        for side in (-1, 1):
            a, b = sorted((s + side * .14, s + side * .7))
            for c, d in ((sill + .17, .2), (.35, 1.16)):
                rail(m, f, shade(DOOR, 1.25), a, b, c, d, -.2, -.17)
        rail(m, f, 'metal_painted__9b9a94', s + .06, s + .09, .3, .5, -.2, -.13)
        for mat, y0, y1 in ((PLINTH, sill - .05, FOOT), (WHITE, FOOT, top + .03)):
            for a, b in ((s - HALF - .03, s - HALF + .02), (s + HALF - .02, s + HALF + .03)):
                f.block(m, mat, a, b, y0, y1, -.2, .02, sunk=True)
        f.block(m, WHITE, s - HALF, s + HALF, top - .02, top + .03, -.2, .02, sunk=True)
    else:
        face(m, f, WHITE, s - 1.3, s + 1.3, FOOT, top + .4, .02)
        face(m, f, ROSE, s - 1.3, s + 1.3, *HOOD, .035)
    f.block(m, STONE, s - HALF, s + HALF, sill - .1, sill + .02, -.19, .06)
    return f.hole(s, sill, 2 * HALF, top - sill, back=DOOR, deep=.2)


def cable(m, f, s):
    """Four insulators beside the staircase and the cable that hangs from them to the ground floor."""
    dark = 'metal_painted__2b2a28'
    for a, y in ((s - .3, 7.95), (s + .3, 7.9), (s - .24, 7.55), (s + .26, 7.45)):
        m.beam(dark, f.p(a, y - .08, 0), f.p(a, y - .08, .12), .025)
        lathe(m, PORCELAIN, f.at(a, .12), f.y,
              [(.02, y - .1), (.055, y - .06), (.04, y + .02), (.055, y + .05), (.02, y + .1)], 7)
    wire(m, f, dark, [(s - .3, 7.9), (s - .1, 7.7), (s + .26, 7.45)], .13, .02)
    wire(m, f, dark, [(s - .24, 7.55), (s - .28, 6.4), (s - .38, 4.8), (s - .4, 4.3)], .13, .025)


def plain_wall(m, f, middles):
    """A side that no photograph shows: windows with one step of plaster, no panels, no joints."""
    holes = [window(m, f, s, y0, y1, 1.3, plain=True, paint=(BROWN, WHITE, WINE)[(k * 2 + row) % 3])
             for k, s in enumerate(middles) for row, (y0, y1) in enumerate((SHOP, *FLOORS))]
    panel(m, f, FIELD, 0, f.length, f.foot, 12.2, holes)
    plinth(m, f, 0, f.length)


def end(m, f):
    plain_wall(m, f, [f.length * .28, f.length * .72])


def courtyard(m, f):
    plain_wall(m, f, [f.length * (k + .5) / 8 for k in range(8)])
    for s in (f.length / 2, f.length - .4):                  # the corner has the pipe of number 33
        pipe(m, f, s, EAVES, 4.3, reach=.52)
        pipe(m, f, s, 3.75, -1.0, reach=.1)


def cornice(m, path, south, y):
    """String, band, cornice and tin edge along the free sides, from number 33 round to the pier of number 33.

    In the courtyard the higher eaves run on into the roof of the wing of number 33."""
    eaves = [south.at(-DYING), *path[1:]]
    few = lambda profile, *keep: profile if m.full else [profile[k] for k in keep]
    for mat, profile in ((WHITE, few(STRING, 0, 4, 5)), (LEDGE, few(SLAB, 1, 3, 4)), (SOFFIT, few(BAND, 0, 4, 5))):
        course(m, mat, path, y, profile)
    for mat, profile in ((SOFFIT, few(CORNICE, 0, 5)), (TRIM, BOARD), (TIN, EDGE)):
        course(m, mat, eaves, y, profile)


def roof(m, north, east, south):
    """A low roof of tin, hipped in the east; it ends at the higher corner block. Posts with rods on the street side."""
    out, long, half = .6, north.length, east.length / 2
    joint, back = long - OVER, -AHEAD - .01
    rise = lambda o: EAVES + (RIDGE - EAVES) * (out - o) / (out + half)
    far = north.p(half, RIDGE, -half)
    near = north.p(joint, RIDGE, -half)
    corner_n, corner_s = north.p(-out, EAVES, out), south.p(south.length + out, EAVES, out)
    m.face(TIN, [corner_n, north.p(joint, EAVES, out), near, far], UP)
    tip, top = north.p(long + out, EAVES, out), north.p(long + back, rise(back), back)
    m.face(TIN, [north.p(joint, EAVES, out), tip, top, north.p(joint, rise(back), back)], UP)
    m.face(TIN, [tip, north.p(long + out, EAVES, back), top], UP)
    m.face(TIN, [south.p(-DYING, EAVES, out), south.p(0, EAVES, out), south.p(0, rise(0), 0),
                 south.p(-DYING, rise(0), 0)], UP)
    m.face(TIN, [south.p(0, EAVES, out), corner_s, far, near], UP)
    m.face(TIN, [corner_s, corner_n, far], UP)
    stairs, middles = axes(north)
    line = [stairs[0], *middles, stairs[1]]
    spans = [((a + b) / 2 - .45, (a + b) / 2 + .45) for a, b in zip(line, line[1:])]
    posts(m, north, [(.05, 1.6), *spans, (long - 1.6, long - .12)], 13.0, .9)
    for s in (5.2, 12.0, 18.9):
        north.block(m, 'brick_old__9a6a50', s - .4, s + .4, 13.8, 15.6, -7.6, -6.9)
        if m.full:
            north.block(m, PIER, s - .47, s + .47, 15.6, 15.72, -7.67, -6.83)


def landing(m, f, grade):
    """Slabs before both doors with a low cheek on their eastern side; steps down to the pavement beside the joint.

    The wall of the terrace of number 33 bounds them in the west, the mapped footway (3 m wide) in the north."""
    for s, (sill, _), out in zip(axes(f)[0], DOORS, (1.35, .7)):
        left, right = s - 1.75, min(s + 1.75, f.length - OVER - .36)
        middle, wide = s + .25, 1.0
        ground = min(grade(*f.at(middle + a, STEPS)) - f.y for a in (-wide, wide))
        f.block(m, STONE, left, right, f.foot, sill - .03, .045, out)
        m.face(FLOOR, [f.p(a, sill, o) for a, o in ((left, .045), (right, .045), (right, out), (left, out))], UP)
        cheek = left - .15
        f.block(m, STONE, cheek - .15, cheek + .14, f.foot, sill + .18, .045, out)
        f.block(m, WHITE, cheek - .19, cheek + .18, sill + .18, sill + .26, .045, out + .04)
        m.solid(f.at(cheek, .1), f.at(cheek, out), .15, f.y + f.foot, f.y + sill + .26)
        m.deck((right - left) / 2, (*f.at((left + right) / 2, 0), f.y + sill),
               (*f.at((left + right) / 2, out), f.y + sill))
        if ground < sill - .1:
            flight(m, STONE, f.at(middle, out), f.at(middle, STEPS), wide,
                   f.y + sill, f.y + ground + .02, .16, grade)


def cellar(m, f, grade):
    """The low wall with a slab before the plinth, east of the first door: the light well of the cellar under boards."""
    s0, s1, out, top = f.length - 7.6, f.length - 4.75, 1.15, -.33
    for a, b, c, d in ((s0, s1, out - .25, out), (s0, s0 + .25, .045, out - .25), (s1 - .25, s1, .045, out - .25)):
        f.block(m, STONE, a, b, f.foot, top - .08, c, d)
        if m.full:
            f.block(m, shade(STONE, 1.12), a - .03, b + .03, top - .08, top,
                    c if c < .1 else c - .03, d + (.03 if c > .1 else -.03))
    f.block(m, 'wood_planks__5a5048', s0 + .25, s1 - .25, f.foot, top - .16, .045, out - .25)
    m.solid(f.at(s0, out / 2), f.at(s1, out / 2), out / 2, f.y + f.foot, f.y + top)
