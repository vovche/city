"""Shared stonework of the cathedral: walls, mouldings, ashlar, capitals and smooth bodies."""
from math import cos, dist, hypot, pi, sin

from castle_kit import cross, unit
import town_kit
from town_kit import DOWN, UP

YELLOW, CREAM, WHITE = 'plaster_worn__d6bf85', 'plaster_worn__e2d5b2', 'plaster_worn__e8e5dc'
STONE, STONE_PALE, STONE_DARK = 'plaster_smooth__a89c88', 'plaster_smooth__b8ad99', 'plaster_smooth__8b8172'
FIGURE = 'plaster_smooth__8d8474'
GRES, GRES_PALE, GRES_DARK = 'plaster_smooth__b3a294', 'plaster_smooth__c0b2a3', 'plaster_smooth__9c8b7e'
RUBBLE = 'stone_rubble__a59c88'
ROOF, RED, DOME = 'roof_seam__43484b', 'roof_seam__8c3c31', 'roof_seam__4d5653'
STONES = ('plaster_smooth__a89c88', 'plaster_smooth__afa38f', 'plaster_smooth__9f937f')


class Frame(town_kit.Frame):
    """The wall line of the Old Town without the faces that stay hidden inside a wall."""

    def block(self, m, mat, s0, s1, y0, y1, o0, o1):
        if not (-.11 <= o0 <= 0 and o1 > -o0 * 1.3):
            super().block(m, mat, s0, s1, y0, y1, o0, o1)
            return
        a, b, c, d = self.at(s0, o0), self.at(s0, o1), self.at(s1, o1), self.at(s1, o0)
        for p, q in ((a, b), (b, c), (c, d)):
            m.panel(mat, p, q, y0, y1)
        m.lid(mat, (a, b, c, d), y1)
        if m.full:
            m.lid(mat, (a, b, c, d), y0, DOWN)


def curve(n, r, a0=0.0, a1=2 * pi, s=0.0, y=0.0):
    """Points of an arc in a wall, both ends included."""
    return [(s + r * cos(a0 + (a1 - a0) * k / n), y + r * sin(a0 + (a1 - a0) * k / n)) for k in range(n + 1)]


def disc(m, f, mat, s, y, r, o, deep=0.0, sides=12):
    """A round plate on a wall; `deep` is the height of its rim. Small ones are left out far away."""
    if not m.full and r < .4:
        return
    line = curve(sides if m.full else 6, r, s=s, y=y)[:-1]
    m.face(mat, [f.p(*p, o) for p in line], f.out)
    for k, (a, b) in enumerate(zip(line, line[1:] + line[:1])):
        if deep and m.full:
            t = 2 * pi * (k + .5) / sides
            m.face(mat, [f.p(*a, o), f.p(*b, o), f.p(*b, o - deep), f.p(*a, o - deep)],
                   (f.d[0] * cos(t), sin(t), f.d[1] * cos(t)))


def rib(m, mat, f, a, b, o, width, deep=None):
    """A raised strip between two (s, y) points of a wall, open at its back and at its ends."""
    deep = deep or width
    size = hypot(b[0] - a[0], b[1] - a[1])
    u, v = (a[1] - b[1]) / size * width / 2, (b[0] - a[0]) / size * width / 2
    top, back = o + deep / 2, o - deep / 2
    m.face(mat, [f.p(p[0] + k * u, p[1] + k * v, top) for p, k in ((a, 1), (b, 1), (b, -1), (a, -1))], f.out)
    for k in (-1, 1):
        m.face(mat, [f.p(p[0] + k * u, p[1] + k * v, q) for p, q in ((a, top), (b, top), (b, back), (a, back))],
               (f.d[0] * u * k, v * k, f.d[1] * u * k))


def moulding(m, mat, points, y, profile, closed=False):
    """A cornice along (x, z) points seen left to right from outside; profile: [(out, up), ...] from below.

    The profile starts and ends inside the wall, corners are mitred and open ends capped."""
    if not m.full:
        far = max(o for o, _ in profile)
        profile = [profile[0], (far, profile[-1][1]), profile[-1]]
    count = len(points)
    pairs = list(zip(points, points[1:] + points[:1]))[:count if closed else count - 1]
    normals = [(-(b[1] - a[1]) / hypot(b[0] - a[0], b[1] - a[1]), (b[0] - a[0]) / hypot(b[0] - a[0], b[1] - a[1]))
               for a, b in pairs]
    mitres = []
    for i in range(count):
        p = normals[i - 1] if i or closed else normals[0]
        q = normals[i] if i < len(normals) else normals[-1]
        k = 1 + p[0] * q[0] + p[1] * q[1]
        mitres.append(((p[0] + q[0]) / k, (p[1] + q[1]) / k))
    at = lambda i, o, h: (points[i][0] + mitres[i][0] * o, y + h, points[i][1] + mitres[i][1] * o)
    for i, n in enumerate(normals):
        j = (i + 1) % count
        for (o0, h0), (o1, h1) in zip(profile, profile[1:]):
            m.face(mat, [at(i, o0, h0), at(j, o0, h0), at(j, o1, h1), at(i, o1, h1)],
                   (n[0] * (h1 - h0), o0 - o1, n[1] * (h1 - h0)))
    if not closed:
        for i, sign, n in ((0, -1, normals[0]), (count - 1, 1, normals[-1])):
            back = profile[0][0]
            for (o0, h0), (o1, h1) in zip(profile, profile[1:]):
                m.face(mat, [at(i, back, h0), at(i, o0, h0), at(i, o1, h1), at(i, back, h1)], (n[1] * sign, 0, -n[0] * sign))


def ledge(out, height, steps=3, back=-0.08):
    """Profile of a classical cornice: small members below, a drip and a cyma above."""
    rows = [(back, 0.0), (out * .16, 0.0), (out * .2, height * .16), (out * .42, height * .3), (out * .46, height * .42)]
    if steps > 2:
        rows += [(out * .84, height * .5), (out * .86, height * .72), (out, height * .92)]
    else:
        rows += [(out, height * .8)]
    return rows + [(out, height), (back, height + out * .12)]


def foot(out, height):
    """Profile of a base: a plain plinth and a rounded shoulder."""
    return [(-.06, 0.0), (out, 0.0), (out, height * .5), (out * .72, height * .62), (out * .78, height * .76), (-.06, height)]


def ashlar(m, f, s0, s1, y0, y1, o, tones=STONES, course=0.46, block=0.95, seed=0):
    """Dressed blocks of slightly different tone laid in bond on one plane."""
    if not m.full:
        f.wall(m, tones[0], s0, s1, y0, y1, o)
        return
    rows = max(1, round((y1 - y0) / course))
    count = max(1, round((s1 - s0) / block))
    for j in range(rows):
        shift = j % 2 / 2
        marks = [s0] + [s0 + (s1 - s0) * (k + shift) / count for k in range(0 if shift else 1, count)] + [s1]
        for k, (a, b) in enumerate(zip(marks, marks[1:])):
            tone = tones[(k * 7 + j * 5 + k * j + seed) % len(tones)]
            f.wall(m, tone, a, b, y0 + (y1 - y0) * j / rows, y0 + (y1 - y0) * (j + 1) / rows, o)


def capital(m, f, s, y, w, h, o, mat=STONE_DARK, rich=True):
    """Composite capital: abacus with a shell, two scrolls and hanging flowers. `y` is its lower edge."""
    if not m.full:
        f.block(m, mat, s - w, s + w, y + h * .4, y + h, -.05, o)
        return
    f.block(m, mat, s - w * .72, s + w * .72, y, y + h * .84, -.05, o * .62)
    f.block(m, mat, s - w * 1.12, s + w * 1.12, y + h * .86, y + h, -.05, o)
    f.block(m, mat, s - w * .86, s + w * .86, y - .03, y + h * .07, -.05, o * .75)
    ball(m, mat, f.p(s, y + h * .93, o * .95), h * .13, 6)
    r = h * .2
    for sign in (-1, 1):
        t = s + sign * w * .92
        disc(m, f, mat, t, y + h * .66, r, o * .98, o * .5, 8)
        if not rich:
            continue
        disc(m, f, STONE_PALE, t, y + h * .66, r * .62, o * .98 + .025, 0, 7)
        disc(m, f, mat, t, y + h * .66, r * .34, o * .98 + .05, .05, 6)
        for k in range(3):
            ball(m, mat, f.p(s + sign * w * (.66 - .13 * k), y + h * (.4 - .13 * k), o * .66), h * (.1 - .015 * k), 5)
    ball(m, mat, f.p(s, y + h * .55, o * .62), h * .11, 5)


def ball(m, mat, p, r, sides=8):
    """A small bead: two belts of faces between two points."""
    rows = [[(p[0] + q * cos(2 * pi * k / sides), p[1] + h, p[2] + q * sin(2 * pi * k / sides)) for k in range(sides)]
            for q, h in ((r * .87, -r * .5), (r * .87, r * .5))]
    for k in range(sides):
        a, b, c, d = rows[0][k - 1], rows[0][k], rows[1][k], rows[1][k - 1]
        out = tuple((a[i] + b[i]) / 2 - p[i] for i in range(3))
        m.face(mat, [a, b, c, d], (out[0], 0, out[2]))
        m.face(mat, [a, b, (p[0], p[1] - r, p[2])], (out[0], -r, out[2]))
        m.face(mat, [d, c, (p[0], p[1] + r, p[2])], (out[0], r, out[2]))


def skin(m, mat, rows, ends=(True, True)):
    """Smooth surface through rings of points listed from one end to the other."""
    n = len(rows[0])
    middle = [tuple(sum(p[k] for p in row) / n for k in range(3)) for row in rows]
    sub = lambda a, b: tuple(p - q for p, q in zip(a, b))
    normals = []
    for i, row in enumerate(rows):
        up, down = rows[min(i + 1, len(rows) - 1)], rows[max(i - 1, 0)]
        line = []
        for k, p in enumerate(row):
            v = cross(sub(row[(k + 1) % n], row[k - 1]), sub(up[k], down[k]))
            line.append(unit(v if sum(a * b for a, b in zip(v, sub(p, middle[i]))) > 0 else tuple(-a for a in v)))
        normals.append(line)
    wide = dist(rows[len(rows) // 2][0], rows[len(rows) // 2][1])
    for i in range(len(rows) - 1):
        for k in range(n):
            j = (k + 1) % n
            where = ((i, k), (i, j), (i + 1, j), (i + 1, k))
            lit = [normals[a][b] for a, b in where]
            lay = [(a[1] * wide, -rows[a[0]][0][1] - .3 * a[0]) for a in ((i, k), (i, k + 1), (i + 1, k + 1), (i + 1, k))]
            m.face(mat, [rows[a][b] for a, b in where], tuple(sum(v[c] for v in lit) for c in range(3)), lay, lit)
    for wanted, i, near in ((ends[0], 0, 1), (ends[1], -1, -2)):
        if wanted:
            for k in range(n):
                m.face(mat, [middle[i], rows[i][k - 1], rows[i][k]], sub(middle[i], middle[near]))


def globe(m, mat, p, r, sides=10):
    """A smooth ball."""
    rows = [(r * sin(pi * i / 6), p[1] - r * cos(pi * i / 6)) for i in (.5, 1.5, 2.5, 3.5, 4.5, 5.5)]
    skin(m, mat, [[(p[0] + a * cos(2 * pi * k / sides), h, p[2] + a * sin(2 * pi * k / sides)) for k in range(sides)] for a,
                  h in rows])


def tube(m, mat, line, sides=7):
    """A limb through [(point, radius), ...]."""
    rows = []
    for i, (p, r) in enumerate(line):
        a, b = line[max(i - 1, 0)][0], line[min(i + 1, len(line) - 1)][0]
        d = unit(tuple(q - w for w, q in zip(a, b)))
        side = unit(cross(d, (0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0)))
        up = cross(side, d)
        turns = [2 * pi * t / sides for t in range(sides)]
        rows.append([tuple(p[k] + r * (side[k] * cos(t) + up[k] * sin(t)) for k in range(3)) for t in turns])
    skin(m, mat, rows)


def noise(*k):
    """A repeatable number between 0 and 1."""
    return abs(sin(sum(v * w for v, w in zip(k, (12.99, 78.23, 37.7)))) * 43758.5453) % 1


def slab(m, mat, points, y0, y1):
    """A flat plate over any (x, z) outline seen left to right from outside."""
    for a, b in zip(points, points[1:] + points[:1]):
        m.panel(mat, a, b, y0, y1)
    m.lid(mat, points, y1, UP)
    m.lid(mat, points, y0, DOWN)
