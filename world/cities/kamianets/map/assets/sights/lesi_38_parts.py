"""Parts of the house at Lesi Ukrainky street 38: a wall counted from its left end, mouldings, pilasters, windows, reliefs.

Heights are metres over the top of the dark plinth of the street front. Colours: photograph a-lesi-38/00 (2020), taken under
a grey sky, scaled by its white trim.
"""
import math

from sight_kit import DOWN, UP, Frame, Hole, shade

BLUE, PALE, WHITE = 'plaster_worn__9cc4e4', 'plaster_worn__d3dfd9', 'plaster_worn__e6e8e6'
PLINTH, PORTAL, DADO = 'plaster_worn__5f7090', 'plaster_worn__6f8291', 'plaster_worn__9ab6c6'
GREY, STONE = 'plaster_worn__bdc3c4', 'stone_plinth__8f8c84'
FRAME, SASH, DOOR = 'wood_planks__7d4a3b', 'plain__dfe3e2', 'wood_planks__9c5239'
GLASS, TIN, ZINC, IRON = 'glass__2c353a', 'roof_tin__aeb9c1', 'metal_painted__8f999f', 'metal_painted__1f2224'
ORNAMENT = shade(WHITE, .93)
CORNICE = [(0, 4.38), (.1, 4.41), (.1, 4.48), (.2, 4.55), (.27, 4.62), (.29, 4.73), (.41, 4.81), (.45, 4.93), (0, 4.96)]
BELT = [(0, 3.79), (.05, 3.8), (.05, 3.92), (.09, 3.95), (.12, 4.05), (.12, 4.1), (0, 4.13)]


class Wall:
    """A Frame counted from its left end, heights over the zero `y`."""

    def __init__(self, a, b, y):
        self.f, self.y = Frame(a, b), y
        self.length = self.f.length

    def at(self, s, o=0.0):
        return self.f.at(s - self.length / 2, o)

    def p(self, s, y, o=0.0):
        return self.f.p(s - self.length / 2, self.y + y, o)

    def panel(self, m, mat, s0, s1, y0, y1, holes=(), edge=None):
        for h in holes:
            h.s -= (s0 + s1) / 2
        m.panel(mat, self.at(s0), self.at(s1), self.y + y0, self.y + y1, holes, edge=edge)

    def hole(self, s0, s1, y0, y1, back=GLASS, deep=.24):
        return Hole((s0 + s1) / 2, self.y + y0, s1 - s0, y1 - y0, back=back, deep=deep)

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        half = self.length / 2
        self.f.block(m, mat, s0 - half, s1 - half, self.y + y0, self.y + y1, o0, o1)

    def shape(self, m, mat, outline, o, deep=0.0):
        self.f.shape(m, mat, [(s - self.length / 2, self.y + y) for s, y in outline], o, deep)

    def tube(self, m, mat, points, width):
        for a, b in zip(points, points[1:]):
            m.beam(mat, self.p(*a), self.p(*b), width)

    def moulding(self, m, mat, profile, s0, s1, mitre=(0, 0), step=0.0):
        """A profile [(metres out, height), ...] from s0 to s1. mitre 1: that end runs round a corner of the house.
        `step`: a part that stands forward of the moulding it breaks, a little higher and lower than that."""
        if not m.full:
            profile = [profile[0], max(profile, key=lambda q: (q[0], q[1])), profile[-1]]
        middle = (profile[0][1] + profile[-1][1]) / 2
        if step:
            profile = [(o + step, y + (.012 if y > middle else -.012)) for o, y in profile]
            profile = [(0, profile[0][1]), *profile, (0, profile[-1][1])]
        at = lambda k, y, o: self.p(s0 - o * mitre[0] if k == 0 else s1 + o * mitre[1], y, o)
        n = self.f.out
        for (o0, y0), (o1, y1) in zip(profile, profile[1:]):
            m.face(mat, [at(0, y0, o0), at(1, y0, o0), at(1, y1, o1), at(0, y1, o1)],
                   (n[0] * (y1 - y0), o0 - o1, n[2] * (y1 - y0)))
            for k, sign in ((0, -1), (1, 1)):
                if not mitre[k]:
                    m.face(mat, [at(k, y0, 0), at(k, y0, o0), at(k, y1, o1), at(k, y1, 0)],
                           (self.f.d[0] * sign, 0, self.f.d[1] * sign))

    def solid(self, m, s0, s1, y0, y1, o=-.3, half=.3):
        m.solid(self.at(s0, o), self.at(s1, o), half, self.y + y0, self.y + y1)


# --- carving ---
def leaf(m, f, mat, s, y, angle, long, wide, o, rise=.02):
    """A pointed leaf in relief, a ridge along its middle; `angle` in degrees from the right-hand side."""
    c, d = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    at = lambda u, v, q: f.p(s + c * u - d * v, y + d * u + c * v, q)
    tips = [at(-long / 2, 0, o), at(0, -wide / 2, o), at(long / 2, 0, o), at(0, wide / 2, o)]
    for a, b in zip(tips, tips[1:] + tips[:1]):
        m.face(mat, [a, b, at(0, 0, o + rise)], f.f.out)


def disc(m, f, mat, s, y, r, o, deep, sides=8):
    turn = 2 * math.pi / sides
    f.shape(m, mat, [(s + r * math.cos(turn * k), y + r * math.sin(turn * k)) for k in range(sides)], o, deep)


def coil(m, f, mat, s, y, r, turn, k, o, rise, wide, count):
    """A raised spiral band between two angles in degrees, narrowing to its eye; k = -1 mirrors it."""
    rows = []
    for q in range(count + 1):
        a, t = math.radians(turn[0] + (turn[1] - turn[0]) * q / count), q / count
        big = r * (1 - .72 * t)
        small = big - wide * (1 - .45 * t)
        rows.append([(s + k * d * math.cos(a), y + d * math.sin(a)) for d in (big, small)])
    for (a, b), (c, d) in zip(rows, rows[1:]):
        m.face(mat, [f.p(*p, o + rise) for p in (a, c, d, b)], f.f.out)
        for p, q, sign in ((a, c, 1), (b, d, -1)):
            u, v = ((p[0] + q[0]) / 2 - s) * sign, ((p[1] + q[1]) / 2 - y) * sign
            m.face(shade(mat, .9), [f.p(*p, o), f.p(*q, o), f.p(*q, o + rise), f.p(*p, o + rise)],
                   (f.f.d[0] * u, v, f.f.d[1] * u))


def capital(m, f, s, y, wide, o):
    """An Ionic capital .5 m high: heavy volutes that hang past the pilaster, a curved bowl between, a garland with drops."""
    if not m.full:
        f.block(m, WHITE, s - wide / 2 - .06, s + wide / 2 + .06, y + .2, y + .5, -.05, o + .05)
        f.block(m, WHITE, s - wide / 2, s + wide / 2, y, y + .2, -.05, o)
        return
    half = wide / 2
    f.block(m, WHITE, s - half, s + half, y, y + .6, -.05, o)
    f.block(m, WHITE, s - half - .03, s + half + .03, y, y + .04, -.05, o + .03)
    f.block(m, WHITE, s - half + .05, s + half - .05, y + .45, y + .49, -.05, o + .09)
    bowl = [(-.5, .27), (-.42, .2), (-.24, .13), (.24, .13), (.42, .2), (.5, .27), (.62, .45), (-.62, .45)]
    f.shape(m, shade(WHITE, .84), [(s + u * half, y + v) for u, v in bowl], o + .03, .035)
    for v, w in ((.255, .56), (.215, .5)):
        f.block(m, WHITE, s - half * w, s + half * w, y + v, y + v + .02, o - .01, o + .055)
    for k in (-1, 1):
        x, h = s + k * (half - .04), y + .37
        disc(m, f, shade(WHITE, .7), x, h, .112, o + .04, .12, 10)
        coil(m, f, WHITE, x, h, .12, (100, -400), k, o + .035, .05, .036, 13)
        disc(m, f, WHITE, x, h, .034, o + .085, .05, 6)
        disc(m, f, WHITE, s + k * (half + .005), y + .11, .034, o - .01, .05, 6)
        leaf(m, f, WHITE, s + k * (half - .012), y + .19, k * 80, .14, .04, o, .03)
        for u, v, a, long in ((.24, .095, 12, .14), (.52, .12, 28, .13), (.4, .075, -50, .07), (.62, .18, 62, .13)):
            leaf(m, f, WHITE, s + k * half * u, y + v, k * a, long, .05, o, .03)
        for u, a in ((.2, 75), (.42, 60)):
            leaf(m, f, WHITE, s + k * half * u, y + .355, k * a, .15, .055, o + .03, .03)
        leaf(m, f, WHITE, s + k * .035, y + .5, k * 40, .1, .04, o + .09, .02)
    leaf(m, f, WHITE, s, y + .355, 90, .16, .06, o + .03, .03)
    leaf(m, f, WHITE, s, y + .5, 90, .11, .05, o + .09, .025)
    disc(m, f, WHITE, s, y + .09, .036, o + .035, .04, 6)


def pilaster(m, f, s0, s1, foot=0.0, mat=WHITE):
    """Rustic blocks with sunk joints on a base, an Ionic capital at 3.12 m."""
    f.block(m, shade(mat, .84) if m.full else mat, s0 + .015, s1 - .015, foot + .3, 3.13, -.05, .07 if m.full else .1)
    f.block(m, mat, s0 - .06, s1 + .06, foot, foot + .4, -.05, .14)
    if m.full:
        f.block(m, mat, s0 - .03, s1 + .03, foot + .4, foot + .47, -.05, .12)
        for k in range(10):
            y = 3.12 - .267 * (k + 1)
            f.block(m, mat, s0, s1, max(y, foot + .47) + (.024 if k < 9 else 0), y + .267, -.05, .1)
    capital(m, f, (s0 + s1) / 2, 3.12, s1 - s0, .1)


def pair(m, f, s0, s1, mitre=(0, 0)):
    """Two pilasters, the belt and the cornice stepping forward over them."""
    wide = (s1 - s0 - .19) / 2
    pilaster(m, f, s0, s0 + wide)
    pilaster(m, f, s1 - wide, s1)
    out = lambda k, v: s0 - v if k == 0 else s1 + v
    f.moulding(m, WHITE, BELT, out(0, 0 if mitre[0] else .04), out(1, 0 if mitre[1] else .04), mitre, .07)
    f.moulding(m, WHITE, CORNICE, out(0, 0 if mitre[0] else .06), out(1, 0 if mitre[1] else .06), mitre, .05)


def cartouche(m, f, s, y, wide, ground):
    """The oval of leaves over a window, on a sunk white or on a blue field."""
    if ground != BLUE:
        f.block(m, ground, s - wide / 2 - .06, s + wide / 2 + .06, y - .21, y + .21, -.05, .02)
    if not m.full:
        f.block(m, ORNAMENT, s - wide * .4, s + wide * .4, y - .09, y + .09, -.05, .04)
        return
    outline = [(s + wide / 2 * a, y + .15 * b) for a, b in ((-1, 0), (-.72, -.5), (-.5, -.55), (-.2, -1), (.2, -1), (.5, -.55),
                                                           (.72, -.5), (1, 0), (.72, .5), (.5, .55), (.2, 1), (-.2, 1),
                                                           (-.5, .55), (-.72, .5))]
    f.shape(m, shade(WHITE, .86), outline, .035, .05)
    for k in (-1, 1):
        for u, v, a, long in ((.33, .05, 18, .2), (.33, -.05, -18, .2), (.16, .07, 48, .16),
                              (.16, -.07, -48, .16), (.42, 0, 0, .13)):
            leaf(m, f, WHITE, s + k * wide * u, y + v, k * a, long, .06, .035, .03)
    disc(m, f, WHITE, s, y, .055, .07, .04)


# --- windows ---
def window(m, f, s0, s1, y0, y1, rail, posts=(), low=(), paint=FRAME):
    """A brown window sunk in the wall: `rail` the height of its crossbar, `posts` full uprights, `low` those under the bar."""
    if not m.full:
        for a in (*posts, *low):
            f.block(m, paint, a - .06, a + .06, y0, rail if a in low else y1, -.05, .06)
        f.block(m, paint, s0, s1, rail - .07, rail + .07, -.05, .07)
        return f.hole(s0, s1, y0, y1)
    bar = lambda a, b, c, d, o=-.12, mat=paint: f.block(m, mat, a, b, c, d, -.225, o)
    for a, b, c, d in ((s0, s0 + .07, y0, y1), (s1 - .07, s1, y0, y1), (s0 + .07, s1 - .07, y0, y0 + .08),
                       (s0 + .07, s1 - .07, y1 - .07, y1)):
        bar(a, b, c, d)
    bar(s0 + .07, s1 - .07, rail - .06, rail + .05, -.105)
    bar(s0 + .07, s1 - .07, rail + .05, rail + .075, -.07)
    for a in posts:
        bar(a - .055, a + .055, y0 + .08, rail - .06, -.1)
        bar(a - .055, a + .055, rail + .075, y1 - .07, -.1)
    for a in low:
        bar(a - .045, a + .045, y0 + .08, rail - .06, -.11)
    cells = sorted((s0 + .07, s1 - .07, *(q for a in (*posts, *low) for q in (a - .05, a + .05))))
    for a, b in zip(cells[::2], cells[1::2]):               # the white inner sashes behind the panes
        bar(b - .07, b, y0 + .08, rail - .06, -.2, SASH)
        bar(a, a + .025, y0 + .08, rail - .06, -.2, SASH)
        f.block(m, 'glass__56656b', a + .025, a + (b - a) * .42, y0 + .08, rail - .06, -.225, -.215)
    return f.hole(s0, s1, y0, y1)


def bracketed(m, f, middle, half, ground, carved=True, sill=True):
    """The trim of a narrow window: carved strips, brackets with rosettes, a hood, a cartouche, a sill on consoles."""
    for k in (-1, 1):
        a, b = sorted((middle + k * (half + .18), middle + k * (half + .4)))
        f.block(m, WHITE, a, b, .9, 3.45, -.05, .06)
        f.block(m, WHITE, *sorted((middle + k * half, middle + k * (half + .18))), .9, 3.12, -.05, .03)
        f.block(m, WHITE, a - .03, b + .03, 3.44, 3.82, -.05, .16)
        if not m.full:
            continue
        c = (a + b) / 2
        f.block(m, WHITE, a - .05, b + .05, 3.76, 3.82, -.05, .2)
        for u, v in ((-.05, .05), (.05, .05), (-.05, -.05), (.05, -.05)):
            leaf(m, f, shade(WHITE, .82), c + u, 3.6 + v, 45 if u * v > 0 else -45, .11, .05, .16, .02)
        leaf(m, f, WHITE, c, 3.33, 90, .22, .14, .06, .05)
        for j in range(17) if carved else ():
            for q in (-1, 1):
                leaf(m, f, ORNAMENT, c + q * .04, 1.02 + .13 * j, 90 - q * 35, .13, .055, .06, .022)
        if not carved:
            f.block(m, ORNAMENT, a + .05, b - .05, 1.0, 3.0, -.05, .075)
    wide = half + .5
    f.moulding(m, WHITE, [(0, 3.81), (.14, 3.82), (.14, 3.92), (.2, 3.97), (.26, 4.05), (.27, 4.1), (0, 4.15)],
               middle - wide, middle + wide)
    cartouche(m, f, middle, 3.44, half * 1.8, ground)
    if sill:
        ledge(m, f, middle - wide, middle + wide)
        consoles(m, f, (middle - half - .29, middle + half + .29))


def ledge(m, f, s0, s1):
    f.moulding(m, WHITE, [(0, .69), (.08, .7), (.11, .78), (.18, .82), (.18, .88), (0, .9)], s0, s1)


def consoles(m, f, places):
    for s in places if m.full else ():
        f.block(m, WHITE, s - .12, s + .12, .3, .7, -.05, .05)
        f.block(m, WHITE, s - .14, s + .14, .62, .69, -.05, .09)
        for q in (-1, 1):
            leaf(m, f, ORNAMENT, s + q * .045, .5, 90 - q * 20, .2, .07, .05, .03)
        leaf(m, f, ORNAMENT, s, .4, 90, .14, .07, .05, .03)


def sheet(m, mat, pts, thick):
    """A slab through the given points, `thick` metres downwards."""
    low = [(x, y - thick, z) for x, y, z in pts]
    c = [sum(p[k] for p in pts) / len(pts) for k in (0, 2)]
    m.face(mat, pts, UP)
    m.face(mat, low, DOWN)
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        m.face(mat, [low[i], low[j], pts[j], pts[i]],
               ((pts[i][0] + pts[j][0]) / 2 - c[0], 0, (pts[i][2] + pts[j][2]) / 2 - c[1]))
