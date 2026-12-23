"""Geometry prefabs for the river valley: cards (reeds, flowers, willow/alder crowns), trunks,
and the small wooden props (benches, bins, lamps, footbridges, piers).

Every helper appends flat-shaded triangles to the generator groups through a Mesh wrapper; the
textured materials (river_atlas, river_wood, ground_*) always get UVs, flat colours do not.
Cheap by construction: a reed clump is 4 triangles, a willow 14, a bench ~40, a pier ~60.
"""
import math

import river_atlas

PI = math.pi


class Mesh:
    """add_triangle(material, a, b, c) + group_uvs, with optional per-triangle UVs."""
    def __init__(self, add_triangle, group_uvs):
        self._tri = add_triangle
        self.uvs = group_uvs

    def tri(self, material, a, b, c, uv=None):
        # build_data.add_triangle accepts explicit UVs: the automatic world-space UV is not
        # appended as well, so group_uvs stays in step with groups for every material.
        self._tri(material, a, b, c, uv)


def h01(*vals):
    nums = []
    for v in vals:
        if isinstance(v, (tuple, list)):
            nums.extend(float(x) for x in v)
        else:
            nums.append(float(v))
    x = 0.0
    for i, v in enumerate(nums):
        x += v * (12.9898, 78.233, 37.719, 4.581, 21.37, 9.173, 63.41)[i % 7]
    return (math.sin(x) * 43758.5453) % 1.0


def card(mesh, material, cx, cz, y0, w, h, ang, cell, top_shift=(0.0, 0.0)):
    """Vertical card centred at (cx, cz), bottom y0, width w, height h, rotated by ang.
    top_shift moves the top edge (leaning billboards)."""
    u0, u1, v0, v1 = river_atlas.cell_uv(cell)
    dx, dz = math.cos(ang) * w * 0.5, math.sin(ang) * w * 0.5
    sx, sz = top_shift
    a = (cx - dx, y0, cz - dz)
    b = (cx + dx, y0, cz + dz)
    c = (cx + dx + sx, y0 + h, cz + dz + sz)
    d = (cx - dx + sx, y0 + h, cz - dz + sz)
    mesh.tri(material, a, b, c, ((u0, v0), (u1, v0), (u1, v1)))
    mesh.tri(material, a, c, d, ((u0, v0), (u1, v1), (u0, v1)))


def clump(mesh, cx, y, cz, w, h, cells, ang, planes=2, lean=None):
    """Crossed cards (planes at ang + k*pi/planes); `cells` may be one name or a tuple per plane."""
    for k in range(planes):
        cell = cells if isinstance(cells, str) else cells[k % len(cells)]
        shift = lean if lean is not None else (0.0, 0.0)
        card(mesh, 'river_atlas', cx, cz, y - 0.04, w, h, ang + k * PI / planes, cell, shift)


def prism(mesh, material, x0, z0, y0, x1, z1, y1, r0, r1, sides=4, rot=0.0):
    """Tapered open cylinder between two points (trunk, post)."""
    dx, dz = x1 - x0, z1 - z0
    length = math.hypot(dx, dz)
    ang = math.atan2(dz, dx)
    bottom, top = [], []
    for i in range(sides):
        a = rot + 2 * PI * i / sides
        bottom.append((x0 + math.cos(a) * r0, y0, z0 + math.sin(a) * r0))
        top.append((x1 + math.cos(a) * r1, y1, z1 + math.sin(a) * r1))
    for i in range(sides):
        j = (i + 1) % sides
        mesh.tri(material, bottom[i], bottom[j], top[j])
        mesh.tri(material, bottom[i], top[j], top[i])
    return length, ang


def obox(mesh, material, cx, cz, y0, y1, ux, uz, hl, hw, uv_scale=None, top=True, bottom=False,
         sides=True, yaw_uv=False):
    """Oriented box (half length hl along u=(ux,uz), half width hw across). Textured when uv_scale."""
    nx, nz = -uz, ux
    corners = []
    for sy, y in ((0, y0), (1, y1)):
        for su, sv in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            corners.append((cx + ux * hl * su + nx * hw * sv, y, cz + uz * hl * su + nz * hw * sv))

    def uv_of(point):
        if not uv_scale:
            return None
        px, py, pz = point
        rx, rz = px - cx, pz - cz
        du = rx * ux + rz * uz
        dv = rx * nx + rz * nz
        return (du / uv_scale[0], (py - y0) / uv_scale[1] + dv / uv_scale[1])

    def quad(a, b, c, d):
        uvq = None if not uv_scale else [uv_of(p) for p in (a, b, c, d)]
        mesh.tri(material, a, b, c, None if uvq is None else (uvq[0], uvq[1], uvq[2]))
        mesh.tri(material, a, c, d, None if uvq is None else (uvq[0], uvq[2], uvq[3]))

    if top:
        quad(corners[4], corners[5], corners[6], corners[7])
    if bottom:
        quad(corners[0], corners[3], corners[2], corners[1])
    if sides:
        for k in range(4):
            j = (k + 1) % 4
            quad(corners[k], corners[j], corners[4 + j], corners[4 + k])


# --- vegetation prefabs --------------------------------------------------------------

def willow(mesh, x, y, z, wx, wz, scale, seed):
    """Leaning willow at the bank: trunk + 3 crossed drooping-crown cards over the water."""
    h = (1.8 + 0.8 * h01(seed, 1)) * scale
    lean = (0.6 + 1.0 * h01(seed, 2)) * scale
    tx, tz = x + wx * lean, z + wz * lean
    prism(mesh, 'tree_trunk', x, z, y - 0.2, tx, tz, y + h, 0.17 * scale, 0.09 * scale, sides=4,
          rot=seed * 1.7)
    cd = (0.35 + 0.35 * h01(seed, 3)) * scale
    cxx, czz = tx + wx * cd, tz + wz * cd
    w = (4.0 + 1.4 * h01(seed, 4)) * scale
    ht = (3.4 + 1.0 * h01(seed, 5)) * scale
    base = y + h * 0.42
    ang = h01(seed, 6) * PI
    shift = (wx * 0.25 * scale, wz * 0.25 * scale)
    for k in range(3):
        card(mesh, 'river_atlas', cxx, czz, base, w, ht, ang + k * PI / 3, 'willow', shift)


def alder(mesh, x, y, z, wx, wz, scale, seed):
    """Alder at the wet bank: short upright trunk + crossed leafy crown cards."""
    h = (1.3 + 0.7 * h01(seed, 11)) * scale
    lean = (0.15 + 0.35 * h01(seed, 12)) * scale
    tx, tz = x + wx * lean, z + wz * lean
    prism(mesh, 'tree_trunk', x, z, y - 0.2, tx, tz, y + h, 0.13 * scale, 0.08 * scale, sides=4,
          rot=seed * 2.1)
    w = (3.0 + 1.0 * h01(seed, 13)) * scale
    ht = (2.8 + 0.9 * h01(seed, 14)) * scale
    base = y + h * 0.55
    ang = h01(seed, 15) * PI
    for k in range(3):
        card(mesh, 'river_atlas', tx, tz, base, w, ht, ang + k * PI / 3, 'alder',
             (wx * 0.2 * scale, wz * 0.2 * scale))


# --- furniture prefabs ---------------------------------------------------------------

def bench(mesh, x, y, z, yaw, seed):
    """Park bench 1.8 m long facing (cos yaw, sin yaw): wood slats seat/back, two dark slabs."""
    ux, uz = math.cos(yaw), math.sin(yaw)       # seat length axis
    vx, vz = -uz, ux                            # facing direction
    yaw_wood = (1.2, 0.9)
    seat_y = y + 0.44
    obox(mesh, 'bench_metal', x, z, y, seat_y, ux, uz, 0.86, 0.03, sides=True, top=False)
    # two end supports (slabs across the seat)
    for s in (-0.72, 0.72):
        px, pz = x + ux * s, z + uz * s
        obox(mesh, 'bench_metal', px, pz, y, seat_y, ux, uz, 0.035, 0.22, sides=True, top=True)
    # seat slats: three strips running along u
    for k, off in enumerate((-0.14, 0.0, 0.14)):
        cx, cz = x + vx * off, z + vz * off
        obox(mesh, 'river_wood', cx, cz, seat_y, seat_y + 0.045, ux, uz, 0.86, 0.065, uv_scale=yaw_wood,
             sides=True, top=True)
    # backrest: two rails, leaning back behind the seat
    bx, bz = x - vx * 0.2, z - vz * 0.2
    for k, (yy, hh) in enumerate(((seat_y + 0.22, 0.12), (seat_y + 0.42, 0.14))):
        cx, cz = bx - vx * (0.03 + 0.025 * k), bz - vz * (0.03 + 0.025 * k)
        obox(mesh, 'river_wood', cx, cz, yy, yy + hh, ux, uz, 0.86, 0.025, uv_scale=yaw_wood,
             sides=True, top=True)


def bin_box(mesh, x, y, z, yaw):
    """Litter bin: tapered dark box beside a bench."""
    ux, uz = math.cos(yaw), math.sin(yaw)
    obox(mesh, 'bin_dark', x, z, y, y + 0.72, ux, uz, 0.19, 0.19, sides=True, top=True)


def lamp(mesh, x, y, z, yaw):
    """Simple park lamp: pole, short arm toward the path, head."""
    ux, uz = math.cos(yaw), math.sin(yaw)
    prism(mesh, 'lamp_pole', x, z, y - 0.1, x, z, y + 3.5, 0.06, 0.045, sides=4, rot=yaw)
    ax, az = x + ux * 0.42, z + uz * 0.42
    obox(mesh, 'lamp_pole', x + ux * 0.21, z + uz * 0.21, y + 3.42, y + 3.5, ux, uz, 0.24, 0.035,
         sides=True, top=True)
    obox(mesh, 'lamp_head', ax, az, y + 3.34, y + 3.46, ux, uz, 0.16, 0.1, sides=True, top=True, bottom=True)


def pier(mesh, shore_x, shore_y, shore_z, nx, nz, tx, tz, level, seed):
    """Fishing platform 2.6 m along the river x 2.2 m out from the bank, deck over the water."""
    deck_y = shore_y + 0.32
    # deck planks run along t; rectangle spans from +0.9 m inland to -2.1 m over the water
    cx, cz = shore_x - nx * 0.6, shore_z - nz * 0.6
    obox(mesh, 'river_wood', cx, cz, deck_y - 0.09, deck_y, tx, tz, 1.3, 1.1, uv_scale=(1.2, 0.9),
         sides=True, top=True, bottom=True)
    for along in (-1.05, 1.05):
        for out in (0.95, -2.0):
            px, pz = cx + tx * along + nx * out, cz + tz * along + nz * out
            if out < 0:
                py = deck_y - 0.05
                prism(mesh, 'pier_post', px, pz, level - 1.2, px, pz, py, 0.075, 0.07, sides=4, rot=seed)
    # low handrail on the river-facing side
    rail_x, rail_z = cx - nx * 1.05, cz - nz * 1.05
    obox(mesh, 'river_wood', rail_x, rail_z, deck_y + 0.82, deck_y + 0.9, tx, tz, 1.26, 0.04,
         uv_scale=(1.2, 0.9), sides=True, top=True)
    for along in (-1.2, 1.2):
        px, pz = rail_x + tx * along, rail_z + tz * along
        prism(mesh, 'pier_post', px, pz, deck_y, px, pz, deck_y + 0.9, 0.05, 0.045, sides=4, rot=seed)


def footbridge(mesh, ax, az, ay, bx, bz, by, seed):
    """Wooden footbridge from (ax, az, ay) to (bx, bz, by): deck, two beam sides, rails, 4 posts."""
    dx, dz = bx - ax, bz - az
    span = math.hypot(dx, dz)
    if span < 2.0:
        return False
    ux, uz = dx / span, dz / span
    mx, mz = (ax + bx) / 2, (az + bz) / 2
    deck_y = max(ay, by) + 0.22
    # deck as 4 segments with a slight crown
    segs = 4
    for k in range(segs):
        t0, t1 = k / segs, (k + 1) / segs
        p0x, p0z = ax + dx * t0, az + dz * t0
        p1x, p1z = ax + dx * t1, az + dz * t1
        y0 = deck_y + 0.16 * math.sin(PI * t0)
        y1 = deck_y + 0.16 * math.sin(PI * t1)
        hw = 0.78
        nx, nz = -uz, ux
        a0, a1 = (p0x - nx * hw, y0, p0z - nz * hw), (p0x + nx * hw, y0, p0z + nz * hw)
        b0, b1 = (p1x - nx * hw, y1, p1z - nz * hw), (p1x + nx * hw, y1, p1z + nz * hw)
        u0, u1 = t0 * span / 1.2, t1 * span / 1.2
        v0, v1 = 0.0, 1.7 / 0.9
        mesh.tri('river_wood', a0, a1, b1, ((u0, v0), (u0, v1), (u1, v1)))
        mesh.tri('river_wood', a0, b1, b0, ((u0, v0), (u1, v1), (u1, v0)))
        # side beams
        for s in (-hw, hw):
            sa, sb = (p0x + nx * s, y0, p0z + nz * s), (p1x + nx * s, y1, p1z + nz * s)
            mesh.tri('pier_post', (sa[0], y0 - 0.16, sa[2]), (sb[0], y1 - 0.16, sb[2]), sb)
            mesh.tri('pier_post', (sa[0], y0 - 0.16, sa[2]), sb, sa)
        # rails: top and mid rails as flat bands along both sides
        for s in (-hw, hw):
            px, pz = -uz * s, ux * s
            for rail_h in (0.92, 0.52):
                a = (p0x + px, y0 + rail_h, p0z + pz)
                b = (p1x + px, y1 + rail_h, p1z + pz)
                up = (0.0, 0.055, 0.0)
                mesh.tri('river_wood', (a[0], a[1] - 0.055, a[2]), (b[0], b[1] - 0.055, b[2]), (b[0] + up[0], b[1] + up[1], b[2]),
                         ((u0, 0.0), (u1, 0.0), (u1, 0.12)))
                mesh.tri('river_wood', (a[0], a[1] - 0.055, a[2]), (b[0], b[1] - 0.055, b[2]), (a[0], a[1] + 0.0, a[2]),
                         ((u0, 0.0), (u1, 0.0), (u0, 0.12)))
    # 4 posts down into the river bed at the quarter points + end bollards
    for t in (0.18, 0.82):
        for s in (-0.82, 0.82):
            px, pz = ax + dx * t - uz * s, az + dz * t + ux * s
            ytop = deck_y + 0.95
            prism(mesh, 'pier_post', px, pz, deck_y - 1.7, px, pz, ytop, 0.07, 0.06, sides=4, rot=seed)
    for ex, ez, ey in ((ax, az, ay), (bx, bz, by)):
        for s in (-0.82, 0.82):
            px, pz = ex - uz * s, ez + ux * s
            prism(mesh, 'pier_post', px, pz, ey - 0.1, px, pz, deck_y + 1.0, 0.06, 0.05, sides=4, rot=seed)
    return True
