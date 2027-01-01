"""The two lattice towers that carry the axle: 2016 photograph, front face of the near one.

Three legs in front (the middle one stands on the axis), knots with cut-corner plates, braces that run from the middle
leg down and out; behind them two legs beside the wheel (their exact place is a guess) with dark bars across, a ladder
in hoops on the left corner, a small dark landing on top with a mast and a lamp. The far tower has its ladder on the
right corner; the rest of it is taken for a mirrored copy without the mast.
"""
import math

from park_wheel_parts import BLACK, TUBE, YELLOW, plate, rod

LEVELS = (0, 1.65, 2.95, 5.15, 8.35)            # knots of the middle leg, metres under the landing
TOP_HALF, SPREAD = .55, .2                      # half the width on top, and what every metre down adds
FRONT, LEAN, REAR = 1.72, .115, 1.42            # the front legs from the middle of the wheel, and the rear ones


class Tower:
    """Places on a tower: `side` 1 is the near one; depth is measured from the landing down."""

    def __init__(self, f, top, foot, side):
        self.f, self.top, self.foot, self.side, self.deep = f, top, foot, side, top - foot

    def front(self, u, deep, o=0.0):
        """u = -1, 0, 1: left, middle and right leg (or between them)."""
        return self.f.p(u * (TOP_HALF + SPREAD * deep), self.top - deep, self.side * (FRONT + LEAN * deep + o))

    def rear(self, u, deep):
        return self.f.p(u * (TOP_HALF + SPREAD * deep), self.top - deep, self.side * REAR)


def knot(m, t, u, deep, start, wide, high=.2):
    """Half a knot plate: `start` to `wide` metres from the leg towards the axis (for u = 0: to either side)."""
    half = TOP_HALF + SPREAD * deep
    ring = [(start, -high), (start, high), (wide - .09, high), (wide, high - .1), (wide, .1 - high),
            (wide - .09, -high)]
    for way in (-1, 1) if abs(u) < 1 else (-u,):
        plate(m, YELLOW, [t.front(u + way * p / half, deep + q, .07) for p, q in ring],
              tuple(t.side * k for k in t.f.out), .03)


def panel(m, t, high, low):
    """Braces of the front between two knots; the tall panels have a knot halfway down the brace."""
    tall = low - high > 3
    for u in (-1, 1):
        m.beam(YELLOW, t.front(0, high), t.front(u, low), .08, .085)
        m.beam(YELLOW, t.front(0, low), t.front(u, low), .07, .06)
        if not (tall and m.full):
            continue
        middle = (high + low) / 2
        v = u * .5 * (TOP_HALF + SPREAD * low) / (TOP_HALF + SPREAD * middle)
        m.beam(YELLOW, t.front(v, middle), t.front(u, middle), .05, .055)
        m.beam(YELLOW, t.front(v, middle), t.front(u, high), .06, .07)
        knot(m, t, v, middle, 0, .17, .17)
        knot(m, t, u, middle, -.066, .19)


def flank(m, t, high, low):
    """Sides and back between two levels: plain bars."""
    for u in (-1, 1):
        rod(m, YELLOW, t.front(u, low), t.rear(u, low), .1, 4)
        rod(m, YELLOW, t.front(u, low), t.rear(u, high), .065, 4)
        rod(m, YELLOW, t.rear(u, low), t.rear(-u, high), .065, 4)
    m.beam(BLACK, t.rear(-1, low), t.rear(1, low), .08, .08)


def ladder(m, t):
    """Rungs and hoops along the outer side of the leg that the photograph has on the left (near) or right (far)."""
    u = -t.side
    last = t.deep - 2.4
    at = lambda s, deep, o: (lambda p: (p[0] + t.f.d[0] * s * u, p[1], p[2] + t.f.d[1] * s * u))(t.front(u, deep, o))
    for o in (-.2, .2):
        rod(m, TUBE, at(.2, 0, o), at(.2, t.deep - .3, o), .045)
    for k in range(int((t.deep - .5) / .36)):
        rod(m, TUBE, at(.2, .3 + .36 * k, -.2), at(.2, .3 + .36 * k, .2), .03)
    bow = [(.2, -.2), (.45, -.34), (.75, -.28), (.9, 0), (.75, .28), (.45, .34), (.2, .2)]
    for k in range(8):
        deep = .2 + last * k / 7
        for a, b in zip(bow, bow[1:]):
            m.beam(YELLOW, at(a[0], deep, a[1]), at(b[0], deep, b[1]), .015, .06)
    for s, o in (bow[2], bow[3], bow[4]):
        rod(m, TUBE, at(s, .2, o), at(s, .2 + last, o), .02)


def landing(m, t, mast):
    """The dark plate over the bearing with its rail; the near tower carries the mast."""
    f, n = t.f, t.side * 1.62
    f.block(m, BLACK, -.68, .68, t.top, t.top + .08, *sorted((t.side * 1.3, t.side * 1.92)))
    f.block(m, BLACK, -.17, .17, t.top - .56, t.top - .14, *sorted((t.side * 1.28, t.side * 1.5)))       # the bearing
    m.beam(YELLOW, t.front(-1.12, .05), t.front(1.12, .05), .11, .07)
    f.block(m, BLACK, -.52, .52, t.top - .34, t.top + .02, *sorted((t.side * 1.29, t.side * 1.35)))
    if m.full:
        back, edge = t.side * 1.36, t.side * 1.86
        posts = [(-.62, back), (.62, back), (.62, edge), (-.62, edge)]
        for (s0, n0), (s1, n1) in zip(posts, posts[1:] + posts[:1]):
            rod(m, YELLOW, f.p(s0, t.top + .05, n0), f.p(s0, t.top + 1.05, n0), .05, 4)
            for h in (.55, 1.03):
                rod(m, YELLOW, f.p(s0, t.top + h, n0), f.p(s1, t.top + h, n1), .035)
    if not mast:
        return
    rod(m, BLACK, f.p(.55, t.top + .05, n + .22), f.p(.55, t.top + 7.1, n + .22), .06, 4)
    rod(m, YELLOW, f.p(-.55, t.top + .05, n + .22), f.p(-.5, t.top + 2.9, n + .22), .06, 4)
    if m.full:
        rod(m, BLACK, f.p(.55, t.top + 7.05, n + .22), f.p(.75, t.top + 7.15, n + .22), .05)
        circle = [(.8 + .17 * math.cos(math.pi * k / 4), n + .22 + .17 * math.sin(math.pi * k / 4)) for k in range(8)]
        for (s0, n0), (s1, n1) in zip(circle, circle[1:] + circle[:1]):
            rod(m, TUBE, f.p(s0, t.top + 7.1, n0), f.p(s1, t.top + 7.1, n1), .025)
            rod(m, TUBE, f.p(s0, t.top + 7.1, n0), f.p(.8, t.top + 7.24, n + .22), .02)


def middle_leg(m, t):
    """Two profiles side by side with a dark seam between them."""
    if not m.full:
        m.beam(YELLOW, t.front(0, 0), t.front(0, t.deep), .17, .16)
        return
    x, z = t.f.d
    for shift in (-.0475, .0475):
        a, b = ((p[0] + x * shift, p[1], p[2] + z * shift) for p in (t.front(0, 0), t.front(0, t.deep)))
        m.beam(YELLOW, a, b, .075, .1)
    m.beam(BLACK, t.front(0, .02), t.front(0, t.deep), .03, .06)


def floodlight(m, t, deep, s=1.2):
    """A small lamp box tipped forward, on a bracket over the lowest bar."""
    u = s / (TOP_HALF + SPREAD * deep)
    c, out = t.front(u, deep - .3, .12), [t.side * k for k in t.f.out]
    m.beam(BLACK, t.front(u, deep), t.front(u, deep - .3, .1), .05, .04)
    m.beam(BLACK, c, (c[0] + out[0] * .13, c[1] - .05, c[2] + out[2] * .13), .2, .25)


def tower(m, f, hub, foot, side):
    """One tower from the platform at height `foot` to the axle."""
    t = Tower(f, hub + .35, foot - .05, side)
    levels = [*LEVELS, t.deep]
    middle_leg(m, t)
    for u in (-1, 1):
        m.beam(YELLOW, t.front(u, 0), t.front(u, t.deep), .13, .09)
        m.beam(YELLOW, t.rear(u, 0), t.rear(u, t.deep), .11, .11)
    for u in (-1, 0, 1):
        x, _, z = t.front(u, t.deep)
        m.box('stone_plinth__a5a197', (x, z), f.d, .3, .22, foot - .3, foot + .16)
    for k, (high, low) in enumerate(zip(levels, levels[1:])):
        last = low == t.deep
        if k and not last:
            panel(m, t, high, low)
        elif last:
            for u in (-1, 1):
                m.beam(YELLOW, t.front(0, high), t.front(u * .95, low - .1), .08, .085)
        else:
            m.beam(YELLOW, t.front(-1, low), t.front(1, low), .07, .06)
        if not last:
            flank(m, t, high, low)
        if m.full and not last:
            knot(m, t, 0, low, .01, .21)
            for u in (-1, 1):
                knot(m, t, u, low, -.066, .2)
    landing(m, t, side > 0)
    if m.full:
        ladder(m, t)
        if side > 0:
            floodlight(m, t, LEVELS[-1])
    m.solid(f.at(-3, side * 2.25), f.at(3, side * 2.25), .95, foot - .5, foot + 3.2)
