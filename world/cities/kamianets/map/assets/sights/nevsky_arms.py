"""The four arms of the cathedral of Alexander Nevsky: square bays that turn round in steps, drums, silver domes.

From photographs 00, 04, 05 and 11: on every outer face the wall steps back above the roofs, the edge of the
upper layer climbs in four steps with hanging teeth; the corners are cut in tiers, each under its own hipped
metal cap (a small one on the corner, a wide one on the cut, two little ones beside it). Two photographs
measured together give the width of an arm (about 9 m), its face and the middle of its drum.
"""
import math

from nevsky_parts import (ARM, BAY, EAST, FRONT, GRANITE, LOW, SEAM, WHITE, Y, bay, dome, drum, hood, moulding, offset, polar,
                          shift, side, tin)
from sight_kit import DOWN, UP, Frame, ring

EDGE = BAY - 1.05                                          # where the cut of a corner begins
BACK, DEEP, FOOT = -4.2, .14, Y + 6.6
STEPS = ((0, .6, 10.3), (.6, 1.5, 9.8), (1.5, 2.8, 9.05), (2.8, EDGE, 8.0))   # from the middle outwards: teeth at
TOP, SMALL, MIDDLE = Y + 10.2, Y + 10.85, Y + 11.5


def conch(m, k):
    """One arm: three stepped faces, two tiered corners, a drum of nine bays and a silver dome."""
    c = side(k).at(0, ARM)
    front, left, right = (side(j % 4, c) for j in (k, k + 1, k + 3))
    low = LOW if k != EAST else Y - 1
    for f, signs in ((front, (-1, 1)), (left, (1,)), (right, (-1,))):
        face(m, shift(f, BAY), signs, low)
    inner = [front.at(*p) for p in ((-BAY, BACK), (-BAY, .6), (BAY, .6), (BAY, BACK))]
    m.panel(WHITE, inner[1], inner[2], TOP, MIDDLE)
    m.lid(SEAM, inner, MIDDLE)
    for f in (left, front):
        corner(m, f, low)
    for s in (-1, 1) if k != EAST else ():
        f = side(k)
        f.block(m, GRANITE, *sorted((s * 3.05, s * (BAY + .15))), LOW, Y, FRONT - 1.4, FRONT + .15)
        m.solid(f.at(s * (BAY - .5), 11), f.at(s * (BAY - .5), FRONT - .1), .5, LOW, Y + 8)
    skirt_and_dome(m, k, c)


def skirt_and_dome(m, k, c):
    f = side(k)
    step = math.radians(22.5)
    start = math.atan2(f.n[1], f.n[0]) - 4.5 * step
    wall = [(4.4, 10.1), (4.4, 11.6), (4.7, 11.68), (4.7, 11.88), (4.9, 11.96), (4.9, 12.12), (5.2, 12.13)]
    sides = 16 if m.full else 8
    rows = wall if m.full else (wall[0], wall[1], wall[-1])
    ring(m, WHITE, c, [(r, Y + h) for r, h in rows], sides, turn=start, smooth=False)
    ring(m, SEAM, c, [(5.2, Y + 12.13), (5.2, Y + 12.2), (4.6, Y + 12.97)][::1 if m.full else 2], sides, turn=start, smooth=False)
    drum(m, c, 4.75, 9, start, step, Y + 12.7, Y + 15.9, Y + 16.75, (.66, Y + 13.05, Y + 15.95),
         ('roof_tin__bfc3c9', 4.5, Y + 17.0), n=6)
    more = math.radians(27)                                # a blind bay on either side runs into the pier
    for a0, a1 in ((start - more, start), (start + 9 * step, start + 9 * step + more)):
        g = Frame(polar(c, 4.75, a1), polar(c, 4.75, a0))
        bay(m, g, Y + 12.7, Y + 15.9, Y + 16.75, None, n=6)
        hood(m, g, 'roof_tin__bfc3c9', Y + 15.9, Y + 16.75, c, 4.5, Y + 17.0, a1, a0, 6)
    dome(m, c, 4.55, Y + 16.95, 4.15, 32, 9, tin, start - step)


def face(m, g, signs, low):
    """One outer wall. signs: the ends that are free corners; the other end runs into the church."""
    for sign in signs:
        g.wall(m, WHITE, *sorted((sign * EDGE, sign * BAY)), low, Y + 8.5)
    free = len(signs) == 2
    a, b = sorted((signs[0] * EDGE, -signs[0] * (EDGE if free else .6)))
    g.wall(m, WHITE, a, b, low, FOOT)
    if not free:
        g.wall(m, WHITE, *sorted((-signs[0] * .6, signs[0] * BACK)), low, MIDDLE)
    if m.full:
        m.face(WHITE, [g.p(a, FOOT, -DEEP), g.p(b, FOOT, -DEEP), g.p(b, FOOT), g.p(a, FOOT)], UP)
    else:
        g.wall(m, WHITE, a, b, FOOT, TOP)
        g.wall(m, WHITE, -.6, .6, TOP, MIDDLE)
    for sign in (-1, 1):
        steps(m, g, sign, STEPS if sign in signs else STEPS[:1])
    for sign in signs:
        small_cap(m, g, sign)


def steps(m, g, sign, rows):
    """The upper layer of the wall, whose lower edge falls in steps towards the corner; behind it the wall proper."""
    if not m.full:
        return
    for i, (s0, s1, h) in enumerate(rows):
        a, b = sorted((sign * s0, sign * s1))
        g.wall(m, WHITE, a, b, Y + h, MIDDLE if not i else TOP)
        g.wall(m, WHITE, a, b, FOOT, Y + h, -DEEP)
        m.face(WHITE, [g.p(a, Y + h), g.p(b, Y + h), g.p(b, Y + h, -DEEP), g.p(a, Y + h, -DEEP)], DOWN)
        under = Y + rows[i + 1][2] if i + 1 < len(rows) else FOOT
        s = sign * s1
        m.face(WHITE, [g.p(s, under), g.p(s, Y + h), g.p(s, Y + h, -DEEP), g.p(s, under, -DEEP)],
               (-g.d[0] * sign, 0, -g.d[1] * sign))
        count = max(2, round((s1 - s0) / .42))
        for j in range(count):
            t = sign * (s0 + (s1 - s0) * (j + (.5 if i else 0)) / count)
            if i or j or sign > 0:                         # the tooth in the middle of the top row only once
                tooth(m, g, t, Y + h)


def tooth(m, g, s, y):
    a, b, low = s - .09, s + .09, y - .2
    g.wall(m, WHITE, a, b, low, y, -.01)
    m.face(WHITE, [g.p(a, low, -.01), g.p(b, low, -.01), g.p(b, low, -DEEP), g.p(a, low, -DEEP)], DOWN)
    for t, sign in ((a, -1), (b, 1)):
        m.face(WHITE, [g.p(t, low, -.01), g.p(t, y, -.01), g.p(t, y, -DEEP), g.p(t, low, -DEEP)],
               (g.d[0] * sign, 0, g.d[1] * sign))


def hip(m, eave, y, apex, ends=None):
    """Metal slopes from the corners of an eave up to one point."""
    for a, b in list(zip(eave, eave[1:] + eave[:1]))[:ends]:
        out = ((a[0] + b[0]) / 2 - apex[0], 1.5, (a[1] + b[1]) / 2 - apex[2])
        m.face(SEAM, [(a[0], y, a[1]), (b[0], y, b[1]), apex], out)


def small_cap(m, g, sign):
    """The little hipped cap on the shoulder between the wide cap and the middle of the wall."""
    a, b = sorted((sign * .6, sign * 2.3))
    g.block(m, WHITE, a, b, TOP, SMALL, -1.3, 0)
    if m.full:
        g.block(m, WHITE, a - .06, b + .06, SMALL - .18, SMALL, -1.2, .12)
        g.block(m, SEAM, a - .16, b + .16, SMALL, SMALL + .07, -1.2, .26)
    x, _, z = g.p((a + b) / 2, 0, -.45)
    hip(m, [g.at(a - .16, .26), g.at(b + .16, .26), g.at(b + .16, -1.2), g.at(a - .16, -1.2)], SMALL + .07, (x, SMALL + .45, z))


def corner(m, f, low):
    """The corner at the right end of f: a small cap on the square foot, a heavy cornice and a wide cap on the cut."""
    m.panel(WHITE, f.at(EDGE, BAY), f.at(BAY, EDGE), Y + 8.4, TOP)
    e, far = EDGE - .2, BAY + .2
    foot = [f.at(e, far), f.at(far, far), f.at(far, e)]
    x, _, z = f.p(EDGE + .45, 0, EDGE + .45)
    hip(m, foot, Y + 8.57, (x, Y + 9.2, z), 2)
    for a, b in zip(foot, foot[1:]):
        m.panel(SEAM, a, b, Y + 8.48, Y + 8.57)
    m.lid(WHITE, foot, Y + 8.48, DOWN)
    cut = [f.at(*p) for p in ((2.3, BAY), (EDGE, BAY), (BAY, EDGE), (BAY, 2.3), (2.3, 2.3))]
    for y0, y1, o in ((9.55, 9.75, .07), (9.75, 9.97, .17), (9.97, 10.2, .28)) if m.full else ((9.7, 10.2, .25),):
        moulding(m, WHITE, cut, Y + y0, Y + y1, o)
    if m.full:
        moulding(m, SEAM, cut, TOP, TOP + .08, .42)
    x, _, z = f.p(3.1, 0, 3.1)
    hip(m, offset(cut, .42), TOP + .08, (x, Y + 10.85, z))
