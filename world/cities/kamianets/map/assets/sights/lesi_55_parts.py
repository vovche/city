"""Shared parts of the houses at Lesi Ukrainky street 55 and 63: windows, gables, dentils, crazy paving, roofs, pipes.

A wall is a lesi_38_parts.Wall: metres from its left end, heights over the top of the high foot of the house.
"""
import math

from lesi_38_parts import Wall, disc, leaf, sheet
from sight_kit import DOWN, UP, Hole, old_roofs, shade

RED, ROUGH, WHITE = 'plaster_worn__bd715f', 'plaster_worn__cc8576', 'plaster_worn__e8e3d5'
STONE, JOINT, LEDGE = 'plaster_worn__99927f', 'plain__403e39', 'plaster_worn__b9ae9c'
BROWN, GLASS, SHADE = 'wood_planks__6b3f2a', 'glass__2a3238', 'plain__c9bfa6'
TIN, ZINC, IRON = 'roof_tin__71858c', 'metal_painted__8b989e', 'metal_painted__1f2224'
SLATE = 'roof_slate__8f8c86'


def plane(m, f, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
    """A wall face `o` metres out of the line of the wall, with its openings."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, f.at(s0, o), f.at(s1, o), f.y + y0, f.y + y1, holes, edge=edge)


def ears(m, f, mat, s0, s1, y0, y1, o):
    """The two narrow sides of a part that stands `o` metres forward."""
    for a, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [f.p(a, y0, 0), f.p(a, y0, o), f.p(a, y1, o), f.p(a, y1, 0)], (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def doorway(m, f, mat, lining, span, door, y1, o, deep):
    """A wall face over the foot with a door that goes on down through the foot: no sill, lined sides and head.
    `span` and `door`: from, to; the door also its head."""
    (s0, s1), (a, b, head) = span, door
    for p, q, low in ((s0, a, 0), (b, s1, 0), (a, b, head)):
        plane(m, f, mat, p, q, low, y1, o)
    for s, sign in ((a, 1), (b, -1)) if m.full else ():
        m.face(lining, [f.p(s, 0, o - deep), f.p(s, 0, o), f.p(s, head, o), f.p(s, head, o - deep)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))
    if m.full:
        m.face(lining, [f.p(a, head, o - deep), f.p(b, head, o - deep), f.p(b, head, o), f.p(a, head, o)], DOWN)


def sash(m, f, s0, s1, y0, y1, rail, o=0.0, paint=BROWN, deep=.22, inner=None):
    """A sunk window: a crossbar at the height `rail`, one post under it, leaves of thinner bars; returns its opening."""
    c = (s0 + s1) / 2
    if not m.full:
        f.block(m, paint, c - .05, c + .05, y0, rail, o - .05, o + .055)
        f.block(m, paint, s0, s1, rail - .06, rail + .06, o - .05, o + .06)
        return f.hole(s0, s1, y0, y1)
    bar = lambda a, b, u, v, near, mat=paint: f.block(m, mat, a, b, u, v, o - deep + .012, o + near)
    for a, b, u, v in ((s0, s0 + .07, y0, y1), (s1 - .07, s1, y0, y1), (s0 + .07, s1 - .07, y0, y0 + .07),
                       (s0 + .07, s1 - .07, y1 - .07, y1)):
        bar(a, b, u, v, -.11)
    bar(s0 + .07, s1 - .07, rail - .05, rail + .05, -.09)
    bar(c - .05, c + .05, y0 + .07, rail - .05, -.095)
    for a, b in ((s0 + .07, c - .05), (c + .05, s1 - .07)):
        for u, v, w, h in ((a, a + .04, y0 + .07, rail - .05), (b - .04, b, y0 + .07, rail - .05),
                           (a + .04, b - .04, y0 + .07, y0 + .12), (a + .04, b - .04, rail - .1, rail - .05)):
            bar(u, v, w, h, -.15, inner or shade(paint, .85))
        u, v = (a + .04, a + .16) if a < c else (b - .16, b - .04)
        f.block(m, SHADE, u, v, y0 + .12, rail - .1, o - deep + .012, o - deep + .02)
    return f.hole(s0, s1, y0, y1, deep=deep)


def cellar(m, f, s0, s1, y0, y1, o, paint=BROWN):
    """A little window of the cellar under a flat arch, deep in the stone, its frame at the back."""
    deep, spring = .3, y1 - .09
    if m.full:
        for a, b, u, v in ((s0, s0 + .06, y0, spring), (s1 - .06, s1, y0, spring), (s0 + .06, s1 - .06, y0, y0 + .06),
                           (s0 + .06, s1 - .06, spring - .06, spring), (s0 + .1, s1 - .1, spring, y1 - .045)):
            f.block(m, paint, a, b, u, v, o - deep + .012, o - .19)
    return Hole((s0 + s1) / 2, f.y + y0, s1 - s0, y1 - y0, .09, back=GLASS, deep=deep)


def dentils(m, f, mat, s0, s1, y0, y1, o, pitch=.2, deep=.09):
    """A row of small square blocks under a cornice."""
    count = max(1, round((s1 - s0) / pitch)) if m.full else 0
    for k in range(count):
        s = s0 + (s1 - s0) * (k + .5) / count
        f.block(m, mat, s - pitch * .27, s + pitch * .27, y0, y1, o - .03, o + deep)


def gable(m, f, mat, s0, s1, y0, y1, o, band, cap=TIN, back=-.5, lift=.05):
    """Two raking cornices of `band` metres that meet at y1, under strips of sheet metal that run back over the roof."""
    c, up = (s0 + s1) / 2, (y1 - y0) / ((s1 - s0) / 2)
    for thick, near in ((band, o), (band * .45, o + .07)) if m.full else ((band, o),):
        cut = thick / up
        for sign, a in ((1, s0), (-1, s1)):
            f.shape(m, mat, [(a, y0), (a + sign * cut, y0), (c, y1 - thick), (c, y1)][::sign], near, near + .05)
    for sign, a in ((1, s0 - .06), (-1, s1 + .06)):
        low = y0 - .06 * up + lift
        sheet(m, cap, [f.p(a, low, o + .12), f.p(c, y1 + lift, o + .12), f.p(c, y1 + lift, back), f.p(a, low, back)], .045)


def crazy(m, f, s0, s1, y0, y1, o, holes=(), cell=.54):
    """Dark raised joints between broken slabs: a honeycomb with every corner pushed aside, nothing over the openings.
    Every seventh joint is missing, as in the photographs."""
    if not m.full:
        return
    rise, across = cell * .62, cell / 2

    def corner(i, j):
        mix = math.sin(i * 12.9898 + j * 78.233 + s0) * 43758.5453 % 1
        turn = math.sin(i * 39.346 + j * 11.135 + s0) * 24634.6345 % 1
        s = s0 + i * across + (mix - .5) * cell * .62
        y = y0 + j * rise + ((i + j) % 2 - .5) * rise * .5 + (turn - .5) * rise * .75
        return min(max(s, s0 + .01), s1 - .01), min(max(y, y0 + .01), y1 - .01)

    free = lambda p: not any(a - .07 < p[0] < b + .07 and u - .07 < p[1] < v + .05 for a, b, u, v in holes)
    for i in range(math.ceil((s1 - s0) / across) + 1):
        for j in range(math.ceil((y1 - y0) / rise) + 1):
            near = [(i + 1, j)] + ([(i, j + 1)] if (i + j) % 2 else [])
            for q in near:
                if math.sin(i * 5.17 + j * 17.3 + q[0]) * 9631.77 % 1 < .14:
                    continue
                p, r = corner(i, j), corner(*q)
                bend = (math.sin(i * 7.1 + j * 3.7 + q[0]) * .05, math.cos(i * 5.3 + j * 9.1 + q[1]) * .05)
                middle = tuple(min(max((p[k] + r[k]) / 2 + bend[k], (s0, y0)[k] + .01), (s1, y1)[k] - .01) for k in (0, 1))
                for a, b in ((p, middle), (middle, r)):
                    if math.dist(a, b) > .05 and free(a) and free(b) and free(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)):
                        rib(m, f, a, b, o)


def rib(m, f, a, b, o, wide=.03, rise=.014, mat=JOINT):
    """A raised joint with two sloping sides."""
    n = math.dist(a, b)
    u, v = -(b[1] - a[1]) / n * wide / 2, (b[0] - a[0]) / n * wide / 2
    for k in (1, -1):
        m.face(mat, [f.p(*a, o + rise), f.p(*b, o + rise), f.p(b[0] + u * k, b[1] + v * k, o + .001),
                       f.p(a[0] + u * k, a[1] + v * k, o + .001)], f.f.out)


def hipped(m, mat, ring, y, over, pitch, front, eaves):
    """A low hip roof over a rectangle with the boards under its eaves. On the wall `front` the eaves reach out only over
    the stretches `eaves`: elsewhere a gable stands before the roof."""
    roof = old_roofs.Roof(ring, [(0, 0), (30, 30 * pitch)], over)
    s = lambda p: (p[0] - front.at(0)[0]) * front.f.d[0] + (p[1] - front.at(0)[1]) * front.f.d[1]
    o = lambda p: (p[0] - front.at(0)[0]) * front.f.n[0] + (p[1] - front.at(0)[1]) * front.f.n[1]

    def pieces(part):
        yield roof.cut(part, lambda p: .05 - o(p))
        for a, b in eaves:
            yield roof.cut(roof.cut(roof.cut(part, lambda p: o(p) - .05), lambda p: s(p) - a), lambda p: b - s(p))

    brim, low = roof.outline(), y - over * pitch
    middle = [sum(p[k] for p in brim) / len(brim) for k in (0, 1)]
    for side, face in roof.faces():
        for part in pieces([(x, z) for x, _, z in face]):
            if len(part) > 2:
                m.face(mat, [(p[0], y + roof.rise(roof.inset(side, p)), p[1]) for p in part], UP)
    for part in pieces(brim):
        if len(part) < 3:
            continue
        m.face(soffit_of(mat), [(p[0], low - .06, p[1]) for p in part], DOWN)
        for a, b in zip(part, part[1:] + part[:1]):
            centre = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
            if min(abs(roof.inset(i, centre) + over) for i in range(4)) < .01:
                m.face(shade(mat, .6), [(a[0], low - .06, a[1]), (b[0], low - .06, b[1]), (b[0], low, b[1]), (a[0], low, a[1])],
                       (centre[0] - middle[0], 0, centre[1] - middle[1]))


def soffit_of(mat):
    """The boards under the eaves take the white of the cornice."""
    return WHITE if mat == SLATE else 'plaster_worn__e9ebea'


def gutter(m, f, s0, s1, y, o, r=.065):
    """A half-round gutter of sheet metal under the edge of the roof: `y` its brim, `o` its middle."""
    if not m.full:
        return
    bow = [(o + r * math.cos(math.pi * k / 5), y - r * math.sin(math.pi * k / 5)) for k in range(6)]
    for (a, u), (b, v) in zip(bow, bow[1:]):
        out, up = (a + b) / 2 - o, (u + v) / 2 - y
        for sign, mat in ((1, ZINC), (-1, shade(ZINC, .7))):
            m.face(mat, [f.p(s0, u, a), f.p(s1, u, a), f.p(s1, v, b), f.p(s0, v, b)],
                   (f.f.n[0] * out * sign, up * sign, f.f.n[1] * out * sign))
    for s, sign in ((s0, -1), (s1, 1)):
        for turn in (1, -1):
            m.face(ZINC, [f.p(s + sign * .003 * (turn > 0), v, a) for a, v in bow],
                   (f.f.d[0] * sign * turn, 0, f.f.d[1] * sign * turn))


def pipe(m, f, s, top, low, o=.1, out=.55):
    """A rainwater pipe with a funnel under the gutter and a shoe over the pavement."""
    if not m.full:
        return
    f.tube(m, ZINC, [(s, top, out), (s, top - .18, out), (s, top - .75, o + .06), (s, .25, o + .06), (s, -.02, o + .16),
                     (s, low + .22, o + .16), (s, low + .1, o + .28)], .11)
    f.block(m, ZINC, s - .1, s + .1, top - .1, top + .08, out - .1, out + .1)
    for y in (1.0, 2.4):
        f.block(m, shade(ZINC, .75), s - .07, s + .07, y, y + .03, -.02, o + .125)
