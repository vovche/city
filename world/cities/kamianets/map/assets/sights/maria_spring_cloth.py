"""The embroidered cloth tied round the cross over the spring of Mary, as photograph 06 of May 2017 shows it.

White linen: two bands come down from the arms and meet in a knot before the post; a short end hangs on the left, a
wide one on the right, folded, with a second tip under it. Embroidery in red and black with yellow: along each edge a
red band with yellow lines and dots, on it forked red figures with black outlines and yellow hearts, a red tree at the
corners. Each piece is a flat sheet in the plane out = a + b s + c h, metres from the foot of the cross.
guess: the back of the cloth is plain.
"""
import math

LINEN, SHADE = 'plain__e6e3e4', 'plain__b9b9c6'
RED, BLACK, GOLD = 'plain__9a1a24', 'plain__2c1a22', 'plain__d9a72e'


class Leaning:
    """The frame of the cross, its heights from the foot `y`, leaning to the right as the post does."""

    def __init__(self, frame, y):
        self.frame, self.y, self.out, self.d = frame, y, frame.out, frame.d

    def p(self, s, h, o):
        return self.frame.p(s + .035 * h, self.y + h, o)


class Sheet:
    """A flat piece of cloth and what is sewn on it."""

    def __init__(self, m, g, plane):
        self.m, self.g, self.plane = m, g, plane

    def p(self, s, h, over=0.0):
        a, b, c = self.plane
        return self.g.p(s, h, a + b * s + c * h + over)

    def cloth(self, ring, mat=LINEN):
        """Both faces; the ring is convex."""
        n = self.g.out
        self.m.face(mat, [self.p(s, h) for s, h in ring], n)
        self.m.face(SHADE, [self.p(s, h, -.003) for s, h in ring], tuple(-k for k in n))

    def line(self, mat, a, b, pen, over):
        """A straight seam."""
        k = pen / 2 / math.hypot(b[0] - a[0], b[1] - a[1])
        x, y = (b[0] - a[0]) * k, (b[1] - a[1]) * k
        self.m.face(mat, [self.p(s, h, over) for s, h in ((a[0] + y, a[1] - x), (b[0] + y, b[1] - x),
                                                          (b[0] - y, b[1] + x), (a[0] - y, a[1] + x))], self.g.out)

    def border(self, a, b, side, count, wide=.024, size=.042):
        """Embroidery along the edge a-b: the band, then `count` figures on the `side` (1 left, -1 right) of it."""
        long = math.hypot(b[0] - a[0], b[1] - a[1])
        u = (b[0] - a[0]) / long, (b[1] - a[1]) / long
        v = -u[1] * side, u[0] * side
        q = lambda t, w: (a[0] + u[0] * t + v[0] * w, a[1] + u[1] * t + v[1] * w)
        self.line(RED, q(0, wide / 2), q(long, wide / 2), wide, .003)
        for w in (.0025, wide - .0025):
            self.line(GOLD, q(0, w), q(long, w), .0022, .005)
        for k in range(int(long / .012)):
            t = .006 + .012 * k
            self.line(GOLD if k % 3 else BLACK, q(t - .002, wide / 2), q(t + .002, wide / 2), .004, .005)
        for k in range(count):
            self.figure(q, long * (k + .5) / count, wide, size)

    def figure(self, q, t, w, size):
        """A forked figure: four hooked arms round a yellow heart, outlined in black."""
        mid, r, fat = w + size / 2, size / 2, size / .042
        for x in (-1, 1):
            for y in (-1, 1):
                elbow, tip = q(t + x * r * .55, mid + y * r * .5), q(t + x * r * .55, mid + y * r * .98)
                for mat, pen, over in (BLACK, .0095, .003), (RED, .0066, .005):
                    self.line(mat, q(t, mid), elbow, pen * fat, over)
                    self.line(mat, elbow, tip, pen * fat, over)
        for mat, d, over in (BLACK, .0075 * fat, .007), (GOLD, .0048 * fat, .009):
            self.m.face(mat, [self.p(*q(t + a * d, mid + b * d), over) for a, b in ((1, 0), (0, 1), (-1, 0), (0, -1))],
                        self.g.out)

    def tree(self, s, h, size):
        """The red tree that ends a corner, pointing down."""
        for mat, pen, over in (BLACK, .011, .003), (RED, .0075, .005):
            self.line(mat, (s, h), (s, h - size), pen, over)
            for k, reach in (.15, .3), (.62, .34):
                for x in (-1, 1):
                    self.line(mat, (s, h - size * k), (s + x * size * reach, h - size * (k + .2)), pen, over)
        self.line(RED, (s, h - size * 1.12), (s, h - size * 1.22), .006, .005)


def cloth(m, frame, y):
    """`y`: the foot of the cross; `frame`: that of the cross, its post 9 cm wide on the axis, its face at out = 0."""
    g = Leaning(frame, y)
    for a, b, c, d in ((-.128, -.1, -.052, -.028), (.072, .125, .035, .07)):      # the bands before and behind the arms
        for out, mat in ((.008, LINEN), (-.092, SHADE)):
            Sheet(m, g, (out, 0, 0)).cloth([(a, .757), (b, .757), (d, .56), (c, .56)], mat)
        m.face(LINEN, [g.p(s, .757, o) for s, o in ((a, .008), (b, .008), (b, -.092), (a, -.092))], (0, 1, 0))
    for s in (-.05, .085):                                                   # round the edges of the post to its back
        m.face(LINEN, [g.p(s, h, o) for h, o in ((.56, .012), (.56, -.092), (.51, -.092), (.51, .012))],
               (g.d[0] * s, 0, g.d[1] * s))
    Sheet(m, g, (-.092, 0, 0)).cloth([(-.05, .51), (.085, .51), (.085, .56), (-.05, .56)], SHADE)
    left = Sheet(m, g, (.03, .1, 0))
    left.cloth([(-.115, .535), (-.07, .585), (-.02, .53), (-.012, .29), (-.105, .28)])
    small = Sheet(m, g, (.008, 0, 0))
    small.cloth([(-.165, .5), (-.15, .545), (-.07, .585), (-.1, .53), (-.14, .49)])
    under = Sheet(m, g, (.008, 0, 0))
    under.cloth([(.04, .36), (.175, .33), (.168, .25), (.09, .15), (.05, .21)])
    right = Sheet(m, g, (.03, -.04, 0))
    right.cloth([(-.012, .53), (.05, .6), (.125, .59), (.165, .44), (.05, .36), (-.002, .42)])
    right.cloth([(.05, .36), (.165, .44), (.185, .3), (.125, .325)])
    knot = Sheet(m, g, (.046, 0, 0))
    knot.cloth([(-.045, .535), (-.02, .55), (.02, .55), (.035, .53), (.02, .505), (-.03, .505)])
    if not m.full:
        return
    left.border((-.112, .53), (-.103, .34), 1, 4, .02, .062)
    left.tree(-.052, .34, .044)
    right.border((.094, .578), (.07, .445), -1, 3, .02, .044)
    right.border((.066, .452), (.172, .395), -1, 2, .02, .05)
    under.border((.05, .30), (.095, .262), 1, 1, .014, .03)
    under.border((.095, .262), (.165, .315), 1, 1, .014, .03)
    under.tree(.092, .245, .05)
