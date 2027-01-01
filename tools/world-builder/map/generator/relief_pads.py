"""Ground levelled by hand for one place: `pads` of site.json, applied in their order.

A terrain model of 30 m pixels takes the walls of a castle for a hill. A pad names the ground inside
a `ring` of map metres, or within `reach` of a `line`:

    {"ring": [[x, z], …], "inset": 4, "from": [x, z, h], "to": [x, z, h]}   exactly this height
    {"line": [[x, z], …], "reach": 5, "most": 37}                           no higher than this
    {"ring": …, "from": …, "to": …, "cap": true}                            no higher than the slope

    {"ring": …, "points": [[x, z, h], …], "cap": true}                      a surface through these points
    {"line": [[x, z, h], …], "reach": 6.5, "cap": true}                     no higher than along the line

Points span triangles; ground outside of them stays. Heights are those of the city map (above its
lowest point). The slope runs from `from` to `to` and is level beyond both; without `to` it is level
everywhere.
"""
import numpy as np
import shapely


def surface(points, xx, zz):
    """Heights of the triangles over the points, nan outside of them."""
    pts = np.array(points, float)
    height = {(x, z): h for x, z, h in pts}
    out = np.full(xx.shape, np.nan)
    for tri in shapely.delaunay_triangles(shapely.MultiPoint(pts[:, :2])).geoms:
        (x0, z0), (x1, z1), (x2, z2) = corners = shapely.get_coordinates(tri)[:3]
        h0, h1, h2 = (height[tuple(c)] for c in corners)
        area = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0)
        u = ((xx - x0) * (z2 - z0) - (x2 - x0) * (zz - z0)) / area
        v = ((x1 - x0) * (zz - z0) - (xx - x0) * (z1 - z0)) / area
        inside = (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9)
        out[inside] = (h0 + (h1 - h0) * u + (h2 - h0) * v)[inside]
    return out


def along(line, xx, zz):
    """Heights of a line of [x, z, h] at the places nearest to every point of the grid."""
    pts = np.array(line, float)
    path = shapely.LineString(pts[:, :2])
    reached = np.concatenate([[0.0], np.cumsum(np.hypot(*np.diff(pts[:, :2], axis=0).T))])
    return np.interp(shapely.line_locate_point(path, shapely.points(xx, zz)), reached, pts[:, 2])


def apply_pads(h, axis, pads, base):
    out = h.copy()
    xx, zz = np.meshgrid(axis, axis)
    for pad in pads:
        shape = (shapely.Polygon(pad['ring']).buffer(-pad.get('inset', 0)) if 'ring' in pad
                 else shapely.LineString([p[:2] for p in pad['line']]).buffer(pad['reach'], cap_style='flat'))
        inside = shapely.intersects_xy(shape, xx, zz)
        if 'from' in pad:
            x0, z0, h0 = pad['from']
            x1, z1, h1 = pad.get('to', pad['from'])
            length = (x1 - x0) ** 2 + (z1 - z0) ** 2 or 1.0
            t = np.clip(((xx - x0) * (x1 - x0) + (zz - z0) * (z1 - z0)) / length, 0, 1)
            level = h0 + (h1 - h0) * t
        elif 'points' in pad:
            level = surface(pad['points'], xx, zz)
            inside &= ~np.isnan(level)
        elif len(pad.get('line', [[]])[0]) == 3:
            level = along(pad['line'], xx, zz)
        else:
            level = np.full(h.shape, float(pad['most']))
        level = level + base
        out[inside] = np.minimum(out, level)[inside] if 'most' in pad or pad.get('cap') else level[inside]
    return out
