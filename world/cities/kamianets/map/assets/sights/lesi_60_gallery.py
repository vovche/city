"""The gallery on the north side of the mansion on Lesi Ukrainky street 60: fluted columns, parapet with iron wheels."""
import math

from lesi_60_kit import PINK, SMALL, TAR, WHITE, Hole, Side, Z, console, curl, ribbon
from sight_kit import UP

LOW = 5.0                                                   # eaves of the wing
FLUTE = 'plaster_worn__b58d88'                              # the shade of the grooves
RUSTY, NICHE = 'metal_painted__9a8878', 'plaster_worn__544b44'
HALF, BACKWARD = .32, .33                                   # half width of a column, its axis behind the wall line


def column(m, f, s, all_round=False):
    """A square pier, fluted on the sides that are seen, with a leafy head that spreads to 1.4 of its width."""
    f.block(m, PINK, s - HALF - .06, s + HALF + .06, .98, 1.14, -.72, .06)
    f.block(m, FLUTE if m.full else PINK, s - HALF, s + HALF, 1.1, 3.84, -.65, -.01)
    f.block(m, WHITE, s - .45, s + .45, 4.32, 4.47, -BACKWARD - .45, -BACKWARD + .45)
    if not m.full:
        f.block(m, WHITE, s - .4, s + .4, 3.8, 4.34, -BACKWARD - .4, -BACKWARD + .4)
        return
    c, n = f.at(s, -BACKWARD), f.n
    for u in (f.d, n, (-f.d[0], -f.d[1]), (-n[0], -n[1])):
        g = Side((c[0] - u[0], c[1] - u[1]), (c[0] + u[0], c[1] + u[1]), -1.0)
        if g.n[0] * f.n[0] + g.n[1] * f.n[1] < -.9 and not all_round:
            capital(m, g, leafy=False)
            continue
        for x in (-.2175, -.0725, .0725, .2175):
            g.block(m, PINK, x - .052, x + .052, 1.2, 3.78, .3, .352, back=False)
        capital(m, g)


def capital(m, g, leafy=True):
    """One side of the head: a spreading bell, a fan of leaves and a curl under the corner of the slab."""
    bell = ((3.8, .36), (3.87, .36), (3.9, .335), (4.1, .35), (4.33, .41))
    for (y0, a), (y1, b) in zip(bell, bell[1:]):
        m.face(WHITE, [g.p(-a, y0, a), g.p(a, y0, a), g.p(b, y1, b), g.p(-b, y1, b)], (g.out[0], (a - b) * 2, g.out[2]))
    m.face(WHITE, [g.p(-.36, 3.8, .36), g.p(.36, 3.8, .36), g.p(.31, 3.8, .31), g.p(-.31, 3.8, .31)], (0, -1, 0))
    m.beam(WHITE, g.p(.34, 3.92, .34), g.p(.45, 4.2, .45), .13)
    m.beam(WHITE, g.p(.45, 4.2, .45), g.p(.37, 4.31, .37), .11)
    if not leafy:
        return
    for a in (-66, -33, 0, 33, 66):
        c, d = math.sin(math.radians(a)), math.cos(math.radians(a))
        long, wide = .43 - .1 * abs(c), .085
        def pt(t, w, o):
            return g.p(c * long * t + d * w, 3.91 + d * long * t - c * w, .345 + o)
        root, tip, ridge = pt(0, 0, .02), pt(1, 0, .09), pt(.62, 0, .13)
        for w in (-wide, wide):
            edge = pt(.6, w, .045)
            m.face(WHITE, [root, edge, ridge], (g.out[0] + g.d[0] * w, 0, g.out[2] + g.d[1] * w))
            m.face(WHITE, [edge, tip, ridge], (g.out[0] + g.d[0] * w, 0, g.out[2] + g.d[1] * w))


def grille(m, f, s, free):
    """An arched opening of the parapet with a wheel of iron: a shallow niche, or a view through where it is `free`."""
    if m.full:
        line = lambda pts, o=-.12, w=.035: ribbon(m, RUSTY, f, pts, o, w, back=free)
        line(curl(s, .39, .29, 0, 360, 14), w=.06)
        line(curl(s, .39, .16, 0, 360, 8), -.115, .025)
        for a in (0, 90, 45, 135):
            c, q = math.cos(math.radians(a)), math.sin(math.radians(a))
            line([(s - .27 * c, .39 - .27 * q), (s + .27 * c, .39 + .27 * q)], -.11 - a / 9e3, .035 if a % 90 == 0 else .02)
        for k in (-1, 1):
            line([(s + k * a, y) for a, y in ((.3, .52), (.42, .56), (.52, .5), (.55, .38), (.48, .3), (.4, .35), (.43, .43))])
            line([(s + k * a, y) for a, y in ((.3, .24), (.42, .13), (.55, .12), (.64, .2), (.65, .36))])
            line([(s + k * a, y) for a, y in ((.36, .07), (.5, .2), (.62, .24))], -.115, .025)
        line([(s - .7, .08), (s + .7, .08)], -.118, .04)
    return Hole(s, .05, 1.4, .72, arch=.5 if m.full else 0, back='open' if m.full and free else NICHE, deep=.4 if free else .22)


def gallery_front(m, f, s0, s1, places, foot, free, first=0):
    """Parapet with arched openings (seen through from `free` on), columns and the beam under the eaves of the wing."""
    f.wall(m, TAR, s0 - .06, s1 + .06, foot, 0, .06)
    m.face(TAR, [f.p(s0, 0, 0), f.p(s1, 0, 0), f.p(s1, 0, .06), f.p(s0, 0, .06)], UP)
    holes = [grille(m, f, (a + b) / 2, (a + b) / 2 > free) for a, b in zip(places, places[1:])]
    f.wall(m, PINK, s0, s1, 0, .94, holes=holes, edge=PINK)
    f.block(m, PINK, s0, s1, .9, .99, -.42, .07)
    back = Side(f.at(s1, -.4), f.at(s0, -.4))
    back.wall(m, PINK, 0, s1 - s0, 0, .92, edge=PINK,
              holes=[Hole(s1 - h.s, h.y, h.w, h.h, h.arch, 'open', 0) for h in holes if h.back == 'open'])
    for k, s in enumerate(places[first:], first):
        column(m, f, s, all_round=k == len(places) - 1 and not first)
    f.block(m, WHITE, s0, s1, 4.45, LOW + .02, -.6, .0)
    if m.full:
        f.block(m, WHITE, s0, s1, 4.6, 4.68, -.05, .05, back=False)
        for a, b in zip(places, places[1:]):                # sunk fields of the beam between the brackets
            f.block(m, WHITE, a + .3, b - .3, 4.74, 4.92, -.05, .03, back=False)
    for s in places:
        console(m, f.at(s, 0), f.n, LOW, .62, .2, .5, SMALL, flower=False)
    m.solid(f.at(s0, -.2), f.at(s1, -.2), .25, Z + foot, Z + 4.5)
