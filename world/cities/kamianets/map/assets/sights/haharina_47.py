"""The yellow public building at Haharina street 47 (now Stepana Bandery street), OpenStreetMap way 124506265.

Photographs c12-gag-47/00 (May 2017, from the north-west) and 01 (May 2016, from the south-west) were fitted together
with a camera each on the mapped 22.7 m of the middle: about 100 points come out within some 5 pixels, a man at the door
is 1.7 m tall, the setback of the wings is 3.3 to 3.9 m (3.3 mapped), the northern wall ends 25 m behind the front (26.3
mapped). State of 2017. A middle of two high storeys, five axes: the outer ones between white strips with cut joints,
round-arched windows above, a door 3 m wide under a balcony on iron brackets, string at 9.5 m, a plain band, cornice at
10.4 to 11 m. Two wings, two axes each, eaves at 9 m, white corner strips, square windows in white frames; the lower
ones brown, behind bars in the southern wing (01). The northern wall is blank but for one axis 14.2 m behind the front:
two wide windows, the upper one under a flat bow (00). The string under the upper windows is ochre like the wall, white
only on the corner strips. Zinc pipes, whitewashed piers, a green gate and wicket at the northern end (00).
The photographs differ from the map in two things, the photographs were followed: both wings are 7.3 m wide in the two
photographs (the northern one is mapped 9.5 m wide), and the southern wing is not mapped at all.
guess: how deep the southern wing is and its southern wall (a mirror of the northern one), the back, the rear wing (as
mapped, two storeys), all roofs but their edges, the last pier of the southern fence.
Inscriptions: haharina_47_letters and haharina_47_boards. Left out: wires, the street tree before the southern half, the
litter bin.
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from haharina_47_boards import boards
from haharina_47_front import LONG, front
from haharina_47_parts import (BELT, BROWN, CROWN, EAVES, FOOT, OCHRE, PLINTH, SILLS, SLATE, STRING, TIN, WHITE,
                               Wall, bowed, drain, window)
from haharina_47_yard import yard
from sight_kit import DOWN, UP, Sight, walls

WAY = 124506265
ZERO = 78.67                                                # the pavement at the front
WING, BACK, DEEP = 7.3, 3.33, 26.35                         # width of a wing, its setback, depth of the house
REAR = (6.1, 16.05, 42.75)                                  # the rear wing: from, to, how far behind the front it ends
AXES = (1.5 + .885, 5.76)                                   # windows of a wing from its outer corner
WING_PIPE = ((.6, 8.9), (.6, 8.72), (.2, 8.1), (.2, 5.0), (.43, 4.78), (.43, 4.12), (.2, 3.75), (.2, .3), (.36, .14))


class Plan:
    """Points by metres south of the northern corner of the middle and metres behind its front."""

    def __init__(self):
        near = lambda q: min(walls(WAY), key=lambda p: math.dist(p, q))
        self.a, b = near((1126.07, -369.15)), near((1125.72, -346.44))
        long = math.dist(self.a, b)
        self.d = tuple((b[k] - self.a[k]) / long for k in (0, 1))

    def __call__(self, u, v):
        (x, z), (c, s) = self.a, self.d
        return x + c * u + s * v, z + s * u - c * v

    def wall(self, a, b):
        return Wall(self(*a), self(*b), ZERO)


def plinth(m, f, s0, s1, ends):
    f.moulding(m, PLINTH, [(.06, FOOT), (.06, 1.06), (0, 1.1)], s0, s1, ends)


def belts(m, f, s0, s1, ends):
    """What runs round the whole house: plinth, the cornice between the storeys, the string under the windows."""
    plinth(m, f, s0, s1, ends)
    f.moulding(m, WHITE, BELT, s0, s1, ends)
    f.moulding(m, OCHRE, SILLS, s0, s1, ends)


def middle(m, plan):
    """The high middle: its front and, over the wings, its two sides and the back."""
    front(m, plan.wall((0, 0), (LONG, 0)))
    north, south = plan.wall((0, DEEP), (0, 0)), plan.wall((LONG, 0), (LONG, DEEP))
    back = plan.wall((LONG, DEEP), (0, DEEP))
    boards(m, south)
    for f, s0, s1, ends in ((north, DEEP - BACK, DEEP, (-1, 1)), (south, 0, BACK, (1, -1))):
        f.panel(m, OCHRE, 0, DEEP, FOOT, 10.42)
        belts(m, f, s0, s1, ends)
    axes = (3.3, LONG - 3.05)
    holes = [window(m, back, s, 1.2, y0, y1, trim=.18) for s in axes for y0, y1 in ((1.3, 3.6), (5.4, 7.9))]
    back.panel(m, OCHRE, 0, LONG, FOOT, 10.42, holes, edge=WHITE)
    for s0, s1 in ((0, LONG - REAR[1]), (LONG - REAR[0], LONG)):
        belts(m, back, s0, s1, (0, 0))
    for f in (north, south, back):
        f.moulding(m, WHITE, STRING, 0, f.length, (1, 1))
        f.moulding(m, WHITE, CROWN, 0, f.length, (1, 1))


def wing(m, plan, north):
    """One of the two wings: front, side and back."""
    if north:
        f, side = plan.wall((-WING, BACK), (0, BACK)), plan.wall((-WING, DEEP), (-WING, BACK))
        back = plan.wall((0, DEEP), (-WING, DEEP))
    else:
        f, side = plan.wall((LONG, BACK), (LONG + WING, BACK)), plan.wall((LONG + WING, BACK), (LONG + WING, DEEP))
        back = plan.wall((LONG + WING, DEEP), (LONG, DEEP))
    at = (lambda s: s) if north else (lambda s: WING - s)
    holes = []
    for s in AXES:
        holes += [window(m, f, at(s), 1.18, 1.22, 3.66, BROWN, top=.33, grille=not north,
                         panes=(.14, .5, .88) if north else ()),
                  window(m, f, at(s), 1.18, 5.34, 7.84, top=.28)]
    f.panel(m, OCHRE, 0, WING, FOOT, 8.4, holes, edge=WHITE)
    a, b = sorted((at(0), at(.72)))
    for low, high in ((1.1, 4.17), (4.7, 5.13), (5.3, 8.39)):
        f.block(m, WHITE, a - .02 * north, b + .02 * (not north), low, high, -.03, .035)
    ends = (1, -1) if north else (-1, 1)
    plinth(m, f, 0, WING, ends)
    f.moulding(m, WHITE, BELT, 0, WING, ends)
    f.moulding(m, WHITE, SILLS, a, b, (north, not north))
    rest = (b, WING, (0, -1)) if north else (0, a, (-1, 0))
    f.moulding(m, OCHRE, SILLS, *rest)
    f.moulding(m, WHITE, EAVES, 0, WING, (ends[0] == 1, ends[1] == 1))
    drain(m, f, at(WING - .34), WING_PIPE)
    s = DEEP - 14.2 if north else 14.2 - BACK
    holes = [bowed(m, side, s, 2.85, 5.1, 7.13, .6), window(m, side, s, 2.6, 1.25, 3.55, top=.3, deep=.27)]
    side.panel(m, OCHRE, 0, side.length, FOOT, 8.4, holes, edge=WHITE)
    rows = ((1.3, 3.6), (5.4, 7.8))
    holes = [window(m, back, s, 1.18, *row, trim=.18) for s in (2.0, 5.3) for row in rows]
    back.panel(m, OCHRE, 0, WING, FOOT, 8.4, holes, edge=WHITE)
    for g, corners in ((side, (1, 1)), (back, (0, 1) if north else (1, 0))):
        plinth(m, g, 0, g.length, corners)
        strings(m, g, s if g is side else None, corners)
        g.moulding(m, WHITE, EAVES, 0, g.length, corners)


def strings(m, f, cut, ends):
    """The two strings of a side; the upper one, ochre, stops at the frame of its bowed window."""
    f.moulding(m, WHITE, BELT, 0, f.length, ends)
    spans = [(0, f.length, ends)] if cut is None else [
        (0, cut - 1.71, (ends[0], 0)), (cut + 1.71, f.length, (0, ends[1]))]
    for a, b, corners in spans:
        f.moulding(m, OCHRE, SILLS, a, b, corners)


def rear(m, plan):
    """The long wing in the yard, as mapped: two plain storeys. All of it is a guess."""
    u0, u1, v1 = REAR
    north, end = plan.wall((u0, v1), (u0, DEEP)), plan.wall((u1, v1), (u0, v1))
    south = plan.wall((u1, DEEP), (u1, v1))
    for f, axes in ((north, (2.2, 6.2, 10.2, 14.2)), (end, ()), (south, (2.2, 6.2, 10.2, 14.2))):
        holes = [window(m, f, s, 1.2, y0, y1, trim=.16) for s in axes for y0, y1 in ((1.2, 3.2), (4.9, 6.9))]
        f.panel(m, OCHRE, 0, f.length, FOOT, 7.8, holes, edge=WHITE)
        ends = (f is not south, f is not north)
        plinth(m, f, 0, f.length, ends)
        f.moulding(m, WHITE, [(0, 3.95), (.1, 4.0), (.1, 4.15), (0, 4.2)], 0, f.length, ends)
        f.moulding(m, WHITE, [(o * .8, y - .6) for o, y in EAVES], 0, f.length, ends)
    hip(m, plan, SLATE, (u0 - .5, DEEP - .1, u1 + .5, v1 + .5), 8.43, .3, wall='v0')


def hip(m, plan, mat, box, y, pitch, wall=None):
    """A roof with four slopes over (u0, v0, u1, v1), its flat underside and thin edge. `wall`: the side that ends at a
    wall: 'v0' cuts the ridge off there, 'u0' and 'u1' make a lean-to against it."""
    u0, v0, u1, v1 = box
    p = lambda u, v, h=0.0: (plan(u, v)[0], ZERO + y + h, plan(u, v)[1])
    ring = [p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1)]
    half = min(u1 - u0, v1 - v0) / 2
    if wall in ('u0', 'u1'):
        half = u1 - u0
        top = u0 if wall == 'u0' else u1
        a, b = p(top, v0 + half, half * pitch), p(top, v1 - half, half * pitch)
        n, e, s, w = ring if wall == 'u1' else (ring[1], ring[0], ring[3], ring[2])
        rows = [n, e, a], [w, n, a, b], [s, w, b]
    else:
        c = (u0 + u1) / 2
        a, b = p(c, v0 + (0 if wall else half), half * pitch), p(c, v1 - half, half * pitch)
        rows = [ring[0], a, b, ring[3]], [ring[1], a, b, ring[2]], [ring[2], ring[3], b], [ring[0], ring[1], a]
    for row in rows:
        m.face(mat, row, UP)
    m.face(mat, [(x, h - .07, z) for x, h, z in ring], DOWN)
    middle_x, middle_z = plan((u0 + u1) / 2, (v0 + v1) / 2)
    for q, r in zip(ring, ring[1:] + ring[:1]):
        out = ((q[0] + r[0]) / 2 - middle_x, 0, (q[2] + r[2]) / 2 - middle_z)
        m.face(mat, [q, r, (r[0], r[1] - .07, r[2]), (q[0], q[1] - .07, q[2])], out)


def solids(m, plan):
    """What nobody walks through."""
    u0, u1, v1 = REAR
    pts = ((0, 0), (LONG, 0), (LONG, BACK), (LONG + WING, BACK), (LONG + WING, DEEP), (u1, DEEP), (u1, v1),
           (u0, v1), (u0, DEEP), (-WING, DEEP), (-WING, BACK), (0, BACK))
    for a, b in zip(pts, pts[1:] + pts[:1]):
        f = Wall(plan(*a), plan(*b), ZERO)
        f.solid(m, 0, f.length, FOOT, 9)


def build(m, grade):
    plan = Plan()
    middle(m, plan)
    for north in (True, False):
        wing(m, plan, north)
    rear(m, plan)
    hip(m, plan, TIN, (-.54, -.54, LONG + .54, DEEP + .54), 11.08, .27)
    e = .58
    hip(m, plan, SLATE, (-WING - e, BACK - e, .02, DEEP + e), 9.1, .16, wall='u1')
    hip(m, plan, SLATE, (LONG - .02, BACK - e, LONG + WING + e, DEEP + e), 9.1, .16, wall='u0')
    solids(m, plan)
    yard(m, plan.wall((0, 0), (LONG, 0)), grade, WING, BACK)


SIGHTS = {'haharina-47': Sight('Навчальний корпус на вулиці Гагаріна, 47', WAY, build, replaces=(WAY,), reach=30)}
