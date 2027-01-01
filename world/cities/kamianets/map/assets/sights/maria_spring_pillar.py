"""The four-sided tapering pillar over the spring of Mary, with its garland and cross.

Photographs 00, 01, 03, 04, 06: old paint of a strong turquoise, chipped to white near the foot; a yellow garland on
every seen side, tied at the corners, fruit in its middle; a yellow cross of wood that leans a little; a dusty red
plinth. The carved lines are in maria_spring_letters.py, the embroidered cloth on the cross in maria_spring_cloth.py.
"""
import math

from grotto_well_parts import chance
from maria_spring_bank import Y
from hunski_willows import tube
from maria_spring_cloth import cloth
from maria_spring_letters import carve, written
from sight_kit import Frame, lathe

PAINT, CHIP, PIT = 'plaster_worn__2c9c8b', 'plaster_worn__b9cfc6', 'plaster_worn__1d6f64'
PLINTH, GOLD = 'plaster_worn__8a6d62', 'plaster_worn__cba53a'
CROSS = 'wood_raw__c39c2e'
AT, TALL = -2.05, 2.2                                    # metres behind the mouth, height of the shaft
FOOT, HEAD = (.35, .3), (.16, .145)                      # half widths across and along the axis
HANG = 1.58                                               # height of the knots of the garland


def half(h):
    """Half widths at a height of the shaft."""
    t = h / TALL
    return tuple(a + (b - a) * t for a, b in zip(FOOT, HEAD))


def pillar(m, f, low):
    """`low`: lowest ground under it. Returns the top of the plinth."""
    base = Y + 3.0
    f.block(m, PLINTH, -.47, .47, max(low - .6, Y + 2.2), base, AT - .42, AT + .42)
    rows = [(0, 0), (TALL - .05, 0), (TALL - .012, .015), (TALL, .045)]
    ring = lambda h, less: [(u * (half(h)[0] - less), AT + v * (half(h)[1] - less)) for u,
                            v in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
    rings = [[f.p(s, base + h, o) for s, o in ring(h, less)] for h, less in rows]
    outs = [(f.n, 1), (f.d, 1), (f.n, -1), (f.d, -1)]
    for a, b in zip(rings, rings[1:]):
        for k, (n, sign) in enumerate(outs):
            m.face(PAINT, [a[k], a[(k + 1) % 4], b[(k + 1) % 4], b[k]], (n[0] * sign, .1, n[1] * sign))
    m.face(PAINT, rings[-1], (0, 1, 0))
    for k in range(4):
        side(m, f, base, k)
    cross(m, f, base + TALL)
    m.solid(f.at(-.45, AT), f.at(.45, AT), .42, low - .3, base + TALL)
    return base


def side(m, f, base, k):
    """Chips of the paint and the garland on one of the four sides."""
    turn = lambda s, out: ((s, out), (out, -s), (-s, -out), (-out, s))[k]
    wide, deep = k % 2, 1 - k % 2

    def at(s, h, out):
        a, b = turn(s, half(h)[deep] + out)
        return f.p(a, base + h, AT + b)
    look = tuple(q - p for p, q in zip(at(0, 1, 0), at(0, 1, 1)))
    for n in range(46 if m.full else 0):
        h = .06 + 2.0 * chance(n, k, 51) ** (2 if n % 2 else 1)
        s = (2 * chance(n, k, 52) - 1) * (half(h)[wide] - .06)
        if written(k, s, h):
            continue
        r, out = .012 + .026 * chance(n, k, 53), .003
        mat = CHIP if n % 2 else PIT
        pts = [at(s + r * (.6 + .7 * chance(n, q)) * math.cos(1.2566 * q), h + r * .8 * math.sin(1.2566 * q), out)
               for q in range(5)]
        m.face(mat, pts, look)
    if m.full:
        carve(m, at, look, k)
    reach, parts = half(HANG)[wide] + .015, 12 if m.full else 4
    line = []
    for n in range(parts + 1):
        t = 2 * n / parts - 1
        h = HANG - .25 * (1 - t * t)
        thick = .024 + .032 * (1 - t * t)
        line.append((at(reach * t, h, .012), thick))
    tube(m, GOLD, line, 7 if m.full else 4)
    for n in range(5 if m.full else 0):                    # three fruits in the middle, a leaf on each side of them
        t = .28 * (n - 2)
        lump(m, GOLD, at(reach * t, HANG - .25 * (1 - t * t) + .005, .035), .05 if 0 < n < 4 else .036)
    knot = at(reach, HANG, .012)
    lathe(m, GOLD, (knot[0], knot[2]), knot[1] - .16, [(.02, 0), (.045, .06), (.03, .13), (.05, .17), (.045, .23),
                                                       (.01, .26)], 7)


def lump(m, mat, c, r):
    """An uneven fruit of plaster."""
    lathe(m, mat, (c[0], c[2]), c[1] - r, [(r * math.sin(a), r - r * math.cos(a)) for a in (.35, .9, 1.57, 2.2, 2.8)],
          7,
          c[0] * 9)


def cross(m, f, y):
    """One board figure, so that it stays whole from afar; it leans to the right."""
    g = Frame(f.at(-.5, AT + .04), f.at(.5, AT + .04))
    ring = ((-.045, -.06), (.045, -.06), (.042, .66), (.27, .665), (.27, .75), (.042, .745), (.04, .98), (-.04, .98),
            (-.042, .745),
            (-.27, .75), (-.27, .665), (-.042, .66))
    g.shape(m, CROSS, [(s + .035 * h, y + h) for s, h in ring], 0, .08)
    cloth(m, g, y)
