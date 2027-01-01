"""The roofs of the house at Lesi Ukrainky street 34: a low hipped roof of corrugated sheets, a steeper one of its own over
the corner behind the attic, pipes, a mast, a brick stack.

Measured: the hip of the corner roof, its two pipes and the wings of the attic under it in photograph a-lesi-34/00, the
slope of the main roof and the brick stack in 01, the mast in both. guess: the southern and western slopes.
"""
from lesi_34_parts import BRICK, CUT, IRON, WING_E, WING_N, ZINC
from sight_kit import UP, lathe, shade, triangulate

SHEET, RIDGE = 'roof_slate__85837f', 'metal_painted__7d7f80'
EAVE, OUT, SLOPE = 8.8, .78, .42                            # height and overhang of the eaves, rise per metre
IN = .33                                                    # the inner face of the attic wings
TOP, LIP, STEEP = 10.15, .15, .52                           # the same three for the roof over the corner


class Plan:
    """Metres from the uncut corner: `a` along the east side, `b` along the north side, `h` over the plinth."""

    def __init__(self, corner, east, north, y):
        self.o, self.y = corner, y
        self.u, self.w = (tuple(q - p for p, q in zip(corner, e)) for e in (east, north))

    def __call__(self, a, b, h):
        return self.o[0] + self.u[0] * a + self.w[0] * b, self.y + h, self.o[1] + self.u[1] * a + self.w[1] * b


def up(d):
    return EAVE + SLOPE * (d + OUT)


def roof(m, corner, east, north, long, wide, y):
    """`corner`: the uncut corner of the plan; `east`, `north`: points a metre from it along the two street sides."""
    p, half, cut = Plan(corner, east, north, y), wide / 2, CUT + .42   # the sheets start behind the attic of the cut
    slopes = (
        ([(WING_E, -OUT), (long + OUT, -OUT), (long - half, half), (half, half), (cut / 2, cut / 2), (cut - IN, IN),
          (WING_E, IN)], lambda a, b: b),
        ([(-OUT, WING_N), (-OUT, wide + OUT), (half, half), (cut / 2, cut / 2), (IN, cut - IN), (IN, WING_N)], lambda a, b: a),
        ([(long + OUT, -OUT), (long + OUT, wide + OUT), (long - half, half)], lambda a, b: long - a),
        ([(-OUT, wide + OUT), (long + OUT, wide + OUT), (long - half, half), (half, half)], lambda a, b: wide - b))
    for ring, inward in slopes:
        for tri in triangulate(ring):
            m.face(SHEET, [p(a, b, up(inward(a, b))) for a, b in tri], UP)
    for a, b, out in (((WING_E, -OUT), (WING_E, IN), p.u), ((-OUT, WING_N), (IN, WING_N), p.w)):  # beside the attic wings
        m.face(ZINC, [p(*a, EAVE - .05), p(*b, EAVE - .05), p(*b, up(IN)), p(*a, EAVE)], (-out[0], 0, -out[1]))
    for a, b in (((half, half), (long - half, half)), ((long + OUT, -OUT), (long - half, half)),
                 ((long + OUT, wide + OUT), (long - half, half)), ((-OUT, wide + OUT), (half, half))):
        h = [up(min(q[0], q[1], long - q[0], wide - q[1])) + .03 for q in (a, b)]
        m.beam(RIDGE, p(*a, h[0]), p(*b, h[1]), .2, .07)
    if m.full:
        ribs(m, p, long, wide)
    corner_roof(m, p)
    stacks(m, p)


def ribs(m, p, long, wide):
    """The waves of the main roof, every fourth one."""
    pitch, mat, half = .5, shade(SHEET, .82), wide / 2
    for size, other, wing, place in ((long, wide, WING_E, lambda s, d: (s, d)), (wide, long, WING_N, lambda s, d: (d, s))):
        for k in range(int((size + 2 * OUT) / pitch)):
            s = -OUT + pitch * (k + .5)
            end = min(half, s, size - s)
            for near in (True, False):
                start = max(IN, wing - s) if near and s < wing + .1 else -OUT + .02
                if end - start > .3:
                    a, b = (place(s, d if near else other - d) for d in (start, end))
                    m.beam(mat, p(*a, up(start) + .012), p(*b, up(end) + .012), .07, .05)


def corner_roof(m, p):
    """A roof of four slopes over the corner room; its front hip is cut off behind the tall piece of the attic."""
    e, n, cut = WING_E + LIP, WING_N + LIP, (CUT + .42) / 2
    a, b = (e - LIP) / 2, (n - LIP) / 2
    peak = TOP + STEEP * (a + b + 2 * LIP) / 2
    lift = lambda d, inner: TOP + (peak - TOP) * (d + LIP) / (inner + LIP)
    tip, hip = p(a, b, peak), p(cut, cut, lift(cut, (a + b) / 2))
    low = lambda s, d: p(s, d, TOP)
    front = 2 * cut + LIP
    for pts in ((low(front, -LIP), low(e, -LIP), tip, hip), (low(-LIP, front), low(-LIP, n), tip, hip),
                (low(e, -LIP), low(e, n), tip), (low(-LIP, n), low(e, n), tip)):
        for k in range(1, len(pts) - 1):
            m.face(SHEET, [pts[0], pts[k], pts[k + 1]], UP)
    for q in (low(e, -LIP), low(-LIP, n), low(e, n), hip):
        m.beam(RIDGE, tuple(v + .03 * (k == 1) for k, v in enumerate(q)), tuple(v + .03 * (k == 1) for k, v in enumerate(tip)),
               .16, .06)
    for (s0, d0), (s1, d1), out in (((WING_E, .36), (WING_E, WING_N), p.u), ((.36, WING_N), (WING_E, WING_N), p.w)):
        m.face(BRICK, [p(s0, d0, EAVE), p(s1, d1, EAVE), p(s1, d1, TOP), p(s0, d0, TOP)], (out[0], 0, out[1]))
    if not m.full:
        return
    mat = shade(SHEET, .82)
    for size, inner, place in ((e, b, lambda s, d: (s, d)), (n, a, lambda s, d: (d, s))):
        middle = (size - LIP) / 2
        for k in range(1, 18):
            s = -LIP + (size + LIP) * k / 18
            reach = (s + LIP) / (middle + LIP) if s < middle else (size - s) / (size - middle)
            end = -LIP + (inner + LIP) * reach
            start = max(-LIP, 2 * cut - s)
            if end - start > .25:
                points = [p(*place(s, d), lift(d, inner) + .012) for d in (start, end)]
                m.beam(mat, *points, .06, .045)


def stacks(m, p):
    """Two white pipes on the corner roof, a brick stack on the eastern slope and a mast on the northern one."""
    white = 'plaster_worn__d6d5d0'
    for a, b, tall in ((1.42, 3.82, .62), (1.25, 4.05, .5)):
        x, y, z = p(a, b, TOP + STEEP * (a + LIP))
        lathe(m, white, (x, z), y - .15, [(.1, 0), (.1, tall + .1), (.125, tall + .1), (.125, tall + .15), (.02, tall + .16)], 8)
    x, y, z = p(17, 4.5, up(4.5))
    for half, low, high in ((.3, y - .5, y + 1.45), (.36, y + 1.33, y + 1.46)):
        m.box('brick_old__97604a', (x, z), p.u, half, half, low, high, bottom=True)
    m.box('plain__1d1c1b', (x, z), p.u, .18, .18, y + 1.4, y + 1.47)
    if m.full:
        a, b = 4.65, 8.94
        m.beam(IRON, p(a, b, up(a) - .1), p(a, b, 13.96), .045)
        for h, reach in ((13.05, .3), (13.4, .2)):
            m.beam(IRON, p(a, b - reach, h), p(a, b + reach, h), .02)
