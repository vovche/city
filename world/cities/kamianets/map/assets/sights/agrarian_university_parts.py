"""Walls, windows and mouldings of the agrarian university (agrarian_university).

A Wall is one side of the outline: `s` metres from its left end seen from outside, heights over the floor of the
ground storey (FLOOR), `o` metres outwards. Its ends know the next wall, so mouldings meet in a mitre.
"""
import math

from city_hospital_parts import LEVEL, Side
from sight_kit import UP, Hole, triangulate

FLOOR = 100.3                                               # map height of the top of the black band over the foot
LIFT = FLOOR - LEVEL
PLASTER, DARK_PLASTER, FOOT = 'plaster_worn__a89580', 'plaster_worn__7c6b5f', 'plaster_worn__8d7d6d'
TRIM, JOINT, BAND = 'plaster_worn__e0d4bd', 'plaster_worn__c9bba5', 'plaster_worn__3a3430'
GLASS, SKY_GLASS, FRAME = 'glass__3c464d', 'glass__5a7183', 'plain__e9e6df'
PEACH, BRICK, PIPE = 'plaster_worn__cba47b', 'brick_red__c9ae84', 'metal_painted__6b5d55'
INK, GREY = 'plain__2f332f', 'plain__4d4a50'


class Wall(Side):
    """A Side whose heights count from FLOOR."""

    def p(self, s, y, o=0.0):
        return super().p(s, y + LIFT, o)

    def panel(self, m, mat, y0, y1, holes=(), s0=None, s1=None, o=0.0, edge=TRIM):
        for h in holes:
            h.y += LIFT
        super().panel(m, mat, y0 + LIFT, y1 + LIFT, holes, s0, s1, o, edge)

    def solid(self, m, s0, s1, low, top):
        super().solid(m, s0, s1, low + LIFT, top + LIFT)

    def rect(self, m, mat, s0, s1, y0, y1, o):
        self.flat(m, mat, [(s0, y0), (s1, y0), (s1, y1), (s0, y1)], o)

    def plate(self, m, mat, outline, o):
        """A flat figure of any outline on the wall."""
        for tri in triangulate(outline):
            m.face(mat, [self.p(s, y, o) for s, y in tri], self.out)


def ring_walls(ring):
    """The walls of an outline with the mitres of its corners."""
    sides = [Wall(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]
    for one, two in zip(sides, sides[1:] + sides[:1]):
        cos = max(-1.0, min(1.0, one.d[0] * two.d[0] + one.d[1] * two.d[1]))
        convex = two.d[0] * one.n[0] + two.d[1] * one.n[1] < 0
        one.kb = two.ka = math.tan(math.acos(cos) / 2) * (1 if convex else -1)
    return sides


class Window:
    """An opening `wide` x `high` with its sill at `y`; `lights` upright panes, `bars` shares of the height."""

    def __init__(self, s, y, wide, high, lights=2, bars=(.66,), glass=GLASS):
        self.s, self.y, self.wide, self.high, self.lights, self.bars, self.glass = s, y, wide, high, lights, bars, glass

    def hole(self):
        return Hole(self.s, self.y, self.wide, self.high, back=self.glass, deep=.22)


def dress(m, f, w, trim=.13):
    """A cream band round the opening, white frames and a thin dark sill."""
    a, b, y0, y1 = w.s - w.wide / 2, w.s + w.wide / 2, w.y, w.y + w.high
    if not m.full:
        f.rect(m, TRIM, a - trim, b + trim, y0 - .05, y1 + trim, .02)
        return
    for s0, s1, low, top in ((a - trim, a, y0, y1), (b, b + trim, y0, y1), (a - trim, b + trim, y1, y1 + trim)):
        f.rect(m, TRIM, s0, s1, low, top, .03)
    f.block(m, BAND, a - trim, b + trim, y0 - .05, y0, .09)
    o = -.15
    for k in range(w.lights + 1):
        s, half = a + w.wide * k / w.lights, .05 if k in (0, w.lights) else .035
        s = min(max(s, a + half), b - half)
        f.rect(m, FRAME, s - half, s + half, y0, y1, o)
    for y in (y0 + .04, *(y0 + w.high * share for share in w.bars), y1 - .04):
        f.rect(m, FRAME, a + .01, b - .01, y - .04, y + .04, o + .01)


def front(m, f, mat, low, top, windows, s0=None, s1=None):
    """A wall with its windows."""
    f.panel(m, mat, low, top, [w.hole() for w in windows], s0, s1)
    for w in windows:
        dress(m, f, w)


def joints(m, f, windows, rows, s0, s1, upright=True):
    """Pale cut joints: level lines at sill and head of every storey, an upright one under every window."""
    if not m.full:
        return
    for low, high in rows:
        taken = sorted((w.s - w.wide / 2 - .13, w.s + w.wide / 2 + .13) for w in windows if abs(w.y - low) < .3)
        for y in (low, low + high) if low < 7 else (low,):    # the cream line covers the highest heads
            at = s0
            for a, b in [*taken, (s1, s1)]:
                if a - at > .1:
                    f.rect(m, JOINT, at, a, y - .02, y + .02, .012)
                at = b
    for w in windows if upright else ():
        if w.y > 3:
            f.rect(m, JOINT, w.s - .02, w.s + .02, w.y - 1.1, w.y - .05, .012)


def cornice(m, f, y, s0=None, s1=None, shut=(False, False)):
    """Cream line, a strip of wall, then the heavy cornice; `y` is the height of its foot."""
    if m.full:
        f.run(m, [(0, y - .72, TRIM), (.06, y - .7, TRIM), (.06, y - .52, TRIM), (0, y - .5, TRIM)], s0, s1, shut)
        rows = [(0, 0), (.12, .01), (.12, .24), (.24, .36), (.24, .5), (.48, .74), (.55, .78), (.55, 1.08), (.62, 1.2),
                (0, 1.28)]
    else:
        f.rect(m, TRIM, *f.ends(.03, s0, s1), y - .7, y - .5, .03)
        rows = [(0, 0), (.24, .4), (.62, 1.0), (.62, 1.2), (0, 1.28)]
    f.run(m, [(o, y + h, TRIM) for o, h in rows], s0, s1, shut)


def pipe(m, f, s, top, low, steps=()):
    """A rain pipe from under an eave, bent in under it; `steps`: mouldings that it passes outside of."""
    if not m.full:
        return
    path = [(.66, top), (.55, top - .25), (.12, top - .95)]
    for y in steps:
        path += [(.12, y + 1.75), (.72, y + 1.3), (.72, y - .05), (.12, y - .5)]
    path.append((.12, low))
    for (o0, y0), (o1, y1) in zip(path, path[1:]):
        m.beam(PIPE, f.p(s, y0, o0), f.p(s, y1, o1), .11)


def box(m, f, mat, s0, s1, y0, y1, o0, o1):
    """A free block: every face of it."""
    f.block(m, mat, s0, s1, y0, y1, o1, o0)
    m.face(mat, [f.p(s, y, o0) for s, y in ((s0, y0), (s1, y0), (s1, y1), (s0, y1))], tuple(-v for v in f.out))


def level(m, f, mat, s0, s1, o0, o1, y, out=UP):
    m.face(mat, [f.p(s0, y, o0), f.p(s1, y, o0), f.p(s1, y, o1), f.p(s0, y, o1)], out)
