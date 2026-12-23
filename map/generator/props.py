"""Procedural low-poly street props (realism item: props).

Pure geometry helpers used by build_data.py: parked cars, utility poles, sagging
wires and service drops, street lamps, benches, bins, kiosks and bus shelters.
Every function emits triangles through `emit(material, a, b, c)` so the caller
decides which material groups receive them. Sizes are metres, coordinates are
the generator's world XZ (x east, z south) and Y up.
"""
import math

# Parked car bodies: (length, width, height). 'lada' is the boxy old sedan.
CAR_SPECS = {
    'lada': (4.12, 1.60, 1.42),
    'hatch': (3.92, 1.68, 1.50),
    'sedan': (4.52, 1.78, 1.46),
    'van': (4.92, 1.92, 2.04),
}

# Cabin layout per body: (belt_y, roof_y, base_a0, base_a1, top_a0, top_a1, base_hw, top_hw)
_CABIN = {
    'lada': (0.82, 1.40, -1.30, 0.86, -1.14, 0.46, 0.74, 0.62),
    'hatch': (0.86, 1.48, -1.80, 0.80, -1.56, 0.28, 0.78, 0.64),
    'sedan': (0.88, 1.44, -1.55, 0.95, -1.12, 0.42, 0.82, 0.67),
}


def _box(emit, material, cx, cz, y0, y1, ux, uz, half_len, half_wid, faces='tlr+-'):
    """Oriented box with selectable faces, same face tags as build_data.add_obox."""
    wx, wz = -uz, ux

    def corner(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)

    b0, b1 = corner(-half_len, -half_wid, y0), corner(-half_len, half_wid, y0)
    b2, b3 = corner(half_len, -half_wid, y0), corner(half_len, half_wid, y0)
    t0, t1 = corner(-half_len, -half_wid, y1), corner(-half_len, half_wid, y1)
    t2, t3 = corner(half_len, -half_wid, y1), corner(half_len, half_wid, y1)
    if 'b' in faces:
        emit(material, b0, b2, b1)
        emit(material, b1, b2, b3)
    if 't' in faces:
        emit(material, t0, t1, t2)
        emit(material, t1, t3, t2)
    for tag, p0, p1, q0, q1 in (('l', b0, b1, t0, t1), ('r', b2, b3, t2, t3),
                                ('-', b0, b2, t0, t2), ('+', b1, b3, t1, t3)):
        if tag in faces:
            emit(material, p0, p1, q1)
            emit(material, p0, q1, q0)


def _quad(emit, material, p0, p1, p2, p3):
    emit(material, p0, p1, p2)
    emit(material, p0, p2, p3)


def sample_offset_line(pts, spacing, offset, start=None):
    """Points every `spacing` m along a polyline, shifted by `offset` to its left.
    Yields (x, z, tx, tz): position and unit tangent."""
    if len(pts) < 2:
        return []
    line = _Line(pts)
    if line.length < spacing:
        return []
    count = max(1, int(round(line.length / spacing)))
    start_s = line.length * 0.5 / count if start is None else start
    out = []
    for k in range(count):
        s = start_s + k * line.length / count
        if s > line.length:
            break
        x, z, tx, tz = line.at(s)
        out.append((x - tz * offset, z + tx * offset, tx, tz))
    return out


class _Line:
    """Minimal polyline sampler (avoids a shapely import in this pure helper)."""

    def __init__(self, pts):
        self.pts = pts
        self.cum = [0.0]
        for i in range(len(pts) - 1):
            self.cum.append(self.cum[-1] + math.hypot(pts[i + 1][0] - pts[i][0],
                                                      pts[i + 1][1] - pts[i][1]))
        self.length = self.cum[-1]

    def at(self, s):
        s = max(0.0, min(self.length, s))
        lo, hi = 0, len(self.cum) - 1
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if self.cum[mid] <= s:
                lo = mid
            else:
                hi = mid
        a, b = self.pts[lo], self.pts[lo + 1]
        seg = self.cum[lo + 1] - self.cum[lo]
        t = 0.0 if seg < 1e-9 else (s - self.cum[lo]) / seg
        x, z = a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t
        seg_len = math.hypot(b[0] - a[0], b[1] - a[1]) or 1.0
        return x, z, (b[0] - a[0]) / seg_len, (b[1] - a[1]) / seg_len


def add_car(emit, cx, cz, ux, uz, base, variant, colour):
    """Parametric low-poly car: boxy lower body, glass greenhouse with a sloped
    windscreen, painted roof, four tucked wheels and two lamps per end."""
    length, width, height = CAR_SPECS[variant]
    half_l, half_w = length / 2, width / 2
    wx, wz = -uz, ux
    if variant == 'van':
        belt, roof = 0.98, height - 0.02
        # Lower body and cargo box; the cab roof is the sloped front of the upper box.
        _box(emit, colour, cx, cz, base + 0.34, base + belt, ux, uz, half_l, half_w, 'tlr+-')
        a0, a1, a2 = -half_l + 0.02, 1.55, 0.72
        cb, ct = half_w - 0.02, half_w - 0.08

        def world(a, b, y):
            return (cx + ux * a + wx * b, base + y, cz + uz * a + wz * b)

        # b = +w is the left-hand side of the car direction, -w the right-hand side.
        B0, B1 = world(a0, cb, belt), world(a0, -cb, belt)
        B2, B3 = world(a1, cb, belt), world(a1, -cb, belt)
        T0, T1 = world(a0, ct, roof), world(a0, -ct, roof)
        T2, T3 = world(a2, ct, roof), world(a2, -ct, roof)
        _quad(emit, colour, B0, B1, T1, T0)          # rear doors
        _quad(emit, colour, B0, B2, T2, T0)          # +w cargo side
        _quad(emit, colour, B1, B3, T3, T1)          # -w cargo side
        _quad(emit, colour, T0, T1, T3, T2)          # roof
        _quad(emit, 'car_glass', B2, B3, T3, T2)     # sloped windscreen
        # Side windows in the cab, just proud of the tapered sides.
        for side in (-1, 1):
            y_lo, y_hi = 1.12, 1.86
            b_lo = side * (cb + (ct - cb) * (y_lo - belt) / (roof - belt) + 0.015)
            b_hi = side * (cb + (ct - cb) * (y_hi - belt) / (roof - belt) + 0.015)
            p0 = world(0.74, b_lo, y_lo)
            p1 = world(1.46, b_lo, y_lo)
            p2 = world(1.32, b_hi, y_hi)
            p3 = world(0.74, b_hi, y_hi)
            _quad(emit, 'car_glass', p0, p1, p2, p3)
    else:
        belt, roof, ba0, ba1, ta0, ta1, bhw, thw = _CABIN[variant]
        _box(emit, colour, cx, cz, base + 0.30, base + belt, ux, uz, half_l, half_w, 'tlr+-')
        bt = base + belt
        rt = base + roof

        def world(a, b, y):
            return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)

        B0 = world(ba0, -bhw, bt)
        B1 = world(ba0, bhw, bt)
        B2 = world(ba1, -bhw, bt)
        B3 = world(ba1, bhw, bt)
        T0 = world(ta0, -thw, rt)
        T1 = world(ta0, thw, rt)
        T2 = world(ta1, -thw, rt)
        T3 = world(ta1, thw, rt)
        # Glass greenhouse: rear window, both sides, windscreen; roof is painted.
        _quad(emit, 'car_glass', B0, B1, T1, T0)
        _quad(emit, 'car_glass', B2, T2, T3, B3)
        _quad(emit, 'car_glass', B1, T1, T3, B3)
        _quad(emit, 'car_glass', B0, T0, T2, B2)
        _quad(emit, colour, T0, T1, T3, T2)
    # Wheels: boxy 6-triangle tyre blocks tucked under the body at the four corners.
    wheel_a = half_l - 0.72
    for end in (-1, 1):
        for side in (-1, 1):
            px = cx + ux * end * wheel_a + wx * side * (half_w - 0.055)
            pz = cz + uz * end * wheel_a + wz * side * (half_w - 0.055)
            _box(emit, 'car_tyre', px, pz, base - 0.02, base + 0.60, ux, uz, 0.31, 0.10,
                 'lr' + ('+' if side > 0 else '-'))
    # Lamps: two headlights at the front (+u), two red lights at the back (-u).
    for y0, y1, material, a_end, out in ((base + 0.56, base + 0.70, 'car_light', half_l + 0.012, 1),
                                         (base + 0.56, base + 0.70, 'car_light_red', -half_l - 0.012, -1)):
        for side in (-1, 1):
            b0, b1 = side * 0.30, side * half_w * 0.84
            p0 = (cx + ux * a_end + wx * b0, y0, cz + uz * a_end + wz * b0)
            p1 = (cx + ux * a_end + wx * b1, y0, cz + uz * a_end + wz * b1)
            p2 = (cx + ux * a_end + wx * b1, y1, cz + uz * a_end + wz * b1)
            p3 = (cx + ux * a_end + wx * b0, y1, cz + uz * a_end + wz * b0)
            _quad(emit, material, p0, p1, p2, p3)
    return length, width, height


def add_tapered_prism(emit, material, x, z, y0, y1, r0, r1, sides=3, rotation=0.0, cap=False):
    """Open tapered prism: 2 triangles per side, no bottom."""
    for i in range(sides):
        a0 = rotation + 2 * math.pi * i / sides
        a1 = rotation + 2 * math.pi * (i + 1) / sides
        c0, s0 = math.cos(a0), math.sin(a0)
        c1, s1 = math.cos(a1), math.sin(a1)
        p0 = (x + r0 * c0, y0, z + r0 * s0)
        p1 = (x + r0 * c1, y0, z + r0 * s1)
        q0 = (x + r1 * c0, y1, z + r1 * s0)
        q1 = (x + r1 * c1, y1, z + r1 * s1)
        emit(material, p0, p1, q1)
        emit(material, p0, q1, q0)
        if cap:
            emit(material, (x, y1, z), q0, q1)


def add_trunk(emit, material, x, z, base, height, r_bottom, r_top, sides=3):
    """Tree trunk as a cheap tapered prism that keeps rising into the crown."""
    rot = (x * 0.37 + z * 0.61) % math.tau
    add_tapered_prism(emit, material, x, z, base - 0.25, base + height, r_bottom, r_top,
                      sides=sides, rotation=rot)


def add_ribbon(emit, material, x0, y0, z0, x1, y1, z1, segments=3, sag=0.5, half_h=0.045):
    """Vertical thin ribbon hanging between two points (a catenary strip wire)."""
    pts = []
    for k in range(segments + 1):
        t = k / segments
        x = x0 + (x1 - x0) * t
        z = z0 + (z1 - z0) * t
        y = y0 + (y1 - y0) * t - sag * 4.0 * t * (1.0 - t)
        pts.append((x, y, z))
    for k in range(segments):
        ax, ay, az = pts[k]
        bx, by, bz = pts[k + 1]
        _quad(emit, material,
              (ax, ay - half_h, az), (bx, by - half_h, bz),
              (bx, by + half_h, bz), (ax, ay + half_h, az))


def add_pole(emit, x, z, base, height, r_bottom, r_top, material, sides=4):
    add_tapered_prism(emit, material, x, z, base - 0.3, base + height, r_bottom, r_top,
                      sides=sides, rotation=math.pi / sides)


def add_crossarm(emit, x, y, z, tx, tz, half_len=0.52, height=0.09, material='pole_wood'):
    """Crossarm perpendicular to the line tangent (tx, tz); vertical ribbon quad."""
    lx, lz = -tz, tx
    a = (x - lx * half_len, y - height / 2, z - lz * half_len)
    b = (x + lx * half_len, y - height / 2, z + lz * half_len)
    c = (x + lx * half_len, y + height / 2, z + lz * half_len)
    d = (x - lx * half_len, y + height / 2, z - lz * half_len)
    _quad(emit, material, a, b, c, d)


def add_street_lamp(emit, x, z, base, tx, tz, toward_x, toward_z, height=6.6, arm=1.15,
                    material='lamp_pole'):
    """Street lamp: tapered post, arm over the road and a warm lamp head."""
    add_tapered_prism(emit, material, x, z, base - 0.25, base + height, 0.085, 0.05,
                      sides=3, rotation=0.5)
    y = base + height - 0.12
    ex, ez = x + toward_x * arm, z + toward_z * arm
    # Two crossed ribbons make the arm visible from along and across the street.
    _quad(emit, material, (x, y - 0.05, z), (ex, y - 0.05, ez),
          (ex, y + 0.05, ez), (x, y + 0.05, z))
    px, pz = -toward_z, toward_x
    _quad(emit, material, (x - px * 0.045, y, z - pz * 0.045),
          (ex - px * 0.045, y, ez - pz * 0.045),
          (ex + px * 0.045, y, ez + pz * 0.045),
          (x + px * 0.045, y, z + pz * 0.045))
    hx, hz = ex + toward_x * 0.16, ez + toward_z * 0.16
    _box(emit, 'lamp_head', hx, hz, y - 0.17, y - 0.02, tx, tz, 0.16, 0.30, 'b+-')


def add_bench(emit, cx, cz, ux, uz, base, wood='gate_wood', metal='lamp_pole'):
    """Park bench: seat box, backrest and two metal side panels (16 triangles)."""
    wx, wz = -uz, ux
    _box(emit, wood, cx, cz, base + 0.40, base + 0.46, ux, uz, 0.85, 0.20, 'tlr+-')
    # Backrest on the -w side, leaning back a little.
    p0 = (cx - wx * 0.20 - ux * 0.85, base + 0.60, cz - wz * 0.20 - uz * 0.85)
    p1 = (cx - wx * 0.20 + ux * 0.85, base + 0.60, cz - wz * 0.20 + uz * 0.85)
    p2 = (cx - wx * 0.27 + ux * 0.85, base + 0.98, cz - wz * 0.27 + uz * 0.85)
    p3 = (cx - wx * 0.27 - ux * 0.85, base + 0.98, cz - wz * 0.27 - uz * 0.85)
    _quad(emit, wood, p0, p1, p2, p3)
    for along in (-0.70, 0.70):
        lx = cx + ux * along
        lz = cz + uz * along
        _quad(emit, metal,
              (lx - wx * 0.18, base - 0.05, lz - wz * 0.18),
              (lx + wx * 0.20, base - 0.05, lz + wz * 0.20),
              (lx + wx * 0.20, base + 0.41, lz + wz * 0.20),
              (lx - wx * 0.18, base + 0.41, lz - wz * 0.18))


def add_bin(emit, cx, cz, base, ux, uz):
    """Street litter bin: four walls and a dark top (10 triangles)."""
    _box(emit, 'gate_metal', cx, cz, base + 0.06, base + 0.78, ux, uz, 0.19, 0.19, 'lr+-')
    _box(emit, 'traffic_body', cx, cz, base + 0.78, base + 0.84, ux, uz, 0.20, 0.20, 'tlr+-')


def add_kiosk(emit, cx, cz, ux, uz, base, body, roof, sign):
    """Small street kiosk (2.5 x 2.0 x 2.7 m): walls, overhanging roof, glass and sign."""
    wx, wz = -uz, ux
    _box(emit, body, cx, cz, base - 0.05, base + 2.52, ux, uz, 1.25, 1.00, 'lr+-')
    _box(emit, roof, cx, cz, base + 2.52, base + 2.68, ux, uz, 1.38, 1.13, 'tblr+-')
    # Serving window and sign band on the +w front face.
    fx, fz = cx + wx * 1.015, cz + wz * 1.015
    p0 = (fx - ux * 0.72, base + 1.00, fz - uz * 0.72)
    p1 = (fx + ux * 0.72, base + 1.00, fz + uz * 0.72)
    p2 = (fx + ux * 0.72, base + 2.02, fz + uz * 0.72)
    p3 = (fx - ux * 0.72, base + 2.02, fz - uz * 0.72)
    _quad(emit, 'landmark_glass', p0, p1, p2, p3)
    sx, sz = cx + wx * 1.035, cz + wz * 1.035
    q0 = (sx - ux * 0.92, base + 2.08, sz - uz * 0.92)
    q1 = (sx + ux * 0.92, base + 2.08, sz + uz * 0.92)
    q2 = (sx + ux * 0.92, base + 2.44, sz + uz * 0.92)
    q3 = (sx - ux * 0.92, base + 2.44, sz - uz * 0.92)
    _quad(emit, sign, q0, q1, q2, q3)


def add_bus_stop(emit, cx, cz, ux, uz, base, frame='bus_shelter', glass='bus_glass'):
    """Bus shelter: roof, back and side glass, two rear posts and a bench inside.
    `ux, uz` runs along the shelter; w = (-uz, ux) points to the back (away from the road)."""
    _box(emit, frame, cx, cz, base + 2.42, base + 2.54, ux, uz, 1.85, 0.80, 'tblr+-')
    wx, wz = -uz, ux

    def world(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)

    # Back glass and kick panel.
    _quad(emit, glass, world(-1.62, 0.66, base + 0.55), world(1.62, 0.66, base + 0.55),
          world(1.62, 0.66, base + 2.35), world(-1.62, 0.66, base + 2.35))
    _quad(emit, frame, world(-1.62, 0.66, base + 0.04), world(1.62, 0.66, base + 0.04),
          world(1.62, 0.66, base + 0.55), world(-1.62, 0.66, base + 0.55))
    # Side glass panels at both ends.
    for a in (-1.62, 1.62):
        _quad(emit, glass, world(a, -0.62, base + 0.30), world(a, 0.66, base + 0.30),
              world(a, 0.66, base + 2.35), world(a, -0.62, base + 2.35))
    # Rear posts.
    for a in (-1.62, 1.62):
        px, pz = cx + ux * a + wx * 0.66, cz + uz * a + wz * 0.66
        add_tapered_prism(emit, frame, px, pz, base - 0.1, base + 2.44, 0.055, 0.05,
                          sides=3, rotation=0.4 + a)
    # Bench inside, facing the road (-w).
    bx, bz = cx + wx * 0.34, cz + wz * 0.34
    _box(emit, 'gate_wood', bx, bz, base + 0.40, base + 0.46, ux, uz, 1.15, 0.17, 'tlr+-')
    for along in (-0.9, 0.9):
        lx, lz = bx + ux * along, bz + uz * along
        _quad(emit, 'lamp_pole',
              (lx - wx * 0.15, base - 0.05, lz - wz * 0.15),
              (lx + wx * 0.15, base - 0.05, lz + wz * 0.15),
              (lx + wx * 0.15, base + 0.41, lz + wz * 0.15),
              (lx - wx * 0.15, base + 0.41, lz - wz * 0.15))
