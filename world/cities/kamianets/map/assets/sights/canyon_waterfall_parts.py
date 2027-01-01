"""The bare rock behind the waterfall under the town park: a wall in thin beds of limestone, two grass ledges, the turf on it.

The wall is a sheet of upright bands, one per bed; the bands of neighbouring beds are joined by ledges, so it has no holes.
PLAN gives its line from north to south. It ends inside the cliff the generator draws and under the terraces of
swan_lake.py, whose west sides stand on it.
"""
import math
from bisect import bisect_right

from sight_kit import DOWN, UP
from swan_lake_parts import noise

DRY, DAMP, WET, DARK = (f'cliff_rock__{c}' for c in ('b0a690', '877a64', '5d564a', '423e36'))
# from dry to soaked: grey rock, the browner beds, rock under a film of algae beside the water
GREY = tuple(f'cliff_rock__{c}' for c in ('b0a690', 'a19883', '928a77', '837b69', '78705f', '6c6556', '605b4e', '545044'))
BROWN = tuple(f'cliff_rock__{c}' for c in ('aa9c83', '9b8d75', '8d7f68', '7e705b', '746753', '675b49', '5b5042', '50473a'))
ALGAE = tuple(f'cliff_rock__{c}' for c in ('a3a07c', '95936f', '858561', '757754', '6a6d4a', '5f6242', '54573a', '4a4d34'))
TUFA, TUFA_WET = 'cliff_rock__504b41', 'cliff_rock__525a59'
TURF, MOSS = 'green_lawn', 'plain__7a9a30'

FALL = -234.0                                          # z of the jet
FOOT, BASE, SHELF, NOTCH = 16.6, 19.9, 24.2, 29.8         # heights: lowest bed, low step, grass ledge, ledge under the lip
# z, x of the upper wall, x of the wall under the grass ledge, how far the low step stands out, top; end of the turf x, z, y
PLAN = ((-250.4, 331.4, 327.6, 0, 33.0, 333.6, -250.4, 32.7), (-248.6, 329.6, 326.2, 0, 33.7, 334.6, -248.4, 33.7),
        (-246.6, 328.2, 324.4, 0, 34.2, 337.0, -246.4, 34.5), (-244.0, 327.0, 323.5, 0, 34.3, 338.4, -244.0, 34.6),
        (-241.0, 327.1, 324.0, .1, 34.0, 338.6, -241.0, 34.5), (-238.0, 328.0, 325.2, .6, 33.7, 339.5, -238.0, 34.6),
        (-236.7, 328.4, 325.7, .8, 33.5, 339.1, -236.7, 34.6), (-235.6, 328.7, 326.1, .9, 32.05, 338.8, -235.6, 34.55),
        (-232.4, 328.5, 326.1, 1.0, 32.0, 337.7, -232.4, 34.5), (-231.1, 328.2, 325.7, .7, 33.3, 337.2, -231.1, 34.5),
        (-229.6, 327.7, 325.2, .3, 33.2, 336.6, -229.9, 34.4), (-228.2, 327.3, 324.7, 0, 32.9, 331.6, -228.2, 33.6),
        (-226.0, 326.9, 324.6, 0, 32.6, 330.4, -226.0, 33.2), (-224.0, 326.7, 324.0, 0, 32.2, 330.2, -224.0, 32.7),
        (-222.6, 326.9, 324.3, 0, 31.8, 330.2, -222.6, 32.3), (-221.0, 329.0, 326.4, 0, 31.2, 330.6, -221.2, 31.6))


def plan(z):
    """The row of PLAN at z, eased between the given ones."""
    zs = [row[0] for row in PLAN]
    k = min(max(bisect_right(zs, z) - 1, 0), len(PLAN) - 2)
    t = min(max((z - zs[k]) / (zs[k + 1] - zs[k]), 0), 1)
    return [p + (q - p) * t for p, q in zip(PLAN[k], PLAN[k + 1])]


def wave(x, *seed):
    """Smooth 0..1 along x, about one wave per unit."""
    i = math.floor(x)
    t = x - i
    t = t * t * (3 - 2 * t)
    return noise(i, *seed) * (1 - t) + noise(i + 1, *seed) * t


def beds(full):
    """Heights between the beds; the ledges always fall between two of them."""
    out = [FOOT]
    for end in (BASE, SHELF, NOTCH, 35.0):
        span, n = end - out[-1], 1
        while span / n > (.62 if full else 2.6):
            n += 1
        cuts = [.55 + .9 * noise(n, k, end) for k in range(n)]
        low = out[-1]
        for k in range(n):
            out.append(low + span * sum(cuts[:k + 1]) / sum(cuts))
    return out


def shoulder(z):
    """How far the spur under the white stag leans back above the upper ledge, in steps."""
    t = min(max((-239.0 - z) / 5.0, 0), 1)
    return 4.4 * t * t * (3 - 2 * t) - 2.6 * min(max((-246.0 - z) / 4.0, 0), 1)


def wall_x(z, y):
    """The wall without its beds: x of the face at a height."""
    _, upper, lower, step, top, *_ = plan(z)
    lean = shoulder(z) * min(max((y - NOTCH) / (top - NOTCH), 0), 1)
    if y < BASE:
        return lower - step * (1 - .8 * math.exp(-((z - FALL) / .9) ** 2))      # the jet has cut the step
    if y < SHELF:
        return lower
    return upper + lean + (.55 if y > NOTCH else .035 * (y - SHELF) - .25)


def wear(z, k, full):
    """How far bed k stands out: long swells, split blocks and a few clefts."""
    if not full:
        return .3 * wave(z / 5, k)
    block = noise(math.floor(z / 1.5 + 5 * noise(k, 8)), k, 3)
    cleft = max(0.0, wave(z / 2.6, 41) - .74) / .26
    return .2 * noise(k, 1) + .4 * wave(z / 3.4, k // 3) + .3 * block + .05 * noise(z, k) - .5 * cleft


def wetness(z, y):
    """0 for dry rock, 1 behind the water: the stain widens downwards, more to the south, where the sun does not come."""
    reach = 2.4 + .22 * (33 - y) + (1.6 if z > FALL else 0)
    return math.exp(-((z - FALL) / reach) ** 2) + .16 * (wave(z / 1.7, y // 5, 5) - .5)


def skin(z, y, bed):
    """Colour of the rock in many near tones: the damp and the brown reach differently far in every bed and follow the
    cracks between its blocks, so that no border runs through several beds."""
    crack = noise(math.floor(z / .9 + 5 * noise(bed, 8)), bed, 26) - .5
    shifted = z + 3.4 * (noise(bed, 27) - .5) + 1.5 * (wave(z / 1.9, bed, 28) - .5)
    w = wetness(shifted, y) + .2 * (wave(z / .8, 24) - .5) + .24 * crack + .12 * (wave(z / 3.1, bed // 2, 29) - .5)
    near = math.exp(-((shifted - FALL) / 5.5) ** 2)
    algae = .55 * near + .75 * (wave(z / 1.3, bed // 3, 30) - .5) + .3 * crack
    brown = .5 * near * (y < SHELF + 1.5) + .9 * (wave(shifted / 2.7, bed // 2, 32) - .5) + .3 * crack
    row = ALGAE if algae > .5 else BROWN if brown > .22 else GREY
    return row[min(max(int(8.2 * w + .3), 0), 7)]


def rock_wall(m):
    """The face, bed over bed, and the turf from its edge back to the terraces."""
    step, levels = (.52, beds(True)) if m.full else (1.75, beds(False))
    count = round((PLAN[-1][0] - PLAN[0][0]) / step)
    zs = [PLAN[0][0] + (PLAN[-1][0] - PLAN[0][0]) * i / count for i in range(count + 1)]
    columns = []
    for z in zs:
        top, rows, x = plan(z)[4], [], 0
        own = [y if y in (FOOT, BASE, SHELF, NOTCH) or not m.full else y + .34 * (wave(z / 3.7, k, 12) - .5)
               for k, y in enumerate(levels)]              # the beds are not quite level
        for k, (y0, y1) in enumerate(zip(own, own[1:])):
            if y0 < top - .05:
                calm = .45 if y1 <= SHELF and abs(z - FALL) < 1.7 else 1        # worn smooth by the water
                x = wall_x(z, (y0 + y1) / 2) - calm * wear(z, k, m.full)
            rows.append((x, min(y0, top), min(y1, top)))
        columns.append(rows)
    for z0, z1, a, b in zip(zs, zs[1:], columns, columns[1:]):
        for k, ((xa, a0, a1), (xb, b0, b1)) in enumerate(zip(a, b)):
            out, mat = (z0 - z1, 0, xb - xa), skin((2 * z0 + z1) / 3, (a0 + 2 * a1) / 3, k)
            other = skin((z0 + 2 * z1) / 3, (2 * b0 + b1) / 3, k) if noise(z0, k, 25) < .4 else mat
            face = [(xa, a0, z0), (xb, b0, z1), (xb, b1, z1), (xa, a1, z0)]
            for tone, pts in ((mat, face),) if mat == other else ((other, face[:3]), (mat, [face[0], *face[2:]])):
                m.face(tone, pts, out)
            if k + 1 == len(a):
                continue
            ua, ub = a[k + 1][0], b[k + 1][0]
            p, q, r, s = (xa, a1, z0), (xb, b1, z1), (ub, b1, z1), (ua, a1, z0)
            for tri, wide in (([p, q, r], ub - xb), ([p, r, s], ua - xa)):
                ledge, middle = min(abs(a1 - SHELF), abs(a1 - NOTCH)) < .1, (z0 + z1) / 2
                green = abs(middle - FALL) > .45 if ledge else wide > .3 and wave(middle / 3, k, 31) > .62
                m.face(MOSS if green and wide > 0 else mat, tri, UP if wide > 0 else DOWN)
    turf(m, zs, columns)


def rise(t):
    """How much of its height the turf has gained at `t` of its way inland: a short steep bank, then nearly level."""
    return 3.2 * t if t < .25 else .8 + (t - .25) * .2 / .75


def turf(m, zs, columns):
    """Grass from the edge of the rock back to the walls of the terraces."""
    parts = (0, .1, .25, .45, .7, 1) if m.full else (0, .25, 1)
    rows = []
    for i, (z, column) in enumerate(zip(zs, columns)):
        x, y = column[-1][0], column[-1][2]
        *_, bx, bz, by = plan(z)
        rows.append([(x + (bx - x) * t, y + (by - y) * rise(t) + (.1 * noise(i // 2, t, 4) if .25 < t < 1 and m.full else 0),
                      z + (bz - z) * t) for t in parts])
    for a, b in zip(rows, rows[1:]):
        for j in range(len(parts) - 1):
            m.face(TURF, [a[j], b[j], b[j + 1]], UP)
            m.face(TURF, [a[j], b[j + 1], a[j + 1]], UP)


def turf_y(x, z):
    """Height of the turf on the wall, without its swells."""
    _, _, _, _, top, bx, _, by = plan(z)
    edge = wall_x(z, top)
    return top + (by - top) * rise(min(max((x - edge) / (bx - edge), 0), 1))


def stand(m):
    """The turf carries whoever walks out on it, up to an unseen rail along the edge of the rock."""
    zs = [-249.7 + 1.45 * k for k in range(20)]
    for z in zs:
        edge, (bx, bz, by), top = wall_x(z, plan(z)[4]), plan(z)[5:], plan(z)[4]
        m.deck(.8, *((edge - .3 + (bx - edge + .3) * t, z + (bz - z) * t, top + (by - top) * rise(t)) for t in (0, .25, 1)))
    line = [(wall_x(z, plan(z)[4]) - .15, z) for z in [-250.6] + zs[1:-1:2] + [-220.8]]
    for a, b in zip(line, line[1:]):
        m.solid(a, b, .15, NOTCH - .5, max(plan(q[1])[4] for q in (a, b)) + 1.3)


def lump(m, c, y, size, high, seed, mat=TUFA, fringe=.5, turn=math.pi):
    """Tufa that hangs on the wall at (x, z) `c`: round above, a torn edge of stone teeth below. `size`: out, half width.
    `turn` 2 pi: round on all sides. Returns its rings of points, for the water of `film`."""
    sides, rings = (15, 5) if m.full else (5, 2)
    grid = []
    for j in range(rings + 1):
        t = j / rings
        bulge = math.sin(math.pi * (.12 + .55 * t)) ** .7
        row = []
        for i in range(sides + 1):
            a, i = turn * i / sides, i % sides if turn > 4 else i
            q = bulge * (.72 + .5 * noise(seed, i // 2, j // 2) + .12 * noise(i, j, seed)) if m.full else bulge
            down = high * t ** 1.25 + (fringe * noise(i, seed, 6) if j == rings else .12 * high * noise(i, j, seed) * (j > 0))
            row.append((c[0] - size[0] * q * math.sin(a), y - down, c[1] - size[1] * q * math.cos(a)))
        grid.append(row)
    for upper, lower in zip(grid, grid[1:]):
        for i in range(sides):
            p = [(upper[i][k] + lower[i + 1][k]) / 2 for k in range(3)]
            out = (p[0] - c[0], .25, p[2] - c[1])
            m.face(mat, [upper[i], upper[i + 1], lower[i + 1]], out)
            m.face(mat, [upper[i], lower[i + 1], lower[i]], out)
    for ring, high_side, out in ((grid[0], .05, UP), (grid[-1], .35, DOWN)):
        hub = (c[0] + .1 * (turn < 4), ring[0][1] + high_side, c[1])
        for p, q in zip(ring, ring[1:]):
            m.face(mat if out == UP else DARK, [p, q, hub], out)
    return grid


def stone(m, mat, c, y, size, height, seed, lean=(0.0, 0.0)):
    """A split stone: three uneven rings of corners and a small top, flat faces. A small one has five sides."""
    n, sides = (lambda *q: noise(seed, *q)), 6 if m.full and max(size) > .4 else 5
    rows = [[(c[0] + lean[0] * h + size[0] * r * (.82 + .3 * n(k, j)) * math.cos(6.2832 * k / sides + seed),
              y + height * h * (.84 + .22 * n(k, j, 1) if h > 0 else 1),
              c[1] + lean[1] * h + size[1] * r * (.82 + .3 * n(k, j, 2)) * math.sin(6.2832 * k / sides + seed))
             for k in range(sides)] for j, (r, h) in enumerate(((1.0, -.6), (1.04, .2), (.84, .7), (.42, 1.0)))]
    for low, high in zip(rows, rows[1:]):
        for k in range(sides):
            j = (k + 1) % sides
            m.face(mat, [low[k], low[j], high[j], high[k]],
                   (low[k][0] + low[j][0] - 2 * c[0], height * .4, low[k][2] + low[j][2] - 2 * c[1]))
    m.face(mat, rows[-1], UP)


def relief(m, cell=.08):
    """front(z, y): x of the rock and its moss as they are seen from the valley, taken from the faces drawn so far."""
    near = {}
    for mat, rows in m.groups.items():
        for tri in rows if mat.startswith(('cliff_rock', 'plain')) else ():
            (ax, ay, az), (bx, by, bz), (cx, cy, cz) = (p for p, _, _ in tri)
            area = (bz - az) * (cy - ay) - (cz - az) * (by - ay)
            if abs(area) < 1e-6:
                continue
            for i in range(math.ceil(min(az, bz, cz) / cell), math.floor(max(az, bz, cz) / cell) + 1):
                for j in range(math.ceil(min(ay, by, cy) / cell), math.floor(max(ay, by, cy) / cell) + 1):
                    z, y = i * cell - az, j * cell - ay
                    u, v = (z * (cy - ay) - (cz - az) * y) / area, ((bz - az) * y - z * (by - ay)) / area
                    if min(u, v, 1 - u - v) > -1e-6:
                        near[i, j] = min(near.get((i, j), 1e9), ax + u * (bx - ax) + v * (cx - ax))
    return lambda z, y: near.get((round(z / cell), round(y / cell)), 332.0)
