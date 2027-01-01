"""The low hospital house in the yard of Lesi Ukrainky street 31a, OpenStreetMap way 348284434. State of May 2016.

Photograph a-lesi-31a/01 shows what looks like two houses; they are the two wings of this one house with an inner corner
that a tree hides. A camera fitted to both ends, 8 corners at two heights, agrees with the mapped outline within two
pixels for all but one point; both wings then get the same heights on their own (3.6 m from plinth to cornice, windows
.74 to 2.86 m). It stands at 755, -981 and looks north-west; no other outline of the hospital yard gives equal heights.
From the photograph: one storey on a dark plinth, ochre panels between white ribbed pilasters 4.86 m apart, two windows
with a white panel under them in each bay, a blank panel in the eastern end, a white cornice with flat blocks, hipped
corrugated roofs with a shed dormer over the short wing; before that wing a plain ochre annex under the continued slope,
with a door, two brown windows and stone steps. The wall of that wing is paler than the annex, without pilasters.
guess: the middle of the southern front and the short wing north of its plain wall (hidden by trees: the rhythm goes
on), the doorway in the inner corner, the northern and western sides, the width of the steps, the roof behind.
Left out: a small sign on the front, the cars, the big tree (the generator plants the yard).
Outline © OpenStreetMap contributors, ODbL.
"""
import math

from lesi_31a_parts import IRON, STONE, Site, door, pilaster, plane, slab, window
from old_roofs import Roof
from sight_kit import UP, Sight, flight, keep_clear, leaves, shade, walls

WAY = 348284434
ZERO = 97.35                                                # top of the plinth
OCHRE, WHITE = 'plaster_worn__e2bd86', 'plaster_worn__e4e2dc'
GROOVE, CREAM = 'plaster_worn__e0c7a4', 'plaster_worn__ead9bd'
PLINTH, PALE_FOOT = 'plaster_worn__55534f', 'plaster_worn__8d8982'
BROWN, DARK, DOOR = 'wood_planks__6f3b2b', 'wood_planks__43342d', 'metal_painted__3b3836'
SLATE, FLASHING = 'roof_slate__8a847b', 'metal_painted__8fa3b4'
FOOT, WALL_TOP, EAVE, PITCH, OVER = -2.7, 3.9, 4.0, .45, .52
CORNICE = [(0, 3.28), (.06, 3.3), (.06, 3.46), (.1, 3.5), (.1, 3.61), (.42, 3.66), (.42, 3.8), (.5, 3.84), (.5, 3.92),
           (.54, 3.946), (0, 3.96)]
FIRST, STEP, GAP, WIDE = 14.14, 4.86, 1.63, 1.16            # windows of a bay of the southern front
SILL, HEAD = .74, 2.86
ANNEX, OUT = (.33, 5.93), 1.6                               # along the short wing, out of it


def sides():
    """The six walls by name; each from its left end seen from outside."""
    ring = walls(WAY)
    near = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    a, i, e = near(715.3, -982), near(714.5, -1000), near(737.6, -1001)
    d, c, b = near(737.1, -1012), near(703, -1010), near(704.4, -981.6)
    line = lambda p, q: Site(p, q, ZERO).w
    return {'wing': line(a, i), 'south': line(i, e), 'east': line(e, d), 'north': line(d, c), 'west': line(c, b),
            'end': line(b, a)}, (a, i, e, d, c, b)


def shell(m, f, holes, mitre, foot=PLINTH, blocks=True, mat=OCHRE):
    """Wall, plinth and cornice of one side. mitre: 1 at an outer corner, -1 at the inner one."""
    plane(m, f, mat, 0, f.length, -.1, WALL_TOP, 0, holes, WHITE)
    f.moulding(m, foot, [(.07, FOOT), (.07, -.03), (0, .0)], 0, f.length, mitre)
    f.moulding(m, WHITE, CORNICE, 0, f.length, mitre)
    if m.full and blocks:
        count = round((f.length - 1) / .8)
        for k in range(count + 1):
            s = .5 + (f.length - 1) * k / count
            f.block(m, WHITE, s - .2, s + .2, 3.53, 3.63, .08, .3)


def bay(m, f, s, mat, bars=True, sill=SILL, head=HEAD, rich=True):
    """Two windows side by side in white strips, a white panel under them; returns the openings."""
    spans = [(s, s + WIDE), (s + GAP, s + GAP + WIDE)]
    end = spans[1][1]
    if m.full:
        for a, b in ((s - .16, s), (s + WIDE, s + GAP), (end, end + .16)) if rich else ():
            f.block(m, CREAM if a > s and b < end else WHITE, a, b, sill, head, 0, .03)
        for a, b in spans:
            f.block(m, WHITE, a - .05, b + .05, sill - .06, sill - .002, -.05, .09)
    if rich:
        f.block(m, WHITE, s - .16, end + .16, .02, sill - .07, -.02, .035)
        f.block(m, CREAM, s - .16, end + .16, head + .02, head + .2, -.02, .035)
    return [window(m, f, a, b, sill, head, 0, mat, rail=.68, bars=bars) for a, b in spans]


def south(m, f, grade):
    """Four bays between pilasters, a doorway in the narrow bay at the inner corner."""
    holes = []
    for k in range(-2, 2):
        holes += bay(m, f, FIRST + STEP * k, DARK)
    pilaster(m, f, f.length - .95, f.length - .02, WHITE, GROOVE)
    for k in range(4):
        pilaster(m, f, 17.32 - STEP * k, 18.29 - STEP * k, WHITE, GROOVE)
    holes.append(door(m, f, .75, 1.95, .06, 2.5, BROWN))
    shell(m, f, holes, (-1, 1))
    low = grade(*f.at(1.35, 1.9)) - ZERO
    f.block(m, STONE, .5, 2.2, FOOT, .04, 0, .9)
    m.deck(.8, (*f.at(1.35, 0), ZERO + .04), (*f.at(1.35, .9), ZERO + .04))
    flight(m, STONE, f.at(1.35, 1.8), f.at(1.35, .9), .8, ZERO + low, ZERO + .04, grade=grade)
    if m.full:
        for s in (14.0, 15.0, 15.9, 16.9, 17.9):            # the clipped shrubs under the front
            c = f.at(s, 1.5)
            leaves(m, c, grade(*c) - .05, .75, .85)


def blank(m, f):
    """An end without windows: one ochre panel between two pilasters."""
    pilaster(m, f, .02, 1.12, WHITE, GROOVE)
    pilaster(m, f, f.length - 1.3, f.length - .02, WHITE, GROOVE)
    shell(m, f, (), (1, 1), PALE_FOOT)


def plain(m, f, starts, blocks=False):
    """The sides no photograph shows: the same windows, no pilasters but at the corners."""
    holes = []
    for s in starts:
        holes += bay(m, f, s, BROWN, False, .98, HEAD, rich=False)
    for a, b in ((.02, .8), (f.length - .8, f.length + .06)):
        f.block(m, WHITE, a, b, 0, 3.3, -.02, .06)
    shell(m, f, holes, (1, 1), blocks=blocks)


def wing(m, f, grade):
    """The short wing to the yard: pale walls, two windows, 3 m of plain wall, a guessed pair, the annex."""
    spans = [(5.66, 6.82), (7.71, 8.87), (12.6, 13.76), (14.65, 15.81)]
    holes = [window(m, f, a, b, SILL, HEAD, 0, BROWN, rail=.68) for a, b in spans[1:]]
    a, b = ANNEX[1] + .02, spans[0][1]                      # the first window is half hidden by the annex
    holes.append(window(m, f, a, b, SILL, HEAD, 0, BROWN, rail=.68, posts=()))
    if m.full:
        for a, b in spans[1:]:
            f.block(m, WHITE, a - .05, b + .05, SILL - .06, SILL - .002, -.05, .09)
    f.block(m, WHITE, ANNEX[1], f.length, HEAD + .03, HEAD + .12, -.02, .05)
    pilaster(m, f, .02, .3, WHITE, GROOVE)
    shell(m, f, holes, (1, -1), mat=CREAM)
    annex(m, f, grade)


def annex(m, f, grade):
    """The ochre box under the continued slope of the roof: a door between two windows, stone steps."""
    s0, s1 = ANNEX
    under = lambda o: EAVE - PITCH * (o - OVER) - .06
    holes = [window(m, f, a, b, 1.09, 2.32, OUT, BROWN, rail=.66, deep=.16) for a, b in ((1.01, 1.88), (3.8, 4.7))]
    holes.append(door(m, f, 2.36, 3.31, .2, 2.14, DOOR, OUT, deep=.16, leaves=1))
    plane(m, f, OCHRE, s0, s1, FOOT, under(OUT), OUT, holes)
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(OCHRE, [f.p(s, FOOT, 0), f.p(s, FOOT, OUT), f.p(s, under(OUT), OUT), f.p(s, under(0), 0)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    for a, b in ((s0 - .05, 2.34), (3.33, s1 + .05)):
        f.block(m, PLINTH, a, b, FOOT, .8, .02, OUT + .05)
    top, low = OVER - .15, 2.0                              # laid two centimetres over the edge of the main roof
    slope = lambda o: EAVE + .02 - PITCH * (o - OVER)
    slab(m, SLATE, [f.p(-.25, slope(top), top), f.p(-.25, slope(low), low), f.p(s1 + .2, slope(low), low),
                    f.p(s1 + .2, slope(top), top)])
    if m.full:
        for a, b in ((1.01, 1.88), (3.8, 4.7)):
            f.block(m, BROWN, a - .06, b + .06, 1.01, 1.07, OUT - .05, OUT + .06)
        f.block(m, 'plain__e8e6dc', 2.76, 2.96, 2.52, 2.7, OUT, OUT + .1)
    m.solid(f.at(s0, OUT - .3), f.at(s1, OUT - .3), .3, ZERO + FOOT, ZERO + 3.2)
    f.block(m, STONE, 1.1, 4.0, FOOT, .18, OUT - .02, OUT + 1.0)
    m.deck(1.45, (*f.at(2.55, OUT), ZERO + .18), (*f.at(2.55, OUT + 1.0), ZERO + .18))
    far = OUT + 3.6
    low = grade(*f.at(2.55, far)) - ZERO
    flight(m, STONE, f.at(2.55, far), f.at(2.55, OUT + 1.0), 1.45, ZERO + low, ZERO + .18, grade=grade)
    f.block(m, PALE_FOOT, .36, 1.08, FOOT, .12, OUT, OUT + 1.7)
    m.solid(f.at(.72, OUT), f.at(.72, OUT + 1.7), .36, ZERO + FOOT, ZERO + .12)


def roofs(m, named, corners):
    """Hipped slopes round the inner corner, one ridge height; ends steeper, as the photograph shows."""
    ring = list(corners)
    edge = Roof(ring, [(0, 0), (1, PITCH)], OVER).outline()
    eaves = {p: edge[k] for k, p in enumerate(Roof(ring, [(0, 0), (1, 1)], OVER).ring)}
    a, i, e, d, c, b = (eaves[p] for p in corners)
    w, s = named['wing'], named['south']
    deep_w, deep_s = named['end'].length / 2, named['east'].length / 2
    top = EAVE + PITCH * (deep_s + OVER)
    p1, p3 = w.p(4.55, top, -deep_w), s.p(s.length - 3.5, top, -deep_s)
    # The ridges cross where both middle lines meet.
    u, v = w.f.d, s.f.d
    q, r = w.at(0, -deep_w), s.at(0, -deep_s)
    t = ((r[0] - q[0]) * v[1] - (r[1] - q[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
    p2 = (q[0] + u[0] * t, ZERO + top, q[1] + u[1] * t)
    low = lambda p: (p[0], ZERO + EAVE, p[1])
    for ring in ([low(a), low(i), p2, p1], [low(i), low(e), p3, p2], [low(e), low(d), p3], [low(d), low(c), p2, p3],
                 [low(c), low(b), p1, p2], [low(b), low(a), p1]):
        m.face(SLATE, ring, UP)
    for p, q in zip((a, i, e, d, c, b), (i, e, d, c, b, a)):
        m.panel(shade(SLATE, .8), p, q, ZERO + EAVE - .06, ZERO + EAVE)
    if m.full:
        cap = shade(SLATE, 1.1)
        for p, q in ((p1, p2), (p2, p3), (low(a), p1), (low(b), p1), (low(e), p3), (low(d), p3), (low(c), p2)):
            m.beam(cap, p, q, .2, .07)
        start, near = (tuple(x + (y - x) * t for x, y in zip(low(e), p3)) for t in (-.006, .2))
        m.beam(FLASHING, start, near, .3, .1)
    dormer(m, w)


def dormer(m, f, s0=10.43, s1=11.82, o=-1.4):
    """The shed dormer over the short wing: a white window, slate cheeks."""
    foot = EAVE + PITCH * (OVER - o)
    head = foot + .72
    deep = .72 / (PITCH - .2) + .1
    hole = window(m, f, s0 + .12, s1 - .12, foot + .06, head - .08, o, WHITE, deep=.1, posts=(.5,), rail=.5, thick=.06)
    plane(m, f, WHITE, s0, s1, foot - .15, head, o, [hole])
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(shade(SLATE, .8), [f.p(s, foot - .05, o), f.p(s, head, o), f.p(s, foot + PITCH * deep, o - deep)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    slab(m, SLATE, [f.p(s0 - .15, head + .02, o + .2), f.p(s1 + .15, head + .02, o + .2),
                    f.p(s1 + .15, head + .06 + .2 * deep, o - deep),
                    f.p(s0 - .15, head + .06 + .2 * deep, o - deep)], .06)


def build(m, grade):
    named, corners = sides()
    south(m, named['south'], grade)
    blank(m, named['east'])
    blank(m, named['end'])
    wing(m, named['wing'], grade)
    plain(m, named['north'], [2.2 + 5.3 * k for k in range(6)])
    plain(m, named['west'], [2.4 + 5.3 * k for k in range(5)])
    roofs(m, named, corners)
    for f in named.values():
        f.solid(m, 0, f.length, FOOT, 4.2)
    for name, s0, s1, far in (('south', 2.5, 23, 5), ('wing', 0, 13, 9), ('east', 0, 10, 6)):
        f = named[name]
        keep_clear(m, grade, [f.at(s0, .4), f.at(s1, .4), f.at(s1, far), f.at(s0, far)])


SIGHTS = {'lesi-31a': Sight('Лікарняний будинок на вулиці Лесі Українки, 31а', WAY, build, replaces=(WAY,), reach=60)}
