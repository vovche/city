"""Parts of the institute building at Haharina street 56: colours, mouldings, the three kinds of window, pilasters.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the zero of the house.
Heights and widths were measured with cameras fitted to the photographs c12-gag-56/00 and 01.
"""
from haharina_47_parts import Arch, drain  # noqa: F401
from lesi_38_parts import Wall  # noqa: F401
from shevchenka_17_kit import rail, ribbon, wire
from sight_kit import shade

BLUE, WHITE, PLINTH = 'plaster_worn__a9d0df', 'plaster_worn__e6e3da', 'stone_plinth__7c776e'
RUST, JOINT, BELT_TONE = 'stone_plinth__a89c8d', shade(WHITE, .72), 'plaster_worn__d3cdbf'
SASH, PLASTIC, LATTICE = 'wood_raw__5e3a33', 'plain__e9ebea', 'metal_painted__d9dbd8'
GLASS, PANE, PIPE = 'glass__2b3439', 'plain__20262a', 'metal_painted__aac6d0'
RAILING, SLATE, SLATE_PINK = 'metal_painted__55352e', 'roof_slate__948d86', 'roof_slate__a5887c'
FOOT, TOP = -2.1, 8.5                                       # the walls go from here up to behind the cornice
HALF, CELLAR, DEEP = .55, .52, .2                            # half a window, half a cellar window, the reveals
STONE = .38                                                 # top of the plinth

BELT = [(0, 1.48), (.05, 1.5), (.05, 1.57), (.1, 1.62), (.1, 1.68), (.16, 1.73), (0, 1.79)]
# white mouldings, a blue frieze, the cove under the eaves
ARCHITRAVE = [(0, 7.85), (.07, 7.87), (.07, 7.99), (.12, 8.02), (.12, 8.08), (0, 8.09)]
COVE = [(0, 8.24), (.1, 8.26), (.1, 8.34), (.14, 8.36), (.19, 8.48), (.29, 8.62), (.47, 8.7), (.55, 8.71), (.55, 8.8),
        (0, 8.81)]
LEDGE = [(0, 0), (.05, .02), (.06, .1), (.12, .19), (.17, .21), (.17, .27), (0, .31)]
# a point every 2 m at most: drain() puts dark clamps on longer pieces, the ones here are blue like the pipe
PIPE_PATH = ((.45, 8.6), (.45, 8.42), (.24, 8.05), *((.24, 8.05 - 1.58 * k) for k in range(1, 6)), (.36, -.03))


def ledge(m, f, s0, s1, top):
    """The heavy sill under a window or a pair of them."""
    f.moulding(m, BELT_TONE, [(o, top - .31 + y) for o, y in LEDGE], s0, s1)


def sash(m, f, c, half, y0, y1, deep, bar=.64, mat=SASH, panes=True):
    """Two leaves under a light of their own, before the glass; `bar`: how high the rail sits."""
    a, b, o = c - half, c + half, .08 - deep
    level = y0 + (y1 - y0) * bar
    if not m.full:
        plate(m, f, mat, c - .035, c + .035, y0, y1, .06)
        plate(m, f, mat, a, b, level - .04, level + .04, .07)
        return
    w = .05
    for s0, s1, h0, h1 in ((a, a + w, y0, y1), (b - w, b, y0, y1), (a + w, b - w, y0, y0 + w), (a + w, b - w, y1 - w,
                                                                                                y1),
                           (a + w, b - w, level - .035, level + .035), (c - .03, c + .03, y0 + w, level - .035)):
        rail(m, f, mat, s0, s1, h0, h1, o - .07, o)
    rail(m, f, mat, c - .022, c + .022, level + .035, y1 - w, o - .07, o - .01)
    if panes:
        middle = y0 + (level - y0) * .5
        for s0, s1 in ((a + w, c - .035), (c + .035, b - w)):
            rail(m, f, mat, s0, s1, middle - .013, middle + .013, o - .07, o - .02)


def plate(m, f, mat, s0, s1, y0, y1, o):
    """A flat sheet before the wall: what the light model has instead of frames."""
    m.face(mat, [f.p(s0, y0, o), f.p(s1, y0, o), f.p(s1, y1, o), f.p(s0, y1, o)], f.f.out)


def trim(m, f, c, half, y0, y1, wide=.15):
    """The white frame round an opening in two steps."""
    line = lambda g: [(c - half - g, y0), (c - half - g, y1 + g), (c + half + g, y1 + g), (c + half + g, y0)]
    if not m.full:
        plate(m, f, WHITE, c - half - wide, c + half + wide, y0, y1 + wide, .025)
        return
    ribbon(m, f, WHITE, line(-.004), line(wide), .035, .05)
    ribbon(m, f, WHITE, line(wide - .05), line(wide), .065, .05)


def upper(m, f, c, door=False, sill=True):
    """Upper window: strips up to the entablature, a blue field over the glass, a sill on a stepped apron."""
    low, high, half = 4.95 if door else 5.66, 7.4, HALF
    if not m.full:
        plate(m, f, WHITE, c - half - .15, c + half + .15, low, 7.86, .02)
        plate(m, f, BLUE, c - half, c + half, high, 7.86, .035)
    for k in (-1, 1) if m.full else ():
        a, b = sorted((c + k * (half - .004), c + k * (half + .15)))
        f.block(m, WHITE, a, b, low, 7.86, -.02, .05)
    sash(m, f, c, half, low, high, DEEP, bar=.72 if door else .64)
    if not door:
        if sill:
            ledge(m, f, c - .84, c + .84, 5.66)
        if not m.full:
            plate(m, f, WHITE, c - .6, c + .6, 4.98, 5.37, .05)
        else:
            f.block(m, WHITE, c - .68, c + .68, 5.2, 5.37, -.02, .07)
            f.block(m, WHITE, c - .58, c + .58, 4.98, 5.21, -.02, .07)
    return f.hole(c - half, c + half, low, high, back=GLASS if m.full else PANE, deep=DEEP)


def lower(m, f, c, kind='', sill=True):
    """Lower window. kind: 'plastic' has a new white frame with a round head, 'lattice' white bars before it."""
    half, y0, y1 = HALF, 2.35, 4.07
    trim(m, f, c, half, y0 - .01, y1, .15 if sill else .13)
    sash(m, f, c, half, y0, y1, DEEP, mat=PLASTIC if kind == 'plastic' else SASH, panes=kind != 'plastic')
    if kind == 'plastic' and m.full:
        pts = [(c - .55, 3.5), (c - .5, 3.72), (c - .33, 3.92), (c, 4.0), (c + .33, 3.92), (c + .5, 3.72),
               (c + .55, 3.5)]
        rim = [(c - .55, 3.75), (c - .55, 4.02), (c - .33, 4.06), (c, 4.07), (c + .33, 4.06), (c + .55, 4.02),
               (c + .55, 3.75)]
        ribbon(m, f, PLASTIC, pts, rim, -.11, .05)
    if kind == 'lattice' and m.full:
        for k in range(1, 8):
            wire(m, f, LATTICE, [(c - half + k * half / 4, y0), (c - half + k * half / 4, y1)], -.02, .014, flat=True)
        for k in range(1, 15):
            y = y0 + (y1 - y0) * k / 15
            wire(m, f, LATTICE, [(c - half, y), (c + half, y)], -.015, .014, flat=True)
    if sill:
        ledge(m, f, c - .84, c + .84, 2.35)
    return f.hole(c - half, c + half, y0, y1, back=GLASS if m.full else PANE, deep=DEEP)


def cellar(m, f, c, grille=False):
    """Cellar window down to the path: trim over the plinth only, a pale sill, crossed wire."""
    half, y0, y1 = CELLAR, -.16, 1.07
    trim(m, f, c, half, STONE, y1, .13)
    sash(m, f, c, half, y0, y1, DEEP, bar=.72, panes=False)
    if m.full:
        f.block(m, BELT_TONE, c - half - .02, c + half + .02, y0 - .07, y0 + .01, -.28, .1)
        for k in range(5) if grille else ():
            y = y0 + .1 + .22 * k
            for a, b in ((y, y + .15), (y + .15, y)):
                for s0, s1 in ((c - half + .05, c - .02), (c + .02, c + half - .05)):
                    wire(m, f, shade(LATTICE, .62), [(s0, a), (s1, b)], -.1, .01, flat=True)
    return f.hole(c - half, c + half, y0, y1, back=GLASS if m.full else PANE, deep=DEEP)


def plinth(m, f, s0, s1, cuts, spans=()):
    """Stone at the foot between the cellar windows `cuts`; rough blocks within `spans`, smooth grey elsewhere."""
    edges = [s0, *(c + k * (CELLAR - .009) for c in sorted(cuts) for k in (-1, 1)), s1]
    low = -.17 if cuts else FOOT
    for a, b in zip(edges[::2], edges[1::2]):
        rough = any(p <= (a + b) / 2 <= q for p, q in spans)
        o = .045 if rough else .03
        if rough and m.full:
            f.block(m, shade(RUST, .7), a, b, low, STONE, -.28, .03)
            blocks(m, f, a, b, low)
        else:
            f.block(m, RUST if rough else PLINTH, a, b, low, STONE, -.28, o)
    if cuts:
        f.block(m, PLINTH, s0, s1, FOOT, low - .005, -.2, .04)


def blocks(m, f, a, b, low):
    """Three courses of rough stones with a rounded face."""
    rows, n = 3, f.f.out
    for r in range(rows):
        y0, y1 = (low + (STONE - low) * q / rows for q in (r, r + 1))
        cuts = [a, (a + b) / 2, b] if r % 2 == 0 else [a, a + (b - a) * .28, a + (b - a) * .74, b]
        for p, q in zip(cuts, cuts[1:]):
            outer = [(p + .008, y0 + .008), (q - .008, y0 + .008), (q - .008, y1 - .008), (p + .008, y1 - .008)]
            inner = [(p + .05, y0 + .045), (q - .05, y0 + .045), (q - .05, y1 - .045), (p + .05, y1 - .045)]
            m.face(RUST, [f.p(*e, .075) for e in inner], n)
            for k in range(4):
                i = (k + 1) % 4
                m.face(RUST, [f.p(*outer[k], .032), f.p(*outer[i], .032), f.p(*inner[i], .075), f.p(*inner[k],
                                                                                                    .075)], n)


def pilaster(m, f, s0, s1):
    """A white strip with cut joints through both storeys and the cellar storey."""
    spans = ((STONE - .01, 1.5, 2), (1.77, 7.87, 10))
    for y0, y1, rows in spans:
        if not m.full:
            f.block(m, WHITE, s0, s1, y0, y1, -.02, .05)
            continue
        f.block(m, JOINT, s0 + .004, s1 - .004, y0, y1, -.02, .03)
        for k in range(rows):
            a, b = (y0 + (y1 - y0) * q / rows for q in (k, k + 1))
            f.block(m, WHITE, s0, s1, a + .014, b - .014, -.02, .05)


def bands(m, f, s0, s1, ends):
    """What runs round the house: the belt over the cellar storey, the mouldings over the upper windows, the coved
    cornice with a blue strip under it. ends: 1 outer, -1 inner corner."""
    f.moulding(m, BELT_TONE, BELT, s0, s1, ends)
    f.moulding(m, WHITE, ARCHITRAVE, s0, s1, ends)
    f.moulding(m, WHITE, COVE, s0, s1, ends)


def breaks(m, f, windows, strips):
    """Where the mouldings step forward: a little over each window, with the whole cornice over the white strips."""
    if not m.full:
        return
    for a, b in windows:
        f.moulding(m, WHITE, ARCHITRAVE[1:-1], a, b, step=.03)
    for a, b in strips:
        f.moulding(m, WHITE, ARCHITRAVE[1:-1], a, b, step=.05)
        f.block(m, WHITE, a, b, 8.08, 8.26, -.02, .05)
        f.moulding(m, WHITE, COVE[1:-3], a, b, step=.05)


def fields(m, f, s0, s1, cuts):
    """The blue wall round the cellar windows stands 2.5 cm before the sunk fields `cuts` in it."""
    if not m.full:
        return
    f.block(m, BLUE, s0, s1, 1.36, 1.5, -.02, .025)
    edges = [s0, *(e for cut in sorted(cuts) for e in cut), s1]
    for a, b in zip(edges[::2], edges[1::2]):
        f.block(m, BLUE, a, b, STONE - .02, 1.37, -.02, .025)


def balcony(m, f, c):
    """A slab on the axis `c`, a door behind it, brown iron with hearts and a chair's worth of room."""
    s0, s1, deep, top = c - 1.35, c + 1.35, 1.0, 4.9
    f.block(m, BLUE, s0, s1, top - .17, top, -.02, deep)
    run = [(s0 + .05, .0), (s0 + .05, deep - .06), (s1 - .05, deep - .06), (s1 - .05, .0)]
    if m.full:
        f.block(m, BELT_TONE, s0 - .03, s1 + .03, top - .03, top + .012, -.02, deep + .03)
    for (a, p), (b, q) in zip(run, run[1:]):
        for y in (top + .1, top + .84, top + .98):
            m.beam(RAILING, f.p(a, y, p), f.p(b, y, q), .04)
        long = max(abs(b - a), abs(q - p))
        count = round(long / (.13 if m.full else .5))
        for k in range(count + 1):
            t = k / count
            at = lambda y: f.p(a + (b - a) * t, y, p + (q - p) * t)
            m.beam(RAILING, at(top if k in (0, count) else top + .1), at(top + .98), .035 if k in (0, count) else .016)
    for k in range(6) if m.full else ():
        s = s0 + .32 + k * .41
        for side in (-1, 1):
            for y, up in ((top + .74, 1), (top + .32, -1)):
                curl = [(0, -.16), (.075, .0), (.06, .1), (.015, .08), (.03, .03)]
                wire(m, f, RAILING, [(s + side * u, y + up * v) for u, v in curl], deep - .06, .016, flat=True)
