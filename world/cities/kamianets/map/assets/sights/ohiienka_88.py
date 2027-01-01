"""The old light house at Ohiienka street 88 in Kamianets-Podilskyi, in its garden 20 m west of the street.

Seen on photographs (2016, 2017): a front of 14.5 m towards the street, cut stone courses below, cream plaster above.
Two low wings of two windows each step a metre before the middle, which is a storey higher with round-headed windows
and a hipped roof; the left wing has its own hip of corrugated slate, which leans on the high wall. In the recess, bare
rubble and a brown panelled door with two small lights over worn steps. Three chimneys and a tin flue along the left
eave, three windows and a tall zinc flue on the left flank. The left front, its roof, the recess and the door are
measured from the photographs: one set of sizes fits 34 points of two of them within a few pixels.
guess: the right wing mirrors the left one (only its first window is seen), three round-headed windows (two are seen),
the north side and the back, the right half of the steps, the line of the garden fence and its gate.
Heights count from ZERO, the top of the cut plinth; `s` along the front from its middle, `t` metres behind it.
"""
from ohiienka_88_parts import (BRICK, CREAM, CUT, HIGH, PLINTH, RUBBLE, WHITE, arched, chimney, cornice, courses, door,
                               flat_arch, quoin, slab, window)
from ohiienka_88_roof import Roofing
from ohiienka_88_yard import aerial, flue, front_things, garden, gas, hatch, rubble, side_things, steps
from sight_kit import Frame, Sight, walls
from town_kit import wall_to

WAY = 348003469
ZERO, LOW = 103.75, 100.6
HALF, WING, TALL, BACK = 7.27, 2.15, 2.45, .9        # half the front, half the recess, half the high part, the recess
PEAK, STRING = 3.45, 6.34                            # the low ridge begins so far behind the front; the upper cornice
EAVE, TOP = 3.3, 6.62
GREY, BROWN_TIN = 'roof_slate__928e86', 'roof_tin__5d4a3c'
SIDE = (2.5, 5.9, 9.0)                               # windows of a side wall, metres behind the front


def frames():
    ring = walls(WAY)
    return [wall_to(ring, side) for side in ((1, 0), (0, 1), (-1, 0), (0, -1))]


def wall(m, f, s0, s1, holes, grade, plaster=CREAM, cut=True):
    """Plaster above ZERO, the plinth of cut stone below it."""
    f.wall(m, plaster, s0, s1, ZERO, ZERO + EAVE, 0, holes)
    f.wall(m, PLINTH if m.full and cut else CUT, s0, s1, LOW, ZERO)
    if cut:
        courses(m, f, s0, s1, ZERO, grade)


def wing_front(m, f, side, grade):
    """Two windows between raised blocks, a rusticated corner; `side` -1 is the left wing."""
    at = [side * 3.63, side * 5.38]
    middle = side * (HALF + WING) / 2
    g = Frame(f.at(middle - (HALF - WING) / 2), f.at(middle + (HALF - WING) / 2))
    kind = 'plastic' if side < 0 else 'wood'
    wall(m, g, -g.length / 2, g.length / 2, [window(m, g, s - middle, ZERO + .68, .94, 1.84, kind) for s in at], grade)
    for s in at:
        flat_arch(m, g, s - middle, ZERO + .68, .94, 1.84, *((WHITE,) if side < 0 else ()))
    edge = side * g.length / 2
    quoin(m, g, min(edge, edge - side * .68), max(edge, edge - side * .68), ZERO + .03, ZERO + 2.86, 14)
    cornice(m, g, -g.length / 2, g.length / 2, ZERO + 2.87, ZERO + EAVE, side < 0, side > 0)
    back = [f.at(side * WING), f.at(side * WING, -BACK)]
    r = Frame(*(back if side < 0 else back[::-1]))
    wall(m, r, -BACK / 2, BACK / 2, [], grade, cut=False)


def middle(m, f, grade):
    """The front of the high part: rubble round the door, plaster and round-headed windows above."""
    g = Frame(f.at(-TALL, -BACK), f.at(TALL, -BACK))
    low = [window(m, g, s, ZERO + .68, .86, 1.84, kind, .1) for s, kind in ((-1.47, 'old'), (1.47, 'wood'))]
    g.wall(m, RUBBLE, -TALL, TALL, LOW, ZERO + 2.72, 0, low + [door(m, g, ZERO - .2)])
    rubble(m, g, TALL - .32, ZERO, [(-1.9, -1.04, .68, 2.52), (1.04, 1.9, .68, 2.52), (-.76, .76, -.3, 2.6)], grade)
    lights = (-1.3, 0, 1.3)
    g.wall(m, HIGH, -TALL, TALL, ZERO + 2.72, ZERO + TOP, 0, [window(m, g, s, ZERO + 4.14, .78, 1.67, 'round', .39)
                                                             for s in lights])
    for s in lights:
        arched(m, g, s, ZERO + 4.14, .78, 1.67, .39)
    for side in (-1, 1):
        for y0, y1, count, edge in ((4.1, 4.79, 4, TALL), (4.79, STRING - .01, 9, TALL + .05)):
            a, b = sorted((side * edge, side * (TALL - .44)))
            quoin(m, g, a, b, ZERO + y0, ZERO + y1, count)
    cornice(m, g, -TALL, TALL, ZERO + STRING, ZERO + TOP, 1, 1)
    if m.full:                                       # bare bricks under the sills, where the plaster fell off
        for patch in ([(-1.62, 3.98), (-.75, 3.93), (-.62, 4.08), (-1.64, 4.07)],
                      [(-.32, 3.86), (.3, 3.9), (.24, 4.08), (-.28, 4.08)]):
            slab(m, g, BRICK, [(s, ZERO + y) for s, y in patch], 0, .02)


def high_side(m, f, side, deep):
    """A flank of the high part over the roof of the wing; bricks show in the ragged line above the slates."""
    ends = [f.at(side * TALL, -deep), f.at(side * TALL, -BACK)]
    g = Frame(*(ends if side < 0 else ends[::-1]))
    half = g.length / 2
    g.wall(m, HIGH, -half, half, ZERO + 3, ZERO + TOP)
    cornice(m, g, -half, half, ZERO + STRING, ZERO + TOP)
    a, b = sorted((-side * half, -side * (half - .6)))
    quoin(m, g, a, b, ZERO + 4.79, ZERO + STRING - .01, 9)
    if not m.full or side > 0:
        return
    at = lambda t: half - (t - BACK)
    roof = lambda t: ZERO + 3.52 + 2.28 * min(t / PEAK, 1)
    corner = [(BACK, .66), (1.25, .5), (1.5, .28), (1.8, .1)]
    ragged = [(1.8, .1), (2.2, .16), (2.6, .09), (3.1, .15), (3.5, .12)]
    peak = [(3.5, .2), (3.7, .42), (4.0, .46), (4.25, .5)]
    behind = [(4.25, .45), (5.0, .3), (5.7, .42), (6.6, .25), (7.6, .4), (8.4, .2)]
    for mat, marks in ((BRICK, corner), (RUBBLE, ragged), (BRICK, peak), (RUBBLE, behind)):
        for (t0, h0), (t1, h1) in zip(marks, marks[1:]):
            slab(m, g, mat, [(at(t1), roof(t1) - .1), (at(t0), roof(t0) - .1), (at(t0), roof(t0) + h0),
                             (at(t1), roof(t1) + h1)], 0, .022)


def back_wall(m, f, grade):
    """guess: plain plaster, five windows below and two above."""
    half = f.length / 2
    holes = [window(m, f, s, ZERO + .68, .9, 1.74, 'wood') for s in (-5.4, -3.2, 0, 3.2, 5.4)]
    cellar = [window(m, f, s, ZERO - .95, .8, .5, 'cellar') for s in (-3.2, 3.2)]
    f.wall(m, CREAM, -half, half, ZERO, ZERO + EAVE, 0, holes)
    f.wall(m, CUT, -half, half, LOW, ZERO, 0, cellar)
    f.wall(m, HIGH, -TALL - .02, TALL + .02, ZERO + EAVE, ZERO + TOP, 0,
           [window(m, f, s, ZERO + 4.14, .78, 1.5, 'wood') for s in (-1.1, 1.1)])
    for s0, s1 in ((-half, -TALL - .05), (TALL + .05, half)):
        cornice(m, f, s0, s1, ZERO + 2.87, ZERO + EAVE, s0 < -6, s1 > 6)
    cornice(m, f, -TALL - .02, TALL + .02, ZERO + STRING, ZERO + TOP, 1, 1)


def roofs(m, f, deep):
    """The high hip and the two low ones that lean on it, with pieces over their ridges."""
    def cap(mat, a, ya, b, yb):
        (x0, z0), (x1, z1) = f.at(a[0], -a[1]), f.at(b[0], -b[1])
        m.beam(mat, (x0, ZERO + ya, z0), (x1, ZERO + yb, z1), .2, .05)

    ring = lambda s0, s1, t: [f.at(s0, -t), f.at(s1, -t), f.at(s1, -deep), f.at(s0, -deep)]
    Roofing(ring(-TALL, TALL, BACK), ZERO + 6.83, .54).draw(m, 'high')
    near, far = (0, BACK + TALL), (0, deep - TALL)
    for side in (-1, 1):
        cap(GREY, (side * (TALL + .3), BACK - .3), 6.72, near, 8.18)
        cap(GREY, (side * (TALL + .3), deep + .3), 6.72, far, 8.18)
        squeeze = (HALF - TALL) / PEAK
        Roofing(ring(side * HALF, side * WING, 0), ZERO + 3.52, .472, (f, side, TALL, squeeze)).draw(m, 'low')
        near_low, far_low = (side * (TALL + .03), PEAK), (side * (TALL + .03), deep - PEAK)
        cap(BROWN_TIN, (side * (HALF + .3), -.21), 3.42, near_low, 5.82)
        cap(BROWN_TIN, (side * (HALF + .3), deep + .21), 3.42, far_low, 5.82)
        cap(BROWN_TIN, near_low, 5.81, far_low, 5.81)
    cap(GREY, near, 8.17, far, 8.17)


def solids(m, f, deep):
    """The house fills its outline but for the recess."""
    for s0, s1, t0 in ((-HALF, -WING, 0), (-WING, WING, BACK), (WING, HALF, 0)):
        m.solid(f.at((s0 + s1) / 2, -t0), f.at((s0 + s1) / 2, -deep), (s1 - s0) / 2, LOW, ZERO + 3.3)


def build(m, grade):
    east, south, west, north = frames()
    deep = south.length
    for side in (-1, 1):
        wing_front(m, east, side, grade)
        high_side(m, east, side, deep)
    middle(m, east, grade)
    for f, sign in ((south, -1), (north, 1)):
        half = f.length / 2
        kind = 'plastic' if sign < 0 else 'wood'
        holes = [window(m, f, sign * (t - half), ZERO + .68, .94, 1.84, kind) for t in SIDE]
        wall(m, f, -half, half, holes, grade, cut=sign < 0)
        cornice(m, f, -half, half, ZERO + 2.87, ZERO + EAVE)
    back_wall(m, west, grade)
    roofs(m, east, deep)
    for t, look, top in ((4.85, 'brick', 8.5), (7.05, 'grey', 8.36), (8.85, 'old', 8.34)):
        chimney(m, east.at(-TALL + .35, -t), east.d, ZERO + 6.3, ZERO + top, look)
    flue(m, east.at(-TALL + .3, -BACK - .4), ZERO + 6.7, ZERO + 8.0)
    if m.full:
        aerial(m, east.at(-.25, -3.1), east.d, ZERO + 7.9, ZERO + 8.75)
        aerial(m, east.at(-TALL - .2, -8.3), east.n, ZERO + 5.5, ZERO + 8.6)
    solids(m, east, deep)
    steps(m, east, ZERO - .25, grade, BACK)
    gas(m, east, south, ZERO, HALF, WING, BACK)
    front_things(m, east, ZERO, HALF, BACK)
    side_things(m, south, ZERO)
    hatch(m, south, ZERO, grade)
    garden(m, east, grade)


SIGHTS = {'ohiienka-88': Sight('Старий будинок на вулиці Огієнка, 88', WAY, build, replaces=(WAY,), reach=35)}
