"""Worn paint of the houses at Shevchenka street 18 and 25: thin sheets with torn edges, islands and flakes.

MAP is the state of the street front of number 18 in May 2017, read off photograph a-shev-18/01 laid flat on the wall.
"""
import math

# Half metres from the southern corner to the right and from the cornice (103.5) down.
# R brick-red under-paint, T bare tan plaster, G grey repair, . pink paint; openings and balconies carry any letter.
MAP = '''
................................................
.......T....RRRRRRRRRRRRTRRRR...........TTT...R.
......TT....RRRRRRRRRRRTTTTTTT..........TTTT..R.
........T...RRRRR.RRRRRTTTTTTTT.........TTT.....
........T..RRRRRR.RRRRRTRTTTT.T.........TT......
....T.......RRGGR.RRRRRRRTTTTT..........TT......
...TT.......RRGGRRRRRRRRRRRRTTT.................
....T......RRRRRRRRRRRRRRRRRTTTT...........T....
...R........RRRRR.RRRRRRRTRRTTTT............T...
.RRR.......TRRRRR.RRRRRRRRRRTTTTT..........TTT..
.RR........GRRRR..RRRRRRRRRRTRRRR..........TRT..
..R........GRRRRR.RRRRRRRRRRRRRRR..........RRRR.
.RR.......GGGGGRR.RRRRRTTRRRRRRR...........RRRR.
.RR............RRR.RRRRR....RRRR...........R.RR.
RRR.RR..R......R........R....RR.............RRRR
RRR.RRR.RR....RRR.....RRRRR.RRRR...........RRRRR
RR...RRRRR....RR......RRR...RRR............RRRRR
RR...RR.RR....RRR.....RRRR..RRRR............RRRR
RR...R...R.....RR.....RRRR..RRR..............RRR
RR..RR..R......RR....RRRRR..RRRR.............RRR
.RR..R...R....RRR.....RRRR...RRRR............RRR
R..RR..........R......RRRR..RRRR..............R.
'''.split()
TOP, HALF = 103.5, .5


def noise(k, s):
    """A steady number from -1 to 1."""
    return 2 * (math.sin(k * 12.9898 + s * 78.233) * 43758.5453 % 1) - 1


def cloud(s, y, seed, sizes=((.8, .6), (.33, .35), (.17, .3))):
    """Smooth noise of several sizes over a wall, about -1 to 1."""
    total = 0
    for size, share in sizes:
        i, j = math.floor(s / size), math.floor(y / size)
        a, b = s / size - i, y / size - j
        a, b = a * a * (3 - 2 * a), b * b * (3 - 2 * b)
        n = [noise(i + p + 57 * (j + q), seed) for q in (0, 1) for p in (0, 1)]
        total += share * ((n[0] * (1 - a) + n[1] * a) * (1 - b) + (n[2] * (1 - a) + n[3] * a) * b)
    return total


def torn(m, w, mat, xs, ys, value, o, skip=lambda s, y: False):
    """The part of a grid where `value` is above nothing, its edge cut along the slope of the value."""
    whole = set()
    for j in range(len(ys) - 1):
        for i in range(len(xs) - 1):
            ring = ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))
            if skip((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2):
                continue
            if all(value[q] > 0 for q in ring):
                whole.add((i, j))
                continue
            piece = []
            for a, b in zip(ring, ring[1:] + ring[:1]):
                p, q = (xs[a[0]], ys[a[1]]), (xs[b[0]], ys[b[1]])
                if value[a] > 0:
                    piece.append(p)
                if value[a] * value[b] < 0:
                    t = value[a] / (value[a] - value[b])
                    piece.append((p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t))
            if len(piece) > 2:
                m.face(mat, [w.p(s, y, o) for s, y in piece], w.out)
    while whole:                                            # the full cells as few large rectangles
        i, j = min(whole)
        high = 1
        while (i, j + high) in whole:
            high += 1
        wide = 1
        while all((i + wide, j + k) in whole for k in range(high)):
            wide += 1
        whole -= {(i + a, j + b) for a in range(wide) for b in range(high)}
        a, b, c, d = xs[i], xs[i + wide], ys[j], ys[j + high]
        m.face(mat, [w.p(s, y, o) for s, y in ((a, c), (b, c), (b, d), (a, d))], w.out)


def patch(m, w, mat, s0, s1, y0, y1, seed=0.0, o=.02, cell=.2):
    """Worn paint inside the box s0..s1, y0..y1: a thin sheet with a torn edge, holes and flecks."""
    if not m.full:
        w.shape(m, mat, [(s0 + .15, y0 + .2), (s1 - .15, y0 + .2), (s1 - .15, y1 - .2), (s0 + .15, y1 - .2)],
                o + .015 + .03 * (seed * 1.7 % 1))
        return
    nx, ny = max(3, round((s1 - s0) / cell)), max(3, round((y1 - y0) / cell))
    xs, ys = [s0 + (s1 - s0) * i / nx for i in range(nx + 1)], [y0 + (y1 - y0) * j / ny for j in range(ny + 1)]
    value = {}
    for i, s in enumerate(xs):
        for j, y in enumerate(ys):
            rim = max(0, 1 - min(s - s0, s1 - s, y - y0, y1 - y) / .34)
            value[i, j] = .34 + cloud(s, y, seed) - 1.05 * rim if i % nx and j % ny else -1
    torn(m, w, mat, xs, ys, value, o)


def letter(i, j):
    """The coat in a cell of MAP; north of the photograph its middle comes back mirrored (guess)."""
    j = min(max(j, 0), len(MAP) - 1)
    if i >= 48:
        turn = (i - 48) % 72
        i = 46 - turn if turn < 36 else turn - 26
    return MAP[j][max(i, 0)]


def share(s, y, kinds):
    """How much of `kinds` lies about a point of the front, 0 to 1."""
    a, b = s / HALF - .5, (TOP - y) / HALF - .5
    i, j = math.floor(a), math.floor(b)
    a, b = a - i, b - j
    n = [letter(i + p, j + q) in kinds for q in (0, 1) for p in (0, 1)]
    return (n[0] * (1 - a) + n[1] * a) * (1 - b) + (n[2] * (1 - a) + n[3] * a) * b


def lines(lo, hi, marks, cell):
    """Grid lines from lo to hi through every mark, about a cell apart."""
    keys = [lo]
    for k in sorted(k for k in marks if lo < k < hi):
        if k - keys[-1] > .04:
            keys.append(k)
    keys += [hi]
    out = [lo]
    for a, b in zip(keys, keys[1:]):
        count = max(1, round((b - a) / cell))
        out += [a + (b - a) * k / count for k in range(1, count + 1)]
    return out


def fields(m, w, coats, s1, storeys, cell=.2):
    """The worn front from the southern corner to s1. `coats`: rows (letters, material, metres before the wall);
    `storeys`: rows (y0, y1, openings of Wall.face)."""
    if not m.full:
        for y0, y1, holes, kinds, mat, o in ((*row, *coat) for row in storeys for coat in coats):
            for i in range(0, round(s1 / HALF) - 1, 2):
                for j in range(math.ceil((TOP - y1) / HALF), math.floor((TOP - y0) / HALF) - 1, 2):
                    cells = [letter(i + p, j + q) in kinds for p in (0, 1) for q in (0, 1)]
                    s, y = i * HALF, TOP - j * HALF
                    if sum(cells) > 2 and not any(a < s + 1 and s < b and c < y and y - 1 < d
                                                  for a, b, c, d, *_ in holes):
                        w.shape(m, mat, [(s, y - 1), (s + 1, y - 1), (s + 1, y), (s, y)], o + .02)
        return
    fine = ((.45, .5), (.19, .55))
    for y0, y1, holes in storeys:
        ledge = [(a - .1, b + .1, c - .09, c) for a, b, c, *_ in holes]
        shut = [row[:4] for row in holes] + ledge
        xs = lines(.03, s1, [k for a, b, *_ in holes for k in (a, b)], cell)
        ys = lines(y0, y1, [k for *_, c, d in shut for k in (c, d)], cell)
        for kinds, mat, o in coats:
            value = {(i, j): share(s, y, kinds) - .5 + .62 * cloud(s, y, 1.7, fine) or 1e-3
                     for i, s in enumerate(xs) for j, y in enumerate(ys)}
            torn(m, w, mat, xs, ys, value, o,
                 lambda s, y: any(a < s < b and c < y < d for a, b, c, d in shut[:len(holes)]))
        flakes(m, w, coats, s1, y0, y1, shut, fine)


def flakes(m, w, coats, s1, y0, y1, shut, fine, step=.27):
    """Loose scraps about the edges: under-paint in the pink, pink left on the under-paint."""
    kinds, red, o = coats[0]
    for j in range(int((y1 - y0) / step)):
        for i in range(int(s1 / step)):
            s, y = .15 + step * (i + .3 * noise(i, j + y0)), y0 + .15 + step * (j + .3 * noise(j + 7, i + y0))
            bare = share(s, y, kinds)
            depth = bare - .5 + .62 * cloud(s, y, 1.7, fine)
            size = .045 + .05 * abs(noise(i + 3, j * 1.7))
            if not .12 < bare < .97 or abs(depth) < .16 or noise(i * 1.3, j + y1) < .1 or s > s1 - .2 or y > y1 - .15 \
                    or share(s, y, 'TG') > .05 or any(a - .12 < s < b + .12 and c - .12 < y < d + .12
                                                      for a, b, c, d in shut):
                continue
            turn = 3 * noise(i, j)
            ring = [(s + size * (1 + .4 * noise(k, s)) * math.cos(turn + 1.57 * k),
                     y + 1.3 * size * (1 + .4 * noise(k, y)) * math.sin(turn + 1.57 * k)) for k in range(4)]
            w.shape(m, 'plaster_worn__dd9680' if depth > 0 else red, ring, o + .02 * (depth > 0))
