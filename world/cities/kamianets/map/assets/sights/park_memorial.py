"""The memorial of the old park east of the canyon: the common grave with its gilded figure and the dark obelisk.

Neither is on the map; the way given is the park itself (`Square of Memory`), which no other model uses.
Photographs a-shev-26: 00, 04 (2015), 03 (2017, the newest state: this one is built): a level platform of concrete
slabs one step (.16 m) over a lower paving in front and at the sides; five stones: four broad ones 1.55 m high in two
pairs, a narrow one of 1.7 m between them, all on three courses of whitewashed blocks; behind them the gilded figure
(2.25 m with its plate) on a white pedestal of 1.9 m, a low dark slab with a hipped top on each side of it; four
wreaths; tall trees behind. 02: one of the rear stones from close by, camera 387,-114. 01 (2016): an obelisk
of dark speckled stone of some 3.6 m, two steps, a block and a slim shaft with a star, on a slab with a whitewashed
edge; a strip of earth, then a path of broken flags; camera 421,-119.
guess: the direction of both (00 and 01 show a bright low gap on their left: the slope to the street, so they look north
and north-east), the places themselves within some 8 m (only from the two cameras; the camera of 04, 441,-75, does not
agree with that of 02), the depth of the platform, its back edge, the backs of all stones, the size of the obelisk.
INTEGRATION: the real park is level here, the terrain model has a slope of 15 percent: `pads` of the map's site.json;
ground.json here holds the ground with them. Left out: names, portraits, ribbons in colours
of flags, emblems in the stars.
"""
import math
import random

from memory_square_parts import draped, halves
from park_memorial_figure import figure
from park_memorial_parts import LIME, grave_slab, pedestal, pillar, star, tombstone
from park_memorial_wreaths import dark, lilies, pale, ringed
from sight_kit import UP, Frame, Sight, bush, keep_clear, sprout

FRONT, FACING = (385.6, -106.6), (.139, .990)              # the middle of the front edge, where the grave looks
HALF, DEEP, STEP = 4.25, 9.2, .16
CONCRETE = ('plaster_worn__a39b8e', 'plaster_worn__9a9286', 'plaster_worn__aaa194')
EDGE, SOIL = 'plaster_worn__7d766b', 'plaster_worn__6b645a'
FLAGS = tuple(f'floor_limestone_slab__{c}' for c in ('87827c', '908b85', '7d7973'))
STONE = 'plaster_worn__57534e'
OBELISK, EYE = (426.3, -124.0), (421.1, -118.9)
DARK_SLABS, MORTAR = tuple(f'plaster_worn__{c}' for c in ('77787a', '7e7f81', '85868a')), 'plaster_worn__a3a4a4'
EARTH = 'floor_plaster_worn__453a30'
WALK, HALF_WALK = (2.4, 9.4), 1.25                          # the flags: metres before the obelisk, half their width


def across(middle, facing, half):
    """A wall line through `middle` that looks towards `facing`."""
    (x, z), (a, b) = middle, facing
    return Frame((x - b * half, z + a * half), (x + b * half, z - a * half))


def slabs(m, f, s0, s1, o0, o1, y, wide, deep, seed=0, tints=CONCRETE, bed=SOIL, gap=.008, drop=.02):
    """Concrete slabs with open joints, broken bond, over a bed `drop` deeper."""
    bed, top = (bed, y - drop) if m.full else (tints[1], y)
    f.block(m, bed, s0 + .02, s1 - .02, y - 1.6, top, o0 + .02, o1 - .02)
    rows = max(1, round((o1 - o0) / deep))
    for j in range(rows if m.full else 0):
        a, b = (o0 + (o1 - o0) * (j + q) / rows for q in (0, 1))
        cuts = [s0] + [q for k in range(-20, 20) if s0 + .3 < (q := (k + .5 * (j % 2)) * wide) < s1 - .3] + [s1]
        for k, (p, q) in enumerate(zip(cuts, cuts[1:])):
            foot = y - (1.6 if j in (0, rows - 1) or k == 0 or q == s1 else .06)
            f.block(m, tints[(k * 5 + j * 7 + seed) % 3], p + gap * (p > s0), q - gap * (q < s1), foot, y,
                    a + gap * (j > 0), b - gap * (j < rows - 1))


def grave(m, grade):
    """The common grave: two pavings, the stones, the figure, wreaths and the bushes behind."""
    f = across(FRONT, FACING, HALF)
    s0, s1 = -HALF - 1.5, HALF + 1.5
    low = max(grade(*f.at(s, o)) for s in (s0, 0, s1) for o in (1.6, -DEEP)) + .04
    y = low + STEP
    slabs(m, f, s0, s1, .02, 1.6, low, 1.5, .8, 1)
    for a, b in ((s0, -HALF - .02), (HALF + .02, s1)):
        slabs(m, f, a, b, -DEEP + 1, .02, low, 1.5, 1.1, 2)
    slabs(m, f, -HALF, HALF, -DEEP, 0, y, 2.0, 1.0)
    m.deck(HALF, (*f.at(0, 0), y), (*f.at(0, -DEEP), y))
    m.deck(HALF + 1.5, (*f.at(0, 1.6), low), (*f.at(0, .02), low))
    for s in (-HALF - .76, HALF + .76):
        m.deck(.73, (*f.at(s, .02), low), (*f.at(s, -DEEP + 1), low))
    for s in (-2.3, 2.3):
        tombstone(m, f, s, -1.5, y)
        tombstone(m, f, s, -5.15, y)
        grave_slab(m, f, math.copysign(1.08, s), -7.51, y)
    pillar(m, f, 0, -3.4, y)
    top = pedestal(m, f, 0, -7.2, y)
    figure(m, f, 0, -7.8, top)
    for wreath, s, o in ((dark, -3.0, -1.12), (ringed, .33, -3.05), (lilies, 2.95, -1.1), (pale, -1.85, -4.8)):
        wreath(m, f, s, o, y)
    for s, o, high in ((-6.9, -4, 2.0), (-7.2, -7, 2.6), (-4.6, -10.9, 2.3), (-2.2, -11.2, 1.7), (2.0, -11.1, 1.6),
                       (4.4, -11.0, 2.2), (7.0, -7.6, 2.0), (7.3, -5, 1.6)):
        bush(m, f.at(s, o), high)
    room = (s0 - .3, -DEEP - .8), (s1 + .3, -DEEP - .8), (s1 + .3, 7), (s0 - .3, 7)
    keep_clear(m, grade, [f.at(s, o) for s, o in room])


def pyramid(m, mat, c, f, rows):
    """A square body on the axis c: rows of (half width, height)."""
    corner = lambda h, y: [(c[0] + (f.d[0] * a + f.n[0] * b) * h, y, c[1] + (f.d[1] * a + f.n[1] * b) * h)
                           for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    for (h0, y0), (h1, y1) in zip(rows, rows[1:]):
        p, q = corner(h0, y0), corner(h1, y1)
        for k, (out, sign) in enumerate(((f.n, 1), (f.d, 1), (f.n, -1), (f.d, -1))):
            rise = 5 if y1 - y0 < .001 else (h0 - h1) / (y1 - y0)
            m.face(mat, [p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]], (out[0] * sign, rise, out[1] * sign))
    m.face(mat, corner(*rows[-1]), UP)


def obelisk(m, grade):
    """The dark obelisk on its white-edged slab and the path of broken flags that leads to it."""
    run = math.dist(OBELISK, EYE)
    back = tuple((q - p) / run for p, q in zip(OBELISK, EYE))
    a = math.radians(36)                                   # in photograph 01 its broader side looks to the left
    face = (back[0] * math.cos(a) - back[1] * math.sin(a), back[1] * math.cos(a) + back[0] * math.sin(a))
    f = across(OBELISK, face, 1.42)
    ring = [f.at(s, o) for s, o in ((-1.42, 1.42), (1.42, 1.42), (1.42, -1.42), (-1.42, -1.42))]
    y = max(grade(*p) for p in ring) + .07
    slabs(m, f, -1.29, 1.29, -1.29, 1.29, y, .9, .68, 0, DARK_SLABS, MORTAR, .02, .012)
    for s0, s1, o0, o1 in ((-1.42, 1.42, 1.28, 1.42), (-1.42, 1.42, -1.42, -1.28), (-1.42, -1.28, -1.28, 1.28),
                           (1.28, 1.42, -1.28, 1.28)):
        f.block(m, LIME, s0, s1, y - .9, y + .015, o0, o1)
    m.deck(1.42, (*f.at(0, 1.42), y), (*f.at(0, -1.42), y))
    rows = [(.42, -.05), (.42, .33), (.4, .36), (.345, .4), (.345, .56), (.32, .6), (.265, .63), (.26, .66),
            (.235, .69), (.245, .71), (.245, 1.35), (.225, 1.38), (.18, 1.385), (.125, 3.53), (.1, 3.6)]
    pyramid(m, STONE, OBELISK, f, [(half, y + h) for half, h in rows])
    lean = Frame(*(f.at(s, .148) for s in (-.2, .2)))
    star(m, lean, 0, y + 2.75, .003, .125)
    m.solid(f.at(-.42, 0), f.at(.42, 0), .42, y - .4, y + 3.6)
    path(m, grade, back, ring)
    keep_clear(m, grade, [f.at(s, o) for s, o in ((-2.2, 2.2), (2.2, 2.2), (2.2, -2.2), (-2.2, -2.2))])
    side = (-back[1], back[0])
    for t, u, high in ((4.4, 2.3, 1.3), (3.0, -2.9, 1.9), (5.2, -2.6, 1.6), (-3.6, 1.2, 1.9), (-3.4, -1.6, 2.2)):
        bush(m, tuple(OBELISK[k] + back[k] * t + side[k] * u for k in (0, 1)), high)


def broken(ring, dice):
    """A convex (x, z) sheet broken at random into angular flags of .3 to 1 m with joints of 3 cm."""
    centre = [sum(p[k] for p in ring) / len(ring) for k in (0, 1)]
    a, b = max(((p, q) for p in ring for q in ring), key=lambda e: math.dist(*e))
    area = abs(sum(p[0] * q[1] - q[0] * p[1] for p, q in zip(ring, ring[1:] + ring[:1]))) / 2
    if math.dist(a, b) < 1.25 and area < dice.choice((.16, .35, .6, .8)):
        return [ring]
    best = None
    for _ in range(12):                                   # of some cuts the one that leaves the least pointed halves
        turn = math.atan2(b[1] - a[1], b[0] - a[0]) + dice.uniform(-.6, .6)
        way, shift = (math.cos(turn), math.sin(turn)), dice.uniform(-.12, .12) * math.dist(a, b)
        parts = []
        for sign in (1, -1):
            far = lambda p: sign * ((p[0] - centre[0]) * way[0] + (p[1] - centre[1]) * way[1] - shift) - .015
            parts += [half for half in halves(ring, far) if sum(map(far, half)) > 0]
        worth = min(sharpest(half) for half in parts)
        if best is None or worth > best[0]:
            best = worth, parts
    return [flag for half in best[1] for flag in broken(half, dice)]


def sharpest(ring):
    """The smallest angle of a polygon."""
    out = []
    for a, b, c in zip(ring, ring[1:] + ring[:1], ring[2:] + ring[:2]):
        p, q = ([v - w for v, w in zip(e, b)] for e in (a, c))
        out.append(math.acos(max(-1, min(1, (p[0] * q[0] + p[1] * q[1]) / (math.hypot(*p) * math.hypot(*q) or 1)))))
    return min(out)


def path(m, grade, back, ring):
    """Bare earth about 1 m wide before the two near sides of the slab, then broken flags over a dark bed."""
    side = (-back[1], back[0])
    put = lambda t, u: tuple(OBELISK[k] + back[k] * t + side[k] * u for k in (0, 1))
    get = lambda p: [sum((p[k] - OBELISK[k]) * v[k] for k in (0, 1)) for v in (back, side)]
    near = sorted((get(p) for p in ring), reverse=True)
    (t0, u0), ends = near[0], near[1:3]
    for t1, u1 in ends:
        share = 1.6 / math.dist((t0, u0), (t1, u1))
        t2, u2 = t0 + (t1 - t0) * share, u0 + (u1 - u0) * share
        draped(m, EARTH, grade, [[put(t0, u0), put(t2, u2), put(WALK[0], u2), put(WALK[0], u0)]], .03)
    sheet = [(WALK[0], -HALF_WALK), (WALK[1], -HALF_WALK), (WALK[1], HALF_WALK), (WALK[0], HALF_WALK)]
    if not m.full:
        draped(m, FLAGS[0], grade, [[put(*p) for p in sheet]], .05)
        return
    draped(m, EARTH, grade, [[put(*p) for p in sheet]], .03)
    dice = random.Random(11)
    for k, flag in enumerate(broken(sheet, dice)):
        draped(m, FLAGS[k * 5 % 3], grade, [[put(*p) for p in flag]], .055)
    for t, u in ((2.35, .3), (2.5, -.8), (3.3, .5), (4.1, -.35), (4.9, .9), (6.2, -.7), (7.4, .4)):
        sprout(m, 'plain__587a38', put(t, u), grade(*put(t, u)) + .03, .07, .05, 7, t)


def build(m, grade):
    grave(m, grade)
    obelisk(m, grade)


SIGHTS = {'park-memorial': Sight("Братська могила й обеліск у старому парку", 808751976, build, reach=15)}
