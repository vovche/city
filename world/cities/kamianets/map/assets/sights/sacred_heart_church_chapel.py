"""The old chapel beside the church: yellow, with white trim, four gables, a grey tent and a small brown onion.

Photographs 02 and 05 (2016, 2017): the front looks EAST into the yard, an iron door stands open before a grille and a
painted figure in blue. 04: the south side has the same white portal with a window, the west side is plain. The size is
taken from the door, about 2.3 m high: 2.35 m square, 5.7 m to the top of the cross. guess: the north side is plain.
"""
import math

from nevsky_parts import arc, bar, collar
from sacred_heart_church_parts import at, band, brick, east, ring, west, Flank
from sight_kit import Hole, ball, bush, cross, lathe

U, V, R = 34.2, 12.0, 1.17                                        # its middle, half its width
YELLOW, WHITE, ZINC = 'plaster_worn__e2d277', 'plaster_worn__eeeef0', 'roof_seam__8f979c'
SCALES, RUST, IRON = 'roof_slate__77736d', 'metal_painted__5a322c', 'metal_painted__232428'
EAVE, PEAK = 2.95, 4.1


def chapel(m, grade):
    y = max(grade(*at(U + a, V + b)) for a in (-R, R) for b in (-R, R)) + .06
    low = y - 1.4
    side, north = Flank(1), Flank(-1)
    fronts = ((east(U - R, V + R, V - R), 'door'), (side.wall(U - R, U + R, V + R), 'window'),
              (west(U + R, V - R, V + R), ''), (north.wall(U - R, U + R, R - V), ''))
    for f, kind in fronts:
        holes = [Hole(0, y + .04, .88, 2.3, .44, back='plaster_worn__b9ad78', deep=.95)] if kind == 'door' else \
            [Hole(0, y + 1.42, .62, 1.0, .31, back='glass__2b3036', deep=.2)] if kind else []
        f.wall(m, YELLOW, -R, R, low, y + EAVE, 0, holes)
        gable(m, f, y)
        if m.full:
            blocks(m, f, y, low, kind)
        trim(m, f, y, kind)
        if kind:
            portal(m, f, y, low, kind == 'door')
    tent(m, y)
    door(m, fronts[0][0], y)
    window_wall(m, fronts[1][0], y)
    m.solid(at(U - R + .1, V), at(U + R, V), R, low, y + 4)
    if m.full:
        rail(m, fronts[0][0], grade)
        bowl(m, fronts[0][0].at(-1.65, 1.0), grade)
        bush(m, at(U - .6, V + 2.9), 2.0)


def gable(m, f, y):
    """A steep gable with a white raking cornice, zinc on top, a frieze of small arches hanging under it."""
    f.shape(m, YELLOW, [(-R, y + EAVE), (R, y + EAVE), (0, y + PEAK)], 0)
    w, e = R + .16, y + EAVE - .14
    p = y + PEAK + .02
    for k in (-1, 1):
        n = (f.d[0] * k, 1.0, f.d[1] * k)
        m.face(ZINC, [f.p(k * w, e + .12, .2), f.p(0, p + .12, .2), f.p(0, p + .12, -R), f.p(k * w, e + .12, .16)], n)
        m.face(ZINC, [f.p(k * w, e + .07, .2), f.p(0, p + .07, .2), f.p(0, p + .12, .2), f.p(k * w, e + .12, .2)],
               f.out)
        slope = [(k * w, e - .08), (0, p - .1), (0, p + .07), (k * w, e + .07)]
        f.shape(m, WHITE, slope, .15, .15)
        for j in range(8) if m.full else ():
            s = k * (.08 + j * .145)
            top = p - .08 - (p - e) * abs(s) / w
            brick(m, WHITE, f, s - .022, s + .022, top - .27, top, .05)
            t = s + k * .0725
            up = p - .08 - (p - e) * abs(t) / w
            band(m, f, WHITE, [(t + a, h) for a, h in arc(.05, up - .16, .05, 4)],
                 [(t + a, h) for a, h in arc(.075, up - .16, .14, 4)],
                 .045, close=False)


def blocks(m, f, y, low, kind):
    """Large blocks in courses of .3 m, joints 2.5 cm deep, the upright ones staggered. The portal stays free."""
    high, n = .3, 3
    free = lambda h: 0 if not kind or h > 2.98 else .93 if h < 2.28 else max(0, (2.98 - h) * 1.25 + .1)
    for row in range(-2, 13):
        h0, h1 = max(low - y, row * high), (row + 1) * high
        reach = min(R, (PEAK - .42 - h1) / (PEAK - EAVE) * (R + .1))
        if reach < .2 or h1 - h0 < .1:
            continue
        shift = .5 if row % 2 else 0
        joints = ((k + shift) * 2 * R / n - R for k in range(n + 1))
        cuts = [-reach, *(s for s in joints if abs(s) < reach - .12), reach]
        for a, b in zip(cuts, cuts[1:]):
            gap = free(h0)
            for s0, s1 in ((a, min(b, -gap)), (max(a, gap), b)) if gap else ((a, b),):
                if s1 - s0 > .1:
                    brick(m, YELLOW, f, s0 + (.011 if s0 > -R else 0), s1 - (.011 if s1 < R else 0), y + h0 + .011,
                          y + h1 - .011, .025, 0, h0 > 1.4)


def trim(m, f, y, kind):
    """White string courses at sill height and over the plinth, broken by the portal."""
    spans = ((-R, -.92), (.92, R)) if kind else ((-R - .04, R + .04),)
    for a, b in spans:
        f.block(m, WHITE, a, b, y + 1.36, y + 1.43, -.02, .05)
        f.block(m, WHITE, a, b, y + .5, y + .6, -.02, .07)
        f.block(m, WHITE, a, b, y + .02, y + .1, -.02, .05)


def portal(m, f, y, low, tall):
    """A white portal of two turned columns, piers and a pointed roof round an arch."""
    for k in (-1, 1):
        s = k * .74
        f.block(m, WHITE, s - .19, s + .19, low, y + .42, -.02, .32)
        f.block(m, WHITE, s - .15, s + .15, y + .42, y + .52, -.02, .29)
        lathe(m, WHITE, f.at(s, .15), y + .52, [(.13, 0), (.08, .1), (.13, .2), (.125, .28), (.08, .6), (.1, .64),
                                                (.08, .68), (.14, .8)], 12)
        f.block(m, WHITE, s - .15, s + .15, y + 1.32, y + 2.18, -.02, .29)
        f.block(m, WHITE, s - .2, s + .2, y + 2.18, y + 2.28, -.02, .34)
    r, spring = (.55, y + 1.9) if tall else (.42, y + 2.1)
    curve = arc(r, spring, r, 12 if m.full else 6)
    face = [(-.59, spring), *curve, (.59, spring), (.94, y + 2.28), (0, y + 3.02), (-.94, y + 2.28)]
    if not tall:
        face = [(-.59, y + 2.1), *curve[0:], (.59, y + 2.1), (.94, y + 2.28), (0, y + 3.02), (-.94, y + 2.28)]
    f.shape(m, WHITE, face[::-1], .24, .24)
    if m.full:
        for j in range(1, 8):                                    # joints of the arch stones
            a = math.pi * j / 8
            c, d = math.cos(a), math.sin(a)
            reach = min(.3, (.86 - (spring + r * d - y - 2.12) * 1.15) * .4)
            m.beam('plaster_worn__c4c6cc', f.p((r + .05) * c, spring + (r + .05) * d, .24),
                   f.p((r + .05 + max(.08, reach)) * c, spring + (r + .05 + max(.08, reach)) * d, .24), .02, .012)
    for k in (-1, 1):
        a, b = (k * 1.06, y + 2.27), (0, y + 3.1)
        n = (f.d[0] * k, 1.0, f.d[1] * k)
        m.beam(WHITE, f.p(k * 1.0, y + 2.25, .19), f.p(0, y + 3.03, .19), .38, .1)
        m.face(ZINC, [f.p(a[0], a[1] + .08, .42), f.p(0, b[1] + .08, .42), f.p(0, b[1] + .08, 0),
                      f.p(a[0], a[1] + .08, 0)], n)
        m.face(ZINC, [f.p(*a, .42), f.p(*b, .42), f.p(0, b[1] + .08, .42), f.p(a[0], a[1] + .08, .42)], f.out)
    f.block(m, WHITE, -.17, .17, y + 2.95, y + 3.22, -.02, .3)
    f.block(m, ZINC, -.22, .22, y + 3.22, y + 3.27, -.02, .36)
    if tall and m.full:                                          # a small praying angel on the top
        angel(m, f, y + 3.27)


def angel(m, f, y, s=0.0, o=.18, size=1.0, mat='stone_plinth__b9b4a8'):
    c = f.at(s, o)
    lathe(m, mat, c, y, [(q * size, h * size) for q,
                         h in ((.14, 0), (.14, .05), (.09, .08), (.07, .25), (.085, .36), (.03, .43))], 8)
    ball(m, mat, (c[0], y + .48 * size, c[1]), .055 * size, 8)
    for k in (-1, 1):
        pts = [(s + k * .03 * size, y + .24 * size), (s + k * .17 * size, y + .16 * size),
               (s + k * .2 * size, y + .42 * size),
               (s + k * .1 * size, y + .46 * size)]
        f.shape(m, mat, pts if k > 0 else pts[::-1], o - .05 * size, .03 * size)


def kneeling(m, f, y, mat):
    """An angel on one knee in profile, hands together, a long wing behind."""
    p = f.p
    m.beam(mat, p(-.16, y + .06, 0), p(.12, y + .06, 0), .16, .12)
    m.beam(mat, p(.1, y + .08, .05), p(.14, y + .27, .05), .11)
    m.beam(mat, p(-.1, y + .15, .02), p(.17, y + .27, .05), .14)
    lathe(m, mat, f.at(-.06, 0), y + .1, [(.13, 0), (.12, .14), (.1, .26), (.13, .4), (.05, .47)], 10)
    x, h, z = p(-.02, y + .66)
    ball(m, mat, (x, h, z), .085, 8)
    for o in (-.1, .1):
        m.beam(mat, p(-.06, y + .48, o), p(.06, y + .35, o * .9), .07)
        m.beam(mat, p(.06, y + .35, o * .9), p(.13, y + .47, 0), .06)
        wing = [(-.1, y + .3), (-.12, y + .58), (-.22, y + .66), (-.33, y + .55), (-.34, y + .2), (-.27, y + .02),
                (-.2, y + .15)]
        f.shape(m, mat, wing[::-1], o * .6 + .02, .04)


def door(m, f, y):
    """Two iron leaves with round tops standing open, a grille, the figure in the dark."""
    if not m.full:
        f.wall(m, 'plain__1b1c20', -.44, .44, y + .04, y + 2.2, .05)
        return
    for k in (-1, 1):
        g = (lambda a, h, t: (*f.at(k * (.47 + t), .02 + a)[:1], h, f.at(k * (.47 + t), .02 + a)[1]))
        line = [(0, y + .06), (.44, y + .06), (.44, y + 1.92), (.36, y + 2.1), (.2, y + 2.26), (0, y + 2.34)]
        for t, sign in ((0, -k), (.045, k)):
            m.face(IRON, [g(a, h, t) for a, h in line], (f.d[0] * sign, 0, f.d[1] * sign))
        for (a, h), (b, q) in zip(line, line[1:] + line[:1]):
            m.face(IRON, [g(a, h, 0), g(b, q, 0), g(b, q, .045), g(a, h, .045)],
                   (f.n[0] * (q - h) + 1e-6, a - b, f.n[1] * (q - h)))
        for h0, h1 in ((.2, .75), (.85, 1.3), (1.4, 1.85)):
            m.beam('metal_painted__34363c', g(.09, y + h0, -.01), g(.09, y + h1, -.01), .025)
            m.beam('metal_painted__34363c', g(.36, y + h0, -.01), g(.36, y + h1, -.01), .025)
    for j in range(-3, 4):
        s = j * .125
        m.beam(IRON, f.p(s, y + .05, -.12), f.p(s, y + (1.65 if j else 2.3), -.12), .022)
    for h in (.32, 1.5, 1.66):
        m.beam(IRON, f.p(-.43, y + h, -.12), f.p(.43, y + h, -.12), .022)
    for k in (-1, 1):
        curl = [(k * (.2 + .13 * (1 - t / 14) * math.cos(t * .7)), y + 1.92 + .15 * (1 - t / 14) * math.sin(t * .7))
                for t in range(11)]
        bar(m, IRON, [f.p(s, h, -.12) for s, h in curl], .02)
    f.block(m, 'plain__2f5288', -.3, .3, y + .05, y + .42, -.8, -.3)
    c = f.at(0, -.52)
    lathe(m, 'plain__2f6f9c', c, y + .42, [(.19, 0), (.2, .1), (.17, .5), (.2, .85), (.16, 1.02), (.07, 1.1)], 12)
    lathe(m, 'plain__e6e4dc', f.at(0, -.44), y + .43, [(.13, 0), (.11, .5), (.12, .8), (.02, .95)], 10)
    ball(m, 'plain__b98d6e', (c[0], y + 1.62, c[1]), .085, 8)
    lathe(m, 'wood_planks__4c2f22', f.at(0, -.55), y + 1.53, [(.09, 0), (.1, .1), (.06, .19), (.01, .21)], 8)
    for s, mat in ((-.24, 'plain__93392f'), (.26, 'plain__d9cfa0')):
        lathe(m, WHITE, f.at(s, -.03), y + .05, [(.05, 0), (.03, .04), (.06, .22)], 8)
        lathe(m, mat, f.at(s, -.03), y + .27, [(.05, 0), (.1, .07), (.07, .15), (.01, .18)], 7)


def window_wall(m, f, y):
    """Under the window of the south side a sunk panel with a rosette."""
    if not m.full:
        return
    for s0, s1, h0, h1 in ((-.5, .5, 1.3, 1.4), (-.5, .5, .62, .7), (-.5, -.42, .7, 1.3), (.42, .5, .7, 1.3)):
        f.block(m, WHITE, s0, s1, y + h0, y + h1, -.02, .08)
    f.shape(m, WHITE, [(.1 * math.cos(a), y + 1.0 + .1 * math.sin(a))
                       for a in (2 * math.pi * k / 12 for k in range(12))], .06, .08)
    for k in range(1, 4):
        m.beam(IRON, f.p(-.31, y + 1.42 + k * .2, -.08), f.p(.31, y + 1.42 + k * .2, -.08), .018)
    for s in (-.15, 0, .15):
        m.beam(IRON, f.p(s, y + 1.43, -.08), f.p(s, y + 2.35, -.08), .018)
    band(m, f, WHITE, arc(.31, y + 2.11, .31, 10), arc(.38, y + 2.11, .38, 10), .06, close=False)


def tent(m, y):
    square = lambda r: ring((U - r, V - r), (U + r, V - r), (U + r, V + r), (U - r, V + r))
    collar(m, SCALES, square(.27), square(1.12), y + 3.02, y + 4.62, 1)
    collar(m, RUST, square(.24), square(.34), y + 4.6, y + 4.7, 1)
    collar(m, RUST, square(.27), square(.34), y + 4.6, y + 4.58, -1)
    c = at(U, V)
    n = 8
    lathe(m, RUST, c, y + 4.66, [(.23, 0), (.17, .1), (.17, .4), (.24, .45), (.22, .5)], n)
    for k in range(n) if m.full else ():
        a = math.pi * (2 * k + 1) / n
        p = lambda r, h, t=0: (c[0] + r * math.cos(a) - t * math.sin(a), y + h,
                               c[1] + r * math.sin(a) + t * math.cos(a))
        for t in (-.035, .035):
            m.beam(WHITE, p(.165, 4.8, t), p(.165, 5.0, t), .014)
        m.beam(WHITE, p(.165, 5.01, -.04), p(.165, 5.01, .04), .014)
    lathe(m, RUST, c, y + 5.14, [(.14, 0), (.24, .1), (.25, .2), (.19, .32), (.07, .41), (.04, .46)], 14)
    cross(m, c, y + 5.56, .5, RUST, (0.0, 1.0))


def rail(m, f, grade):
    """The low rail for kneeling before the door, painted sea green."""
    y = grade(*f.at(0, .95)) + .03
    mat = 'wood_planks__3f8f86'
    f.block(m, mat, -.95, .95, y + .62, y + .67, .92, 1.04)
    f.block(m, mat, -.95, .95, y + .06, y + .11, .85, 1.1)
    for s in (-.88, 0, .88):
        f.block(m, mat, s - .025, s + .025, y - .1, y + .63, .95, 1.0)


def bowl(m, c, grade):
    """A white fluted bowl on a foot with yellow flowers."""
    y = grade(*c)
    lathe(m, WHITE, c, y - .05, [(.27, 0), (.13, .28), (.17, .34), (.36, .55), (.4, .68), (.35, .66)], 16)
    lathe(m, 'plain__55703a', c, y + .58, [(.34, 0), (.2, .1), (.02, .14)], 10)
    for k in range(5):
        ball(m, 'plain__d8b93c', (c[0] + .18 * math.cos(k * 2.4), y + .72, c[1] + .18 * math.sin(k * 2.4)), .035, 5)
