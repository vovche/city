"""Foundations of the church of Mary and Joseph on Tatarska Street, OpenStreetMap way 1217757416 (historic=ruins).

Photographs mary 00, 01, 02, 06 show them there: photograph 06 has the History faculty (way 274364103) and the small
gabled house (way 800123177) right behind the pits, 01 the houses over Tatarska Street. The way 218450999 near
(-242, 136), a church of the map with a like name, is another building and is left alone.
What is seen: broad masses of masonry, 2-4 m thick, with rubble, moss and grass on top; between them deep pits with
upright faces of thin dark slabs, full of young maples; a narrow passage that runs east between the masses, crossed at
its far end by a wall; a great open pit with a thick wall on its north side; turf banks all round.
The terrain of the game has no pits, so the tops stand up to 1.5 m over it and banks of turf lead up to them.
guess: the plan as a whole; the photographs show the masses near the camera only.
"""
import math

from castle_kit import UP
from sight_kit import bush
from watch_tower_parts import LAWN, chance, clump, facet, tuft

CHURCH = 1217757416
FACE, FACE_DARK, STONE = 'limestone_slab__8f8b82', 'limestone_slab__7f7b73', 'stone_rubble__a19a8c'
RUBBLE = 'floor_stone_rubble__8f8672'
MID, U, V, CELL = (-118.8, -176.0), (.953, .303), (-.303, .953), 1.2
# '#' masonry, '.' pit, ' ' ground outside; north is up, a cell is 1.2 m.
PLAN = (
    '                            ',
    '                            ',
    '    ###################     ',
    '   #####################    ',
    '   ####....#..........##    ',
    '   ###................###   ',
    '   ###.....#..........###   ',
    '   ##......##.........###   ',
    '   ####.#######.########    ',
    '...####.########.#######    ',
    '...##...#######..##.####    ',
    '....................###     ',
    '......##...........####     ',
    '   ######..############     ',
    '   ######..###########      ',
    '    ##################      ',
    '                            ',
    '                            ')
ROWS, COLS = len(PLAN), len(PLAN[0])
HIGH = 1.35


def cell(i, j):
    return PLAN[j][i] if 0 <= i < COLS and 0 <= j < ROWS else ' '


def place(i, j):
    """A corner of the grid on the map, moved a little so that no edge runs straight."""
    a = (i - COLS / 2 + .5 * chance(i, j, 1) - .25) * CELL
    b = (j - ROWS / 2 + .5 * chance(i, j, 2) - .25) * CELL
    return MID[0] + U[0] * a + V[0] * b, MID[1] + U[1] * a + V[1] * b


def heights(grade):
    """Height of every corner: the worn crest of the masonry, falling to the ground over two cells of turf."""
    masses = [(i, j) for j in range(ROWS) for i in range(COLS) if cell(i, j) == '#']
    out = {}
    for j in range(ROWS + 1):
        for i in range(COLS + 1):
            far = min(math.hypot(max(p - i, 0, i - p - 1), max(q - j, 0, j - q - 1)) for p, q in masses)
            wear = .4 * chance(i // 2, j // 2, 5) + .25 * chance(i, j, 6)
            y = grade(*place(i, j))
            out[i, j] = y + (HIGH - wear) * max(0, 1 - far / 2.2) - (.2 if far > 2.1 else 0)
    return out


def ruins(m, grade):
    high = heights(grade)
    at = {k: (*place(*k)[:1], y, place(*k)[1]) for k, y in high.items()}
    for j in range(ROWS):
        for i in range(COLS):
            kind, corners = cell(i, j), [at[i, j], at[i + 1, j], at[i + 1, j + 1], at[i, j + 1]]
            if kind == '.':
                continue
            if kind == '#' or any(high[k] > grade(*place(*k)) for k in ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                facet(m, surface(i, j), corners, UP)
            for a, b, (di, dj) in ((0, 1, (0, -1)), (1, 2, (1, 0)), (2, 3, (0, 1)), (3, 0, (-1, 0))):
                if cell(i + di, j + dj) == '.':
                    face(m, grade, corners[a], corners[b], corners, kind == '#')
    walk(m, high)
    if m.full:
        stones(m, at)
        maples(m, grade)
        weeds(m, grade, at)
    else:
        maples(m, grade, 5, 0)


def surface(i, j):
    """Bare rubble along the pits, grass in the middle of the broad masses and outside."""
    if cell(i, j) == ' ':
        return LAWN
    beside = any(cell(i + di, j + dj) == '.' for di in (-1, 0, 1) for dj in (-1, 0, 1))
    return RUBBLE if chance(i, j, 7) < (.78 if beside else .3) else LAWN


def face(m, grade, a, b, corners, masonry):
    """One upright side towards a pit: courses that stand out unevenly, the broken along the top."""
    mid = [sum(p[k] for p in corners) / 4 for k in (0, 2)]
    d = math.dist((a[0], a[2]), (b[0], b[2]))
    n = ((b[2] - a[2]) / d, (a[0] - b[0]) / d)
    if ((a[0] + b[0]) / 2 - mid[0]) * n[0] + ((a[2] + b[2]) / 2 - mid[1]) * n[1] < 0:
        n = (-n[0], -n[1])
    foot = [min(grade(p[0], p[2]), p[1]) - .9 for p in (a, b)]
    mat = (FACE if chance(a[0], a[2]) > .4 else FACE_DARK) if masonry else LAWN
    m.solid((a[0] - n[0] * .3, a[2] - n[1] * .3), (b[0] - n[0] * .3, b[2] - n[1] * .3), .3, min(foot), min(a[1], b[1]) - .1)
    line = lambda t, o: [(p[0] + n[0] * o, y0 + (p[1] - y0) * t, p[2] + n[1] * o) for p, y0 in zip((a, b), foot)]
    facet(m, mat, line(0, 0) + line(1, 0)[::-1], (n[0], 0, n[1]))
    if m.full and masonry:
        courses(m, line, n, (b[0] - a[0], 0, b[2] - a[2]), chance(a[0], b[2]))


def courses(m, line, n, side, key):
    """Thin uneven courses of split slabs over the whole height, a ragged row of loose ones on the edge."""
    out, back = (n[0], 0, n[1]), tuple(-v for v in side)
    along = lambda s, t, o: tuple(p + (q - p) * s for p, q in zip(*line(t, o)))
    t, k = .36, 0
    while t < 1:
        high = .035 + .05 * chance(key, k)
        top = t + high if t + high < .97 else 1.012 + .035 * chance(key, k, 5)
        cuts = [0, .22 + .56 * chance(key, k, 1), 1] if top < 1 else [0, .2 + .2 * chance(key, 8), .55 + .25 * chance(key, 9), 1]
        for s0, s1 in zip(cuts, cuts[1:]):
            o, rise = .006 + .024 * chance(key, k, s0), top + (.03 * chance(key, s0, 6) if top > 1 else 0)
            if chance(key, k, s0, 2) > .8 and top < 1:     # a stone has fallen out
                continue
            mat = (FACE, FACE, FACE_DARK, STONE)[int(4 * chance(key, s0, k + 3))]
            deep = -.02 if top < 1 else -.2 - .12 * chance(key, s0, 7)
            box = [along(s, h, d) for d in (o, deep) for s, h in ((s0, t), (s1, t), (s1, rise), (s0, rise))]
            for loop, way in (((0, 1, 2, 3), out), ((3, 2, 6, 7), UP), ((1, 5, 6, 2), side), ((0, 4, 7, 3), back)):
                facet(m, mat, [box[q] for q in loop], way)
            if top > 1:
                facet(m, mat, [box[q] for q in (4, 5, 6, 7)], tuple(-v for v in out))
        t, k = top, k + 1


def walk(m, high):
    """Ways over the tops, row by row, from one bank to the other or to the edge of a pit."""
    for j in range(ROWS):
        run = []
        for i in range(COLS + 1):
            if i < COLS and cell(i, j) != '.' and (cell(i, j) == '#' or any(cell(i + d, j) == '#' for d in (-2, -1, 1, 2))
                                                   or any(cell(i, j + d) == '#' for d in (-2, -1, 1, 2))):
                run.append(i)
            elif run:
                spots = []
                for k in [*run[::2], run[-1] + 1]:
                    (x0, z0), (x1, z1) = place(k, j), place(k, j + 1)
                    spots.append(((x0 + x1) / 2, (z0 + z1) / 2, (high[k, j] + high[k, j + 1]) / 2 - .02))
                m.deck(CELL / 2 + .08, *spots)
                run = []


def stones(m, at):
    """Loose blocks on the masonry."""
    for k in range(190):
        i, j = int(COLS * chance(k, 1, 8)), int(ROWS * chance(k, 2, 8))
        if cell(i, j) != '#':
            continue
        p = [sum(v) / 4 for v in zip(at[i, j], at[i + 1, j], at[i + 1, j + 1], at[i, j + 1])]
        turn, size = math.pi * chance(k, 3), .1 + .22 * chance(k, 4) ** 2
        c = (p[0] + .5 * chance(k, 5) - .25, p[2] + .5 * chance(k, 6) - .25)
        m.box((STONE, FACE)[k % 2], c, (math.cos(turn), math.sin(turn)), size, size * .7, p[1] - .15, p[1] + size * .7)


def maples(m, grade, step=1, twigs=8):
    """Young maples and nettles that fill the pits; the passage keeps a strip 0.8 m wide to walk along."""
    for k in range(0, 430, step):
        i, j = COLS * chance(k, 1, 4), ROWS * chance(k, 2, 4)
        passage = int(j) in (10, 11, 12) and i < 20
        if cell(int(i), int(j)) != '.' or passage:
            continue
        p = spot(i, j)
        tall = .3 + .4 * chance(k, 3) ** 2
        if k % 9 == 0:
            bush(m, p, 1.5 + 1.3 * chance(k, 8))
        else:
            clump(m, (*p, grade(*p) + tall * .7), tall, k, .95, twigs)
    for k in range(0, 74, step):                           # both sides of the passage, against the masonry
        i, side = 19.6 * (k // 2 + chance(k, 5)) / 37, 1 if k % 2 else -1
        row = [q for q in (10, 11, 12) if all(cell(int(i), n) == '.' for n in (11, q))]
        if not row:
            continue
        r = min(.24 + .2 * chance(k, 6), ((row[-1] - row[0] + 1) * CELL - .8) / 2)
        p = spot(i, (row[-1] + 1 if side > 0 else row[0]) - side * .8 * r / CELL)
        flat = 1.5 + .7 * chance(k, 7)
        clump(m, (*p, grade(*p) + r * flat * .7), r, k + 500, flat, twigs)


def spot(i, j):
    """Map point of a place on the grid."""
    a, b = (i - COLS / 2) * CELL, (j - ROWS / 2) * CELL
    return MID[0] + U[0] * a + V[0] * b, MID[1] + U[1] * a + V[1] * b


def weeds(m, grade, at):
    """Herbs on the banks and tufts on the tops of the masses."""
    for k in range(1050):
        i, j = COLS * chance(k, 1, 9), ROWS * chance(k, 2, 9)
        c, r, s, t = int(i), int(j), i % 1, j % 1
        kind = cell(c, r)
        if kind == '.' or kind == '#' and chance(k, 3, 9) > .6:
            continue
        if not any(cell(c + a, r + b) == '#' for a in (-2, 0, 2) for b in (-2, 0, 2)):
            continue
        rows = [[at[c + a, r + b][n] for n in range(3)] for a, b in ((0, 0), (1, 0), (1, 1), (0, 1))]
        x, y, z = (rows[0][n] * (1 - s) * (1 - t) + rows[1][n] * s * (1 - t) + rows[2][n] * s * t + rows[3][n] * (1 - s) * t
                   for n in range(3))
        if y < grade(x, z) - .03:
            y = grade(x, z)
        if kind == ' ' and k % 5 == 0:
            clump(m, (x, z, y + .05), .22 + .22 * chance(k, 4, 9), k, .8, 8)
        else:
            tuft(m, (x, y - .04, z), .16 + .3 * chance(k, 5, 9) ** 1.5, k)
