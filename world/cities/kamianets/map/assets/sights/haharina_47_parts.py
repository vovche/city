"""Parts of the building at Haharina street 47: colours, mouldings, windows with real depth, cut joints, downpipes.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the pavement at the front.
Colours from the sunlit walls of photograph c12-gag-47/00 and the shaded ones of 01, scaled by the white window frames.
"""
import math

from lesi_38_parts import Wall  # noqa: F401
from shevchenka_17_kit import arc, rail, ribbon
from sight_kit import Hole, shade

OCHRE, WHITE, PLINTH = 'plaster_worn__dba545', 'plaster_worn__e4decf', 'stone_plinth__8e877b'
JOINT, SEAM = shade(WHITE, .74), shade(OCHRE, .84)
SASH, BROWN, DOOR = 'plain__e6e9ea', 'wood_planks__5b3122', 'wood_planks__4b2019'
GLASS, PANE, ZINC = 'glass__2b3439', 'plain__20262a', 'metal_painted__8b9398'
IRON, GREEN = 'metal_painted__24211f', 'metal_painted__1f4b2b'
SLATE, TIN, STONE = 'roof_slate__77736d', 'roof_tin__6b6864', 'stone_plinth__a19d95'
FOOT = -1.1                                                 # walls go down to here

BELT = [(0, 4.16), (.06, 4.18), (.06, 4.3), (.13, 4.35), (.13, 4.42), (.22, 4.5), (.3, 4.55), (.3, 4.64), (0, 4.73)]
SILLS = [(0, 5.12), (.05, 5.14), (.05, 5.19), (.1, 5.23), (.1, 5.28), (0, 5.31)]
STRING = [(0, 9.5), (.05, 9.52), (.05, 9.65), (.1, 9.69), (.1, 9.77), (.17, 9.84), (.17, 9.9), (0, 9.94)]
CROWN = [(0, 10.4), (.07, 10.42), (.07, 10.56), (.15, 10.62), (.15, 10.72), (.32, 10.8), (.32, 10.9), (.45, 11.0),
         (0, 11.01)]
EAVES = [(0, 8.38), (.07, 8.4), (.07, 8.52), (.17, 8.58), (.17, 8.76), (.4, 8.86), (.4, 8.94), (.48, 9.02), (0, 9.03)]


class Arch(Hole):
    """A round-arched opening whose curve is fine enough to be looked at closely."""

    def top(self, grow=0.0, steps=14):
        return super().top(grow, max(steps, 6))


class Bow(Hole):
    """An opening under a flat bow: a piece of a circle that meets the jambs at an angle."""

    def top(self, grow=0.0, steps=12):
        half, turn = self.w / 2, max(steps, 6)
        r = (half * half + self.arch ** 2) / (2 * self.arch)
        low, r, half = self.y + self.h - r, r + grow, half + grow
        end = math.asin(half / r)
        angles = [end * (1 - 2 * k / turn) for k in range(turn + 1)]
        return [(self.s + r * math.sin(q), low + r * math.cos(q)) for q in angles]


def sash(m, f, mat, s0, s1, y0, y1, o, uprights, levels, wide=.07):
    """A window frame before the glass: its rim, uprights up to the lowest rail, rails."""
    for a, b, c, d in ((s0, s0 + wide, y0, y1), (s1 - wide, s1, y0, y1), (s0 + wide, s1 - wide, y0, y0 + wide),
                       (s0 + wide, s1 - wide, y1 - wide, y1)):
        rail(m, f, mat, a, b, c, d, o - .08, o)
    for y in levels:
        rail(m, f, mat, s0 + wide, s1 - wide, y - .035, y + .035, o - .08, o + .012)
    for s in uprights:
        rail(m, f, mat, s - .035, s + .035, y0 + wide, min((*levels, y1 - wide)), o - .08, o + .006)


def casing(m, f, s0, s1, y0, y1, wide=.29, low=.08):
    """The white frame round a square window in two steps, its sill."""
    line = lambda g: [(s0 - g, y0 - low), (s0 - g, y1 + g), (s1 + g, y1 + g), (s1 + g, y0 - low)]
    if not m.full:
        ribbon(m, f, WHITE, line(0), line(wide), .05, .05)
        return
    ribbon(m, f, WHITE, line(-.004), line(wide - .09), .045, .05, ends=True)
    ribbon(m, f, WHITE, line(wide - .11), line(wide), .085, .09, ends=True)
    f.block(m, WHITE, s0 - .05, s1 + .05, y0 - .1, y0 + .012, -.12, .12)


def window(m, f, c, wide, y0, y1, mat=SASH, lights=2, top=.27, deep=.2, trim=.29, grille=False, panes=()):
    """A square window: `lights` leaves under one upper light that takes the share `top` of the height."""
    s0, s1, bar = c - wide / 2, c + wide / 2, y1 - (y1 - y0) * top
    if trim:
        casing(m, f, s0, s1, y0, y1, trim)
    if m.full:
        o = .07 - deep
        sash(m, f, mat, s0, s1, y0, y1, o, [s0 + wide * k / lights for k in range(1, lights)], [bar])
        for k in range(lights if panes else 0):
            a, b = s0 + wide * k / lights + .035, s0 + wide * (k + 1) / lights - .035
            for t in panes:
                y = bar - (bar - y0) * t
                rail(m, f, mat, a, b, y - .015, y + .015, o - .07, o - .012)
        if grille:
            lattice(m, f, s0 + .07, s1 - .07, y0 + .07, y1 - .07, o - .055)
    else:
        rail(m, f, mat, c - .04, c + .04, y0, bar, .04, .08)
        rail(m, f, mat, s0, s1, bar - .05, bar + .05, .04, .08)
    return f.hole(s0, s1, y0, y1, back=GLASS if m.full else PANE, deep=deep)


def lattice(m, f, s0, s1, y0, y1, o):
    """The iron bars behind the lower windows of the southern wing: a pattern of upright oblongs."""
    pale, rows = 'metal_painted__9aa09c', max(3, round((y1 - y0) / .27))
    for k in range(1, 6):
        s = s0 + (s1 - s0) * k / 6
        rail(m, f, pale, s - .008, s + .008, y0, y1, o - .01, o)
    for j in range(1, rows):
        for k in range(6):
            y = y0 + (y1 - y0) * (j + (k % 2) * .5 - .25) / rows
            a, b = (s0 + (s1 - s0) * q / 6 for q in (k, k + 1))
            rail(m, f, pale, a + .008, b - .008, y - .008, y + .008, o - .01, o)


def arched(m, f, c, y0, spring, r, deep=.27, balcony=False):
    """A tall window with a round head: a half round light, a band, three leaves; archivolt, imposts, white reveal."""
    s0, s1, bars = c - r, c + r, (spring + .03, spring - .53)
    steps = 14 if m.full else 6
    curve = lambda q: arc(c, spring, q, q, steps=steps)
    if m.full:
        ribbon(m, f, WHITE, curve(r - .004), curve(r + .3), .06, .07)
        ribbon(m, f, WHITE, curve(r + .28), curve(r + .4), .105, .11)
        for k in (-1, 1):
            a, b = sorted((c + k * (r - .03), c + k * (r + .42)))
            f.block(m, WHITE, a, b, spring - .17, spring - .02, .05 - deep, .12)
            a, b = sorted((c + k * (r - .015), c + k * (r + .4)))
            f.block(m, WHITE, a, b, spring - .23, spring - .16, .05 - deep, .07)
        o = .07 - deep
        for a, b, y1 in ((s0, s0 + .07, spring), (s1 - .07, s1, spring)):
            rail(m, f, SASH, a, b, y0, y1, o - .08, o)
        ribbon(m, f, SASH, curve(r - .08), curve(r), o, .08)
        for y in (y0 + .035, *bars):
            rail(m, f, SASH, s0 + .07, s1 - .07, y - .035, y + .035, o - .08, o + .012)
        for k in (-1, 1):
            s = c + k * r * .34
            rail(m, f, SASH, s - .035, s + .035, y0 + .07, bars[1], o - .08, o + .006)
        if balcony:
            f.block(m, SASH, s0 + .07, s1 - .07, y0 + .07, y0 + .8, o - .08, o - .02)
        else:
            f.block(m, WHITE, s0 - .06, s1 + .06, y0 - .06, y0 + .012, -.1, .14)
    else:
        ribbon(m, f, WHITE, curve(r), curve(r + .4), .07, .07)
        for y in bars:
            rail(m, f, SASH, s0, s1, y - .045, y + .045, .04, .08)
        for k in (-1, 1):
            rail(m, f, SASH, c + k * r * .34 - .04, c + k * r * .34 + .04, y0, bars[1], .04, .08)
    return Arch(c, f.y + y0, 2 * r, spring + r - y0, arch=r, back=GLASS if m.full else PANE, deep=deep)


def bowed(m, f, c, wide, y0, spring, rise, deep=.27, trim=.29):
    """The upper window of a side wall: a flat bow, one moulded band of equal width from sill to sill, three lights."""
    s0, s1, o = c - wide / 2, c + wide / 2, .07 - deep
    bow = Bow(c, y0, wide, spring + rise - y0, arch=rise)
    line = lambda g: [(s1 + g, y0 + .012), *bow.top(g, 12 if m.full else 6), (s0 - g, y0 + .012)]
    if m.full:
        ribbon(m, f, WHITE, line(-.004), line(trim - .08), .05, .06, ends=True)
        ribbon(m, f, WHITE, line(trim - .1), line(trim), .09, .1, ends=True)
        f.block(m, WHITE, s0 - .06, s1 + .06, y0 - .15, y0 + .012, o - .03, .16)
        ribbon(m, f, SASH, line(-.1), line(-.002), o, .08)
        uprights, back = (o - .08, o + .006), (o - .08, o + .012)
    else:
        ribbon(m, f, WHITE, line(0), line(trim), .07, .07)
        uprights = back = .04, .08
    bar = spring - .2
    rail(m, f, SASH, s0 + .1, s1 - .1, y0 + .012, y0 + .1, *back)
    rail(m, f, SASH, s0 + .1, s1 - .1, bar - .05, bar + .05, *back)
    for k in (1, 2):
        s = s0 + wide * k / 3
        rail(m, f, SASH, s - .045, s + .045, y0 + .1, bar - .05, *uprights)
    bow.y, bow.back, bow.deep = f.y + y0, GLASS if m.full else PANE, deep
    return bow


def rustic(m, f, s0, s1, y0, y1, rows, wrap=(0, 0)):
    """A white strip with cut joints. `wrap`: an end that runs round a corner of the house stands out there too."""
    a, b = s0 - .06 * wrap[0], s1 + .06 * wrap[1]
    if not m.full:
        f.block(m, WHITE, a, b, y0, y1, -.3, .06)
        return
    f.block(m, JOINT, a + (.03 if wrap[0] else .02), b - (.03 if wrap[1] else .02), y0 + .01, y1 - .01,
            -.3, .03)
    for k in range(rows):
        low, high = (y0 + (y1 - y0) * q / rows for q in (k, k + 1))
        f.block(m, WHITE, a, b, low + (.022 if k else .004), high - (.022 if k < rows - 1 else .004), -.28, .065)


def joints(m, f, levels, spans, o=.02):
    """Thin scored lines of the ochre plaster."""
    for y in levels if m.full else ():
        for a, b in spans:
            m.face(SEAM, [f.p(a, y - .012, o), f.p(b, y - .012, o), f.p(b, y + .012, o), f.p(a, y + .012, o)], f.f.out)


def drain(m, f, s, path, r=.065, mat=ZINC):
    """A round zinc downpipe through [(metres out, height), ...] from its funnel to its shoe, in one piece."""
    if not m.full:
        return
    d, n, sides, rings = f.f.d, f.f.out, 8, []
    for k, (o, y) in enumerate(path):
        (a, b), (c, e) = path[max(k - 1, 0)], path[min(k + 1, len(path) - 1)]
        long = math.hypot(c - a, e - b)
        u, v = -(e - b) / long, (c - a) / long               # across the pipe in the plane of the drawing
        rings.append([f.p(s + r * math.cos(t), y + v * r * math.sin(t), o + u * r * math.sin(t))
                      for t in (2 * math.pi * j / sides for j in range(sides))])
    for (low, high), (p, q) in zip(zip(rings, rings[1:]), zip(path, path[1:])):
        long = math.dist(p, q)
        u, v = -(q[1] - p[1]) / long, (q[0] - p[0]) / long
        for j in range(sides):
            t, i = 2 * math.pi * (j + .5) / sides, (j + 1) % sides
            c, e = math.cos(t), math.sin(t)
            out = (d[0] * c + n[0] * u * e, v * e, d[1] * c + n[2] * u * e)
            m.face(mat, [low[j], low[i], high[i], high[j]], out)
    o, y = path[0]
    f.block(m, mat, s - .15, s + .15, y - .05, y + .16, o - .15, o + .15)
    for (a, b), (c, e) in zip(path, path[1:]):
        for t in (.12, .88) if b - e > 2 else ():
            at = b + (e - b) * t
            f.block(m, IRON, s - .085, s + .085, at, at + .035, 0, a + .08)
