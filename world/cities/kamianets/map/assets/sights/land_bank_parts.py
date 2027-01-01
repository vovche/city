"""Parts of the former State bank: colours, rusticated ground floor, windows, mouldings, white corners.

The bank is built in its own metres and moved to the map at the end (commercial_bank_parts.place): x along the street front
from its south-west corner, z out to the street, y up from the white line over the black foot.
"""
import math

from boys_gymnasium_kit import archivolt, quad, spans
from commercial_bank_parts import slab
from commercial_bank_windows import Arch
from sight_kit import DOWN, UP, Hole

YELLOW, WHITE, OCHRE = 'plaster_worn__e8c982', 'plaster_worn__ece6d9', 'plaster_worn__dfb566'
FOOT, FRAME, GLASS = 'stone_plinth__2e2c2e', 'wood_planks__4d2622', 'glass__353f46'
CURTAIN, IRON, DARK = 'plain__a9a89e', 'metal_painted__1e1f21', 'plain__15130f'
TIN, EDGE, PIPE = 'roof_tin__9aa09f', 'metal_painted__4d4b48', 'metal_painted__7d8588'
SILL, HEAD, WIDE = .86, 3.29, 1.15                       # windows of the ground floor
UP_SILL, UP_HEAD, UP_WIDE = 5.32, 7.83, 1.08             # windows upstairs
ROW, FIRST = .325, .13                                    # courses of the ground floor
EAVES, TOP = 9.3, 11.28                                   # cornices of the wings and of the middle part
STRING = [(0, 3.98), (.08, 4.02), (.1, 4.16), (.16, 4.2), (.18, 4.36), (.32, 4.46), (.34, 4.56), (0, 4.6)]
LEDGE = [(0, 5.1), (.08, 5.13), (.12, 5.24), (0, 5.27)]
BAND = [(0, 8.38), (.06, 8.4), (.09, 8.52), (.15, 8.58), (.15, 8.64), (0, 8.67)]
CORNICE = [(0, 8.98), (.1, 9.0), (.14, 9.08), (.38, 9.12), (.42, 9.2), (.6, 9.25), (.62, 9.32), (0, 9.36)]


def fewer(m, profile):
    """A moulding seen from afar: its foot, its farthest point and its top."""
    return profile if m.full else [profile[0], max(profile), profile[-1]]


def thin(m, f, mat, s0, s1, y0, y1, o, back=0.0):
    """A raised course that ends against something: face, top and underside."""
    quad(m, f, mat, s0, s1, y0, y1, o)
    for y, way in ((y1, UP), (y0, DOWN)):
        m.face(mat, [f.p(s0, y, back), f.p(s1, y, back), f.p(s1, y, o), f.p(s0, y, o)], way)


def foot(m, f, s0, s1, low, places=()):
    """The black foot with barred cellar windows and the white line over it."""
    holes = [Hole(s, -1.05, .95, .5, back='dark', deep=.3) for s in places] if m.full else []
    for s in places if m.full else ():
        for k in range(4):
            quad(m, f, IRON, s - .3 + k * .2 - .012, s - .3 + k * .2 + .012, -1.05, -.55, -.04)
        quad(m, f, IRON, s - .47, s + .47, -.815, -.79, -.035)
    f.panel(m, FOOT, s0 - .05, s1 + .05, low, .0, holes, o=.05, edge=FOOT)
    slab(m, f, WHITE, s0 - .09, s1 + .09, -.02, .1, .09)


def glazing(m, f, s, y, w, h, o=-.2, transom=.7):
    """Brown frame: two leaves under a wide pane; a pale curtain behind one of them."""
    if not m.full:
        return
    for a, b, y0, y1, d in ((-w / 2, -w / 2 + .07, 0, h, 0), (w / 2 - .07, w / 2, 0, h, 0), (-.05, .05, 0, h * transom, .01),
                            (-w / 2, w / 2, 0, .08, .015), (-w / 2, w / 2, h - .07, h, .015),
                            (-w / 2, w / 2, h * transom - .04, h * transom + .04, .02)):
        quad(m, f, FRAME, s + a, s + b, y + y0, y + y1, o + d)
    side = 1 if int(s * 7) % 2 else -1
    a, b = sorted((s + side * .09, s + side * (w / 2 - .1)))
    quad(m, f, CURTAIN, a, b, y + .1, y + h * transom - .06, o - .06)


def low_window(m, f, s, y=SILL, h=HEAD - SILL, w=WIDE):
    """A window of the ground floor: white reveal and sill; its voussoirs belong to `rustic`."""
    glazing(m, f, s, y, w, h)
    if y > .5:
        slab(m, f, WHITE, s - w / 2 - .15, s + w / 2 + .15, y - .13, y, .13)
    return Hole(s, y, w, h, back=GLASS, deep=.28)


def key(m, f, s, y0, y1, half=.13, o=.14):
    """A keystone, wider at its top."""
    f.shape(m, WHITE, [(s - half, y0), (s + half, y0), (s + half * 1.35, y1), (s - half * 1.35, y1)], o, o if m.full else 0)


def rustic(m, f, s0, s1, windows, skip=(), plain=False):
    """White joints round yellow blocks; over every window a keystone, two pairs of slanting joints and a bent
    course; `plain`: flat joints and keystones alone, on the sides that no photograph shows."""
    if not m.full:
        for k in range(1, 12, 2):
            for a, b in spans(s0, s1, [(s - .7, s + .7) for s in windows] + list(skip)):
                quad(m, f, WHITE, a, b, FIRST + ROW * k - .03, FIRST + ROW * k + .03, .03)
        return
    tops = [(s - .72, s + .72) for s in windows]
    for k in range(12):
        y = FIRST + ROW * k
        beside = SILL - .15 < y + ROW and y < HEAD
        taken = [(a + .02, b - .02) for a, b in tops] if beside else [(a - .22, b + .22) for a, b in tops] if y > HEAD else []
        for a, b in spans(s0, s1, taken + list(skip)):
            if k:
                (quad if plain else thin)(m, f, WHITE, a, b, y - .024, y + .024, .035)
            wide = b - a
            count = max(1, round(wide / 1.15))
            for j in range(count):                       # upright joints, shifted from course to course
                s = a + wide * (j + (.3 if k % 2 else .7)) / count
                quad(m, f, WHITE, s - .022, s + .022, y + .024, y + ROW - .024, .03)
    for s in windows:
        key(m, f, s, HEAD + .03, 3.98)
        for side in () if plain else (-1, 1):
            for u, v in ((.3, .42), (.56, .78)):
                line = [(s + side * u - .025, HEAD), (s + side * u + .025, HEAD), (s + side * v + .025, 3.96),
                        (s + side * v - .025, 3.96)]
                f.shape(m, WHITE, line, .035, .035)
            f.shape(m, WHITE, sorted_ring([(s + side * .7, HEAD), (s + side * .75, HEAD), (s + side * .97, 3.7),
                                           (s + side * .92, 3.7)]), .035, .035)


def sorted_ring(points):
    """A slanting strip whose lower and upper sides both run from left to right."""
    low, high = sorted(points[:2]), sorted(points[2:])
    return [*low, high[1], high[0]]


def upper_window(m, f, s, plain=False, y=UP_SILL, h=UP_HEAD - UP_SILL, w=UP_WIDE):
    """A window of the wings: moulded frame with ears, keystone, the yellow panel under it."""
    top, x = y + h, w / 2
    glazing(m, f, s, y, w, h)
    for k in (-1, 1):
        a, b = sorted((s + k * x, s + k * (x + .3)))
        slab(m, f, WHITE, a, b, y - .05, top, .07)
        if m.full and not plain:
            quad(m, f, WHITE, *sorted((s + k * (x + .2), s + k * (x + .3))), y - .05, top, .1)
            slab(m, f, WHITE, *sorted((s + k * (x + .28), s + k * (x + .38))), top - .1, top + .28, .1)
    slab(m, f, WHITE, s - x - .3, s + x + .3, top, top + .28, .07)
    if m.full and not plain:
        slab(m, f, WHITE, s - x - .3, s + x + .3, top + .18, top + .28, .12, .07)
        key(m, f, s, top + .06, top + .56)
    return Hole(s, y, w, h, back=GLASS, deep=.28)


def inset(m, f, s0, s1, y0=4.72, y1=5.0, o=.05):
    """A yellow field in the white strip under the sills."""
    quad(m, f, YELLOW, s0, s1, y0, y1, o)


def strip(m, f, s0, s1):
    """The white strip between the string course and the sills."""
    quad(m, f, WHITE, s0, s1, 4.58, 5.12, .035)


def tall_window(m, f, s):
    """An arched window of the hall: moulded jambs with imposts, a round moulding of two steps, a keystone."""
    y, w, h, arch = 5.29, 1.69, 3.87, .845
    spring = y + h - arch
    if m.full:
        o = -.22
        for k in (-1, 1):
            quad(m, f, FRAME, *sorted((s + k * w / 2, s + k * (w / 2 - .08))), y, spring, o)
            quad(m, f, FRAME, s + k * .27 - .03, s + k * .27 + .03, y, spring + .72, o + .01)
            for a, b, c, d in ((.4, .72, .1, 1.75), ):
                quad(m, f, CURTAIN, *sorted((s + k * a, s + k * b)), y + c, y + d, o - .04)
        for level, thick in ((0, .09), (1.78, .1), (2.72, .1)):
            quad(m, f, FRAME, s - w / 2, s + w / 2, y + level, y + level + thick, o + .02)
        rim = [[(s + r * math.cos(math.pi * k / 10), spring + r * math.sin(math.pi * k / 10)) for k in range(11)]
               for r in (arch, arch - .08)]
        for a, b, c, d in zip(rim[0], rim[0][1:], rim[1][1:], rim[1]):
            m.face(FRAME, [f.p(*q, o) for q in (a, b, c, d)], f.out)
    for k in (-1, 1):
        slab(m, f, WHITE, *sorted((s + k * w / 2, s + k * 1.27)), y - .06, spring, .07)
        if m.full:
            slab(m, f, WHITE, *sorted((s + k * 1.08, s + k * 1.27)), y - .06, spring, .13, .07)
            slab(m, f, WHITE, *sorted((s + k * .845, s + k * 1.32)), spring, spring + .16, .18)
    archivolt(m, f, WHITE, s, spring, .845, 1.27, .07)
    if m.full:
        archivolt(m, f, WHITE, s, spring, 1.06, 1.27, .13)
    key(m, f, s, y + h + .03, 9.72, .14, .2)
    return Round(s, y, w, h, arch, back=GLASS, deep=.3)


class Round(Arch):
    """A round-headed opening as smooth as its moulding."""

    def top(self, grow=0.0, steps=8):
        return super().top(grow, steps if steps == 8 else 3)


def bands(m, f, s0, s1, y0, y1, step=ROW, mat=YELLOW, joint=WHITE, o=.07):
    """A pier or a corner of level blocks with grooves between them."""
    if not m.full:
        quad(m, f, mat, s0, s1, y0, y1, o)
        return
    quad(m, f, joint, s0, s1, y0, y1, .025)
    count = max(1, round((y1 - y0) / step))
    for k in range(count):
        a = y0 + (y1 - y0) * k / count
        thin(m, f, mat, s0, s1, a + .03, a + (y1 - y0) / count - .03, o, .02)


def corner(m, f, s0, s1):
    """A white corner of the wings, on both floors."""
    bands(m, f, s0, s1, .13, 3.95, mat=WHITE, joint=OCHRE)
    bands(m, f, s0, s1, 5.27, 8.36, mat=WHITE, joint=OCHRE)
    slab(m, f, WHITE, s0, s1, 4.6, 5.1, .06)


def wall(m, f, low, lower, upper, corners=(), cellar=(), gaps=(), bare=(), plain=False):
    """A side of the wings; `gaps`: what the middle part or the veranda hides; `bare`: openings without voussoirs."""
    over = [(h.s - h.w / 2 - .15, h.s + h.w / 2 + .15) for h in bare]
    for s0, s1 in spans(0, f.length, gaps):
        inside = lambda s: s0 < s < s1
        foot(m, f, s0, s1, low, [s for s in cellar if inside(s)])
        f.panel(m, YELLOW, s0, s1, 0, 4.0, [low_window(m, f, s) for s in lower if inside(s)] + [h for h in bare if inside(h.s)])
        f.panel(m, YELLOW, s0, s1, 4.0, EAVES, [upper_window(m, f, s, plain) for s in upper if inside(s)])
        strip(m, f, s0, s1)
    for s in upper if m.full else ():
        inset(m, f, s - .62, s + .62)
    rustic(m, f, 0, f.length, lower, [*gaps, *corners, *over], plain)
    for a, b in corners:
        corner(m, f, a, b)
    if m.full and not plain:                             # faint joints between the windows upstairs
        for k in range(1, 9):
            y = 5.3 + .335 * k
            for a, b in spans(.02, f.length - .02, [(s - .95, s + .95) for s in upper] + [*gaps, *corners]):
                quad(m, f, 'plaster_worn__f0d79c', a, b, y - .012, y + .012, .012)
