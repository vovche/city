#!/usr/bin/env python3
"""District house of culture (way/446587998): deterministic low-poly model -> model.glb.

Local frame: +x = the long axis of the OSM outline, +y up, +z = the left normal of +x, origin at
the OSM centroid on the ground (y = 0). The world integrator rotates/translates it
(assets.resolve_placement: yaw = atan2 of the outline axis + placement.yaw, y = terrain base).
No random(), no clocks: the same interpreter writes the same bytes.

Shapes follow the photo references in refs/ (Commons, Winout96, CC BY 4.0, 2015); see notes.md
for what each file shows and what is an assumption.

Usage: python3 build.py [--out model.glb] [--no-write-hash]
"""
import argparse
import hashlib
import json
import math
import struct
from pathlib import Path

HERE = Path(__file__).resolve().parent
GENERATOR = 'bell-wt assets/civic/culture-house/build.py'

# Palette entries of map/generator/build_glb.py (name -> sRGB-ish base colour, roughness, metallic).
PALETTE = {
    'shop_sign': ((0.92, 0.90, 0.82), 0.85, 0.0),
    'landmark_glass': ((0.20, 0.27, 0.34), 0.08, 0.05),
    'landmark_rose': ((0.82, 0.55, 0.52), 0.92, 0.0),
    'landmark_roof_dark': ((0.12, 0.14, 0.15), 0.90, 0.0),
    'landmark_stone': ((0.55, 0.53, 0.48), 0.93, 0.0),
    'landmark_trim': ((0.89, 0.86, 0.78), 0.90, 0.0),
    'roof_red': ((0.26, 0.07, 0.045), 0.90, 0.0),
    'roof_gray': ((0.13, 0.13, 0.13), 0.90, 0.0),
    'roof_brown': ((0.17, 0.09, 0.05), 0.90, 0.0),
    'door_wood': ((0.28, 0.15, 0.07), 0.90, 0.0),
    'plate_blue': ((0.10, 0.24, 0.44), 0.80, 0.0),
    'balcony_rail': ((0.17, 0.19, 0.21), 0.70, 0.0),
    'chimney_brick': ((0.34, 0.16, 0.10), 0.90, 0.0),
}

groups = {}


def tri(material, a, b, c):
    groups.setdefault(material, []).append((a, b, c))


def tri_out(material, a, b, c, centre):
    """Triangle wound so its flat normal points away from `centre` (lit outward faces)."""
    n = flat_normal(a, b, c)
    if sum(n[k] * ((a[k] + b[k] + c[k]) / 3.0 - centre[k]) for k in range(3)) < 0.0:
        b, c = c, b
    tri(material, a, b, c)


OBOX_ALL = 'tblr+-'


def obox(material, cx, cz, y0, y1, ux, uz, half_len, half_wid, faces=OBOX_ALL):
    wx, wz = -uz, ux

    def corner(a, b, y):
        return (cx + ux * a + wx * b, y, cz + uz * a + wz * b)
    b0 = corner(-half_len, -half_wid, y0)
    b1 = corner(-half_len, half_wid, y0)
    b2 = corner(half_len, -half_wid, y0)
    b3 = corner(half_len, half_wid, y0)
    t0 = corner(-half_len, -half_wid, y1)
    t1 = corner(-half_len, half_wid, y1)
    t2 = corner(half_len, -half_wid, y1)
    t3 = corner(half_len, half_wid, y1)
    centre = (cx, (y0 + y1) / 2.0, cz)
    if 'b' in faces:
        tri_out(material, b0, b2, b1, centre)
        tri_out(material, b1, b2, b3, centre)
    if 't' in faces:
        tri_out(material, t0, t1, t2, centre)
        tri_out(material, t1, t3, t2, centre)
    for tag, p0, p1, q0, q1 in (('l', b0, b1, t0, t1), ('r', b2, b3, t2, t3),
                                ('-', b0, b2, t0, t2), ('+', b1, b3, t1, t3)):
        if tag in faces:
            tri_out(material, p0, p1, q0, centre)
            tri_out(material, p1, q1, q0, centre)


def pediment(material, cx, cz, y, ux, uz, nx, nz, half_w, rise, depth=0.18):
    a = (cx - ux * half_w + nx * depth, y, cz - uz * half_w + nz * depth)
    b = (cx + ux * half_w + nx * depth, y, cz + uz * half_w + nz * depth)
    apex = (cx + nx * depth, y + rise, cz + nz * depth)
    tri(material, a, b, apex)
    tri(material, b, a, apex)


def octaprism(material, cx, cz, y0, y1, r):
    """Eight-sided shaft (the portico columns read as round in refs/01-02)."""
    ring = [(cx + r * math.cos(k * math.pi / 4), cz + r * math.sin(k * math.pi / 4)) for k in range(8)]
    centre = (cx, (y0 + y1) / 2.0, cz)
    for k in range(8):
        a, b = ring[k], ring[(k + 1) % 8]
        tri_out(material, (a[0], y0, a[1]), (b[0], y0, b[1]), (a[0], y1, a[1]), centre)
        tri_out(material, (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), centre)
    for k in range(1, 7):
        tri_out(material, (ring[0][0], y1, ring[0][1]), (ring[k][0], y1, ring[k][1]),
                (ring[k + 1][0], y1, ring[k + 1][1]), centre)
        tri_out(material, (ring[0][0], y0, ring[0][1]), (ring[k][0], y0, ring[k][1]),
                (ring[k + 1][0], y0, ring[k + 1][1]), centre)


class Frame:
    """A wall plane: s runs along the wall (axis u), d points out of the wall (normal f)."""

    def __init__(self, cx, cz, ux, uz, fx, fz):
        self.cx, self.cz, self.ux, self.uz, self.fx, self.fz = cx, cz, ux, uz, fx, fz

    def p(self, s, d, y=0.0):
        return (self.cx + self.ux * s + self.fx * d, y, self.cz + self.uz * s + self.fz * d)

    def box(self, material, s, d, y0, y1, half_s, half_d, faces=OBOX_ALL):
        px, _, pz = self.p(s, d)
        obox(material, px, pz, y0, y1, self.ux, self.uz, half_s, half_d, faces)

    def relief(self, material, s, d_front, y0, y1, half_s, thick=0.2):
        """A slab whose front face sits at d_front, the rest sunk into the wall."""
        self.box(material, s, d_front - thick / 2.0, y0, y1, half_s, thick / 2.0)

    def face(self, material, a, b, c):
        n = flat_normal(a, b, c)
        if n[0] * self.fx + n[2] * self.fz < 0.0:
            b, c = c, b
        tri(material, a, b, c)

    def fan(self, material, s, d, yc, r, n=4, full=False):
        """Flat half-disc (or disc) on the wall plane, springing line at yc."""
        c = self.p(s, d, yc)
        sweep = 2.0 * math.pi if full else math.pi
        pts = [self.p(s + r * math.cos(sweep * k / n), d, yc + r * math.sin(sweep * k / n))
               for k in range(n + 1)]
        for k in range(n):
            self.face(material, c, pts[k], pts[k + 1])

    def window(self, s, d_wall, y0, w, h):
        self.relief('landmark_trim', s, d_wall + 0.10, y0, y0 + h, w / 2.0 + 0.09, 0.2)
        self.relief('landmark_glass', s, d_wall + 0.14, y0 + 0.10, y0 + h - 0.10, w / 2.0 - 0.05, 0.16)

    def gable(self, material, s, d, y, half_w, rise, depth=0.1):
        px, _, pz = self.p(s, d)
        pediment(material, px, pz, y, self.ux, self.uz, self.fx, self.fz, half_w, rise, depth)


# OSM way/446587998: the MRR is 18.292 x 12.134 m (half sizes, long axis x 12.13 m across).
LONG_HL, LONG_HW = 18.292, 12.134

# Levels (m above ground); proportions of refs/01.jpg mapped onto the 24.3 m facade width.
PLINTH_TOP = 0.35
MID_CORNICE = (5.1, 5.35)                 # floor cornice
TOP_CORNICE = (9.5, 9.8)                  # main cornice, all around the main block
PARAPET_TOP = 10.3
ROOF_RIDGE = 12.0                         # ridge along z between the two shaped end gables
PLINTH_DEPTH = 3.0                        # stone socle below y = 0: the integrator lifts the model onto
                                          # the highest ground under it and the socle meets the low side
MAIN_BACK = -3.0                          # x where the main block ends and the hall annex starts
# White risalit and its stepped attic (refs/01).
RIS_HALF = 4.9
RIS_OUT = 0.35
RIS_TOP = 11.3
RIS_CORNICE = (11.3, 11.6)
ATTIC_A = (11.6, 12.2)
ATTIC_B = (12.2, 12.7)
ATTIC_APEX = 13.25
RIS_BAYS = (-1.35, 0.0, 1.35)
ARCH_HALF = 2.1
ARCH_SPRING = 8.8
# Portico (refs/01): four round columns, entablature with the name plate; no pediment, no steps.
PORTICO_ENT = (4.1, 4.9)
PORTICO_HALF = 4.3
PORTICO_LANDING = 0.15                    # stone landing the columns stand on (the street falls ~0.8 m)
COLUMN_R = 0.33
COLUMN_D = 1.3
COLUMN_BAYS = (-3.25, -1.15, 1.15, 3.25)
# Balustraded balcony over the portico (refs/01).
BALCONY_Y = 5.5
BALCONY_SLAB = 0.15
BALCONY_HALF = 3.7
BALCONY_OUT = 2.05
BALUSTRADE_H = 1.05
# Wings and end walls: two window floors plus a small frieze window.
GROUND_WINDOW = (1.3, 1.25, 2.1)          # y0, width, height
UPPER_WINDOW = (5.85, 1.25, 1.6)
SMALL_WINDOW = (8.55, 1.3, 0.5)
WING_BAYS = (6.3, 10.3)                   # mirrored
WING_STRIPS = (8.3, 11.7)                 # mirrored
# Hall annex (refs/03): lower volume, arched windows.
ANNEX_TOP = 8.6
ANNEX_BAYS = (-1.0, 2.0, 5.0, 8.0, 11.0, 14.0)   # x positions along the annex
# Rear stage fly tower: on no photo, kept from the previous recipe (assumption).
TOWER_TOP = 14.6


def culture_house_primitives(cx, cz, ux, uz, hl, hw, base):
    """Return (primitives, top); u = module axis (z), the street facade has normal -x at d = +hw."""
    F = Frame(cx, cz, ux, uz, -1.0, 0.0)          # street facade, normal -x
    B = Frame(cx, cz, ux, uz, 1.0, 0.0)           # rear, normal +x, s = z
    EP = Frame(cx, cz, -1.0, 0.0, ux, uz)         # +z end, s = -x (refs/03)
    EN = Frame(cx, cz, -1.0, 0.0, -ux, -uz)       # -z end, s = -x (assumption)
    SP = Frame(cx, cz, 1.0, 0.0, ux, uz)          # +z side of the annex, s = x (refs/03)
    SN = Frame(cx, cz, 1.0, 0.0, -ux, -uz)        # -z side, s = x (assumption)
    prims = []

    def box(frame, material, s, d, y0, y1, half_s, half_d, faces=OBOX_ALL):
        prims.append(('fbox', frame, material, s, d, y0 + base, y1 + base, half_s, half_d, faces))

    def relief(frame, material, s, d_front, y0, y1, half_s, thick=0.2):
        box(frame, material, s, d_front - thick / 2.0, y0, y1, half_s, thick / 2.0)

    def flat(kind, frame, material, *args):
        prims.append((kind, frame, material, *args))

    def window(frame, s, y0, w, h, d_wall):
        relief(frame, 'landmark_trim', s, d_wall + 0.08, y0, y0 + h, w / 2.0 + 0.09, 0.2)
        relief(frame, 'landmark_glass', s, d_wall + 0.10, y0 + 0.10, y0 + h - 0.10, w / 2.0 - 0.05, 0.16)

    def strip(frame, s, y0, y1, d_wall, blocks=12):
        """Rusticated pilaster: stacked blocks, widest at both ends, narrowing to the middle."""
        h = (y1 - y0) / blocks
        for i in range(blocks):
            t = abs((i + 0.5) / blocks * 2.0 - 1.0)
            relief(frame, 'landmark_trim', s, d_wall + 0.10, y0 + i * h, y0 + (i + 1) * h,
                   0.20 + 0.20 * t, 0.2)

    # ---- main block: two storeys, floor cornice, main cornice, parapet, red gable roof.
    # d = -x: the block runs from d = -MAIN_BACK (x = -3.0) to the street wall d = hw (x = -18.292),
    # so every facade relief placed at d = hw sits on this wall plane.
    main_c = (hw - MAIN_BACK) / 2.0             # d of the block centre (x = -10.646)
    main_hd = (hw + MAIN_BACK) / 2.0            # half depth 7.646
    box(F, 'landmark_stone', 0.0, main_c, -PLINTH_DEPTH, PLINTH_TOP, hl + 0.06, main_hd + 0.06)
    box(F, 'landmark_rose', 0.0, main_c, PLINTH_TOP, PARAPET_TOP, hl, main_hd)
    box(F, 'landmark_trim', 0.0, main_c, MID_CORNICE[0], MID_CORNICE[1], hl + 0.2, main_hd + 0.2)
    box(F, 'landmark_trim', 0.0, main_c, TOP_CORNICE[0], TOP_CORNICE[1], hl + 0.25, main_hd + 0.25)
    # Red tile roof: ridge along z between the shaped end gables (refs/03); the street slope shows as
    # the red strip above the wing parapet (refs/01). Eaves sit just inside the parapet, no overhang.
    xa, xb = cx - (hw - 0.05), cx + MAIN_BACK - 0.05
    xr = (xa + xb) / 2.0
    eave, ridge, zl = base + PARAPET_TOP - 0.1, base + ROOF_RIDGE, hl - 0.05
    for x_eave in (xa, xb):
        flat('up', F, 'roof_red', (x_eave, eave, cz - zl), (x_eave, eave, cz + zl), (xr, ridge, cz + zl))
        flat('up', F, 'roof_red', (x_eave, eave, cz - zl), (xr, ridge, cz + zl), (xr, ridge, cz - zl))
    for E, side in ((EP, 1), (EN, -1)):   # gable walls under the ridge, behind the shaped gables
        flat('tri', E, 'landmark_rose', (xa, eave, cz + side * hl), (xb, eave, cz + side * hl),
             (xr, ridge, cz + side * hl))

    # ---- street facade: the two wings (refs/01, refs/02).
    for bay in WING_BAYS:
        for side in (1, -1):
            window(F, bay * side, *GROUND_WINDOW, hw)
            window(F, bay * side, *UPPER_WINDOW, hw)
            window(F, bay * side, *SMALL_WINDOW, hw)
    for bay in WING_STRIPS:
        for side in (1, -1):
            strip(F, bay * side, PLINTH_TOP + 0.15, TOP_CORNICE[0], hw)
    relief(F, 'landmark_stone', 7.55, hw + 0.08, 1.6, 2.8, 0.45, 0.16)      # memorial plaque
    relief(F, 'plate_blue', -5.05, hw + 0.06, 2.5, 2.85, 0.35, 0.12)        # address plates
    relief(F, 'plate_blue', 5.05, hw + 0.06, 2.5, 2.85, 0.35, 0.12)

    # ---- risalit with the stepped attic (refs/01).
    box(F, 'landmark_rose', 0.0, hw - 0.25, PLINTH_TOP, RIS_TOP, RIS_HALF, 0.425)
    relief(F, 'landmark_trim', 0.0, hw + RIS_OUT, PLINTH_TOP, RIS_TOP, RIS_HALF, 0.3)
    relief(F, 'landmark_trim', 0.0, hw + 0.6, *RIS_CORNICE, RIS_HALF + 0.2, thick=0.6)
    relief(F, 'landmark_trim', 0.0, hw + 0.6, *MID_CORNICE, RIS_HALF, thick=0.6)
    relief(F, 'landmark_trim', 0.0, hw + 0.45, *ATTIC_A, RIS_HALF, thick=0.45)
    relief(F, 'landmark_trim', 0.0, hw + 0.45, *ATTIC_B, 2.6, thick=0.45)
    flat('pediment', F, 'landmark_trim', 0.0, hw + 0.35, base + ATTIC_B[1], 2.6,
         ATTIC_APEX - ATTIC_B[1], 0.1)

    # ---- the big arch: pink field, three windows, medallion (refs/01).
    d = hw + RIS_OUT + 0.04
    flat('tri', F, 'landmark_rose', F.p(-ARCH_HALF, d, base + MID_CORNICE[1]),
         F.p(ARCH_HALF, d, base + MID_CORNICE[1]), F.p(ARCH_HALF, d, base + ARCH_SPRING))
    flat('tri', F, 'landmark_rose', F.p(-ARCH_HALF, d, base + MID_CORNICE[1]),
         F.p(ARCH_HALF, d, base + ARCH_SPRING), F.p(-ARCH_HALF, d, base + ARCH_SPRING))
    flat('fan', F, 'landmark_rose', 0.0, d, base + ARCH_SPRING, ARCH_HALF, 6)
    for s in RIS_BAYS:
        window(F, s, 6.9, 1.1, 1.2, hw + RIS_OUT)
    flat('disc', F, 'landmark_trim', 0.0, d + 0.02, base + 6.35, 0.4, 8)
    flat('disc', F, 'landmark_rose', 0.0, d + 0.04, base + 6.35, 0.3, 8)
    # French door with the small half-round balcony, flanked by two narrow arched windows.
    window(F, 0.0, 8.6, 0.8, 1.7, hw + RIS_OUT + 0.04)
    flat('fan', F, 'landmark_glass', 0.0, d + 0.14, base + 10.3, 0.3, 3)
    flat('fan', F, 'landmark_trim', 0.0, d + 0.10, base + 10.3, 0.4, 3)
    for s in (-1.45, 1.45):
        window(F, s, 8.9, 0.65, 0.7, hw + RIS_OUT + 0.04)
        flat('fan', F, 'landmark_trim', s, d + 0.10, base + 9.6, 0.415, 3)
        flat('fan', F, 'landmark_glass', s, d + 0.14, base + 9.6, 0.325, 3)
    d = hw + RIS_OUT
    flat('hfan', F, 'landmark_trim', 0.0, d, base + 8.5, 0.9, 6)
    flat('hrail', F, 'balcony_rail', 0.0, d, base + 8.5, base + 9.4, 0.88, 6)

    # ---- portico: four round columns, entablature with the name plate, door behind (refs/01-02).
    box(F, 'landmark_stone', 0.0, hw + 1.15, -PLINTH_DEPTH, PORTICO_LANDING, PORTICO_HALF + 0.3, 1.15,
        't+lr')
    for s in COLUMN_BAYS:
        px, _, pz = F.p(s, hw + COLUMN_D)
        prims.append(('octa', 'landmark_trim', px, pz, base + PORTICO_LANDING, base + PORTICO_ENT[0],
                      COLUMN_R))
    box(F, 'landmark_trim', 0.0, hw + 1.1, PORTICO_ENT[0], PORTICO_ENT[1], PORTICO_HALF, 1.05)
    relief(F, 'plate_blue', 0.0, hw + 2.2, 4.3, 4.75, 2.5, 0.12)
    relief(F, 'door_wood', 0.0, hw + RIS_OUT + 0.10, PLINTH_TOP, 3.1, 0.95, 0.2)
    flat('fan', F, 'landmark_glass', 0.0, hw + RIS_OUT + 0.08, base + 3.1, 0.95, 5)

    # ---- balustraded balcony over the portico (refs/01).
    slab_d, slab_hd = hw - 0.15 + (BALCONY_OUT + 0.15) / 2.0, (BALCONY_OUT + 0.15) / 2.0
    box(F, 'landmark_trim', 0.0, slab_d, BALCONY_Y - BALCONY_SLAB, BALCONY_Y, BALCONY_HALF, slab_hd)
    rail0, rail1 = BALCONY_Y, BALCONY_Y + BALUSTRADE_H
    for y0, y1 in ((rail0, rail0 + 0.12), (rail1 - 0.12, rail1)):
        relief(F, 'landmark_trim', 0.0, hw + BALCONY_OUT, y0, y1, BALCONY_HALF, 0.22)
        for side in (1, -1):
            box(F, 'landmark_trim', BALCONY_HALF * side, slab_d, y0, y1, 0.11, slab_hd)
    k = -3.3
    while k <= 3.3 + 1e-9:
        box(F, 'landmark_trim', k, hw + BALCONY_OUT - 0.11, rail0, rail1, 0.06, 0.06, 'lr+-')
        k += 0.47
    d = 0.35
    while d <= BALCONY_OUT - 0.25 + 1e-9:
        for side in (1, -1):
            box(F, 'landmark_trim', BALCONY_HALF * side - 0.11 * side, hw + d, rail0, rail1,
                0.06, 0.06, 'lr+-')
        d += 0.47
    for side in (1, -1):
        box(F, 'landmark_trim', BALCONY_HALF * side, hw + BALCONY_OUT - 0.11, rail0, rail1 + 0.15,
            0.2, 0.2)

    # ---- end walls: +z end from refs/03, -z end mirrored (assumption).
    sc = (hw - MAIN_BACK) / 2.0               # s = -x of the main block centre (x = -10.646)
    for E in (EP, EN):
        for s in (13.4, 6.7):
            window(E, s, 5.85, 1.2, 1.9, hl)
            window(E, s, 8.55, 0.9, 0.5, hl)
        window(E, 13.4, 1.2, 1.25, 2.3, hl)
        relief(E, 'door_wood', 6.7, hl + 0.10, PLINTH_TOP, 2.75, 0.65, 0.2)   # side door
        box(E, 'roof_brown', 6.7, hl + 0.6, 2.95, 3.2, 1.0, 0.6)              # its canopy
        relief(E, 'landmark_trim', 6.7, hl + 1.21, 2.9, 3.2, 1.0, 0.08)
        for s in (10.05, 17.6):
            strip(E, s, PLINTH_TOP + 0.15, TOP_CORNICE[0], hl)
        relief(E, 'landmark_stone', 15.6, hl + 0.08, 1.5, 2.7, 0.45, 0.16)   # memorial plaque
        # shaped gable: two steps, a triangle, pink insets, pedestals on the corners.
        relief(E, 'landmark_trim', sc, hl + 0.1, TOP_CORNICE[1], 10.9, 7.3, thick=0.4)
        relief(E, 'landmark_rose', sc, hl + 0.13, TOP_CORNICE[1] + 0.2, 10.7, 6.7, thick=0.2)
        relief(E, 'landmark_trim', sc, hl + 0.1, 10.9, 11.8, 3.8, thick=0.4)
        relief(E, 'landmark_rose', sc, hl + 0.13, 11.1, 11.6, 3.2, thick=0.2)
        flat('pediment', E, 'landmark_trim', sc, hl, base + 11.8, 3.8, 1.1, 0.1)
        for s in (sc - 7.0, sc + 7.0, sc - 3.5, sc + 3.5):   # pedestals on the corners
            box(E, 'landmark_trim', s, hl - 0.15, TOP_CORNICE[1], 10.75, 0.3, 0.3)

    # ---- -z side of the main block: restrained rhythm of the former model (assumption).
    for x in (-15.5, -10.6, -5.7):
        window(SN, x, *GROUND_WINDOW, hl)
        window(SN, x, *UPPER_WINDOW, hl)
        window(SN, x, *SMALL_WINDOW, hl)

    # ---- hall annex (refs/03): lower volume, tall arched windows, small upper windows.
    an_c, an_hd = -(hw + MAIN_BACK) / 2.0, (hw - MAIN_BACK) / 2.0   # x from -3.0 to 18.292
    box(F, 'landmark_stone', 0.0, an_c, -PLINTH_DEPTH, PLINTH_TOP, hl + 0.06, an_hd + 0.06)
    box(F, 'landmark_rose', 0.0, an_c, PLINTH_TOP, ANNEX_TOP - 0.9, hl, an_hd)
    box(F, 'landmark_trim', 0.0, an_c, ANNEX_TOP - 0.9, ANNEX_TOP - 0.55, hl + 0.2, an_hd + 0.2)
    box(F, 'landmark_rose', 0.0, an_c, ANNEX_TOP - 0.55, ANNEX_TOP - 0.2, hl, an_hd)
    box(F, 'landmark_trim', 0.0, an_c, ANNEX_TOP - 0.2, ANNEX_TOP, hl + 0.1, an_hd + 0.1)
    box(F, 'landmark_trim', 0.0, an_c, MID_CORNICE[0], MID_CORNICE[1], hl + 0.2, an_hd + 0.2)

    def annex_window(S, s, wall=hl):
        relief(S, 'landmark_trim', s, wall + 0.08, 1.1, 3.7, 0.6, 0.2)
        flat('fan', S, 'landmark_trim', s, wall + 0.08, base + 3.7, 0.6, 3)
        relief(S, 'landmark_glass', s, wall + 0.10, 1.2, 3.6, 0.475, 0.16)
        flat('fan', S, 'landmark_glass', s, wall + 0.10, base + 3.6, 0.51, 3)
        window(S, s, 5.7, 0.8, 0.6, wall)

    for x in ANNEX_BAYS:
        annex_window(SP, x)         # refs/03
        annex_window(SN, x)         # mirrored: assumption
    for s in (-8.5, 8.5):
        annex_window(B, s, hw)      # rear wall at x = +hw: assumption
    px, _, pz = F.p(0.0, an_c)
    prims.append(('hip', 'roof_gray', px, pz, base + ANNEX_TOP - 0.05, ux, uz, hl - 0.05,
                  an_hd - 0.05, 0.9))
    box(F, 'chimney_brick', 5.0, -2.0, ANNEX_TOP - 0.3, ANNEX_TOP + 1.9, 0.4, 0.4)

    # ---- rear stage fly tower: not on any photo, kept from the previous recipe (assumption).
    box(F, 'landmark_rose', 0.0, -(hw - 7.0), PLINTH_TOP, TOWER_TOP - 0.6, 5.0, 7.0)
    box(F, 'landmark_roof_dark', 0.0, -(hw - 7.0), TOWER_TOP - 0.6, TOWER_TOP - 0.28, 5.15, 7.15)
    box(F, 'landmark_trim', 0.0, -(hw - 7.0), TOWER_TOP - 0.28, TOWER_TOP, 5.05, 7.05)
    return prims, TOWER_TOP + base


def emit(prims):
    for prim in prims:
        kind = prim[0]
        if kind == 'fbox':
            _, frame, material, s, d, y0, y1, half_s, half_d, faces = prim
            frame.box(material, s, d, y0, y1, half_s, half_d, faces)
        elif kind == 'tri':
            _, frame, material, a, b, c = prim
            frame.face(material, a, b, c)
        elif kind == 'up':
            _, frame, material, a, b, c = prim
            n = flat_normal(a, b, c)
            tri(material, a, c, b) if n[1] < 0.0 else tri(material, a, b, c)
        elif kind in ('fan', 'disc'):
            _, frame, material, s, d, y, r, n = prim
            frame.fan(material, s, d, y, r, n, full=(kind == 'disc'))
        elif kind == 'hfan':
            _, frame, material, s, d, y, r, n = prim
            c = frame.p(s, d, y)
            pts = [frame.p(s + r * math.cos(math.pi * k / n), d + r * math.sin(math.pi * k / n), y)
                   for k in range(n + 1)]
            for k in range(n):
                tri(material, c, pts[k], pts[k + 1])
                tri(material, c, pts[k + 1], pts[k])
        elif kind == 'hrail':
            _, frame, material, s, d, y0, y1, r, n = prim
            pts = [frame.p(s + r * math.cos(math.pi * k / n), d + r * math.sin(math.pi * k / n))
                   for k in range(n + 1)]
            for k in range(n):
                a, b = pts[k], pts[k + 1]
                a0, b0 = (a[0], y0, a[2]), (b[0], y0, b[2])
                a1, b1 = (a[0], y1, a[2]), (b[0], y1, b[2])
                tri(material, a0, b0, b1)
                tri(material, a0, b1, a1)
                tri(material, b0, a0, b1)
                tri(material, b0, b1, a1)
        elif kind == 'pediment':
            _, frame, material, s, d, y, half_w, rise, depth = prim
            frame.gable(material, s, d, y, half_w, rise, depth)
        elif kind == 'octa':
            octaprism(*prim[1:])
        elif kind == 'hip':
            hip_roof(*prim[1:])
        else:
            raise ValueError(f'unknown primitive {kind}')


def hip_roof(material, cx, cz, y, ux, uz, half_len, half_wid, rise):
    wx, wz = -uz, ux
    e0 = (cx - ux * half_len - wx * half_wid, y, cz - uz * half_len - wz * half_wid)
    e1 = (cx + ux * half_len - wx * half_wid, y, cz + uz * half_len - wz * half_wid)
    e2 = (cx + ux * half_len + wx * half_wid, y, cz + uz * half_len + wz * half_wid)
    e3 = (cx - ux * half_len + wx * half_wid, y, cz - uz * half_len + wz * half_wid)
    ridge = max(0.2, half_len - half_wid)
    r0 = (cx - ux * ridge, y + rise, cz - uz * ridge)
    r1 = (cx + ux * ridge, y + rise, cz + uz * ridge)
    centre = (cx, y, cz)
    for a, b, c in ((e0, e1, r1), (e0, r1, r0), (e2, e3, r0), (e2, r0, r1), (e1, e2, r1), (e3, e0, r0)):
        tri_out(material, a, b, c, centre)


def model():
    """District house of culture rebuilt from refs/01-03 (WT-98).

    Street facade (normal -x, to Nezalezhnosti): two storeys of pink wall with white rusticated
    strips, a white central risalit with a big arch and a stepped attic, a four-column portico
    with the name plate and a balustraded balcony over it. End walls carry a shaped gable; the
    hall annex behind is lower. The rear fly tower is an assumption kept from the old recipe.

    Frame (unchanged, the model already stands correctly in the world): module axis = -z,
    hl = 12.134 along it, hw = 18.292 across, facade normal = -x.
    """
    groups.clear()
    prims, top = culture_house_primitives(0.0, 0.0, 0.0, 1.0, LONG_HW, LONG_HL, 0.0)
    emit(prims)
    assert abs(top - TOWER_TOP) < 1e-9, top
    return {name: list(tris) for name, tris in sorted(groups.items())}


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
        'asset': {'version': '2.0', 'generator': GENERATOR},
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
