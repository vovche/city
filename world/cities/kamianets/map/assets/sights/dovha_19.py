"""The long low house Dovha street 19 with its glazed gallery, OpenStreetMap way 274565493.

Photographs: a-dov-19/02 (2016, the gallery from the yard), 00 (2017, the northern wall), 01 (2007) and
a-dov-17/01 (2009): the corner to the street. Fitted together with number 17 they give the top of the plinth 1.0 m over the
pavement of number 17 and the eaves 5 m higher; the floor of the gallery lies on that level, the yard 1.75 m under it. The street
falls four metres along the front, so a lower storey comes out of the ground in the south, as the wing in the yard shows.
Ochre bays between pale pilasters over a patched grey plinth; slates with two whitewashed chimneys, a low third one over the wing.
guess: the street front south of its first pilasters, the northern wall behind the gallery, all of the southern side and the
eastern wall of the wing (02 shows only its corner: pale brick over a plastered lower storey).
Outlines © OpenStreetMap contributors, ODbL.
"""
from dovha_15_parts import blot
from dovha_17_parts import SLATE, Wall, ivy, planks, sash, shade, sheet
from dovha_19_gallery import DEEP, GREEN, gallery
from sight_kit import Sight, keep_clear, leaves, outline

WAY = 274565493
Y = 44.9
NW, SW, SE, JOG, STEP, NE = outline(WAY)
OCHRE, PALE, PLINTH, TRIM = 'plaster_worn__d8bf94', 'plaster_worn__cfcabd', 'plaster_worn__aaa69b', 'plaster_worn__dbd6ca'
BRICK, CREAM = 'brick_old__c5b99a', 'plaster_worn__c9bd9f'
BROWN = 'wood_planks__6f4a34'
FRONT_EAVE, REAR_EAVE, WING_EAVE = 4.85, 3.85, 4.2


def framed(m, f, box, rows, rail, paint=BROWN):
    a, b, y0, y1 = box
    for s0, s1 in ((a - .13, a), (b, b + .13)):
        f.block(m, TRIM, s0, s1, y0, y1, -.002, .04)
    f.block(m, TRIM, a - .13, b + .13, y1, y1 + .14, -.002, .04)
    f.block(m, TRIM, a - .18, b + .18, y0 - .09, y0 - .004, -.002, .09)
    return sash(m, f, box, rows, 0, rail, paint)


def street(m, f):
    """guess: pairs of pilasters as at the northern corner, windows in threes, small lights of the lower storey."""
    pairs = (.35, 9.95, 19.55, f.length - 1.55)
    middles = [a + 1.2 + (b - a - 1.2) * (k + .5) / 3 for a, b in zip(pairs, pairs[1:]) for k in range(3)]
    holes = [framed(m, f, (c - .55, c + .55, 1.0, 3.15), 2, 2.45) for c in middles]
    f.panel(m, OCHRE, 0, f.length, -.05, FRONT_EAVE - .1, holes, TRIM)
    low = [(c - .42, c + .42, *((-1.35, -.55) if c < 17 else (-1.95, -.6))) for c in middles if c > 11]
    f.panel(m, PLINTH, 0, f.length, -7.4, -.05, [framed(m, f, box, 1, None) for box in low], TRIM)
    f.moulding(m, PALE, [(0, -.12), (.12, -.1), (.12, 0), (.05, .05), (0, .06)], 0, f.length)
    for s in pairs:
        for a, b in ((s, s + .46), (s + .7, s + 1.2)):
            f.block(m, PALE, a, b, .02, 4.45, -.05, .1)
            f.block(m, PALE, a - .05, b + .05, .02, .2, -.05, .14)
            f.block(m, PALE, a - .05, b + .05, 4.2, 4.45, -.05, .15)
    cornice(m, f, FRONT_EAVE)
    if m.full:                                               # bare patches of the plinth (17/01)
        for k, (s, y, w, h) in enumerate(((.9, -1.0, .35, .5), (3.6, -.8, .9, .3), (7.2, -1.2, .6, .5), (13.4, -2.4, 1.1, .5),
                                          (21.0, -3.2, 1.3, .6), (26.5, -4.0, 1.0, .7))):
            f.shape(m, ('plaster_worn__b8a593', 'stone_rubble__a39d88')[k % 2], blot(s, y, w, h, 24), .02)


def cornice(m, f, top):
    f.moulding(m, PALE, [(0, top - .5), (.08, top - .49), (.08, top - .38), (.2, top - .3), (.24, top - .16), (.36, top - .06),
                         (0, top - .04)], 0, f.length)


def north_side(m, f):
    """Left end: the boards of the gallery. Its top rises to the higher eaves of the street."""
    f.panel(m, PLINTH, 0, f.length, -4.5, 0)
    planks(m, f, GREEN, 0, DEEP, 0, 2.62, .03, .16, .08)
    f.block(m, GREEN, -.05, DEEP + .06, -.08, .06, -.05, .06)
    holes = [framed(m, f, (c - .5, c + .5, 1.0, 2.9), 2, 2.3) for c in (5.2, 8.6, 12.0)]
    f.panel(m, OCHRE, DEEP, f.length, 0, REAR_EAVE - .12, holes, TRIM)
    slope(m, f, OCHRE, DEEP, f.length, REAR_EAVE - .12, FRONT_EAVE - .1)
    f.shape(m, OCHRE, [(.1, 2.62), (DEEP, 2.62), (DEEP, REAR_EAVE - .14)], -.03)
    if m.full:
        ivy(m, f, -.05, 1.5, -1.6, 2.4, .05, 620, 8, .14)
        ivy(m, f, .1, .9, .4, 2.5, .05, 200, 9, .14)


def slope(m, f, mat, s0, s1, y0, y1):
    f.shape(m, mat, [(s0, y0), (s1, y0), (s1, y1)], 0)


def south_side(m, f):
    """Seen from the south the street is on the left. guess: two rows of windows."""
    holes = [framed(m, f, (c - .52, c + .52, 1.0, 2.9), 2, 2.3) for c in (3, 7, 11, 14.8)]
    low = [framed(m, f, (c - .5, c + .5, -3.0, -1.4), 1, -1.9) for c in (4.5, 9, 13.5)]
    f.panel(m, OCHRE, 0, f.length, -.05, WING_EAVE - .15, holes, TRIM)
    f.panel(m, PLINTH, 0, f.length, -9.5, -.05, low, TRIM)
    f.shape(m, OCHRE, [(0, WING_EAVE - .15), (8.6, WING_EAVE - .15), (0, FRONT_EAVE - .1)], 0)


def wing(m, east, north):
    """Pale brick over a plastered lower storey with doors to the yard."""
    upper = [framed(m, east, (c - .5, c + .5, .95, 2.75), 2, 2.2) for c in (2.2, 5.0, 7.8, 10.5)]
    lower = [framed(m, east, (c - .5, c + .5, -1.15, -.1), 1, None) for c in (2.2, 5.0, 10.5)]
    lower.append(sash(m, east, (7.3, 8.3, -2.1, .02), 2, 0, None, BROWN))
    east.panel(m, BRICK, 0, east.length, .32, WING_EAVE - .1, upper, TRIM)
    east.panel(m, CREAM, 0, east.length, -9.5, .32, lower, TRIM)
    north.panel(m, BRICK, 0, north.length, .32, WING_EAVE - .1)
    north.panel(m, CREAM, 0, north.length, -5, .32, [framed(m, north, (.9, 1.8, -1.15, -.1), 1, None)], TRIM)
    back = Wall(north.at(north.length), north.at(north.length + 3.4), Y)  # over the roof of the gallery
    back.panel(m, BRICK, 0, 3.4, 2.4, WING_EAVE - .1)
    for f in (east, north, back):
        f.block(m, TRIM, 0, f.length, .3, .4, -.05, .03) if f is not back else None
        f.block(m, BRICK, 0, f.length, WING_EAVE - .3, WING_EAVE - .14, -.05, .07)


def roofs(m, f):
    """`f` is the gallery line: the long hipped roof with a lower skirt over the gallery, the hipped roof of the wing."""
    n, s, front, eave = f.length + .5, -12.75, -15.35, -1.6
    a, b = (12.2, 7.0, -8.6), (-5.6, 7.0, -8.6)
    meet, under = (s, WING_EAVE, -6.41), (-6.15, 6.76, -8.06)  # eaves of both roofs in one line; the old hip inside the wing
    p = lambda q: f.p(*q)
    fn, fs, rn, rs = (n, FRONT_EAVE, front), (s, FRONT_EAVE, front), (n, REAR_EAVE, eave), (s, REAR_EAVE, eave)
    for ring in ((fs, fn, a, b), (rn, (-3.0, REAR_EAVE, eave), under, b, a), (fn, rn, a), (fs, meet, (-6.15, 6.72, -7.5), b)):
        sheet(m, SLATE, [p(q) for q in ring], .06)
    skirt = [(-.2, 2.6, .5), (5.9, 2.6, .5), (6.0, REAR_EAVE + .02, eave - .02), (-.2, REAR_EAVE + .02, eave - .02)]
    sheet(m, SLATE, [p(q) for q in skirt], .05)
    sheet(m, SLATE, [p(q) for q in ((8.3, 2.6, .5), (n + .1, 2.6, .5), (n + .02, REAR_EAVE + .02, eave - .02),
                                    (8.3, REAR_EAVE + .02, eave - .02))], .05)
    sheet(m, SLATE, [p(q) for q in ((5.9, 3.2, -.5), (8.35, 3.2, -.5), (8.35, REAR_EAVE + .01, eave - .02),
                                    (5.9, REAR_EAVE + .01, eave - .02))], .05)
    e, y, top, mid = 3.2, WING_EAVE, 6.92, -6.15
    ring = [(s, y, e), (.45, y, e), (.45, y, -8.4)]
    r, q = (mid, top, e - 6.4), (mid, top, -8.5)
    for face in ((ring[0], ring[1], r), (ring[1], ring[2], q, r), (meet, ring[0], r, q, (-9.6, 5.5, -8.7))):
        sheet(m, shade(SLATE, .96), [p(k) for k in face], .06)
    if m.full:
        for u, v in ((a, b), (fn, a), (rn, a), (fs, b), (ring[0], r), (ring[1], r), (r, q)):
            m.beam(shade(SLATE, .85), p(u), p(v), .16, .1)
        for k in range(7):                                   # overlapping rows of the slates
            t = (k + 1) / 8
            mix = lambda u, v: p(tuple(c + (d - c) * t for c, d in zip(u, v)))
            for u, v, c, d in ((rs, rn, b, a), (fs, fn, b, a)):
                g, h = mix(u, c), mix(v, d)
                m.beam(shade(SLATE, .8), (g[0], g[1] + .02, g[2]), (h[0], h[1] + .02, h[2]), .05, .035)
        for k in range(round((n + .2) / .3)):                # the wavy lower edge
            c = -.1 + .3 * k
            if not 5.8 < c < 8.4:
                m.beam(shade(SLATE, 1.06), p((c, 2.62, .52)), p((c, REAR_EAVE + .035, eave)), .07, .035)
    for c, o, low, wide, deep, top in ((8.6, -6.4, 5.2, .3, .3, 7.95), (12.0, -7.0, 5.4, .42, .3, 7.95),
                                       (-3.6, -7.2, 5.4, .2, .2, 6.8)):
        f.block(m, 'plaster_worn__e2ddd2', c - wide, c + wide, low, top, o - deep, o + deep)
        f.block(m, 'plaster_worn__c9c3b6', c - wide - .05, c + wide + .05, top - .23, top - .11, o - deep - .05, o + deep + .05)
        f.block(m, 'plain__1b1918', c - wide + .1, c + wide - .1, top - .05, top + .01, o - deep + .1, o + deep - .1)
    if m.full:
        f.tube(m, 'metal_painted__c3c8ca', [(11.05, 5.4, -4.5), (11.05, 6.9, -4.5)], .13)


def build(m, grade):
    front, south, east, jog, yard, north = (Wall(a, b, Y) for a, b in ((NW, SW), (SW, SE), (SE, JOG), (JOG, STEP), (STEP, NE),
                                                                      (NE, NW)))
    street(m, front)
    north_side(m, north)
    south_side(m, south)
    wing(m, east, jog)
    gallery(m, yard, grade)
    keep_clear(m, grade, [(72, 623), (74, 608), (92, 612), (89, 633), (71, 636)])          # the open yard of 02
    inner = Wall(yard.at(0, -DEEP - .02), yard.at(yard.length, -DEEP - .02), Y)
    inner.panel(m, OCHRE, 0, inner.length, -.1, REAR_EAVE)
    roofs(m, yard)
    for f in (front, south, east, jog, north):
        f.solid(m, 0, f.length, -9, 4.5)
    if m.full:
        for f, s in ((front, 2.2), (front, 5.1), (front, 12.4), (north, 2.6), (north, 4.1)):
            x, z = f.at(s, .25)
            leaves(m, (x, z), grade(x, z) - .05, .2, .34, 'plain__55752f')


SIGHTS = {'dovha-19': Sight('Будинок із заскленою галереєю на Довгій, 19', WAY, build, replaces=(WAY,), reach=45)}
