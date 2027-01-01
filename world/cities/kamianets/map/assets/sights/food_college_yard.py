"""The yard sides of the college of food industry: yellow plaster over a high dark foot.

From photographs 00, 03 and 07 (2015 to 2017), measured with cameras fitted to the mapped outline (a wall is measured
from its left end). West side: thirteen axes, a battered foot 1 m under the sills, dark openings of the cellar storey,
four zinc pipes, an air conditioner. North side: tall windows down to the foot, two walled-up axes at the corner, a
door on a terrace with a railing over a grille door. Wing to the north: five axes; the short link beside it has two wide
arched windows, the lower one half in the ground. South side: four axes, the southern projection peach with brown pipes.
guess: the southern end and the eastern side of the projection, the walls that look at the southern yard, the northern
end of the wing, the four sides of the closed courtyard.
"""
import food_college_letters as letters
from food_college_parts import (BELT, BROWN, DARK, EDGE, FOOTING, IRON, LEAD, OCHRE, PEACH, PLASTIC, RUST, WHITE,
                                YELLOW, blind, pipe, rafters, shade_of, sweep, window)
from sight_kit import Hole

LOW, UP_SILL = 4.88, 9.85
LINK, STEP, LOW_EAVE = 4.7, 2.35, 13.0                      # the link of the projection, its blank part, its eave
PLASTER_EDGE = 'plaster_worn__c99f56'
WEST = (3.4, 6.4, 9.5, 12.8, 17.7, 22.4, 26.1, 30.4, 34.3, 38.6, 41.9, 46.9, 52.7)
NORTH = (45.08 - 43.7, 45.08 - 40.6, 45.08 - 37.0, 45.08 - 33.4, 45.08 - 30.1, 45.08 - 26.9, 45.08 - 23.6, 45.08 - 20.3,
         45.08 - 16.9)


def body(m, w, mat, low, up, s0=0.0, s1=None, bottom=3.0):
    """The plaster of a wall in two storeys, the joint hidden by the belt."""
    s1 = w.length if s1 is None else s1
    w.plane(m, mat, s0, s1, bottom, 8.9, low, edge=shade_of(mat, .93))
    w.plane(m, mat, s0, s1, 8.9, 12.5, up, edge=shade_of(mat, .93))


def base(m, w, mat, grade, high, o=.14, s0=0.0, s1=None, openings=()):
    """The rendered foot down into the ground, a sloping shoulder on it; `openings`: (s, width, sill, height, arch)."""
    s1 = w.length if s1 is None else s1
    low = min(w.ground(grade, s0 + (s1 - s0) * k / 8, .1) for k in range(9)) - 1.0
    holes = [Hole(s, y, wide, tall, arch=arch, back=DARK, deep=.3) for s, wide, y, tall, arch in openings]
    w.plane(m, mat, s0, s1, low, high, holes, o)
    m.face(mat, [w.p(s0, high, o), w.p(s1, high, o), w.p(s1, high + o * .7, -.01), w.p(s0, high + o * .7, -.01)],
           (0, 1, 0))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [w.p(s, low, o), w.p(s, high, o), w.p(s, high + o * .7, -.01), w.p(s, low, -.01)],
               (w.d[0] * sign, 0, w.d[1] * sign))


def cellar(w, grade, s, wide, top, tall, arch=0.0, o=.6):
    """An opening of the cellar storey: its sill at the ground, or as low as `tall` allows."""
    y = max(w.ground(grade, s, o) + .03, top - tall)
    return s, wide, y, top - y, arch


def west(m, w, grade):
    paints = (PLASTIC, PLASTIC, PLASTIC, None, None, BROWN, None, BROWN, BROWN, None, None, PLASTIC, PLASTIC)
    low = [window(m, w, s, LOW, 1.05, 2.1, p or BROWN, deep=.3 if p == PLASTIC else .42) for s, p in zip(WEST, paints)]
    up = [window(m, w, s, UP_SILL, 1.1, 1.75, PLASTIC if k not in (5, 6, 8) else BROWN) for k, s in enumerate(WEST)]
    body(m, w, YELLOW, low, up)
    holes = [cellar(w, grade, 6.0, .95, 2.1, 2.2, .45), cellar(w, grade, 17.6, .85, 2.3, 2.0),
             cellar(w, grade, 24.0, .9, 2.25, 2.0), cellar(w, grade, 39.3, .7, 1.7, 1.4, .3),
             cellar(w, grade, 46.6, .7, 1.7, 1.4, .3), cellar(w, grade, 52.0, 1.2, 1.9, 1.8)]
    base(m, w, FOOTING, grade, 3.9, .26, openings=holes)
    letters.fire_plate(m, w)
    for s in (15.9, 28.5, 36.4, 44.5, .25):
        pipe(m, w, s, 2.4, o=.22)
    rafters(m, w, .6, w.length - .6)
    if m.full:
        w.block(m, 'plain__d5d6d4', 28.85, 29.7, 10.1, 10.7, .12, .45)
        w.block(m, 'plain__6d7072', 28.95, 29.42, 10.16, 10.64, .44, .47)
        w.beam(m, IRON, (28.8, 10.2, .06), (28.8, 7.0, .06), .05)


def north(m, w, grade):
    """The side to the meadow; its right end is the north-western corner."""
    corner = w.length
    door, dead = corner - 12.5, (corner - 7.1, corner - 2.95)
    low = [window(m, w, s, LOW, 1.0, 2.35, PLASTIC, light=.28) for s in NORTH[1:]]
    low.append(window(m, w, NORTH[0], LOW + .1, 1.0, 2.25, BROWN))
    low.append(Hole(door, 4.05, 1.05, 2.25, back='wood_planks__7a5236', deep=.3))
    up = [window(m, w, s, UP_SILL, 1.05, 1.8, PLASTIC) for s in NORTH]
    up.append(window(m, w, door, UP_SILL, 1.05, 1.8, BROWN))
    for s in dead:
        low.append(window(m, w, s, LOW, 1.0, 1.75, PLASTIC, deep=.2))
        up.append(blind(m, w, s, UP_SILL, 1.05, 1.8, PLASTER_EDGE))
        w.block(m, PLASTER_EDGE, s - .5, s + .5, 6.66, 6.7, -.14, .02)
    body(m, w, YELLOW, low, up)
    base(m, w, FOOTING, grade, 4.62, s0=corner - 16.6, s1=corner)
    base(m, w, FOOTING, grade, 4.5, .1, s1=corner - 16.6)
    for s in (corner - 15.35, corner - 25.2, corner - 32.0):
        pipe(m, w, s, max(4.3, w.ground(grade, s) + .2), o=.08)
    rafters(m, w, corner - 15.0, corner - .6)
    terrace(m, w, grade, door)


def terrace(m, w, grade, door):
    """A dark block before the door, stairs down along the wall, an iron railing, a grille door below."""
    a, b, y, deep = door - .9, door + 6.7, 4.02, 1.7
    low = min(w.ground(grade, s, o) for s in (a, b) for o in (0, deep)) - .8
    gate = door + 5.2
    sill = max(w.ground(grade, gate, deep + .4) + .04, y - 3.9)
    w.plane(m, FOOTING, a, b, low, y, [Hole(gate, sill, 1.5, y - 1.2 - sill, back='plain__8f918c', deep=.12)], deep)
    for s, sign in ((a, -1), (b, 1)):
        m.face(FOOTING, [w.p(s, low, 0), w.p(s, low, deep), w.p(s, y, deep), w.p(s, y, 0)],
               (w.d[0] * sign, 0, w.d[1] * sign))
    ring = [w.at(s, o) for s, o in ((a, -.05), (b, -.05), (b, deep), (a, deep))]
    m.lid('stone_plinth__6d6a62', ring, w.y + y)
    w.solid(m, a, b, low, y - .5, 0, deep)          # below the deck, or it stops who walks there
    if m.full:
        for k in range(8):
            s = gate - .72 + 1.44 * k / 7
            w.block(m, IRON, s - .014, s + .014, sill, y - 1.2, deep - .06, deep - .02)
        w.block(m, IRON, gate - .05, gate + .05, sill, y - 1.2, deep - .06, deep + .01)
    letters.railing_plate(m, w, a, y, deep - .06)
    end = stairs(m, w, grade, a, y)
    m.deck(.75, w.spot(b - .15, y, .82), w.spot(a, y, .82), w.spot(*end))
    rail(m, w, [(b - .06, y, .1), (b - .06, y, deep - .06), (a, y, deep - .06), (end[0], end[1], deep - .06)])
    for (s0, y0, o0), (s1, y1, o1) in (((b - .06, y, .1), (b - .06, y, deep)), ((a, y, deep - .06), (b, y, deep - .06)),
                                       ((end[0], end[1], deep - .06), (a, y, deep - .06))):
        m.solid(w.at(s0, o0), w.at(s1, o1), .06, w.y + min(y0, y1), w.y + max(y0, y1) + 1.0)


def stairs(m, w, grade, s, y):
    """Steps from the terrace down to the rising ground; returns the foot (s, height, out)."""
    k = 0
    while y - .16 * k > w.ground(grade, s - .3 * k, .82) + .05 and k < 24:
        k += 1
        low = min(w.ground(grade, s - .3 * k, o) for o in (.1, 1.7)) - .5
        w.block(m, 'stone_plinth__7a766d', s - .3 * k, s - .3 * (k - 1) - .001, low, y - .16 * k + .001 * k, 0, 1.68)
    return s - .3 * k, y - .16 * k, .82


def rail(m, w, points):
    """Iron posts and two bars, crossed by a stay."""
    for (s0, y0, o0), (s1, y1, o1) in zip(points, points[1:]):
        for h in (.95, .5) if m.full else (.95,):
            w.beam(m, IRON, (s0, y0 + h, o0), (s1, y1 + h, o1), .05)
        w.beam(m, IRON, (s1, y1 - .1, o1), (s1, y1 + .97, o1), .06)
        if m.full and abs(s1 - s0) > 2:
            w.beam(m, IRON, (s0, y0 + .05, o0), (s1, y1 + .9, o1), .03)


def wing(m, w, grade):
    """The side of the northern wing that looks west, and nothing of its neighbours."""
    axes = (6.35, 9.1, 11.8, 14.55, 17.3)
    low = [window(m, w, s, 5.12, 1.1, 1.8, PLASTIC, light=0, deep=.22) for s in axes]
    up = [window(m, w, s, 9.95, 1.1, 1.75, PLASTIC, light=0, deep=.22) for s in axes]
    body(m, w, YELLOW, low, up)
    w.block(m, YELLOW, -.05, 4.43, 3.2, 12.42, -.05, .07)   # the first 4.4 m stand a hand farther out
    base(m, w, FOOTING, grade, 4.95, .12)


def link(m, w, grade):
    """The short wall between the wing and the main house: two wide arched windows."""
    holes = []
    for y, high, arch in ((9.93, 2.0, .6), (6.52, .88, .8)):
        holes.append(Hole(3.06, y, 2.25, high, arch=arch, back='glass__3a4650', deep=.25))
        if not m.full:
            continue
        for s in (1.98, 2.5, 3.06, 3.62, 4.14):
            rise = high - arch + arch * max(0, 1 - ((s - 3.06) / 1.125) ** 2) ** .5
            w.block(m, OCHRE, s - .04, s + .04, y, y + rise, -.24, -.16)
        w.block(m, OCHRE, 1.94, 4.18, y, y + .08, -.24, -.16)
        if arch < .7:
            w.block(m, OCHRE, 1.94, 4.18, y + 1.15, y + 1.23, -.24, -.16)
    body(m, w, YELLOW, holes[1:], holes[:1], bottom=min(3.0, w.ground(grade, 3) - 1))


def south(m, w, grade):
    """The end of the western range and its corner with the projection."""
    low = [window(m, w, s, LOW, 1.05, 2.0, p, deep=.4) for s, p in ((7.2, PLASTIC), (12.0, BROWN), (15.15, BROWN))]
    up = [window(m, w, s, UP_SILL, 1.05, 1.75, PLASTIC) for s in (2.6, 7.2, 11.95, 15.2)]
    body(m, w, YELLOW, low, up)
    doors = [cellar(w, grade, 11.8, 1.1, 2.9, 2.5), cellar(w, grade, 15.2, 1.3, 2.6, 2.1)]
    base(m, w, FOOTING, grade, 3.9, .3, openings=doors)
    w.block(m, YELLOW, .3, w.length, 4.62, 4.7, -.01, .06)
    for s in (.6, 9.75, w.length - .35):
        pipe(m, w, s, 2.9, o=.26)
    rafters(m, w, .6, w.length - .6)


def projection(m, w, grade):
    """The projection to the south, seen from the west: a blank end wall that rises over the eaves as a parapet, a short
    link with an eave of its own 0.36 m lower, a block one hand farther out (photograph 03)."""
    low = [window(m, w, 3.6, LOW, 1.0, 1.75, PLASTIC, deep=.2), window(m, w, 8.45, 5.9, 1.1, .85, PLASTIC, .1, .2, 0)]
    up = [window(m, w, 3.65, UP_SILL, 1.05, 1.4, PLASTIC, deep=.2, light=0),
          window(m, w, 8.7, UP_SILL, 1.05, 1.35, PLASTIC, .1, .2, 0)]
    for s0, s1, o, k in ((0, 4.7, 0, 0), (4.7, w.length, .1, 1)):
        w.plane(m, PEACH, s0, s1, 3.0, 8.9, low[k:k + 1], o)
        w.plane(m, PEACH, s0, s1, 8.9, 12.5, up[k:k + 1], o)
    m.face(PEACH, [w.p(4.7, y, o) for y, o in ((3, 0), (3, .1), (12.45, .1), (12.45, 0))], (-w.d[0], 0, -w.d[1]))
    m.face(PEACH, [w.p(w.length, y, o) for y, o in ((3, 0), (3, .1), (12.45, .1), (12.45, 0))], (w.d[0], 0, w.d[1]))
    w.block(m, shade_of(PEACH, 1.0), 4.75, w.length, 4.66, 4.76, .08, .16)
    doors = [cellar(w, grade, 3.2, 1.0, 2.6, 2.6), cellar(w, grade, 7.9, 1.0, 2.5, 2.6)]
    base(m, w, FOOTING, grade, 3.9, .24, openings=doors)
    if m.full:
        for s, wide, y, tall, _ in doors:
            w.block(m, 'wood_planks__4c352c', s - .46, s + .46, y, y + tall - .04, -.02, .04)
    w.block(m, FOOTING, 10.3, w.length + .02, -3, 2.4, .2, .5)
    pipe(m, w, STEP + .12, 3.3, RUST, .2, LOW_EAVE - .12, .45)
    for s in (LINK - .1, w.length - .3):
        pipe(m, w, s, 3.3, RUST, .2)
    parapet(m, w)


def parapet(m, w):
    """The blank end wall over the eaves, and the plain band and the low eave of the link beside it."""
    a, b = w.at(0), w.at(LINK)
    sweep(m, WHITE, [a, b], BELT, w.y)
    top = [(0, 12.5), (STEP, 12.5), (STEP, 13.5), (0, 13.92)]
    w.shape(m, PEACH, top, 0, .5)
    w.beam(m, LEAD, (-.02, 13.95, -.22), (STEP + .05, 13.53, -.22), .6, .07)
    w.block(m, PEACH, STEP - .3, STEP, 12.5, 13.36, -2.2, -.45)
    w.block(m, EDGE, STEP - .1, 3.35, 12.9, 13.35, -.9, -.45)    # closes the space under the eave of the range behind
    c = w.at(STEP)
    sweep(m, WHITE, [c, b], [(-.01, 12.44), (.06, 12.46), (.06, LOW_EAVE - .13), (.45, LOW_EAVE - .12)], w.y)
    sweep(m, EDGE, [c, b], [(.45, LOW_EAVE - .12), (.45, LOW_EAVE + .01)], w.y)
    for s in (STEP + .01, LINK):
        w.block(m, EDGE, s - .02, s + .02, LOW_EAVE - .13, LOW_EAVE + .012, -.02, .455)
    w.shape(m, PEACH, [(LINK - .006, 12.4), (LINK + .3, 12.4), (LINK + .3, 13.3), (LINK - .006, 13.3)], .09, 2.4)


def plain(m, w, grade, axes, mat, foot, high=4.0, paint=PLASTIC):
    """A wall that no photograph shows (guess): the same storeys, evenly spaced windows."""
    low = [window(m, w, s, LOW, 1.05, 2.0, paint, plain=not m.full) for s in axes]
    up = [window(m, w, s, UP_SILL, 1.05, 1.75, paint, plain=not m.full) for s in axes]
    body(m, w, mat, low, up)
    base(m, w, foot, grade, high, .14)
    for s in (.3,) if w.length > 12 else ():
        pipe(m, w, s, max(3.2, w.ground(grade, s) + .2), o=.08)


def court(m, w, grade):
    """A side of the closed courtyard (guess): the wall and windows without small parts."""
    count = round(w.length / 4.4)
    axes = [w.length * (k + .5) / count for k in range(count)]
    low, up = ([window(m, w, s, y, 1.05, high, PLASTIC, plain=True) for s in axes]
               for y, high in ((LOW, 2.0), (UP_SILL, 1.75)))
    body(m, w, YELLOW, low, up, bottom=min(w.ground(grade, s) for s in (0, w.length)) - 1)


