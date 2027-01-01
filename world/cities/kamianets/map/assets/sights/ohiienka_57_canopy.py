"""Iron railings and the quarter-round canopy of the shops in the house at Ohiienka street 57."""
import math

from ohiienka_57_parts import IRON
from sight_kit import shade

CANOPY, BLUE = 'metal_painted__c3c8cc', 'metal_painted__5d6b80'


def slope(m, plan, u0, u1, y):
    """The western end of the railing: it falls to a low post over the edge of the landing."""
    if not m.full:
        return
    p = lambda u, h: (plan(u, -1.7)[0], plan.zero + y + h, plan(u, -1.7)[1])
    top = lambda u: .2 + .75 * (u - u0) / (u1 - u0)
    m.beam(IRON, p(u0, .2), p(u1, .95), .05)
    m.beam(IRON, p(u0, .1), p(u1, .1), .03)
    m.beam(IRON, p(u0, 0), p(u0, .22), .05)
    for k in range(1, 7):
        u = u0 + (u1 - u0) * k / 7
        m.beam(shade(IRON, 1.3), p(u, .1), p(u, top(u)), .018)


def canopy(m, plan, u0, u1, out=1.5, low=3.7, high=4.5):
    """A quarter-round sheet from the wall outwards, both its ends closed."""
    zero, steps = plan.zero, 7 if m.full else 3
    p = lambda u, o, h: (plan(u, -o)[0], zero + h, plan(u, -o)[1])
    turn = [math.pi / 2 * k / steps for k in range(steps + 1)]
    curve = [(.05 + (out - .05) * math.sin(a), low + (high - low) * math.cos(a)) for a in turn]
    for (o0, h0), (o1, h1) in zip(curve, curve[1:]):
        for sign, less in ((1, 0), (-1, .03)):
            ring = [p(u, o, h - less) for u, o, h in ((u0, o0, h0), (u1, o0, h0), (u1, o1, h1), (u0, o1, h1))]
            m.face(CANOPY if sign > 0 else shade(CANOPY, .7), ring,
                   (-plan.v[0] * sign * (h0 - h1), sign * (o1 - o0), -plan.v[1] * sign * (h0 - h1)))
    for u, side in ((u0, -1), (u1, 1)):
        for turned, a, mat in ((side, u, shade(CANOPY, .86)), (-side, u - side * .02, shade(CANOPY, .7))):
            away = (plan.u[0] * turned, 0, plan.u[1] * turned)
            m.face(mat, [p(a, .05, low), *(p(a, o, h) for o, h in curve)], away)
        if m.full:
            a = u + side * .022
            m.face(BLUE, [p(a, .07, low + .01), p(a, .8, low + .01), p(a, .07, low + .42)],
                   (plan.u[0] * side, 0, plan.u[1] * side))


def railing(m, line):
    """Wrought iron along (x, z, height of the floor): two rails, rods, rings between them."""
    if not m.full:
        return
    for a, b in zip(line, line[1:]):
        p = lambda t, h: (a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t + h, a[1] + (b[1] - a[1]) * t)
        long = ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** .5
        for h, wide in ((.12, .03), (.72, .025), (.95, .05)):
            m.beam(IRON, p(0, h), p(1, h), wide)
        posts, rods = max(1, round(long / 1.9)), max(2, round(long / .19))
        for k in range(posts + 1):
            m.beam(IRON, p(k / posts, 0), p(k / posts, .97), .05)
        for k in range(rods):
            t, w = (k + .5) / rods, .35 / rods
            m.beam(shade(IRON, 1.3), p(t, .12), p(t, .4), .018)
            for side in (-1, 1):                            # a pointed ring over each rod
                m.beam(shade(IRON, 1.3), p(t, .4), p(t + w * side, .56), .016)
                m.beam(shade(IRON, 1.3), p(t + w * side, .56), p(t, .72), .016)
