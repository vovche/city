"""Ground and lamps of an old quarter: level squares, cast-iron lanterns."""
import math

import numpy as np

SQUARE_BLEND_M = 14.0
SQUARE_SHIFT_M = 4.0
LANTERN_IRON = 'metal_painted__26282a'      # cast iron is painted black, unlike the poles of a new street


def street_tree(ways, xy):
    """An index of the streets [(lon, lat), ...] in the metres of the map, like the walls that ask for them."""
    from shapely import STRtree
    from shapely.geometry import LineString
    return STRtree([LineString([xy(lon, lat) for lon, lat in way]) for way in ways])


def level_square(heights, poly, x0, z0, cell_x, cell_z):
    """Lays a square on one sloping plane and blends it into the ground around. The model of the
    terrain keeps bumps of several metres where houses stood close; a market place has none."""
    import shapely
    left, top, right, bottom = poly.buffer(SQUARE_BLEND_M).bounds
    ixs = np.arange(max(0, math.ceil((left - x0) / cell_x)), min(len(heights[0]) - 1, math.floor((right - x0) / cell_x)) + 1)
    izs = np.arange(max(0, math.ceil((top - z0) / cell_z)), min(len(heights) - 1, math.floor((bottom - z0) / cell_z)) + 1)
    if not len(ixs) or not len(izs):
        return 0.0
    xx, zz = np.meshgrid(x0 + ixs * cell_x, z0 + izs * cell_z)
    now = np.array([[heights[iz][ix] for ix in ixs] for iz in izs])
    away = shapely.distance(poly, shapely.points(xx.ravel(), zz.ravel())).reshape(xx.shape)
    inside = away < 0.01
    if inside.sum() < 4:
        return 0.0
    a = np.column_stack([np.ones(inside.sum()), xx[inside], zz[inside]])
    plane = np.linalg.lstsq(a, now[inside], rcond=None)[0]
    t = np.clip(1 - away / SQUARE_BLEND_M, 0, 1)
    shift = np.clip(plane[0] + plane[1] * xx + plane[2] * zz - now, -SQUARE_SHIFT_M, SQUARE_SHIFT_M) * t * t * (3 - 2 * t)
    for j, iz in enumerate(izs):
        for i, ix in enumerate(ixs):
            heights[iz][ix] = float(now[j, i] + shift[j, i])
    return float(np.abs(shift).max())


def _prism(add_triangle, base, sides=5):
    def prism(material, c, rows, sides=sides):
        for (r0, y0), (r1, y1) in zip(rows, rows[1:]):
            for k in range(sides):
                a, b = 2 * math.pi * k / sides, 2 * math.pi * (k + 1) / sides
                at = lambda r, t, y: (c[0] + r * math.cos(t), base + y, c[1] + r * math.sin(t))
                p, q, s, u = at(r0, a, y0), at(r0, b, y0), at(r1, b, y1), at(r1, a, y1)
                add_triangle(material, p, s, q)
                add_triangle(material, p, u, s)
    return prism


def lantern(add_triangle, x, z, base, tx, tz, height=4.4):
    """A post with two lanterns on scrolls, across the street direction (tx, tz)."""
    prism = _prism(add_triangle, base)
    prism(LANTERN_IRON, (x, z), [(.17, -.4), (.17, .35), (.07, .5), (.05, height - .5), (.02, height - .2)])
    for side in (-1, 1):
        c = (x - tz * side * .5, z + tx * side * .5)
        # The arm is a flat bracket, seen from both sides.
        a, b = (x, base + height - .75, z), (c[0], base + height - .42, c[1])
        low, high = (x, base + height - .9, z), (c[0], base + height - .5, c[1])
        for tri in ((a, b, high), (a, high, low), (a, high, b), (a, low, high)):
            add_triangle(LANTERN_IRON, *tri)
        prism('lamp_head', c, [(.1, height - .42), (.17, height - .05)], 4)
        prism(LANTERN_IRON, c, [(.21, height - .05), (.02, height + .22)], 4)


def arm_lantern(add_triangle, x, z, base, tx, tz, side, height=5.4, reach=1.15):
    """A tall post with one lantern on an arm over the road; (tx, tz) runs along it, `side`: 1 right, -1 left."""
    prism = _prism(add_triangle, base)
    ix, iz = tz * side, -tx * side                      # to the road
    c = (x + ix * reach, z + iz * reach)
    prism(LANTERN_IRON, (x, z), [(.11, -.1), (.11, .9), (.06, 1.0), (.045, height - .1), (.01, height + .1)])
    # The arm: a bow that leaves the post under the lantern and rises to it, and the scroll in its corner.
    bow = [(0, height - 1.05), (.45, height - .98), (.85, height - .8), (reach, height - .62)]
    scroll = [(.02, height - .5), (.3, height - .55), (.42, height - .75), (.3, height - .95)]
    for path, thick in ((bow, .06), (scroll, .03)):
        for (d0, y0), (d1, y1) in zip(path, path[1:]):
            a, b = (x + ix * d0, base + y0, z + iz * d0), (x + ix * d1, base + y1, z + iz * d1)
            low, high = (a[0], a[1] + thick, a[2]), (b[0], b[1] + thick, b[2])
            for tri in ((a, b, high), (a, high, low), (a, high, b), (a, low, high)):
                add_triangle(LANTERN_IRON, *tri)
    prism('lamp_head', c, [(.1, height - .6), (.2, height - .12)], 4)
    prism(LANTERN_IRON, c, [(.25, height - .12), (.12, height + .08), (.02, height + .24)], 4)
