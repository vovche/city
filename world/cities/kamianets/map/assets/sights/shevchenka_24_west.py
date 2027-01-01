"""The olive walls to the yard of the school at Shevchenka street 24, and first of them the west end of the north wing.

From photograph s8/03 (25 May 2015), a camera fitted to its lines and corners. The end wall is 16.07 m long on the map;
its axes stand at .175, .495 and .825 of it. Heights over the foot of the white base of the street front: plinth of
rubble to .41 m with a sloping sheet over it, string course 4.98 to 5.47 m, windows 1.6 to 3.68 m and 6.3 to 8.55 m.
The third axis is blind on both storeys. The plaster of the ground storey is gone from the middle window to the
southern corner; .5 m of the string course is broken; the sheet on the plinth is lost over 3.3 m.
The wall lies in shade there: its colours are scaled by the white of its own frames.
"""
import math

from sight_kit import Hole, shade
from shevchenka_17_kit import ribbon

from shevchenka_24_kit import (BAND, BASE, CORNICE, FILLET, GLASS, GUTTER, LEDGE, SIDE, STRING, TIN, TOP, Paint, Wall,
                               gaps, sash)
from shevchenka_24_worn import ragged

OLIVE, WHITE = 'plaster_worn__c3b674', 'plaster_worn__d9d7c8'
PLASTIC, DARK = 'plain__eceeed', 'wood_planks__4a453f'
YARD = Paint(OLIVE, WHITE, WHITE, shade(WHITE, .97), PLASTIC, PLASTIC)
STONE, SHEET = 'stone_rubble__4b4a49', 'roof_tin__a3adb5'
RUBBLE, SOOT, BRICK, LIME = 'stone_rubble__a89d90', 'stone_rubble__93877a', 'brick_old__a88f7c', 'plaster_worn__b3a795'
DOOR, SLIT = 'wood_planks__211f1f', 'stone_rubble__5c524a'
PLINTH, CAP = .41, .57
SHEETING = [(.12, PLINTH - .02), (.2, PLINTH - .03), (.2, PLINTH), (0, CAP)]
AXES = 2.81, 7.95, 13.25                                    # .175, .495 and .825 of the end wall
DOOR_HALF, DOOR_TOP = .73, 2.74
LOST = 10.8, 14.1                                           # where the sheet on the plinth is gone
BROKEN = 8.4, 12.4                                          # and the string course
BARE = [(9.75, .4), (16.03, .4), (16.03, 4.22), (15.1, 4.17), (14.1, 3.93), (12.35, 3.8), (10.9, 3.6), (9.7, 3.62),
        (9.2, 3.16), (9.0, 2.6), (9.02, 1.24), (9.72, 1.15)]
SOOTY = ([(9.3, 1.3), (12.3, 1.2), (12.3, 2.15), (11.2, 2.0), (10.6, 2.3), (9.4, 2.05)],
         [(10.2, .62), (13.9, .62), (13.6, .82), (10.4, .85)], [(14.3, 1.7), (15.9, 1.6), (15.8, 2.4), (14.4, 2.5)])
BRICKS = ([(14.75, 3.7), (15.9, 3.65), (15.9, 4.12), (15.2, 4.05)],
          [(10.6, .88), (12.6, .86), (12.6, 1.05), (10.7, 1.1)])
FLAKES = ([(4.2, .72), (4.9, .74), (4.8, .86), (4.3, .84)], [(7.1, .66), (7.9, .68), (7.7, .84), (7.3, .9)],
          [(6.1, .8), (6.5, .78), (6.45, .95), (6.15, .93)], [(8.2, 1.2), (8.6, 1.16), (8.55, 1.34), (8.3, 1.36)])


class Flat(Hole):
    """An opening under a flat arch: a piece of a circle with sharp corners at its springing."""

    def top(self, grow=0.0, steps=6):
        if not self.arch:
            return super().top(grow, steps)
        r = (self.w ** 2 / 4 + self.arch ** 2) / 2 / self.arch
        middle, r = self.y + self.h - r, r + grow
        turn = math.asin((self.w / 2 + grow) / r)
        angles = [turn * (1 - 2 * k / steps) for k in range(steps + 1)]
        return [(self.s + r * math.sin(q), middle + r * math.cos(q)) for q in angles]


def opening(m, w, c, half, y0, y1, arch=0.0, frame=None, mat=PLASTIC, k=0, blind=False):
    """A window or a niche. `frame`: 'arch' a smooth band, 'tall' a stepped frame under a straight hood, else bare
    edges of the wall. Returns the opening for the panel of the wall."""
    back, deep = (shade(OLIVE, .95), .14) if blind else (GLASS, .24)
    hole = Flat(c, w.y + y0, 2 * half, y1 - y0, arch, back=back, deep=deep)
    far = half + {'arch': .17, 'tall': .3}.get(frame, 0)
    if not m.full:
        if frame:
            w.quad(m, WHITE, c - far, c + far, y0 - .1, y1 + far - half, .02)
        w.quad(m, back, c - half, c + half, y0, y1 - arch * .3, .045)
        if frame == 'tall':
            w.quad(m, WHITE, c - far - .16, c + far + .16, 8.97, 9.2, .1)
        return hole
    if not blind:
        sash(m, w, mat, c, half, y0, y1, deep, (1, 0, -1)[k % 3], mat == DARK, arch)
    if frame == 'arch':
        rim = lambda q, g: [(s, y - w.y) for s, y in [(c + q, w.y + y0)] + hole.top(g) + [(c - q, w.y + y0)]]
        ribbon(m, w, WHITE, rim(half, 0), rim(far, .17), .06, .06)
    elif frame == 'tall':
        tall_frame(m, w, c, half, y0, y1)
    if frame or not blind:
        w.slab(m, WHITE if frame else SHEET, c - far - .03, c + far + .03, y0 - .1, y0 - .01, .12 if frame else .06)
    return hole


def tall_frame(m, w, c, half, y0, y1):
    """Two steps round the window, over them a hood whose ends lie on small brackets."""
    for (a, b), o, top in (((0, .16), .05, y1 + .16), ((.16, .3), .1, 8.88)):
        for sign in (-1, 1):
            w.slab(m, WHITE, *sorted((c + sign * (half + a), c + sign * (half + b))), y0, top, o)
        w.slab(m, WHITE, c - half - a, c + half + a, y1 + a, top, o)
    far = half + .3
    w.moulding(m, WHITE, [(0, 8.88), (.12, 8.9), (.13, 8.97), (.17, 9.02), (.25, 9.12), (.25, 9.19), (0, 9.22)],
               c - far - .01, c + far + .01, (1, 1))
    for sign in (-1, 1):
        w.slab(m, WHITE, *sorted((c + sign * (far - .13), c + sign * (far - .01))), 8.7, 8.89, .15, .1)


def tablet(m, w, c, half, y0, y1):
    w.slab(m, WHITE, c - half, c + half, y0, y1, .04)


def plinth(m, w, foot, ends, high=None, doors=(), lost=(), stop=None, cellar=()):
    """Rubble to .41 m under a sloping sheet. `ends`: what the plinth does there, 1 an outer corner, -1 an inner one,
    0 a cut end; `high`: from where to where its part over the zero runs; `stop`: where the whole plinth ends;
    `cellar`: axes of windows in it; `lost`: stretches without the sheet."""
    stop = stop or w.length
    a0, b0 = -.12 * ends[0], stop + .12 * ends[1]
    a1, b1 = high or (a0, b0)
    holes = [Flat(c, w.y - 2.35, 1.1, 1.6, .12, back=GLASS, deep=.3) for c in cellar]
    for c in cellar if m.full else ():
        sash(m, w, DARK, c, .55, -2.35, -.75, .18, 0, arch=.12)
    w.plane(m, STONE, a0, b0, foot, 0, .12, holes, edge=STONE)
    for s, sign in ((a0, -1) if not ends[0] else (0, 0), (b0, 1) if not ends[1] else (0, 0)):
        if sign:
            m.face(STONE, [w.p(s, foot, 0), w.p(s, foot, .12), w.p(s, 0, .12), w.p(s, 0, 0)],
                   (w.f.d[0] * sign, 0, w.f.d[1] * sign))
    for a, b in gaps(a1, b1, doors):
        w.slab(m, STONE, a, b, 0, PLINTH, .12)
    corner = ends[0] * (a1 == a0), ends[1] * (b1 == b0)
    a1, b1 = 0 if corner[0] else a1, stop if corner[1] else b1
    for a, b in gaps(a1, b1, [*doors, *lost]):
        w.moulding(m, SHEET, SHEETING, a, b, (corner[0] * (a == a1), corner[1] * (b == b1)))


def crown(m, w, ends, low=None, only=None):
    """The cornice and its gutter, the band under it, the string course with a white strip and a sheet over it.
    `low`: the stretches where the string course is whole; `only`: band and string course alone, as far as that."""
    end = only or w.length
    run = lambda mat, profile, a=0, b=end: w.moulding(m, mat, profile, a, b, (ends[0] * (a == 0), ends[1] * (b == end)))
    if not only:
        run(YARD.cornice, CORNICE)
        run(TIN, GUTTER)
    run(WHITE, BAND)
    for a, b in low or ((0, end),):
        run(WHITE, STRING, a, b)
        if m.full:
            w.slab(m, WHITE, a, b, 5.47, 5.72, .05)
            run(SHEET, [(.24, 5.352), (.28, 5.355), (.28, 5.37), (.06, 5.5)], a, b)


def returns(m, w, s0, s1, mitre):
    """The mouldings of the ochre wall end just round the corner of the house."""
    if m.full:
        for profile in (BASE, LEDGE, FILLET):
            w.moulding(m, SIDE.trim, profile, s0, s1, mitre)


def bare(m, w, outline, k, mat=RUBBLE, o=.046):
    """A place without its plaster: the masonry and the pale broken edge of the lime round it."""
    if not m.full:
        w.shape(m, mat, outline, o)
        return
    ring = ragged(outline, k, .05)
    c = [sum(p[j] for p in ring) / len(ring) for j in (0, 1)]
    wide = [tuple(p[j] + (.05 if p[j] > c[j] else -.05) for j in (0, 1)) for p in ring]
    lo, hi = min(p[0] for p in outline), max(p[0] for p in outline)
    w.shape(m, LIME, [(min(max(s, lo - .05), hi + .02), y) for s, y in wide], o - .022)
    w.shape(m, mat, [(min(s, hi), y) for s, y in ring], o)


def west_end(m, w, grade):
    """`w`: the end wall of the north wing, from the drive to the yard."""
    end, holes = w.length, []
    foot = min(grade(*w.at(end * k / 8, .3)) for k in range(9)) - w.y - .9
    for k, c in enumerate(AXES):
        holes.append(opening(m, w, c, .6, 6.3, 8.55, frame='tall', k=k + 1, blind=k == 2))
        tablet(m, w, c, .42, 5.82, 6.05)
    for c in AXES[1:]:
        holes.append(opening(m, w, c, .67, 1.6, 3.68, .16, 'arch', blind=c == AXES[2]))
    holes.append(Flat(AXES[0], w.y + .02, 2 * DOOR_HALF, DOOR_TOP - .02, .16, back=DOOR, deep=.2))
    w.plane(m, OLIVE, 0, end, -.4, TOP, 0, holes if m.full else (), edge=WHITE)
    leaves(m, w, AXES[0])
    gap = AXES[0] - DOOR_HALF - .03, AXES[0] + DOOR_HALF + .03
    plinth(m, w, foot, (1, 1), (.04, end + .12), [gap], [LOST])
    returns(m, w, 0, .04, (1, 0))
    crown(m, w, (1, 1), low=((0, BROKEN[0]), (BROKEN[1], end)))
    broken_course(m, w)
    for s0, s1, teeth in ((0, .8, (.1, .3, .5, .7)), (end - .8, end, (end - .7, end - .5, end - .3, end - .1))):
        w.slab(m, WHITE, s0, s1, 9.66, 9.88, .1)
        for s in teeth if m.full else ():
            w.slab(m, WHITE, s - .055, s + .055, 9.5, 9.67, .1)
    plaster_lost(m, w)
    steps(m, w, AXES[0], grade)
    return w


def leaves(m, w, c):
    """Two leaves of dark wood, each with four pairs of panels, a brass handle."""
    if not m.full:
        w.quad(m, DOOR, c - DOOR_HALF, c + DOOR_HALF, .02, DOOR_TOP - .06, .045)
        return
    o = -.2
    w.slab(m, DOOR, c - .035, c + .035, .04, 2.6, o + .05, o)
    for sign in (-1, 1):
        for k in range(4):
            for a, b in ((.1, .34), (.4, .64)):
                w.slab(m, shade(DOOR, 1.15), *sorted((c + sign * a, c + sign * b)), .18 + .58 * k, .66 + .58 * k,
                       o + .035, o)
    w.slab(m, 'metal_painted__b39a5a', c + .05, c + .09, 1.0, 1.2, o + .07, o)
    w.slab(m, 'metal_painted__b39a5a', c + .05, c + .19, 1.11, 1.14, o + .11, o + .07)


def steps(m, w, c, grade):
    """Two worn steps of grey stone before the door."""
    low = min(grade(*w.at(c + k, 1.0)) for k in (-1.5, 0, 1.5)) - w.y - .4
    for half, top, out, k in ((1.0, 0.0, .62, 1.1), (1.5, -.2, 1.0, 1)):
        w.block(m, shade('stone_plinth__938e85', k), c - half, c + half, low, top, 0, out)
    a, b = w.at(c, 1.15), w.at(c, .1)
    m.deck(.72, (*a, w.y - .2), (*w.at(c, .62), w.y - .1), (*b, w.y))


def broken_course(m, w):
    """The upper part of the string course has fallen off, a narrow dark slit; its lowest strip is there and
    the sheet that covered it hangs over the gap."""
    a, b = BROKEN
    if not m.full:
        w.slab(m, WHITE, a, b, 4.98, 5.47, .1)
        w.quad(m, SLIT, a + .1, b - .1, 5.14, 5.36, .13)
    else:
        w.moulding(m, WHITE, [(0, 4.98), (.06, 5.0), (.06, 5.1), (.12, 5.11), (.12, 5.12), (0, 5.13)], a, b)
        w.slab(m, WHITE, a, b, 5.1, 5.47, .05)
        slit = [(a + .02, 5.25), (a + .5, 5.16), (a + 1.3, 5.135), (a + 2.6, 5.14), (b - .7, 5.2), (b - .02, 5.27),
                (b - .02, 5.37), (b - .8, 5.4), (a + .7, 5.4), (a + .02, 5.36)]
        w.shape(m, SLIT, ragged(slit, 3, .012), .08)
    w.slab(m, WHITE, a, b, 5.47, 5.72, .05)
    if m.full:
        line = [(a, 5.42), (a + 1.2, 5.4), (a + 2.6, 5.46), (b, 5.42)]
        for (s0, y0), (s1, y1) in zip(line, line[1:]):
            for o, turn in ((.19, 1), (.2, -1)):
                m.face(SHEET, [w.p(s0, y0, 0), w.p(s1, y1, 0), w.p(s1, y1 - .05, o), w.p(s0, y0 - .05, o)],
                       (0, turn, 0))


def plaster_lost(m, w):
    """Rubble and brick laid bare round the blind niche, whose own plaster is half gone; flakes and rests of paint."""
    c = AXES[2]
    far, foot = .67 + .17, 1.5
    parts = [
        [(9.75, .4), (c - far, .4), (c - far, 3.78), (10.9, 3.6), (9.7, 3.62), (9.2, 3.16), (9.0, 2.6), (9.02, 1.24),
         (9.72, 1.15)],
        [(c + far, .4), (16.03, .4), (16.03, 4.22), (15.1, 4.17), (c + far, 3.92)]]
    if not m.full:
        w.shape(m, RUBBLE, BARE, .065)
        w.quad(m, WHITE, c - far, c + far, foot, 3.85, .09)
        w.quad(m, shade(OLIVE, .95), c - .67, c + .67, 1.6, 3.6, .115)
    else:
        for k, outline in enumerate(parts):
            bare(m, w, outline, k + 2)
        w.quad(m, RUBBLE, c - far - .02, c + far + .02, .4, foot + .01, .048)
        for k, outline in enumerate(SOOTY):
            w.shape(m, SOOT, ragged(outline, k + 3, .08), .068 + .004 * k)
        for k, outline in enumerate(BRICKS):
            w.shape(m, BRICK, ragged(outline, k + 5, .05), .09)
        for k, outline in enumerate(FLAKES):
            w.shape(m, LIME, ragged(outline, k + 1, .04), .024)
        w.shape(m, LIME, ragged([(c - .64, 1.63), (c + .64, 1.63), (c + .64, 2.32), (c + .2, 2.02), (c - .2, 1.98),
                                 (c - .35, 2.3), (c - .64, 2.25)], 4, .03), -.105)
        w.slab(m, LIME, c + .665, c + far + .01, 1.6, 2.5, .075)
    for s, half, y in ((6.95, .5, .9), (9.3, .55, .88), (c, .5, .9)):
        w.slab(m, WHITE, s - half, s + half, y, y + .24, .08)
