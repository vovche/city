"""The main building of the agrarian and technical university in Shevchenka Street 12, on photograph c12-pdatu/04
of September 2020; the outline is OpenStreetMap way 349491419 (© OpenStreetMap contributors, ODbL).

Seen there: a long front of three storeys under a heavy cream cornice and a fourth, taller one on top of it;
fifteen window axes, three doors under a white canopy with Ласкаво Просимо!, golden letters over the first
floor; two wings of three storeys that step towards the street, each with one wide window per floor and a
picture on its blank end wall: a mosaic in an oval in the north, dark green slats on pale brick in the south.
The foot grows from a step at the doors to three metres at the south wing. The fourth storey runs seven metres
on over the south wing. The camera was solved from 23 points of the building: 3 pixels of error on average, .2 m.

The spruce hides the first half of the golden letters: ПОДІЛЬСЬКИЙ ДЕРЖ is completed from the name of the
university in OpenStreetMap (node 1346762490).
guess: the rear, both long sides of the wings and their west ends; the upper part of the green
picture, behind a birch.
"""
import block_letters
from agrarian_university_parts import (BAND, BRICK, DARK_PLASTER, FLOOR, FOOT, GLASS, PEACH, PIPE, PLASTER, SKY_GLASS,
                                       TRIM, Window, box, cornice, dress, front, joints, level, pipe, ring_walls)
from agrarian_university_pictures import mosaic, slats
from agrarian_university_yard import yard
from sight_kit import DOWN, UP, Sight, walls

WAY = 349491419
MID, TOP = 10.1, 15.15                                      # feet of the two cornices
ROWS = ((.1, 2.2), (3.55, 2.3), (7.05, 2.25))               # sill and height of the windows of the three storeys
LOFT = (11.5, 2.95)
# window axes of the street front, metres from the south wing
AXES = [1.76 + 3.56 * k for k in range(15)]
DOORS = (6, 7, 8)
ROOF, SIDING = 'roof_slate__66625f', 'metal_painted__a9a39a'
WHITE, GOLD, NAVY = 'plain__ece9ec', 'metal_painted__c07f16', 'plain__35305a'
DOOR, LIT, GREEN = 'wood_planks__4a3027', 'glass__8a7a52', 'plain__3c4c3a'
NAME = 'ПОДІЛЬСЬКИЙ ДЕРЖАВНИЙ АГРАРНО-ТЕХНІЧНИЙ УНІВЕРСИТЕТ'


def near(p, x, z):
    return abs(p[0] - x) + abs(p[1] - z) < .1


def spread(a, b, pitch=3.56):
    """Window axes at an even pitch between two ends of a wall."""
    count = max(1, round((b - a) / pitch))
    return [a + (b - a) * (k + .5) / count for k in range(count)]


def storeys(axes, wide=1.6):
    """Three lights on the ground floor, two above it."""
    return [Window(s, y, wide, high, 2 if y > 1 else 3, (.72,) if y > 1 else (.64,)) for s in axes for y, high in ROWS]


def foot(m, f, grade, axes=(), wide=1.2):
    """The foot down into the ground, a black band on top, cellar windows where it is tall enough."""
    ground = lambda s: grade(*f.at(s, .3)) - FLOOR
    low = min(ground(f.length * k / 12) for k in range(13)) - .9
    cellar = [Window(s, -1.95, wide, .58, 2, ()) for s in axes if ground(s) < -2]
    front(m, f, FOOT, low, 0, cellar)
    f.run(m, [(0, -.24, BAND), (.06, -.22, BAND), (.06, -.02, BAND), (0, 0, BAND)])
    f.solid(m, 0, f.length, low, MID + 1)
    return low


def street_front(m, f):
    """The long front with the doors; its three upper rows and the loft share the same axes."""
    doors = [Window(AXES[k], .02, 1.6, 2.18, 2, (.7,), LIT) for k in DOORS]
    windows = [w for w in storeys(AXES) if w.y > 1 or AXES.index(w.s) not in DOORS]
    f.panel(m, PLASTER, 0, MID + .1, [w.hole() for w in windows + doors])
    for w in windows:
        dress(m, f, w)
    joints(m, f, windows, ROWS[1:], 0, f.length)
    for w in doors:
        door(m, f, w)
    canopy(m, f)
    if m.full:
        for k in (6.5, 7.5):
            s = AXES[0] + 3.56 * k
            f.block(m, TRIM, s - .42, s + .42, .95, 1.75, .04)
            f.rect(m, GREEN, s - .38, s + .38, .99, 1.71, .055)
    pitch = .335
    block_letters.write(m, Shifted(f), GOLD, NAME, 35.0 - pitch * len(NAME), 6.24, .265, .42, pitch, .05, .03, .092)


class Shifted:
    """A Wall for block_letters, which wants map heights to be added by the wall itself."""

    def __init__(self, f):
        self.p, self.d, self.out = f.p, f.d, f.out

    def shape(self, m, mat, outline, o, deep=0.0):
        m.face(mat, [self.p(s, y, o) for s, y in outline], self.out)


def door(m, f, w):
    """A brown double door with glazed leaves, a pane above it, cream band and a step."""
    a, b = w.s - .8, w.s + .8
    f.block(m, FOOT, a - .2, b + .2, -1.2, -.35, .9)
    if not m.full:
        f.rect(m, DOOR, a, b, -.3, 1.5, .08)
        return
    f.block(m, DOOR, a, b, -.34, .06, .075)
    for s0, s1, y0, y1 in ((a, b, 1.5, 1.64), (a, a + .1, .06, 2.18), (b - .1, b, .06, 2.18),
                           (w.s - .08, w.s + .08, .06, 1.5),
                           (a, b, .06, .5), (a, b, 1.0, 1.08)):
        f.rect(m, DOOR, s0, s1, y0, y1, -.13 + .005 * (y0 > 1))
    for s0, s1, y0, y1 in ((a - .13, a, -.3, 2.2), (b, b + .13, -.3, 2.2), (a - .13, b + .13, 2.2, 2.32)):
        f.rect(m, TRIM, s0, s1, y0, y1, .085)


def canopy(m, f):
    """The white slab over the doors with a greeting on its edge."""
    a, b, out = 21.2, 32.8, 2.2
    box(m, f, WHITE, a, b, 2.36, 2.86, 0, out)
    level(m, f, SIDING, a, b, .05, out - .05, 2.35, DOWN)
    if m.full:
        greeting(m, f, a + 2.25, 2.44, out + .015)
        m.beam(WHITE, f.p(a + .2, -.5, .07), f.p(a + .2, 2.4, .07), .09)   # a white pipe at its south end


# strokes in a box .8 wide, 1 high for capitals, .62 for the rest
CURSIVE = {
    'Л': [[(0, .08), (.12, 0), (.5, 1), (.62, 0), (.76, .06)]],
    'П': [[(.06, 0), (.16, 1)], [(.0, .94), (.84, 1)], [(.58, 0), (.7, 1)]],
    'а': [[(.58, .58), (.3, .62), (.08, .4), (.06, .12), (.22, 0), (.44, .14), (.6, .6)],
          [(.6, .6), (.52, .06), (.68, .02)]],
    'с': [[(.58, .5), (.38, .62), (.12, .42), (.08, .14), (.26, 0), (.54, .12)]],
    'к': [[(.08, 0), (.18, .62)], [(.62, .6), (.14, .28)], [(.3, .36), (.56, 0), (.68, .04)]],
    'в': [[(.1, .0), (.2, .62), (.5, .6), (.52, .4), (.16, .32), (.52, .28), (.5, .04), (.1, 0)]],
    'о': [[(.34, .62), (.1, .42), (.08, .14), (.28, 0), (.54, .18), (.58, .46), (.34, .62)]],
    'р': [[(.0, -.3), (.18, .6)], [(.16, .44), (.42, .62), (.62, .46), (.52, .12), (.3, 0), (.08, .1)]],
    'и': [[(.14, .6), (.08, .1), (.24, 0), (.5, .3), (.58, .6)], [(.58, .6), (.5, .06), (.66, .02)]],
    'м': [[(0, .04), (.1, 0), (.26, .6), (.36, .1), (.6, .6), (.62, .04), (.74, .04)]],
    '!': [[(.34, .34), (.46, 1)], [(.28, .0), (.31, .12)]]}


def greeting(m, f, s, y, o):
    """Ласкаво Просимо! in spaced slanting letters."""
    size, pen = .32, .026
    for sign in 'Ласкаво Просимо!':
        for line in CURSIVE.get(sign, ()):
            for (u0, v0), (u1, v1) in zip(line, line[1:]):
                long = ((u1 - u0) ** 2 + (v1 - v0) ** 2) ** .5
                e, n = (u1 - u0) / long * pen, (v1 - v0) / long * pen
                p, q = (s + u0 * size, y + v0 * size), (s + u1 * size, y + v1 * size)
                f.flat(m, NAVY, [(p[0] - e + n, p[1] - n - e), (q[0] + e + n, q[1] + n - e),
                                 (q[0] + e - n, q[1] + n + e), (p[0] - e - n, p[1] - n + e)], o)
        s += .47


def street_end(m, f, north):
    """The end wall of a wing: a wide window per floor beside the long front, a picture on the rest."""
    at = (lambda s: s) if north else (lambda s: f.length - s)
    edge = at(4.87 if north else 5.05)
    middle = at(2.95 if north else 3.28)
    windows = [Window(middle, y, 3.25, high, 4) for y, high in ROWS]
    dark, light = ((0, edge), (edge, f.length)) if north else ((edge, f.length), (0, edge))
    f.panel(m, DARK_PLASTER, 0, MID + .1, [w.hole() for w in windows], *dark)
    f.panel(m, PEACH if north else BRICK, 0, MID + .1, (), *light)
    for w in windows:
        dress(m, f, w)
    joints(m, f, windows, ROWS, *dark)
    mosaic(m, f) if north else slats(m, f)
    return [middle]


def other_wall(m, f, pitch=3.56):
    """Sides that no photograph shows, in the rhythm of the front."""
    axes = spread(.6, f.length - .6, pitch)
    windows = storeys(axes)
    front(m, f, PLASTER, 0, MID + .1, windows)
    joints(m, f, windows, ROWS, 0, f.length, False)
    return axes


def lower_walls(m, grade, sides):
    for f in sides:
        if near(f.a, 436.78, -996.23):
            street_front(m, f)
            axes = AXES[:5]
        elif near(f.a, 438.27, -1049.52) or near(f.b, 440.74, -996.49):
            axes = street_end(m, f, near(f.a, 438.27, -1049.52))
        else:
            axes = other_wall(m, f, 2.9 if f.length < 6 else 3.56)
        foot(m, f, grade, axes, 3.0 if 14 < f.length < 14.5 else 1.2)
        cornice(m, f, MID)


def loft(m, f):
    """The fourth storey over the long front, from seven metres over the south wing to the north one."""
    ring = [f.at(-7.3), f.at(54.6), f.at(54.6, -15.2), f.at(-7.3, -15.2)]
    sides = ring_walls(ring)
    for k, side in enumerate(sides):
        axes = [s + 7.3 for s in (-5.36, -1.8, *AXES)] if k == 0 else spread(.7, side.length - .7)
        windows = [Window(s, *LOFT[:1], 1.75, LOFT[1], 3, (.24, .76), SKY_GLASS if k == 0 else GLASS) for s in axes]
        front(m, side, PLASTER, MID + .1, TOP + .1, windows)
        cornice(m, side, TOP)
    roof(m, [s.at(-s.ka * .7, .7) for s in sides], TOP + 1.16, .2)
    street = sides[0]
    for s in (9.7, 46.3):                                    # the two ventilators behind the eave
        box(m, street, SIDING, s, s + 1.9, TOP + 1, TOP + 2.95, -3.2, -1.7)
        street.rect(m, BAND, s + .3, s + 1.6, TOP + 2.0, TOP + 2.75, -1.68)
        box(m, street, ROOF, s - .25, s + 2.15, TOP + 2.95, TOP + 3.07, -3.45, -1.45)
    for s, high, wide in ((35.3, 1.0, .5), (44.0, 3.1, .07), (6.0, .2, .45)):
        m.beam(PIPE, street.p(s, TOP + 1.2, -2), street.p(s, TOP + 1.9 + high, -2), wide if m.full else max(wide, .2))
    if m.full:
        for k in range(21):
            m.beam(PIPE, street.p(.8 + 3.01 * k, TOP + 1.1, -.1), street.p(.8 + 3.01 * k, TOP + 1.85, -.1), .04)
        m.beam(PIPE, street.p(.5, TOP + 1.83, -.1), street.p(61.4, TOP + 1.83, -.1), .03)
    pipe(m, street, 61.6, TOP + 1.1, MID + 1.2)


def roof(m, ring, eave, pitch):
    """A hipped roof over four corners; the longer pair of sides is ring[0]-ring[1] and ring[2]-ring[3]."""
    half = ((ring[1][0] - ring[2][0]) ** 2 + (ring[1][1] - ring[2][1]) ** 2) ** .5 / 2
    long = ((ring[1][0] - ring[0][0]) ** 2 + (ring[1][1] - ring[0][1]) ** 2) ** .5
    d = [(ring[1][k] - ring[0][k]) / long for k in (0, 1)]
    a, b = ([(p[k] + q[k]) / 2 + d[k] * half * sign for k in (0, 1)]
            for p, q, sign in ((ring[0], ring[3], 1), (ring[1], ring[2], -1)))
    low, high = FLOOR + eave, FLOOR + eave + half * pitch
    up = lambda p, y: (p[0], y, p[1])
    for points in ((ring[0], ring[1], b, a), (ring[2], ring[3], a, b), (ring[1], ring[2], b), (ring[3], ring[0], a)):
        m.face(ROOF, [up(p, high if p in (a, b) else low) for p in points], UP)
        for lift in (0, -.07):                               # the edge of the slates over the cornice
            p, q = points[0], points[1]
            out = (q[1] - p[1], 0, p[0] - q[0])
            sign = 1 if out[0] * (p[0] - a[0]) + out[2] * (p[1] - a[1]) > 0 else -1
            if not lift:
                m.face(ROOF, [up(p, low), up(q, low), up(q, low - .07), up(p, low - .07)], tuple(sign * v for v in out))


def wing_roofs(m, sides):
    """Both wings under hipped roofs; where they meet the fourth storey they run into its walls."""
    south = [f for f in sides if near(f.a, 390.73, -978.87)][0]
    north = [f for f in sides if near(f.a, 437.29, -1063.92)][0]
    for f, depth, short in ((south, 17.5, 14.2), (north, 16.05, 14.43)):
        o, over, eave = .7, f.length + .7, MID + 1.16
        roof_wing(m, f, o, over, -depth - .7, -short - .7, eave, f is south)


def roof_wing(m, f, o, over, deep, short, eave, south):
    """One wing: the long eave in front, the ridge, the lower corner that the street end leaves at the back."""
    half = (o - deep) / 2
    y, ridge = eave, eave + half * .26
    back, step = (f.length - 19.5, f.length - 3.2) if south else (19.5, 3.9)
    p = lambda s, d, h: f.p(s, h, d)
    west, east = (-.7, over) if south else (over, -.7)       # ends away from the street and on it
    k = 1 if south else -1
    rw, re = p(west + k * half, o - half, ridge), p(east - k * half * .85, o - half, ridge)
    rear = p(back, deep, y)
    faces = [(p(west, o, y), p(east, o, y), re, rw), (p(west, deep, y), rw, p(west, o, y)),
             (p(east, o, y), re, p(east, short, y)),
             (p(west, deep, y), rear, re, rw), (rear, p(step, short, y), re),
             (p(step, short, y), p(east, short, y), re)]
    for points in faces:
        m.face(ROOF, list(points), UP)


def build(m, grade):
    sides = ring_walls(walls(WAY))
    lower_walls(m, grade, sides)
    street = [f for f in sides if near(f.a, 436.78, -996.23)][0]
    loft(m, street)
    wing_roofs(m, sides)
    pipe(m, street, 35.35, TOP + 1.1, -.6, (MID,))
    for f in sides:
        if near(f.b, 438.27, -1049.52):                      # the cream edge beside the north rain pipe
            f.rect(m, TRIM, f.length - .16, f.length - .01, 0, MID - .72, .025)
        if near(f.b, 440.74, -996.49):
            pipe(m, f, f.length - .25, MID + 1.1, -2.9)
        elif near(f.a, 438.27, -1049.52):
            pipe(m, f, .25, MID + 1.1, -.7)
    yard(m, grade, street)


SIGHTS = {'agrarian-university': Sight('Аграрно-технічний університет', WAY, build, replaces=(WAY,), reach=45)}
