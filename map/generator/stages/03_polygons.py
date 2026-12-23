# --- polys -------------------------------------------------------------------
def way_points(geometry):
    return [(p['lon'], p['lat']) for p in geometry or [] if 'lon' in p]

def ring_local(points):
    out = []
    for lon, lat in points:
        x, z = xy(lon, lat)
        if not out or math.hypot(x - out[-1][0], z - out[-1][1]) > 0.05:
            out.append((x, z))
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    return out

def polygon_from(points):
    local = ring_local(points)
    if len(local) < 3:
        return None
    try:
        poly = Polygon(local)
        if not poly.is_valid:
            poly = poly.buffer(0)
        if poly.is_empty or poly.area < 4:
            return None
        poly = poly.simplify(0.7, preserve_topology=True)
        return poly if not poly.is_empty and poly.area >= 4 else None
    except Exception:
        return None

def relation_outers(element):
    members = element.get('members') or []
    rings = []
    current = []
    for member in members:
        if member.get('type') != 'way':
            continue
        geom = member.get('geometry') or []
        pts = [(p['lon'], p['lat']) for p in geom if 'lon' in p]
        if not pts:
            continue
        if not current:
            current = pts
        elif math.hypot(pts[0][0] - current[-1][0], pts[0][1] - current[-1][1]) < 1e-7:
            current.extend(pts[1:])
        else:
            if len(current) >= 3:
                rings.append(current)
            current = pts
        if member.get('role') == 'inner':
            if len(current) >= 3:
                rings.append(current)
            current = []
    if len(current) >= 3:
        rings.append(current)
    return rings

def triangulate(poly):
    exterior = list(poly.exterior.coords)[:-1]
    rings = [exterior] + [list(ring.coords)[:-1] for ring in poly.interiors if len(ring.coords) > 3]
    coords = np.asarray([p for ring in rings for p in ring], dtype=np.float64)
    ends = np.cumsum([len(ring) for ring in rings]).astype(np.uint32)
    try:
        idx = mapbox_earcut.triangulate_float64(coords, ends).reshape(-1, 3)
    except Exception:
        return []
    return [[tuple(coords[i]) for i in tri] for tri in idx]

def geometry_parts(geom):
    if geom.is_empty:
        return []
    if geom.geom_type == 'Polygon':
        return [geom]
    return [g for g in getattr(geom, 'geoms', []) if g.geom_type == 'Polygon' and not g.is_empty]

def triangulate_geometry(geom):
    result = []
    for part in geometry_parts(geom):
        if not part.is_valid:
            part = part.buffer(0)
        for sub in geometry_parts(part):
            result.extend(triangulate(sub))
    return result

def surface_height(poly, heights, cell_x, cell_z):
    # use the minimum sampled terrain under the footprint so walls never float
    xs = [p[0] for p in poly.exterior.coords]
    zs = [p[1] for p in poly.exterior.coords]
    samples = []
    for i in range(0, len(xs), max(1, len(xs) // 8)):
        samples.append(terrain_at(xs[i], zs[i], heights, cell_x, cell_z))
    return min(samples) if samples else 0.0

def terrain_at(x, z, heights, cell_x, cell_z):
    gx = (x + HALF_X) / cell_x
    gz = (z + HALF_Z) / cell_z
    ix = min(max(int(gx), 0), GRID - 1); iz = min(max(int(gz), 0), GRID - 1)
    fx = min(max(gx - ix, 0), 1); fz = min(max(gz - iz, 0), 1)
    h00 = heights[iz][ix]; h10 = heights[iz][ix + 1]
    h01 = heights[iz + 1][ix]; h11 = heights[iz + 1][ix + 1]
    # D5: height of the RENDERED terrain triangle (cell split along the (x0,z0)-(x1,z1) diagonal,
    # same as drape_polygon and the terrain mesh), not the bilinear surface. One function for
    # every placement; terrain_plane/mesh_height are the same maths on the final heights.
    if fz <= fx:
        return h00 + fx * (h10 - h00) + fz * (h11 - h10)
    return h00 + fz * (h01 - h00) + fx * (h11 - h01)
