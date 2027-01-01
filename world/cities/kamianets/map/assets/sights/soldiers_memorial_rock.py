"""The hill of the common grave: boulders under one coat of grey paint, as photograph c12-hrush-74/02 shows it.

One closed skin from the ground to the black plate. Each boulder is a cell of its own: it stands out by its own measure,
leans, juts over the joint below it and has a few broken facets; the joints lie in shadow. Steep on the right, broad on
the left; near the plate the paint runs smooth. guess: the two sides that no photograph shows are like the others.
"""
import math

from castle_kit import unit
from sight_kit import UP
from swan_lake_parts import noise

ROCKS = tuple(f'limestone_rock__{c}' for c in ('9b9ba3', '8f8f98', 'a6a6ad'))
JOINT = 'limestone_rock__7c7d86'
LOW, HIGH = ((-1.66, 1.1), (-1.0, 1.3)), ((-1.02, .85), (-.8, .82))     # (a0, a1), (b0, b1) at the foot and the top
TOP, PLATE = 1.2, (.57, .5)
WIDE, TALL = .42, .2                                        # a common boulder


def outline(t, k):
    """The heap k of the way up (0 the ground, 1 the top) at the turn t: a rounded oblong, broad on the left."""
    lo, hi = (((p[0] + (q[0] - p[0]) * k ** 1.5), p[1] + (q[1] - p[1]) * k ** 1.9) for p, q in zip(LOW, HIGH))
    c, s = math.cos(t), math.sin(t)
    r = (abs(c) ** 3.2 + abs(s) ** 3.2) ** (-1 / 3.2)
    return (lo[0] + lo[1]) / 2 + r * c * (lo[1] - lo[0]) / 2, (hi[0] + hi[1]) / 2 + r * s * (hi[1] - hi[0]) / 2


def around(count):
    """Turns that cut the foot of the heap into equal lengths, and that length all round."""
    fine = [math.tau * k / 720 for k in range(721)]
    run = [0.0]
    for p, q in zip(fine, fine[1:]):
        run.append(run[-1] + math.dist(outline(p, .3), outline(q, .3)))
    turns, k = [], 0
    for j in range(count):
        while run[k + 1] < run[-1] * j / count:
            k += 1
        turns.append(fine[k] + (fine[k + 1] - fine[k]) * (run[-1] * j / count - run[k]) / (run[k + 1] - run[k]))
    return turns, run[-1]


def boulders(long):
    """Cells of the skin: (s along the foot, height, own stand-out, leans, number, size, twist), courses that wander."""
    out = []
    for row in range(-2, 8):
        count = round(long / WIDE) - (row % 3)
        for k in range(count):
            n = lambda q, r=row, j=k: noise(r + 3, j + 1, q)
            out.append(((k + .5 * (row % 2) + .8 * (n(1) - .5)) * long / count, (row + .5 + 1.1 * (n(2) - .5)) * TALL,
                        .15 * n(3), .6 * (n(4) - .5), .42 * n(5) - .05, len(out), .7 + .7 * n(6), .5 * (n(7) - .5)))
    return out


def relief(s, h, cells, long):
    """(how far the skin stands out at s, h; number of the boulder; how deep in a joint, 0..1)."""
    near = []
    for cell in cells:
        ds = (s - cell[0] + long / 2) % long - long / 2
        dh = h - cell[1]
        if abs(dh) < .5 and abs(ds) < .9:
            near.append((math.hypot(ds / WIDE, (dh - cell[7] * ds) / TALL) / cell[6], ds, dh, cell))
    near.sort(key=lambda row: row[0])
    (f1, ds, dh, cell), f2 = near[0], near[1][0]
    edge = min(1.0, (f2 - f1) / .5)
    joint = (1 - edge) ** 2
    facet = min(p * ds + q * dh + r for p, q, r in
                ((.95 * (noise(cell[5], j, 1) - .5), 1.3 * (noise(cell[5], j, 2) - .5), .05 * noise(cell[5], j, 3))
                 for j in range(5)))
    return cell[2] + cell[3] * ds - cell[4] * dh + facet - .15 * joint, cell[5], joint


def skin(count, levels, collar):
    """Rows of points (a, h, b) from under the ground to the plate, and the (boulder, joint) of each."""
    turns, long = around(count)
    cells = boulders(long)
    rows, marks = [], []
    for k in range(levels + collar + 1):
        row, mark = [], []
        up = min(1.0, k / levels)
        for j, t in enumerate(turns):
            h = -.12 + (TOP + .12) * up
            a, b = outline(t, max(0.0, h / TOP))
            jog = .016 * (noise(j, k, 7) - .5)
            out, cell, joint = relief(long * j / count, h + .4 * jog, cells, long)
            over = max(0, k - levels) / collar
            fade = (1 - over) * (1 if up < .9 else .8)
            c, s = math.cos(t), math.sin(t)
            out = (out - .06 + jog) * fade
            pa, pb = PLATE[0] * max(-1, min(1, 1.3 * c)), PLATE[1] * max(-1, min(1, 1.3 * s))
            row.append((a + (pa - a) * over + c * out, h + .1 * over ** .7 + (out * .35 if k > levels else 0) * fade,
                        b + (pb - b) * over + s * out))
            mark.append((cell, joint * fade))
        rows.append(row)
        marks.append(mark)
    return rows, marks


def heap(m, plot, y):
    """The skin of the hill: in the light model a plain body of the same outline."""
    def place(p):
        x, z = plot.at(p[0], p[2])
        return x, y + p[1], z
    if not m.full:
        loops = [[(*outline(math.tau * (j + .5) / 16, k / 3), k) for j in range(16)] for k in range(4)]
        loops = [[place((a * s, h, b * s)) for a, b, k in row]
                 for row, s, h in zip(loops, (1.06, 1.1, 1.04, 1.03), (-.3, .36, .8, TOP))]
        for k, (low, high) in enumerate(zip(loops, loops[1:])):
            for j in range(16):
                i, t = (j + 1) % 16, math.tau * (j + 1) / 16
                away = [plot.u[e] * math.cos(t) + plot.v[e] * math.sin(t) for e in (0, 1)]
                m.face(ROCKS[(j * 5 + k) % 3], [low[j], low[i], high[i], high[j]], (away[0], .3, away[1]))
        m.face(ROCKS[0], loops[-1], UP)
        return
    count = 142
    rows, marks = skin(count, 24, 3)
    rows = [[place(p) for p in row] for row in rows]
    flat = {}

    def normal(p, q, r):
        """Outwards also under a ledge: the corners always run round the same way."""
        u, v = [b - a for a, b in zip(p, r)], [b - a for a, b in zip(p, q)]
        return unit((u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]))
    faces = []
    for k in range(len(rows) - 1):
        for j in range(count):
            i = (j + 1) % count
            four = (k, j), (k, i), (k + 1, i), (k + 1, j)
            own = [marks[a][b] for a, b in four]
            mat = JOINT if sum(e[1] for e in own) > 2.2 else ROCKS[own[0][0] * 7 % 3]
            for three in (((0, 1, 2), (0, 2, 3)) if noise(j, k) < .5 else ((0, 1, 3), (1, 2, 3))):
                keys = [four[e] for e in three]
                n = normal(*(rows[a][b] for a, b in keys))
                faces.append((keys, n, mat))
                for key in keys:
                    flat[key] = tuple(p + q for p, q in zip(flat.get(key, (0, 0, 0)), n))
    for keys, n, mat in faces:
        normals = [unit(tuple(.9 * p + q for p, q in zip(n, unit(flat[key])))) for key in keys]
        m.face(mat, [rows[a][b] for a, b in keys], n, None, normals)
