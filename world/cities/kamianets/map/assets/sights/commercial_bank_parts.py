"""Parts of the former commercial bank: colours, white courses, the frieze, pilasters, round mouldings.

The bank is built in its own metres and moved to the map at the end (`place`): x runs along the street front from the
north end, z out to the street from the wall of the middle part, y up from the floor behind the door.
"""
import math

from boys_gymnasium_kit import quad, spans
from sight_kit import UP, Frame

ORANGE, WHITE, YELLOW = 'plaster_worn__e8b581', 'plaster_worn__e9e3d8', 'plaster_worn__e2cf9f'
RED, CREAM, PINK = 'plaster_worn__9a523b', 'plaster_worn__dccdb0', 'plaster_worn__e3c1a4'
GLASS, FRAME, IRON = 'glass__38434a', 'wood_planks__6a3b26', 'metal_painted__1f2022'
DARK = 'wood_planks__3a2620'                         # the frames upstairs on the lane side
TIN, EDGE, PIPE = 'roof_tin__8f9499', 'metal_painted__54504c', 'metal_painted__8d9092'
BRICK, STEP = 'brick_red__85604f', 'stone_plinth__8d897d'
COURSES = (1.03, 1.45, 1.87, 2.28, 2.7, 3.12)          # middles of the white courses of the ground floor


class Side(Frame):
    """A wall line whose `s` is counted from its left end."""

    def __init__(self, a, b):
        super().__init__(a, b)
        self.c = a

    def panel(self, m, mat, s0, s1, y0, y1, holes=(), o=0.0, edge=WHITE):
        """A piece of the wall; the places of its holes are counted from the left end too."""
        for h in holes:
            h.s -= (s0 + s1) / 2
        m.panel(mat, self.at(s0, o), self.at(s1, o), y0, y1, holes, u0=(s0 + s1) / 2, edge=edge)


def slab(m, f, mat, s0, s1, y0, y1, o, back=0.0):
    """A raised strip on a wall, open behind; from afar its face alone."""
    quad(m, f, mat, s0, s1, y0, y1, o)
    if m.full:
        m.face(mat, [f.p(s0, y1, back), f.p(s1, y1, back), f.p(s1, y1, o), f.p(s0, y1, o)], UP)
        m.face(mat, [f.p(s0, y0, back), f.p(s1, y0, back), f.p(s1, y0, o), f.p(s0, y0, o)], (0, -1, 0))
        for s, k in ((s0, -1), (s1, 1)):
            m.face(mat, [f.p(s, y0, back), f.p(s, y0, o), f.p(s, y1, o), f.p(s, y1, back)], (f.d[0] * k, 0, f.d[1] * k))


def courses(m, f, s0, s1, rows, taken=(), o=.04, half=.1):
    """White courses between the openings [(from, to), ...]."""
    for y in rows:
        for a, b in spans(s0, s1, taken):
            slab(m, f, WHITE, a, b, y - half, y + half, o)


def hoods(m, f, s0, s1, taken, y=COURSES[-1], o=.04):
    """The top white course: it bends down to the shoulders of the narrow windows and makes an angular hood between two."""
    for a, b in spans(s0, s1, taken):
        run = min(.24, (b - a) * .3)
        line = [(a, y), (b, y)]
        if m.full:
            line = [(a - .06, y - .26), (a + run, y)] if a > s0 else line[:1]
            line += [(b - run, y), (b + .06, y - .26)] if b < s1 else [(b, y)]
        for (u, h), (v, k) in zip(line, line[1:]):
            f.shape(m, WHITE, [(u, h - .1), (v, k - .1), (v, k + .1), (u, h + .1)], o, o if m.full else 0)


def frieze_panel(m, f, s0, s1, y0=8.7, y1=8.96):
    """Stucco garland between two consoles."""
    if s1 - s0 < .3 or not m.full:
        return
    slab(m, f, WHITE, s0, s1, y0, y1, .03)
    garland(m, f, s0, s1, y0, y1)


def garland(m, f, s0, s1, y0=8.7, y1=8.96):
    """The leaves of a stucco panel."""
    count, mid = max(2, round((s1 - s0) / .27)), (y0 + y1) / 2
    for k in range(count):
        s, tilt = s0 + (s1 - s0) * (k + .5) / count, .05 * (-1) ** k
        f.shape(m, CREAM, [(s - .12, mid - tilt), (s - .04, mid - .08), (s + .08, mid - .07), (s + .12, mid + tilt),
                           (s + .03, mid + .08), (s - .07, mid + .07)], .055, .03)


def dentils(m, f, s0, s1, y=9.0, step=.23):
    """The row of white teeth under the cornice."""
    count = max(1, round((s1 - s0) / step))
    for k in range(count) if m.full else ():
        s = s0 + (s1 - s0) * (k + .5) / count
        quad(m, f, WHITE, s - .06, s + .06, y, y + .2, .09)
        m.face(WHITE, [f.p(s - .06, y, 0), f.p(s + .06, y, 0), f.p(s + .06, y, .09), f.p(s - .06, y, .09)], (0, -1, 0))
        for k2 in (-1, 1):
            m.face(WHITE, [f.p(s + k2 * .06, h, o) for h, o in ((y, 0), (y, .09), (y + .2, .09), (y + .2, 0))],
                   (f.d[0] * k2, 0, f.d[1] * k2))


def console(m, f, s, y0=8.64, y1=9.46, out=.42, wide=.3):
    """A scrolled bracket with a leaf down its face."""
    if not m.full:
        return
    rows = [(0, y0), (.13, y0 + .03), (.2, y0 + .18), (.17, y0 + .32), (.27, y0 + .47), (out * .85, y0 + .62), (out, y1), (0, y1)]
    for (o0, h0), (o1, h1) in zip(rows, rows[1:-1]):
        a, b = s - wide / 2, s + wide / 2
        m.face(WHITE, [f.p(a, h0, o0), f.p(b, h0, o0), f.p(b, h1, o1), f.p(a, h1, o1)],
               (f.n[0] * (h1 - h0), o0 - o1, f.n[1] * (h1 - h0)))
        if o0:
            m.face(CREAM, [f.p(s, h0 - .01, o0 + .035), f.p(s + wide * .28, (h0 + h1) / 2, (o0 + o1) / 2 + .03),
                           f.p(s, h1 - .01, o1 + .035), f.p(s - wide * .28, (h0 + h1) / 2, (o0 + o1) / 2 + .03)],
                   (f.n[0] * (h1 - h0), o0 - o1, f.n[1] * (h1 - h0)))
    side = Frame(f.at(s, 0), f.at(s, 1))
    for k in (-1, 1):
        for a, b in zip(rows[1:-1], rows[2:-1]):          # slices back to the wall
            m.face(WHITE, [f.p(s + k * wide / 2, a[1], 0), f.p(s + k * wide / 2, a[1], a[0]),
                           f.p(s + k * wide / 2, b[1], b[0]), f.p(s + k * wide / 2, b[1], 0)], tuple(-k * q for q in side.out))


def frieze(m, f, s0, s1, places):
    """Consoles at `places`, garlands and teeth between them."""
    if not m.full:                                       # from afar the pale stucco alone
        quad(m, f, WHITE, s0, s1, 8.7, 9.12, .04)
        return
    for s in places:
        console(m, f, s)
    for a, b in spans(s0, s1, [(s - .17, s + .17) for s in places]):
        frieze_panel(m, f, a + .06, b - .06)
        dentils(m, f, a, b)


def pilaster(m, f, s, wide, o=.1, inset=ORANGE, bare=False):
    """A white pilaster of the upper floor with its pedestal and red composite capital."""
    slab(m, f, WHITE, s - wide / 2 - .05, s + wide / 2 + .05, 3.82, 4.5, o + .04)
    slab(m, f, WHITE, s - wide / 2, s + wide / 2, 4.5, 7.8, o)
    if m.full:
        quad(m, f, inset, s - wide / 2 + .09, s + wide / 2 - .09, 3.95, 4.36, o + .06)
    if bare and m.full:                                  # the capital has fallen off (08)
        slab(m, f, BRICK, s - wide / 2, s + wide / 2, 7.8, 8.12, o - .03)
        return
    slab(m, f, RED, s - wide / 2 - .02, s + wide / 2 + .02, 7.8, 8.02, o + .05)
    slab(m, f, RED, s - wide / 2 - .1, s + wide / 2 + .1, 8.02, 8.24, o + .11)
    if m.full:
        for k in (-1, 0, 1):
            slab(m, f, RED, s + k * wide * .36 - .05, s + k * wide * .36 + .05, 7.86, 8.12, o + .16, o + .05)


def turned(m, mat, c, rows, sides=36, smooth=False, to=None):
    """Mouldings and domes round an axis: rows of (radius, height); flat shading up and down unless `smooth`."""
    sides = sides if m.full else 12
    tilt = []
    for (r0, y0), (r1, y1) in zip(rows, rows[1:]):
        n = math.hypot(r0 - r1, y1 - y0) or 1
        tilt.append(((y1 - y0) / n, (r0 - r1) / n))
    for i, ((r0, y0), (r1, y1)) in enumerate(zip(rows, rows[1:])):
        low = high = tilt[i]
        if smooth:
            low, high = ([(a + b) / 2 for a, b in zip(tilt[i], tilt[j])] for j in (max(i - 1, 0), min(i + 1, len(tilt) - 1)))
        for k in range(sides):
            a0, a1 = 2 * math.pi * k / sides, 2 * math.pi * (k + 1) / sides
            at = lambda r, y, a: (c[0] + r * math.sin(a), y, c[1] + r * math.cos(a))
            face = lambda t, a: (t[0] * math.sin(a), t[1], t[0] * math.cos(a))
            pts = [at(r0, y0, a0), at(r0, y0, a1), at(r1, y1, a1), at(r1, y1, a0)]
            long = r0 or r1
            uvs = [(a0 * long, -y0), (a1 * long, -y0), (a1 * long, -y1 - abs(r0 - r1)), (a0 * long, -y1 - abs(r0 - r1))]
            normals = [face(low, a0), face(low, a1), face(high, a1), face(high, a0)] if m.full else None
            m.face(mat, pts, face(tilt[i], (a0 + a1) / 2), uvs, normals)


def place(m, own, f, floor):
    """Moves the finished house from its own metres to the map."""
    turn = lambda x, z: (f.d[0] * x + f.n[0] * z, f.d[1] * x + f.n[1] * z)
    def move(x, z):
        u, v = turn(x, z)
        return f.a[0] + u, f.a[1] + v
    for mat, rows in own.groups.items():
        out = m.groups.setdefault(mat, [])
        for tri in rows:
            out.append(tuple(((move(p[0], p[2])[0], p[1] + floor, move(p[0], p[2])[1]),
                              (turn(n[0], n[2])[0], n[1], turn(n[0], n[2])[1]), uv) for p, n, uv in tri))
    for row in own.solids:
        m.solids.append([round(v, 2) for k in range(0, 8, 2) for v in move(row[k], row[k + 1])]
                        + [round(v + floor, 2) for v in row[8:]])
    for half, *row in own.decks:
        m.decks.append([half] + [round(v, 2) for k in range(0, len(row), 3)
                                 for v in (*move(row[k], row[k + 1]), row[k + 2] + floor)])
    m.bushes += [[round(v, 2) for v in move(x, z)] + [h] for x, z, h in own.bushes]
