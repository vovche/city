"""Parts of the mansion at Lesi Ukrainky street 69: colours, a moulding round corners, windows, foot stones.

A wall is a lesi_38_parts.Wall: metres from its left end, heights over the top of the red-brown foot. Colours:
photograph a-lesi-69/01 (2017), taken under a grey sky, scaled by its white pilasters.
"""
import math

from lesi_55_parts import plane
from sight_kit import Hole, shade

YELLOW, WHITE, RED = 'plaster_worn__dfbd68', 'plaster_worn__e6e8e6', 'plaster_worn__74382e'
CREAM, PALE, GREY = 'plaster_worn__d9cda6', 'plaster_worn__c7c3b4', 'plaster_worn__958f85'
WORN, BRICK, STONE = 'plaster_worn__7d756a', 'brick_old__8f5f49', 'stone_plinth__8f8a7e'
ZINC, SLATE, GAS = 'roof_tin__a9b4ba', 'roof_slate__8f8c86', 'metal_painted__c79c35'
PVC, GLASS, CURTAIN = 'plain__e4e6e6', 'glass__2a3135', 'glass__4c5557'
IRON, RAIL, SHEET = 'metal_painted__1f2022', 'metal_painted__4a221d', 'metal_painted__5b211f'
PROFILE = [(0, 3.684), (.05, 3.69), (.05, 3.756), (.1, 3.78), (.1, 3.828), (.24, 3.918), (.32, 3.942), (.32, 4.014),
           (0, 4.02)]


def tilt(s):
    """The eaves and the attic fall to the north, about 3 cm a metre (both photographs); nought at s = 16."""
    return .031 * (s - 16)


def under(s):
    """The height to which a pilaster reaches into the cornice."""
    return 3.7 + tilt(s)


def slab(m, f, mat, span, heights, depths, back=0.0):
    """A block that follows the tilt of the eaves; `back`: how much its top and foot rise from front to back,
    a number for the top alone or a pair (foot, top)."""
    (s0, s1), (y0, y1), (o0, o1) = span, heights, depths
    low, top = back if isinstance(back, tuple) else (0.0, back)
    at = lambda s, y, o: f.p(s, y + tilt(s) + (0 if o == o1 else low if y == y0 else top), o)
    d, n = f.f.d, f.f.out
    for o, sign in ((o0, -1), (o1, 1)):
        m.face(mat, [at(s0, y0, o), at(s1, y0, o), at(s1, y1, o), at(s0, y1, o)], tuple(k * sign for k in n))
    for s, sign in ((s0, -1), (s1, 1)):
        m.face(mat, [at(s, y0, o0), at(s, y0, o1), at(s, y1, o1), at(s, y1, o0)], (d[0] * sign, 0, d[1] * sign))
    for y, sign in ((y0, -1), (y1, 1)):
        m.face(mat, [at(s0, y, o0), at(s1, y, o0), at(s1, y, o1), at(s0, y, o1)], (0, sign, 0))


class Arch(Hole):
    """An opening under a half-round top, in as many steps as the frame and the trim round it."""

    def top(self, grow=0.0, steps=12):
        return super().top(grow, max(steps, 4))


def sweep(m, f, mat, path, profile, lift=tilt):
    """A profile [(metres out, height), ...] along a line of (s, o) points on the wall f, mitred at its corners;
    `lift` raises it at each point by a function of s."""
    if not m.full and len(profile) > 5:
        profile = [profile[0], profile[4], profile[-2], profile[-1]]
    way = [((b[0] - a[0]) / math.dist(a, b), (b[1] - a[1]) / math.dist(a, b)) for a, b in zip(path, path[1:])]
    normal = [(-d[1], d[0]) for d in way]
    world = lambda s, y, o: (f.f.d[0] * s + f.f.n[0] * o, y, f.f.d[1] * s + f.f.n[1] * o)

    def at(k, q):
        one, two = normal[max(k - 1, 0)], normal[min(k, len(normal) - 1)]
        by = q[0] / (1 + one[0] * two[0] + one[1] * two[1])
        return f.p(path[k][0] + (one[0] + two[0]) * by, q[1] + lift(path[k][0]), path[k][1] + (one[1] + two[1]) * by)

    for k, n in enumerate(normal):
        for p, q in zip(profile, profile[1:]):
            out = world(n[0] * (q[1] - p[1]), p[0] - q[0], n[1] * (q[1] - p[1]))
            m.face(mat, [at(k, p), at(k + 1, p), at(k + 1, q), at(k, q)], out)
    inner = min(q[0] for q in profile)
    for k, d, sign in ((0, way[0], -1), (len(path) - 1, way[-1], 1)):
        for p, q in zip(profile, profile[1:]):
            m.face(mat, [at(k, (inner, p[1])), at(k, p), at(k, q), at(k, (inner, q[1]))],
                   world(d[0] * sign, 0, d[1] * sign))


def bow(m, f, mat, c, y, radii, depths, steps=12):
    """A half ring over an opening between two radii, from the depth o0 out to o1."""
    (r0, r1), (o0, o1) = radii, depths
    turn = [(math.cos(math.pi * k / steps), math.sin(math.pi * k / steps)) for k in range(steps + 1)]
    for a, b in zip(turn, turn[1:]):
        at = lambda t, r, o: f.p(c + r * t[0], y + r * t[1], o)
        x, up = a[0] + b[0], a[1] + b[1]
        m.face(mat, [at(a, r0, o1), at(b, r0, o1), at(b, r1, o1), at(a, r1, o1)], f.f.out)
        for r, sign in ((r1, 1), (r0, -1)):
            m.face(mat, [at(a, r, o0), at(b, r, o0), at(b, r, o1), at(a, r, o1)],
                   (f.f.d[0] * x * sign, up * sign, f.f.d[1] * x * sign))


def arched(m, f, c, wide, y0, y1, o, split=.5, fan=False, trim=.12):
    """A white window under a half-round arch, a crossbar at its springing, two leaves; returns the opening.
    `trim`: how wide the raised white band round it is."""
    half, spring = wide / 2, y1 - wide / 2
    a, b, post = c - half, c + half, c - half + wide * split
    deep = .14
    if m.full:
        bar = lambda s0, s1, low, high, near: f.block(m, PVC, s0, s1, low, high, o - deep + .012, o - deep + near)
        for s0, s1 in ((a, a + .04), (b - .04, b)):
            bar(s0, s1, y0, spring, .07)
        bar(a + .04, b - .04, y0, y0 + .05, .07)
        bar(a + .04, b - .04, spring - .035, spring + .035, .08)
        bar(post - .025, post + .025, y0 + .05, spring - .035, .075)
        for s0, s1 in ((a + .04, post - .025), (post + .025, b - .04)):
            for u, v, low, high in ((s0, s0 + .02, y0 + .05, spring - .035), (s1 - .02, s1, y0 + .05, spring - .035),
                                    (s0 + .02, s1 - .02, y0 + .05, y0 + .075),
                                    (s0 + .02, s1 - .02, spring - .055, spring - .035)):
                bar(u, v, low, high, .05)
            f.block(m, CURTAIN, s0 + .02, s0 + (s1 - s0) * .5, y0 + .075, spring - .055, o - deep + .012,
                    o - deep + .022)
        bow(m, f, PVC, c, spring, (half - .04, half), (o - deep + .012, o - deep + .07))
        for turn in (45, 90, 135) if fan else ():
            d = math.cos(math.radians(turn)), math.sin(math.radians(turn))
            tip = c + d[0] * (half - .05), spring + d[1] * (half - .05)
            m.beam(PVC, f.p(c, spring + .04, o - deep + .04), f.p(*tip, o - deep + .04), .025)
        f.block(m, shade(PVC, .92), a - .08, b + .08, y0 - .05, y0 - .012, o - .05, o + .1)
    else:
        f.block(m, PVC, a, b, spring - .05, spring + .05, o - .05, o + .06)
        f.block(m, PVC, post - .05, post + .05, y0, spring - .05, o - .05, o + .055)
    if trim:
        for s0, s1 in ((a - trim, a), (b, b + trim)):
            f.block(m, WHITE, s0, s1, y0 - .01, spring, o, o + .04)
        bow(m, f, WHITE, c, spring, (half, half + trim), (o, o + .04), 12 if m.full else 4)
    return Arch(c, f.y + y0, wide, y1 - y0, half, back=GLASS, deep=deep)


def square(m, f, s0, s1, y0, y1, o=0.0, trim=.12, leaves=2):
    """A white window with a flat head, a trim and a sill; returns the opening."""
    deep = .14
    strips = ((s0 - trim, s0, y0, y1 + trim), (s1, s1 + trim, y0, y1 + trim), (s0, s1, y1, y1 + trim))
    for a, b, low, high in strips if trim else ():
        f.block(m, WHITE, a, b, low, high, o, o + .04)
    if m.full:
        bar = lambda a, b, low, high, near: f.block(m, PVC, a, b, low, high, o - deep + .012, o - deep + near)
        for a, b, low, high in ((s0, s0 + .05, y0, y1), (s1 - .05, s1, y0, y1), (s0 + .05, s1 - .05, y0, y0 + .055),
                                (s0 + .05, s1 - .05, y1 - .05, y1)):
            bar(a, b, low, high, .07)
        edges = [s0 + .05 + (s1 - s0 - .1) * k / leaves for k in range(leaves + 1)]
        for s in edges[1:-1]:
            bar(s - .04, s + .04, y0 + .055, y1 - .05, .08)
        for a, b in zip(edges, edges[1:]):
            f.block(m, CURTAIN, a + .045, a + (b - a) * .45, y0 + .055, y1 - .05, o - deep + .012, o - deep + .022)
        f.block(m, shade(PVC, .92), s0 - trim - .04, s1 + trim + .04, y0 - .05, y0 - .012, o - .05, o + .1)
    else:
        f.block(m, PVC, (s0 + s1) / 2 - .05, (s0 + s1) / 2 + .05, y0, y1, o - .05, o + .055)
    return f.hole(s0, s1, y0, y1, deep=deep)


def foot(m, f, s0, s1, o, top=0.0, low=-2.2, courses=12):
    """The painted foot: thin rough courses 8 cm high, their stones hardly parted (photographs 00 and 01)."""
    if not m.full:
        f.block(m, RED, s0, s1, low, top, o - .1, o + .06)
        return
    f.block(m, shade(RED, .74), s0 + .01, s1 - .01, low, top - .012, o - .1, o + .035)
    high, count = .085, max(1, round((s1 - s0) / 1.9))
    for k in range(courses):
        y1 = top - high * k
        y0 = y1 - high + .008 if k < courses - 1 else low
        pitch, slip = (s1 - s0) / count, .37 * k % 1
        joints = [s0 + pitch * (j + slip) for j in range(count + 1)]
        cuts = [s0, *(s for s in joints if s0 + .1 < s < s1 - .1), s1]
        for j, (a, b) in enumerate(zip(cuts, cuts[1:])):
            tone = shade(RED, 1 + .04 * ((j * 7 + k * 5) % 3 - 1))
            f.block(m, tone, a, b, y0, y1, o - .1,
                    o + .055 + .005 * ((j * 2 + k) % 4))


def wall(m, f, mat, s0, s1, y0, y1, o=0.0, holes=()):
    plane(m, f, mat, s0, s1, y0, y1, o, list(holes), WHITE)
