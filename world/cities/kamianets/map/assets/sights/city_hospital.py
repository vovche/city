"""The old city hospital on Ivana Mazepy street 31, OpenStreetMap way 348288096. State of 2014-2016.

Cameras were fitted to photographs a-push-31/00, 03 and a-ohi-20a/03 on the mapped corners, all openings together,
within a few pixels: the yard with the wing. 03 (2016) looks from the north-east at the two ends of the wing with
their dressed corners, the lobby in the notch between them, the white stairs, the eastern side with ten windows a
floor (three of the upper ones square-headed) and an annex. 00 and a-ohi-20a/03 (2015) look from the western yard
into the cut corner between body and wing with its triple windows. a-push-31/01 (2014) is the street front: facing
brick and the middle that comes out in three faces; the map does not have it, nor the cut corners.
The top of the foot lies at 94.7 m, sills 1.06 and 4.86 m, eaves 9.15 m over it, on all sides the same.
guess: both short ends of the body, the western side of the wing beyond its first windows, the front away from the
middle (the rhythm goes on), length of the annexes, the hidden side of the roofs, chimneys. The blue plate at the door
is left out.
Outlines © OpenStreetMap contributors, ODbL.
"""
import math

from city_hospital_front import bay, fence, wall
from city_hospital_parts import BROWN, LEVEL, PVC, Side, quoins, ring_sides, triple
from city_hospital_yard import (CORNICE, GREY_TRIM, LOW_CORNICE, LOW_TOP, SLATE, STONE, TOP, WORN, annex, corner,
                                end_wall, lobby, notch, rows, stairs)
from old_roofs import Roof
from sight_kit import UP, Sight, keep_clear, leaves, shade, walls

WAY = 348288096
TIN, DARK_TIN = 'roof_tin__82505a', 'roof_tin__5c5a5c'
BLIND = 'plaster_worn__a39c90'
BAY = (3.22, 2.65, 7.14)                                    # along the front, out of it, the middle face
CUT_WING, CUT_BODY = 3.94, 3.53                             # the legs of the cut corners
OVER = .5
FOOT = -5.7


def toward(p, q, metres):
    long = math.dist(p, q)
    return p[0] + (q[0] - p[0]) * metres / long, p[1] + (q[1] - p[1]) * metres / long


def outline():
    """The mapped corners by name and the whole ring with the bay and the cut corners."""
    near = lambda x, z: min(walls(WAY), key=lambda p: math.dist(p, (x, z)))
    sw, se, ne, nw = near(733, -861), near(845, -871), near(843, -893), near(731, -883)
    e, w = near(798, -888), near(776, -887)
    ends = [near(793, -934.5), near(786, -933.8), near(786.4, -928.5), near(780.5, -928),
            near(780, -933.6), near(772, -933)]
    f = Side(sw, se)
    a = (f.length - 2 * BAY[0] - BAY[2]) / 2
    front = [f.at(a), f.at(a + BAY[0], BAY[1]), f.at(a + BAY[0] + BAY[2], BAY[1]), f.at(f.length - a)]
    ring = [sw, *front, se, ne, toward(e, ne, CUT_BODY), toward(e, ends[0], CUT_WING), *ends,
            toward(w, ends[-1], CUT_WING), toward(w, nw, CUT_BODY), nw]
    return ring, e, w


def eaves(m, f, mat, y, lip, **ends):
    """The soffit from the cornice and the edge of the roof."""
    f.run(m, [(lip, y, shade(mat, .6)), (OVER, y + .01, shade(mat, .85)), (OVER, y + .1, mat)], **ends)


def slopes(m, mat, ring, pitch, y, gables=()):
    """A low hipped roof whose edge lies at the height y."""
    roof = Roof(ring, [(0, OVER * pitch), (40, (40 + OVER) * pitch)], OVER, gables)
    for _, points in roof.faces():
        m.face(mat, [(x, LEVEL + y + up, z) for x, up, z in points], UP)


def main_roof(m, ring, sides):
    """The hipped roof of the body. The yard walls do not lie in one line: the northern slope starts at each of them."""
    out = lambda k, right=False: sides[k].at(*((sides[k].length + sides[k].kb * OVER) if right else -sides[k].ka * OVER,
                                               OVER))
    pitch = .2
    whole = Roof(ring, [(0, OVER * pitch), (40, (40 + OVER) * pitch)], OVER)
    peak = max(y for _, points in whole.faces() for _, y, _ in points)
    ridge = {(round(x, 2), round(z, 2)) for _, points in whole.faces() for x, y, z in points if y > peak - .3}
    west, east = min(ridge), max(ridge)
    low, high = LEVEL + TOP + .1, LEVEL + TOP + .1 + peak
    at = lambda p, y: (p[0], y, p[1])
    sw, se, ne, nw = out(0), out(4, True), out(5, True), out(17)
    a, b = out(6, True), out(16)                            # the yard walls at the cut corners
    for eave, top in (((sw, se), (east, west)), ((se, ne), (east,)), ((ne, a), (east,)), ((a, b), (west, east)),
                      ((b, nw), (west,)), ((nw, sw), (west,))):
        m.face(TIN, [at(p, low) for p in eave] + [at(p, high) for p in top], UP)


def roofs(m, ring, sides, e, w):
    """Violet-red sheets over the body, darker ones over the wing, corrugated ones over its two low ends."""
    sw, a, b, c, d, se, ne = ring[:7]
    nw = ring[-1]
    line = Side(ring[11], ring[12])                          # the back of the notch, carried on through the wing
    beyond = lambda p: (p[0] - line.a[0]) * line.n[0] + (p[1] - line.a[1]) * line.n[1]
    reach = lambda f: next(s / 50 for s in range(0, 4000) if beyond(f.at(s / 50)) >= 0)
    wing_e, wing_w = sides[8], sides[14]
    top_e = wing_e.at(reach(wing_e))
    k = wing_w.length - reach(Side(wing_w.b, wing_w.a))
    top_w = wing_w.at(k)
    upper = Side(top_e, top_w, 1, 1)
    east, west = Side(wing_e.a, top_e, wing_e.ka, 1), Side(top_w, wing_w.b, 1, wing_w.kb)
    upper.panel(m, WORN, 7.4, 7.5)
    for f in (east, west, upper):
        f.run(m, CORNICE)
        eaves(m, f, DARK_TIN, TOP, .3)
        railing(m, f)
    for f in (sides[5], sides[6], sides[7], sides[15], sides[16], sides[17]):
        eaves(m, f, TIN, TOP, .3)
    for f in sides[:5]:
        eaves(m, f, TIN, TOP, .2)
    main_roof(m, [sw, se, ne, nw], sides)
    deep = 11
    back = [(p[0] - (q[0] - p[0]) / math.dist(p, q) * deep, p[1] - (q[1] - p[1]) / math.dist(p, q) * deep)
            for p, q in ((w, top_w), (e, top_e))]
    ring_ = [top_e, top_w, *back]
    slopes(m, DARK_TIN, ring_, .12, TOP + .1, gable_of(ring_, *back))
    f = Side(sw, se)
    inner = [f.at(f.length / 2 + k * (BAY[0] + BAY[2] / 2), -4.5) for k in (1, -1)]
    ring_ = [a, b, c, d, *inner]
    hidden = gable_of(ring_, d, inner[0]) | gable_of(ring_, *inner) | gable_of(ring_, inner[1], a)
    slopes(m, TIN, ring_, .12, TOP + .1, hidden)
    for f, inner, mat in ((sides[7], e, TIN), (sides[15], w, TIN)):
        points = f.at(-f.ka * OVER, OVER), f.at(f.length + f.kb * OVER, OVER), inner
        m.face(mat, [(x, LEVEL + TOP + .1, z) for x, z in points], UP)
    for ring_, gable in (([ring[9], ring[10], ring[11], top_e], (ring[11], top_e)),
                         ([ring[13], ring[14], top_w, ring[12]], (top_w, ring[12]))):
        slopes(m, SLATE, ring_, .15, LOW_TOP + .1, gable_of(ring_, *gable))
    for f, ends in ((wing_e, {'s0': reach(wing_e)}), (sides[9], {}), (sides[10], {'s1': sides[10].length}),
                    (sides[12], {'s0': 0}), (sides[13], {}), (wing_w, {'s1': k})):
        eaves(m, f, SLATE, LOW_TOP, .42, **ends)
    wing_e.run(m, LOW_CORNICE, s0=reach(wing_e))
    wing_w.run(m, LOW_CORNICE, s1=k)
    chimneys(m, Side(ne, nw))


def gable_of(ring, a, b):
    """The number Roof will give to the wall between two corners, as a set."""
    turned = Roof(ring, [(0, 0), (1, 1)]).ring
    return {i for i, p in enumerate(turned) if {p, turned[(i + 1) % len(turned)]} == {a, b}}


def railing(m, f):
    """The light rail along the edge of the wing's roof."""
    if not m.full:
        return
    mat, count = 'metal_painted__77787a', round(f.length / 4)
    at = lambda t, y: f.p(.1 + (f.length - .2) * t, TOP + .15 + y, .1)
    for k in range(count + 1):
        m.beam(mat, at(k / count, -.05), at(k / count, .6), .035)
    for y in (.32, .6):
        m.beam(mat, at(0, y), at(1, y), .03)


def chimneys(m, f):
    for s, o in ((14, -7), (38, -8), (52, 12), (80, -8), (100, -7)):
        c = f.at(s, o)
        m.box('plaster_worn__b9b4aa', c, f.d, .45, .3, LEVEL + TOP + .8, LEVEL + TOP + 2.7)
        m.box('stone_plinth__8f8b82', c, f.d, .53, .38, LEVEL + TOP + 2.7, LEVEL + TOP + 2.82, bottom=True)


def ends(m, sides, grade):
    """The short ends of the body: a guess after the yard. A neighbour stands close to the eastern one."""
    for f, axes in ((sides[5], (2.6, 5.9, 9.2)), (sides[17], (2.5, 5.8, 9.1, 12.4, 15.7, 19.2))):
        rows(m, f, grade, FOOT, axes, axes, axes, (BROWN, PVC), plain=True)
        f.run(m, CORNICE)
        for right in (False, True):
            quoins(m, f, right, STONE, 7.44, .04)


def yard_walls(m, sides, grade):
    """The long yard walls; window places are counted from the inner corner of the map."""
    axes = [6.6, 10.0, 13.45, 16.9, 20.05, 23.2, 26.3, 29.5, 32.8, 36.1, 39.4, 42.7]
    wing_e, wing_w = sides[8], sides[14]
    f = sides[6]
    place = [f.length + CUT_BODY - .3 - s for s in axes[:-1]]
    rows(m, f, grade, FOOT, place, place, place, (PVC, PVC, BROWN), plain=True)
    f.run(m, CORNICE)
    quoins(m, f, False, STONE, 7.44, .04)
    f = sides[16]
    place = [s - CUT_BODY for s in axes]
    rows(m, f, grade, FOOT, place, place, [s for s in place if not 18 < s < 21], (PVC, BROWN, BROWN),
         red=24.75 - CUT_BODY, cut=(.2, f.length - .2))
    f.run(m, CORNICE)
    quoins(m, f, True, STONE, 7.44, .04)
    annex(m, f, FOOT, 22.3 - CUT_BODY, 24.1 - CUT_BODY, None, True)
    at = [s - CUT_WING for s in (6.6, 10.5, 14.2, 17.9, 21.5, 25.2, 28.7, 32.2, 35.6, 39.05)]
    three = [triple(m, wing_e, 43.03 - CUT_WING, y, GREY_TRIM, BLIND) for y in (4.85, 1.05)]
    rows(m, wing_e, grade, FOOT, at, at, [s for s in at if not 22.9 < s < 27.6], (BROWN, BROWN, PVC), three,
         red=0, wide=(1, 4, 5))
    quoins(m, wing_e, True, STONE, 7.44, .04)
    annex(m, wing_e, FOOT, 27.4 - CUT_WING, 31 - CUT_WING, 'right', False, 2.2)
    low = [6.63 + 3.37 * k for k in range(10)]
    place = lambda row: [wing_w.length + CUT_WING - s for s in row]
    three = [triple(m, wing_w, wing_w.length + CUT_WING - 42.6, y, GREY_TRIM, BLIND) for y in (4.85, 1.05)]
    rows(m, wing_w, grade, FOOT, place([4.8, *low]), place(low), place(low), (BROWN,), three,
         cut=(wing_w.length - 24, wing_w.length - .2), plain=True)
    quoins(m, wing_w, False, STONE, 7.44, .04)


def garden(m, sides, grade):
    """The bed with a white kerb in the western yard, open ground where the photographs were taken."""
    f = sides[16]
    if m.full:
        for k in range(9):
            c = f.at(15 + 1.15 * k, 9.4 + .5 * (k % 2))
            leaves(m, c, grade(*c) - .05, .55, .5 + .12 * (k % 3), ('plain__4c6b34', 'plain__5d7a3c')[k % 2])
        for k in range(10):
            a, b = f.at(14.2 + 1.1 * k, 8.5), f.at(15.3 + 1.1 * k, 8.5)
            m.beam('stone_plinth__c9c8c2', (a[0], grade(*a) + .05, a[1]), (b[0], grade(*b) + .05, b[1]), .14, .24)
    clear = lambda f, *pts: keep_clear(m, grade, [f.at(*p) for p in pts])
    clear(f, (0, .3), (34, .3), (34, 8.4), (0, 8.4))
    clear(sides[8], (0, .3), (42, .3), (42, 9), (0, 9))
    clear(sides[9], (-9, 1), (22, 1), (18, 26), (-9, 26))
    front = sides[0]
    clear(front, (front.length - 16, .4), (front.length, .4), (front.length + 13.5, 3.2), (front.length + 14, 17),
          (front.length - 16, 17))


def build(m, grade):
    ring, e, w = outline()
    sides = ring_sides(ring)
    wall(m, sides[0], FOOT, True)
    bay(m, sides[1:4], FOOT)
    wall(m, sides[4], FOOT, False)
    ends(m, sides, grade)
    yard_walls(m, sides, grade)
    corner(m, sides[7], FOOT, False)
    corner(m, sides[15], FOOT, True)
    end_wall(m, sides[9], FOOT)
    end_wall(m, sides[13], FOOT, stairs(m, sides[13], grade))
    notch(m, sides[11], sides[10], sides[12], FOOT)
    lobby(m, sides[11], sides[9], FOOT)
    roofs(m, ring, sides, e, w)
    fence(m, sides[0], grade, sides[0].length - 14, 7)
    for f in sides:
        f.solid(m, 0, f.length, FOOT, TOP)
    garden(m, sides, grade)


SIGHTS = {'city-hospital': Sight('Міська лікарня на вулиці Івана Мазепи, 31', WAY, build, replaces=(WAY,), reach=40)}
