"""Drape complete road footprints, not clipped centrelines, across tile borders."""
import math

import shapely


def footprint(line, width):
    return line.buffer(width / 2, cap_style='flat', join_style='mitre', mitre_limit=2)


def drape_region(bed, positions, indices, lift):
    """Clip outer roads and tracks to its irregular terrain (4:1 at the city seam)."""
    if bed.is_empty:
        return
    shapely.prepare(bed)
    for i in range(0, len(indices), 3):
        a, b, c = (positions[k * 3:k * 3 + 3] for k in indices[i:i + 3])
        face = shapely.Polygon([a[::2], b[::2], c[::2]])
        if not bed.intersects(face):
            continue
        # An affine plane through the three terrain vertices. Never use a bilinear DEM here.
        bx, by, bz = (v - u for u, v in zip(a, b))
        cx, cy, cz = (v - u for u, v in zip(a, c))
        det = bx * cz - cx * bz
        slope_x, slope_z = (by * cz - cy * bz) / det, (bx * cy - cx * by) / det

        def ground(x, z):
            return a[1] + (x - a[0]) * slope_x + (z - a[2]) * slope_z

        max_edge = max(math.dist(p[::2], q[::2]) for p, q in ((a, b), (b, c), (c, a)))
        pieces = shapely.constrained_delaunay_triangles(bed.intersection(face))
        for piece in pieces.geoms:
            tri = [(x, ground(x, z) + lift, z) for x, z in list(piece.exterior.coords)[:3]]
            yield tri, ground, max_edge


class CityEdge:
    """The rendered city deck is authoritative, including edited streets and material lifts."""
    def __init__(self, groups, half):
        self.half = half
        self.faces = []
        for group in groups:
            if group['material'] not in ('road_major', 'road_minor', 'road_service', 'road_concrete',
                                         'road_gravel', 'road_dirt', 'road_sett'):
                continue
            for tri in group['triangles']:
                if all(max(abs(x), abs(z)) < half - 0.05 for x, _, z in tri):
                    continue
                self.faces.append(tri)
        self.index = shapely.STRtree([shapely.Polygon([p[::2] for p in tri]) for tri in self.faces])

    def match(self, x, y, z):
        if abs(max(abs(x), abs(z)) - self.half) > 1e-5:
            return x, y, z
        # At a wider outer shoulder, continue the grade of the nearest road edge.
        point = shapely.Point(x, z)
        matches = self.index.query_nearest(point, max_distance=4.0)
        heights = []
        for i in matches:
            a, b, c = self.faces[i]
            bx, by, bz = (v - u for u, v in zip(a, b))
            cx, cy, cz = (v - u for u, v in zip(a, c))
            det = bx * cz - cx * bz
            if abs(det) < 1e-8:
                continue
            dx, dz = x - a[0], z - a[2]
            heights.append(a[1] + (dx*(by*cz-cy*bz) + dz*(bx*cy-cx*by)) / det)
        return x, max(heights, default=y), z
