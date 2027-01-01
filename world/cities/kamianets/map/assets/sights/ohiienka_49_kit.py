"""Shared by the parts of Ohiienka street 49: colours, raised slabs, cut courses, windows under flat arches, roller shutters.

A wall is a Wall of shevchenka_17_kit: `s` metres from its left end, heights over the common zero, `o` metres outwards.
Colours: the photographs were taken under a dark sky or against the sun, so the paints are scaled by the white pilasters.
"""
import math

from shevchenka_17_kit import Wall, rail, ribbon, run  # noqa: F401 (Wall is for the neighbours)
from sight_kit import DOWN, UP, Hole

RED, PINK, GROOVE = 'plaster_worn__9f6255', 'plaster_worn__b87f72', 'plaster_worn__85564c'
WHITE, STRING, REVEAL = 'plaster_worn__e3e2e0', 'plaster_worn__b9b1a6', 'plaster_worn__d5d5d4'
OCHRE, PALE, GREY = 'plaster_worn__c0916f', 'plaster_worn__c9b294', 'plaster_worn__b3a48e'
CREAM, PEACH, PEACH_DARK = 'plaster_worn__cfc3ac', 'plaster_worn__d3bb99', 'plaster_worn__a18b70'
PLINTH, STEP, BRICK = 'stone_plinth__9c9180', 'stone_plinth__8b8179', 'brick_red__5e3a34'
PVC, GLASS, SHUTTER, SHUTTER_DARK = 'plain__e6e8e9', 'glass__2f383b', 'metal_painted__cdd0d2', 'metal_painted__aeb2b6'
IRON, ZINC, GAS, RISER = 'metal_painted__1d1c1d', 'roof_tin__9aa1a5', 'metal_painted__c2a02c', 'metal_painted__7d4a40'
SLATE, TIN, TILE_RED, TILE_DARK = 'roof_slate__62625f', 'roof_tin__79848b', 'roof_metal_tile__74302c', 'roof_metal_tile__4a2e2d'
BOARDS, OLD_WOOD, SOFFIT = 'wood_planks__35291f', 'wood_planks__4b3a30', 'plain__c9c3b8'
RUST = 'brick_old__8c7f70'
# the cut courses downstairs
ROWS = ((1.32, 1.55), (1.59, 1.95), (1.99, 2.35), (2.39, 2.75), (2.79, 3.16), (3.2, 3.55), (3.59, 3.9))


class Segment(Hole):
    """An opening under a flat arch: a piece of a circle, not half an ellipse."""

    def top(self, grow=0.0, steps=5):
        half, rise = self.w / 2 + grow, self.arch
        r = (half * half + rise * rise) / (2 * rise)
        turn, base = math.asin(half / r), self.y + self.h + grow - r
        return [(self.s + r * math.sin(turn * (1 - 2 * k / steps)), base + r * math.cos(turn * (1 - 2 * k / steps)))
                for k in range(steps + 1)]


def slab(m, w, mat, outline, o0, o1):
    """A convex figure [(s, y), ...] raised from o0 to o1, without its hidden back; from afar its face alone."""
    d, n = w.f.d, w.f.out
    m.face(mat, [w.p(s, y, o1) for s, y in outline], n)
    if not m.full:
        return
    c = [sum(p[k] for p in outline) / len(outline) for k in (0, 1)]
    for p, q in zip(outline, outline[1:] + outline[:1]):
        side = (q[1] - p[1], p[0] - q[0])
        if side[0] * ((p[0] + q[0]) / 2 - c[0]) + side[1] * ((p[1] + q[1]) / 2 - c[1]) < 0:
            side = (-side[0], -side[1])
        m.face(mat, [w.p(*p, o0), w.p(*q, o0), w.p(*q, o1), w.p(*p, o1)], (d[0] * side[0], side[1], d[1] * side[0]))


def plate(m, w, mat, s0, s1, y0, y1, o0, o1):
    slab(m, w, mat, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], o0, o1)


def courses(m, w, mat, s0, s1, o=0.0, left=False, right=False):
    """Plaster cut like ashlar between two openings. `left`, `right`: an opening is there, the top course leans away from it."""
    for y0, y1 in ROWS if m.full and s1 - s0 > .1 else ():
        if y1 < 3.6:
            plate(m, w, mat, s0, s1, y0, y1, o, o + .035)
        else:
            a, b = s0 + .08 * left, s1 - .08 * right
            slab(m, w, mat, [(s0, y0), (s1, y0), (b, y1), (a, y1)], o, o + .035)


def keystone(m, w, mat, wall, s, half, o=0.0, awning=None):
    """The wall over a shuttered opening and the console that hangs there from the string. `awning`: the height of its
    ceiling, where the console is cut off."""
    if awning:
        plate(m, w, mat, s - .24, s + .24, 3.56, awning + .02, o, o + .07)
        return
    if m.full:
        slab(m, w, wall, [(s - half + .04, 3.54), (s + half - .04, 3.54), (s + half + .04, 3.9), (s - half - .04, 3.9)], o,
             o + .035)
        slab(m, w, mat, [(s - .17, 3.58), (s + .17, 3.58), (s + .2, 4.12), (s - .2, 4.12)], o + .07, o + .13)
        run(m, w, mat, s - .1, s + .1, [(.12, 3.6), (.17, 3.64), (.19, 3.72), (.14, 3.84), (.16, 4.0), (.2, 4.12)], o)
    slab(m, w, mat, [(s - .24, 3.56), (s + .24, 3.56), (s + .36, 4.12), (s - .36, 4.12)], o, o + .07)


def shutter(m, w, s, wide, y0, y1, o=0.0, wood=None):
    """A rolled down shutter of slats under its box; returns the hole. `wood`: a boarded door instead."""
    left, right, deep = s - wide / 2, s + wide / 2, .13
    paint = wood or SHUTTER
    if m.full:
        for a, b, c, e in ((left, left + .05, y0, y1), (right - .05, right, y0, y1)):
            rail(m, w, paint, a, b, c, e, o - deep, o + .03)
        count, d, n = max(1, round((y1 - y0) / (.12 if not wood else .5))), w.f.d, w.f.out
        for k in range(count):
            a, b = (y0 + (y1 - y0) * q / count for q in (k, k + 1))
            m.face(paint, [w.p(left + .05, a, o - .06), w.p(right - .05, a, o - .06), w.p(right - .05, b, o - .085),
                           w.p(left + .05, b, o - .085)], (n[0], .2, n[2]))
            if k == count - 1:
                continue                                    # the last slat ends under the lintel
            m.face(SHUTTER_DARK if not wood else paint, [w.p(left + .05, b, o - .085), w.p(right - .05, b, o - .085),
                                                         w.p(right - .05, b, o - .06), w.p(left + .05, b, o - .06)], DOWN)
        if not wood:
            rail(m, w, paint, left + .05, right - .05, y0, y0 + .07, o - .1, o - .045)
    if not wood:
        plate(m, w, WHITE, left - .04, right + .04, y1, y1 + .2, o, o + .17)
    return w.hole(s, y0, wide, y1 - y0, back=paint, deep=deep)


def window(m, w, s, y, wide, high, o=0.0, bar=.66, paint=PVC, middle=False, sill=WHITE, deep=.2, arch=.13):
    """A window under a flat arch: white reveals, a frame with a bar across, a sill; returns the hole.
    `middle`: two leaves under the bar. The full height is measured at the crown."""
    left, right, spring, cross = s - wide / 2, s + wide / 2, y + high - arch, y + high * bar
    hole = Segment(s, w.y + y, wide, high, arch=arch, back=GLASS, deep=deep)
    back, front = o - deep, o - deep + .08
    if m.full:
        for a, b, c, e, q in ((left, left + .08, y, spring, 0), (right - .08, right, y, spring, 0),
                              (left + .08, right - .08, y, y + .08, 0),
                              (left + .08, right - .08, cross - .05, cross + .05, .012),
                              *(((s - .06, s + .06, y + .08, cross - .05, .006),) if middle else ())):
            rail(m, w, paint, a, b, c, e, back, front + q)
        outer = [(q, h - w.y) for q, h in hole.top()]
        ribbon(m, w, paint, [(s + (q - s) * (1 - .16 / wide), h - .08) for q, h in outer], outer, front, .07)
        if sill:
            plate(m, w, sill, left - .1, right + .1, y - .1, y, o, o + .09)
    else:
        plate(m, w, paint, left, right, cross - .06, cross + .06, o, o + .06)
    hole.edge = REVEAL
    return hole


def wall(m, w, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=REVEAL):
    """A plastered face with openings whose reveals are painted white."""
    for h in holes:
        h.s -= (s0 + s1) / 2
    m.panel(mat, w.at(s0, o), w.at(s1, o), w.y + y0, w.y + y1, holes, edge=edge)


def sweep(m, f, plan, profile, mats):
    """A moulding round corners: `plan` is a closed line of (s, o), `mats` holds a colour for every side of it."""
    count, sides = len(plan), []
    for i in range(count):
        (a, b), (c, e) = plan[i], plan[(i + 1) % count]
        long = math.hypot(c - a, e - b)
        sides.append((-(e - b) / long, (c - a) / long))
    at = lambda i, out, y: f.p(plan[i][0] + (sides[i - 1][0] + sides[i][0]) * out, y,
                               plan[i][1] + (sides[i - 1][1] + sides[i][1]) * out)
    d, n = f.f.d, f.f.out
    for i, (u, v) in enumerate(sides):
        j = (i + 1) % count
        for (r, y0), (q, y1) in zip(profile, profile[1:]):
            flat = (d[0] * u + n[0] * v, d[1] * u + n[2] * v)
            m.face(mats[i], [at(i, r, y0), at(j, r, y0), at(j, q, y1), at(i, q, y1)],
                   (flat[0] * (y1 - y0), r - q, flat[1] * (y1 - y0)))


def fall(m, f, mat, points):
    """One plane of an awning through (s, y, o): tiles look up, a ceiling looks down."""
    m.face(mat, [f.p(*p) for p in points], DOWN if mat == SOFFIT else UP)
