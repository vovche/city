"""The wing of the old seminary, Shevchenka 13a, and its fence along the street.

From photographs a-shev-13a/00 (2016) and 01 (2014): two storeys, pale pink with white and lilac dress, sheet roof with
small vents. The southern side has thirteen axes 2.95 m apart: round-headed windows above (the first two are blind niches),
low arches with keystones between drawn stone courses below, a shut white door on the first axis. The end at the street
has five axes, cream grey. Heights from a camera fitted to 00 over the map: storeys 5.5 and 4.6 m, eaves 10.5 m over
the plinth. The fence: seven red posts 3.4 m apart, stone caps
with low pyramids, a concrete foot, green bars with rings, two leaves of a gate on the seventh post (00).
guess: the post behind the gate, which no photograph shows; the northern and eastern sides repeat the southern one.
In the photograph the yard lies lower than the footway.
"""
import math

from boys_gymnasium_kit import GLASS, band, guard, quad, slopes, spans, tube
from sight_kit import Frame, bush, old_roofs, walls
from theological_seminary_parts import PL, STEPS, Light, Side, arch

WING_WAY = 339419424
Y0 = 97.3                                                # top of the plinth
UPV = Y0 - PL                                            # Side counts from PL
PINK, CREAM, WHITE = 'plaster_worn__ddb9a2', 'plaster_worn__d6cec4', 'plaster_worn__dcdce0'
JOINT, PLINTH, SASH = 'plaster_worn__b7a598', 'plaster_worn__827d74', 'wood_raw__6b2a28'
SHEET, PIPE = 'roof_tin__767b7c', 'metal_painted__85898c'
POST, CAP, FOOT, GREEN = 'plaster_worn__9a4a35', 'stone_plinth__8f8b82', 'plaster_worn__7f7a70', 'metal_painted__1f5a45'
SILL, HEAD, EAVE = 5.55, 8.28, 10.5
WINDOW = 1.17


class Low(Side):
    """A wall of the wing: heights from its own plinth."""

    def p(self, s, h, o=0.0):
        return super().p(s, h + UPV, o)

    def panel(self, m, mat, s0, s1, h0, h1, holes=(), o=0.0):
        for h in holes:
            h.y += UPV
        super().panel(m, mat, s0, s1, h0 + UPV, h1 + UPV, holes, o)


def paint(m, f, mat, s0, s1, h0, h1, o):
    quad(m, f, mat, s0, s1, h0, h1, o)


def sides():
    """The four walls, the street end first: west, south, east, north."""
    ring = walls(WING_WAY)
    start = min(range(4), key=lambda k: ring[k][0] + ring[(k + 1) % 4][0])
    ring = ring[start:] + ring[:start]
    return ring, [Low(a, b) for a, b in zip(ring, ring[1:] + ring[:1])]


def wing(m, grade):
    ring, lines = sides()
    for k, f in enumerate(lines):
        wall(m, grade, f, 'west south east north'.split()[k])
    dress(m, ring)
    roof(m, ring, lines[1])
    guard(m, ring, min(grade(*p) for p in ring) - 1, Y0 + EAVE)
    fence(m, grade, ring[1])
    for x, z, h in ((492.5, -948, 2.6), (497.5, -945.5, 3.4), (493, -940.5, 2.8), (499, -937.5, 3.6), (493.8, -933.5, 3.0),
                    (505, -946, 2.4), (512, -949, 2.2), (503.5, -940, 3.2)):
        bush(m, (x, z), h)


def wall(m, grade, f, name):
    h, pitch = f.length / 2, 2.95
    n = 13 if f.length > 30 else 5
    axes = [pitch * (k - (n - 1) / 2) for k in range(n)]
    colour, front = CREAM if name == 'west' else PINK, name in ('south', 'west')
    ground = max(grade(*f.at(s)) for s in (-h, -h / 2, 0, h / 2, h)) - Y0
    low = min(grade(*f.at(s)) for s in (-h, 0, h)) - Y0 - 1
    upper = [high_window(m, f, s, colour if name == 'south' and k < 2 else None) for k, s in enumerate(axes)]
    f.panel(m, colour, -h, h, 4.4, EAVE - .2, [w for w in upper if w])
    lower = [low_window(m, f, s, max(.12, ground + .3), name == 'south' and k == 0) for k, s in enumerate(axes)]
    f.panel(m, colour, -h, h, low, 4.4, [w for w in lower if w])
    f.slab(m, PLINTH, -h - .1, h + .1, low, -.04, .1, ends=())
    if name == 'south':                                  # the first metres stay unpainted (00)
        for h0, h1 in ((.1, 4.05), (4.4, 5.4), (5.6, 9.05), (9.3, 9.84)):
            paint(m, f, CREAM, -h, -h + 1.62, h0, h1, .018)
    if m.full:
        courses(m, f, axes)
        for s in axes:
            paint(m, f, WHITE, s - .48, s + .48, 4.75, 5.1, .03)
        for a, b in zip(axes, axes[1:]) if front else ():
            paint(m, f, WHITE, (a + b) / 2 - .06, (a + b) / 2 + .06, 6.0, 7.6, .025)


def high_window(m, f, s, blind):
    """A round-headed window or niche in a lilac white frame."""
    r, y = WINDOW / 2, SILL + .02
    spring = HEAD - r
    if not m.full:
        paint(m, f, WHITE, s - r - .22, s + r + .22, y, HEAD - .1, .03)
        m.face(blind or GLASS, [f.p(a, h, .08) for a, h in ((s - r, y), (s + r, y), (s + r, spring),
                                                          (s + r * .7, spring + r * .7), (s, HEAD),
                                                          (s - r * .7, spring + r * .7), (s - r, spring))], f.out)
        return None
    line = lambda q: [(s - q, y), *arch(s, spring, q, STEPS), (s + q, y)]
    f.ribbon(m, WHITE, line(r), line(r + .1), .11, 0, 'both')
    f.ribbon(m, WHITE, line(r + .1), line(r + .23), .06)
    f.slab(m, 'roof_tin__9a5442', s - r - .13, s + r + .13, y - .04, y + .02, .2)
    if not blind:
        bars(m, f, s, y, r, spring, HEAD)
    return Light(s, y, WINDOW, HEAD - y, r, back=blind or GLASS, deep=.3 if blind else .24)


def bars(m, f, s, y, r, spring, top):
    o = -.18
    for a in (-r + .035, 0, r - .035):
        paint(m, f, SASH, s + a - .035, s + a + .035, y, top - .03 if not a else spring, o)
    paint(m, f, SASH, s - r, s + r, y, y + .07, o + .01)
    paint(m, f, SASH, s - r, s + r, spring - .1, spring, o + .01)
    paint(m, f, SASH, s - r, s + r, (y + spring) / 2 - .05, (y + spring) / 2 - .01, o + .01)


def low_window(m, f, s, sill, door):
    """Ground floor: a low arch in a white frame with a keystone; the door is shut and white."""
    r, top, rise = WINDOW / 2, 2.38, .2
    if not m.full:
        paint(m, f, WHITE, s - r - .2, s + r + .2, sill, top + .2, .03)
        paint(m, f, WHITE if door else GLASS, s - r, s + r, sill, top, .08)
        return None
    head = [(s - r * math.cos(math.pi * k / STEPS), top - rise + rise * math.sin(math.pi * k / STEPS)) for k in range(STEPS + 1)]
    outer = [(s + (a - s) * (r + .2) / r, h + .2) for a, h in head]
    f.ribbon(m, WHITE, [(s - r, sill), *head, (s + r, sill)], [(s - r - .2, sill), *outer, (s + r + .2, sill)], .06, 0, 'both')
    f.ribbon(m, WHITE, [(s - .13, top + .16), (s - .2, 3.5)], [(s + .13, top + .16), (s + .2, 3.5)], .1, 0, 'both')
    m.face(WHITE, [f.p(s - .2, 3.5, 0), f.p(s + .2, 3.5, 0), f.p(s + .2, 3.5, .1), f.p(s - .2, 3.5, .1)], (0, 1, 0))
    if door:
        for k in (-1, 1):
            paint(m, f, 'plaster_worn__c4c4c4', s + k * .3 - .2, s + k * .3 + .2, sill + .2, 1.9, -.2)
    else:
        bars(m, f, s, sill, r, top - .45, top)
    return Light(s, sill, WINDOW, top - sill, rise, back=WHITE if door else GLASS, deep=.24)


def courses(m, f, axes):
    """Drawn stone courses; the upper ones turn towards the keystones."""
    h = f.length / 2
    for y in (.1, .52, .94, 1.36, 1.78):
        for a, b in spans(-h, h, [(s - .8, s + .8) for s in axes]):
            paint(m, f, JOINT, a, b, y - .015, y + .015, .032)
    for a, b in spans(-h, h, [(s - 1.0, s + 1.0) for s in axes]):
        for y in (2.2, 2.75):
            paint(m, f, JOINT, a, b, y - .015, y + .015, .032)
    paint(m, f, JOINT, -h, h, 3.55, 3.58, .032)
    for s in axes:
        for k in (-1, 1):
            for (a, y), (b, z) in (((1.0, 2.75), (.62, 2.5)), ((.68, 3.55), (.42, 2.62))):
                u, v = (a - b) / math.hypot(a - b, y - z) * .015, (y - z) / math.hypot(a - b, y - z) * .015
                m.face(JOINT, [f.p(s + k * p, q, .032) for p, q in ((a - v, y + u), (a + v, y - u), (b + v, z - u),
                                                                   (b - v, z + u))], f.out)


def dress(m, ring):
    """Ledge, belt, line of the sills, string course, dentils and cornice round the house."""
    rows = ([(0, -.05), (.14, -.05), (.14, .07), (0, .1)], [(0, 4.05), (.1, 4.07), (.1, 4.18), (.2, 4.28), (.2, 4.36), (0, 4.42)],
            [(0, 5.4), (.1, 5.4), (.1, 5.5), (0, 5.52)],
            [(0, 9.08), (.08, 9.08), (.08, 9.16), (.12, 9.18), (.12, 9.26), (0, 9.28)],
            [(0, 9.84), (.06, 9.84), (.06, 10.04), (.3, 10.06), (.34, 10.2), (.5, 10.3), (.56, 10.46), (.56, EAVE)])
    for row in rows:
        row = row if m.full else [row[0], (row[-2][0], row[-1][1])]
        band(m, WHITE, ring, [(o, Y0 + h) for o, h in row])
    band(m, PIPE, ring, [(.56, Y0 + EAVE - .01), (.66, Y0 + EAVE), (.66, Y0 + EAVE + .08)])
    for a, b in zip(ring, ring[1:] + ring[:1]) if m.full else ():
        f = Low(a, b)
        n = round(f.length / .44)
        for k in range(n):
            s = (k + .5) * f.length / n - f.length / 2
            f.slab(m, WHITE, s - .1, s + .1, 9.88, 10.05, .2)


def roof(m, ring, south):
    over, pitch = .66, .3
    y = Y0 + EAVE + .08 + over * pitch
    slopes(m, SHEET, old_roofs.Roof(ring, [(0, 0), (30, 30 * pitch)], over), y)
    if not m.full:
        return
    for s, o in ((-9.5, -2.6), (-1.5, -2.6), (11.5, -3.4)):
        top = EAVE + .3 - o * pitch
        south.block(m, PIPE, s - .2, s + .2, Y0 + top - .5, Y0 + top + .5, o - .2, o + .2)
        for a in range(4):
            c = [(s + p * .3, o + q * .3) for p, q in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
            (s0, o0), (s1, o1) = c[a], c[(a + 1) % 4]
            tip, mid = south.at(s, o), south.at((s0 + s1) / 2, (o0 + o1) / 2)
            m.face(SHEET, [south.p(s0, top + .5, o0), south.p(s1, top + .5, o1), south.p(s, top + .78, o)],
                   (mid[0] - tip[0], .3, mid[1] - tip[1]))
        m.lid(SHEET, [south.at(*q) for q in c], Y0 + top + .5, (0, -1, 0))
    h = south.length / 2
    for s in (-h + .25, -h + 9.9, -h + 18.8, -h + 30.6, h - .25):
        tube(m, PIPE, [south.p(s, -1.2, .28), south.p(s, 9.3, .28), south.p(s, 10.35, .64), south.p(s, 10.52, .64)])


def fence(m, grade, corner):
    """From the corner of the wing southwards, along the mapped footway five metres to the west of it."""
    a = (corner[0] - .12, corner[1] + .55)
    count, step = 7, 3.4
    f = Frame(a, (a[0] + .0366 * step * count, a[1] + step * count))
    h = f.length / 2
    tops = []
    for k in range(count):
        s = -h + step * k
        ground = [grade(*f.at(s + step * q / 3)) for q in range(4)]
        tops.append((min(ground), max(ground) + .4))
    for k in range(count + 1):
        s, (low, y) = -h + step * k, tops[min(k, count - 1)]
        y = max(y, tops[max(k - 1, 0)][1])
        post(m, f, s, low, y)
    for k, (low, y) in enumerate(tops):
        s0, s1 = -h + step * k + .26, -h + step * (k + 1) - .26
        if k < count - 1:
            f.block(m, FOOT, s0, s1, low - .8, y, -.25, .25)
            grille(m, f, s0, s1, y + .1)
        else:                                            # two leaves of the gate, shut
            middle = (s0 + s1) / 2
            grille(m, f, s0 + .06, middle - .03, y - .3, 2.0)
            grille(m, f, middle + .03, s1 - .06, y - .3, 2.0)
        m.solid(f.at(s0), f.at(s1), .15, low - .3, y + 1.9)


def post(m, f, s, low, y):
    f.block(m, FOOT, s - .31, s + .31, low - .8, y, -.31, .31)
    f.block(m, POST, s - .26, s + .26, y, y + 1.75, -.26, .26)
    f.block(m, CAP, s - .31, s + .31, y + 1.75, y + 1.83, -.31, .31)
    f.block(m, CAP, s - .37, s + .37, y + 1.83, y + 1.94, -.37, .37)
    low_ring, top_ring = ([(s + a * r, b * r) for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1))] for r in (.33, .1))
    for k in range(4):
        (a, o), (b, q), (c, v), (e, w) = low_ring[k], low_ring[k - 3], top_ring[k - 3], top_ring[k]
        side, out = (a + b) / 2 - s, (o + q) / 2
        m.face(CAP, [f.p(a, y + 1.94, o), f.p(b, y + 1.94, q), f.p(c, y + 2.13, v), f.p(e, y + 2.13, w)],
               (f.d[0] * side + f.n[0] * out, .3, f.d[1] * side + f.n[1] * out))
    m.face(CAP, [f.p(a, y + 2.13, o) for a, o in top_ring], (0, 1, 0))
    m.solid(f.at(s - .26), f.at(s + .26), .26, low - .3, y + 2)
    if m.full:
        f.block(m, POST, s - .275, s + .275, y + 1.05, y + 1.09, -.275, .275)


def grille(m, f, s0, s1, y, high=1.72):
    """Pointed bars between two rails, half rings under their points."""
    for h in (0, high - .42) if m.full else (high - .42,):
        m.beam(GREEN, f.p(s0, y + h, 0), f.p(s1, y + h, 0), .05)
    n = round((s1 - s0) / (.15 if m.full else .5))
    for k in range(n + 1):
        s = s0 + (s1 - s0) * k / n
        bar(m, f, s, y, y + high, .013 if m.full else .02)
        if k == n or not m.full:
            continue
        step = (s1 - s0) / n
        ring = lambda r: [(s + step / 2 + r * math.cos(t), y + high - .2 + 1.6 * r * math.sin(t)) for t in
                          (-math.pi * q / 4 for q in range(5))]
        for out, line in ((1, ring(step / 2 - .005)), (-1, ring(step / 2 - .005))):
            for p, q in zip(line, line[1:]):
                m.face(GREEN, [f.p(*p, out * .002), f.p(*q, out * .002), f.p(q[0], q[1] + .025, out * .002),
                               f.p(p[0], p[1] + .025, out * .002)], tuple(out * v for v in f.out))


def bar(m, f, s, y0, y1, half):
    """A square bar with a point."""
    ring = [(s - half, half), (s + half, half), (s + half, -half), (s - half, -half)]
    for (a, o), (b, q) in zip(ring, ring[1:] + ring[:1]):
        mid = ((a + b) / 2 - s, (o + q) / 2)
        out = (f.d[0] * mid[0] + f.n[0] * mid[1], 0, f.d[1] * mid[0] + f.n[1] * mid[1])
        m.face(GREEN, [f.p(a, y0, o), f.p(b, y0, q), f.p(b, y1 - .12, q), f.p(a, y1 - .12, o)], out)
        m.face(GREEN, [f.p(a, y1 - .12, o), f.p(b, y1 - .12, q), f.p(s, y1, 0)], out)
