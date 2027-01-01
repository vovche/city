"""The bellied iron railing of the balcony at Hunska street 10: a white lace of scrolls, leaves at both corners.

Places are (t, h): metres along the railing from the wall round both corners back to the wall, metres over the slab.
"""
import math

from sight_kit import shade

LACE = 'metal_painted__cfcdc6'
SHADED = shade(LACE, .93)
BELLY = (0, .02), (.13, .14), (.17, .3), (.1, .5), (0, .7), (.04, .86), (0, 1.05)
R, STEP = .2, .13                                           # radius of the corners, distance of the bars
ARC = R * math.pi / 2
NECK = .72                                                  # where the leaves of a bouquet meet


def bulge(h):
    """How far the iron stands out at a height."""
    h = min(max(h, BELLY[0][1]), BELLY[-1][1])
    for (q0, h0), (q1, h1) in zip(BELLY, BELLY[1:]):
        if h <= h1:
            return q0 + (q1 - q0) * (h - h0) / (h1 - h0)


class Rail:
    def __init__(self, m, f, s0, s1, wall, out, y):
        self.m, self.f, self.s0, self.s1, self.wall, self.out, self.y = m, f, s0, s1, wall, out, y
        self.side, self.front = out - wall - R, s1 - s0 - 2 * R
        self.length = 2 * (self.side + ARC) + self.front
        self.corners = self.side + ARC / 2, self.length - self.side - ARC / 2

    def foot(self, t):
        """Place (s, o) on the slab and the outward direction there."""
        if t > self.length / 2:
            s, o, ds, do = self.foot(self.length - t)
            return self.s0 + self.s1 - s, o, -ds, do
        if t < self.side:
            return self.s0, self.wall + t, -1, 0
        if t < self.side + ARC:
            a = (t - self.side) / R
            return self.s0 + R - R * math.cos(a), self.out - R + R * math.sin(a), -math.cos(a), math.sin(a)
        return self.s0 + R + t - self.side - ARC, self.out, 0, 1

    def at(self, t, h, lift=0.0):
        s, o, ds, do = self.foot(t)
        q = bulge(h) + lift
        return self.f.p(s + ds * q, self.y + h, o + do * q)

    def tube(self, points, width):
        for a, b in zip(points, points[1:]):
            self.m.beam(LACE, self.at(*a), self.at(*b), width)

    def sheet(self, ring, lift, mat, thick=.008):
        """A piece of flat iron, seen from both sides."""
        _, _, ds, do = self.foot(sum(t for t, _ in ring) / len(ring))
        (dx, dz), n = self.f.f.d, self.f.f.out
        out = (dx * ds + n[0] * do, 0, dz * ds + n[2] * do)
        self.m.face(mat, [self.at(*p, lift) for p in ring], out)
        self.m.face(mat, [self.at(*p, lift - thick) for p in ring], tuple(-k for k in out))

    def band(self, points, widths, lift, mat=LACE):
        """Flat iron along `points`; `widths`: one, or half the width at every point."""
        widths = widths if isinstance(widths, (list, tuple)) else [widths / 2] * len(points)
        rows = []
        for k, ((t, h), w) in enumerate(zip(points, widths)):
            a, b = points[max(k - 1, 0)], points[min(k + 1, len(points) - 1)]
            d = math.dist(a, b)
            nt, nh = (a[1] - b[1]) / d * w, (b[0] - a[0]) / d * w
            rows.append(((t + nt, h + nh), (t - nt, h - nh)))
        for (a, b), (c, d) in zip(rows, rows[1:]):
            self.sheet([a, b, d] if c == d else [a, b, d, c], lift, mat)


def scroll(t, h, r, k, start=-90, turn=400, count=8):
    """A spiral that begins at an angle in degrees and winds inwards; k = -1 mirrors it."""
    out = []
    for i in range(count + 1):
        a, q = math.radians(start + turn * i / count), r * (1 - .7 * i / count)
        out.append((t + k * q * math.cos(a), h + q * math.sin(a)))
    return out


def bay(rail, t):
    """Between two bars: long stems that cross, a pair of scrolls under them, a ring in the frieze."""
    half = STEP / 2
    for k in (-1, 1):
        lift = .006 * k
        rail.band([(t - k * half, .2), (t - k * .02, .34), (t + k * .035, .5), (t + k * half, .68)], .018, lift)
        rail.band(scroll(t + k * .032, .14, .05, k, 180, 330, 6), .016, lift)
        rail.band(scroll(t + k * .03, .42, .04, -k, 180, 300, 5), .014, lift + .014)
    turn = [math.radians(60 * i) for i in range(7)]
    rail.band([(t + .05 * math.cos(a), .955 + .07 * math.sin(a)) for a in turn], .016, 0)


def bouquet(rail, t):
    """Broad leaves that fan out from a neck over the belly, scrolls between their tips, sprigs over the neck."""
    for k in range(-4, 5):
        low, lift = .13 + .017 * abs(k), .03 + .012 * (k % 2)
        rows = (.026, NECK, .015), (.072, .645, .037), (.103, .55, .053), (.117, .42, .061), (.117, .3, .056)
        rows += (.113, low + .06, .034), (.11, low, 0)
        rail.band([(t + k * u, h) for u, h, _ in rows], [w for *_, w in rows], lift, (LACE, SHADED)[k % 2])
        if k < 4:
            for j in (-1, 1):
                rail.band(scroll(t + (k + .5) * .112 + j * .025, .125, .036, j, 180, 330, 6), .018, .062)
    for k in (-2, -1, 1, 2):
        rows = (.03, NECK - .03, .02), (.045, .78, .034), (.085, .86, .026), (.125, .9, 0)
        rail.band([(t + k * u, h) for u, h, _ in rows], [w for *_, w in rows], .03 + .012 * (k % 2))
    for k in (-1, 1):
        rail.band(scroll(t + k * .07, .955, .065, k, 180, 380, 8), .024, .02)


def railing(m, f, s0, s1, wall, out, y):
    rail = Rail(m, f, s0, s1, wall, out, y)
    count = round(rail.length / STEP)
    for i in range(count):
        t = rail.length * (i + .5) / count
        near = min(abs(t - c) for c in rail.corners)
        if near > .47:
            bay(rail, t)
        if i and near > .3:
            rail.tube([(t - rail.length / count / 2, h) for _, h in BELLY], .022)
    for c in rail.corners:
        bouquet(rail, c)
    bends = [q + ARC * k / 4 for q in (rail.side, rail.length - rail.side - ARC) for k in range(5)]
    for h, w in ((.02, .03), (.86, .025), (1.05, .045)):
        rail.tube([(t, h) for t in (0, *bends, rail.length)], w)
