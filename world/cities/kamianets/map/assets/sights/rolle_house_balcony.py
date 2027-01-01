"""The glazed balcony of the Rolle house over its fifth window: a box fitted to its corners in rolle/00 and 04 together."""
import math

from rolle_house_parts import BOARD, CURTAIN, GLASS, IRON, PLASTIC, TIN, WHITE, sheet

B0, B1, OUT = 10.41, 13.62, 1.3                            # its slab along the front and how far it stands out
LOW, RINGS, UPPER, TOP = 4.45, 4.61, 5.25, 5.42            # the rails of the wrought iron


def lid(o):
    """Upper face of the tin lid, which falls away from the wall."""
    return 7.94 - .22 * o


def balcony(m, f):
    """A concrete slab, glazed all round over brown boards, wrought iron before them, a corrugated tin lid."""
    s0, s1, o1 = B0 + .1, B1 - .1, OUT - .12
    f.block(m, WHITE, B0, B1, 4.14, 4.4, -.05, OUT)
    f.block(m, GLASS if not m.full else CURTAIN, s0 + .03, s1 - .03, 5.45, 7.6, -.05, o1 - .04)
    f.block(m, PLASTIC, s0 + .02, s1 - .02, 4.4, 5.45, -.05, o1 - .03)
    top = lid(o1) - .02                                    # the frame runs into the lid
    for s, wide in ((s0, .15), (11.26, .16), (12.68, .16), (s1 - .13, .13)):
        f.block(m, PLASTIC, s, s + wide, 4.4, top, o1 - .1, o1)
    for y0, y1 in ((5.42, 5.52), (6.92, 7.02), (7.5, top)):
        f.block(m, PLASTIC, s0 + .01, s1 - .01, y0, y1, -.04, o1 - .01)
    near, far, a, b = OUT + .1, -.02, B0 - .06, B1 + .06
    sheet(m, TIN, [f.p(a, lid(far), far), f.p(b, lid(far), far), f.p(b, lid(near), near), f.p(a, lid(near), near)], .05)
    d = f.f.d
    for s, side in ((s0 + .005, -1), (s1 - .005, 1)):      # white boards close both ends up to the lid
        m.face(PLASTIC, [f.p(s, 7.55, 0), f.p(s, 7.55, o1 - .02), f.p(s, top, o1 - .02), f.p(s, lid(0) - .02, 0)],
               (d[0] * side, 0, d[1] * side))
    for a, b in ((s0 + .19, 11.2), (11.48, 11.95), (12.12, 12.6), (12.9, s1 - .18)):
        f.block(m, BOARD, a, b, 4.52, 5.38, o1 - .1, o1 + .012)
    if not m.full:
        return
    f.block(m, PLASTIC, 11.99, 12.09, 5.52, 6.92, o1 - .1, o1 - .005)
    for s, side in ((s0, -1), (s1, 1)):                    # the two short sides
        a, b = sorted((s, s - side * .06))
        f.block(m, PLASTIC, a, b, 4.4, 7.72, .0, .1)
        f.block(m, PLASTIC, a, b, 5.52, 6.92, .53, .61)
        a, b = sorted((s - side * .025, s + side * .012))
        f.block(m, BOARD, a, b, 4.52, 5.38, .14, o1 - .16)
    for k in range(1, 23):                                 # ribs of the lid at its front edge
        s = B0 - .06 + k * (B1 - B0 + .12) / 23
        m.beam(TIN, f.p(s, lid(0) + .012, 0), f.p(s, lid(near) + .012, near), .035)
    railing(m, f)


def railing(m, f):
    """Wrought iron round three sides: four rails, a row of rings, scrolls that meet in the middle of every side."""
    o, left, right = OUT - .05, B0 + .04, B1 - .04
    side(m, lambda s, y: f.p(s, y, o), left, right, .19, 9)
    for s in (left, right):
        side(m, lambda q, y, s=s: f.p(s, y, q), .03, o, .15, 3)


def side(m, at, a, b, strip, rings):
    """One side of the railing from a to b, a narrow strip with curls at either end."""
    line = lambda points, width: [m.beam(IRON, at(*p), at(*q), width) for p, q in zip(points, points[1:])]
    c, h = (a + b) / 2, (b - a) / 2 - strip
    for y in (LOW, TOP):
        line([(a, y), (b, y)], .03)
    line([(a, UPPER), (b, UPPER)], .024)
    line([(c - h, RINGS), (c + h, RINGS)], .02)
    for s, width in ((a, .034), (c - h, .026), (c, .022), (c + h, .026), (b, .034)):
        line([(s, 4.4), (s, TOP)], width)
    for k in range(rings):
        line(arc(c - h + 2 * h * (k + 1) / (rings + 1), (LOW + RINGS) / 2, .068, .068, 0, 360, 9), .013)
    middle = (RINGS + UPPER) / 2
    for turn in (-1, 1):
        x = lambda t, turn=turn: c + turn * h * t          # 0 in the middle of the side, 1 at the strip
        end = c + turn * (h + strip / 2)
        line(arc(end, middle, strip * .36, strip * .36, 0, 360, 8), .014)
        for up in (-1, 1):
            y = lambda v, up=up: middle + up * v
            line([(end + turn * strip * .5, y(.3)), *spiral(end, y(.24), strip * .32, turn, up)], .016)
            line([(x(1 - .3 * (1 - math.cos(q))), y(.31 * (1 - math.sin(q)))) for q in (0, .4, .8, 1.2, 1.57)], .017)
            line([(x(.7), y(.075)), (x(.46), y(0))], .012)
            sweep = [(x(.46 - .33 * math.sin(q)), y(.26 - .26 * math.cos(q))) for q in (0, .35, .7, 1.05, 1.4)]
            line([*sweep, *spiral(x(.13) - turn * .055, y(.215), .055, turn, up)], .017)
            line([(x(.62 - .3 * (1 - math.cos(q))), y(.29 * math.sin(q))) for q in (0, .4, .8, 1.2, 1.57)], .014)
            line(arc(x(0) + turn * .07, y(.1), .065, .085, 0, 360, 8), .014)
        line([(x(1), middle), (x(.3), middle)], .017)
        line(arc(x(.6), (UPPER + TOP) / 2, .07, .07, 0, 360, 8), .013)


def arc(s, y, wide, high, start, turn, count):
    """Points on an ellipse, angles in degrees."""
    angles = [math.radians(start + turn * k / count) for k in range(count + 1)]
    return [(s + wide * math.cos(q), y + high * math.sin(q)) for q in angles]


def spiral(s, y, radius, turn, up):
    """A curl that begins on the side of `turn` and winds inwards."""
    out = []
    for k in range(8):
        q, r = 2 * math.pi * k / 7 * 1.15, radius * (1 - .085 * k)
        out.append((s + turn * r * math.cos(q), y + up * r * math.sin(q)))
    return out
