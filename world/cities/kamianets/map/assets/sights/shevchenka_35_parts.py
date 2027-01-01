"""Parts of the houses on Shevchenka street 35 and 37: mitred courses, painted joints, windows with low arches, parapet posts,
the iron railing between them, downpipes.

A wall is a shevchenka_17_kit.Wall: `s` metres from its left end, heights over the plinth top of number 37, `o` metres outwards.
"""
import math

from shevchenka_17_kit import Wall, arc, rail, ribbon, spiral, wire  # noqa: F401
from sight_kit import UP, Hole, lathe

CREAM, WHITE, YELLOW = 'plaster_worn__e8dfc8', 'plaster_worn__ebe8e1', 'plaster_worn__e4bf57'
WINE, PLINTH, TIN = 'wood_planks__5b2622', 'plaster_worn__8a625b', 'roof_tin__777b7d'
ZINC, IRON, GLASS = 'metal_painted__a3a9ac', 'metal_painted__1c1c1f', 'glass__3b454b'
# (metres out, height): the string under the frieze, the band at the window heads, the main cornice, its sheet-iron edge.
STRING = [(0, 3.8), (.05, 3.83), (.05, 3.89), (.1, 3.93), (.1, 3.97), (0, 3.99)]
BAND = [(0, 2.32), (.05, 2.35), (.05, 2.41), (.09, 2.45), (.09, 2.49), (0, 2.51)]
CORNICE = [(0, 4.1), (.06, 4.12), (.06, 4.18), (.17, 4.22), (.2, 4.27), (.33, 4.3), (.39, 4.39), (.42, 4.42)]
EDGE = [(.42, 4.42), (.47, 4.42), (.47, 4.47), (.42, 4.475)]


class Low(Hole):
    """An opening under a flat arch, a piece of a circle."""

    def top(self, grow=0.0, steps=8):
        half, rise = self.w / 2, self.arch
        r = (half * half + rise * rise) / (2 * rise)
        a = math.asin((half + grow) / (r + grow))
        low = self.y + self.h - r
        return [(self.s + (r + grow) * math.sin(a * (1 - 2 * k / steps)),
                 low + (r + grow) * math.cos(a * (1 - 2 * k / steps))) for k in range(steps + 1)]


def course(m, mat, path, y, profile, closed=False):
    """A moulding [(metres out, height), ...] mitred round the corners of a path of (x, z), its left end first."""
    count = len(path)
    sides = []
    for a, b in zip(path, path[1:] + path[:1]):
        long = math.dist(a, b)
        sides.append(((b[0] - a[0]) / long, (b[1] - a[1]) / long))

    def corner(i, o):
        before, after = sides[i - 1], sides[i]
        if not closed and i in (0, count - 1):
            before = after = sides[0 if i == 0 else count - 2]
        n, k = (-before[1], before[0]), (-after[1], after[0])
        f = o / (1 + n[0] * k[0] + n[1] * k[1])
        return path[i][0] + (n[0] + k[0]) * f, path[i][1] + (n[1] + k[1]) * f

    for i in range(count if closed else count - 1):
        j, d = (i + 1) % count, sides[i]
        for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
            (a, b), (c, e), (g, h), (p, q) = corner(i, o0), corner(j, o0), corner(j, o1), corner(i, o1)
            m.face(mat, [(a, y + y0, b), (c, y + y0, e), (g, y + y1, h), (p, y + y1, q)],
                   (-d[1] * (y1 - y0), o0 - o1, d[0] * (y1 - y0)))
    for i, side, sign in () if closed else ((0, 0, -1), (count - 1, count - 2, 1)):
        ring = [corner(i, o) for o, _ in profile]
        d = sides[side]
        for k in range(1, len(profile) - 1):
            m.face(mat, [(ring[q][0], y + profile[q][1], ring[q][1]) for q in (0, k, k + 1)], (d[0] * sign, 0, d[1] * sign))


def line(m, f, mat, p, q, o, wide=.018):
    """A painted joint between two points (s, height) of the wall."""
    wire(m, f, mat, [p, q], o, wide, flat='front')


def joints(m, f, mat, s0, s1, gaps, o=0.0, courses=((0, 2.32, .387), (2.51, 3.8, .322))):
    """Joints of the plaster blocks: courses (from, to, height), left out within the gaps (s0, s1, y0, y1)."""
    if not m.full:
        return
    for low, top, high in courses:
        count = round((top - low) / high)
        for k in range(count):
            y = low + high * k
            if k:
                cuts = [(a, b) for a, b, c, d in gaps if c < y < d]
                at = s0
                for a, b in sorted(cuts) + [(s1, s1)]:
                    if a - at > .05:
                        line(m, f, mat, (at, y), (a, y), o + .02)
                    at = max(at, b)
            s = s0 + (.62 if k % 2 else 1.2)
            while s < s1 - .15:
                if not any(a - .05 < s < b + .05 and c < y + high * .9 and d > y + high * .1 for a, b, c, d in gaps):
                    line(m, f, mat, (s, y + .01), (s, y + high - .01), o + .02)
                s += 1.16


def fan(m, f, mat, h, o, count=7):
    """The seven broad painted stones over a window, the outer ones nearly upright; `h` is its hole, still in the measure of
    the wall."""
    if not m.full:
        return
    inner = [(s, q - f.y) for s, q in h.top(.02, count)]
    crown, half = h.y + h.h - f.y + .42, h.w / 2
    outer = [(h.s + (s - h.s) * (1 + .12 / half), crown - .2 * ((s - h.s) / half) ** 2) for s, _ in inner]
    for p, q in zip(inner, outer):
        line(m, f, mat, p, q, o + .02)
    for p, q in zip(outer, outer[1:]):
        line(m, f, mat, p, q, o + .02)


def window(m, f, s, wide, o=0.0, sill=.79, spring=2.92, rise=.17, paint=WINE, light=False, lines=(2.3, 2.1, 1.08), posts=(0,)):
    """The hole of a window under a flat arch; draws its frame, leaves under an arched light, and the zinc sill.

    lines: heights of the rail under the light and of two thin bars; posts: uprights, metres from the middle."""
    deep, tin = .3, ZINC
    h = Low(s, f.y + sill, wide, spring + rise - sill, arch=rise, back=GLASS, deep=deep)
    left, right, back, front = s - wide / 2, s + wide / 2, o - deep + .02, o - deep + .1
    transom, upper, lower = lines
    if not m.full:
        rail(m, f, paint, s - .05, s + .05, sill, transom, o + .04, o + .07)
        rail(m, f, paint, left, right, transom - .06, transom + .06, o + .04, o + .07)
        return h
    curve = [(a, b - f.y) for a, b in h.top()]
    inside = [(s + (a - s) * (1 - .15 / wide), b - .075) for a, b in curve]
    ribbon(m, f, paint, inside, curve, front, front - back)
    for a, b in ((left, left + .075), (right - .075, right)):
        rail(m, f, paint, a, b, sill, spring, back, front)
    rail(m, f, paint, left + .075, right - .075, sill, sill + .11, back, front)
    rail(m, f, paint, left + .075, right - .075, transom - .05, transom + .05, back, front + .025)
    for c in posts:
        high = spring + rise - .09 if light else transom - .05
        rail(m, f, paint, s + c - .055, s + c + .055, sill + .11, high, back, front + .012)
    pale = 'plain__d9d7d0'
    edges = [left + .075, *(s + c + k for c in posts for k in (-.055, .055)), right - .075]
    for a, b in zip(edges[::2], edges[1::2]):
        rail(m, f, paint, a, b, upper - .025, upper + .025, back, front - .01)
        rail(m, f, paint, a, b, lower - .02, lower + .02, back, front - .01)
        for c, d in ((a, a + .02), (b - .02, b)):
            rail(m, f, pale, c, d, sill + .11, upper - .025, back, front - .04)
    f.block(m, tin, left - .07, right + .07, sill - .055, sill - .02, o - .02, o + .12, sunk=False)
    m.face(tin, [f.p(left, sill + .012, o - deep + .1), f.p(right, sill + .012, o - deep + .1), f.p(right, sill - .02, o + .1),
                 f.p(left, sill - .02, o + .1)], UP)
    return h


def grille(m, f, s, wide, o, sill=.79, spring=2.92):
    """The bent iron before three of the southern windows (a-ohi-20a/04): scrolls in pairs up a middle rod."""
    if not m.full:
        return
    left, right = s - wide / 2 + .04, s + wide / 2 - .04
    for a in (left, s, right):
        wire(m, f, IRON, [(a, sill + .03), (a, spring + (.12 if a == s else 0))], o, .016)
    for y in (sill + .12, sill + 1.1, spring - .05):
        wire(m, f, IRON, [(left, y), (right, y)], o, .016)
    for side in (-1, 1):
        for k in range(5):
            y = sill + .32 + .4 * k
            wire(m, f, IRON, spiral(s + side * wide * .21, y, wide * .19, side if k % 2 else -side, 90, 1.15, 9), o, .013)


# --- on the roof edge ---
def post(m, f, s0, s1, o0, o1, top=5.45, mat=CREAM, foot=4.4):
    """A parapet post: a white foot, a body, a cap with a sheet of tin. s0, s1: edges of the body."""
    f.block(m, WHITE, s0 - .03, s1 + .03, foot, 4.93, o0 - .03, o1 + .03, sunk=False)
    f.block(m, mat, s0, s1, 4.93, top - .18, o0, o1, sunk=False)
    cap(m, f, s0, s1, o0, o1, top)


def cap(m, f, s0, s1, o0, o1, top):
    """Three steps outwards and the tin lid, a little higher in the middle."""
    path = [f.at(s0, o1), f.at(s1, o1), f.at(s1, o0), f.at(s0, o0)]
    steps = [(0, top - .2), (.02, top - .185), (.02, top - .13), (.07, top - .08), (.09, top - .03)]
    course(m, WHITE, path, f.y, steps if m.full else [(0, top - .2), (.09, top - .03)], True)
    course(m, TIN, path, f.y, [(.09, top - .03), (.11, top - .035), (.11, top)], True)
    ring = [f.p(s, top, o) for s, o in ((s0 - .11, o1 + .11), (s1 + .11, o1 + .11), (s1 + .11, o0 - .11), (s0 - .11, o0 - .11))]
    peak = f.p((s0 + s1) / 2, top + .05, (o0 + o1) / 2)
    for a, b in zip(ring, ring[1:] + ring[:1]):
        m.face(TIN, [a, b, peak], UP)


def railing(m, f, s0, s1, o):
    """Rings between two rails, pointed rods through them."""
    low, top = 4.88, 5.1
    for y in (low, top):
        wire(m, f, IRON, [(s0, y), (s1, y)], o, .03)
    if not m.full:
        return
    count = max(1, round((s1 - s0) / .23))
    step = (s1 - s0) / count
    for k in range(count):
        c = s0 + step * (k + .5)
        wire(m, f, IRON, arc(c, (low + top) / 2, .085, .09, 0, 360, 10), o, .022)
    for k in range(count // 2 + 1):
        s = min(max(s0 + step * 2 * k, s0 + .04), s1 - .04)
        wire(m, f, IRON, [(s, 4.62), (s, 5.3)], o, .022)
        lathe(m, IRON, f.at(s, o), f.y, [(.008, 5.26), (.028, 5.3), (.002, 5.42)], 4)


def pipe(m, f, s, reach, foot, o=0.0, short=False, top=4.44):
    """A downpipe: a funnel under the cornice edge, a bend back to the wall, a spout. `short`: only the bend is left."""
    if not m.full:
        m.beam(ZINC, f.p(s, foot + .1, o + .1), f.p(s, 3.8, o + .1), .12)
        return
    funnel = [(.055, top - .3), (.055, top - .2), (.1, top - .06), (.11, top + .05), (.02, top + .04)]
    lathe(m, ZINC, f.at(s, o + reach), f.y, funnel, 8)
    bend = [(o + reach, top - .28), (o + reach, top - .42), (o + .1, 3.62)]
    for (o0, y0), (o1, y1) in zip(bend, bend[1:]):
        m.beam(ZINC, f.p(s, y0 + .02, o0), f.p(s, y1, o1), .1)
    if short:
        return
    lathe(m, ZINC, f.at(s, o + .1), f.y, [(.052, foot + .16), (.052, 3.66)], 8)
    for y in (3.3, 1.9, .5):
        lathe(m, ZINC, f.at(s, o + .1), f.y, [(.052, y), (.064, y + .01), (.064, y + .05), (.052, y + .06)], 8)
    m.beam(ZINC, f.p(s, foot + .2, o + .1), f.p(s, foot + .07, o + .27), .1)


def corner_pipe(m, f, s, side):
    """The downpipe at an outer corner: its funnel under the corner of the eaves, the pipe beside the corner, before neither
    wall; `side` = -1 at the left end of the wall."""
    at, low = s + side * .16, -.74
    if not m.full:
        m.beam(ZINC, f.p(at, low, -.02), f.p(at, 3.8, -.02), .12)
        return
    lathe(m, ZINC, f.at(s + side * .48, .48), f.y, [(.055, 4.14), (.055, 4.24), (.1, 4.38), (.11, 4.49), (.02, 4.48)], 8)
    m.beam(ZINC, f.p(s + side * .48, 4.18, .48), f.p(s + side * .48, 4.04, .48), .1)
    m.beam(ZINC, f.p(s + side * .48, 4.08, .48), f.p(at, 3.62, -.02), .1)
    lathe(m, ZINC, f.at(at, -.02), f.y, [(.052, low + .16), (.052, 3.66)], 8)
    for y in (3.3, 1.9, .5):
        lathe(m, ZINC, f.at(at, -.02), f.y, [(.052, y), (.064, y + .01), (.064, y + .05), (.052, y + .06)], 8)
    m.beam(ZINC, f.p(at, low + .2, -.02), f.p(at, low + .07, .16), .1)


def niche(m, f, s, o=0.0):
    """The hole of a small white niche with a round head; the arch painted round it in white lines."""
    h = Hole(s, f.y + .85, .49, .93, arch=.245, back=WHITE, deep=.13)
    if m.full:
        outer = [(s + .49, .98), *arc(s, 1.55, .49, .49, steps=12), (s - .49, .98)]
        for p, q in zip(outer, outer[1:]):
            line(m, f, WHITE, p, q, o + .02, .022)
        for a in (28, 62, 118, 152):
            c, z = math.cos(math.radians(a)), math.sin(math.radians(a))
            line(m, f, WHITE, (s + .27 * c, 1.54 + .27 * z), (s + .49 * c, 1.55 + .49 * z), o + .02, .022)
        for y in (.98, 1.42):
            for side in (-1, 1):
                line(m, f, WHITE, (s + side * .25, y), (s + side * .49, y), o + .02, .022)
    return h
