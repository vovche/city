"""Parts of the house at Danyla Halytskoho street 2: windows, grey corner strips, patches of the plaster, pipes, the
roof.

A wall is a lesi_38_parts.Wall; heights are metres over the sills of the ground floor.
"""
import math

from lesi_55_parts import sash
from sight_kit import DOWN, UP, old_roofs, shade

PINK, OCHRE = 'plaster_worn__d8b29c', 'plaster_worn__cda784'
BARE, DAMP, BRICK = 'plaster_worn__c0b8a7', 'plaster_worn__8b8c84', 'brick_old__a5745f'
STRIP = 'plaster_worn__a9aba6', 'plaster_worn__9a9e9d', 'plaster_worn__b5b3aa'
JOINT, PLINTH, LINING = 'plaster_worn__6f716d', 'plaster_worn__595e61', 'plaster_worn__c9c4ba'
BROWN, YELLOW, PLASTIC = 'wood_planks__6b3428', 'wood_planks__a08858', 'plain__e6e9ea'
SILL, SLATE, IRON = 'metal_painted__6a4238', 'roof_slate__8f8c86', 'metal_painted__26282a'
FOOT, EAVE, OVER, PITCH = -3.5, 8.95, .42, .45
STEP = -.12                                                 # the southern part of the eastern wall stands back
CORNICE = [(STEP - .02, 7.93), (.05, 7.93), (.05, 8.06), (.1, 8.1), (.1, 8.26), (.16, 8.32), (.2, 8.44), (.3, 8.48),
           (.3, 8.69)]
EDGE = [(.3, 8.69), (OVER, 8.7), (OVER, EAVE - OVER * PITCH)]    # the thin dark edge of the roof
COURSE, LOW = .243, -.68                                    # the height of a stone of the strips; one joint lies at LOW


def plane(m, f, mat, s0, s1, y0, y1, holes=(), o=0.0):
    """A wall face `o` metres out of the line, with its openings."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=LINING)


def window(m, f, s, y, paint, o=0.0, half=.575, high=1.6):
    """A sunk window: brown sashes under a light, or white plastic ones without a crossbar; a sill of sheet metal."""
    if m.full:
        f.block(m, SILL, s - half - .04, s + half + .04, y - .035, y + .022, o - .2, o + .07)
    if paint == PLASTIC:
        return plastic(m, f, s - half, s + half, y, y + high, o)
    hole = sash(m, f, s - half, s + half, y, y + high, y + high * .66, o, paint)
    if m.full:                                              # the little airing pane at the left
        f.block(m, paint, s - half + .1, s - .05, y + high * .44, y + high * .44 + .045, o - .2, o - .13)
    return hole


def plastic(m, f, a, b, y0, y1, o):
    """Two leaves of white plastic."""
    c = (a + b) / 2
    if not m.full:
        f.block(m, PLASTIC, c - .06, c + .06, y0, y1, o - .05, o + .055)
        return f.hole(a, b, y0, y1)
    for u, v, w, h in ((a, a + .09, y0, y1), (b - .09, b, y0, y1), (c - .07, c + .07, y0 + .09, y1 - .09),
                       (a + .09, b - .09, y0, y0 + .09), (a + .09, b - .09, y1 - .09, y1)):
        f.block(m, PLASTIC, u, v, w, h, o - .2, o - .12)
    return f.hole(a, b, y0, y1, deep=.22)


def opening(m, f, s, y, paint, o=0.0):
    """A glazed door to a balcony, two leaves."""
    half, high = .49, 2.3
    hole = sash(m, f, s - half, s + half, y, y + high, y + high * .7, o, paint)
    if m.full:
        f.block(m, paint, s - half + .06, s + half - .06, y + .05, y + .6, o - .2, o - .13)
        f.block(m, paint, s - .055, s + .055, y + high * .7, y + high - .06, o - .2, o - .1)
    return hole


def door(m, f, s, ground):
    """The door of a staircase in the yard (guess): boards, a step, a small sheet-metal roof."""
    y0 = ground + .16
    f.block(m, 'stone_plinth__8f8c84', s - .8, s + .8, FOOT, y0, 0, .7)
    f.block(m, 'roof_tin__7a7f80', s - .85, s + .85, y0 + 2.3, y0 + 2.35, -.02, .75)
    if m.full:
        for k in range(7):
            f.block(m, BROWN, s - .5 + k / 7, s - .5 + (k + 1) / 7 - .012, y0 + .01, y0 + 2.08, -.2, -.14)
        f.block(m, IRON, s + .36, s + .39, y0 + .95, y0 + 1.15, -.15, -.09)
    return f.hole(s - .52, s + .52, y0, y0 + 2.1, back=shade(BROWN, .6), deep=.22)


def strip(m, f, s0, s1, bricks=()):
    """A strip of flat grey stones with sunk joints, from the ground to the cornice.

    `bricks`: (the lowest stone, how far the bare bricks reach in from the right end, for every third of a stone)."""
    if not m.full:
        f.block(m, STRIP[1], s0, s1, FOOT, 7.92, -.02, .06)
        return
    f.block(m, JOINT, s0 + .012, s1 - .012, FOOT, 7.92, -.02, .03)
    first, last = math.floor((-2.4 - LOW) / COURSE), math.ceil((7.92 - LOW) / COURSE)
    for k in range(first, last):
        y = LOW + k * COURSE
        mat = STRIP[int(math.sin(k * 7.3 + s0 * 3.1) * 971) % 3]
        if bricks and bricks[0] <= k < bricks[0] + len(bricks[1]) // 3:
            for j in range(3):
                bare = bricks[1][(k - bricks[0]) * 3 + j]
                if s1 - bare > s0 + .02:
                    f.block(m, mat, s0, s1 - bare, y + (COURSE * j / 3 or .02), y + COURSE * (j + 1) / 3, .02, .06)
            f.block(m, BRICK, s0 + .004, s1 - .004, y - .008, y + COURSE + .008, .01, .045)
            continue
        f.block(m, mat, s0, s1, FOOT if k == first else y + .02, min(y + COURSE, 7.92), .02, .06)


def noise(k, s):
    """A steady number from -1 to 1."""
    return 2 * (math.sin(k * 12.9898 + s * 78.233) * 43758.5453 % 1) - 1


def ragged(points, closed=True, rough=.07, step=.13):
    """A line [(s, y), ...] broken into short uneven pieces; its given points stay,
    and so do its upright and level pieces."""
    out = []
    for (a, b), (c, d) in zip(points, points[1:] + points[:1] if closed else points[1:]):
        long = math.dist((a, b), (c, d))
        count = max(1, round(long / step)) if a != c and b != d else 1
        for k in range(count):
            t, by = k / count, rough * noise(k, a + b) if k else 0
            out.append((a + (c - a) * t - (d - b) / long * by, b + (d - b) * t + (c - a) / long * by))
    return out if closed else out + [points[-1]]


def patch(m, f, mat, points, o=0.0, rise=.022, rough=.07):
    """Lost paint or fallen plaster inside the line `points`: a sheet a finger thick with a torn edge."""
    f.shape(m, mat, ragged(points, rough=rough) if m.full else points, o + rise, rise - .002 if m.full else 0)


def damp(m, f, line, o=0.0):
    """The grey repaired foot of the wall under `line`, given from left to right; it may pass a corner of the house."""
    if m.full:
        line = ragged(line, False)
    f.shape(m, DAMP, [(line[0][0], FOOT), (line[-1][0], FOOT), *line[::-1]], o + .024, .02 if m.full else 0)


def wave(s0, s1, high, left, right):
    """A wavy upper edge for `damp`; at its ends it has the heights `left` and `right`."""
    count, line = max(2, round((s1 - s0) / .8)), []
    for k in range(count + 1):
        s = s0 + (s1 - s0) * k / count
        y = high + .2 * math.sin(s * 1.7) + .11 * math.sin(s * 4.1 + 1)
        line.append((s, left if k == 0 else right if k == count else y))
    return line


def pipe(m, f, s, grade, brown, o=0.0, turn=1.0, elbow=False):
    """A rainwater pipe: brown, zinc below the height `turn`, a shoe over the pavement.

    `elbow`: its head is of zinc too."""
    low, zinc = grade(*f.at(s, .2)) - f.y, 'metal_painted__a3abae'
    head = zinc if elbow else brown
    f.tube(m, head, [(s, 8.55, OVER + .02), (s, 8.35, OVER + .02), (s, 7.75, o + .1), (s, 7.4, o + .1)], .115)
    f.tube(m, brown, [(s, 7.4, o + .1), (s, turn, o + .1)], .11)
    f.tube(m, zinc, [(s, turn, o + .1), (s, low + .4, o + .1), (s, low + .2, o + .3)], .125)
    if m.full:
        f.block(m, head, s - .12, s + .12, 8.5, 8.68, OVER - .02, OVER + .16)
        for y in (.2, 3.0, 6.0):
            f.block(m, IRON, s - .08, s + .08, y, y + .03, o - .02, o + .17)


def hood(m, f, s, o):
    """The little sheet-metal roof and the grille over a ground-floor window (photograph 00, left edge)."""
    sheet = [f.p(s + u, y, o + q) for u, y, q in ((-.7, 1.72, .42), (.7, 1.72, .42), (.7, 1.98, .02), (-.7, 1.98, .02))]
    m.face('roof_tin__8f999f', sheet, UP)
    m.face('roof_tin__8f999f', sheet, DOWN)
    if not m.full:
        return
    for k in range(9):
        a = s - .54 + 1.08 * k / 8
        f.block(m, IRON, a - .009, a + .009, .03, 1.57, o - .03, o - .012)
    for y in (.1, .5, 1.05, 1.5):
        f.block(m, IRON, s - .56, s + .56, y, y + .02, o - .034, o - .008)


def roof(m, ring, y):
    """Hipped slate roofs over the two wings of one pitch, cut along their valleys, with a ridge (guess)."""
    nw, ne, se, a, b, sw = ring
    u, v = (b[0] - sw[0], b[1] - sw[1]), (se[0] - ne[0], se[1] - ne[1])
    t = ((ne[0] - sw[0]) * v[1] - (ne[1] - sw[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
    corner = (sw[0] + u[0] * t, sw[1] + u[1] * t)           # where the yard wall would meet the eastern one
    main = old_roofs.Roof([nw, ne, corner, sw], [(0, 0), (30, 30 * PITCH)], OVER)
    deep = (corner[1] - ne[1]) / 2 + ne[1] + .3
    ends = [(b[0] + (a[0] - b[0]) * (deep - b[1]) / (a[1] - b[1]), deep),
            (ne[0] + v[0] * (deep - ne[1]) / v[1], deep), se, a]
    wing = old_roofs.Roof(ends, [(0, 0), (30, 30 * PITCH)], OVER)
    which = lambda r, d: max(range(4), key=lambda i: r.sides[i][4][0] * d[0] + r.sides[i][4][1] * d[1])
    south, east = which(main, (0, 1)), which(main, (1, 0))
    west_w, north_w = which(wing, (-1, 0)), which(wing, (0, -1))
    wing = old_roofs.Roof(ends, [(0, 0), (30, 30 * PITCH)], OVER, gables=(north_w,))
    for r, own in ((main, True), (wing, False)):
        for side, face in r.faces():
            part = [(p[0], p[2]) for p in face]
            if own and side == south:
                part = r.cut(part, lambda p: main.inset(south, p) - wing.inset(west_w, p))
            elif not own:
                other = (lambda p: wing.inset(west_w, p)) if side == west_w else lambda p: main.inset(east, p)
                part = r.cut(part, lambda p: other(p) - main.inset(south, p))
            if len(part) > 2:
                m.face(SLATE, [(x, y + r.rise(r.inset(side, (x, z))), z) for x, z in part], UP)
    half, z = (corner[1] - ne[1]) / 2, (ne[1] + corner[1]) / 2
    west, top = (nw[1] + sw[1]) / 2, y + half * PITCH
    m.beam(shade(SLATE, .8), (nw[0] + half, top - .01, west + (z - west) * .25),
           (ne[0] - half, top - .01, west + (z - west) * .75), .16, .08)
    for x, back in ((nw[0] + 5.2, 1.6), (nw[0] + 13.2, -1.5), (ne[0] - 3.6, 9.5)):
        chimney(m, (x, z + back), y)


def chimney(m, c, y):
    """guess: plastered stacks like those of the neighbour in 01."""
    m.box(BARE, c, (1, 0), .45, .3, y + .3, y + 3.5)
    m.box(BRICK, c, (1, 0), .5, .35, y + 3.5, y + 3.68, bottom=True)
