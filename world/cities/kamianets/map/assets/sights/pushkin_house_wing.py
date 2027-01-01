"""The low older wing of the People's House: the wall to the street with three gables and cut corners (a-shev-20/00-03)."""
import math

from boys_gymnasium_kit import quad, tube
from commercial_bank_parts import Side, slab
from pushkin_house_parts import (CREAM, IRON, PIPE, ROOF, ROSE, RUBBLE, SILL, gable, parapet, rows, run, teeth, voussoirs)
from pushkin_house_windows import Round, arched, border, square

EAST, SOUTH = 29.05, 5.32                            # the mapped corner; the front block begins at SOUTH
CUT_E, CUT_W = [(EAST, 1.77), (27.0, 0)], [(2.0, 0), (0, 1.75)]
PIERS = ((19.25, 16.31), (12.17, 9.23))              # the two gabled piers beside the middle window
FOOT, BASE, SILL_Y, STRING, EAVE = 1.37, 2.72, 3.14, 8.1, 9.2
CORNICE = [(0, 8.42), (.1, 8.5), (.13, 8.62), (.4, 8.74), (.44, 8.95), (.55, 9.08), (0, 9.1)]
EDGE = [(0, 9.08), (.68, 9.08), (.68, 9.16), (0, 9.32)]
BELT = [(0, 8.0), (.08, 8.04), (.1, 8.16), (0, 8.21)]
LOWER = [(.0, FOOT), (.07, FOOT), (.07, 2.62), (0, BASE)]
WEST_END = 33.31


def foot(m, path, low, top=FOOT, o=.04):
    run(m, RUBBLE, path, [(o, low), (o, top), (0, top + .01)])


def crown(m, path):
    """The string, the cornice and the metal edge that the wing and the bay beyond the portico share."""
    run(m, CREAM, path, BELT)
    run(m, ROSE, path, CORNICE)
    run(m, ROOF, path, EDGE)


def pilaster(m, f, a, b):
    """A flat rose pilaster between two arches, with a cushion foot and a moulded head."""
    slab(m, f, ROSE, a, b, SILL_Y + .3, 6.0, .06)
    if m.full:
        for grow, y0, y1, o in ((.03, SILL_Y + .1, SILL_Y + .3, .1), (.02, 5.7, 5.78, .1), (.02, 6.0, 6.1, .1), (.04, 6.1,
                6.24, .13)):
            slab(m, f, ROSE, a - grow, b + grow, y0, y1, o)


def slope_sill(m, f, s, half, y0=BASE - .04, y1=SILL_Y):
    """A dark metal sheet that falls from the opening to the base."""
    if m.full:
        m.face(SILL, [f.p(s - half, y0, .14), f.p(s + half, y0, .14), f.p(s + half, y1, .02), f.p(s - half, y1, .02)],
               (f.out[0], .3, f.out[2]))
        for k in (-1, 1):
            m.face(SILL, [f.p(s + k * half, y0, 0), f.p(s + k * half, y0, .14), f.p(s + k * half, y1, .02), f.p(s + k * half,
                    y1, 0)],
                   (f.d[0] * k, 0, f.d[1] * k))
    quad(m, f, SILL, s - half, s + half, y0 - .05, y0, .14)


def side_part(m, f, low, window, niche, ends):
    """A window and a blind arch under wedge stones; `ends`: the strips of drawn courses beside them."""
    holes = [arched(m, f, window, SILL_Y, 1.75, 3.96), Round(niche, SILL_Y, 1.9, 3.96, back=CREAM, deep=.2)]
    first, second = sorted((window, niche))
    f.panel(m, CREAM, 0, f.length, low, EAVE, holes, edge=CREAM)
    halves = {window: .875, niche: .95}
    for s in (window, niche):
        voussoirs(m, f, s, SILL_Y + 3.96 - halves[s], halves[s] + .04)
        slope_sill(m, f, s, halves[s] + .1)
    pilaster(m, f, first - halves[first] - .4, first - halves[first] - .04)
    pilaster(m, f, first + halves[first] + .08, second - halves[second] - .08)
    pilaster(m, f, second + halves[second] + .04, second + halves[second] + .4)
    for a, b in ends:
        rows(m, f, CREAM, a, b, BASE + .02, 8.0, .53, .03)


def street(m, low):
    """Seen from the street: cut corner, window, blind arch, pier, great arch, pier, blind arch, window, cut corner."""
    at = lambda u: 27.0 - u
    f = Side((27.0, 0), (19.25, 0))
    side_part(m, f, low, at(24.6), at(21.77), ((0, 1.05), (6.62, 7.7)))
    g = Side((9.23, 0), (2.0, 0))
    side_part(m, g, low, 9.23 - 4.3, 9.23 - 7.0, ((0, .8), (6.32, 7.2)))
    for a, b in (CUT_E, CUT_W):
        cut = Side(a, b)
        cut.panel(m, CREAM, 0, cut.length, low, EAVE)
        rows(m, cut, CREAM, .02, cut.length - .02, BASE + .02, 8.0, .53, .03)
    middle(m, low)


def middle(m, low):
    """Two piers with gables and the higher wall between them; everything stands 12 cm forward."""
    f = Side((19.25, -.12), (9.23, -.12))
    at = lambda u: 19.25 - u
    mid = at(14.24)
    a, b, c, d = 0, at(16.31), at(12.17), f.length
    f.panel(m, CREAM, a, b, low, 11.0)
    f.panel(m, CREAM, c, d, low, 11.0)
    f.panel(m, CREAM, b, c, low, 12.1, [arched(m, f, mid, SILL_Y, 1.94, 3.96)], o=-.06, edge=CREAM)
    for s, k, back, high in ((a, -1, 2.4, 11.0), (b, 1, 2.4, 11.0), (c, -1, 2.4, 11.0), (d, 1, 2.4, 11.0), (b, -1, 3.0,
            12.1), (c, 1, 3.0, 12.1)):
        foot_y = low if high < 12 or not m.full else 10.5
        if high < 12 and s in (b, c):                    # the thin side towards the great arch
            back = .06
        m.face(CREAM, [f.p(s, y, o) for y, o in ((foot_y, 0 if high < 12 else -.06), (foot_y, -back), (high, -back),
                                                 (high, 0 if high < 12 else -.06))], (f.d[0] * k, 0, f.d[1] * k))
    m.face(CREAM, [f.p(b, 11.03, -2.4), f.p(a, 11.03, -2.4), f.p(a, 9, -2.4), f.p(b, 9, -2.4)], (0, 0, 1))
    m.face(CREAM, [f.p(d, 11.03, -2.4), f.p(c, 11.03, -2.4), f.p(c, 9, -2.4), f.p(d, 9, -2.4)], (0, 0, 1))
    m.face(CREAM, [f.p(b, 12.13, -3), f.p(c, 12.13, -3), f.p(c, 10, -3), f.p(b, 10, -3)], (0, 0, 1))
    for s0, s1 in ((a, b), (c, d)):
        pier(m, f, s0, s1)
    great_arch(m, f, mid, b, c)
    for s0, s1, y, top, back in ((a, b, 11.02, 11.85, 2.4), (c, d, 11.02, 11.85, 2.4), (b, c, 12.12, 13.42, 3.0)):
        line = [f.at(s0, -back), f.at(s0), f.at(s1), f.at(s1, -back)]
        run(m, ROSE, line, [(0, y - .42), (.06, y - .4), (.06, y - .24), (.24, y - .2), (.28, y - .08), (.4, y), (0, y + .005)])
        teeth(m, ROSE, line[1:3], y - .39, .06, .15, .2, .13)
        gable(m, f, s0, s1, y, top, back)
    for s0, s1, o in ((a, b, .07), (c, d, .07), (b + .02, c - .02, .01)):
        slab(m, f, CREAM, s0, s1, FOOT, BASE, o)
        slab(m, f, RUBBLE, s0, s1, low, FOOT, o - .03)


def pier(m, f, s0, s1):
    """Drawn courses, a sunk-cornered rose panel with four buttons, a shield over it."""
    mid, low, high = (s0 + s1) / 2, SILL_Y + .02, 8.57
    half, notch = .94, .3
    ring = [(mid - half, low + notch), (mid - half + notch, low + notch), (mid - half + notch, low), (mid + half - notch, low),
            (mid + half - notch, low + notch), (mid + half, low + notch), (mid + half, high - notch), (mid + half - notch,
                    high - notch),
            (mid + half - notch, high), (mid - half + notch, high), (mid - half + notch, high - notch), (mid - half,
                    high - notch)]
    if not m.full:
        quad(m, f, ROSE, mid - half, mid + half, low, high, .05)
        quad(m, f, ROSE, mid - .5, mid + .5, 9.1, 10.2, .05)
        return
    f.shape(m, ROSE, ring, .07, .07)
    for p in (-1, 1):
        for q in (low + .14, high - .14):
            f.shape(m, ROSE, [(mid + p * (half - .14) + .11 * math.cos(math.pi * k / 5), q + .11 * math.sin(math.pi * k / 5))
                              for k in range(10)], .07, .07)
    rows(m, f, CREAM, s0, mid - half - .04, low, high, .54, .06, .09)
    rows(m, f, CREAM, mid + half + .04, s1, low, high, .54, .06, .09)
    rows(m, f, CREAM, s0, mid - .54, high + .12, 10.55, .5, .06, .09)
    rows(m, f, CREAM, mid + .54, s1, high + .12, 10.55, .5, .06, .09)
    f.shape(m, ROSE, [(mid - .5, 9.35), (mid, 8.88), (mid + .5, 9.35), (mid + .5, 10.12), (mid + .36, 10.26), (mid - .36, 10.26),
                      (mid - .5, 10.12)], .09, .09)


def great_arch(m, f, mid, s0, s1):
    """The arch round the middle window: pilasters, a moulded beam, a blind head, wedge stones."""
    wide = s1 - s0
    for a, b in ((s0 + .02, s0 + .44), (s1 - .44, s1 - .02)):
        slab(m, f, ROSE, a, b, SILL_Y + .25, 7.75, .03, -.06)
        for grow, y0, y1, o in ((.0, SILL_Y, SILL_Y + .25, .07), (.0, 7.75, 7.88, .07), (.0, 8.1, 8.2, .07), (.0, 8.2, 8.36,
                .11)) if m.full else ():
            slab(m, f, ROSE, a, b, y0, y1, o, -.06)
        slab(m, f, ROSE, a, b, 7.88, 8.1, .03, -.06)
    slab(m, f, ROSE, s0 + .46, s1 - .46, 8.08, 8.2, .0, -.06)
    slab(m, f, ROSE, s0 + .46, s1 - .46, 8.2, 8.36, .05, -.06)
    r = wide / 2 - .46
    steps = 12 if m.full else 4
    ring = [[(mid + q * math.cos(math.pi * k / steps), 8.36 + q * math.sin(math.pi * k / steps)) for k in range(steps + 1)]
            for q in (r - .16, r)]
    for k in range(steps):
        f.shape(m, ROSE, [ring[0][k], ring[1][k], ring[1][k + 1], ring[0][k + 1]], .03, .09 if m.full else 0)
    voussoirs(m, f, mid, 8.36, r + .02, .42, .56, 13, .09, -.06)
    half, y, h = .97, SILL_Y, 3.96                        # a plain rose band round the window
    outer = Round(mid, y, 2 * half, h)
    loops = [[(mid + half + q, y), *outer.top(q, 6 if m.full else 2), (mid - half - q, y)] for q in (.03, .22)]
    for a, b, c, d in zip(loops[0], loops[1], loops[1][1:], loops[0][1:]):
        f.shape(m, ROSE, [a, b, c, d], 0.0, .06 if m.full else 0)
    slab(m, f, SILL, s0 + .47, s1 - .47, BASE - .02, SILL_Y - .02, .13, -.06)


def return_bay(m, f, s, low, corner, start=.55):
    """One window over another in small rustic blocks between the wing and the front block, a corner of rose courses.
    `corner`: from, to along the wall; its courses begin at the height `start`."""
    upper, lower = arched(m, f, s, 5.05, 1.1, 2.3), square(m, f, s, 1.12, 1.1, 2.33)
    f.panel(m, CREAM, 0, f.length, low, EAVE, [upper, lower], edge=CREAM)
    voussoirs(m, f, s, 6.8, .59, .34, .55, 9)
    border(m, f, s, 1.12, 3.45, 1.1, .26)
    for k in (-1, 1):
        a, b = sorted((s + k * .59, s + k * .93))
        rows(m, f, CREAM, a, b, 5.08, 6.78, .28, .06, .05)
        if m.full:
            slab(m, f, CREAM, s + k * .72 - .1, s + k * .72 + .1, 4.68, 4.92, .16)
    slab(m, f, ROSE, s - 1.0, s + 1.0, 4.92, 5.04, .2)
    a, b = corner
    run(m, CREAM, [f.at(0 if a else b), f.at(a if a else f.length)], [(0, 4.3), (.08, 4.34), (.08, 4.6), (.12, 4.66), (0, 4.7)])
    rows(m, f, ROSE, a, b, start, 8.0, .54, .06)


def grille(m, a, b, y=9.3):
    """The cast-iron crest on the eaves: rosettes in rings that nearly touch, a diamond and a spike on every post."""
    f = Side(a, b)
    if not m.full:
        for y0 in (y + .06, y + .8):
            slab(m, f, IRON, 0, f.length, y0, y0 + .06, .02)
        return
    p = lambda s, h: f.p(s, y + h)
    count = max(1, round(f.length / .5))
    step = f.length / count

    def band(s, h, r0, r1, sides, turn=0.0):
        """A flat ring seen from both sides."""
        ring = [(math.cos(turn + 2 * math.pi * q / sides), math.sin(turn + 2 * math.pi * q / sides)) for q in range(sides)]
        for (c, d), (u, v) in zip(ring, ring[1:] + ring[:1]):
            for sign in (1, -1):
                m.face(IRON, [f.p(s + r * q, y + h + r * e, .012 * sign) for r, q, e in ((r1, c, d), (r1, u, v), (r0, u, v),
                                                                                        (r0, c, d))],
                       tuple(sign * k for k in f.out))

    for h in (.05, .8):
        m.beam(IRON, p(0, h), p(f.length, h), .035)
    for k in range(count + 1):
        s = min(max(k * step, .02), f.length - .02)
        m.beam(IRON, p(s, -.16), p(s, 1.02), .03)
        if 0 < k < count:
            band(s, .16, .05, .085, 4)
            band(s, .7, .05, .085, 4)
            band(s, .9, .02, .07, 4)
    for k in range(count):
        s = (k + .5) * step
        for d0, h0, d1, h1 in ((-.5, .08, .5, .78), (-.5, .78, .5, .08)):
            m.beam(IRON, p(s + d0 * step, h0), p(s + d1 * step, h1), .024)
        band(s, .43, .17, .215, 10)
        band(s, .43, .02, .07, 4, math.pi / 4)
        m.beam(IRON, p(s, .8), p(s, .92), .024)


def crest(m):
    """Blocks over the cut corners and beside the gables, iron between them."""
    top = 10.32
    parapet(m, [(28.75, 3.2), (28.75, 1.88), (26.88, .28), (26.0, .28)], 9.12, top)
    parapet(m, [(3.0, .28), (2.12, .28), (.3, 1.86), (.3, 3.2)], 9.12, top)
    parapet(m, [(20.5, .28), (19.26, .28)], 9.12, top)
    parapet(m, [(9.22, .28), (8.1, .28)], 9.12, top)
    grille(m, (26.0, .33), (20.5, .33))
    grille(m, (8.1, .33), (3.0, .33))


def pipes(m, ground):
    for u in (19.62, 8.86):
        tube(m, PIPE, [(u, ground(u, -.3) + .05, -.2), (u, 8.05, -.2), (u - .2 if u > 14 else u + .2, 8.9, -.72)])


def wing(m, low, ground):
    street(m, low)
    f = Side((EAST, SOUTH), CUT_E[0])
    return_bay(m, f, 1.36, low, (2.78, f.length), BASE)
    west = Side(CUT_W[1], (0, WEST_END))
    places = [2.8 + 4.4 * k for k in range(7)]           # guess: the rhythm of the street, plainer
    holes = [arched(m, west, s, SILL_Y, 1.6, 3.7) if k % 2 == 0 else Round(s, SILL_Y, 1.6, 3.7, back=CREAM, deep=.15)
             for k, s in enumerate(places)]
    west.panel(m, CREAM, 0, west.length, low, EAVE, holes, edge=CREAM)
    for s in places:
        voussoirs(m, west, s, SILL_Y + 2.9, .84, .3, .5)
        slope_sill(m, west, s, .9)
    right, left = [(EAST, 2.52), *CUT_E, (19.25, 0)], [(9.23, 0), *CUT_W, (0, WEST_END)]
    for path in (right, left):
        foot(m, path, low, o=.05)
        run(m, CREAM, path, LOWER)
        crown(m, [(EAST, SOUTH), *path[1:]] if path is right else path)
    foot(m, [(EAST, SOUTH), (EAST, 2.52)], low, .5)
    crest(m)
    pipes(m, ground)
