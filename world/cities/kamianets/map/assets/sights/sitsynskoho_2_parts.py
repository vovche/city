"""Parts of the villa at Sitsynskoho street 2: the plan, the walls in bands, the windows, the two eight-sided towers.

Plan metres (x, d): x to the right along the front from its joint with the left tower, d towards the viewer. Heights are
metres over the top of the red-brown foot. All sizes come from three cameras fitted to sic/00, 01 and 02 together.
"""
import math

from lesi_38_parts import Wall
from sight_kit import UP, shade, walls

WAY = 347994169
ZERO = 93.25                                                # top of the foot over the zero of the map
LOW, TOP, EAVE = -3.2, 4.44, 4.5                            # foot of all walls, their top, edge of the roofs
WHITE, TRIM, FOOT = 'plaster_worn__e4e0d3', 'plaster_worn__ece8dc', 'stone_plinth__99584a'
ROSE = 'stone_plinth__ab5d60'
SASH, LINE, GLASS = 'wood_planks__3d211d', 'plain__d9d5c8', 'glass__2a3134'
SOFFIT, ZINC, DOME, PATINA = 'wood_planks__5d4433', 'metal_painted__99a3aa', 'roof_tin__6e4d47', 'metal_painted__3f5b4c'
WORN = (                                                    # the dome turning green
    'roof_tin__654f44', 'roof_tin__595344', 'roof_tin__4a5446', 'roof_tin__405349')
IRON, GOLD = 'metal_painted__3a2a26', 'metal_painted__a58a55'
COURSES = ((.87, 1.15), (1.5, 1.8), (2.19, 2.5), (2.83, 3.21), (3.53, 3.76))     # raised bands of the plaster
CORNICE = [(0, 3.75), (.08, 3.76), (.08, 3.82), (.11, 3.86), (.11, 3.93), (.15, 4.04), (.28, 4.18), (.28, 4.29),
           (.34, 4.34), (.34, 4.4), (0, 4.43)]
BAND = [(0, .7), (.05, .72), (.08, .78), (.08, .86), (0, .89)]
EDGE = math.tan(math.pi / 8)                                # mitre of the eight-sided corners


class Plan:
    """The left tower touches the mapped north-eastern corner; the front runs west, the wing runs south."""

    def __init__(self):
        ring = walls(WAY)
        c = max(ring, key=lambda p: p[0] - p[1])
        w = min((p for p in ring if p is not c), key=lambda p: math.dist(p, c))
        long = math.dist(c, w)
        self.c, self.w = c, tuple((w[k] - c[k]) / long for k in (0, 1))
        self.n = (-self.w[1], self.w[0])

    def __call__(self, x, d):
        return tuple(self.c[k] + self.w[k] * (x + 4.27) + self.n[k] * (d - 2.06) for k in (0, 1))

    def p(self, x, d, y):
        a = self(x, d)
        return a[0], ZERO + y, a[1]

    def wall(self, a, b):
        return Wall(self(*a), self(*b), ZERO)

    def out(self, x, d, y=0.0):
        """A direction of the plan in metres of the map."""
        return self.w[0] * x + self.n[0] * d, y, self.w[1] * x + self.n[1] * d


# --- walls ---
def course(m, f, s0, s1, y0, y1, mitre=(0, 0), deep=.055):
    if s1 - s0 > .04:
        f.moulding(m, WHITE, [(0, y0), (deep, y0), (deep, y1), (0, y1)], s0, s1, mitre)


def bands(m, f, blocked, mitre=(0, 0), start=0.0):
    """Raised courses from end to end, broken by `blocked` pieces (s0, s1, y0, y1)."""
    for y0, y1 in COURSES if m.full else ():
        cuts = sorted((a, b) for a, b, c, d in blocked if c < y1 - .02 and d > y0 + .02)
        s, first = start, mitre[0]
        for a, b in cuts:
            course(m, f, s, a, y0, y1, (first, 0))
            s, first = max(s, b), 0
        course(m, f, s, f.length, y0, y1, (first, mitre[1]))


def foot(m, f, mitre=(0, 0), mat=FOOT, s0=0.0, s1=None):
    """The painted blocks of the foot with their ledge."""
    f.moulding(m, mat, [(0, LOW), (.12, LOW), (.12, -.68), (.05, -.66), (.05, -.01), (0, 0)], s0,
               f.length if s1 is None else s1, mitre)


def cornice(m, f, mitre=(0, 0), s0=0.0, s1=None):
    f.moulding(m, TRIM, CORNICE, s0, f.length if s1 is None else s1, mitre)


def surround(m, f, s0, s1, low, top, wide=.17):
    """The flat raised trim of an opening."""
    for a, b, c, d in ((s0 - wide, s0, low, top), (s1, s1 + wide, low, top), (s0 - wide, s1 + wide, top, top + wide)):
        f.block(m, TRIM, a, b, c, d, 0, .07)


def window(m, f, s0, s1, y0, y1, cols=2, rows=4, trim=True, low=None):
    """A dark brown sash .24 m deep in its opening, white lines round the panes; returns the opening."""
    if trim:
        surround(m, f, s0, s1, y0 - .1 if low is None else low, y1)
    if m.full:
        o = -.24
        bar = lambda a, b, c, d, q=.06: f.block(m, SASH, a, b, c, d, o - .02, o + q)
        for a, b, c, d in ((s0, s0 + .08, y0, y1), (s1 - .08, s1, y0, y1), (s0 + .08, s1 - .08, y0, y0 + .08),
                           (s0 + .08, s1 - .08, y1 - .08, y1)):
            bar(a, b, c, d)
        wide, high = (s1 - s0 - .16) / cols, (y1 - y0 - .16) / rows
        for k in range(1, cols):
            bar(s0 + .08 + wide * k - .035, s0 + .08 + wide * k + .035, y0 + .08, y1 - .08)
        for k in range(1, rows):
            bar(s0 + .08, s1 - .08, y0 + .08 + high * k - .03, y0 + .08 + high * k + .03, .05)
        for j in range(cols):
            for k in range(rows):
                a, b = s0 + .125 + wide * j, s0 + .035 + wide * (j + 1)
                c, d = y0 + .118 + high * k, y0 + .042 + high * (k + 1)
                for e, g, h, i in ((a, a + .02, c, d), (b - .02, b, c, d), (a + .02, b - .02, c, c + .02),
                                   (a + .02, b - .02, d - .02, d)):
                    f.shape(m, LINE, [(e, h), (g, h), (g, i), (e, i)], o + .025)
        f.block(m, TRIM, s0, s1, y0 - .05, y0 + .015, -.24, .03)
    return f.hole(s0, s1, y0, y1, GLASS, .24)


def oval(s, y, rx, ry, count):
    return [(s + rx * math.cos(2 * math.pi * k / count), y + ry * math.sin(2 * math.pi * k / count))
            for k in range(count)]


def eye(m, f, s, y, y0, y1):
    """The zone y0 to y1 of a tower face round an oval window: a niche, a brown frame, dark glass."""
    if not m.full:
        f.panel(m, WHITE, 0, f.length, y0, y1)
        f.shape(m, GLASS, oval(s, y, .36, .28, 8), .04)
        return
    count = 20
    rim, far = oval(s, y, .47, .37, count), []
    for a in range(count):                                  # the same rays as far as the edge of the zone
        c, d = rim[a][0] - s, rim[a][1] - y
        k = min((f.length / 2 if abs(c) > 1e-9 else 99) / max(abs(c), 1e-9),
                ((y1 - y) if d > 0 else (y - y0)) / max(abs(d), 1e-9))
        far.append((s + c * k, y + d * k))
    corners = [(0, y0), (f.length, y0), (f.length, y1), (0, y1)]
    for a in range(count):
        b = (a + 1) % count
        ring = [rim[a], far[a], far[b], rim[b]]
        for c in corners:
            if abs(far[a][0] - far[b][0]) > 1e-6 and abs(far[a][1] - far[b][1]) > 1e-6 and \
                    min(far[a][0], far[b][0]) - 1e-6 <= c[0] <= max(far[a][0], far[b][0]) + 1e-6 and \
                    min(far[a][1], far[b][1]) - 1e-6 <= c[1] <= max(far[a][1], far[b][1]) + 1e-6:
                ring.insert(2, c)
        m.face(WHITE, [f.p(*q) for q in ring], f.f.out)
    glass, frame = oval(s, y, .29, .22, count), oval(s, y, .36, .29, count)
    for a in range(count):
        b = (a + 1) % count
        u, v = (rim[a][0] + rim[b][0]) / 2 - s, (rim[a][1] + rim[b][1]) / 2 - y
        side = (f.f.d[0] * u, v, f.f.d[1] * u)
        back = tuple(-k for k in side)
        m.face(TRIM, [f.p(*rim[a]), f.p(*rim[b]), f.p(*rim[b], -.2), f.p(*rim[a], -.2)], back)
        m.face(TRIM, [f.p(*q, -.15) for q in (rim[a], rim[b], frame[b], frame[a])], f.f.out)
        m.face(SASH, [f.p(*q, -.11) for q in (frame[a], frame[b], glass[b], glass[a])], f.f.out)
        m.face(SASH, [f.p(*frame[a], -.15), f.p(*frame[b], -.15), f.p(*frame[b], -.11), f.p(*frame[a], -.11)], side)
        m.face(SASH, [f.p(*glass[a], -.11), f.p(*glass[b], -.11), f.p(*glass[b], -.17), f.p(*glass[a], -.17)], back)
    f.shape(m, GLASS, glass, -.16)


def pipe(m, f, s, foot_y, lean=0.0, o=.12):
    """A zinc downpipe from the gutter, bent under the cornice, `lean` metres sideways as well."""
    if m.full:
        f.block(m, ZINC, s - .09, s + .09, 4.08, 4.36, .42, .6)
        f.tube(m, ZINC, [(s, 4.1, .51), (s, 3.95, .5), (s + lean, 3.6, o), (s + lean, foot_y + .2, o),
                         (s + lean, foot_y + .08, o + .14)], .1)


# --- towers ---
class Tower:
    """An eight-sided tower: face k looks 45 k degrees to the right of the front; `a` metres from the axis to a face."""

    def __init__(self, plan, x, d, a):
        self.plan, self.x, self.d, self.a = plan, x, d, a

    def ring(self, off=0.0, scale=1.0):
        """Plan points of the corners, the one on the right of each face."""
        out = []
        for k in range(8):
            p, q = (math.radians(45 * j) for j in (k, k + 1))
            u, v = (self.a[j % 2] * scale + off for j in (k, k + 1))
            turn = math.sin(p) * math.cos(q) - math.cos(p) * math.sin(q)
            out.append((self.x + (u * math.cos(q) - v * math.cos(p)) / turn,
                        self.d + (v * math.sin(p) - u * math.sin(q)) / turn))
        return out

    def walls(self, off=0.0, scale=1.0):
        r = self.ring(off, scale)
        return [self.plan.wall(r[k - 1], r[k]) for k in range(8)]

    def belt(self, m, mat, low, high, down=False):
        """Eight faces between two rings (off, scale, height)."""
        a, b = self.ring(*low[:2]), self.ring(*high[:2])
        for k in range(8):
            t = math.radians(45 * k)
            rise, run = high[2] - low[2], self.a[k % 2] * (low[1] - high[1]) + low[0] - high[0]
            n = self.plan.out(math.sin(t) * rise, math.cos(t) * rise, run)
            if down:
                n = tuple(-v for v in n) if n[1] > 0 else n
            m.face(mat, [self.plan.p(*a[k - 1], low[2]), self.plan.p(*a[k], low[2]), self.plan.p(*b[k], high[2]),
                         self.plan.p(*b[k - 1], high[2])], n)

    def lid(self, m, mat, off, scale, y, out=UP):
        m.lid(mat, [self.plan(*p) for p in self.ring(off, scale)], ZERO + y, out)


DOME_LINE = ((.95, 5.7), (.935, 6.12), (.88, 6.58), (.765, 7.02), (.6, 7.38), (.41, 7.62))


def patina(m, t, green, line):
    """The skin of the dome in sheets, some of them gone green; `green`: the green part of each face."""
    sheets = 4 if m.full else 1
    mix = lambda p, q, u: tuple(a + (b - a) * u for a, b in zip(p, q))
    for row, ((s0, y0), (s1, y1)) in enumerate(zip(line, line[1:])):
        a, b = t.ring(0, s0), t.ring(0, s1)
        for k in range(8):
            q = math.radians(45 * k)
            n = t.plan.out(math.sin(q) * (y1 - y0), math.cos(q) * (y1 - y0), t.a[k % 2] * (s0 - s1))
            for j in range(sheets):
                chance = ((row * 5 + k * 3 + j) * .618 + j * .29) % 1 if m.full else .5
                tone = min(4, max(0, round(4 * green[k] + (chance - .5) * 1.3 + .25 * (row - 1))))
                ring = [mix(p[k - 1], p[k], u) for p, u in ((a, j / sheets), (a, (j + 1) / sheets),
                                                            (b, (j + 1) / sheets), (b, j / sheets))]
                m.face((DOME, *WORN)[tone], [t.plan.p(*p, y) for p, y in zip(ring, (y0, y0, y1, y1))], n)
        for p, q in zip(a, b) if m.full else ():
            m.beam(shade(DOME, .8), t.plan.p(*p, y0), t.plan.p(*q, y1), .05)


def crown(m, t, blind, eyes, green, tall=1.0):
    """Over the cornice: a skirt of sheet metal, the drum with sunk panels, the dome with round windows and its cap."""
    t.belt(m, SOFFIT, (.3, 1, 4.42), (.62, 1, 4.38), down=True)
    t.belt(m, SOFFIT, (.62, 1, 4.38), (.64, 1, 4.46))
    t.belt(m, ZINC, (.64, 1, 4.46), (-.02, 1, 4.8))
    for k, f in enumerate(t.walls()):
        wide = min(.24, f.length * .22)
        holes = [f.hole(wide, f.length - wide, 4.96, 5.3, WHITE, .05)] if m.full and k not in blind else []
        f.panel(m, WHITE, 0, f.length, 4.7, 5.5, holes)
        if m.full:
            f.moulding(m, TRIM, [(0, 4.7), (.03, 4.72), (.03, 4.88), (0, 4.89)], 0, f.length, (EDGE, EDGE))
            f.moulding(m, TRIM, [(0, 5.38), (.05, 5.42), (.1, 5.5), (0, 5.51)], 0, f.length, (EDGE, EDGE))
    t.belt(m, DOME, (0, 1, 5.5), (.27, 1, 5.49), down=True)
    t.belt(m, DOME, (.27, 1, 5.49), (.28, 1, 5.53))
    t.belt(m, DOME, (.28, 1, 5.53), (.02, .95, 5.72))
    if m.full:
        t.belt(m, PATINA, (.06, .95, 5.68), (.06, .95, 5.76))
        t.belt(m, PATINA, (.06, .95, 5.76), (-.02, .95, 5.78))
    line = [(s, 5.7 + (y - 5.7) * tall) for s, y in (DOME_LINE if m.full else DOME_LINE[::2] + DOME_LINE[-1:])]
    patina(m, t, green, line)
    cap = line[-1][1]
    t.belt(m, DOME, (0, .43, cap - .03), (.08, .41, cap - .03), down=True)
    t.belt(m, DOME, (.08, .41, cap - .03), (.08, .41, cap + .05))
    t.belt(m, DOME, (.08, .41, cap + .05), (0, .1, cap + .18))
    t.lid(m, DOME, 0, .1, cap + .18)
    for k, f in enumerate(t.walls()):
        if k in eyes:
            porthole(m, f, 5.7 + .81 * tall)


def porthole(m, f, y):
    """A round window of the dome: a short tube, a brown ring, a pale one, dark glass, a hood over it."""
    s, count = f.length / 2, 14 if m.full else 6
    disc = lambda r: oval(s, y, r, r, count)
    front, back = -.06, -.55
    if not m.full:
        f.shape(m, shade(DOME, .7), disc(.36), front, .4)
        f.shape(m, GLASS, disc(.22), front + .03)
        return
    outer, inner, rim, pale = disc(.33), disc(.235), disc(.245), disc(.205)
    for a in range(count):
        b = (a + 1) % count
        u, v = (outer[a][0] + outer[b][0]) / 2 - s, (outer[a][1] + outer[b][1]) / 2 - y
        side = (f.f.d[0] * u, v, f.f.d[1] * u)
        m.face(DOME, [f.p(*outer[a], back), f.p(*outer[b], back), f.p(*outer[b], front), f.p(*outer[a], front)], side)
        m.face(shade(DOME, .75), [f.p(*q, front) for q in (outer[a], outer[b], inner[b], inner[a])], f.f.out)
        m.face(GOLD, [f.p(*q, front + .006) for q in (rim[a], rim[b], pale[b], pale[a])], f.f.out)
    f.shape(m, GLASS, inner, front - .008)
    arch = [(s + r * math.cos(math.pi * k / 10), y + r * math.sin(math.pi * k / 10)) for r in (.36, .4)
            for k in range(11)]
    for k in range(10):
        f.shape(m, shade(DOME, .85), [arch[k], arch[11 + k], arch[12 + k], arch[k + 1]], front + .07, .7)
    for x in (-.38, .38):
        f.block(m, shade(DOME, .85), s + x - .02, s + x + .02, y - .16, y, back, front + .07)
