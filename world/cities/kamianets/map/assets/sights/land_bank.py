"""The former State (land) bank, Kniaziv Koriatovychiv street 1 (OpenStreetMap way 82881394).

Two storeys over a black foot: to the street a middle part of five tall arched windows, .6 m forward and 2 m higher, with a
parapet and four posts on its roof, wings of three windows; to the promenade a long side of six windows with a pillared
veranda, a set-back bay and a narrow end with a round window. Places and heights were found by least squares from
photographs a-kor-1/00, 02, 05, 06 and 07 together (about 170 points, mean error 1 pixel); the mapped front, 37.2 m long,
gave the scale: white line over the foot to the cornice 9.3 m, middle part 11.3 m. State of 2018-2019 (05, 02).
Seen: the south and the west side; the west end of the north side (07). guess: the rest of the north side, the yard, the east
side (they go on in the same rhythm, plainer), the depth of the high part, the first window of the south-west wing and the
door on the veranda behind the trees, how far in the chimneys of 07 stand, the canopy over the entrance but for its gable.
Left out: signs, flags, adverts, lamps on the ledge, the inverted emblems of the fence.
Terrace, fence and flower bed: land_bank_yard.py, land_bank_garden.py, land_bank_square.py; roof: land_bank_roof.py.
Outlines (c) OpenStreetMap contributors, ODbL.
INTEGRATION: needs its own `pads` of the map's site.json: the 30 m terrain climbs 6 m along a front whose foot is level; and
two entries of `trees`: the old oaks on the terrace, local (-4.5, 2.4) and (.3, 2.85).
"""
import math

from boys_gymnasium_kit import band, guard, quad, slopes, spans, tube
from commercial_bank_parts import Side, dentils, place, slab
from land_bank_garden import garden
from land_bank_parts import (BAND, CORNICE, EAVES, EDGE, GLASS, LEDGE, PIPE, STRING, TIN, TOP, WHITE, YELLOW, bands, fewer,
                             foot, glazing, inset, key, low_window, rustic, strip, tall_window, wall)
from land_bank_porch import canopy, porch
from land_bank_roof import chimneys, dormers, parapets
from land_bank_square import forecourt
from land_bank_yard import yard
from sight_kit import Frame, Hole, Mesh, Sight, old_roofs, walls

WAY, FLOOR = 82881394, 42.6
LONG, DEEP, END, WING = 37.23, -19.12, -29.15, 11.55
C0, C1, FRONT, BACK = 8.95, 28.33, .59, -11.5            # the middle part
RING = [(0, 0), (LONG, 0), (LONG, DEEP), (WING, DEEP), (WING, END), (0, END), (0, -24.1), (.5, -24.1), (.5, -20.0), (0, -20.0)]
HALL = [(C0, FRONT), (C1, FRONT), (C1, BACK), (C0, BACK)]
TALL = [11.35 + 3.645 * k for k in range(5)]
SOUTH = (2.3, 4.87, 7.58, 29.41, 32.21, 34.92)
WEST = (2.35, 5.27, 8.29, 11.3, 14.38, 17.48)            # metres from the south-west corner
FRIEZE = [(0, 9.72), (.08, 9.74), (.1, 9.86), (.2, 9.92), (.22, 10.0), (0, 10.04)]
CROWN = [(0, 10.76), (.12, 10.78), (.16, 10.88), (.42, 10.93), (.46, 11.06), (.66, 11.14), (.7, 11.28), (0, 11.32)]


EAST_OF, WEST_OF = C1 + .67, C0 - .67                      # the mouldings of the wings turn back beside the middle part
OVER = [RING[0], (WEST_OF, 0), (WEST_OF, -2), (EAST_OF, -2), (EAST_OF, 0), *RING[1:]]
BROKEN = [*OVER[:10], (0, -27.94), (.9, -27.94), (.9, -25.18), (0, -25.18), *OVER[10:]]  # and beside the tall window


def side(k):
    return Side(RING[k], RING[(k + 1) % len(RING)])


def wings(m, low):
    """All walls of the two storeys but those of the middle part."""
    f = side(0)
    door = Hole(34.92, .02, 1.3, 2.85, back=GLASS, deep=.28)
    glazing(m, f, 34.92, .02, 1.3, 2.85)
    wall(m, f, low, SOUTH[:5], SOUTH, [(0, .85), (LONG - .85, LONG)], SOUTH[1:4], [(C0, C1)], bare=[door])
    f = side(9)
    at = lambda t: 20 - t
    blind = Hole(at(5.1), .02, 1.05, 2.9, back='wood_planks__c58f45', deep=.12)
    wall(m, f, low, [at(t) for t in (2.35, *WEST[2:])], [at(t) for t in WEST], [(0, .85), (19.15, 20)],
         [at(t) for t in WEST[2:]], bare=[blind])
    f = side(7)
    wall(m, f, low, [2.05], [2.05])
    for k in (6, 8):
        f = side(k)
        foot(m, f, 0, f.length, low)
        f.panel(m, YELLOW, 0, f.length, 0, EAVES)
        strip(m, f, 0, f.length)
    pavilion(m, side(5), low)
    f = side(4)
    wall(m, f, low, [WING - x for x in (9.5, 7.0, 4.5, 2.65)], [WING - x for x in (9.5, 7.0, 4.5, 2.65, 1.05)],
         [(WING - .42, WING)], plain=True)
    f = side(1)
    wall(m, f, low, *[[2.3 + 3.63 * k for k in range(5)]] * 2, [(0, .85)], plain=True)
    f = side(2)
    wall(m, f, low, *[[2.2 + 3.03 * k for k in range(8)]] * 2, plain=True)
    f = side(3)
    wall(m, f, low, *[[2.6, 6.9]] * 2, plain=True)
    for profile, ring in ((STRING, BROKEN), (LEDGE, BROKEN), (BAND, OVER), (CORNICE, OVER)):
        band(m, WHITE, ring, fewer(m, profile))
    band(m, EDGE, OVER, [(.6, 9.325), (.66, 9.33), (.66, 9.37), (.55, 9.38)])


def pavilion(m, f, low):
    """The end of the west side: a tall window across the floors under a round one (07)."""
    s, y, w, h = 2.59, 2.73, 1.42, 2.81
    glazing(m, f, s, y, w, h)
    foot(m, f, 0, f.length, low)
    f.panel(m, YELLOW, 0, f.length, 0, EAVES, [Hole(s, y, w, h, back=GLASS, deep=.28)])
    corners = [(0, .85), (f.length - .85, f.length)]
    for a, b in corners:
        bands(m, f, a, b, .13, 3.95, mat=WHITE, joint=YELLOW)
        bands(m, f, a, b, 4.62, 8.36, mat=WHITE, joint=YELLOW)
    rustic(m, f, 0, f.length, (), [*corners, (s - 1.12, s + 1.12)])
    for k in (-1, 1):
        slab(m, f, WHITE, *sorted((s + k * w / 2, s + k * (w / 2 + .33))), y - .1, 6.5, .08)
        slab(m, f, WHITE, *sorted((s + k * w / 2, s + k * (w / 2 + .33))), 6.68, 7.3, .06)
    slab(m, f, WHITE, s - w / 2 - .33, s + w / 2 + .33, y - .65, y - .1, .1)
    slab(m, f, WHITE, s - w / 2 - .42, s + w / 2 + .42, 6.5, 6.68, .16)
    key(m, f, s, y + h + .02, 6.5)
    if m.full:                                            # the ends of the string course stop at the frame
        slab(m, f, WHITE, s - .42, s + .42, y + h + .02, y + h + .28, .07)
    c, sides = 7.42, 20 if m.full else 8
    turn = [2 * math.pi * k / sides for k in range(sides + 1)]
    at = lambda r, a: (s + r * math.cos(a), c + r * math.sin(a))
    f.shape(m, 'stone_plinth__9a8f80', [at(.55, a) for a in turn[:-1]], .03)
    for r0, r1, o in ((.55, .82, .1), (.42, .55, .14), (.0, .16, .1)) if m.full else ((.55, .82, .1),):
        for a, b in zip(turn, turn[1:]):
            m.face(WHITE, [f.p(*q, o) for q in (at(r0, a), at(r1, a), at(r1, b), at(r0, b))], f.out)
            m.face(WHITE, [f.p(*at(r1, a), 0), f.p(*at(r1, b), 0), f.p(*at(r1, b), o), f.p(*at(r1, a), o)],
                   (f.d[0] * math.cos(a), math.sin(a), f.d[1] * math.cos(a)))
    key(m, f, s, c + .8, 8.38)


def hall(m, low):
    """The middle part: the street front and what of its sides rises over the wings."""
    f = Side(*HALL[:2])
    at = [s - C0 for s in TALL]
    foot(m, f, 0, f.length, low, at)
    f.panel(m, YELLOW, 0, f.length, 0, 4.0, [low_window(m, f, s) for s in at])
    f.panel(m, YELLOW, 0, f.length, 4.0, TOP, [tall_window(m, f, s) for s in at])
    rustic(m, f, 0, f.length, at)
    strip(m, f, 0, f.length)
    piers = spans(0, f.length, [(s - 1.29, s + 1.29) for s in at])
    for a, b in piers:
        bands(m, f, a, b, 5.27, 9.7)
        if m.full:
            inset(m, f, a + .12, b - .12)
            inset(m, f, a + .14, b - .14, 10.14, 10.5, .06)
    quad(m, f, WHITE, 0, f.length, 10.02, 10.78, .035)
    for s in at:
        inset(m, f, s - .8, s + .8)
        if m.full:
            f.shape(m, YELLOW, [(s - 1.12, 10.24), (s - 1.02, 10.14), (s + 1.02, 10.14), (s + 1.12, 10.24), (s + 1.12, 10.4),
                                (s + 1.02, 10.5), (s - 1.02, 10.5), (s - 1.12, 10.4)], .06)
            slab(m, f, YELLOW, s - .6, s + .6, .3, .62, .05)
    for k in (1, 2, 3):
        g = Side(HALL[k], HALL[(k + 1) % 4])
        foot(m, g, 0, g.length, low)
        g.panel(m, YELLOW, 0, g.length, 0, TOP)
        quad(m, g, WHITE, 0, g.length, 10.55, 10.78, .035)
        if k != 2:                                        # the short return beside the wing
            a, b = (0, FRONT) if k == 1 else (g.length - FRONT, g.length)
            strip(m, g, a, b)
            bands(m, g, a, b, .13, 3.95)
            bands(m, g, a, b, 5.27, 9.7)
        dentils(m, g, 0, g.length, 10.56, .3)
    dentils(m, f, 0, f.length, 10.56, .2)
    for profile in (STRING, LEDGE):
        band(m, WHITE, HALL, fewer(m, profile))
    for profile in (FRIEZE, CROWN):
        band(m, WHITE, HALL, fewer(m, profile))
    band(m, EDGE, HALL, [(.68, 11.285), (.74, 11.29), (.74, 11.33), (.6, 11.34)])


def roofs(m):
    """Low hipped roofs of sheet metal and all that stands on them."""
    pitch, y = .17, 9.375 + .1
    west = [(0, 0), (WING, 0), (WING, END), (0, END)]
    main = [(0, 0), (LONG, 0), (LONG, DEEP), (0, DEEP)]
    slopes(m, TIN, old_roofs.Roof(main, [(0, 0), (30, 30 * pitch)], .57), y)
    slopes(m, TIN, old_roofs.Roof(west, [(0, 0), (30, 30 * pitch)], .57), y - .015)
    slopes(m, TIN, old_roofs.Roof(HALL, [(0, 0), (30, 30 * .25)], .72), 11.335 + .18)
    m.box(EDGE, (-.27, -22.05), (0, 1), 2.6, .3, 9.33, 9.37, bottom=True)      # the eaves over the set-back bay
    parapets(m, (C0 + C1) / 2, C0)
    chimneys(m)
    dormers(m)


def pipes(m, low):
    """Rain pipes that bend round the cornice up to the gutter."""
    foot_y = low + .75
    for x, z, u, v, top in ((C0 - .12, FRONT + .14, C0 - .5, FRONT + .72, TOP),
                            (C1 + .12, FRONT + .14, C1 + .5, FRONT + .72, TOP), (.12, .16, -.35, .62, EAVES),
                            (LONG - .1, .16, LONG + .3, .62, EAVES), (-.17, -9.75, -.68, -9.75, EAVES),
                            (-.17, -19.8, -.68, -19.8, EAVES),
                            (.33, -23.8, -.5, -23.6, EAVES), (-.14, END + .1, -.6, END - .3, EAVES)):
        tube(m, PIPE, [(x, foot_y, z), (x, 3.9, z), (x + (u - x) * .55, 4.25, z + (v - z) * .55),
                       (x + (u - x) * .55, 4.8, z + (v - z) * .55), (x, 5.2, z), (x, top - .9, z), (u, top - .15, v),
                       (u, top + .1, v)])


def coolers(m):
    """The boxes of air conditioners on the walls (02, 05, 07)."""
    south, west = Side(*HALL[:2]), side(9)
    for f, s, y in ((south, 1.05, 2.3), (south, 1.0, 3.05), (south, 4.75, 2.1), (south, 12.0, 2.1), (south, 18.75, 3.0),
                    (south, 18.8, 1.6), (west, 13.15, 5.7), (west, 10.2, 4.7)) if m.full else ():
        f.block(m, 'metal_painted__d3d2cc', s - .4, s + .4, y, y + .55, .16, .46)
        turn = [k * math.pi / 6 for k in range(12)]
        f.shape(m, 'metal_painted__3b3d3f', [(s - .08 + .21 * math.cos(a), y + .28 + .21 * math.sin(a)) for a in turn], .465)
        for k in (-.3, .3):
            f.block(m, PIPE, s + k - .02, s + k + .02, y - .05, y, 0, .44)


def build(m, grade):
    ring = walls(WAY)
    near = lambda q: min(ring, key=lambda p: math.dist(p, q))
    street = Frame(near((344.3, -165.7)), near((381.4, -162.9)))
    ground = lambda x, z: grade(*(street.a[k] + street.d[k] * x + street.n[k] * z for k in (0, 1))) - FLOOR
    own = Mesh(m.full)
    low = min(-1.7, *(ground(*p) for p in RING)) - .9
    wings(own, low)
    hall(own, low)
    roofs(own)
    pipes(own, -2.3)
    coolers(own)
    porch(own, low)
    canopy(own, ground)
    yard(own, ground)
    garden(own, ground)
    forecourt(own, ground)
    guard(own, RING, low, EAVES)
    own.solid((C0, FRONT - .3), (C1, FRONT - .3), .3, low, TOP)
    place(m, own, street, FLOOR)


SIGHTS = {'land-bank': Sight('Будинок державного (земського) банку', WAY, build, replaces=(WAY,), reach=45)}
