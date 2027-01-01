"""Parts of the house at Shevchenka street 63: brick faces, painted foot of blocks, broken-stone strips, cornices,
curved attics.

A wall is a lesi_38_parts.Wall: metres from its left end seen from outside, heights over the top of the blue foot, the
zero of the house. Colours are sampled from the sunlit front of photograph a-shev-63/00 and from 01 (both 2016).
"""
import math

from lesi_38_parts import Wall
from lesi_55_parts import plane
from lesi_69_parts import PVC, Arch, bow, square
from sight_kit import UP, shade

BRICK, TILE = 'brick_old__d6c2a5', 'limestone_slab__cdbca3'
BLUE, EDGE = 'plaster_worn__2492da', 'plaster_worn__c3c9cc'
BROWN, COURSE = 'brick_old__86695a', 'brick_old__cdb89d'  # the shadow line under a ledge, the ledges
ON_EDGE, BELTING = 'brick_old__ccb7a3', 'brick_old__cbb79b'
CAP, TIN, ZINC = 'roof_tin__3d3a39', 'roof_tin__7b4a39', 'roof_tin__8f989c'
GAS, DOOR, SIGN = 'metal_painted__b9903f', 'metal_painted__24201f', 'wood_planks__7c5a34'
CONCRETE, WHITE = 'stone_plinth__8e8a82', 'plaster_worn__d9d8d2'
IRON = 'metal_painted__6b4a3a'
LOW, BELT, TOP = -3.2, 4.47, 8.72                           # wall foot, the line between the storeys, the eaves
BLOCK, COURSES = .19, 10                                    # height of a painted block, courses over the ground


def foot(m, f, s0, s1, ends=(0, 0), blocks=False, o=0.0):
    """The painted foot: courses with sunk joints; `ends` 1: round an outer corner, `blocks`: upright joints too."""
    a, b = s0 - .05 * ends[0], s1 + .05 * ends[1]
    if not m.full:
        f.block(m, BLUE, a, b, LOW, 0, o - .1, o + .05)
        return
    f.block(m, shade(BLUE, .72), a + .015 * ends[0], b - .015 * ends[1], LOW, -.012, o - .1, o + .035)
    for k in range(COURSES):
        y1 = -BLOCK * k
        slip = .2 * (k % 2)
        cuts = [a] + ([a + slip + .4 * j for j in range(1, int((b - a) / .4) + 1) if a + slip + .4 * j < b - .1]
                      if blocks else []) + [b]
        for j, (p, q) in enumerate(zip(cuts, cuts[1:])):
            tone = shade(BLUE, 1 + .025 * ((j * 5 + k * 3) % 3 - 1))
            f.block(m, tone, p + (.005 if j else 0), q - (.005 if q < b else 0), y1 - BLOCK + .014, y1, o - .1, o + .05)


def brick(m, f, s0, s1, holes=(), top=TOP, low=-.02, o=0.0):
    plane(m, f, BRICK, s0, s1, low, top, o, [h for h in holes if h] if m.full else (), EDGE)


def strip(m, f, s0, s1, top=7.36, low=.02, o=0.0):
    """Broken stone slabs in a smooth border, one field to a storey."""
    if not m.full:
        f.block(m, TILE, s0, s1, low, top, o - .05, o + .03)
        return
    for y0, y1 in ((low, 2.42), (2.5, BELT - .04), (BELT + .09, top)):
        if y1 - y0 > .2:
            f.block(m, shade(BRICK, 1.05), s0 - .05, s1 + .05, y0, y1, o - .05, o + .014)
            f.block(m, TILE, s0, s1, y0 + .03, y1 - .03, o - .05, o + .034)


def belt(m, f, s0, s1, o=0.0, teeth=False):
    """The course between the storeys, hardly darker than the wall; on the wings headers stand out under it."""
    if not m.full:
        return
    f.block(m, BELTING, s0, s1, BELT, BELT + .06, o - .05, o + .045)
    f.block(m, BROWN, s0, s1, BELT - .012, BELT + .01, o - .05, o + .032)
    count = int((s1 - s0) / .15) if teeth else 0
    for k in range(count):
        a = s0 + (s1 - s0) * k / count
        f.block(m, COURSE, a + .015, a + (s1 - s0) / count - .015, BELT - .12, BELT - .02, o - .05, o + .035)


def eaves(m, f, s0, s1, ends=(1, 1), o=0.0):
    """Two thin courses under the tin edge of the wings and the sides."""
    a, b = (lambda x: s0 - x * ends[0]), (lambda x: s1 + x * ends[1])
    if m.full:
        for y, out in ((8.1, .05), (8.4, .09)):
            f.block(m, COURSE, a(out), b(out), y, y + .1, o - .05, o + out)
            f.block(m, BROWN, a(out - .02), b(out - .02), y - .035, y + .002, o - .05, o + out - .02)
    f.block(m, CAP, a(.15), b(.15), TOP - .1, TOP, o - .1, o + .15)


def cornice(m, f, s0, s1, ends=(1, 1), o=0.0):
    """Over the bays: a ledge, a frieze, a course of bricks on edge, a line of shadow under each (01)."""
    a, b = (lambda x: s0 - x * ends[0]), (lambda x: s1 + x * ends[1])
    f.block(m, COURSE, a(.07), b(.07), 8.24, 8.34, o - .05, o + .07)
    f.block(m, shade(ON_EDGE, .8 if m.full else 1), a(.09), b(.09), 8.525, 8.76, o - .05, o + .09)
    if not m.full:
        return
    f.block(m, BROWN, a(.055), b(.055), 8.222, 8.25, o - .05, o + .055)
    f.block(m, BROWN, a(.075), b(.075), 8.49, 8.535, o - .05, o + .075)
    f.block(m, shade(BRICK, .98), a(.03), b(.03), 8.33, 8.5, o - .05, o + .03)
    left, right = a(.115), b(.115)
    count = round((right - left) / .125)
    for k in range(count):
        s = left + (right - left) * k / count
        f.block(m, shade(ON_EDGE, 1 + .03 * (k * 5 % 3 - 1)), s + (.007 if k else 0),
                s + (right - left) / count - (.007 if k < count - 1 else 0), 8.515, 8.74, o - .05, o + .115)


def capital(m, f, s0, s1, o=0.0):
    """The step of brick over a corner strip."""
    f.block(m, BRICK, s0, s1, 7.4, 8.25, o - .05, o + .05)
    if m.full:
        f.block(m, BROWN, s0, s1, 7.38, 7.41, o - .05, o + .04)


def attic(m, f, s0, s1, o=0.0):
    """The wall over a bay: flat shoulders, a low round gable between them, a tin cap that follows the line."""
    c, half, base, side = (s0 + s1) / 2, (s1 - s0) * .24, 8.74, 9.42
    steps = 12 if m.full else 4
    rows = [(s1, side), (c + half, side + .03)]
    rows += [(c + half * math.cos(t), side + .08 + .45 * math.sin(t))
             for t in (math.pi * k / steps for k in range(steps + 1))]
    rows += [(c - half, side + .03), (s0, side)]
    f.shape(m, BRICK, [(s0, base), (s1, base), *rows], o, .4)
    line = [(s1 + .07, side), *rows[1:-1], (s0 - .07, side)]
    for (a, y0), (b, y1) in zip(line, line[1:]):
        top = [f.p(a, y0 + .06, o + .08), f.p(b, y1 + .06, o + .08), f.p(b, y1 + .06, o - .47),
               f.p(a, y0 + .06, o - .47)]
        low = [f.p(a, y0 + .01, o + .08), f.p(b, y1 + .01, o + .08), f.p(b, y1 + .01, o - .47),
               f.p(a, y0 + .01, o - .47)]
        lean = abs(a - b) > .02
        d, n = f.f.d, f.f.out
        m.face(CAP, top, UP if lean else (d[0] * (1 if a > c else -1), .1, d[1] * (1 if a > c else -1)))
        m.face(CAP, low, (0, -1, 0) if lean else (-d[0] * (1 if a > c else -1), -.1, -d[1] * (1 if a > c else -1)))
        m.face(CAP, [low[0], low[1], top[1], top[0]], n)
        m.face(CAP, [low[3], low[2], top[2], top[3]], tuple(-k for k in n))
    for s, y, sign in ((s1 + .07, side, 1), (s0 - .07, side, -1)):
        m.face(CAP, [f.p(s, y + .01, o + .08), f.p(s, y + .06, o + .08), f.p(s, y + .06, o - .47),
                     f.p(s, y + .01, o - .47)],
               (f.f.d[0] * sign, 0, f.f.d[1] * sign))


def pane(m, f, s0, s1, y0, y1, o=0.0, leaves=2):
    """A window without a trim, its reveals painted white, a crossbar in the tall ones; returns the opening."""
    if not m.full:
        plate = 'glass__2a3135'
        m.face(plate, [f.p(s0, y0, o + .04), f.p(s1, y0, o + .04), f.p(s1, y1, o + .04), f.p(s0, y1, o + .04)], f.f.out)
    hole = square(m, f, s0, s1, y0, y1, o, 0, leaves)
    if m.full and leaves == 1:
        for y in (y0 + (y1 - y0) * .55, y0 + (y1 - y0) * .72):
            f.block(m, 'plain__e4e6e6', s0 + .05, s1 - .05, y, y + .06, o - .19, o - .1)
    return hole


def niche(m, f, s0, s1, y0, y1):
    """A blind window of the same brick."""
    return f.hole(s0, s1, y0, y1, back=shade(BRICK, .92), deep=.12) if m.full else None


def fan_light(m, f, c, o):
    """The window under a round arch over the door: three lights, the middle one wide, a crossbar where the arch
    springs, all of it sunk behind white reveals (01)."""
    half, y0, spring = .6, 2.84, 3.7
    arc = [(c + half * math.cos(t), spring + half * math.sin(t)) for t in (math.pi * k / 6 for k in range(7))]
    if not m.full:
        m.face('glass__2a3135', [f.p(s, y, o + .04) for s, y in ((c - half, y0), (c + half, y0), *arc)], f.f.out)
        f.block(m, PVC, c - half, c + half, spring - .04, spring + .04, o - .05, o + .06)
        for s in (c - .22, c + .22):
            f.block(m, PVC, s - .035, s + .035, y0, spring - .04, o - .05, o + .055)
        return None
    deep = .26
    bar = lambda s0, s1, low, high, near: f.block(m, PVC, s0, s1, low, high, o - deep + .012, o - deep + near)
    for s0, s1 in ((c - half, c - half + .06), (c + half - .06, c + half)):
        bar(s0, s1, y0, spring, .07)
    bar(c - half + .06, c + half - .06, y0, y0 + .06, .07)
    bar(c - half + .06, c + half - .06, spring - .035, spring + .035, .085)
    for s in (c - .22, c + .22):
        bar(s - .03, s + .03, y0 + .06, spring + .52, .075)
    bow(m, f, PVC, c, spring, (half - .06, half), (o - deep + .012, o - deep + .07))
    f.block(m, shade(PVC, .92), c - half - .03, c + half + .03, y0 - .05, y0 - .012, o - .05, o + .06)
    return Arch(c, f.y + y0, 2 * half, spring + half - y0, half, back='glass__2a3135', deep=deep)


def pipe(m, f, s, top, low, o=0.0):
    """A zinc downpipe with its funnel, iron clamps, a shoe."""
    if not m.full:
        return
    f.block(m, ZINC, s - .13, s + .13, top - .28, top - .02, o + .12, o + .34)
    f.tube(m, ZINC, [(s, top - .25, o + .22), (s, top - .6, o + .14), (s, low + .3, o + .14),
                     (s, low + .15, o + .3)], .12)
    for k in range(5):
        y = low + 1.4 + (top - low - 2.6) * k / 4
        f.block(m, CAP, s - .08, s + .08, y, y + .04, o, o + .21)


def mesh_gate(m, f, s0, s1, y0, y1, o):
    """A panel of chain link in an iron frame between two posts."""
    for s in (s0, s1):
        m.beam(IRON, f.p(s, y0 - .5, o), f.p(s, y1 + .05, o), .06)
    for y in (y0 + .1, y1):
        m.beam(IRON, f.p(s0, y, o), f.p(s1, y, o), .045)
    if m.full:
        wide, high, pitch = s1 - s0, y1 - y0 - .1, .22
        for k in range(1, int((wide + high) / pitch) + 1):
            t = k * pitch
            a, b = (max(0, t - high), min(t, high)), (min(t, wide), max(0, t - wide))
            for flip in (0, 1):
                ends = [(s1 - s if flip else s0 + s, y0 + .1 + y) for s, y in (a, b)]
                m.beam(IRON, f.p(*ends[0], o + .01 * flip), f.p(*ends[1], o + .01 * flip), .011)
    m.solid(f.at(s0, o), f.at(s1, o), .08, f.y + y0 - .5, f.y + y1 + .4)
