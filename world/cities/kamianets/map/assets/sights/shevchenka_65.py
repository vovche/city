"""House at Shevchenka street 65, OpenStreetMap way 345899413. State of 2015 and 2016.

Which way: number 67 is mapped to the south (way 347270594), number 63 is way 800119825 to the north (see
shevchenka_63.py); this one lies between them. Two cameras fitted to its openings in a-shev-65/00 (May 2015) and 01
(May 2016) on the mapped front of 15.03 m give 1.0 m wide windows below, a street door of 1.67 x 3.23 m and storeys of
4 m, right for its age. Way 800119826, named in the task, lies 1.8 km away.

From the photographs: two storeys, five axes; the middle one stands a little forward, with a carved dark red double
door on two steps, a door-window over it, bare brick on its left and old whitewash on its right side; upper windows in
broad white trims, lower ones with black gratings on the left and white ones on the right; a brown tin canopy over the
left lower windows, a white cornice that steps round the corner strips, a low curved attic, a yellow gas pipe, a zinc
and a brown downpipe; a low annex with a sloping roof at the right; a garden with a dug bed, a rubble kerb with an old
moulded beam on it.
The terrain model is flat here; a pad lifts the ground at the house by half a metre, so that the garden falls to the
kerb. In the photograph the kerb is 10 m before the house, on the map the street begins at 6 m: the garden is
shortened.
guess: depth of the annex, the upper axes of the southern side beyond the second, the northern side, the back, the
roof.
Left out: number plates, chalk drawings, the satellite dish. Outline © OpenStreetMap contributors, ODbL.
"""
import math

from shevchenka_65_parts import (BRICK, BROWN, DARK, GAS, IRON, LEFT, LOW, LOWER, OCHRE, PALE, PATCH, SHEET, STEP,
                                 STONE, TIN, TOP, TRIM, UPPER, ZINC, Wall, attic, casement, cornice, door_window,
                                 grating, lattice, pipe, shade, street_door, trim, wall)
from shevchenka_65_yard import yard
from sight_kit import UP, Sight, keep_clear, old_roofs, walls

WAY = 345899413
GROUND = 77.35                                              # the pad of the terrain
ZERO = GROUND + .27
LONG, SPLIT = 15.03, 3.86                                   # the front, the line between the storeys
MID, STAND = (6.02, 9.12), .08                              # the middle axis and how far it stands forward
STRIP = .72                                                 # the strips at the corners of the upper storey
UPPERS = ((1.57, 2.78, 0), (4.0, 5.24, 1), (9.9, 11.14, 0), (12.32, 13.56, 1))
LOWERS = ((1.59, 2.66), (4.09, 5.14), (9.95, 11.01), (12.4, 13.46))


def upper(m, f, s0, s1, axes, o=0.0):
    """The upper storey between s0 and s1 with windows in white trims."""
    holes = [casement(m, f, a, b, 5.18, 7.3, o, small) for a, b, small in axes]
    for a, b, _ in axes:
        trim(m, f, a, b, 5.18, 7.3, o)
    wall(m, f, UPPER, s0, s1, SPLIT, 8.7, o, holes)


def front(m, f):
    a, b = MID
    upper(m, f, 0, a, UPPERS[:2])
    upper(m, f, b, LONG, UPPERS[2:])
    left = [casement(m, f, s, t, 1.16, 3.06) for s, t in LOWERS[:2]]
    right = [casement(m, f, s, t, 1.18, 3.23) for s, t in LOWERS[2:]]
    for s, t in LOWERS[:2]:
        trim(m, f, s, t, 1.16, 3.06, 0, shade(LEFT, 1.1), .12, .12, .03)
        lattice(m, f, s, t, 1.16, 3.06, -.05)
    for s, t in LOWERS[2:]:
        grating(m, f, s, t, 1.18, 3.23, -.05)
    wall(m, f, LEFT, 0, a, 0, SPLIT, 0, left)
    wall(m, f, LOWER, b, LONG, 0, SPLIT, 0, right)
    for s0, s1 in ((0, STRIP), (LONG - STRIP, LONG)):
        f.block(m, UPPER, s0 + (.002 if s0 else -.04), s1 + (.04 if s0 else 0), SPLIT + .02, 7.84, -.04, .045)
    f.block(m, PATCH, LONG - STRIP + .01, LONG + .03, 0, SPLIT - .01, -.04, .03)
    f.block(m, shade(UPPER, .95), b, LONG - STRIP, SPLIT + .1, SPLIT + .2, -.03, .07)
    middle(m, f, a, b)
    for s0, s1, mitre in ((0, a, (1, 0)), (b, LONG, (0, 1))):
        cornice(m, f, s0, s1, mitre)
    cornice(m, f, a, b, (0, 0), STAND)
    cornice(m, f, 0, STRIP, (1, 0), .045)
    cornice(m, f, LONG - STRIP, LONG, (0, 1), .045)
    attic(m, f, a)
    canopy(m, f)


def middle(m, f, a, b):
    """The middle axis: two doors one over the other, bare bricks and old whitewash round the lower one."""
    o, (s0, s1) = STAND, (6.7, 8.37)
    lower, high = street_door(m, f, s0, s1, 3.23, o), door_window(m, f, 6.92, 8.2, 4.13, 7.33, o)
    wall(m, f, BRICK, a, b, 0, SPLIT, o, [lower])
    wall(m, f, UPPER, a, b, SPLIT, 8.7, o, [high])
    for s, sign in ((a, -1), (b, 1)):
        m.face(UPPER, [f.p(s, 0, 0), f.p(s, 0, o), f.p(s, 8.7, o), f.p(s, 8.7, 0)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    f.block(m, PALE, s1 + .02, b - .02, .04, 3.5, o - .03, o + .022)
    f.block(m, shade(BRICK, .97), a + .5, b - .02, 3.52, SPLIT - .02, o - .03, o + .018)
    f.shape(m, OCHRE, [(s1 + .04, .1), (b - .1, .16), (b - .08, .5), (b - .26, .62), (b - .3, .86), (s1 + .16, .9),
                       (s1 + .05, .7)],
            o + .045, .03)
    if m.full:
        # the wedge over the door-window
        f.shape(m, UPPER, [(7.36, 7.35), (7.76, 7.35), (7.9, 7.79), (7.22, 7.79)], o + .03, .04)
    f.block(m, STEP, 6.45, 8.6, -1.2, -.02, -.1, .5)
    f.block(m, STEP, 6.35, 8.7, -1.2, -.15, -.1, .82)
    m.deck(.8, (*f.at(7.53, -.1), ZERO - .02), (*f.at(7.53, .5), ZERO - .02))


def canopy(m, f):
    """Ribbed brown tin over the left lower windows, past the corner of the house."""
    s0, s1, y0, y1, out = -.5, MID[0] - .01, 3.45, 3.84, .62
    top = [f.p(s0, y1, .01), f.p(s1, y1, .01), f.p(s1, y0, out), f.p(s0, y0, out)]
    m.face(SHEET, top, UP)
    m.face(SHEET, [(x, y - .035, z) for x, y, z in top], (0, -1, 0))
    m.face(SHEET, [f.p(s0, y0 - .035, out), f.p(s1, y0 - .035, out), f.p(s1, y0, out), f.p(s0, y0, out)], f.f.out)
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(SHEET, [f.p(s, y1 - .035, .01), f.p(s, y1, .01), f.p(s, y0, out), f.p(s, y0 - .035, out)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    if not m.full:
        return
    for k in range(33):
        s = s0 + .03 + (s1 - s0 - .06) * k / 32
        m.beam(shade(SHEET, 1.15), f.p(s, y1 + .005, .02), f.p(s, y0 + .005, out + .01), .035, .03)
    for s in (.12, 3.4, 5.9):
        m.beam(IRON, f.p(s, 3.1, .02), f.p(s, y0 - .02, out - .08), .035)


def side(m, f, axes, mitre=(1, 1), doors=(), low=LOWER, lower=None):
    """The other sides: the same storeys and white trims, plain walls. `lower`: axes of the ground storey."""
    half = .6
    upper(m, f, 0, f.length, [(s - half, s + half, k % 2) for k, s in enumerate(axes)])
    holes = [casement(m, f, s - .53, s + .53, 1.18, 3.2) for s in (axes if lower is None else lower)]
    for a, b in doors:
        if m.full:
            holes.append(f.hole(a, b, .14, 2.3, back=BROWN, deep=.18))
            f.block(m, STEP, a - .2, b + .2, -1, .12, 0, .7)
            for y0, y1 in ((.3, 1.05), (1.2, 2.1)):
                f.block(m, shade(BROWN, 1.3), a + .14, b - .14, y0, y1, -.18, -.14)
            m.deck((b - a) / 2, (*f.at((a + b) / 2, -.1), ZERO + .12), (*f.at((a + b) / 2, .7), ZERO + .12))
        else:
            f.block(m, BROWN, a, b, 0, 2.2, -.05, .03)
    wall(m, f, low, 0, f.length, 0, SPLIT, 0, holes)
    f.block(m, shade(UPPER, .95), .01, f.length - .01, SPLIT + .1, SPLIT + .2, -.03, .05)
    cornice(m, f, 0, f.length, mitre)


def annex(m, f):
    """The low annex at the right: blank dark plaster, a broad fascia under a roof that falls away from the house."""
    s0, s1, deep, near = LONG + .01, 18.6, 6.0, -.06
    ring = [f.at(*q) for q in ((s0, near), (s1, near), (s1, -deep), (s0, -deep))]
    box = [Wall(a, b, ZERO) for a, b in zip([ring[0], ring[1], ring[2]], [ring[1], ring[2], ring[3]])]
    for k, w in enumerate(box):
        hole = [casement(m, w, 2.2, 3.4, 1.1, 2.3)] if k == 1 else []
        wall(m, w, PATCH, 0, w.length, LOW, 3.2, 0, hole)
    slope = lambda s: 4.27 - (s - s0) * .125
    end = s1 + .55
    f.shape(m, DARK, [(s0, 3.12), (s1 + .02, 3.12), (s1 + .02, slope(s1)), (s0, slope(s0))], near + .09, deep + .12)
    for y, mat in ((.0, TRIM), (.09, TIN)):
        f.shape(m, mat, [(s0, slope(s0) + y), (end, slope(end) + y), (end, slope(end) + y + .085),
                         (s0, slope(s0) + y + .085)],
                near + .18, deep + .3)
    if m.full:
        f.tube(m, GAS, [(s0, 3.05, near + .06), (s1, 3.05, near + .06)], .035)
    for w in box:
        w.solid(m, 0, w.length, LOW, 4)


def roof(m, ring):
    """Low hipped tin roofs over both arms of the plan (guess); their rusty edge hangs out over the cornice."""
    west, short, inner, step, east, north = ring
    share = math.dist(west, short) / math.dist(north, east)
    arms = [west, short, tuple(north[k] + (east[k] - north[k]) * share for k in (0, 1)), north], [
        north, east, step, tuple(north[k] + step[k] - east[k] for k in (0, 1))]
    for k, part in enumerate(arms):
        r = old_roofs.Roof(part, [(0, 0), (30, 8.1)], .44)
        for _, face in r.faces():
            m.face(TIN, [(x, ZERO + TOP - .012 * k + y, z) for x, y, z in face], UP)
        out = r.outline()
        for a, b in zip(out, out[1:] + out[:1]):
            e = Wall(a, b, ZERO)
            y = TOP - .44 * .27 - .012 * k
            m.face(SHEET, [e.p(0, y - .07), e.p(e.length, y - .07), e.p(e.length, y), e.p(0, y)], e.f.out)
        m.lid(SHEET, out, ZERO + TOP - .44 * .27 - .07 - .012 * k, (0, -1, 0))


def plinth(m, sides, f):
    """Dark dressed stones under the walls."""
    for k, w in enumerate(sides):
        last = k == len(sides) - 1
        spans = ((-.06, 6.44), (8.61, w.length + .06)) if w is f else ((0 if k in (2, 3) else -.055,
                                                                        w.length + (0 if k in (1,) else .055)),)
        for a, b in spans:
            w.block(m, STONE, a, b, LOW, -.02, -.3, .06 - .001 * k)
        if last and m.full:
            for j in range(18):
                a = 8.75 + j * .35 if j < 18 else 0
                w.block(m, shade(STONE, 1 + .12 * ((j * 5) % 3 - 1)), a, a + .335, -.24, -.03, 0, .075)


def pipes(m, f):
    pipe(m, f, .12, ZINC, TOP - .1, -.25, .2)
    pipe(m, f, LONG - .1, BROWN, TOP - .1, -.25)
    if m.full:
        f.tube(m, GAS, [(MID[0] + .05, 3.8, STAND + .07), (MID[1] + .05, 3.8, STAND + .07),
                        (LONG - .2, 3.74, STAND + .05)], .04)
        f.block(m, 'metal_painted__8f979c', 5.5, 5.72, .95, 1.32, 0, .09)                      # a letter box


def build(m, grade):
    ring = walls(WAY)
    corner = lambda x, z: min(ring, key=lambda p: math.dist(p, (x, z)))
    f = Wall(corner(461.2, 620.8), corner(460.3, 635.8), ZERO)
    k = ring.index(f.f.b)
    line = ring[k:] + ring[:k]
    # south, notch, notch, east, north, front
    sides = [Wall(a, b, ZERO) for a, b in zip(line, line[1:] + line[:1])]
    south, notch, step, east, north, front_wall = sides
    front(m, front_wall)
    side(m, south, (2.6, 5.5, 9.6, 12.9, 16.6), lower=(9.6, 12.9, 16.6))
    side(m, notch, (3.8,), (1, 0), ((1.2, 2.2),))
    side(m, step, (2.8,), (0, 1))
    side(m, east, (2.2, 5.3), (1, 1))
    side(m, north, (2.4, 6.2, 10.0, 13.8, 17.6, 21.6), low=LEFT, doors=((7.6, 8.6),))
    plinth(m, sides, front_wall)
    annex(m, front_wall)
    roof(m, line)
    pipes(m, front_wall)
    yard(m, front_wall, grade)
    for w in sides:
        w.solid(m, 0, w.length, LOW, 8)
    keep_clear(m, grade, [front_wall.at(*q) for q in ((-3.5, .3), (19, .3), (19, 5.4), (-3.5, 5.4))])


SIGHTS = {'shevchenka-65': Sight('Будинок на вулиці Шевченка, 65', WAY, build, replaces=(WAY,), reach=30)}
