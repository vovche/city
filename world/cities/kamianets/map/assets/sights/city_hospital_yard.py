"""The yard sides of the old city hospital: split stone under the rest of a red wash, white bands round the
windows, a grey plastered foot; the northern ends of the wing with their dressed corners, the lobby, the stairs
and the two annexes.
Measures from photographs a-push-31/00, 03 and a-ohi-20a/03, fitted together on the mapped corners.
"""
from city_hospital_front import pipe
from city_hospital_parts import (BROWN, GREY_TRIM, LEVEL, PVC, REVEAL, WHITE, Side, arched, box, joints, patches,
                                 quoins, square, triple)
from sight_kit import DOWN, UP, flight, shade

RED, WORN, BARE = 'limestone_slab__a4604b', 'limestone_slab__a27f69', 'limestone_slab__9d937f'
FADED = 'limestone_slab__a16c57'
FOOT, WASHED = 'plaster_worn__77736c', 'plaster_worn__cfd1d0'
STONE, BAND = 'stone_plinth__b0a68f', 'plaster_worn__b9aea0'
SLATE, LEAF, TILE = 'roof_slate__6c6a66', 'plain__dfe1e2', 'plain__d3d6d6'
UPPER, LOWER = (4.86, 1.98), (1.06, 2.02)
TOP, LOW_TOP = 9.15, 8.3
CORNICE = [(0, 7.44, STONE), (.07, 7.47, STONE), (.07, 7.58, STONE), (.12, 7.62, STONE), (.12, 7.7, STONE),
           (.03, 7.74, WORN), (.03, 8.45, STONE), (.1, 8.5, STONE), (.14, 8.72, STONE), (.27, 8.82, STONE),
           (.3, 9.0, STONE), (.3, TOP, STONE)]
LOW_CORNICE = [(0, 7.44, STONE), (.07, 7.47, STONE), (.07, 7.58, STONE), (.13, 7.62, STONE), (.15, 7.8, STONE),
               (.3, 7.94, STONE), (.33, 8.08, STONE), (.42, 8.14, STONE), (.42, LOW_TOP, STONE)]
STRING = [(0, 3.74, BAND), (.06, 3.76, BAND), (.06, 4.05, BAND), (.1, 4.09, BAND), (.1, 4.19, BAND), (0, 4.22, BAND)]
LEDGE = .1                                                  # how far the foot stands forward


def foot_panel(m, f, foot, holes=(), mat=FOOT, s0=None, s1=None):
    """The high plastered foot with cut joints and a sloping ledge."""
    f.panel(m, mat, foot, -.05, holes, s0, s1, LEDGE, WHITE)
    f.run(m, [(LEDGE, -.05, mat), (0, .03, mat)], s0, s1)


def cuts(m, f, spots, holes=(), rows=5, mat=FOOT):
    """The joints between the large plastered blocks of the foot."""
    joints(m, f, shade(mat, .68), [-.05 - .56 * k for k in range(rows + 1)], 1.2, spots, LEDGE + .02, holes)


def basement(m, f, grade, s, wide=.92, top=-.5):
    """A window of the foot, as much of it as the ground leaves; None where nothing is left."""
    sill = max(-1.86, grade(*f.at(s, .5)) - LEVEL + .14)
    if top - sill > .55:
        return square(m, f, s, sill, wide, top - sill, PVC if int(s) % 3 else BROWN, WHITE, base=LEDGE)
    return None


def rows(m, f, grade, foot, upper, lower, cellar, paints, extra=((), ()), red=None, cut=None, wide=(),
         plain=False):
    """A long side: two rows of arched windows, the string between them, patches of bare stone. `red`: from where on
    the upper wall has kept its wash; `cut`: the stretch of the foot with joints; `wide`: places of the larger
    square-headed windows above."""
    up = [square(m, f, s, 4.88, 1.15, 2.2, BROWN, GREY_TRIM, .3) if k in wide else
          arched(m, f, s, *UPPER, paints[k % len(paints)], (WHITE, GREY_TRIM)[k % 3 == 1], plain=plain)
          for k, s in enumerate(upper)] + list(extra[0])
    low = [arched(m, f, s, *LOWER, paints[(k + 1) % len(paints)], WHITE, plain=plain)
           for k, s in enumerate(lower)] + list(extra[1])
    washed_out = f.length if red is None else red
    pale, fresh = [h for h in up if h.s < washed_out], [h for h in up if h.s >= washed_out]
    if washed_out > 0:
        f.panel(m, WORN, 4.1, 7.5, pale, None, red, edge=REVEAL)
    if red is not None:
        f.panel(m, RED, 4.1, 7.5, fresh, red if red > 0 else None, edge=REVEAL)
    if washed_out > 0 and red is not None:                  # the wash ends raggedly
        patches(m, f, WORN, [(red + .25, 4.65, .8, .42), (red + .1, 6.0, .6, .8)], 3)
        patches(m, f, RED, [(red - .25, 7.08, .8, .24)], 8)
    f.panel(m, RED, 0, 4.1, low, edge=REVEAL)
    f.run(m, STRING)
    stand = [h for h in (basement(m, f, grade, s) for s in cellar) if h]
    if cut:
        cuts(m, f, cut, stand)
    foot_panel(m, f, foot, stand)
    gaps = [(a + b) / 2 for a, b in zip(sorted(lower), sorted(lower)[1:])]
    patches(m, f, WORN, [(s, .5 + (k * 1.7) % 2.6, .55 + .2 * (k % 2), .32 + .1 * (k % 3))
                         for k, s in enumerate(gaps)], f.length)
    patches(m, f, shade(WORN, 1.08), [(s, 5.0 + (k * 1.3) % 1.9, .7, .4 + .1 * (k % 2))
                                      for k, s in enumerate(gaps) if abs(s - (red or -9)) > 1.6], f.length + 3)
    patches(m, f, BARE, [(s + .1, 6.9 - (k * .9) % 1.2, .6, .26)
                         for k, s in enumerate(gaps) if k % 2 and abs(s - (red or -9)) > 1.6], f.length + 5, .042)


def corner(m, f, foot, wing_left):
    """The cut corner between body and wing: bare stone, a triple window on each floor."""
    c = 3.29 if wing_left else f.length - 3.29
    f.panel(m, BARE, 4.1, 7.5, triple(m, f, c, 4.85, STONE), edge=STONE)
    f.panel(m, BARE, 0, 4.1, triple(m, f, c, 1.05, STONE), edge=STONE)
    foot_panel(m, f, foot)
    if wing_left:
        cuts(m, f, (.2, f.length - .2))
    f.run(m, CORNICE)
    f.run(m, STRING)
    for s in (.12, f.length - .12) if m.full else ():
        pipe(m, f, s, -2.9, 8.9, .16)


def doorway(m, f, foot, door, deep=.2):
    """The lower wall and the foot round a door that cuts through the ledge between them, with its reveals."""
    a, b, sill, top = door
    for s0, s1, shut in ((None, a, (False, True)), (b, None, (True, False))):
        f.panel(m, FADED, 0, top, (), s0, s1)
        f.panel(m, WASHED, foot, -.05, (), s0, s1, LEDGE)
        f.run(m, [(LEDGE, -.05, WASHED), (0, .03, WASHED)], s0, s1, shut)
    f.panel(m, FADED, top, 4.1)
    f.panel(m, WASHED, foot, sill, (), a, b, LEDGE)
    f.flat(m, LEAF, [(a, sill), (b, sill), (b, top), (a, top)], -deep)
    for y0, y1, o in ((sill, -.05, LEDGE), (-.05, top, 0)):
        for s, sign in ((a, 1), (b, -1)):
            m.face(WHITE, [f.p(s, y0, -deep), f.p(s, y0, o), f.p(s, y1, o), f.p(s, y1, -deep)],
                   (f.d[0] * sign, 0, f.d[1] * sign))
    for y, o, out in ((top, 0, DOWN), (sill, LEDGE, UP)):
        m.face(WHITE, [f.p(a, y, -deep), f.p(b, y, -deep), f.p(b, y, o), f.p(a, y, o)], out)


def end_wall(m, f, foot, door=None):
    """A northern end: a blank wall, red above and bare below, between dressed corners; a whitewashed foot."""
    f.panel(m, RED if door else WORN, 4.1, 7.5)
    if door:
        doorway(m, f, foot, door)
    else:
        f.panel(m, BARE, 0, 4.1)
        foot_panel(m, f, foot, (), WASHED)
    f.run(m, STRING if door else [(o, y, BARE) for o, y, _ in STRING], .9, f.length - .9)
    patches(m, f, RED, [(1.9, 7.0, .85, .3), (3.7, 6.8, 1.0, .5), (5.6, 7.0, .9, .33), (2.4, 5.6, .7, .4)], 4)
    patches(m, f, BARE, [(5.3, 2.0, 1.0, .8), (4.6, .7, 1.2, .5), (6.0, 5.4, .8, .5)], 9)
    for right in (False, True):
        quoins(m, f, right, STONE, 7.44, .04)
    for s0, s1 in ((None, door[0] - .3), (door[1] + .3, None)) if door else ((None, None),):
        top = -1.25 if door else -1.05
        f.run(m, [(LEDGE + .03, foot, FOOT), (LEDGE + .03, top, FOOT), (LEDGE, top + .02, FOOT)], s0, s1)
    f.run(m, LOW_CORNICE)


def notch(m, back, east, west, foot):
    """The walls round the small court between the two ends; the lobby stands in its eastern half."""
    c = back.length / 2 + 1.05
    back.panel(m, WORN, 4.1, 7.5, triple(m, back, c, 4.85, GREY_TRIM), edge=GREY_TRIM)
    back.panel(m, WORN, 0, 4.1, triple(m, back, c, 1.05, GREY_TRIM), edge=GREY_TRIM)
    foot_panel(m, back, foot)
    for f, right in ((east, False), (west, True)):
        s = 3.75 if right else f.length - 3.75
        up, low = (square(m, f, s, y, .68, 1.55, BROWN, BAND, .3, .24) for y in (4.86, .88))
        f.panel(m, RED, 4.1, 7.5, [up], edge=BAND)
        f.panel(m, RED, 0, 4.1, [low], edge=BAND)
        foot_panel(m, f, foot, mat=shade(WASHED, .85))
        quoins(m, f, right, STONE, 7.44, .04)
        f.run(m, LOW_CORNICE, **({'s0': 0} if right else {'s1': f.length}))
    for f in (back, east, west):
        f.run(m, STRING, .9 if f is east else 0, f.length - (.9 if f is west else 0))


def lobby(m, back, end, foot):
    """A low lobby with a flat roof, an open front, a dark green door behind it and a pier of white tiles."""
    s0, s1 = end.length + .12, end.length + 3.5
    y1, deep = .38, 5.1
    box(m, end, shade(WASHED, .8), s0, s1 - .1, .06, y1, -5.45, .1, SLATE)
    end.block(m, WHITE, s0 - .02, s1 + .02, .13, y1 + .05, .2, -.1)
    for a, b, mat in ((s0, s0 + .85, shade(WASHED, .75)), (s0 + .85, s0 + 1.1, WHITE), (s1 - .5, s1 - .12, TILE)):
        box(m, end, mat, a, b, foot, .06, -.45, 0)
    end.block(m, shade(WASHED, .7), s0 + .85, s1 - .4, foot, .06, -.9, -1.1)
    end.block(m, 'metal_painted__3e5a4c', s0 + 1.15, s1 - .55, foot, -.2, -.84, -.9)
    box(m, end, shade(WASHED, .7), s1 - .3, s1 - .12, foot, .06, -5.4, -.45)
    if m.full:
        for k in range(6):                                  # the lattice beside the pier
            s = s1 - .14 + .11 * k
            m.beam('metal_painted__3a3633', end.p(s, -1.6, .02), end.p(s, .1, .02), .025)
        for y in (-1.5, -1.1, -.7, -.3, .05):
            m.beam('metal_painted__3a3633', end.p(s1 - .16, y, .02), end.p(s1 + .43, y, .02), .025)
    m.solid(end.at(s0 - .1, -.55), end.at(s1 - .1, -.55), .45, LEVEL + foot, LEVEL + .4)
    m.solid(end.at(s1 - .35, -.9), end.at(s1 - .35, -deep), .28, LEVEL + foot, LEVEL + .4)


def stairs(m, f, grade):
    """The white stairs to the western end, between two sloping cheeks. Gives (left, right, sill, top) of the door."""
    a, b, sill = 1.98, 3.02, -.38
    c = (a + b) / 2
    if m.full:
        f.block(m, LEAF, a + .02, b - .02, 1.72, 1.8, -.12, -.2)
        for y0, y1 in ((.12, 1.6), (1.9, 2.4)):
            f.block(m, shade(LEAF, .95), a + .12, b - .12, y0, y1, -.13, -.2)
        f.block(m, 'metal_painted__55585a', b - .16, b - .11, .55, .72, -.09, -.2)
    for u, v, y0, y1 in ((a - .2, a, .03, 2.74), (b, b + .2, .03, 2.74), (a, b, 2.55, 2.74)):
        f.block(m, WHITE, u, v, y0, y1, .06)
    near, far, down = .95, 2.8, grade(*f.at(c, 2.8)) - LEVEL
    box(m, f, 'floor_stone_plinth__a9a8a3', a - .1, b + .1, down - .6, sill, LEDGE, near)
    flight(m, 'stone_plinth__a3a29d', f.at(c, far), f.at(c, near), .62, LEVEL + down, LEVEL + sill, .17, grade)
    m.deck(.62, (*f.at(c, near), LEVEL + sill), (*f.at(c, .12), LEVEL + sill))
    for s0, s1 in ((a - .5, a - .1), (b + .1, b + .5)):
        side = [(LEDGE, down - .5), (far + .25, down - .5), (far + .25, down + .4), (near + .1, sill + .06),
                (LEDGE, sill + .06)]                        # convex: one face
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(WASHED, [f.p(s, y, o) for o, y in side], (f.d[0] * sign, 0, f.d[1] * sign))
        for (o0, y0), (o1, y1) in zip(side[1:], side[2:]):
            m.face(WASHED, [f.p(s0, y0, o0), f.p(s1, y0, o0), f.p(s1, y1, o1), f.p(s0, y1, o1)],
                   (f.n[0] * (y1 - y0), o0 - o1, f.n[1] * (y1 - y0)))
        s = (s0 + s1) / 2 + (-.26 if s0 < c else .26)               # 1.6 m free between them
        m.solid(f.at(s, LEDGE), f.at(s, far + .25), .26, LEVEL + down - .5, LEVEL + .3)
    return a, b, sill, 2.55


def annex(m, f, foot, s0, s1, door, grey, reach=2.4):
    """A low box before a yard wall under corrugated sheets; `door`: in its left end."""
    mat = 'plaster_worn__908f89' if grey else 'plaster_worn__6b665f'
    box(m, f, mat, s0, s1, foot, -.35, LEDGE, reach)
    box(m, f, shade(mat, 1.25), s0 - .12, s1 + .12, -.35, -.02, LEDGE, reach + .12)
    rise = lambda o: .22 - .07 * o
    low, high = s0 - .3, s1 + .3
    sheet = [f.p(low, rise(.12), .12), f.p(high, rise(.12), .12), f.p(high, rise(reach + .35), reach + .35),
             f.p(low, rise(reach + .35), reach + .35)]
    m.face(SLATE, sheet, UP)
    m.face(shade(SLATE, .7), [(x, y - .05, z) for x, y, z in sheet], DOWN)
    for a, b in zip(sheet, sheet[1:] + sheet[:1]):          # the edge of the sheets
        out = f.d if a == sheet[1] else f.n if a == sheet[2] else [-k for k in (f.d if a == sheet[3] else f.n)]
        m.face(shade(SLATE, .8), [a, b, (b[0], b[1] - .05, b[2]), (a[0], a[1] - .05, a[2])], (out[0], 0, out[1]))
    for k in range(int((high - low) / .26) if m.full else 0):
        s = low + .09 + .26 * k
        m.beam(SLATE, f.p(s, rise(.12) - .01, .12), f.p(s, rise(reach + .35) - .01, reach + .37), .07)
    end = Side(f.at(s0, reach), f.at(s0, LEDGE)) if not door == 'right' else Side(f.at(s1, LEDGE), f.at(s1, reach))
    if door:
        end.block(m, 'metal_painted__3b3431', .3, 1.25, foot, -.55, .03)
    m.solid(f.at((s0 + s1) / 2, 0), f.at((s0 + s1) / 2, reach), (s1 - s0) / 2, LEVEL + foot, LEVEL)
