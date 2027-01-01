"""Cloth of the gilded figure: folds along drawn lines, sleeves, and a skin whose points lie right on them.

Places are (f ahead, h up, u to the right of who looks at the figure), in metres, as in park_memorial_figure.
"""
import math

import sight_kit  # noqa: F401  (it knows the way to the kits)
from castle_kit import cross, unit
from lion_stairs_skin import gradient, limb


def smooth(low, high, v):
    t = min(1.0, max(0.0, (v - low) / (high - low)))
    return t * t * (3 - 2 * t)


def crease(rows, u, h):
    """How far the folds lift the cloth at (u, h): each is narrow along its line and runs out to its sides."""
    out = 0.0
    for line, wide, high in rows:
        near = wide = wide * 1.35
        for (u0, h0), (u1, h1) in zip(line, line[1:]):
            du, dh = u1 - u0, h1 - h0
            t = min(1.0, max(0.0, ((u - u0) * du + (h - h0) * dh) / (du * du + dh * dh)))
            near = min(near, math.hypot(u - u0 - du * t, h - h0 - dh * t))
        out += high * max(0.0, 1.12 - math.hypot(near / wide, .12)) ** 2
    return out


def crest(turn):
    """Sharp ridges with broad hollows between them, -1 to 1."""
    return 1.15 - 2 * math.hypot(math.sin(turn / 2), .12)


def sleeve(rows, f, h, u):
    """Upper and lower arm in one sleeve, cut off straight at the cuff."""
    (_, _, elbow, _), (_, _, cuff, _) = rows
    ahead = [b - a for a, b in zip(elbow, cuff)]
    long = math.hypot(*ahead)
    end = sum((p - q) * v for p, q, v in zip((f, h, u), cuff, ahead)) / long - .01
    return max(min(limb(*row)(f, h, u) for row in rows), end)


def aligned(tris):
    """Heaps of joined triangles of points, each heap wound one way round."""
    sides = {}
    for k, tri in enumerate(tris):
        for a, b in zip(tri, tri[1:] + tri[:1]):
            sides.setdefault(frozenset((a, b)), []).append((k, (a, b)))
    turned, heaps = {}, []
    for first in range(len(tris)):
        if first in turned:
            continue
        turned[first], heap = False, [first]
        for k in heap:
            tri = tris[k]
            for a, b in zip(tri, tri[1:] + tri[:1]):
                both = sides[frozenset((a, b))]
                for j, way in both if len(both) == 2 else ():
                    if j not in turned:
                        turned[j] = turned[k] != (way == (a, b))
                        heap.append(j)
        heaps.append([tris[k][::-1] if turned[k] else tris[k] for k in heap])
    return heaps


def true(tris, field, near=.003):
    """The same triangles with their points moved right onto the surface (`field` is steeper than 1 on the folds):
    rows of (points, the side they are seen from, normals)."""
    done, out = {}, []
    for p, n in (corner for tri in tris for corner in tri):
        if p not in done:
            q = p
            for _ in range(3):
                far, ahead = field(*q), field(*(v + .003 * d for v, d in zip(q, n)))
                step = far / max(.6, (ahead - far) / .003)
                q = tuple(v - d * max(-.006, min(.006, step)) for v, d in zip(q, n))
            done[p] = q, gradient(field, q, .008)
    for heap in aligned([[p for p, _ in tri] for tri in tris]):
        rows, votes = [], 0
        for tri in heap:
            pts, normals = zip(*(done[p] for p in tri))
            flat = cross(*(tuple(b - a for a, b in zip(pts[0], p)) for p in pts[1:]))
            if math.hypot(*flat) > 1e-8:
                flat = unit(flat)
                middle = [sum(v) / 3 for v in zip(*pts)]
                ahead, behind = (field(*(v + s * d for v, d in zip(middle, flat))) for s in (near, -near))
                votes += 1 if ahead > behind else -1
                rows.append((pts, flat, normals))
        sign = 1 if votes > 0 else -1
        for pts, flat, normals in rows:
            flat = tuple(sign * v for v in flat)
            out.append((pts, flat, [n if sum(a * b for a, b in zip(n, flat)) > .1 else flat for n in normals]))
    return out
