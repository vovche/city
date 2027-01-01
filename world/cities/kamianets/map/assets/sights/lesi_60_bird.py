"""The canopy over the entrance of the mansion on Lesi Ukrainky street 60: a bird of iron with wings of coloured glass."""
import math

from lesi_60_portal import DOOR

LEAD, BIRD, RED, EDGE = ('metal_painted__' + c for c in ('3b3f43', '6b7078', 'b0343a', '8b939c'))
# Glass strips from the outer edge of the sheet to the wall: far and near part of each wing, seen from the street.
LEFT = (('1f6a58', '66b34a', 'b98a5c', '2b5a4a', '6b5236', '4f6a2e', '4d8aa8', '7a4a2e'),
        ('5d6f6a', '79b850', '8cbf58', 'b5a48c', 'b5b0a2', 'a5a294', '2f9a80', '3a6a60'))
RIGHT = (('c08a52', '79c060', 'b98a5c', '6b5236', '7ab04a', '79b850', '4d8aa8', '8a4a2a'),
         ('6f9cc0', '8cc860', '6b5a42', '79b850', '2f9a80', '6b5236', '35504e', '4a4640'))
WIDE = 1.42


def bird(m, f):
    """An almost level sheet right under the ledge, held by the bird that stands on the keystone."""
    for k, colours in ((-1, LEFT), (1, RIGHT)):
        wing(m, f, k, colours)
    if m.full:
        body(m, f)
        legs(m, f)
        head(m, f)


def wing(m, f, k, colours):
    """Eight strips from the wall outwards, parted by a bent bar; an S of iron on each strip."""
    def pt(x, t, drop=0.0):
        return f.p(DOOR + k * x * (.9 + .1 * t), 5.08 - .02 * t + x * .025 + drop, .2 + t * (.92 + .2 * x / WIDE))

    def cut(t):
        return .12 + .66 * math.sin(t * math.pi / 2) ** .7
    rows = 8 if m.full else 4
    for r in range(rows):
        t0, t1, tint = r / rows, (r + 1) / rows, 7 - r * (8 // rows)
        for ends, tone in ((lambda t: (.06, cut(t)), colours[1]), (lambda t: (cut(t), WIDE), colours[0])):
            (a0, a1), (b0, b1) = ends(t0), ends(t1)
            for up in (1, -1):
                m.face('glass__' + tone[tint], [pt(a0, t0), pt(a1, t0), pt(b1, t1), pt(b0, t1)], (0, up, 0))
            if m.full and a1 - a0 > .3:
                scroll(m, pt, a1 - .06, (t0 + t1) / 2)
        if m.full:
            m.beam(LEAD, pt(cut(t0), t0), pt(cut(t1), t1), .035)
            m.beam(LEAD, pt(.06, t0), pt(WIDE, t0), .026)
    if m.full:
        m.beam(EDGE, pt(.06, 1, .01), pt(WIDE, 1, .01), .05)
        m.beam(LEAD, pt(WIDE, 0), pt(WIDE, 1), .05)


def scroll(m, pt, x, t):
    """The bent wire at the end of a strip."""
    line = [(x - .3, t - .02), (x - .2, t - .03), (x - .11, t + .01), (x - .03, t + .035), (x, t + .005), (x - .04, t - .02)]
    for (xa, ta), (xb, tb) in zip(line, line[1:]):
        m.face(LEAD, [pt(xa, ta - .008, -.012), pt(xb, tb - .008, -.012), pt(xb, tb + .008, -.012), pt(xa, ta + .008, -.012)],
               (0, -1, 0))


def tube(m, f, x, line, mat=BIRD, sides=8):
    """A smooth body through rings [(height, distance from the wall, radius), ...]."""
    rings = []
    for k, (y, o, r) in enumerate(line):
        a, b = line[max(k - 1, 0)], line[min(k + 1, len(line) - 1)]
        long = math.hypot(b[0] - a[0], b[1] - a[1])
        up, out = (b[1] - a[1]) / long, -(b[0] - a[0]) / long
        ring = []
        for j in range(sides):
            c, s = math.cos(math.tau * j / sides), math.sin(math.tau * j / sides)
            ring.append((f.p(x + r * c, y + r * s * up, o + r * s * out),
                         (f.d[0] * c + f.out[0] * s * out, s * up, f.d[1] * c + f.out[2] * s * out)))
        rings.append(ring)
    for p, q in zip(rings, rings[1:]):
        for j in range(sides):
            quad = [p[j], p[(j + 1) % sides], q[(j + 1) % sides], q[j]]
            out = tuple(sum(v[1][i] for v in quad) for i in range(3))
            m.face(mat, [v[0] for v in quad], out, normals=[v[1] for v in quad])
    for ring, a, b in ((rings[0], line[0], line[1]), (rings[-1], line[-1], line[-2])):
        m.face(mat, [v[0] for v in ring], (f.out[0] * (a[1] - b[1]), a[0] - b[0], f.out[2] * (a[1] - b[1])))


def body(m, f):
    """Level under the wings, the breast to the street; the neck bends like an S."""
    tube(m, f, DOOR, [(4.82, .36, .06), (4.86, .5, .13), (4.9, .7, .17), (4.94, .95, .18), (4.99, 1.12, .15), (5.06, 1.23, .09),
                      (5.14, 1.3, .055), (5.22, 1.29, .044), (5.29, 1.25, .04), (5.36, 1.27, .042), (5.38, 1.35, .06),
                      (5.35, 1.44, .04)])
    feathers = ((-.13, 4.72, .22), (-.07, 4.65, .2), (0, 4.62, .19), (.07, 4.66, .2), (.13, 4.71, .23),
                (-.16, 4.79, .5), (.16, 4.79, .5))
    for x, y, o in feathers:
        root = (4.86, o + .36)
        for sign in (1, -1):
            m.face(BIRD, [f.p(DOOR + x * .7 - .055, *root), f.p(DOOR + x * .7 + .055, *root), f.p(DOOR + x, y, o)],
                   (f.out[0] * sign * .5, -sign, f.out[2] * sign * .5))

def legs(m, f):
    """Grey thighs, long red legs, three toes on each side of the ball."""
    tube(m, f, DOOR, [(4.41, .25 + .135 * math.sin(a), max(.135 * math.cos(a), .02)) for a in
                      (math.radians(d) for d in (-80, -50, -20, 10, 40, 65, 85))], sides=10)
    for k in (-1, 1):
        x = DOOR + k * .1
        tube(m, f, x, [(4.9, .84, .075), (4.83, .74, .055), (4.77, .67, .026)], sides=6)
        foot = f.p(DOOR + k * .07, 4.55, .35)
        m.beam(RED, f.p(x, 4.79, .69), foot, .032)
        for u, y, o in ((-.055, 4.43, .41), (0, 4.4, .42), (.055, 4.43, .41)):
            m.beam(RED, foot, f.p(DOOR + k * .07 + u, y, o), .02)


def head(m, f):
    """Red beak and wattles turned down, a crown, a curl on the breast."""
    p = lambda y, o, x=0.0: f.p(DOOR + x, y - .1, o)
    m.beam(RED, p(5.46, 1.42), p(5.4, 1.53), .055)
    m.beam(RED, p(5.4, 1.53), p(5.33, 1.61), .025)
    for x in (-.02, .02):
        m.beam(RED, p(5.42, 1.41, x), p(5.31, 1.43, x), .026)
    for k in range(3):
        m.beam(RED, p(5.52, 1.3 + k * .045), p(5.59, 1.28 + k * .05), .018)
    curl = [(5.17 + .02 * k + r * math.sin(a), 1.42 + r * math.cos(a)) for k, (r, a) in enumerate(
        (.1 - .012 * j, math.radians(230 - 62 * j)) for j in range(7))]
    for a, b in zip([(5.1, 1.27)] + curl, curl):
        m.beam(RED, p(*a), p(*b), .02)
