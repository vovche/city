"""Convex quad decomposition of building footprints for tight drive colliders.

Every building keeps its historical minimum-rotated-rectangle row in
``drive.json.buildings`` (the editor and older clients depend on it).  For
concave footprints that rectangle covers empty corner space where roads run,
so this module adds a set of tight convex quads (triangles are stored as a
degenerate quad with the last corner repeated).  Each quad is a sub-polygon
of the footprint, hence the outward error is zero; coordinates are rounded
to centimetres like the other drive rows.  Complex footprints that need more
than ``MAX_PARTS`` quads keep the largest parts (inward approximation only).
"""
import math

import shapely
from shapely.geometry import Polygon

# A footprint filling less of its rotated rectangle than this needs tight parts.
FILL_RATIO = 0.85
# Budget per building; keeps the compact drive.json field small.
MAX_PARTS = 8
# A polygon this close to its convex hull is still treated as convex.
CONVEX_RATIO = 0.999
AREA_EPS = 1e-6
SNAP_EPS = 1e-4
COORD_DIGITS = 2


def needs_parts(poly):
    """True when the rotated rectangle is a poor collider for this footprint."""
    if poly is None or poly.is_empty or poly.geom_type != 'Polygon':
        return False
    if poly.area < 1e-3:
        return False
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != 'Polygon' or rect.area < AREA_EPS:
        return False
    if poly.area / rect.area < FILL_RATIO:
        return True
    hull = poly.convex_hull
    return hull.area > AREA_EPS and poly.area / hull.area < CONVEX_RATIO


def _cross(a, b, c):
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])


def _signed_area(ring):
    total = 0.0
    for i in range(len(ring)):
        a, b = ring[i], ring[(i + 1) % len(ring)]
        total += a[0] * b[1] - b[0] * a[1]
    return total / 2


def _dedupe(ring, eps=AREA_EPS):
    out = []
    for p in ring:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > eps:
            out.append(p)
    if len(out) > 1 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) <= eps:
        out.pop()
    return out


def _clean_collinear(ring, eps=1e-7):
    n = len(ring)
    out = []
    for i in range(n):
        a, b, c = ring[(i - 1) % n], ring[i], ring[(i + 1) % n]
        if abs(_cross(a, b, c)) > eps:
            out.append(b)
    return out if len(out) >= 3 else list(ring)


def _is_convex(ring):
    n = len(ring)
    if n < 3:
        return False
    sign = 0
    for i in range(n):
        value = _cross(ring[i], ring[(i + 1) % n], ring[(i + 2) % n])
        if abs(value) < 1e-9:
            continue
        current = 1 if value > 0 else -1
        if sign == 0:
            sign = current
        elif current != sign:
            return False
    return sign != 0


def _triangles(poly):
    try:
        raw = shapely.constrained_delaunay_triangles(poly)
    except Exception:
        return []
    out = []
    for geom in shapely.get_parts(raw):
        if geom.geom_type != 'Polygon' or geom.is_empty or geom.area < AREA_EPS:
            continue
        ring = _dedupe([(x, z) for x, z in list(geom.exterior.coords)[:-1]])
        if len(ring) != 3:
            continue
        if _signed_area(ring) < 0:
            ring.reverse()
        out.append(ring)
    return out


def _merge_ring(ring_a, ring_b):
    """Merge two CCW rings sharing a boundary edge; None when they do not touch."""
    na, nb = len(ring_a), len(ring_b)
    for i in range(na):
        a0, a1 = ring_a[i], ring_a[(i + 1) % na]
        for j in range(nb):
            b0, b1 = ring_b[j], ring_b[(j + 1) % nb]
            if (abs(a0[0] - b1[0]) < SNAP_EPS and abs(a0[1] - b1[1]) < SNAP_EPS
                    and abs(a1[0] - b0[0]) < SNAP_EPS and abs(a1[1] - b0[1]) < SNAP_EPS):
                out = []
                k = (i + 1) % na
                out.append(ring_a[k])
                while k != i:
                    k = (k + 1) % na
                    out.append(ring_a[k])
                k = (j + 1) % nb
                out.append(ring_b[k])
                while k != j:
                    k = (k + 1) % nb
                    out.append(ring_b[k])
                return _dedupe(out)
    return None


def _merge_quads(rings):
    """Greedy Hertel-Mehlhorn style merge of adjacent triangles into convex quads."""
    rings = list(rings)
    while len(rings) > 1:
        edge_map = {}
        for idx, ring in enumerate(rings):
            n = len(ring)
            for i in range(n):
                ka = (round(ring[i][0], 4), round(ring[i][1], 4))
                kb = (round(ring[(i + 1) % n][0], 4), round(ring[(i + 1) % n][1], 4))
                key = (ka, kb) if ka <= kb else (kb, ka)
                edge_map.setdefault(key, []).append(idx)
        best = None
        best_score = None
        seen = set()
        for (ka, kb), owners in sorted(edge_map.items()):
            if len(owners) != 2:
                continue
            i, j = owners
            if i == j:
                continue
            pair = (min(i, j), max(i, j))
            if pair in seen:
                continue
            seen.add(pair)
            merged = _merge_ring(rings[i], rings[j])
            if merged is None:
                continue
            merged = _clean_collinear(merged)
            if len(merged) > 4 or not _is_convex(merged):
                continue
            shared = math.hypot(kb[0] - ka[0], kb[1] - ka[1])
            score = shared + (100.0 if len(merged) == 4 else 0.0)
            if best_score is None or score > best_score:
                best_score = score
                best = (i, j, merged)
        if best is None:
            break
        i, j, merged = best
        rings = [r for k, r in enumerate(rings) if k not in (i, j)]
        rings.append(merged)
    return rings


def _decompose_polygon(poly):
    rings = _triangles(poly)
    if not rings:
        return []
    rings = _merge_quads(rings)
    parts = []
    for ring in rings:
        ring = _clean_collinear(ring)
        if len(ring) == 3:
            quad = [ring[0], ring[1], ring[2], ring[2]]
        elif len(ring) == 4:
            quad = ring
        else:
            continue
        rounded = [(round(x, COORD_DIGITS), round(z, COORD_DIGITS)) for x, z in quad]
        if abs(_signed_area(rounded[:3])) > 1e-4:
            parts.append(rounded)
    if len(parts) > MAX_PARTS:
        parts.sort(key=lambda ring: abs(_signed_area(ring)), reverse=True)
        parts = parts[:MAX_PARTS]
    return parts


def decompose_footprint(poly):
    """Tight convex quad parts of a building footprint, or [] when one rect fits."""
    if not needs_parts(poly):
        return []
    poly = poly.buffer(0)
    if poly.is_empty:
        return []
    if poly.geom_type == 'MultiPolygon':
        polygons = sorted(poly.geoms, key=lambda geom: geom.area, reverse=True)
    elif poly.geom_type == 'Polygon':
        polygons = [poly]
    else:
        return []
    parts = []
    for piece in polygons:
        parts.extend(_decompose_polygon(piece))
        if len(parts) >= MAX_PARTS:
            break
    if len(parts) > MAX_PARTS:
        parts.sort(key=lambda ring: abs(_signed_area(ring)), reverse=True)
        parts = parts[:MAX_PARTS]
    return [[coord for point in ring for coord in point] for ring in parts]


def part_polygons(parts):
    """Shapely polygons for flat `[x0,z0,...]` parts (helper for tests/verify)."""
    out = []
    for flat in parts:
        ring = [(flat[i], flat[i + 1]) for i in range(0, 8, 2)]
        poly = Polygon(ring).buffer(0)
        if poly.geom_type == 'Polygon' and poly.area > 0:
            out.append(poly)
    return out


def footprint_parts(footprint, index):
    """`[buildingIndex, x0,z0,...]` rows for data.json / drive.json."""
    return [[index] + flat for flat in decompose_footprint(footprint)]
