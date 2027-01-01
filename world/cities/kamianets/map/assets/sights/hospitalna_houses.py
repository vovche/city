"""Three places on Hospitalna and Hohol streets.

'hospitalna-houses': Hospitalna 7, by local tradition the house of the Turkish governor. Photograph governor/04 (2016)
shows the street side: a gabled wing with a balcony and a flagstone base, a stone buttress, a lower part under wavy sheet
on a rendered base; 03 the wall round the corner: the same base, brown window, yellow gas pipe, a bronze plaque (left blank).
Heights come from a camera fitted to 04 on the mapped outline (errors under 8 px): over the edge of the stone base sills
1.0, eaves 3.55, ridge 6.15, balcony 2.75, lower eaves 2.6 m, the grass 2.8 to 3.0 m under it. The terrain model falls a
metre more at the south end: a pad of site.json raises the bank under the wall.
guess: the yard sides, the other windows of the north wall, the fourth window behind the elder, the shape of the lower roof.
'hospitalna-6': see hospitalna_six.py. 'governor-fence': see governor_fence.py.
Outlines © OpenStreetMap contributors, ODbL.
"""
from governor_fence import fence
from hospitalna_houses_parts import IRON, apron, guard, patch, rising, wavy, window
from hospitalna_six import WAY as SIX_WAY, house as six
from sight_kit import Frame, Hole, Sight, bush, leaves, sprout

WAY = 274565318
N, E1, E2 = (-162.87, 472.9), (-152.55, 466.68), (-149.01, 472.46)
J, S2, S1 = (-152.48, 474.56), (-147.03, 483.47), (-153.88, 487.6)
P = 48.0                                           # upper edge of the stone base
WING = 6.78                                        # width of the gabled wing on the street
EAVE, APEX, LOW_EAVE, LOW_RIDGE = P + 3.55, P + 6.15, P + 2.6, P + 4.7
WALL, BLUE, BARE = 'plaster_worn__dcdee2', 'plaster_worn__d3d9e5', 'plaster_worn__c5bcab'
FLAGS, RENDER, STONE = 'limestone_slab__a9a48c', 'plaster_worn__8f8272', 'limestone_slab__9a8f7d'
SHEET, GREEN, OLD = 'plain__7b766e', 'wood_planks__35705f', 'stone_rubble__7c6b58'
WHITE, BROWN, RUST = 'metal_painted__e6e6e2', 'wood_planks__3f2c25', 'metal_painted__5b4438'
PITCH = (APEX - EAVE) / (WING / 2)


def house(m, grade):
    west, north = Frame(N, S1), Frame(E1, N)
    t = lambda metres: metres - west.length / 2    # metres from the north corner
    base = min(grade(*p) for p in (N, S1, S2, J, E1, E2)) - 1.0
    street_wing(m, west, t, base)
    balcony(m, west, t)
    street_low(m, west, t, base)
    buttress(m, west, t, base)
    north_side(m, north, base)
    yard_sides(m, grade, base)
    wing_roof(m, west, t)
    low_roof(m, west, t)
    ring = (N, S1, S2, J, E2, E1)
    guard(m, zip(ring, ring[1:] + ring[:1]), base, LOW_EAVE)
    aprons(m, grade, west, north, t, base)
    plants(m, grade, west, t)


def aprons(m, grade, west, north, t, base):
    """Solids over the sloping base and the buttress, out to their foot on the grass."""
    foot = lambda f, s, o: P - grade(*f.at(s, o))
    lean = .17 * foot(west, t(3.4), .5)
    apron(m, west, t(0) - .17 * foot(west, t(0), 0), t(6.92), lean, base, P - .4)
    apron(m, west, t(WING), t(west.length), .05 + .25 * foot(west, t(15), .2) / (P - base), base, P - .4)
    apron(m, west, t(6.76), t(8.72), .43 * foot(west, t(7.8), 1.2) + .04, base, P - 1)
    apron(m, north, -north.length / 2, north.length / 2, .17 * foot(north, north.length / 2, .3), base, P - .4)


def gable(x):
    """Height of the wing's walls `x` metres from its corner."""
    return EAVE + PITCH * min(x, WING - x)


def street_wing(m, f, t, base):
    """The gable: two windows, two tall leaves to the balcony, flagstones on the battered base."""
    pair = [window(m, f, t(c), P + .96, w, 1.22, BROWN, .22, .62) for c, w in ((2.25, .8), (3.55, .84))]
    f.wall(m, WALL, t(0), t(WING), P, P + 2.7, 0, [Hole(h.s - t(WING / 2), h.y, h.w, h.h, back=h.back,
                                                        deep=h.deep) for h in pair])
    a, b, top = 2.3, 4.45, P + 4.75
    doors = [window(m, f, t(c), P + 2.8, .74, 1.75, WHITE, .16, .3) for c in (2.86, 3.86)]
    f.wall(m, WALL, t(a), t(b), P + 2.7, top, 0,
           [Hole(h.s - t((a + b) / 2), h.y, h.w, h.h, back=h.back, deep=h.deep) for h in doors])
    f.shape(m, WALL, [(t(0), P + 2.7), (t(a), P + 2.7), (t(a), gable(a)), (t(0), gable(0))], 0)
    f.shape(m, WALL, [(t(b), P + 2.7), (t(WING), P + 2.7), (t(WING), gable(WING)), (t(b), gable(b))], 0)
    f.shape(m, WALL, [(t(a), top), (t(b), top), (t(b), gable(b)), (t(WING / 2), APEX), (t(a), gable(a))], 0)
    for k, (x, y, w, h) in enumerate(((5.3, 1.7, 2.3, 2.1), (1.0, 1.5, 1.2, 2.3), (4.9, .5, 2.6, .8), (2.3, .45, 2.4, .7))):
        patch(m, f, BLUE, t(x), P + y, w, h, k + 3, .008 + .003 * k)
    battered(m, f, t(0), t(WING), base, 'left')


def battered(m, f, s0, s1, base, open_end):
    """The leaning base of flagstones; round the north corner it leans both ways."""
    out, lean = .17 * (P - base), .03
    grow = (-1, 0) if open_end == 'left' else (0, 1)
    m.panel(FLAGS, f.at(s0 + grow[0] * out, out), f.at(s1 + grow[1] * out, out), base, P, u0=s0,
            a1=f.at(s0 + grow[0] * lean, lean), b1=f.at(s1 + grow[1] * lean, lean))
    m.face(FLAGS, [f.p(s0 + grow[0] * lean, P, lean), f.p(s1 + grow[1] * lean, P, lean), f.p(s1, P, 0), f.p(s0, P, 0)], (0, 1, 0))
    s, sign = (s1, 1) if open_end == 'left' else (s0, -1)
    m.face(FLAGS, [f.p(s, base, 0), f.p(s, base, out), f.p(s, P, lean), f.p(s, P, 0)], (f.d[0] * sign, 0, f.d[1] * sign))


def balcony(m, f, t):
    """A slab on two steel joists with a railing of bent bars."""
    y, a, b, deep = P + 2.64, t(2.05), t(4.65), 1.0
    f.block(m, 'plaster_worn__a9a9a6', a, b, y, y + .09, .02, deep)
    for s in (a + .3, b - .3):
        f.block(m, IRON, s - .05, s + .05, y - .13, y - .01, .01, deep + .04)
    f.block(m, IRON, a, b, y - .1, y - .005, deep - .08, deep + .015)
    top = y + 1.05
    rails = [((a, .03), (a, deep)), ((a, deep), (b, deep)), ((b, deep), (b, .03))]
    for (s0, o0), (s1, o1) in rails:
        for h, wide in ((top, .05), (y + .2, .03)):
            m.beam(RUST, f.p(s0, h, o0), f.p(s1, h, o1), wide)
        long = abs(s1 - s0) + abs(o1 - o0)
        if not m.full:
            m.face(RUST, [f.p(s0, y + .3, o0), f.p(s1, y + .3, o1), f.p(s1, y + .45, o1), f.p(s0, y + .45, o0)], f.out)
            continue
        count = round(long / .13)
        for k in range(count + 1):
            place = lambda bend, k=k: (min(max(k / count + bend / long, 0), 1))
            at = lambda h, bend: f.p(s0 + (s1 - s0) * place(bend), h, o0 + (o1 - o0) * place(bend))
            marks = [(y + .06, 0), (y + .3, .045), (y + .52, -.045), (y + .74, .045), (top, 0)]
            for (h0, b0), (h1, b1) in zip(marks, marks[1:]):
                m.beam(RUST, at(h0, b0), at(h1, b1), .017)


def street_low(m, f, t, base):
    """The lower part: windows close under the eaves, a shallow panel between them, grey render below."""
    holes = [window(m, f, t(c), P + 1.12, w, 1.05, WHITE, .22) for c, w in ((7.45, .82), (9.58, .92), (13.15, 1.02), (15.9, .95))]
    holes.append(Hole(t(11.35), P + .95, 1.7, 1.25, back='plaster_worn__cfd1d2', deep=.035))
    rising(m, WALL, f, t(WING), t(f.length), P - .3, lambda s: LOW_EAVE, holes)
    end = t(f.length) + .04
    m.panel(RENDER, f.at(t(WING), .3), f.at(end, .3), base, P, a1=f.at(t(WING), .05), b1=f.at(end, .05))
    m.face(RENDER, [f.p(end, y, o) for y, o in ((base, 0), (base, .3), (P, .05), (P, 0))],
           (f.d[0], 0, f.d[1]))
    edge = [(6.8, .02), (8.6, .05), (9.0, .3), (9.8, .36), (10.6, .22), (11.4, .42), (12.3, .3), (13.2, .55), (14.1, .5),
            (15.0, .72), (15.8, .5), (16.6, .62), (17.2, .4)]
    f.shape(m, RENDER, [(t(6.8), P), (t(17.2), P)] + [(t(x), P + h) for x, h in reversed(edge)], .05, .06)
    for k, (x, y, w, h, mat) in enumerate(((8.4, .75, 1.1, .9, BARE), (8.35, 2.0, .6, .7, BARE), (10.4, .75, 1.0, .5,
                                                                                                  'plaster_worn__e6e6e4'),
                                           (11.2, 1.75, 1.0, .5, 'plaster_worn__a6a8a8'), (14.5, 1.4, .8, 1.0,
                                                                                           'plaster_worn__c6c2b8'))):
        patch(m, f, mat, t(x), P + y, w, h, k + 11, .01 if k != 3 else -.004)
    patch(m, f, 'plaster_worn__988b7a', t(10.6), P - 1.6, 2.0, 1.7, 31, .28)
    if m.full:
        f.block(m, IRON, t(9.2), t(9.38), P + .72, P + .9, -.02, .03)


def buttress(m, f, t, base):
    """Split stone against the joint of the two parts, 1.2 m deep at the grass."""
    a, b, lean = t(6.76), t(8.72), .43
    y1, out = P + .05, .43 * (P + .05 - base)
    m.panel(STONE, f.at(a, out), f.at(b, out), base, y1, a1=f.at(a, .06), b1=f.at(b, .06))
    for s, sign in ((a, -1), (b, 1)):
        m.face(STONE, [f.p(s, base, 0), f.p(s, base, out), f.p(s, y1, .06), f.p(s, y1, 0)], (f.d[0] * sign, 0, f.d[1] * sign))
    m.face(STONE, [f.p(a, y1, .06), f.p(b, y1, .06), f.p(b, y1, 0), f.p(a, y1, 0)], (0, 1, 0))
    for k in range(26 if m.full else 0):           # stones that stand proud of the slope
        y = P - .15 - .118 * k
        s = a + .16 + (b - a - .32) * (k * .618 % 1)
        o = lean * (y1 - y)
        f.block(m, ('limestone_slab__a59a86', 'limestone_slab__8a806f')[k % 2], s - .15, s + .15, y - .05, y + .05, o - .1,
                o + .045)


def north_side(m, f, base):
    """Photo 03: the window nearest to the corner, the gas pipe under it, the plaque; the rest is a guess."""
    h = f.length / 2
    holes = [window(m, f, h - c, P + 1.0, 1.15, 1.35, BROWN, .16) for c in (3.3, 6.0, 8.7)]
    f.wall(m, WALL, -h, h, P, EAVE, 0, holes)
    battered(m, f, -h, h, base, 'right')
    for k, (s, y, w, d) in enumerate(((h - 1.2, .7, 1.9, 1.2), (h - 4.6, .55, 2.6, .9), (h - 8.2, .6, 3.0, 1.0))):
        patch(m, f, BLUE, s, P + y, w, d, k + 41, .008)
    if not m.full:
        return
    pipe = 'metal_painted__c59a2c'
    points = [(-h + .4, P + .9), (h - .28, P + .9), (h - .12, P + 1.0), (h - .12, P + 3.2)]
    for (s0, y0), (s1, y1) in zip(points, points[1:]):
        m.beam(pipe, f.p(s0, y0, .07), f.p(s1, y1, .07), .035)
    f.block(m, 'metal_painted__34332f', h - .92, h - .48, P + .22, P + .82, -.01, .035)
    f.block(m, 'metal_painted__25241f', h - .87, h - .53, P + .27, P + .77, 0, .045)


def yard_sides(m, grade, base):
    """guess: plain white walls, a door with a step on the east end of the wing."""
    south = Frame(Frame(N, S1).at(WING - 17.23 / 2), E2)
    h = south.length / 2
    south.wall(m, OLD, -h, 0, P, EAVE)
    south.wall(m, WALL, 0, h, base, EAVE, 0)
    east, back, end = Frame(E2, E1), Frame(S2, J), Frame(S1, S2)
    h = east.length / 2
    door = Hole(.9, P + .05, .95, 2.05, back='wood_planks__4a3a30', deep=.18)
    east.wall(m, WALL, -h, h, base, EAVE, 0, [door, window(m, east, -1.6, P + .95, 1.0, 1.25, BROWN)])
    east.shape(m, WALL, [(-h, EAVE), (h, EAVE), (0, APEX)], 0)
    y = grade(*east.at(.9, .5))
    east.block(m, 'stone_plinth__9c9688', .2, 1.6, y - .5, P + .03, -.02, .75)
    h = back.length / 2
    back.wall(m, WALL, -h, h, base, LOW_EAVE, 0, [window(m, back, s, P + .95, .95, 1.15, WHITE) for s in (-3.4, -.6, 2.4)])
    back.wall(m, RENDER, -h - .04, h, base, P + .1, .04)
    h = end.length / 2
    end.wall(m, WALL, -h, h, base, LOW_EAVE, 0, [window(m, end, s, P + .95, .95, 1.15, WHITE) for s in (-1.7, 1.7)])
    end.wall(m, RENDER, -h, h + .04, base, P + .2, .04)
    end.shape(m, WALL, [(-h, LOW_EAVE), (h, LOW_EAVE), (0, LOW_RIDGE)], 0)


def wing_roof(m, f, t):
    """The ridge runs in from the street; green verge boards and boarding under the eaves (04)."""
    a, b = f.at(t(0)), f.at(t(WING))
    far = lambda p: (p[0] - f.n[0] * 12.05, p[1] - f.n[1] * 12.05)
    sides = Frame(far(a), a), Frame(b, far(b))
    for g, over in zip(sides, (.5, .34)):
        h = g.length / 2 + .36
        wavy(m, SHEET, g, -h, h, (over, EAVE + .13 - PITCH * over), (-WING / 2, APEX + .13), under=GREEN)
        for s in (-h, h):
            m.beam(GREEN, g.p(s, EAVE + .06 - PITCH * (over + .02), over + .02), g.p(s, APEX + .06, -WING / 2), .05, .2)
    m.beam(SHEET, f.p(t(WING / 2), APEX + .17, .38), f.p(t(WING / 2), APEX + .17, -12.43), .3, .07)


def low_roof(m, f, t):
    """Wavy sheet over the lower part; its eaves run 0.8 m past the joint, over the wing (04)."""
    end, back = t(f.length) + .3, Frame(S2, J)
    rise = (LOW_RIDGE - LOW_EAVE) / 4.0
    inner = lambda s: .5 if s > t(6.0) else -.25
    wavy(m, SHEET, f, t(5.25), end, (.5, LOW_EAVE + .13 - rise * .5), (-4.0, LOW_RIDGE + .13), start=inner)
    h = back.length / 2
    wavy(m, SHEET, back, -h - .3, h + 1.5, (.45, LOW_EAVE + .13 - rise * .45), (-4.0, LOW_RIDGE + .13),
         start=lambda s: .45)
    m.beam(SHEET, f.p(t(5.25), LOW_RIDGE + .17, -4), f.p(end, LOW_RIDGE + .17, -4), .3, .07)
    for k in range(9 if m.full else 0):            # rafters under the street eaves
        s = t(6.4 + 1.3 * k)
        m.beam('wood_raw__4a3d33', f.p(s, LOW_EAVE - .02, -.05), f.p(s, LOW_EAVE - .02 - rise * .42, .42), .08, .1)
    for s in (end - .02,):
        for o in (.5, -8.45):
            m.beam('wood_raw__4a3d33', f.p(s, LOW_EAVE + .04 - rise * .5, o), f.p(s, LOW_RIDGE + .04, -4), .04, .16)


def plants(m, grade, f, t):
    """The elder at the south end, weeds in the grass under the wall (04)."""
    for x, o, high in ((15.4, 1.7, 3.6), (17.2, 1.9, 4.0), (14.0, 1.6, 2.0)):
        bush(m, f.at(t(x), o), high)
    for k in range(12):
        c = f.at(t(.6 + 1.05 * k), (1.15 if not 6 < .6 + 1.05 * k < 9.4 else 1.75) + .3 * (k % 3))
        if k % 4 == 1:
            leaves(m, c, grade(*c) - .06, .3, .42, 'plain__5d7f3a')
        elif m.full:
            sprout(m, ('plain__5f7f45', 'plain__6d8a4c')[k % 2], c, grade(*c) - .03, .3, .4, 6, k)


SIGHTS = {
    'hospitalna-houses': Sight('Будинок турецького намісника', WAY, house, replaces=(WAY,), reach=40),
    'hospitalna-6': Sight('Будинок на Госпітальній, 6', SIX_WAY, six, replaces=(SIX_WAY,), reach=40),
    'governor-fence': Sight('Огорожа будинку губернатора', 674133296, fence, reach=20),
}
