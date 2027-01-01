"""The roof of the corner house: two hipped roofs of wavy asbestos sheets with steeper ends, the low roof of the annex,
brown eaves, gutters, pipes, aerials."""
import math

from halytskoho_10_parts import IRON, SHEET, ZINC, Wall
from old_roofs import Roof
from sight_kit import lathe, shade

SLATE, LINING = 'roof_slate__a09c96', 'wood_planks__b08a55'
EAVE, OVER, PITCH = 7.6, .4, .463
END, EAST = .62, .5                                         # slopes to the north and south, of the short wing eastwards
LOW_EAVE, LOW_OVER = 5.2, .36
WAVE, DEEP = .3, .022


class Hipped(Roof):
    """A roof whose sides differ in pitch and yet have one height at the eaves. `inset` counts steep metres."""

    def __init__(self, ring, over, east=PITCH, end=END, gables=()):
        super().__init__(ring, [(0, over * PITCH), (30, (30 + over) * PITCH)], over)
        self.steep = [(end if abs(n[1]) > .7 else east if n[0] > .7 else PITCH) / PITCH for *_, n in self.sides]
        self.gables = {i for i, side in enumerate(self.sides) if any(side[4][0] * g[0] + side[4][1] * g[1] > .7
                                                                     for g in gables)}
        self.slopes = [i for i in range(len(self.sides)) if i not in self.gables]

    def inset(self, i, p):
        return (super().inset(i, p) + self.over) * self.steep[i] - self.over


def meet(a, b, c, d):
    """Where the lines a-b and c-d cross."""
    u, v = (b[0] - a[0], b[1] - a[1]), (d[0] - c[0], d[1] - c[1])
    t = ((c[0] - a[0]) * v[1] - (c[1] - a[1]) * v[0]) / (u[0] * v[1] - u[1] * v[0])
    return a[0] + u[0] * t, a[1] + u[1] * t


def slopes(corners):
    """[(roof, wall, polygon)]: the long wing whole; the short one as far as its slopes lie over the long one."""
    nw, ne, east, inner, se, sw = corners
    long = Hipped([nw, meet(nw, ne, inner, se), se, sw], OVER)
    far = meet(east, inner, nw, sw)
    short = Hipped([nw, ne, east, far], OVER, EAST)
    middle = lambda roof, i: tuple((roof.sides[i][0][k] + roof.sides[i][1][k]) / 2 for k in (0, 1))
    near = lambda roof, p: min(range(4), key=lambda i: math.dist(middle(roof, i), p))
    yard = near(long, ((inner[0] + se[0]) / 2, (inner[1] + se[1]) / 2))
    hidden = near(short, ((nw[0] + far[0]) / 2, (nw[1] + far[1]) / 2))
    out = [(long, i, [(x, z) for x, _, z in face]) for i, face in long.faces()]
    for i, face in short.faces():
        part = [(x, z) for x, _, z in face]
        if i != hidden:
            part = Roof.cut(part, lambda p, i=i: short.inset(i, p) - long.inset(yard, p))
            if len(part) > 2:
                out.append((short, i, part))
    return out


def wavy(m, y, roof, i, part):
    """The sheets of one slope: half waves that run up it, from afar a plane."""
    a, _, _, d, _ = roof.sides[i]
    along = lambda p: (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]
    high = lambda p: y + EAVE + roof.rise(roof.inset(i, p))
    if not m.full:
        m.face(SLATE, [(x, high((x, z)), z) for x, z in part], (0, 1, 0))
        return
    marks = [along(p) for p in part]
    for k in range(math.floor(min(marks) / WAVE * 2), math.ceil(max(marks) / WAVE * 2)):
        s0, s1 = k * WAVE / 2, (k + 1) * WAVE / 2
        strip = Roof.cut(Roof.cut(part, lambda p: along(p) - s0), lambda p: s1 - along(p))
        lift = lambda p: DEEP * (1 if k % 2 else -1) * (2 * (along(p) - s0) / (s1 - s0) - 1)
        if len(strip) > 2:
            m.face(SLATE, [(x, high((x, z)) + lift((x, z)), z) for x, z in strip], (0, 1, 0))


def eaves(m, walls):
    """Brown boards under the edge of the roof and a gutter before it."""
    for f in walls:
        a, b = -1, 1
        if f.inner == 'right':                              # it runs into the wall of the other wing
            b = 0
        if f.inner == 'left':
            a = 0
        f.moulding(m, SHEET, [(.4, 7.655), (OVER - .02, 7.68), (OVER - .02, EAVE + .0), (.3, EAVE + .01)], 0,
                   f.length,
                   (-a if a else 0, b))
        s0, s1 = a * (OVER + .02), f.length + b * (OVER + .02)
        f.block(m, SHEET, s0, s1, EAVE - .12, EAVE - .015, OVER - .01, OVER + .1)


def eaves(m, walls):
    """Brown boards under the edge of the roof and a gutter before it."""
    for f in walls:
        a, b = f.inner != 'left', f.inner != 'right'        # an inner end runs into the wall of the other wing
        f.moulding(m, SHEET, [(.28, 7.556), (OVER - .02, 7.565), (OVER - .02, EAVE), (.25, EAVE + .01)], 0, f.length,
                   (a, b))
        f.block(m, SHEET, -a * (OVER + .02), f.length + b * (OVER + .02), EAVE - .1, EAVE - .012,
                OVER - .025, OVER + .05)


def low_roof(m, y, corners):
    """The roof of the annex: it leans on the tall end, its eaves are lined with boards (01)."""
    _, _, middle, inside, _, _ = corners[:6]
    east, inner = corners[6:]
    roof = Hipped([middle, east, inner, inside], LOW_OVER, end=.5, gables=((0, -1), (-1, 0)))
    for i, face in roof.faces():
        part = [(x, z) for x, _, z in face]
        for g in roof.gables:
            part = Roof.cut(part, lambda p, g=g: Roof.inset(roof, g, p))
        wavy(m, y + LOW_EAVE - EAVE, roof, i, part)
    for f, ends in ((Wall(east, middle, y), (1, 0)), (Wall(inner, east, y), (0, 1))):
        o = LOW_OVER
        f.moulding(m, LINING, [(0, LOW_EAVE - .06), (o - .02, LOW_EAVE - .05), (o - .02, LOW_EAVE - .01),
                               (0, LOW_EAVE + .08)], 0, f.length, ends)
        a, b = (-o - .01, 0) if ends[0] else (0, o + .01)
        f.block(m, SHEET, a, f.length + b, LOW_EAVE - .08, LOW_EAVE - .012, o - .025, o + .03)


def caps(m, y, faces):
    """Bent tin along ridges and hips."""
    seen = {}
    for roof, i, part in faces:
        for p, q in zip(part, part[1:] + part[:1]):
            h = [y + EAVE + roof.rise(roof.inset(i, r)) for r in (p, q)]
            key = tuple(sorted((tuple(round(v, 1) for v in p), tuple(round(v, 1) for v in q))))
            if min(roof.inset(i, p), roof.inset(i, q)) > -OVER + .1 or abs(h[0] - h[1]) > .5:
                seen.setdefault(key, []).append(((p[0], h[0] + .03, p[1]), (q[0], h[1] + .03, q[1])))
    for ends in seen.values():
        if len(ends) > 1 and math.dist(*ends[0]) > .5:
            m.beam(shade(SLATE, .9), *ends[0], .24, .07)


def aerials(m, y, c):
    """Three thin masts on the ridge (00)."""
    x, z = c
    for dz, tall, arms in ((3.4, 2.9, 1), (5.2, 1.5, 0), (-3.2, 1.7, 3)):
        top = (x, y + EAVE + 3.0 + tall, z + dz)
        m.beam(IRON, (x, y + EAVE + 2.8, z + dz), top, .045)
        for k in range(arms):
            m.beam(IRON, (x, top[1] - .1 - .16 * k, z + dz - (.55 - .12 * k)),
                   (x, top[1] - .1 - .16 * k, z + dz + .35 - .1 * k), .03)


def funnel(m, f, s, o, top=7.6):
    """The round zinc funnel under the end of a gutter."""
    lathe(m, ZINC, f.at(s, o), f.y + top - .42, [(.062, 0), (.066, .2), (.115, .3), (.115, .44)], 10)


def pipe(m, f, s, low, o=.2, corner=0.0):
    """A rainwater pipe of brown tin with zinc ends: a funnel at the gutter, a neck that runs back under the cornice,
    from `corner` metres aside when the funnel hangs at the corner of the eaves (01)."""
    far = OVER + .06
    funnel(m, f, s + corner, far)
    f.tube(m, SHEET, [(s + corner, 7.22, far), (s + corner, 7.05, far), (s, 6.72, o)], .11)
    f.tube(m, ZINC, [(s, 6.75, o), (s, 6.5, o)], .13)
    f.tube(m, SHEET, [(s, 6.55, o), (s, 1.45, o)], .12)
    f.tube(m, ZINC, [(s, 1.5, o), (s, low + .25, o), (s, low + .1, o + .2)], .13)
    straps(m, f, s, o, (1.9, 3.6, 5.4))


def straps(m, f, s, o, heights):
    for y in heights:
        f.block(m, IRON, s - .075, s + .075, y, y + .03, .04, o + .072)


def corner_pipe(m, f, s, low, o=.38):
    """The plain brown pipe that runs straight up the south-western corner to the eaves (00)."""
    f.tube(m, SHEET, [(s, 7.56, o), (s, low + .2, o), (s, low + .06, o + .15)], .12)
    straps(m, f, s, o, (1.4, 3.5, 5.6))


def end_pipe(m, f, s, low, o=.17):
    """The pipe of the east end: it comes down behind the balcony where the annex begins (01)."""
    far = OVER + .06
    funnel(m, f, s - .4, far)
    f.tube(m, SHEET, [(s - .4, 7.22, far), (s - .4, 7.05, far), (s, 6.62, o)], .11)
    f.tube(m, SHEET, [(s, 6.65, o), (s, low + .15, o)], .12)
    f.tube(m, ZINC, [(s, 5.02, o), (s, 4.6, o)], .135)
    straps(m, f, s, o, (1.9, 3.7))


def roof(m, y, corners, walls):
    """`corners`: the six of the tall part, then the two of the annex."""
    faces = slopes(corners[:6])
    for one in faces:
        wavy(m, y, *one)
    eaves(m, walls)
    low_roof(m, y, corners)
    if m.full:
        caps(m, y, faces)
        nw, _, _, _, se, _ = corners[:6]
        aerials(m, y, ((nw[0] + se[0]) / 2, (nw[1] + se[1]) / 2 + 1))
