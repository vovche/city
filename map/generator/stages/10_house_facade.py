# WT-134: the walls of the generated 10 x 8 m houses carry build_house_facades.py's atlas: the
# plinth, brick courses, pilasters, cornice, windows, door and gas pipe are texels, not triangles.
# The atlas script owns the layout and the type list; this only reads them.
import build_house_facades as facades
assert tuple(kind[0] for kind in PRIVATE_TYPES) == tuple(kind[0] for kind in facades.TYPES), \
    'PRIVATE_TYPES and build_house_facades.TYPES name the same house types in the same order'
FACADE_ROW_H = facades.GUTTER + int(facades.WALL_H_M * facades.PX_M)

def add_facade_wall(cx, cz, tx, tz, nx, nz, y_bot, y_top, house_type, wall):
    """One house wall on the atlas: centred on (cx, cz), running along (tx, tz), facing (nx, nz)."""
    row = next(i for i, kind in enumerate(PRIVATE_TYPES) if kind[0] == house_type)
    w_px, h_px = int(facades.WALLS_M[wall] * facades.PX_M), int(facades.WALL_H_M * facades.PX_M)
    x0, y0 = facades.cell_origin(row, wall)
    img_w, img_h = facades.ATLAS_W, facades.ATLAS_H
    # D14: u runs left to right as seen from outside, whichever way the tangent points.
    u0, u1 = facades.u_span(tx, tz, nx, nz, (x0 + 0.5) / img_w, (x0 + w_px - 0.5) / img_w)
    v1, v0 = 1.0 - (y0 + 0.5) / img_h, 1.0 - (y0 + h_px - 0.5) / img_h
    half = 0.5 * facades.WALLS_M[wall]
    p0 = (cx - tx * half, y_bot, cz - tz * half)
    p1 = (cx + tx * half, y_bot, cz + tz * half)
    p2 = (cx + tx * half, y_top, cz + tz * half)
    p3 = (cx - tx * half, y_top, cz - tz * half)
    if -tz * nx + tx * nz >= 0:
        add_triangle_uv('house_facade_tex', p0, p1, p2, ((u0, v0), (u1, v0), (u1, v1)))
        add_triangle_uv('house_facade_tex', p0, p2, p3, ((u0, v0), (u1, v1), (u0, v1)))
    else:
        add_triangle_uv('house_facade_tex', p0, p2, p1, ((u0, v0), (u1, v1), (u1, v0)))
        add_triangle_uv('house_facade_tex', p0, p3, p2, ((u0, v0), (u0, v1), (u1, v1)))

def add_gas_pipe(cx, cz, ux, uz, fx, fz, half_len, half_wid, y0, y1):
    """The yellow gas pipe of the references: a band along the street wall under the cornice."""
    px, pz = cx + fx * (half_wid + 0.11), cz + fz * (half_wid + 0.11)
    add_wall_quad('gas_pipe', px, pz, ux, uz, fx, fz, 2 * half_len - 0.4, y1 - 0.42, y1 - 0.34)
