"""Walls, windows and mouldings of the old city hospital (city_hospital).

A Side is one wall of the outline: `s` metres from its left end seen from outside, heights over the top of the high foot
(LEVEL), `o` metres outwards. Its ends know the angle to the next wall, so mouldings meet in a mitre.
"""
import math

from sight_kit import DOWN, UP, Hole

LEVEL = 94.7                                                # the top of the foot in map heights
WHITE, GREY_TRIM = 'plaster_worn__d9d8d2', 'plaster_worn__b5aa9b'
GLASS, BROWN, PVC = 'glass__3d474d', 'wood_planks__4a2c22', 'plain__e6e8e8'
REVEAL = 'plaster_worn__c3c3bf'


class Side:
    def __init__(self, a, b, ka=0.0, kb=0.0):
        self.a, self.b, self.ka, self.kb = a, b, ka, kb
        self.length = math.dist(a, b)
        self.d = ((b[0] - a[0]) / self.length, (b[1] - a[1]) / self.length)
        self.n = (-self.d[1], self.d[0])
        self.out = (self.n[0], 0.0, self.n[1])

    def at(self, s, o=0.0):
        return self.a[0] + self.d[0] * s + self.n[0] * o, self.a[1] + self.d[1] * s + self.n[1] * o

    def p(self, s, y, o=0.0):
        x, z = self.at(s, o)
        return x, LEVEL + y, z

    def ends(self, o, s0=None, s1=None):
        """Where the wall ends `o` metres out: at the mitre, or at the given place."""
        return -self.ka * o if s0 is None else s0, self.length + self.kb * o if s1 is None else s1

    def panel(self, m, mat, y0, y1, holes=(), s0=None, s1=None, o=0.0, edge=None):
        s0, s1 = self.ends(o, s0, s1)
        middle = (s0 + s1) / 2
        for h in holes:
            h.s -= middle
            h.y += LEVEL
        m.panel(mat, self.at(s0, o), self.at(s1, o), LEVEL + y0, LEVEL + y1, holes, u0=middle, edge=edge)

    def run(self, m, profile, s0=None, s1=None, shut=(False, False)):
        """A moulding [(metres out, height, material of the piece that begins here), ...]; `shut`: ends to be closed."""
        for (o0, y0, mat), (o1, y1, _) in zip(profile, profile[1:]):
            (a0, b0), (a1, b1) = self.ends(o0, s0, s1), self.ends(o1, s0, s1)
            m.face(mat, [self.p(a0, y0, o0), self.p(b0, y0, o0), self.p(b1, y1, o1), self.p(a1, y1, o1)],
                   (self.n[0] * (y1 - y0), o0 - o1, self.n[1] * (y1 - y0)))
            for wanted, u, v, sign in ((shut[0], a0, a1, -1), (shut[1], b0, b1, 1)):
                if wanted:
                    m.face(mat, [self.p(u, y0, 0), self.p(u, y0, o0), self.p(v, y1, o1), self.p(v, y1, 0)],
                           (self.d[0] * sign, 0, self.d[1] * sign))

    def flat(self, m, mat, points, o):
        """A convex plate that faces outwards."""
        m.face(mat, [self.p(s, y, o) for s, y in points], self.out)

    def block(self, m, mat, s0, s1, y0, y1, o1, o0=0.0, low=True):
        """A block on the wall, without its hidden back."""
        p, d = self.p, self.d
        m.face(mat, [p(s0, y0, o1), p(s1, y0, o1), p(s1, y1, o1), p(s0, y1, o1)], self.out)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [p(s, y0, o0), p(s, y0, o1), p(s, y1, o1), p(s, y1, o0)], (d[0] * sign, 0, d[1] * sign))
        for y, out in ((y0, DOWN), (y1, UP)):
            if low or out is UP:
                m.face(mat, [p(s0, y, o0), p(s1, y, o0), p(s1, y, o1), p(s0, y, o1)], out)

    def ribbon(self, m, mat, inner, outer, o, deep=0.0):
        """A band between two curves, with both its rims when it stands `deep` metres off the wall."""
        for a, b, c, e in zip(inner, outer, outer[1:], inner[1:]):
            self.flat(m, mat, [a, b, c, e], o)
            if deep:
                normal = (c[1] - b[1], b[0] - c[0])
                sign = 1 if normal[0] * (b[0] - a[0]) + normal[1] * (b[1] - a[1]) > 0 else -1
                for u, v, k in ((b, c, sign), (a, e, -sign)):
                    m.face(mat, [self.p(*u, o), self.p(*v, o), self.p(*v, o - deep), self.p(*u, o - deep)],
                           (self.d[0] * normal[0] * k, normal[1] * k, self.d[1] * normal[0] * k))

    def solid(self, m, s0, s1, low, top):
        m.solid(self.at(s0, -.3), self.at(s1, -.3), .3, LEVEL + low, LEVEL + top)


def ring_sides(ring):
    """The walls of an outline with the mitres of its corners."""
    sides = [Side(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    for one, two in zip(sides, sides[1:] + sides[:1]):
        cos = max(-1.0, min(1.0, one.d[0] * two.d[0] + one.d[1] * two.d[1]))
        convex = two.d[0] * one.n[0] + two.d[1] * one.n[1] < 0
        one.kb = two.ka = math.tan(math.acos(cos) / 2) * (1 if convex else -1)
    return sides


def rim(h, grow, low=0.0):
    """The curve round an opening from its right foot over the top to the left one."""
    return [(h.s + h.w / 2 + grow, h.y - low), *h.top(grow), (h.s - h.w / 2 - grow, h.y - low)]


def sash(m, f, h, paint, deep, bars=(.42,), middle=True):
    """The frame in an opening: a rim, a post, a transom under the arch and thin bars (shares of the height)."""
    if not m.full:
        return
    o, spring = -deep + .07, h.y + h.h - h.arch
    f.ribbon(m, paint, rim(h, -.07), rim(h, 0), o)
    left, right = h.s - h.w / 2 + .05, h.s + h.w / 2 - .05
    f.block(m, paint, left, right, h.y, h.y + .08, o, -deep, low=False)
    if middle:
        f.block(m, paint, h.s - .04, h.s + .04, h.y + .08, h.y + h.h - .05, o + .01, -deep, low=False)
    if h.arch and bars is not None:
        f.block(m, paint, left, right, spring - .05, spring + .04, o + .02, -deep)
    for share in bars or ():
        y = h.y + (spring - h.y) * share
        f.flat(m, paint, [(left, y - .02), (right, y - .02), (right, y + .02), (left, y + .02)], o - .01)


def surround(m, f, h, mat, wide=.23, out=.05, sill=True, base=0.0):
    """A flat band round an opening on a sill with two feet; from afar one plate behind the pane."""
    if not m.full:
        a, b = h.s - h.w / 2 - wide, h.s + h.w / 2 + wide
        f.flat(m, mat, [(a, h.y - .14), (b, h.y - .14), *h.top(wide, 2)], base + .02)
        return
    f.ribbon(m, mat, rim(h, 0), rim(h, wide), base + out, out)
    left, right = h.s - h.w / 2 - wide, h.s + h.w / 2 + wide
    if sill:
        f.block(m, mat, left - .1, right + .1, h.y - .17, h.y, out + .05)
        for s in (left + .02, right - .22):
            f.block(m, mat, s, s + .2, h.y - .36, h.y - .17, out + .03)
    else:
        f.block(m, mat, left, right, h.y - .1, h.y, base + out + .02, base)


def arched(m, f, s, y, high, paint=BROWN, trim=WHITE, wide=1.06, deep=.42, sill=True, back=GLASS,
           plain=False):
    """A round-headed window with its surround; the hole goes to the panel. `plain`: no transom, no bars."""
    h = Hole(s, y, wide, high, arch=wide / 2, back=back, deep=deep)
    if back == GLASS:
        sash(m, f, h, paint, deep, None if plain else () if paint == PVC else (.42,))
    if trim:
        surround(m, f, h, trim, sill=sill)
    return h


def square(m, f, s, y, wide, high, paint=PVC, trim=WHITE, deep=.32, band=.13, back=GLASS, base=0.0):
    """A square window; `base`: how far its wall stands forward."""
    h = Hole(s, y, wide, high, back=back, deep=deep + base)
    sash(m, f, h, paint, deep, bars=(.36, .7))
    if trim:
        surround(m, f, h, trim, band, .04, False, base)
    return h


def triple(m, f, c, y, mat, back=GLASS, paint='metal_painted__3b3a38'):
    """An arched light between two narrow square ones under blind arches, all in stone bands."""
    holes = [arched(m, f, c, y, 1.95, paint, mat, 1.05, .3, sill=False, back=back)]
    for s in (c - 1.31, c + 1.31):
        h = Hole(s, y + .02, .54, 1.66, back=back, deep=.3)
        crown = Hole(s, y + .02, .54, 2.06, arch=.3)
        if m.full:
            sash(m, f, h, paint, .3, bars=(.25, .5, .75), middle=back == GLASS)
            f.ribbon(m, mat, rim(crown, 0), rim(crown, .17), .045, .045)
            f.block(m, mat, s - .27, s + .27, y + 1.68, y + 1.77, .04)
        holes.append(h)
    f.block(m, mat, c - 1.85, c + 1.85, y - .2, y - .105, .09)
    if m.full:
        for s in (c - 1.7, c - .75, c + .75, c + 1.7):       # short strips below the sill
            f.block(m, mat, s - .11, s + .11, y - .75, y - .2, .04)
    return holes


def quoins(m, f, right, mat, top, low=0.0, first=0):
    """Dressed blocks of two lengths on a corner; `right`: at the right end of the wall."""
    if not m.full:
        a, b = (f.length - .8, f.length + .05 * f.kb) if right else (-.05 * f.ka, .8)
        f.block(m, mat, a, b, low, top, .05)
        return
    count = round((top - low) / .56)
    step = (top - low) / count
    for k in range(count):
        wide = .95 if (k + first) % 2 else .72
        a, b = (f.length - wide, f.length + .075 * f.kb) if right else (-.075 * f.ka, wide)
        f.block(m, mat, a, b, low + step * k + .025, low + step * (k + 1), .075)


def patches(m, f, mat, spots, seed=1, o=.021):
    """Bare or repaired places of the wall: courses of stone of uneven length [(s, y, half width, half height), ...]."""
    for j, (s, y, wide, high) in enumerate(spots if m.full else ()):
        count = max(3, round(high / .085))
        for k in range(count):
            low, bulge = y - high + 2 * high * k / count, math.sin(math.pi * (k + .7) / (count + .4))
            left, right = (wide * (.3 + .55 * bulge + .22 * math.sin(seed + 5.1 * j + q * k)) for q in (2.3, 3.7))
            f.flat(m, mat, [(s - left, low), (s + right, low), (s + right, low + 2 * high / count),
                            (s - left, low + 2 * high / count)], o)


def joints(m, f, mat, rows, pitch, spots, o, holes=(), wide=.03):
    """Cut joints: a dark line under every course of `rows` (heights from the top down) and the upright ones between
    them, in turn; `spots`: from where to where along the wall. Openings with their bands stay free."""
    if not m.full:
        return
    s0, s1 = spots
    shut = lambda y0, y1: sorted((h.s - h.w / 2 - .16, h.s + h.w / 2 + .16) for h in holes
                                 if h.y - .16 < y1 and h.y + h.h + .16 > y0)
    for k, (top, y) in enumerate(zip(rows, rows[1:])):
        at = s0
        for a, b in [*shut(y - wide, y), (s1, s1)]:
            if min(a, s1) - at > .1:
                f.flat(m, mat, [(at, y - wide), (min(a, s1), y - wide), (min(a, s1), y), (at, y)], o)
            at = max(at, b)
        taken = shut(y, top - wide)
        for q in range(int((s1 - s0) / pitch) + 1):
            s = s0 + pitch * (q + (.35, .85)[k % 2])
            if s < s1 - .1 and not any(a < s + wide and s < b for a, b in taken):
                f.flat(m, mat, [(s, y), (s + wide, y), (s + wide, top - wide), (s, top - wide)], o)


def box(m, f, mat, s0, s1, y0, y1, o0, o1, top=None):
    """A free block before the wall, its back and bottom included."""
    f.block(m, mat, s0, s1, y0, y1, o1, o0)
    m.face(mat, [f.p(s, y, o0) for s, y in ((s0, y0), (s1, y0), (s1, y1), (s0, y1))], (-f.n[0], 0, -f.n[1]))
    if top:
        m.face(top, [f.p(s, y1 + .02, o) for s, o in ((s0, o0), (s1, o0), (s1, o1), (s0, o1))], UP)
