"""Tatarska 18 and 23: small plastered houses with flats."""
from front_kit import UMBER, WALNUT, course, downpipe, flat_balcony, patch, sash, steps, storey
from rows_troitska import clear_wall, frames
from town_kit import DOWN, GLASS, WHITE, Frame

PEACH, PINK, STRAW = 'plaster_worn__e9c3ab', 'plaster_worn__e5c5ba', 'plaster_worn__e3cc9a'
MOULD, COFFEE, TAR = 'plaster_worn__e6dccb', 'plaster_worn__a98c80', 'roof_seam__43393a'
BRICKY, OCHRE = 'wood_planks__5b2f2a', 'wood_planks__8a5a33'
TIMBER, RUBBLE = 'wood_planks__e2ddd0', 'stone_rubble__7d7668'
HOUSING = 'roof_seam__6b6463'
DOORS = (-2.05, 2.05)


def tatarska_house(m, ring, foot, floor, eave, top, grade):
    """Tatarska 23: three low storeys of flats in two halves of different paint (cbell_025, s_064).

    Guess: the eastern balconies, the yard walls, the joint of the two roofs and how far the raised attic goes."""
    north, west, south = frames(ring)[4:7]
    levels = (floor, floor + 3.15, floor + 5.9, eave)
    for f in (west, south):
        clear_wall(m, f, floor, eave)
    street_front(m, south, foot, levels, grade)
    south_half(m, west, foot, levels, grade)
    north_half(m, west, foot, levels, grade)
    h = north.length / 2                                 # the foot of the yellow half goes round the corner
    north.block(m, 'stone_plinth__857b70', -h - .06, h + .07, foot, floor + .36, -.03, .075)
    course(m, MOULD, [west.at(.13), west.b, south.b], (eave - .62, eave - .46, .07), (eave - .46, eave - .12, .24))
    for f, s, mat in ((south, .24 - south.length / 2, 'metal_painted__5a3029'), (west, -.45, 'metal_painted__3b3230')):
        downpipe(m, f, s, grade(*f.at(s, .4)), eave, mat)
    raised_attic(m, west, eave, (-6.4, 1.6), (-7.4, -1.6))
    vent_housing(m, west, eave, (2.2, 3.6), (-2.1, -.8))


def street_front(m, f, foot, levels, grade):
    """Five bays: shop windows and two doors below, stacked balconies above the doors."""
    h, low, eave = f.length / 2, levels[0], levels[3]
    storey(m, f, PINK, (-h, h), foot, levels[1], ((-3.97, 0, 3.97), 1.02, low + .75, 1.65, .16), frame=WALNUT, rows=(.4,),
           extra=[(s, low, 1.05, 2.4, 'wood_planks__3b2a22') for s in DOORS])
    for a, b in ((-h + .03, -2.6), (-1.5, 1.5), (2.6, h - .02)):
        f.block(m, COFFEE, a, b, foot, low + .5, -.03, .06)
    for s in (-3.97, *DOORS, 0, 3.97):
        w, y, top = (.525, low, low + 2.4) if s in DOORS else (.51, low + .75, low + 2.4)
        for a, b, y0, y1 in ((-w - .15, -w, y, top), (w, w + .15, y, top), (-w - .15, w + .15, top, top + .16)):
            f.block(m, WHITE, s + a, s + b, y0, y1, 0, .04)
        if s in DOORS:
            steps(m, f, s, .8, low, foot, grade(*f.at(s, .5)))
    for y0, y1 in zip(levels[1:], levels[2:]):
        storey(m, f, PEACH, (-h, h), y0, y1, ((-3.97, 0, 3.97), 1, y0 + .82, 1.32, .16),
               extra=[(s, y0 + .06, .95, 2.05, 'glass__2f3a41') for s in DOORS])
        for s in DOORS:
            sash(m, f, s, y0 + .06, .95, 2.05, .16, UMBER)
    for s, y, glazed in ((-2.3, levels[1], 0), (2.3, levels[1], 0), (-2.3, levels[2], 1), (2.3, levels[2], 0)):
        flat_balcony(m, f, s, y, glazed, eave)


def south_half(m, f, foot, levels, grade):
    """Two bays: pink below with shuttered windows and a cellar light, bare patchy render above."""
    h, low, eave, bays = f.length / 2, levels[0], levels[3], (2.43, 6.33)
    cellar_light(m, f, (.13, 1.5), foot, levels[1], grade)
    storey(m, f, PINK, (1.5, h), foot, levels[1], ((), 0, 0, 0, .14),
           extra=[(s, low + .72, 1.15, 1.75, 'wood_planks__5a3a2d') for s in bays])
    f.block(m, 'plaster_worn__5f3d38', 1.36, h + .06, foot, low + .42, -.03, .06)
    for s in bays:
        f.block(m, UMBER, s - .62, s + .62, low + 2.45, low + 2.6, -.1, .05)
        f.block(m, UMBER, s - .64, s + .64, low + .66, low + .71, -.08, .08)
    render = 'plaster_worn__c6b290'
    for y0, y1 in zip(levels[1:], levels[2:]):
        storey(m, f, render, (.13, h), y0, y1, (bays, 1.08, y0 + .82, 1.35, .22), edge='plaster_worn__d6d0c4', frame=BRICKY)
    for s, y, a, b, tone in ((4.4, 5.1, .75, .9, 0), (8, 4.7, .7, 1.1, 1), (1.1, 4.6, .5, 1.1, 1), (6.4, 6.3, 1.7, .28, 0),
                             (4.3, 7.4, .85, .6, 1), (8.3, 7.3, .7, .8, 0), (1.1, 7.2, .5, .7, 0), (3, 3.55, 1.9, .27, 1),
                             (7.7, 3.5, 1.2, .25, 0)):
        patch(m, f, ('plaster_worn__a89474', 'plaster_worn__dccba6')[tone], s, low + y, a, b)
    if m.full:
        m.beam(UMBER, f.p(h - .5, eave - .86, .01), f.p(h - .55, eave - .74, .32), .06)
        m.beam('metal_painted__7c7f80', f.p(h - .5, eave - .7, .27), f.p(h - .72, eave - .66, .8), .26, .13)


def cellar_light(m, f, span, foot, high, grade):
    """A dark opening at the pavement; its plaster has broken away down to the stone."""
    c = .77
    y = grade(*f.at(c, .1)) + .12
    storey(m, f, PINK, span, foot, high, ((), 0, 0, 0, .2), edge=RUBBLE, extra=[(c, y, .72, .74, 'dark')])
    left = [(-.36, foot), (-.36, .74), (-.45, .8), (-.55, .66), (-.52, .45), (-.61, .3), (-.57, 0), (-.6, foot)]
    right = [(.36, foot), (.59, foot), (.56, .1), (.6, .36), (.52, .52), (.55, .7), (.44, .84), (.36, .74)]
    head = [(-.36, .74), (.36, .74), (.44, .84), (.37, .99), (.24, 1.11), (.05, 1.17), (-.14, 1.14), (-.31, 1.01), (-.45, .8)]
    for outline in (left, right, head, [(-.36, foot), (.36, foot), (.36, 0), (-.36, 0)]):
        f.shape(m, RUBBLE, [(c + s, v if v == foot else y + v) for s, v in outline], .05, .08)


def north_half(m, f, foot, levels, grade):
    """Three bays in yellow under a wide dark eave, a door with a little roof, an iron balcony at the top."""
    h, low, eave = f.length / 2, levels[0], levels[3]
    span, bays, door = (-h, .13), (-7.57, -4.87, -1.6), -1.95
    storey(m, f, STRAW, span, foot, levels[1], (bays[:2], .95, low + .95, 1.6, .18), edge=WHITE,
           extra=[(door, low, 1.05, 2, OCHRE), (door, low + 2.26, 1.05, .46, GLASS)])
    for a, b in ((-h + .02, door - .56), (door + .56, .13)):
        f.block(m, 'stone_plinth__857b70', a, b, foot, low + .36, -.03, .07)
    for y0, y1, shut in ((levels[1], levels[2], None), (levels[2], eave, -7.57)):
        storey(m, f, STRAW, span, y0, y1, ([s for s in bays if s != shut], .95, y0 + .82, 1.35, .18), edge=WHITE, frame=WHITE,
               extra=[(shut, y0 + .06, .9, 2.1, 'glass__2f3a41')] if shut else ())
    f.block(m, STRAW, -h, .13, levels[1] - .22, levels[1] - .14, -.02, .04)
    steps(m, f, door, .75, low, foot, grade(*f.at(door, .5)))
    roofed_door(m, f, door, low + 1.96)
    panelled_door(m, f, door, low)
    pipes_and_lamp(m, f, h, low, eave, grade)
    iron_balcony(m, f, -7.2, levels[2])
    wide_eave(m, f, -h - .45, .08, eave)


def roofed_door(m, f, s, y):
    for drop, up in ((0, 1), (.06, -1)):
        high, low = y + .24 - drop, y - drop
        m.face(TAR, [f.p(s - .9, high, .02), f.p(s + .9, high, .02), f.p(s + .9, low, .95), f.p(s - .9, low, .95)],
               (f.n[0] * up, 2 * up, f.n[1] * up))
    m.panel(TAR, f.at(s - .9, .95), f.at(s + .9, .95), y - .06, y)
    for u in (-.8, .8):
        m.beam(UMBER, f.p(s + u, y - .4, .03), f.p(s + u, y - .03, .8), .06)


def panelled_door(m, f, s, y):
    """Glazed light above a timber panel, a white fanlight over the little roof."""
    if not m.full:
        return
    f.block(m, 'glass__3d484e', s - .3, s + .3, y + 1, y + 1.82, -.18, -.15)
    f.block(m, OCHRE, s - .03, s + .03, y + .98, y + 1.84, -.16, -.12)
    f.block(m, OCHRE, s - .34, s + .34, y + .2, y + .86, -.18, -.14)
    f.block(m, UMBER, s + .4, s + .43, y + .95, y + 1.12, -.18, -.1)
    for a, b, low, high in ((-.525, -.46, 2.26, 2.72), (.46, .525, 2.26, 2.72), (-.46, .46, 2.26, 2.32), (-.46, .46, 2.66, 2.72)):
        f.block(m, WHITE, s + a, s + b, y + low, y + high, -.17, -.1)


def pipes_and_lamp(m, f, h, low, eave, grade):
    """Two gas pipes under the first-floor windows, a lamp under the eave, the pipe at the far corner."""
    course(m, MOULD, [f.a, f.at(.08)], (eave - .6, eave - .46, .06), (eave - .46, eave - .3, .15))
    downpipe(m, f, -h + .22, grade(*f.at(-h + .3, .4)), eave, 'metal_painted__3b3230')
    if not m.full:
        return
    for y in (2.95, 3.32):
        m.beam('metal_painted__c9b48a', f.p(-h + .1, low + y, .08), f.p(1.3, low + y, .08), .045)
    for s in (-6.3, -3.6):
        f.block(m, WHITE, s - .09, s + .09, low + 3.42, low + 3.68, 0, .1)
    m.beam('metal_painted__7c7f80', f.p(-1.5, eave - .72, .02), f.p(-1.5, eave - .62, .5), .05)
    m.beam('metal_painted__8d9090', f.p(-1.5, eave - .64, .45), f.p(-1.5, eave - .56, .95), .17, .1)


def iron_balcony(m, f, s, y):
    a, b, deep = s - 1.35, s + 1.35, 1.1
    f.block(m, 'stone_plinth__6b625c', a, b, y - .16, y, -.03, deep)
    line = [f.at(a + .04, .02), f.at(a + .04, deep - .05), f.at(b - .04, deep - .05), f.at(b - .04, .02)]
    iron = 'metal_painted__26282a'
    for p, q in zip(line, line[1:]):
        for up in (.12, 1):
            m.beam(iron, (p[0], y + up, p[1]), (q[0], y + up, q[1]), .045)
        side = Frame(p, q)
        count = round(side.length / .15) if m.full else 1
        for k in range(count + 1):
            m.beam(iron, side.p(side.length * (k / count - .5), y), side.p(side.length * (k / count - .5), y + 1), .025)


def wide_eave(m, f, a, b, eave):
    """The roof of the yellow half runs out over the pavement on dark boards."""
    top, low, out = eave - .1, eave - .26, 1.02
    m.face(TAR, [f.p(a, top, out), f.p(b, top, out), f.p(b, eave + .3, -.08), f.p(a, eave + .3, -.08)], (f.n[0], 2, f.n[1]))
    m.face('wood_planks__3a2f2b', [f.p(a, low, out), f.p(b, low, out), f.p(b, low, 0), f.p(a, low, 0)], DOWN)
    m.panel(TAR, f.at(a, out), f.at(b, out), low, top)
    for s, away in ((a, -1), (b, 1)):
        m.face(TAR, [f.p(s, low, 0), f.p(s, low, out), f.p(s, top, out), f.p(s, eave + .3, -.08)],
               (f.d[0] * away, 0, f.d[1] * away))


def raised_attic(m, f, eave, along, deep):
    """A low storey above the roof of the yellow half with dark eaves of its own, a capped vent on its ridge."""
    low, high, ridge = eave + 2.55, eave + 2.67, eave + 3.85
    (s0, s1), (o0, o1), middle = along, deep, sum(deep) / 2
    f.block(m, PINK, s0, s1, eave + .1, low + .03, o0, o1)
    a, b, back, out = s0 - .45, s1 + .45, o0 - .45, o1 + .45
    f.block(m, TAR, a, b, low, high, back, out)
    p, q = f.p(s0 + 2.4, ridge, middle), f.p(s1 - 2.4, ridge, middle)
    corner = lambda s, o: f.p(s, high, o)
    for o, sign in ((out, 1), (back, -1)):
        m.face(TAR, [corner(a, o), corner(b, o), q, p], (f.n[0] * sign, 2, f.n[1] * sign))
    for s, tip, sign in ((a, p, -1), (b, q, 1)):
        m.face(TAR, [corner(s, back), corner(s, out), tip], (f.d[0] * sign, 2, f.d[1] * sign))
    s = s1 - 3.2
    f.block(m, HOUSING, s - .7, s + .7, ridge - .35, ridge + .32, middle - .3, middle + .3)
    f.block(m, TAR, s - .85, s + .85, ridge + .32, ridge + .42, middle - .45, middle + .45)


def vent_housing(m, f, eave, along, deep):
    """The tall box of ribbed sheet beside the raised attic, close to the edge of the roof."""
    top, (s0, s1), (o0, o1) = eave + 3.3, along, deep
    f.block(m, HOUSING, s0, s1, eave, top, o0, o1)
    f.block(m, TAR, s0 - .14, s1 + .14, top, top + .13, o0 - .14, o1 + .14)
    for k in range(9) if m.full else ():
        t = (k + .5) / 9
        s, o = s0 + (s1 - s0) * t, o0 + (o1 - o0) * t
        f.block(m, HOUSING, s - .03, s + .03, eave + .1, top - .02, o0 - .035, o1 + .035)
        f.block(m, HOUSING, s0 - .035, s1 + .035, eave + .1, top - .02, o - .03, o + .03)


def tatarska_eighteen(m, ring, foot, floor, eave, top, grade):
    """Tatarska 18: two brown storeys under slate, the ground floor painted red on the blind end to the north.

    The end and the first bays along the street follow cbell_021, the yard and the many wide chimneys cbell_004.
    Guess: the bays farther south, taken as the mirror of the first ones, and the west part of the north end.
    The red foot is taller than on the photograph, for the ground of the map falls two metres to the north."""
    walls = frames(ring)
    street, north = walls[4:6]
    loop = [*ring, ring[0]]
    street_bays(m, street, foot, floor, eave, grade)
    course(m, 'plaster_worn__9c7861', [walls[0].a, *ring[1:5]], (floor + 3.26, floor + 3.38, .05))
    course(m, 'stone_plinth__c4beb2', loop, (eave - .5, eave - .36, .27), (eave - .36, eave - .17, .36))
    h = street.length / 2
    for s in (h - 6.35, 6.35 - h):
        downpipe(m, street, s, grade(*street.at(s, .4)), eave)
    red_end(m, north, foot, floor, eave)
    wide_chimneys(m, walls, eave, top)


def street_bays(m, f, foot, floor, eave, grade):
    """Three bays, a shallow projection with two, six in the middle, and the same mirrored; white sashes, tin sills."""
    clear_wall(m, f, floor, eave)
    h, line = f.length / 2, floor + 3.3
    paint, upper = 'plaster_worn__a5836d', 'plaster_worn__ab8468'
    parts = [(h - 6.7, h, 0, (h - 5.3, h - 3.2, h - 1.1)), (h - 11.9, h - 6.7, .2, (h - 10.5, h - 8.1)),
             (11.9 - h, h - 11.9, 0, (-5.25, -3.15, -1.05, 1.05, 3.15, 5.25)), (6.7 - h, 11.9 - h, .2, (8.1 - h, 10.5 - h)),
             (-h, 6.7 - h, 0, (1.1 - h, 3.2 - h, 5.3 - h))]
    for a, b, out, bays in parts:
        g = Frame(f.at(a, out), f.at(b, out))
        middle = (a + b) / 2
        sill = max(floor + .4, max(grade(*f.at(s, .3)) for s in (a, b)) + .45)
        places = [s - middle for s in bays]
        for mat, y0, y1, low, high in ((paint, foot, line, sill, floor + 2.75 - sill), (upper, line, eave, line + .85, 1.95)):
            storey(m, g, mat, (a - middle, b - middle), y0, y1, (places, 1.15, low, high, .16), edge=WHITE, frame=TIMBER)
        g.block(m, 'plaster_worn__5f636b', a - middle - out * .15, b - middle + out * .15, foot,
                max(floor - .45, sill - .75), -.03, .07)
        g.block(m, 'plaster_worn__9c7861', a - middle, b - middle, line - .04, line + .08, -.03, .05)
        if out:
            for mat, y0, y1 in ((paint, foot, line), (upper, line, eave)):
                m.panel(mat, f.at(a, 0), f.at(a, out), y0, y1)
                m.panel(mat, f.at(b, out), f.at(b, 0), y0, y1)
    m.beam('metal_painted__4a4643', f.p(h - 6.6, line - .2, .11), f.p(h, line - .2, .11), .05)


def red_end(m, f, foot, floor, eave):
    """The blind end: a pale ledge and the yellow gas pipe over the red paint, cables and weathered plaster above."""
    h, gas = f.length / 2, 'metal_painted__c79a2c'
    f.block(m, 'plaster_worn__5f636b', -h - .06, h, foot, floor - 1.05, -.03, .08)
    clear_wall(m, f, floor, eave)
    f.wall(m, 'plaster_worn__ad4747', -h, h, foot, floor + 3.32)
    f.wall(m, 'plaster_worn__ab8468', -h, h, floor + 3.32, eave)
    f.block(m, WHITE, -h + 1.1, h, floor + 3.3, floor + 3.42, -.02, .16)
    m.beam(gas, f.p(-h, floor + 3.12, .15), f.p(h, floor + 3.12, .15), .06)
    m.beam(gas, f.p(-h + 1.3, foot + .7, .15), f.p(-h + 1.3, floor + 3.12, .15), .06)
    if not m.full:
        return
    cable = [(-h + .05, 6.35), (-h + 1, 6.1), (-h + 2.4, 5.95), (-h + 3.6, 6.1), (-h + 4.6, 6.4)]
    for (s0, y0), (s1, y1) in zip(cable, cable[1:]):
        m.beam('plain__15130f', f.p(s0, floor + y0, .04), f.p(s1, floor + y1, .04), .035)
    for s, y, a, b, tone in ((-h + 2, 4.1, 1.3, .5, 0), (-h + 5, 5.2, 1.6, .7, 1), (-h + 9.5, 4.5, 1.3, .6, 0),
                             (-1, 5.4, 1.5, .7, 1), (4.5, 4.3, 1.6, .5, 0), (10, 5.1, 1.4, .8, 1)):
        patch(m, f, ('plaster_worn__9d7a60', 'plaster_worn__b79074')[tone], s, floor + y, a, b)


def wide_chimneys(m, walls, eave, top):
    """Broad pale stacks along the ridges of both wings."""
    street, north = walls[4:6]
    for f, s, deep in ((north, -9.5, 4.2), (north, -1, 5), (north, 6.5, 3.2),
                       (street, 2, 4), (street, -7, 6.2), (street, -13.5, 4)):
        c = f.at(s, -deep)
        m.box('plaster_worn__a59c90', c, f.d, .75, .42, eave + .6, top + .75)
        m.box('stone_plinth__8f887e', c, f.d, .83, .5, top + .75, top + .88)
