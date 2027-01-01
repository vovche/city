"""Parts of the apartment house at Lesi Ukrainky street 52: brick faces with sunk red bays, windows, belts, cornices,
posts.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house. All
heights come from a camera fitted to photograph a-lesi-52/00 (2015); see lesi_52.py.
"""
from lesi_38_parts import Wall
from sight_kit import Hole, shade

GREY, RED, FRIEZE = 'brick_old__a39d94', 'brick_old__9c5b41', 'brick_old__7f4438'
GROUND, BLIND, WHITE = 'plaster_worn__4d4b49', 'plaster_worn__43403d', 'plaster_worn__c6cacd'
LEDGE, SLAB, RIB = 'stone_plinth__6e6962', 'brick_old__a8a194', 'brick_old__84443a'
FRAME, DARK = 'wood_planks__3a2823', 'wood_planks__3a3230'
JAMB = 'plaster_worn__85878b'                              # dull reveals; the white ones: WHITE
BROWN, PALE, CURTAIN = 'wood_planks__523529', 'wood_planks__c3c4be', 'plain__a9adad'
STONE = 'stone_plinth__85817a'
GLASS, TIN, ZINC, IRON = 'glass__3a4954', 'roof_tin__4b4c4e', 'metal_painted__50585f', 'metal_painted__3a3836'
FOOT, BASE, OUT, SUNK = -3.6, 4.86, .06, .12                # wall foot, top of the ground storey, its plaster, bays
CELLAR = .31                                                # heads of the cellar windows
ROWS = ((5.99, 7.93), (9.73, 11.7), (13.72, 15.6))          # windows of the storeys 2, 3 and 4
TOP_ROW = (17.5, 19.52)                                     # storey 5, in the tower only
BAYS = ((5.04, 12.27), (13.62, 16.31))                      # a sunk bay holds storeys 2 and 3, a second one storey 4
HALF, WIDE = .98, .6                                        # half widths of a bay and of a window
BELT = [(0, 12.5), (.05, 12.5), (.05, 13.02), (.09, 13.02), (.09, 13.4), (0, 13.42)]
COURSE = [(0, 13.4), (.12, 13.4), (.15, 13.46), (.15, 13.57), (0, 13.63)]
LINES = ((12.44, 12.51, .02), (12.94, 13.03, .075), (13.31, 13.41, .115))     # dark joints under the steps of the belt
FOOT_BELT = [(0, 4.8), (.1, 4.8), (.1, 4.89), (.07, 4.9), (.07, 4.93), (.13, 4.94), (.13, 5.02), (0, 5.06)]
STRING = [(0, 16.48), (.06, 16.49), (.06, 16.6), (0, 16.63)]
JOINT, UNDER = 'brick_old__35302c', 'brick_old__57514a'
# courses that step out, dark under each of them and in the joints between; a red frieze; a heavy slab dark underneath
CORNICE = ((JOINT, [(0, 0), (.05, 0)]),
           (GREY, [(.05, 0), (.05, .06), (.02, .06)]),
           (JOINT, [(.02, .06), (.02, .12), (.09, .12)]),
           (GREY, [(.09, .12), (.09, .18), (.04, .18)]),
           (JOINT, [(.04, .18), (.04, .24), (.12, .24)]),
           (GREY, [(.12, .24), (.12, .32), (.06, .32)]),
           (FRIEZE, [(.06, .32), (.06, .68)]),
           (JOINT, [(.06, .68), (.06, .7), (.12, .7)]),
           (GREY, [(.12, .7), (.12, .78), (.08, .78)]),
           (JOINT, [(.08, .78), (.08, .83), (.17, .83)]),
           (GREY, [(.17, .83), (.17, .96)]),
           (UNDER, [(.17, .96), (.46, .98)]),
           (SLAB, [(.46, .98), (.46, 1.33)]),
           (TIN, [(.46, 1.33), (.52, 1.33), (.52, 1.405), (0, 1.45)]))
FAR_CORNICE = ((shade(GREY, .62), [(0, 0), (.12, .25), (.06, .32)]),
               (FRIEZE, [(.06, .32), (.06, .68)]),
               (shade(GREY, .8), [(.06, .68), (.17, .83), (.17, .96)]),
               (UNDER, [(.17, .96), (.46, .98)]),
               (SLAB, [(.46, .98), (.46, 1.33)]),
               (TIN, [(.46, 1.33), (.52, 1.33), (.52, 1.405), (0, 1.45)]))
OVER_BAY = ((JOINT, [(0, .005), (.05, .005)]),
            (GREY, [(.05, .005), (.05, .055), (.025, .055)]),
            (JOINT, [(.025, .055), (.025, .115), (.09, .115)]),
            (GREY, [(.09, .115), (.09, .165), (0, .168)]))
FAR_FOOT = [(.05, 4.79), (.13, 4.8), (.13, 5.04), (0, 5.06)]


def plane(m, f, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
    """A wall face `o` metres out of the line of the wall, with its openings."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=edge)


def quad(m, f, mat, s0, s1, y0, y1, o):
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.f.out)


def slat(m, f, mat, s0, s1, y0, y1, o0, o1):
    """A bar of a window: its front and its two long sides."""
    quad(m, f, mat, s0, s1, y0, y1, o1)
    d = f.f.d
    if s1 - s0 > y1 - y0:
        sides = (((s0, y0), (s1, y0), (0, -1, 0)), ((s0, y1), (s1, y1), (0, 1, 0)))
    else:
        sides = (((s0, y0), (s0, y1), (-d[0], 0, -d[1])), ((s1, y0), (s1, y1), (d[0], 0, d[1])))
    for a, b, out in sides:
        m.face(mat, [f.p(*a, o0), f.p(*b, o0), f.p(*b, o1), f.p(*a, o1)], out)


def window(m, f, c, y0, y1, o=0.0, kind=0, half=WIDE, deep=.24, rich=True):
    """A sunk window: a frame, a crossbar at three fifths, a post under it, leaves; returns its opening."""
    if not m.full:
        quad(m, f, GLASS, c - half, c + half, y0, y1, o + .05)
        return None
    s0, s1, rail, back = c - half, c + half, y0 + (y1 - y0) * .62, o - deep + .012
    leaf = PALE if kind % 3 == 1 else FRAME
    bar = lambda mat, a, b, u, v, near: slat(m, f, mat, a, b, u, v, back, o - deep + near)
    for a, b, u, v in ((s0, s0 + .05, y0, y1), (s1 - .05, s1, y0, y1), (s0 + .05, s1 - .05, y0, y0 + .08),
                       (s0 + .05, s1 - .05, y1 - .05, y1)):
        bar(FRAME, a, b, u, v, .1)
    bar(FRAME, s0 + .05, s1 - .05, rail - .05, rail + .04, .12)
    bar(leaf, c - .045, c + .045, y0 + .08, rail - .05, .11)
    for a, b in ((s0 + .05, c - .045), (c + .045, s1 - .05)) if rich else ():
        for u, v, w, h in ((a, a + .045, y0 + .08, rail - .05), (b - .045, b, y0 + .08, rail - .05),
                           (a + .045, b - .045, y0 + .08, y0 + .14), (a + .045, b - .045, rail - .34, rail - .3)):
            bar(leaf, u, v, w, h, .07)
    if rich and kind % 4 < 2:
        a, b = (s0 + .12, s0 + .3) if kind % 2 else (s1 - .3, s1 - .12)
        quad(m, f, CURTAIN, a, b, y0 + .14, rail - .06, back + .02)
    return Hole(c, f.y + y0, s1 - s0, y1 - y0, back=GLASS, deep=deep)


def sunk_bay(m, f, c, low, high, rows, kind):
    """The red brick of a bay behind the grey piers, a ledge across the whole bay under every window but the topmost.

    The photograph shows whitewashed reveals in storeys 2 and 3 but for every third axis, dull ones in storey 4."""
    a, b = c - HALF, c + HALF
    if not m.full:
        quad(m, f, RED, a, b, low, high, .02)
    holes = [window(m, f, c, y0, y1, -SUNK if m.full else 0, kind + 5 * k) for k, (y0, y1) in enumerate(rows)]
    if m.full:
        plane(m, f, RED, a, b, low, high, -SUNK, holes, WHITE if len(rows) > 1 and kind % 3 < 2 else JAMB)
        for mat, profile in OVER_BAY:                       # two courses step out over the bay
            f.moulding(m, mat, [(o, high + y) for o, y in profile], a - .02, b + .02)
    for y0, _ in rows if len(rows) > 1 else ():
        f.block(m, LEDGE, a + .005, b - .005, y0 - .17, y0 - .01, -SUNK - .02, .05)
    return Hole(c, f.y + low, 2 * HALF, high - low, back='open', deep=SUNK)


def brick(m, f, axes, top, red=True, rows=ROWS, span=None, rich=True):
    """The brick over the ground storey: sunk red bays, or bare windows with a thin sill."""
    s0, s1 = span or (0, f.length)
    holes = []
    for n, c in enumerate(axes):
        if red:
            holes += [sunk_bay(m, f, c, *BAYS[0], rows[:2], n), sunk_bay(m, f, c, *BAYS[1], rows[2:3], n + 1)]
        for k, (y0, y1) in enumerate(rows[3:] if red else rows):
            holes.append(window(m, f, c, y0, y1, 0, n + 2 * k, rich=rich))
            if m.full:
                f.block(m, LEDGE, c - WIDE - .06, c + WIDE + .06, y0 - .08, y0 - .005, -.02, .06)
    plane(m, f, GREY, s0, s1, BASE, top, 0, holes if m.full else ())


def cornice(m, f, k, s0, s1, mitre):
    """Two fluted courses round a red frieze, a heavy brick slab over them, a tin edge. `k`: the height of its foot."""
    full, m.full = m.full, True                             # the profile is kept whole for the distance too
    for mat, profile in CORNICE if full else FAR_CORNICE:
        f.moulding(m, mat, [(o, k + y) for o, y in profile], s0, s1, mitre)
    m.full = full


def belts(m, f, s0, s1, mitre):
    """The red double course over the ground storey, the stepped belt under storey 4."""
    if not m.full:
        for mat, y0, y1 in ((shade(GREY, .8), 13.4, 13.6), (JOINT, 12.44, 12.53), (JOINT, 12.95, 13.03)):
            quad(m, f, mat, s0, s1, y0, y1, .03)
        for a, b in zip(FAR_FOOT, FAR_FOOT[1:]):
            f.moulding(m, RIB, [a, b], s0, s1, mitre)
        return
    f.moulding(m, RIB, FOOT_BELT, s0, s1, mitre)
    f.moulding(m, shade(GREY, .93), BELT, s0, s1, mitre)
    f.moulding(m, shade(GREY, .78), COURSE, s0, s1, mitre)
    for y0, y1, o in LINES:
        f.moulding(m, JOINT, [(0, y0), (o, y0), (o, y1), (0, y1)], s0, s1, mitre)


def ground(m, f, windows, mitre, cellars=(), others=(), lines=True, band=True,
           rich=True, edge=JAMB):
    """The ground storey in dark rough plaster: windows with pale reveals, pale joints, a white band under them.

    `others`: openings (from, to, sill, head, back, deep) that break the band."""
    s0, s1 = -OUT * mitre[0], f.length + OUT * mitre[1]
    holes, cuts = [], sorted((a - .03, b + .03) for a, b, low, *_ in others if low < 1.2)
    for n, c in enumerate(windows):
        holes.append(window(m, f, c, 1.87, 3.93, OUT, n + 3, half=.56, deep=.3, rich=rich))
    for n, c in enumerate(cellars):
        holes.append(window(m, f, c, -.8, CELLAR, OUT, 2, half=.5, deep=.28, rich=False))
    for a, b, low, high, back, deep in others:
        if m.full:
            holes.append(Hole((a + b) / 2, f.y + low, b - a, high - low, back=back, deep=deep))
        else:
            quad(m, f, back, a, b, low, high, OUT + .04)
    plane(m, f, GROUND, s0, s1, FOOT, BASE, OUT, holes if m.full else (), edge=edge)
    for a, b in gaps(s0, s1, cuts) if band else ():
        if m.full:
            f.block(m, WHITE, a, b, 1.04, 1.21, OUT - .005, OUT + .05)
        else:
            quad(m, f, WHITE, a, b, 1.04, 1.21, OUT + .04)
    stops = sorted([(c - .56, c + .56) for c in windows] + [(a, b) for a, b, *_ in others])
    low = sorted((c - .5, c + .5) for c in cellars)
    for y in ((1.87, 2.53, 3.28, 4.1) + ((CELLAR,) if low else ())) if lines and m.full else ():
        for a, b in gaps(s0 + .3, s1 - .3, low if y == CELLAR else stops if y < 4 else []):
            quad(m, f, shade(WHITE, .82), a + .04, b - .04, y - .02, y + .02, OUT + .02)


def gaps(s0, s1, cuts):
    """What is left of s0..s1 between the cuts."""
    out = []
    for a, b in cuts:
        if a - s0 > .1:
            out.append((s0, a))
        s0 = max(s0, b)
    return out + ([(s0, s1)] if s1 - s0 > .1 else [])


def post(m, f, s0, s1, low, high, o0=-.65, o1=-.1):
    """A brick post on the eaves with two courses that step out under its cap."""
    f.block(m, GREY, s0, s1, low, high - (.16 if m.full else 0), o0, o1)
    if m.full:
        f.block(m, shade(GREY, .85), s0 - .03, s1 + .03, high - .17, high - .1, o0 - .03, o1 + .03)
        f.block(m, shade(GREY, .92), s0 - .06, s1 + .06, high - .1, high, o0 - .06, o1 + .06)


def rod(m, f, s0, s1, y, o=-.37):
    """The iron rail from post to post."""
    if m.full:
        m.beam(IRON, f.p(s0, y, o), f.p(s1, y, o), .025)


def pipe(m, f, s, top, low, o=0.0):
    """A zinc downpipe: a funnel under the eaves, a knee back to the wall, a shoe at the pavement."""
    if not m.full:
        return
    f.block(m, ZINC, s - .13, s + .13, top - .3, top - .02, o + .5, o + .74)
    f.tube(m, ZINC, [(s, top - .28, o + .6), (s, top - .5, o + .6), (s, top - 1.3, o + .24), (s, low + .3, o + .24),
                     (s, low + .12, o + .42)], .13)
    for k in range(5):
        y = low + 1.2 + (top - low - 3) * k / 4
        f.block(m, IRON, s - .09, s + .09, y, y + .05, o, o + .32)


def leaves(m, f, s0, s1, y0, y1, o, mat=BROWN):
    """Two leaves of a door, their panels, a light over them where the opening is high."""
    c, rail = (s0 + s1) / 2, min(y1, y0 + 2.2)
    light = ((s0 + .08, s1 - .08, rail - .06, rail + .04),) if rail < y1 else ()
    for a, b, u, v in ((s0, s0 + .08, y0, y1), (s1 - .08, s1, y0, y1), (s0 + .08, s1 - .08, y1 - .08, y1),
                       (c - .05, c + .05, y0, rail), *light):
        f.block(m, mat, a, b, u, v, o, o + .12)
    for a, b in ((s0 + .08, c - .05), (c + .05, s1 - .08)):
        for u, v in (y0 + .15, y0 + .85), (y0 + 1.0, rail - .25):
            f.block(m, shade(mat, 1.15), a + .1, b - .1, u, v, o, o + .06)
    f.block(m, STONE, s0 + .01, s1 - .01, y0 - .1, y0 + .015, o, -.02)
    m.beam(IRON, f.p(c + .14, y0 + 1.0, o + .14), f.p(c + .14, y0 + 1.25, o + .14), .035)
