"""Metal that a light model shows from afar: domes, crosses, roofs, the panels of a tower block.

The far tiles of the generator leave out every material whose name starts with `metal_`: fences, gutters, sills. What
stands against the sky or covers a wall has to stay, so a light model names it differently. The game paints `gold`,
`plain` and `far_metal_profiled` like the metal they stand for.
"""
from collections import defaultdict
from itertools import product

RAISED = 5         # m above the lowest corner around: fences, benches and lamps are lower
AROUND = 6         # m
SKY = 1.5          # m around a piece, where nothing but metal may stand higher than it
WIDE = 6           # m²: a part of a wall or roof this large is seen anywhere
SMALL, THIN = 1, .8        # m and m²: less is no more than a dot at 300 m
INSIDE = 7         # mm from the middle of a 2 cm cell
STEPS = sorted(product(range(-2 * INSIDE, 2 * INSIDE + 1), repeat=3), key=lambda s: sum(v * v for v in s))[:4000]


def gilded(colour):
    """Like `isGilded` of the game (app/src/render/city/look-rules-walls.ts)."""
    r, g, b = (((v / 255 + .055) / 1.055) ** 2.4 for v in (int(colour[k:k + 2], 16) for k in (0, 2, 4)))
    return r > .55 and .5 * r < g < .85 * r and b < .45 * r


def lasting(material):
    surface, colour = material.split('__')
    if surface != 'metal_painted':
        return f'far_{material}'
    return f'{"gold" if gilded(colour) else "plain"}__{colour}'


def pieces(rows):
    """Triangles of every connected piece; the game takes corners within 2 cm for one."""
    parent = {}

    def root(k):
        while parent[k] != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k
    keys = [[tuple(round(v * 50) for v in p) for p, _, _ in tri] for tri in rows]
    for tri in keys:
        for key in tri:
            parent.setdefault(key, key)
        for key in tri[1:]:
            parent[root(key)] = root(tri[0])
    out = defaultdict(list)
    for tri, row in zip(keys, rows):
        out[root(tri[0])].append(row)
    return list(out.values())


def area(rows):
    total = 0
    for (a, _, _), (b, _, _), (c, _, _) in rows:
        u, w = ([q[k] - a[k] for k in range(3)] for q in (b, c))
        total += sum((u[i] * w[j] - u[j] * w[i]) ** 2 for i, j in ((0, 1), (1, 2), (2, 0))) ** .5 / 2
    return total


def seen(rows, cells, others):
    points = [p for tri in rows for p, _, _ in tri]
    lo, hi = ([f(p[k] for p in points) for k in range(3)] for f in (min, max))
    size = area(rows)
    if max(b - a for a, b in zip(lo, hi)) < SMALL or size < THIN:
        return False

    def near(reach, cells):
        i0, i1, j0, j1 = (int(v // AROUND) for v in (lo[0] - reach, hi[0] + reach, lo[2] - reach, hi[2] + reach))
        for i in range(i0, i1 + 1):
            for j in range(j0, j1 + 1):
                for x, y, z in cells.get((i, j), ()):
                    if lo[0] - reach <= x <= hi[0] + reach and lo[2] - reach <= z <= hi[2] + reach:
                        yield y
    if hi[1] - min(near(AROUND, cells)) < RAISED:
        return False
    return size >= WIDE or hi[1] >= max(near(SKY, others), default=hi[1]) - .3


def apart(rows):
    """Triangles with no corner in common: the generator thins out closed bodies, and a cross goes first. The corners of
    one place lie millimetres from each other, well inside one cell of the game, so a piece stays a piece."""
    taken = set()

    def free(p):
        cell = [round(v * 50) * 20 for v in p]          # mm
        spot = [min(max(round(v * 1000), c - INSIDE), c + INSIDE) for v, c in zip(p, cell)]
        for step in STEPS:
            at = tuple(v + s for v, s in zip(spot, step))
            if at not in taken and all(abs(v - c) <= INSIDE for v, c in zip(at, cell)):
                taken.add(at)
                return tuple(v / 1000 for v in at)
        raise ValueError(f'too many triangles meet at {p}')
    return [tuple((free(p), n, uv) for p, n, uv in tri) for tri in rows]


def keep_metal(groups):
    """The groups of a light model with the lasting metal under its own names."""
    cells, others = defaultdict(set), defaultdict(set)
    for material, rows in groups.items():
        for tri in rows:
            for p, _, _ in tri:
                for kept in (cells,) if material.startswith('metal_') else (cells, others):
                    kept[int(p[0] // AROUND), int(p[2] // AROUND)].add(tuple(p))
    out, lasted = defaultdict(list), defaultdict(list)
    for material, rows in groups.items():
        if not material.startswith('metal_'):
            out[material] += rows
            continue
        for piece in pieces(rows):
            if seen(piece, cells, others):
                lasted[lasting(material)] += piece
            else:
                out[material] += piece
    for name, rows in lasted.items():
        out[name] += apart(rows)
    return dict(out)
