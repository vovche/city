"""Parts of the old hospital building on Ohiienka street 20a: windows, storeys of a wall, cornices.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside. Heights are counted from the eye of the
photographer of a-ohi-20a/00 (2015), 1.7 m over the ground; a camera fitted to 29 points of the photograph gave them
all, most within 3 pixels.
"""
from lesi_52_parts import quad, slat
from sight_kit import UP, Hole, shade

ORANGE, MINT, GROUND = 'plaster_worn__bd9070', 'plaster_worn__bccdc3', 'plaster_worn__b0988c'
WORN, BARE, STAIN = 'plaster_worn__998f84', 'brick_old__7f7265', 'plaster_worn__858c84'
RED, PLINTH, STEP = 'plaster_worn__b28472', 'stone_plinth__8b867c', 'stone_plinth__a09b91'
FRAME, DOOR, GLASS = 'wood_planks__522b22', 'wood_planks__5d3a2a', 'glass__435566'
TIN, EDGE, PIPE, SLATE = 'roof_tin__57524e', 'roof_tin__35322f', 'metal_painted__7c3a32', 'roof_slate__77746f'
FOOT, BASE, LEDGE, TOP, EAVE, APEX = -3.2, 2.62, 3.17, 11.11, 12.99, 16.53
SILL, HEAD = -.15, 2.08                                     # the ground storey
ROWS = ((4.01, 6.52), (8.54, 11.02))
HALF, WIDE, PITCH = .63, 1.1, 2.906                         # half a window, half a wide one, from axis to axis
OUT = .06
BELT = [(0, 2.6), (.09, 2.62), (.09, 3.05), (.14, 3.07), (.14, 3.15), (0, 3.18)]
LOW = [(0, TOP), (.06, TOP), (.06, 11.34), (.09, 11.35), (.09, 11.6)]
HIGH = [(.09, 11.6), (.11, 11.61), (.11, 11.82), (.17, 11.9), (.17, 11.98), (.05, 11.99), (.05, 12.5)]
CORONA = [(.05, 12.5), (.36, 12.5), (.36, 12.84), (.42, 12.99), (0, 13.0)]


def whole(m, f, mat, profile, s0, s1, mitre):
    """A moulding that keeps its profile for the distance too."""
    full, m.full = m.full, True
    f.moulding(m, mat, profile, s0, s1, mitre)
    m.full = full


def window(m, f, c, y0, y1, o=0.0, half=HALF, deep=.2, rich=False):
    """Brown frames: a crossbar at seven tenths, two leaves under it, a light in two parts over it."""
    if not m.full:
        quad(m, f, GLASS, c - half, c + half, y0, y1, o + .05)
        return None
    s0, s1, back = c - half, c + half, o - deep + .012
    rail = y0 + (y1 - y0) * .7
    bar = lambda a, b, u, v, near: slat(m, f, FRAME, a, b, u, v, back, o - deep + near)
    for a, b, u, v in ((s0, s0 + .08, y0, y1), (s1 - .08, s1, y0, y1), (s0 + .08, s1 - .08, y0, y0 + .08),
                       (s0 + .08, s1 - .08, y1 - .08, y1)):
        bar(a, b, u, v, .09) if rich else quad(m, f, FRAME, a, b, u, v, back + .05)
    bar(s0 + .08, s1 - .08, rail - .05, rail + .05, .12)
    posts = (c,) if half < 1 else (c - half / 3, c + half / 3)
    for s in posts:
        bar(s - .05, s + .05, y0 + .08, rail - .05, .11)
        quad(m, f, FRAME, s - .02, s + .02, rail + .05, y1 - .08, back + .05)
    if rich:
        bar(s0 + .08, c - .05, rail - .38, rail - .34, .07)
        bar(c + .05, s1 - .08, rail - .38, rail - .34, .07)
    return Hole(c, f.y + y0, s1 - s0, y1 - y0, back=GLASS, deep=deep)


def ground(m, f, mitre, axes, grade, half=HALF, doors=(), rich=False):
    """The ground storey in greyish pink plaster cut into blocks; one line of sills, clear of the highest ground."""
    s0, s1 = -OUT * mitre[0], f.length + OUT * mitre[1]
    holes, cuts = [], []
    part = lambda c: f.length > 50 and c > doors[0][0]      # the longest wall steps down once, at its door
    need = lambda c: max(SILL, grade(*f.at(c, .5)) - f.y + .5)
    for c in axes:
        low = max(need(q) for q in axes if part(q) == part(c))
        holes.append(window(m, f, c, low, HEAD, OUT, half, .22, rich))
        cuts.append((c - half, c + half, low, HEAD))
        if m.full:
            f.block(m, PLINTH, c - half - .06, c + half + .06, low - .1, low - .005, OUT, OUT + .08)
    for c, low in doors:
        holes.append(door(m, f, c, low))
        cuts.append((c - .8, c + .8, low, lintel(low)))
    sheet(m, f, GROUND, s0, s1, FOOT, BASE + .02, OUT, holes if m.full else ())
    whole(m, f, GROUND, BELT, 0, f.length, mitre)
    end = [(OUT + .05) * k for k in mitre]                 # the plinths of two walls meet in the corner
    f.block(m, PLINTH, -end[0], f.length + end[1], FOOT, SILL - .55, -.1, OUT + .05)
    if m.full:
        joints(m, f, s0, s1, sorted(cuts))


def sheet(m, f, mat, s0, s1, y0, y1, o, holes=()):
    """A wall face `o` metres before the line of the wall."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes)


def joints(m, f, s0, s1, cuts):
    """Pale lines between the blocks, upright ones in every second course."""
    mat, o = shade(GROUND, 1.22), OUT + .034
    for n, y in enumerate((-.35, .27, .9, 1.51, 2.16)):
        a, gaps = s0 + .02, []
        for u, v, low, high in cuts:
            if low - .02 < y < high + .02:
                gaps.append((a, u - .02))
                a = v + .02
        for u, v in (*gaps, (a, s1 - .02)):
            if v - u < .25:
                continue
            quad(m, f, mat, u, v, y - .017, y + .017, o)
            c = (u + v) / 2 + (.3 if n % 2 and v - u > 1.2 else 0)
            top = min([y + .6] + [low - .1 for p, q, low, _ in cuts if p - .1 < c < q + .1 and low > y])
            if y < 2 and top > y + .1:
                quad(m, f, mat, c - .014, c + .014, y + .017, top, o)


def lintel(low):
    """Height of the head of a door."""
    return min(low + 2.55, HEAD + .3)


def door(m, f, c, low):
    """A two-leaved door with a light, a plain slab over it and a step. guess"""
    high = lintel(low)
    f.block(m, STEP, c - 1.3, c + 1.3, low - 1, low - .01, OUT, 1.2)
    f.block(m, MINT, c - 1.4, c + 1.4, high + .15, high + .3, -.05, 1.3)
    f.block(m, EDGE, c - 1.44, c + 1.44, high + .3, high + .34, -.05, 1.35)
    if not m.full:
        quad(m, f, DOOR, c - .8, c + .8, low, high, OUT + .05)
        return None
    back = OUT - .25
    for a, b, u, v in ((c - .8, c - .7, low, high), (c + .7, c + .8, low, high), (c - .7, c + .7, high - .1, high),
                       (c - .7, c + .7, low + 2, low + 2.1), (c - .04, c + .04, low, low + 2)):
        slat(m, f, FRAME, a, b, u, v, back, back + .13)
    for a in (c - .7, c + .04):
        quad(m, f, DOOR, a, a + .66, low, low + 2, back + .03)
        for u, v in ((.15, .85), (1.0, 1.85)):
            slat(m, f, shade(DOOR, 1.2), a + .1, a + .56, low + u, low + v, back + .03, back + .06)
    m.deck(1.2, (*f.at(c, 1.2), f.y + low), (*f.at(c, .1), f.y + low))
    return Hole(c, f.y + low, 1.6, high - low, back=GLASS, deep=.25)


def upper(m, f, axes):
    """Two storeys in orange plaster, their windows with plain sills, a sunk panel between them as on the front."""
    holes = []
    for c in axes:
        for y0, y1 in ROWS:
            holes.append(window(m, f, c, y0, y1))
            f.block(m, MINT, c - .76, c + .76, y0 - .13, y0 - .005, 0, .12) if m.full else None
        holes.append(Hole(c, f.y + 7.15, 1.4, .65, back=ORANGE, deep=.06))
    sheet(m, f, ORANGE, 0, f.length, BASE, TOP + .05, 0, holes if m.full else ())


def cornice(m, f, mitre, step=.95, crown=None):
    """Three grey fascias, a mint frieze, brackets under a corona; `crown`: other turns for the corona alone."""
    whole(m, f, WORN, LOW, 0, f.length, mitre)
    whole(m, f, MINT, HIGH, 0, f.length, mitre)
    whole(m, f, MINT, CORONA, 0, f.length, crown or mitre)
    count = max(1, round(f.length / step))
    for k in range(count) if m.full else ():
        s = f.length * (k + .5) / count
        f.block(m, MINT, s - .12, s + .12, 12.32, 12.51, .03, .29)


def lesene(m, f, s, half=.45):
    """A flat mint strip through two storeys with a plain head."""
    f.block(m, MINT, s - half, s + half, LEDGE, TOP + .02, -.05, .1)
    f.block(m, MINT, s - half - .05, s + half + .05, 10.6, 10.75, -.05, .15) if m.full else None


def gable_roof(m, f, c, deep):
    """The roof behind the pediment: tin, a ridge to the west that ends in a hip."""
    half, y0, y1, o = 5.24, 13.03, APEX + .1, .68
    p = lambda s, y, u: f.p(c + s, y, u)
    a, b, ridge, end = p(-half, y0, o), p(half, y0, o), p(0, y1, o), p(0, y1, -deep + 4.4)
    c0, c1 = p(-half, y0, -deep - .42), p(half, y0, -deep - .42)
    for ring in ([a, ridge, end, c0], [b, ridge, end, c1], [c0, c1, end]):
        m.face(TIN, ring, UP)
        m.face(EDGE, [(x, y - .1, z) for x, y, z in ring], (0, -1, 0))
    d, n = f.f.d, f.f.out
    for u, v, out in ((a, ridge, n), (ridge, b, n), (a, c0, (-d[0], 0, -d[1])), (b, c1, (d[0], 0, d[1])),
                      (c0, c1, (-n[0], 0, -n[2]))):
        m.face(EDGE, [u, v, (v[0], v[1] - .1, v[2]), (u[0], u[1] - .1, u[2])], out)


def pipe(m, f, s, low):
    """The brown-red downpipe in the corner beside the projection, a funnel at its head."""
    if m.full:
        f.block(m, PIPE, s - .14, s + .14, 11.75, 12.15, .12, .42)
        f.tube(m, PIPE, [(s, 12.75, .45), (s, 12.1, .3), (s, low + .2, .26), (s, low + .06, .45)], .13)

