"""Keeps a roof of narrow strips in sight.

The game measures every connected piece of a model by its widest triangle and stops drawing it where that width falls
under a few pixels. A slope of corrugated slate is a hundred square metres of strips a hand wide: it would vanish from
a house across the street. One wide triangle between the corners of the sheet, seen only from below, belongs to the
same piece.
"""
import math

NARROW, AREA, STEPS = .3, .8, 50                              # m, m2, steps per metre by which the game joins corners


def width(a, b, c):
    u, v = [q - p for p, q in zip(a, b)], [q - p for p, q in zip(a, c)]
    n = u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]
    return math.hypot(*n) / max(math.dist(a, b), math.dist(a, c), math.dist(b, c), 1e-9), abs(n[1]) / 2


def pieces(rows):
    parent = {}

    def root(k):
        while parent.setdefault(k, k) != k:
            parent[k] = parent[parent[k]]
            k = parent[k]
        return k

    key = lambda p: tuple(round(c * STEPS) for c in p)
    for tri in rows:
        a, b, c = (root(key(corner[0])) for corner in tri)
        parent[b] = a
        parent[root(c)] = a
    out = {}
    for tri in rows:
        out.setdefault(root(key(tri[0][0])), []).append([corner[0] for corner in tri])
    return out.values()


def widest(points):
    """Three far corners of a sheet."""
    middle = [sum(p[k] for p in points) / len(points) for k in range(3)]
    a = max(points, key=lambda p: math.dist(p, middle))
    b = max(points, key=lambda p: math.dist(p, a))
    return a, b, max(points, key=lambda p: width(a, b, p)[0])


def hold(mesh):
    """Returns how many sheets got their triangle."""
    done = 0
    for mat in [g for g in mesh.groups if g.startswith('roof_slate')]:
        for piece in list(pieces(mesh.groups[mat])):
            sizes = [width(*tri) for tri in piece]
            if max(w for w, _ in sizes) >= NARROW or sum(flat for _, flat in sizes) < AREA:
                continue
            tri = widest(sorted({p for corners in piece for p in corners}))
            if width(*tri)[0] >= NARROW:
                mesh.face(mat, list(tri), (0, -1, 0))
                done += 1
    return done
