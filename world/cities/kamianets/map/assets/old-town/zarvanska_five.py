"""Zarvanska 5: the long ochre house on two streets (t_075, t_090, t_092, t_013, t_082; t_002 and tri_057 from afar).

Seven bays to Zarvanska, eleven to the square, two balconies there; the rust walls to the yard are seen in t_076.
A guess: the slanting south-east end, everything behind the tree of the square and the foot of the balcony door.
The ground of the map falls more along Zarvanska Street than the real one: see LIFT.
"""
import math

from pink_parts import plinth
from town_kit import GLASS, IRON, PALE, WHITE, Hole
from zarvanska_parts import (BROWN, LOUVRE, UPVC, WORN, around, casement, glazed, jambs, ledge, railing,
                             scroll, three_light)

OCHRE, BRICK, RUST = 'plaster_worn__d9a44e', 'plaster_worn__a24a35', 'plaster_worn__a5694b'
PLAQUE, OXBLOOD, OCHRE_PIPE = 'plaster_worn__e8dfc6', 'wood_planks__5b2420', 'metal_painted__c79a45'
BELT, SILL, SEAM = 3.33, 4.36, 3.45  # over the floor: string course, upper sills, joint of the storeys
WEST = [(-9.13, 1.3), (-6.15, 1.3), (-3.13, 1.3), (-.07, 1.36), (2.93, 1.28), (5.98, 1.28), (9.08, 1.28)]
SOUTH = [(-14.95 + 2.99 * k, 1.28) for k in range(11)]
LIFT = .34                             # the lower courses north of the street door, where the ground is too high here
HIGH, NARROW = 2.06, .12               # height of the upper windows; the lower ones are that much narrower
SLOPE = math.tan(math.radians(25))


def lower_window(m, f, s, w, floor):
    """The moulded frame of the ground storey on its own sill."""
    y, h, w = floor + .93, 1.86, w - NARROW
    jambs(m, f, s, y, w, h, .27, .06)
    if m.full:
        jambs(m, f, s, y, w + .4, h + .2, .09, .1)
        f.block(m, LOUVRE, s - w / 2 - .02, s + w / 2 + .02, y - .03, y + .03, -.18, .13)
    f.block(m, WHITE, s - w / 2 - .33, s + w / 2 + .33, y - .16, y - .03, -.03, .13)


def upper_frame(m, f, s, w, low, floor):
    """Boards with shoulders under a straight hood; `low`: where the boards begin."""
    top = floor + SILL + .12 + HIGH
    jambs(m, f, s, low, w, top - low, .27, .06)
    a = w / 2 + .27
    if m.full:
        f.block(m, WHITE, s - a - .06, s + a + .06, top + .25, top + .3, -.03, .13)
    f.block(m, WHITE, s - a - .17, s + a + .17, top + .29, top + .47, -.03, .22)
    for u in (-1, 1) if m.full else ():
        c = s + u * (a + .03)
        f.block(m, WHITE, c - .035, c + .035, top - .5, top + .26, -.03, .075)
        f.block(m, WHITE, c - .02, c + .02, top - .62, top - .49, -.03, .06)


def apron(m, f, bays, floor, tall=()):
    """Between the string course and the sills: strips under the frames with drops, plaques between them."""
    y0, y1, h = floor + BELT + .23, floor + SILL + .02, f.length / 2
    edges = [-h]
    for s, w in bays:
        for u in (-1, 1):
            c = s + u * (w / 2 + .14)
            edges += [c - .13, c + .13]
            if s not in tall:
                f.block(m, WHITE, c - .13, c + .13, y0, y1, -.03, .06)
                drop(m, f, c, floor + BELT)
    edges.append(h)
    over = [i for i, (s, _) in enumerate(bays) if s in tall]
    for k in range(0, len(edges), 2):
        if (k // 2) % 2 and (k // 2) // 2 in over:
            continue
        a, b = edges[k], edges[k + 1]
        half = min(.52, (b - a) * .27)
        c = (a + b) / 2
        if b - a > .5:
            f.block(m, PLAQUE, c - half, c + half, y0 + .24, y0 + .53, -.03, .03)


def drop(m, f, s, y):
    """The little hanging bud under a strip."""
    if m.full:
        f.shape(m, WHITE, [(s - .15, y + .01), (s - .15, y - .05), (s - .1, y - .14), (s - .035, y - .19), (s - .025, y - .27),
                           (s + .025, y - .27), (s + .035, y - .19), (s + .1, y - .14), (s + .15, y - .05), (s + .15, y + .01)],
                           .1, .12)
        f.block(m, WHITE, s - .05, s + .05, y - .15, y, .05, .14)


def foot_wall(m, f, bays, foot, floor, grade, skip=(), mat=BRICK, span=None):
    """Red stone courses: vents where the ground is near the floor, cellar windows where it falls away."""
    holes, (left, right) = [], span or (-f.length / 2, f.length / 2)
    for s, w in bays:
        rise = floor - max(grade(*f.at(s + u, .4)) for u in (-.6, 0, .6))
        if s in skip or rise < .25 or not left < s < right:
            continue
        if rise > 1.35:
            high = min(1.25, rise - .5)
            holes.append(Hole(s, floor - .38 - high, 1.0, high, back=GLASS, deep=.25))
        else:
            holes.append(Hole(s + .1, floor - rise + .04, .55, min(.2, max(rise * .4, .13)), back='plain__15130f', deep=.3))
    plinth(m, f, mat, left, right, foot, floor - .05, holes, grade)
    for x in holes if m.full and mat == BRICK else ():
        top = x.y + x.h
        if x.w > .9:
            jambs(m, f, x.s, x.y, x.w, x.h, .13, .075)
        rise = min(.3, floor - .1 - top)
        if rise > .08:
            f.shape(m, WHITE, [(x.s - .1, top), (x.s + .1, top), (x.s + .17, top + rise), (x.s - .17, top + rise)], .12, .12)


def west_front(m, f, foot, floor, eave, grade):
    """Zarvanska Street: the door under a tall window of the stairs, three windows on either side."""
    h, (d, dw) = f.length / 2, WEST[3]
    down = [(s, floor + .93, w - NARROW, 1.86, 0, BROWN, ()) for s, w in WEST if s != d]
    ground = grade(*f.at(d, .3))
    sill = min(floor, ground + .06)
    glazed(m, f, OCHRE, (-h, d - 1), floor + LIFT - .05, floor + SEAM, [x for x in down if x[0] < d], edge=WHITE)
    glazed(m, f, OCHRE, (d + 1, h), floor - .05, floor + SEAM, [x for x in down if x[0] > d], edge=WHITE)
    glazed(m, f, OCHRE, (d - 1, d + 1), sill, floor + SEAM, [], [(d, sill, 1.3, floor + 2.78 - sill, 0, OXBLOOD, .24)], WHITE)
    for u, up in ((-1, LIFT), (.67, 0)):
        f.block(m, BRICK, d + u, d + u + .33, foot, floor + up - .05, -.02, .045)
    f.block(m, PALE, d - .67, d + .67, foot, sill + .02, -.24, .03)
    up = [(s, floor + SILL + .12, w, HIGH, 0, BROWN if s < d else WORN, (.22, .45)) for s, w in WEST if s != d]
    up.append((d, floor + 3.57, dw - .08, 2.97, 0, 'metal_painted__57514a', (.12, .24, .36, .48, .6, .84)))
    glazed(m, f, OCHRE, (-h, h), floor + SEAM, eave, up, edge=WHITE)
    for s, w in WEST:
        if s != d:
            lower_window(m, f, s, w, floor)
            three_light(m, f, s, floor + SILL + .12, w, HIGH, BROWN if s < d else WORN)
        upper_frame(m, f, s, w - (.08 if s == d else 0), floor + (3.55 if s == d else SILL + .1), floor)
    jambs(m, f, d, floor - .05, 1.3, 2.83, .27, .08)
    street_door(m, f, d, sill, floor + 2.78)
    apron(m, f, WEST, floor, (d,))
    foot_wall(m, f, WEST, foot, floor + LIFT, grade, (d,), span=(-h, d - 1))
    foot_wall(m, f, WEST, foot, floor, grade, (d,), span=(d + 1, h))


def street_door(m, f, s, y0, y1):
    """Two dark red leaves of three panels under a barred fanlight."""
    if not m.full:
        return
    f.block(m, GLASS, s - .6, s + .6, y1 - .78, y1 - .05, -.23, -.2)
    f.block(m, OXBLOOD, s - .65, s + .65, y1 - .84, y1 - .76, -.24, -.12)
    for u in (-.63, -.3, 0, .3, .63):
        f.block(m, OXBLOOD, s + u - .03, s + u + .03, y1 - .78, y1, -.23, -.16)
    f.block(m, OXBLOOD, s - .035, s + .035, y0, y1 - .8, -.24, -.17)
    high = (y1 - .9 - y0) / 3
    for u in (-.33, .33):
        for k in range(3):
            f.block(m, 'wood_planks__6d2f29', s + u - .22, s + u + .22, y0 + .12 + high * k, y0 + high * (k + 1), -.23, -.195)
    f.block(m, IRON, s + .08, s + .11, y0 + 1.05, y0 + 1.25, -.2, -.13)


def south_front(m, f, foot, floor, eave, grade):
    """The side to the square: a door up a side stair, an iron balcony over it and a boarded one farther on."""
    h, d = f.length / 2, SOUTH[1][0]
    down = [(s, floor + .93, w - NARROW, 1.86, 0, BROWN, ()) for s, w in SOUTH if s != d]
    glazed(m, f, OCHRE, (-h, h), floor - .05, floor + SEAM, down, [(d, floor, 1.3, 2.8, 0, BROWN, .22)], WHITE)
    wood = lambda s: UPVC if s <= d else BROWN
    up = [(s, floor + SILL + .12, w, HIGH, 0, wood(s), (.24, .47) if s <= d else (.36,)) for s, w in SOUTH if s != d]
    door = floor + 3.62, 1.28, floor + SILL + .12 + HIGH
    glazed(m, f, OCHRE, (-h, h), floor + SEAM, eave, up, [(d, door[0], door[1], door[2] - door[0], 0, GLASS, .2)], WHITE)
    casement(m, f, d, *door, floor + 5.88, UPVC, (floor + 4.97, floor + 5.45), lights=(-.21, .21), board=floor + 4.2)
    for s, w in SOUTH:
        if s != d:
            lower_window(m, f, s, w, floor)
            three_light(m, f, s, floor + SILL + .12, w, HIGH, wood(s))
        upper_frame(m, f, s, w, floor + (3.6 if s == d else SILL + .1), floor)
    jambs(m, f, d, floor, 1.3, 2.8, .27, .08)
    if m.full:
        f.block(m, GLASS, d - .5, d + .5, floor + .45, floor + 2.12, -.21, -.17)
        f.block(m, GLASS, d - .56, d + .56, floor + 2.28, floor + 2.7, -.21, -.17)
        f.block(m, BROWN, d - .04, d + .04, floor + .4, floor + 2.16, -.21, -.14)
    apron(m, f, SOUTH, floor, (d,))
    foot_wall(m, f, SOUTH, foot, floor, grade, (d,))
    porch(m, f, d, foot, floor, grade)
    iron_balcony(m, f, d - .15, floor + BELT + .27)
    boarded(m, f, SOUTH[6][0], floor + BELT + .27)


def porch(m, f, d, foot, floor, grade):
    """A steel landing on posts; plank treads go down towards Zarvanska Street."""
    a, b, y, deep = d - .85, d + 1.35, floor - .04, 1.5
    ground = min(grade(*f.at(a - k, .8)) for k in (1, 2, 3))
    n = max(3, round((floor - ground) / .165))
    end = a - .3 * (n - 1)
    f.block(m, LOUVRE, a, b, y - .09, y, .06, deep)
    f.block(m, IRON, a, b, y - .22, y - .08, deep - .07, deep)
    for s in (a + .05, b - .05):
        low = grade(*f.at(s, deep))
        m.beam(IRON, f.p(s, low - .4, deep - .04), f.p(s, y, deep - .04), .08)
        m.beam(IRON, f.p(s, low - .4, .18), f.p(s, y, .18), .08)
    for k in range(1, n):
        level = y - (y - ground) * k / n
        f.block(m, LOUVRE, a - .3 * k - .02, a - .3 * (k - 1), level - .06, level, .08, deep - .02)
    for o in (.12, deep - .06):
        m.beam(IRON, f.p(a, y - .16, o), f.p(end, ground + .02, o), .05, .16)
    rail = [(a, deep - .04), (b - .05, deep - .04), (b - .05, .1)]
    railing(m, f, rail, y, .98, .15, IRON, True)
    slope = (y - ground) / n / .3
    m.beam(IRON, f.p(a, y + .98, deep - .04), f.p(end, y - slope * (a - end) + .98, deep - .04), .055)
    m.beam(IRON, f.p(a, y + .16, deep - .04), f.p(end, y - slope * (a - end) + .16, deep - .04), .035)
    count = round((a - end) / .15) if m.full else 1
    for k in range(1, count + 1):
        s = a - (a - end) * k / count
        low = y - slope * (a - s)
        m.beam(IRON, f.p(s, low, deep - .04), f.p(s, low + .98, deep - .04), .024 if k < count else .055)
    m.deck(.65, (*f.at(end - .3, .8), ground), (*f.at(a, .8), y), (*f.at(b - .2, .8), y))
    m.solid(f.at(a, deep - .04), f.at(b, deep - .04), .06, foot, y + .98)
    m.solid(f.at(b - .05, .1), f.at(b - .05, deep), .06, foot, y + .98)


def iron_balcony(m, f, s, y):
    """The balcony over the entrance: a thin floor on four curled brackets."""
    f.block(m, IRON, s - 1.65, s + 1.65, y - .08, y, -.03, 1.08)
    f.block(m, LOUVRE, s - 1.6, s + 1.6, y - .02, y + .025, 0, 1.04)
    railing(m, f, around(s, 1.62, 1.05), y, 1.05, .13)
    for k in range(4):
        scroll(m, f, s - 1.45 + 2.9 * k / 3, y - .08, 1.0, .72)


def boarded(m, f, s, y):
    """The balcony that was closed with rust-coloured boards and glass (t_002, tri_057)."""
    wood, dark, half, deep, top = 'wood_planks__96502c', 'wood_planks__6d3820', 1.6, 1.2, y + 2.75
    f.block(m, dark, s - half - .04, s + half + .04, y - .14, y, -.03, deep + .04)
    f.block(m, wood, s - half, s + half, y - .01, y + 1.02, -.03, deep)
    f.block(m, wood, s - half, s - half + .08, y + 1.01, top, -.03, deep - .02)
    f.block(m, GLASS, s - half + .07, s + half - .05, y + 1.01, top - .02, -.03, deep - .1)
    f.block(m, wood, s - half, s + half, top - .16, top, -.03, deep)
    f.block(m, 'roof_slate__6f6a62', s - half - .12, s + half + .12, top - .005, top + .07, -.03, deep + .16)
    for k in range(5):
        u = s - half + .06 + (2 * half - .12) * k / 4
        f.block(m, wood, u - .05, u + .05, y + 1.01, top - .15, deep - .11, deep - .01)
    for k in range(17) if m.full else ():
        u = s - half + .1 + (2 * half - .2) * k / 16
        f.block(m, dark, u - .012, u + .012, y + .08, y + .96, deep - .03, deep + .015)
    f.block(m, dark, s - half - .02, s + half + .02, y + .98, y + 1.06, deep - .09, deep + .05)
    for u in (-1.3, 0, 1.3):
        scroll(m, f, s + u, y - .14, 1.05, .6)


def slanted(m, f, foot, floor, eave, grade):
    """The end that follows the bend of the square, in the manner of the front; a guess."""
    h, bays = f.length / 2, [(-3.4, 1.36), (0, 1.36), (3.4, 1.36)]
    glazed(m, f, OCHRE, (-h, h), floor - .05, floor + SEAM,
           [(s, floor + .93, w - NARROW, 1.86, 0, BROWN, ()) for s, w in bays], edge=WHITE)
    glazed(m, f, OCHRE, (-h, h), floor + SEAM, eave,
           [(s, floor + SILL + .12, w, HIGH, 0, BROWN, ()) for s, w in bays], edge=WHITE)
    for s, w in bays:
        lower_window(m, f, s, w, floor)
        upper_frame(m, f, s, w, floor + SILL + .1, floor)
    apron(m, f, bays, floor)
    foot_wall(m, f, bays, foot, floor, grade)


def yard_wall(m, f, bays, foot, floor, eave, grade):
    """Worn rust plaster, white frames set deep, a cellar storey where the yard falls (t_076)."""
    h, white = f.length / 2, UPVC
    glazed(m, f, RUST, (-h, h), floor - .05, floor + SEAM, [(s, floor + .95, w, 1.75, 0, white, ()) for s, w in bays])
    glazed(m, f, RUST, (-h, h), floor + SEAM, eave, [(s, floor + SILL + .2, w, 1.85, 0, white, ()) for s, w in bays])
    foot_wall(m, f, bays, foot, floor, grade, mat='plaster_worn__7d5a49')
    for s, w in bays if m.full else ():
        for y in (floor + .95, floor + SILL + .2):
            f.block(m, WHITE, s - w / 2 - .06, s + w / 2 + .06, y - .07, y + .03, -.18, .08)
    ledge(m, PLAQUE, [f.a, f.b], (floor - .1, floor + .02, .07))
    ledge(m, PLAQUE, [f.a, f.b], (floor + BELT, floor + BELT + .24, .08))
