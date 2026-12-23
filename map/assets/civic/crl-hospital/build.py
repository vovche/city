#!/usr/bin/env python3
"""Central district hospital (way/443081848): deterministic low-poly model -> model.glb + sha256.

WT-89 (customer, 2026-12-02): the wings are 2/3/3/5 storeys, not four single-storey white
wings; this is a deliberate departure from the procedural recipe of WT-78/WT-83.
WT-102 (operator photo of the yard facade, 2026-12-03): the long wing is two-tone plaster
(greyish upper storeys, dusty-pink ground storey, dark plinth) with a flat even parapet, a blind
stair projection with a raised parapet, a convex canopy, steps, a ramp and a brick flower-bed
curb on the yard side. The glazed stair tower with the cross stays on the street side.

Local frame: +x = the long axis of the OSM footprint (the generator's `church_axes` sign rule, so
+x points east), +y up, +z = the left normal of +x, origin at the OSM centroid on the ground
(`base` = the minimum sampled terrain under the footprint). The recipe is the procedural one of
the old landmarks_civic.py evaluated in world axes relative to that origin, with every
`ctx` query baked as constants; to_local() rotates it into the local frame.
No random(), no clocks, no paths outside this directory: the same interpreter writes the same bytes.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
NODE = 'bell-wt assets/civic/crl-hospital/build.py'

# Palette entries of map/generator/build_glb.py (name -> base colour, roughness, metallic).
PALETTE = {
    'door_wood': ((0.28, 0.15, 0.07), 0.85, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_plaster': ((0.78, 0.70, 0.55), 0.92, 0.0),
    'landmark_rose': ((0.82, 0.55, 0.52), 0.92, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
    'roof_gray': ((0.13, 0.13, 0.13), 0.90, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_brick': ((0.47, 0.21, 0.13), 0.95, 0.0),
    'fence_metal': ((0.42, 0.47, 0.50), 0.45, 0.80),
    'fence_concrete': ((0.68, 0.66, 0.60), 0.95, 0.0),
    'path': ((0.18, 0.15, 0.10), 0.96, 0.0),
}


groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


def _tri(mat, a, b, c, out=None):
    """Triangle whose right-hand normal points along `out` (when given)."""
    if out is not None:
        ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
        vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
        nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
        if nx * out[0] + ny * out[1] + nz * out[2] < 0:
            b, c = c, b
    tri(mat, a, b, c)


def _quad(mat, a, b, c, d, out=None):
    _tri(mat, a, b, c, out)
    _tri(mat, a, c, d, out)


def _box(mat, cx, cz, y0, y1, ux, uz, hl, hw, faces='tblr-+'):
    """Closed oriented box; `faces` picks 't'op, 'b'ottom, 'l'(-u), 'r'(+u), '-'(-w), '+'(+w)."""
    wx, wz = -uz, ux

    def p(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    b0, b1, b2, b3 = p(-hl, -hw, y0), p(-hl, hw, y0), p(hl, -hw, y0), p(hl, hw, y0)
    t0, t1, t2, t3 = p(-hl, -hw, y1), p(-hl, hw, y1), p(hl, -hw, y1), p(hl, hw, y1)
    if 't' in faces:
        _quad(mat, t0, t1, t3, t2, (0, 1, 0))
    if 'b' in faces:
        _quad(mat, b0, b2, b3, b1, (0, -1, 0))
    if 'l' in faces:
        _quad(mat, b0, b1, t1, t0, (-ux, 0, -uz))
    if 'r' in faces:
        _quad(mat, b2, b3, t3, t2, (ux, 0, uz))
    if '-' in faces:
        _quad(mat, b0, b2, t2, t0, (-wx, 0, -wz))
    if '+' in faces:
        _quad(mat, b1, b3, t3, t1, (wx, 0, wz))


def _hexa(mat, bot, top):
    """Hexahedron from two congruent 4-point loops (bottom, top) listed in the same order."""
    c = [sum(p[k] for p in bot + top) / 8.0 for k in range(3)]

    def face(pts):
        mid = [sum(p[k] for p in pts) / 4.0 - c[k] for k in range(3)]
        _quad(mat, pts[0], pts[1], pts[2], pts[3], mid)   # a convex solid: every face points away
    for i in range(4):
        face([bot[i], bot[(i + 1) % 4], top[(i + 1) % 4], top[i]])
    face(list(reversed(bot)))
    face(top)


def _plane(mat, px, pz, nx, nz, y0, y1, half_w, off=0.0):
    """Vertical quad facing (nx, nz), centred at (px, pz) pushed `off` along the normal."""
    rx, rz = nz, -nx
    x, z = px + nx * off, pz + nz * off
    _quad(mat, (x - rx * half_w, y0, z - rz * half_w), (x + rx * half_w, y0, z + rz * half_w),
          (x + rx * half_w, y1, z + rz * half_w), (x - rx * half_w, y1, z - rz * half_w),
          (nx, 0, nz))


def _window(frame, glass, px, pz, nx, nz, y0, w, h, off=0.0, pad=0.22):
    _plane(frame, px, pz, nx, nz, y0 - pad, y0 + h + pad, w / 2 + pad, off + 0.04)
    _plane(glass, px, pz, nx, nz, y0, y0 + h, w / 2, off + 0.09)


def _arched(frame, glass, px, pz, nx, nz, y0, w, h, off=0.0, steps=6):
    """Arched window: rectangle up to the springline plus a half-disc fan."""
    rx, rz = nz, -nx
    radius = w / 2
    spring = y0 + h - radius
    for mat, rr, o, pad in ((frame, radius + 0.2, off + 0.04, 0.2), (glass, radius, off + 0.09, 0.0)):
        x, z = px + nx * o, pz + nz * o
        base_y = y0 - pad
        _plane(mat, px, pz, nx, nz, base_y, spring, rr, o)
        centre = (x, spring, z)
        prev = (x + rx * rr, spring, z + rz * rr)
        for i in range(1, steps + 1):
            ang = math.pi * i / steps
            cur = (x + rx * rr * math.cos(ang), spring + rr * math.sin(ang),
                   z + rz * rr * math.cos(ang))
            _tri(mat, centre, prev, cur, (nx, 0, nz))
            prev = cur


def _bays(half_len, pitch, margin):
    count = max(1, int((2 * half_len - 2 * margin) / pitch) + 1)
    return [(i - (count - 1) / 2.0) * pitch for i in range(count)]


def _row(frame, glass, cx, cz, ux, uz, nx, nz, depth, bays, y0, w, h):
    for s in bays:
        _window(frame, glass, cx + ux * s + nx * depth, cz + uz * s + nz * depth,
                nx, nz, y0, w, h)


def add_frustum(material, cx, cz, y0, y1, r0, r1, sides=10):
    ring0 = [(cx + math.cos(2 * math.pi * i / sides) * r0, y0,
              cz + math.sin(2 * math.pi * i / sides) * r0) for i in range(sides)]
    ring1 = [(cx + math.cos(2 * math.pi * i / sides) * r1, y1,
              cz + math.sin(2 * math.pi * i / sides) * r1) for i in range(sides)]
    for i in range(sides):
        p0, p1 = ring0[i], ring0[(i + 1) % sides]
        q0, q1 = ring1[i], ring1[(i + 1) % sides]
        tri(material, p0, q0, q1)
        tri(material, p0, q1, p1)


# --- baked frame (OSM osm-okhtyrka-2adf5b0560; world axes relative to the centroid, y relative to the ground `base`) ---
PLACEMENT_X, PLACEMENT_Z = 96.28235445860896, -61.45871723885676        # OSM centroid, world metres
EX, EZ = 0.1363471031940632, -0.9906611264456617   # unit +x of the model in world axes (footprint long axis)
WINGS = {   # snapped corners of the four built wings, world x/z relative to the centroid
    'north': ((-5.464389749420235, 5.862110038903047), (8.874540568906482, 5.961626638494657), (23.10683531250146, -91.31032116136231), (7.338988289132587, -93.48862896167662)),
    'main': ((-21.672997149559265, 3.672744838459529), (28.260888104335294, 5.5193306388256715), (26.54050082775356, 18.058422238437394), (-23.109022893017894, 11.910507838874416)),
    'west': ((-20.172990061362597, -7.207736761411404), (-33.51665501300082, -9.021150361389893), (-41.713376211221686, 50.53400603846895), (-28.668290869539504, 52.303190038716245)),
    'east': ((9.009612297304116, 16.27818083884656), (-0.10417484603428306, 82.5120068389711), (12.78451165250597, 84.25907603895996), (21.97649821741534, 17.43920783905795)),
}
MRR = {     # _mrr_frame(quad): centre, long axis, half length, half width
    'north': (8.83049551084531, -42.79605942420054, 0.12781351850995726, -0.9917982176259971, 50.08616532826056, 7.958469878966368),
    'main': (2.5759326056585223, 8.714919238849916, 0.9924205803178482, 0.12288772014153983, 25.097579843867525, 6.327733516062355),
    'west': (-30.94318313629215, 21.663134638528668, 0.1363471031940702, -0.9906611264456608, 30.069734609140237, 6.733151921576571),
    'east': (10.936161685690564, 49.97560733901449, 0.13628024966660987, -0.990670325360968, 33.73742529764342, 6.503265136871758),
}
LOW = {     # _ground_min(quad) - 0.4 m, y relative to the ground `base`
    'north': -0.040760614842913157,
    'main': -0.04377309533529683,
    'west': -0.4776541674413366,
    'east': 0.33003362255276514,
}
PORTICO_E = 1                        # _toward_road(…, 'Петропавлівська'): +1/-1 end of the main block axis


LEVELS = {'main': 2, 'west': 3, 'east': 3, 'north': 5}   # storeys per wing (customer, 2026-12-02)
TOP = {'main': 8.5, 'west': 12.0, 'east': 12.0, 'north': 17.5}   # parapet top above the ground `base`
FLOOR, PLINTH, PARAPET = 3.3, 0.95, 0.55   # storey pitch, plinth height, parapet band
WALL = {k: TOP[k] - PARAPET for k in TOP}  # top of the wall proper
BRICK, TRIM, GLASS = 'landmark_plaster', 'landmark_trim', 'landmark_glass'


def _street_side(kind):
    """+1/-1: the long face of `kind` that faces the street (the side of the stair tower)."""
    return 1 if -MRR[kind][3] > 0 else -1


def _storeys(kind, base, pitch=3.4, w=1.5, h=2.0, skip=None):
    """A row of rectangular windows per storey on both long faces and on both ends; `skip(along,
    side, storey)` drops a long-face window (a door or a projection takes its place)."""
    cx, cz, ux, uz, hl, hw = MRR[kind]
    wx, wz = -uz, ux
    bays = _bays(hl, pitch, 3.0)
    for k in range(LEVELS[kind]):
        y0 = base + 1.7 + FLOOR * k
        for side in (1, -1):
            for s in bays:
                if skip is None or not skip(s, side, k):
                    _window(TRIM, GLASS, cx + ux * s + wx * side * hw, cz + uz * s + wz * side * hw,
                            wx * side, wz * side, y0, w, h)
        for end in (1, -1):
            _row(TRIM, GLASS, cx, cz, wx, wz, ux * end, uz * end, hl, _bays(hw, pitch, 2.4), y0, w, h)


def _parapet_pilasters(kind, base, every=2, sides=(1, -1)):
    """Flat-roof parapet decoration: a projection on the given long faces every `every` bays."""
    cx, cz, ux, uz, hl, hw = MRR[kind]
    wx, wz = -uz, ux
    bays = _bays(hl, 3.4, 3.0)
    joints = [(bays[i] + bays[i + 1]) / 2.0 for i in range(every - 1, len(bays) - 1, every)]
    for s in joints:
        for side in sides:
            _box(TRIM, cx + ux * s + wx * side * (hw + 0.08), cz + uz * s + wz * side * (hw + 0.08),
                 base + WALL[kind] - 0.55, base + TOP[kind] + 0.25, ux, uz, 0.35, 0.18, 'tlr+-')


def _stair_tower(base):
    """Glazed stair tower on the street facade of the long wing: arched windows per storey,
    an entrance with a canopy and a red cross on top."""
    cx, cz, ux, uz, hl, hw = MRR['north']
    wx, wz = -uz, ux
    side = 1 if wx > 0 else -1                 # the street (east) side
    nx, nz = wx * side, wz * side
    s = hl * 0.15                              # a little off the wing centre
    low = LOW['north']
    top = base + TOP['north']

    def at(a, d):
        return cx + ux * a + nx * d, cz + uz * a + nz * d
    half_w, d_in, d_out = 3.2, hw - 0.2, hw + 1.2   # tower: 6.4 m wide, it projects 1.2 m
    d_mid = (d_in + d_out) / 2.0
    half_d = (d_out - d_in) / 2.0
    px, pz = at(s, d_mid)
    _box(GLASS, px, pz, low, top, ux, uz, half_w - 0.2, half_d, 'tr+-')
    # White frame: corner pilasters, a band under every storey, a cap.
    for a in (s - half_w + 0.1, s + half_w - 0.1):
        x, z = at(a, d_mid)
        _box(TRIM, x, z, low, top + 0.3, ux, uz, 0.2, half_d + 0.05, 'tlr+-')
    for k in range(LEVELS['north'] + 1):
        y = base + PLINTH + FLOOR * k - 0.25
        _box(TRIM, px, pz, y, y + 0.25, ux, uz, half_w, half_d + 0.05, 't+-')
    _box(TRIM, px, pz, top, top + 0.3, ux, uz, half_w + 0.1, half_d + 0.1, 'tblr+-')
    # Arched windows, three per storey, on the outer face.
    fx, fz = at(s, d_out)
    for k in range(LEVELS['north']):
        for a in (-2.0, 0.0, 2.0):
            _arched(TRIM, GLASS, fx + ux * a, fz + uz * a, nx, nz, base + 1.15 + FLOOR * k, 1.5, 2.45, 0.02)
    # Entrance: door, canopy on the canopy line, one step.
    _plane(TRIM, fx, fz, nx, nz, base + 0.3, base + 3.0, 1.2, 0.03)
    _plane('door_wood', fx, fz, nx, nz, base + 0.3, base + 2.85, 1.0, 0.08)
    x, z = at(s, d_out + 1.0)
    _box('landmark_roof_dark', x, z, base + 3.3, base + 3.55, ux, uz, 3.0, 1.0, 'tblr+-')
    x, z = at(s, d_out + 0.6)
    _box(TRIM, x, z, low, base + 0.3, ux, uz, 3.0, 0.6, 'tlr+-')
    # Red cross above the cap.
    x, z = at(s, d_mid)
    y = top + 0.3
    _box('landmark_rose', x, z, y, y + 3.0, ux, uz, 0.16, 0.16, 'tlr+-')
    _box('landmark_rose', x, z, y + 1.8, y + 2.12, ux, uz, 0.9, 0.16, 'tlr+-')


YARD_UPPER, YARD_LOWER, PLINTH_MAT = 'landmark_stone', 'landmark_rose', 'landmark_brick'
YARD_S = 0.15      # stair-core axis as a fraction of hl: the street tower and the yard projection


def _yard_projection(base):
    """The blind stair projection on the yard facade of the long wing (WT-102): 3 m wide, 0.8 m
    proud, full height, with the parapet raised 1.5 m; a convex canopy on thin posts, two doors,
    steps and a ramp with metal rails, a brick flower-bed curb. Returns the window bays that the
    projection and the second door replace on the ground storey."""
    cx, cz, ux, uz, hl, hw = MRR['north']
    wx, wz = -uz, ux
    side = -_street_side('north')
    nx, nz = wx * side, wz * side                 # the yard normal, away from the building
    low, wall, top = LOW['north'], base + WALL['north'], base + TOP['north']
    bays = _bays(hl, 3.4, 3.0)
    s = min(bays, key=lambda b: abs(b - hl * YARD_S))
    s_door = min((b for b in bays if b > s + 2.0), key=lambda b: abs(b - s - 3.4))

    def at(a, d):
        return cx + ux * a + nx * d, cz + uz * a + nz * d

    # --- projection: 3 m wide, from 0.2 m inside the wall to 0.8 m proud; a 2 m cap 1.5 m up ---
    half_w, half_d, d_mid = 1.5, 0.5, hw + 0.3
    px, pz = at(s, d_mid)
    split = base + PLINTH + FLOOR
    _box(YARD_LOWER, px, pz, low, split, ux, uz, half_w, half_d, 'tlr+-')
    _box(YARD_UPPER, px, pz, split, top + 0.5, ux, uz, half_w, half_d, 'tlr+-')
    _box(YARD_UPPER, px, pz, top + 0.5, top + 1.5, ux, uz, half_w - 0.5, half_d, 'tlr+-')
    # --- landing (0.95 m = the plinth) and two doors: one in the projection, one in the wall ---
    d_land = hw + 3.0
    px, pz = at(s + 0.5, (hw + d_land) / 2)
    _box('fence_concrete', px, pz, low, base + PLINTH, ux, uz, 5.5, (d_land - hw) / 2, 't-lr')
    fx, fz = at(s, hw + 0.8)
    _plane(TRIM, fx, fz, nx, nz, base + PLINTH, base + PLINTH + 2.15, 1.25, 0.03)
    _plane('door_wood', fx, fz, nx, nz, base + PLINTH, base + PLINTH + 2.05, 1.1, 0.08)
    fx, fz = at(s_door, hw)
    _plane(TRIM, fx, fz, nx, nz, base + PLINTH, base + PLINTH + 2.15, 1.0, 0.03)
    _plane('door_wood', fx, fz, nx, nz, base + PLINTH, base + PLINTH + 2.05, 0.85, 0.08)
    # --- 7 steps, 8 m wide, 0.3 m treads, in front of the landing ---
    steps, rise, tread = 7, PLINTH / 7.0, 0.3
    for k in range(steps):
        d0 = d_land + tread * k
        px, pz = at(s, d0 + tread / 2)
        _box('fence_concrete', px, pz, low, base + PLINTH - rise * (k + 1), ux, uz, 4.0, tread / 2, 't-lr')

    def rail(p0, p1, y0, y1):
        """Handrail along p0 -> p1 (ground points) from y0 to y1: a sloped bar 0.95 m up, two posts."""
        r = 0.03
        def loop(x, y, z):
            return [(x + nx * dn, y + 0.95 + dy, z + nz * dn) for dn, dy in ((-r, -r), (r, -r), (r, r), (-r, r))]
        _hexa('fence_metal', loop(p0[0], y0, p0[1]), loop(p1[0], y1, p1[1]))
        for t in (0.12, 0.88):
            x, z, y = p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, y0 + (y1 - y0) * t
            _box('fence_metal', x, z, y - 0.05, y + 0.95, ux, uz, 0.04, 0.04, 'tlr+-')

    for a in (s - 4.1, s + 4.1):                 # stair rails, just outside the steps
        rail(at(a, d_land), at(a, d_land + tread * steps), base + PLINTH, base + PLINTH - rise * (steps - 1))
    # --- ramp on the +u side of the landing: 1.6 m wide, 7.6 m long (1:8), rails both sides ---
    a0, a1, d_ramp, length = s + 5.5, s + 5.5 + 7.6, (hw + d_land) / 2, 7.6

    def ramp_y(a):
        return base + PLINTH * (a1 - a) / length

    for a_, b_ in ((d_ramp - 0.8, d_ramp - 0.95), (d_ramp + 0.8, d_ramp + 0.95)):
        rail(at(a0, b_), at(a1, b_), base + PLINTH, base)
    bot = [at(a0, d_ramp - 0.8) + (ramp_y(a0) - 0.15,), at(a1, d_ramp - 0.8) + (base - 0.15,),
           at(a1, d_ramp + 0.8) + (base - 0.15,), at(a0, d_ramp + 0.8) + (ramp_y(a0) - 0.15,)]
    top_pts = [(x, y + 0.15, z) for x, y, z in bot]
    _hexa('fence_concrete', bot, top_pts)
    # --- canopy: 10 x 4 m slab 3.6 m up on six thin posts, with a convex (arc) roof in the middle ---
    d0, d1, y_c = hw + 1.5, hw + 5.5, base + 3.6
    for a, d in ((s - 4.7, d1 - 0.15), (s - 1.6, d1 - 0.15), (s + 1.6, d1 - 0.15), (s + 4.7, d1 - 0.15),
                 (s - 4.7, d0 + 0.35), (s + 4.7, d0 + 0.35)):
        x, z = at(a, d)
        _box('fence_metal', x, z, base + PLINTH if d < d_land else low, y_c, ux, uz, 0.08, 0.08, 'tlr+-')
    px, pz = at(s, (d0 + d1) / 2)
    _box('landmark_roof_dark', px, pz, y_c, y_c + 0.15, ux, uz, 5.0, 2.0, 'tblr-+')
    seg, half_v, rise_v = 6, 2.2, 1.0
    def vpt(a, d, up):
        x, z = at(a, d)
        return (x, y_c + 0.15 + up, z)
    prev = None
    for i in range(seg + 1):
        t = -1.0 + 2.0 * i / seg
        cur = (vpt(s + t * half_v, d0 + 0.1, rise_v * (1 - t * t) ** 0.5),
               vpt(s + t * half_v, d1 - 0.1, rise_v * (1 - t * t) ** 0.5))
        if prev is not None:
            _quad(TRIM, prev[0], prev[1], cur[1], cur[0], (0, 1, 0))
        prev = cur
    for d, out in ((d1 - 0.1, (nx, 0, nz)), (d0 + 0.1, (-nx, 0, -nz))):
        centre = vpt(s, d, 0.0)
        prev = vpt(s - half_v, d, 0.0)
        for i in range(1, seg + 1):
            t = -1.0 + 2.0 * i / seg
            cur = vpt(s + t * half_v, d, rise_v * (1 - t * t) ** 0.5)
            _tri(TRIM, centre, prev, cur, out)
            prev = cur
    # --- flower bed with a low brick curb on the -u side of the landing ---
    a_c, d_c = s - 8.2, hw + 1.4
    for da, dd, la, ld in ((0.0, -1.1, 2.5, 0.12), (0.0, 1.1, 2.5, 0.12),
                           (-2.5, 0.0, 0.12, 1.0), (2.5, 0.0, 0.12, 1.0)):
        x, z = at(a_c + da, d_c + dd)
        _box('landmark_brick', x, z, low, base + 0.3, ux, uz, la, ld, 'tlr')
    def bed_corner(da, dd):
        x, z = at(a_c + da, d_c + dd)
        return (x, base + 0.22, z)
    _quad('path', bed_corner(-2.4, -1.0), bed_corner(2.4, -1.0),
          bed_corner(2.4, 1.0), bed_corner(-2.4, 1.0), (0, 1, 0))
    return s, s_door, side, nx, nz


def _wing(kind, base):
    """A multi-storey wing: walls on a plinth, a window grid (a row per storey), string courses,
    a flat roof with a parapet. The long wing (WT-102) is two-tone plaster with an even parapet."""
    cx, cz, ux, uz, hl, hw = MRR[kind]
    low = LOW[kind]
    wall, top = base + WALL[kind], base + TOP[kind]
    long_wing = kind == 'north'
    plinth, upper = (PLINTH_MAT, YARD_UPPER) if long_wing else (TRIM, BRICK)
    _box(plinth, cx, cz, low, base + PLINTH, ux, uz, hl + 0.12, hw + 0.12, 'tlr-+')
    if long_wing:
        split = base + PLINTH + FLOOR
        _box(YARD_LOWER, cx, cz, base + PLINTH, split, ux, uz, hl, hw, 'lr-+')      # ground storey
        _box(upper, cx, cz, split, wall, ux, uz, hl, hw, 'lr-+')
    else:
        _box(BRICK, cx, cz, base + PLINTH, wall, ux, uz, hl, hw, 'lr-+')
    for k in range(1, LEVELS[kind] * (0 if long_wing else 1)):   # string course between the storeys
        y = base + PLINTH + FLOOR * k - 0.06
        _box(TRIM, cx, cz, y, y + 0.12, ux, uz, hl + 0.05, hw + 0.05, 'lr-+')
    if not long_wing:
        _box(TRIM, cx, cz, wall - 0.35, wall + 0.12, ux, uz, hl + 0.3, hw + 0.3, 'blr-+')   # cornice
    _box('landmark_roof_dark', cx, cz, wall + 0.12, wall + 0.2, ux, uz, hl + 0.3, hw + 0.3, 't')
    _box(upper, cx, cz, wall + 0.2, top, ux, uz, hl + 0.12, hw + 0.12, 'blr-+')         # parapet
    skip = None
    if long_wing:
        s, s_door, side, nx, nz = _yard_projection(base)
        skip = lambda b, sd, k: sd == side and k == 0 and (abs(b - s) < 1.6 or abs(b - s_door) < 0.9)
        cx2, cz2, ux2, uz2, hl2, hw2 = MRR[kind]
        for b in _bays(hl2, 3.4, 3.0)[1::3]:      # 0.8 m vent grilles over every third pier
            x, z = cx2 + ux2 * (b + 1.7) + nx * (hw2 + 0.12), cz2 + uz2 * (b + 1.7) + nz * (hw2 + 0.12)
            _plane('landmark_roof_dark', x, z, nx, nz, wall - 0.15, wall + 0.65, 0.4, 0.03)
    _storeys(kind, base, skip=skip)
    if long_wing:
        _parapet_pilasters(kind, base, sides=(_street_side(kind),))
        _stair_tower(base)
    return TOP[kind]


def _portico_block(base, others=()):
    """The main block along the street: two storeys, flat roof with a parapet, the 4-column
    Tuscan portico with a pediment and arched windows (refs/01.jpg)."""
    cx, cz, ux, uz, hl, hw = MRR['main']
    e = PORTICO_E
    ux, uz = ux * e, uz * e                   # u now points at the street end
    wx, wz = -uz, ux
    low = LOW['main']
    wall, top = base + WALL['main'], base + TOP['main']
    _box(TRIM, cx, cz, low, base + PLINTH, ux, uz, hl + 0.12, hw + 0.12, 'tlr-+')
    _box(BRICK, cx, cz, base + PLINTH, wall, ux, uz, hl, hw, 'lr-+')
    _box(TRIM, cx, cz, base + PLINTH + FLOOR - 0.06, base + PLINTH + FLOOR + 0.06, ux, uz,
         hl + 0.05, hw + 0.05, 'lr-+')         # string course between the storeys
    _box(TRIM, cx, cz, wall - 0.35, wall + 0.12, ux, uz, hl + 0.32, hw + 0.32, 'blr-+')
    _box('landmark_roof_dark', cx, cz, wall + 0.12, wall + 0.2, ux, uz, hl + 0.32, hw + 0.32, 't')
    _box(TRIM, cx, cz, wall + 0.2, top, ux, uz, hl + 0.12, hw + 0.12, 'blr-+')   # parapet / attic
    # Long faces: two rows of rectangular windows with white surrounds; none where another wing joins.
    gaps = {1: [], -1: []}
    for kind in others:
        ox, oz = MRR[kind][:2]
        lateral = (ox - cx) * wx + (oz - cz) * wz
        if abs(lateral) < hw:
            continue
        along = [(x - cx) * ux + (z - cz) * uz for x, z in WINGS[kind]]
        gaps[1 if lateral > 0 else -1].append((min(along) - 1.2, max(along) + 1.2))
    for side in (1, -1):
        bays = [b for b in _bays(hl - 4.0, 4.2, 2.5)
                if not any(lo <= b <= hi for lo, hi in gaps[side])]
        _row(TRIM, GLASS, cx, cz, ux, uz, wx * side, wz * side, hw, bays, base + 1.75, 1.35, 2.5)
        _row(TRIM, GLASS, cx, cz, ux, uz, wx * side, wz * side, hw, bays, base + 1.75 + FLOOR, 1.35, 2.1)
    for y0, h in ((base + 1.75, 2.5), (base + 1.75 + FLOOR, 2.1)):
        _row(TRIM, GLASS, cx, cz, wx, wz, -ux, -uz, hl, _bays(hw, 3.6, 2.8), y0, 1.3, h)
    # --- portico on the +u end wall ---
    ex, ez = cx + ux * hl, cz + uz * hl       # centre of the end wall
    pw, depth = hw - 0.25, 4.6
    def at(s, d):
        return ex + wx * s + ux * d, ez + wz * s + uz * d
    # steps + stylobate
    px, pz = at(0, (depth + 1.4) / 2)
    _box(TRIM, px, pz, low, base + 0.28, ux, uz, (depth + 1.4) / 2, pw + 1.0, 'tlr-+')
    px, pz = at(0, (depth + 0.4) / 2)
    _box(TRIM, px, pz, low, base + 0.55, ux, uz, (depth + 0.4) / 2, pw + 0.6, 'tlr-+')
    col_h = 4.35
    for s in (-pw + 0.45, -pw / 3.0, pw / 3.0, pw - 0.45):
        x, z = at(s, depth - 0.55)
        _box(TRIM, x, z, base + 0.55, base + 0.85, ux, uz, 0.5, 0.5, 'tlr-+')
        add_frustum(TRIM, x, z, base + 0.85, base + 0.55 + col_h - 0.3, 0.40, 0.31, 8)
        _box(TRIM, x, z, base + 0.55 + col_h - 0.3, base + 0.55 + col_h, ux, uz, 0.46, 0.46, 'tlr-+')
    y_ent = base + 0.55 + col_h               # entablature
    px, pz = at(0, depth / 2 + 0.1)
    _box(TRIM, px, pz, y_ent, y_ent + 0.95, ux, uz, depth / 2 + 0.1, pw + 0.5, 'tblr-+')
    # Triangular pediment: tympanum + two roof slopes.
    rise = 1.9
    y_p = y_ent + 0.95
    x0, z0 = at(0, depth + 0.2)
    xb, zb = at(0, 0.0)
    ox, oz = ux, uz
    half = pw + 0.5
    a = (x0 - wx * half, y_p, z0 - wz * half)
    b = (x0 + wx * half, y_p, z0 + wz * half)
    apex = (x0, y_p + rise, z0)
    _tri(TRIM, a, b, apex, (ox, 0, oz))
    a2 = (xb - wx * half, y_p, zb - wz * half)
    b2 = (xb + wx * half, y_p, zb + wz * half)
    apex2 = (xb, y_p + rise, zb)
    _quad('roof_gray', a, apex, apex2, a2, (-wx, 1.2, -wz))
    _quad('roof_gray', b, b2, apex2, apex, (wx, 1.2, wz))
    # Arched windows and the door on the portico back wall.
    for s in (-pw * 0.62, pw * 0.62):
        x, z = at(s, 0.0)
        _arched(TRIM, GLASS, x, z, ux, uz, base + 1.45, 1.7, 3.3)
    x, z = at(0, 0.0)
    _plane(TRIM, x, z, ux, uz, base + 0.55, base + 3.2, 1.0, 0.04)
    _plane('door_wood', x, z, ux, uz, base + 0.55, base + 3.05, 0.85, 0.09)
    _row(TRIM, GLASS, cx, cz, ux, uz, ux, uz, hl, (-pw * 0.62, 0.0, pw * 0.62),
         base + 1.75 + FLOOR, 1.3, 2.1)        # second row above the portico
    return TOP['main']


def hospital():
    """The district hospital: the long 5-storey north wing, two 3-storey side wings and the
    2-storey portico block along the street."""
    base = 0.0                     # ground `base` = minimum sampled terrain under the footprint
    top = base
    for kind in ('north', 'west', 'east'):
        top = max(top, _wing(kind, base))
    top = max(top, _portico_block(base, ('north', 'east', 'west')))
    return top

def to_local(mats):
    """World-axis frame (x, z relative to the OSM centroid, y relative to the ground `base`) ->
    the asset frame: rotate by -yaw so that +x is the footprint's long axis (EX, EZ)."""
    out = {}
    for name, tris in mats.items():
        out[name] = [tuple((EX * x + EZ * z, y, -EZ * x + EX * z) for x, y, z in tri) for tri in tris]
    return out

def model():
    groups.clear()
    top = hospital()
    assert abs(top - TOP['north']) < 1e-9, top   # the tallest wing
    return {name: list(tris) for name, tris in sorted(to_local(groups).items())}


def flat_normal(a, b, c):
    ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
    vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
    nx, ny, nz = uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx
    length = math.sqrt(nx * nx + ny * ny + nz * nz)
    return (0.0, 1.0, 0.0) if length < 1e-12 else (nx / length, ny / length, nz / length)


def pad4(data, fill=b'\0'):
    return data + fill * ((-len(data)) % 4)


def write_glb(mats, node_name):
    """Minimal glTF 2.0: one node/mesh, one primitive per material, flat normals, no textures."""
    binary = bytearray()
    views, accessors, primitives, materials = [], [], [], []
    for name, tris in mats.items():
        pos = bytearray()
        nrm = bytearray()
        idx = bytearray()
        lo = [1e30] * 3
        hi = [-1e30] * 3
        for t, (a, b, c) in enumerate(tris):
            n = flat_normal(a, b, c)
            for v in (a, b, c):
                pos += struct.pack('<3f', *v)
                nrm += struct.pack('<3f', *n)
                for k in range(3):
                    lo[k] = min(lo[k], v[k])
                    hi[k] = max(hi[k], v[k])
            idx += struct.pack('<3I', 3 * t, 3 * t + 1, 3 * t + 2)
        first = len(accessors)
        for data, target in ((pos, 34962), (nrm, 34962), (idx, 34963)):
            binary += b'\0' * ((-len(binary)) % 4)
            views.append({'buffer': 0, 'byteOffset': len(binary), 'byteLength': len(data), 'target': target})
            binary += data
        count = 3 * len(tris)
        accessors.append({'bufferView': len(views) - 3, 'componentType': 5126, 'count': count,
                          'type': 'VEC3', 'min': [round(v, 6) for v in lo], 'max': [round(v, 6) for v in hi]})
        accessors.append({'bufferView': len(views) - 2, 'componentType': 5126, 'count': count, 'type': 'VEC3'})
        accessors.append({'bufferView': len(views) - 1, 'componentType': 5125, 'count': count, 'type': 'SCALAR'})
        color, rough, metal = PALETTE[name]
        materials.append({'name': name, 'pbrMetallicRoughness': {
            'baseColorFactor': [*color, 1.0], 'metallicFactor': metal, 'roughnessFactor': rough}})
        primitives.append({'attributes': {'POSITION': first, 'NORMAL': first + 1}, 'indices': first + 2,
                           'material': len(materials) - 1, 'mode': 4})
    doc = {
        'asset': {'version': '2.0', 'generator': NODE},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'name': node_name, 'mesh': 0}],
        'meshes': [{'name': node_name, 'primitives': primitives}],
        'materials': materials, 'accessors': accessors, 'bufferViews': views,
        'buffers': [{'byteLength': len(binary)}],
    }
    js = pad4(json.dumps(doc, separators=(',', ':'), sort_keys=True).encode(), b' ')
    bn = pad4(bytes(binary))
    total = 12 + 8 + len(js) + 8 + len(bn)
    return (struct.pack('<III', 0x46546C67, 2, total) + struct.pack('<II', len(js), 0x4E4F534A) + js
            + struct.pack('<II', len(bn), 0x004E4942) + bn)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=HERE / 'model.glb')
    parser.add_argument('--no-write-hash', action='store_true', help='do not update asset.json model.sha256')
    args = parser.parse_args()
    meta_path = HERE / 'asset.json'
    meta = json.loads(meta_path.read_text(encoding='utf-8'))
    mats = model()
    glb = write_glb(mats, f"static/asset/{meta['id']}")
    args.out.write_bytes(glb)
    digest = hashlib.sha256(glb).hexdigest()
    triangles = sum(len(t) for t in mats.values())
    if args.out.resolve() == (HERE / 'model.glb').resolve() and not args.no_write_hash:
        meta['model']['sha256'] = digest
        meta['model']['triangles'] = triangles
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
    print(json.dumps({'out': str(args.out), 'sha256': digest, 'triangles': triangles, 'bytes': len(glb),
                      'materials': {k: len(v) for k, v in mats.items()}}))


if __name__ == '__main__':
    main()
