"""Walls, mouldings and windows of the school at Shevchenka street 24.

A wall is counted in metres from its left end seen from outside, heights over the foot of the white base. All
measures come from a camera fitted to photograph a-shev-24/00 (2014), see shevchenka_24.py. `Paint`: the front was
painted anew, the sides were not.
"""
import math
from collections import namedtuple

import lesi_38_parts
from sight_kit import DOWN, UP, Hole, shade
from shevchenka_17_kit import rail, ribbon

Paint = namedtuple('Paint', 'wall trim pier cornice lower upper')
FRONT = Paint('plaster_worn__dfca9f', 'plaster_worn__ebe6da', 'plaster_worn__e6e0d3', 'plaster_worn__e6e0d2',
              'wood_planks__8d8171', 'wood_planks__857c70')
SIDE = Paint('plaster_worn__c99d6c', 'plaster_worn__cfc2ab', 'plaster_worn__c4b8a4', 'brick_old__8f7762',
             'wood_planks__7b5440', 'wood_planks__8a8074')
PLASTIC = 'plain__eceeed'
STONE, GLASS, CURTAIN = 'stone_rubble__857d74', 'glass__39424a', 'plain__a7a9a3'
TIN, PIPE, ZINC, IRON = 'roof_tin__8f979c', 'metal_painted__cdb88c', 'metal_painted__7d7a76', 'metal_painted__1f2022'
TOP = 11.15                                                 # the upper edge of the cornice, the gutter over it
LOW, LOW_HALF, HEAD, RISE = 1.27, .67, 3.42, .17            # windows of the ground storey under flat arches
SILL, HALF, LINTEL = 6.1, .6, 8.33                          # windows of the upper storey
COURSE = .44                                                # height of a course of the painted ashlar
BASE = [(.12, 0), (.21, 0), (.21, .2), (.15, .26), (.15, .32), (.08, .42), (.08, .54), (0, .55)]
LEDGE = [(0, 1.0), (.08, 1.0), (.08, 1.12), (.14, 1.15), (.14, 1.23), (0, 1.26)]
FILLET = [(0, 4.33), (.13, 4.36), (.13, 4.42), (0, 4.45)]
STRING = [(0, 4.98), (.06, 5.0), (.06, 5.1), (.13, 5.16), (.26, 5.24), (.26, 5.35), (.12, 5.46), (0, 5.47)]
BAND = [(0, 9.87), (.12, 9.89), (.12, 10.0), (.18, 10.05), (.18, 10.14), (0, 10.19)]
CORNICE = [(0, 10.52), (.07, 10.55), (.07, 10.63), (.12, 10.65), (.12, 10.79), (.2, 10.86), (.42, 10.89), (.42, 11.0),
           (.5, 11.06), (.55, TOP), (0, TOP + .01)]
BROKEN = [(0, 10.5), (.08, 10.51), (.08, 10.6), (.15, 10.61), (.15, 10.7), (.22, 10.71), (.22, 10.8), (.31, 10.81),
          (.31, 10.91), (.42, 10.92), (.42, 11.03), (.52, 11.04), (.52, TOP), (0, TOP + .01)]
GUTTER = [(.5, TOP + .005), (.63, TOP + .02), (.63, TOP + .17), (.5, TOP + .19)]


class Wall(lesi_38_parts.Wall):
    """A wall whose parts have no hidden backs."""

    def quad(self, m, mat, s0, s1, y0, y1, o):
        m.face(mat, [self.p(s0, y0, o), self.p(s1, y0, o), self.p(s1, y1, o), self.p(s0, y1, o)], self.f.out)

    def slab(self, m, mat, s0, s1, y0, y1, o, back=0.0):
        """A block that stands `o` metres out of the wall."""
        self.quad(m, mat, s0, s1, y0, y1, o)
        if not m.full:
            return
        d = self.f.d
        for y, out in ((y0, DOWN), (y1, UP)):
            m.face(mat, [self.p(s0, y, back), self.p(s1, y, back), self.p(s1, y, o), self.p(s0, y, o)], out)
        for s, sign in ((s0, -1), (s1, 1)):
            m.face(mat, [self.p(s, y0, back), self.p(s, y0, o), self.p(s, y1, o), self.p(s, y1, back)],
                   (d[0] * sign, 0, d[1] * sign))

    def plane(self, m, mat, s0, s1, y0, y1, o=0.0, holes=(), edge=None):
        for h in holes:
            h.s -= (s0 + s1) / 2
        m.panel(mat, self.at(s0, o), self.at(s1, o), self.y + y0, self.y + y1, holes, edge=edge)


def gaps(s0, s1, cuts):
    """What is left of s0..s1 between the cuts."""
    out = []
    for a, b in sorted(cuts):
        if a - s0 > .06:
            out.append((s0, a))
        s0 = max(s0, b)
    return out + ([(s0, s1)] if s1 - s0 > .06 else [])


def sash(m, w, mat, c, half, y0, y1, deep, curtain, panes=False, arch=0.0):
    """Joinery before the glass: a frame, a transom, two leaves under it."""
    if not m.full:
        return
    o, s0, s1, cross = -deep + .1, c - half, c + half, y0 + (y1 - y0) * .63
    bar = lambda a, b, u, v, near=0.0: rail(m, w, mat, a, b, u, v, -deep + .01, o + near)
    bar(s0, s0 + .07, y0, y1 - arch * .7)
    bar(s1 - .07, s1, y0, y1 - arch * .7)
    bar(s0 + .07, s1 - .07, y0, y0 + .08)
    bar(s0 + .07, s1 - .07, y1 - arch * .55 - .07, y1 - arch * .1, -.02)
    bar(s0 + .07, s1 - .07, cross - .05, cross + .05, .02)
    bar(c - .05, c + .05, y0 + .08, cross - .05, .01)
    if panes:
        for a, b in ((s0 + .07, c - .05), (c + .05, s1 - .07)):
            bar(a, b, y0 + (cross - y0) * .66, y0 + (cross - y0) * .66 + .035, -.03)
    if curtain:
        a, b = (s0 + .08, s0 + .3) if curtain > 0 else (s1 - .3, s1 - .08)
        w.quad(m, CURTAIN, a, b, y0 + .09, cross - .06, -deep + .03)


def lower_window(m, w, paint, c, k, rich=True, blind=False):
    """Under a flat arch, in a smooth frame; on the front also a keystone. `blind`: a niche. Returns its opening."""
    back = shade(paint.wall, .93) if blind else GLASS
    hole = Hole(c, w.y + LOW, 2 * LOW_HALF, HEAD - LOW, RISE, back=back, deep=.27)
    if not m.full:
        w.quad(m, paint.trim, c - LOW_HALF - .2, c + LOW_HALF + .2, LOW, HEAD + .17, .02)
        w.quad(m, back, c - LOW_HALF, c + LOW_HALF, LOW, HEAD - .05, .045)
        return hole
    inner = [(s, y - w.y) for s, y in [(c + LOW_HALF, w.y + LOW)] + hole.top() + [(c - LOW_HALF, w.y + LOW)]]
    far = LOW_HALF + .2
    outer = [(s, y - w.y) for s, y in [(c + far, w.y + LOW)] + hole.top(.2) + [(c - far, w.y + LOW)]]
    ribbon(m, w, paint.trim, inner, outer, .07, .07)
    if not blind:
        sash(m, w, paint.lower, c, LOW_HALF, LOW, HEAD, .27, (1, 0, -1)[k % 3], rich, RISE)
    if paint.wall == FRONT.wall:
        w.shape(m, paint.trim, [(c - .1, HEAD + .21), (c + .1, HEAD + .21), (c + .15, 4.32), (c - .15, 4.32)], .1, .09)
    return hole


def upper_window(m, w, paint, c, k, hood='flat', rich=True, mat=None, blind=False):
    """A frame with a tablet and a hood over it, a sunk panel between two posts under the sill. Returns its opening."""
    back = shade(paint.wall, .93) if blind else GLASS
    hole = Hole(c, w.y + SILL, 2 * HALF, LINTEL - SILL, back=back, deep=.27)
    trim, a, b = paint.trim, c - HALF, c + HALF
    if not m.full:
        w.quad(m, trim, a - .24, b + .24, SILL, 8.6, .02)
        w.quad(m, back, a, b, SILL, LINTEL, .045)
        w.quad(m, trim, a - .36, b + .36, 8.9, 9.12, .1)
        return hole
    if not blind:
        sash(m, w, mat or paint.upper, c, HALF, SILL, LINTEL, .27, (0, 1, 0, -1)[k % 4])
    for s0, s1, y0, y1 in ((a - .17, a, SILL, 8.5), (b, b + .17, SILL, 8.5), (a, b, LINTEL, 8.5)):
        w.slab(m, trim, s0, s1, y0, y1, .1)
    w.slab(m, trim, a - .2, b + .2, 8.5, 8.57, .14)
    for s0, s1 in ((a - .29, a - .17), (b + .17, b + .29)) if rich else ():
        w.slab(m, trim, s0, s1, SILL, 8.86, .05)
    if hood == 'flat':
        w.moulding(m, trim, [(0, 8.86), (.08, 8.88), (.1, 8.96), (.24, 9.02), (.24, 9.09), (0, 9.13)], a - .36, b + .36)
    else:
        gable(m, w, trim, c, HALF + .42, 8.86, 9.5, .3)
    if rich:
        sunk_panel(m, w, trim, c)
    return hole


def gable(m, w, trim, c, half, y0, y1, out):
    """The little pediment over a window: a cornice and two raking bars."""
    w.moulding(m, trim, [(0, y0), (.08, y0 + .02), (out - .06, y0 + .08), (out - .06, y0 + .15), (0, y0 + .16)],
               c - half + .04, c + half - .04)
    foot = y0 + .16
    for sign in (-1, 1):
        side = [(c + sign * half, foot), (c, y1), (c, y1 - .15), (c + sign * (half - .36), foot)]
        w.shape(m, trim, side, out, out)


def sunk_panel(m, w, trim, c):
    """Two posts under the window and a frame between them; the wall itself shows inside of it."""
    for s in (c - HALF - .14, c + HALF + .14):
        w.slab(m, trim, s - .1, s + .1, 5.47, 5.93, .09)
    a, b = c - HALF - .04, c + HALF + .04
    for s0, s1, y0, y1 in ((a, b, 5.47, 5.57), (a, b, 5.85, 5.93), (a, a + .1, 5.57, 5.85), (b - .1, b, 5.57, 5.85)):
        rail(m, w, trim, s0, s1, y0, y1, 0, .05)


def pilaster(m, w, paint, s0, s1):
    """A flat pilaster of the upper storey with a foot and a head."""
    mat = paint.pier
    w.slab(m, mat, s0, s1, 5.47 if m.full else 5.3, 9.87, .09)
    if m.full:
        w.slab(m, mat, s0 - .04, s1 + .04, 5.47, 5.68, .14)
        w.slab(m, mat, s0 - .03, s1 + .03, 9.48, 9.54, .12)
        w.slab(m, mat, s0 - .03, s1 + .03, 9.66, 9.76, .13)
        w.slab(m, mat, s0 - .06, s1 + .06, 9.76, 9.88, .16)


def pier(m, w, paint, s0, s1):
    """White ashlar of the ground storey under a pair of pilasters: courses with open joints."""
    mat = paint.pier
    if not m.full:
        w.quad(m, mat, s0, s1, 1.26, 4.98, .06)
        return
    w.quad(m, shade(mat, .74), s0 + .02, s1 - .02, 1.24, 4.35, .04)
    for k in range(7):
        w.slab(m, mat, s0, s1, 1.27 + COURSE * k, 1.27 + COURSE * (k + 1) - .05, .09, .03)
    w.slab(m, mat, s0, s1, 4.44, 4.99, .06)


def joints(m, w, paint, s0, s1, windows, piers):
    """Painted joints between the windows of the ground storey, and the slanting ones round their arches."""
    if not m.full:
        return
    mat = shade(paint.wall, .8)
    cuts = [(c - LOW_HALF - .2, c + LOW_HALF + .2) for c in windows]
    for k in range(1, 7):
        y = 1.27 + COURSE * k - .025
        for a, b in gaps(s0, s1, piers + (cuts if y < HEAD + .1 else [(c - .75, c + .75) for c in windows])):
            w.quad(m, mat, a + .01, b - .01, y - .014, y + .014, .012)
    for c in windows:
        for turn in (-26, -14, 14, 26):
            u, v = math.sin(math.radians(turn)), math.cos(math.radians(turn))
            p = [(c + u * r * 1.0, 1.95 + v * r) for r in (1.75, 2.36)]
            if p[1][1] > 4.32:
                p[1] = (p[1][0], 4.32)
            m.face(mat, [w.p(p[0][0] - .014, p[0][1], .012), w.p(p[0][0] + .014, p[0][1], .012),
                         w.p(p[1][0] + .014, p[1][1], .012), w.p(p[1][0] - .014, p[1][1], .012)], w.f.out)


def dentils(m, w, mat, s0, s1):
    """Small teeth under the slab of the cornice: fronts, undersides and flanks."""
    count = max(1, round((s1 - s0) / .21)) if m.full else 0
    for k in range(count):
        s = s0 + (s1 - s0) * (k + .5) / count
        rail(m, w, mat, s - .055, s + .055, 10.65, 10.8, .12, .19)


def pipe(m, w, s, low, mat=PIPE, corner=0):
    """A downpipe 11 cm thick: a funnel under the gutter, a knee round the cornice, a shoe .15 m over the ground `low`.
    Its axis runs .22 m before the wall, just clear of the string course. `corner`: 1 or -1 for a pipe down the edge of
    the house at the right or the left end of the wall, set slantwise there."""
    if not m.full:
        return
    lean = .9 * corner                                      # as far beyond the end as out of the wall, but a little
    at = lambda y, o: (s + lean * o, y, o)
    w.tube(m, mat, [at(TOP + .1, .67), at(TOP - .14, .67)], .2)
    w.tube(m, mat, [at(TOP - .14, .67), at(TOP - .42, .6), at(TOP - .95, .22), at(low + .33, .22),
                    at(low + .15, .36)], .11)
    for k in range(5):
        y = low + 1.3 + (TOP - low - 3) * k / 4
        w.tube(m, mat, [at(y, .22), at(y + .05, .22)], .14)
