"""Assembly of Lyceum №3: main deep-plan block, rounded NW corner, niches, link and gym annex, roof."""
import math
import random

from school_geo import box, beam, cyl, downpipe, solid
from school3_parts import (BRICK, C_ROUND, FH, PAR, PL, R_ROUND, T, ZTOP, arc_faces, classroom_facade, face_e,
                           face_n, face_s, face_w, meander, porch, stair_facade, window_t, zf)
from school_geo import wall

R = random.Random(2203)
LINK_TOP, GYM_TOP, GYM_PAR = PL + 2 * FH + 0.55, 8.4, 9.0


def rbox(mat, x0, x1, z0, z1, zb, zt):
    box(mat, x0, x1, -z1, -z0, zb, zt)


def green_band(F, u0=0.0, u1=None):
    F.box('green_paint', u0, F.len if u1 is None else u1, -0.025, 0, 0, 0.95)


def main_block():
    # Rounded NW corner: blank curved wall with the meander plinth.
    for F in arc_faces(C_ROUND, R_ROUND, 0, 90, 12):
        wall(F, 0, F.len, 0, PAR, [], mat=BRICK, t=T)
        F.box('flashing_w', 0, F.len, -0.06, T + 0.02, PAR, PAR + 0.06)
        meander(F, 0, F.len)
    # North facade (street side, the one on the reference photo).
    F = face_n(-24.2, 5.5, -17.2)
    classroom_facade(F, 6, random.Random(1))
    meander(F, 0, F.len)
    downpipe(F, 0.3, PAR)
    F = face_n(11.5, 20.5, -17.2)
    classroom_facade(F, 2, random.Random(2))
    meander(F, 0, F.len)
    downpipe(F, 0.3, PAR)
    # Entrance niche: stair hall with half-landing windows, porch with white canopy.
    F = face_n(5.5, 11.5, -13.8)
    c = stair_facade(F, random.Random(3))
    porch(F, c, depth=2.6, width=4.0)
    for F in (face_e(-17.2, -13.8, 5.5), face_w(-17.2, -13.8, 11.5)):
        wall(F, 0, F.len, 0, PAR, [], mat=BRICK, t=T)
        meander(F, 0, F.len)
    # East side with the projecting middle.
    F = face_e(-17.2, -3.9, 20.5)
    classroom_facade(F, 2, random.Random(4))
    green_band(F)
    for F in (face_n(20.5, 23.8, -3.9), face_s(20.4, 23.8, 23.9)):
        wall(F, 0, F.len, 0, PAR, [], mat=BRICK, t=T)
        green_band(F)
    F = face_e(-3.9, 23.9, 23.8)
    classroom_facade(F, 6, random.Random(5))
    green_band(F)
    downpipe(F, 0.3, PAR)
    downpipe(F, F.len - 0.3, PAR)
    F = face_e(23.9, 37.5, 20.4)
    classroom_facade(F, 3, random.Random(6), pitch=4.3)
    green_band(F)
    # South (yard) side: rear entrance recess, link to the gym.
    F = face_s(11.4, 20.4, 37.5)
    classroom_facade(F, 2, random.Random(7))
    green_band(F)
    F = face_s(4.5, 11.4, 34.4)
    c = stair_facade(F, random.Random(8))
    porch(F, c, depth=2.2, width=3.6)
    for F in (face_e(34.4, 37.4, 4.5), face_w(34.4, 37.5, 11.4)):
        wall(F, 0, F.len, 0, PAR, [], mat=BRICK, t=T)
        green_band(F)
    F = face_s(-32.2, 4.5, 37.4)
    classroom_facade(F, 8, random.Random(9), pitch=4.4, skip=[(11.2, 16.2, LINK_TOP + 0.2)])
    green_band(F)
    downpipe(F, 0.3, PAR)
    downpipe(F, F.len - 0.3, PAR)
    F = face_w(-9.2, 37.4, -32.2)
    classroom_facade(F, 10, random.Random(10), pitch=4.5)
    green_band(F)
    downpipe(F, 23.3, PAR)
    roof_main()


def roof_main():
    zb, zt = ZTOP - 0.02, ZTOP   # thin membrane: no slab edge showing on the facade
    rbox('roof', -32.2, 20.5, -9.2, 34.4, zb, zt)
    rbox('roof', -24.2, 5.5, -17.2, -9.2, zb, zt)
    rbox('roof', 11.5, 20.5, -17.2, -9.2, zb, zt)
    rbox('roof', 5.5, 11.5, -13.8, -9.2, zb, zt)
    rbox('roof', 20.5, 23.8, -3.9, 23.9, zb, zt)
    rbox('roof', -32.2, 4.5, 34.4, 37.4, zb, zt)
    rbox('roof', 11.4, 20.4, 34.4, 37.5, zb, zt)
    cx, cz = C_ROUND
    for i in range(12):            # quarter-disc slab under the rounded corner
        ta, tb = math.radians(90 * i / 12), math.radians(90 * (i + 1) / 12)
        tri = lambda z: [(cx, -cz, z), (cx - R_ROUND * math.cos(ta), -(cz - R_ROUND * math.sin(ta)), z),
                         (cx - R_ROUND * math.cos(tb), -(cz - R_ROUND * math.sin(tb)), z)]
        solid('roof', [tri(zb), tri(zt)])
    for _ in range(10):            # membrane patches
        x, z = R.uniform(-30, 16), R.uniform(-14, 33)
        rbox('roof_patch', x, x + R.uniform(1, 4), z, z + R.uniform(0.8, 3), zt, zt + 0.01)
    # Recreation atrium: low parapet outline and 4 x 8 acrylic skylight domes.
    x0, x1, z0, z1 = -20.4, 12.75, -10.4, 29.0
    for a, b, c, d in ((x0, x1, z0, z0 + 0.25), (x0, x1, z1 - 0.25, z1), (x0, x0 + 0.25, z0, z1), (x1 - 0.25, x1, z0, z1)):
        rbox('band_w', a, b, c, d, zt, zt + 0.45)
    for x in (-17.5, -11.0, -3.0, 3.5):
        for k in range(8):
            z = 0.5 + 2.6 * k
            rbox('band_w', x - 0.65, x + 0.65, z - 0.65, z + 0.65, zt, zt + 0.35)
            rings = []
            for h, r in ((0.35, 0.58), (0.52, 0.45), (0.64, 0.24)):
                rings.append([(x + r * math.cos(2 * math.pi * i / 8), -z + r * math.sin(2 * math.pi * i / 8), zt + h)
                              for i in range(8)])
            solid('dome', rings)
    for z in (-7.0, 27.0):         # exhaust fans along the atrium edges
        for x in range(-16, 10, 6):
            rbox('galv', x, x + 0.9, z - 0.45, z + 0.45, zt, zt + 0.55)
            cyl('metal_dark', x + 0.45, -z, 0.38, zt + 0.55, zt + 0.65, 10)
    # Tall shaft near the rounded corner (visible behind it on the photo).
    rbox(BRICK, -29.5, -23.5, -12.5, -6.5, zt, ZTOP + 3.9)
    rbox('flashing_w', -29.6, -23.4, -12.6, -6.4, ZTOP + 3.9, ZTOP + 3.96)
    for k in range(6):
        rbox('louvre', -28.6, -24.4, -12.56, -12.5, ZTOP + 1.6 + 0.3 * k, ZTOP + 1.75 + 0.3 * k)
    # Lift / stair machine room above the entrance niche.
    rbox(BRICK, 4.5, 12.5, -13.0, -8.6, zt, ZTOP + 2.6)
    rbox('flashing_w', 4.4, 12.6, -13.1, -8.5, ZTOP + 2.6, ZTOP + 2.66)
    rbox('door_brown', 7.8, 8.8, -8.62, -8.58, zt, zt + 2.0)
    for x, z, h in ((-6.0, -14.0, 3.6), (15.0, 30.0, 2.8)):
        beam('metal_dark', (x, -z, PAR), (x, -z, PAR + h), 0.05)
        for k in range(3):
            zz = PAR + h - 0.3 - 0.45 * k
            beam('metal_dark', (x - 0.6 + 0.1 * k, -z, zz), (x + 0.6 - 0.1 * k, -z, zz), 0.025)
    beam('galv', (20.0, 17.0, PAR), (20.0, 17.0, PAR + 3.0), 0.03)


def link_and_gym():
    for F in (face_e(37.4, 46.3, -16.5), face_w(37.4, 46.3, -20.5)):
        classroom_facade(F, 2, random.Random(int(F.x * 7)), pitch=4.2, width=2.4, floors=2, top=LINK_TOP)
        green_band(F)
    rbox('roof', -20.5, -16.5, 37.4, 46.3, LINK_TOP - 0.57, LINK_TOP - 0.55)
    # Gym annex: changing rooms on the north side, tall hall windows east and west.
    F = face_n(-39.8, -11.3, 46.3)
    classroom_facade(F, 5, random.Random(11), pitch=5.0, width=2.0, floors=2, top=GYM_PAR,
                     skip=[(4.6, 9.8, 99)])
    green_band(F)
    for F in (face_e(46.3, 75.6, -11.3), face_w(46.3, 75.6, -39.8)):
        rng = random.Random(int(F.x * 13))
        ops = []
        for k in range(5):
            c = 3.2 + 5.7 * k
            o = (c - 1.8, c + 1.8, 4.0, 7.3)
            window_t(F, *o, rng, mirror=bool(k % 2))
            ops.append(o)
            for i in range(9):     # protective mesh bars outside the gym glass
                u = o[0] + 0.2 + i * 0.4
                F.box('metal_dark', u - 0.012, u + 0.012, -0.12, -0.1, o[2], o[3])
        wall(F, 0, F.len, 0, GYM_PAR, ops, mat=BRICK, t=T)
        F.box('flashing_w', -0.05, F.len + 0.05, -0.06, T + 0.02, GYM_PAR, GYM_PAR + 0.06)
        green_band(F)
        downpipe(F, F.len / 2, GYM_PAR)
    F = face_s(-39.8, -11.3, 75.6)
    c = stair_facade(F, random.Random(12), top=GYM_PAR)
    porch(F, c, depth=1.6, width=3.0)
    green_band(F)
    rbox('roof', -39.8, -11.3, 46.3, 75.6, GYM_TOP - 0.02, GYM_TOP)
    for z in (52.0, 60.0, 68.0):
        rbox('galv', -26.2, -25.0, z, z + 1.2, GYM_TOP, GYM_TOP + 0.6)
        cyl('metal_dark', -25.6, -(z + 0.6), 0.45, GYM_TOP + 0.6, GYM_TOP + 0.75, 10)


def build():
    main_block()
    link_and_gym()
    for x0, x1, z0, z1 in ((-33.2, 24.8, -18.2, 38.5), (-40.8, -10.3, 45.3, 76.6), (-21.5, -15.5, 37.4, 46.3)):
        rbox('step', x0, x1, z0, z1, -0.05, 0.02)
