"""Entrance, canteen and gym blocks in the site frame (see site_parts)."""
import math
import random

from school_geo import (PL, T, ac_unit, add_face, beam, box, cyl, door, downpipe,
                        plinth_and_cap, roof, wall)
from site_parts import covered, lettering, rect_faces, s_world, window_lite


def entrance_block(r, street_side, seed=55):
    """Glazed vestibule with canopy, steps, ramp and «ШКОЛА» letters facing street_side."""
    u0, u1, v0, v1 = r
    faces = rect_faces(r)
    front = faces[street_side]
    L = front.len
    depth = (v1 - v0) if street_side in ('vmin', 'vmax') else (u1 - u0)
    top, par = 7.8, 8.5
    rng = random.Random(seed)
    m = 1.5 if L >= 14 else 1.0
    lobby = (m, L - m, PL, 4.0)
    ribbon = (max(0.6, m - 0.5), min(L - 0.6, L - m + 0.5), 5.0, 6.9)
    wall(front, 0, L, 0, par, [lobby, ribbon], mat='plaster')
    for k in range(int((L - 2 * m) / 1.5) + 1):
        u = m + 1.5 * k
        if u <= L - m:
            front.box('alu', u - 0.04, u + 0.04, 0.08, 0.26, PL, 4.0)
    for z in (PL, 2.9, 3.96):
        front.box('alu', m, L - m, 0.08, 0.26, z, z + 0.06)
    front.box('glass', m, L - m, 0.16, 0.17, PL, 4.0)
    door(front, L / 2 - 1.2, L / 2 + 1.2, PL, 2.9, mat='alu', leaves=2, canopy=False)
    db = max(3.0, depth - 2.5)
    front.box('lobby_wall', 0, L, db, db + 0.05, PL, 4.2)
    front.box('lobby_floor', 0, L, 0.2, db, PL - 0.05, PL)
    front.box('ceiling', 0, L, 0.2, db, 4.0, 4.05)
    for u in (L / 2 - L * 0.28, L / 2 + L * 0.28):
        front.box('pot', u - 0.3, u + 0.3, 2.0, 2.6, PL, PL + 0.5)
        front.box('plant', u - 0.55, u + 0.55, 1.75, 2.85, PL + 0.5, PL + 2.0)
    u = ribbon[0]
    while u + 1.6 <= ribbon[1] + 1e-6:
        window_lite(front, u, min(u + 2.0, ribbon[1]), 5.0, 6.9, 'pvc', rng, 'office', 2)
        u += 2.0
    front.box('plaster_trim', 0, L, -0.04, 0, 6.9, 7.05)
    cell = min(0.155, max(0.1, (L - 2.5) / 33))
    lettering(front, 'ШКОЛА', L / 2, 7.2, cell)
    plinth_and_cap(front, 0, L, par)
    front.box('sign_blue', 0.25, 1.25, -0.03, 0, 1.6, 2.3)
    front.box('letters', 0.6, 0.9, -0.035, -0.03, 2.05, 2.2)
    front.disc('bell_red', 0.75, 3.5, 0.16, 0.12)
    front.box('metal_dark', 0.72, 0.78, -0.05, 0, 3.2, 3.5)
    front.box('cam_white', L - 0.9, L - 0.6, -0.35, -0.1, 3.7, 3.9)
    side_names = ('umin', 'umax') if street_side in ('vmin', 'vmax') else ('vmin', 'vmax')
    for sn in side_names:
        F = faces[sn]
        ops = [(depth / 2 - 0.75, depth / 2 + 0.75, 1.5, 3.4),
               (depth / 2 - 0.75, depth / 2 + 0.75, 5.0, 6.9)]
        for o in ops:
            window_lite(F, *o, 'pvc', rng, 'office', 2)
        wall(F, T, depth, 0, par, ops, mat='plaster')
        plinth_and_cap(F, T, depth, par)
        ac_unit(F, depth * 0.7, 5.3)
    roof(u0, u1, -v1, -v0, top, rng, 3)
    downpipe(front, 0.3, par)
    downpipe(front, L - 0.3, par)
    # Porch, steps, canopy on columns, side ramp (all in the front-face frame).
    cs = L / 2
    hw = min(3.5, L / 2 - 0.4)
    front.box('granite', cs - hw, cs + hw, -3.5, 0, 0, PL - 0.03)
    for k in (1, 2):
        front.box('step', cs - hw, cs + hw, -3.5 - 0.35 * k, -3.5 - 0.35 * (k - 1), 0, PL - 0.2 * k)
    front.box('band', cs - hw - 0.3, cs + hw + 0.3, -3.7, 0, 4.15, 4.45)
    front.box('alu_comp', cs - hw - 0.35, cs + hw + 0.35, -3.75, -3.65, 4.0, 4.6)
    cols = (-hw + 0.3, hw - 0.3) if hw < 3.2 else (-hw + 0.3, -hw / 3, hw / 3, hw - 0.3)
    for ds in cols:
        x, y = front.pt(cs + ds, -3.1)
        cyl('column_white', x, y, 0.18, PL, 4.15, 10)
        front.box('granite', cs + ds - 0.3, cs + ds + 0.3, -3.4, -2.8, PL, PL + 0.15)

    def P(s, d, z):
        x, y = front.pt(s, d)
        return (x, y, z)

    s_a = cs + hw
    s_b = s_a + 7.2          # ramp may run past the facade end, as in the generic school
    if s_b - s_a > 3:
        cen = ((s_a * 2 + s_b) / 3, -2.65, PL / 3)
        c3 = P(*cen[:2], cen[2])
        for q in ([P(s_a, -3.4, PL), P(s_b, -3.4, 0.02), P(s_b, -1.9, 0.02), P(s_a, -1.9, PL)],
                  [P(s_a, -3.4, 0), P(s_a, -1.9, 0), P(s_b, -1.9, 0.02), P(s_b, -3.4, 0.02)],
                  [P(s_a, -3.4, 0), P(s_a, -3.4, PL), P(s_a, -1.9, PL), P(s_a, -1.9, 0)],
                  [P(s_a, -3.4, PL), P(s_b, -3.4, 0.02), P(s_b, -3.4, 0)],
                  [P(s_a, -1.9, PL), P(s_a, -1.9, 0), P(s_b, -1.9, 0.02)]):
            add_face('step', q, c3)
        for d in (-3.35, -1.95):
            beam('rail', P(s_a, d, PL + 0.9), P(s_b, d, 0.92), 0.045)
            for fr in (0.0, 0.33, 0.66, 1.0):
                s, z = s_a + fr * (s_b - s_a), PL * (1 - fr)
                beam('rail', P(s, d, z), P(s, d, z + 0.9), 0.04)
    for ds in (-hw + 0.1, hw - 0.1):
        beam('rail', P(cs + ds, -4.2, 0.9), P(cs + ds, -3.4, PL + 0.9), 0.04)
        beam('rail', P(cs + ds, -4.2, 0.0), P(cs + ds, -4.2, 0.9), 0.04)
    return par


def canteen_block(r, floors=2, neighbours=(), seed=77, duct_side=None):
    """Canteen/assembly wing: two levels of windows on the long facades, flat roof."""
    u0, u1, v0, v1 = r
    faces = rect_faces(r)
    top, par = PL + floors * 3.9, PL + floors * 3.9 + 0.5
    long_sides = ('vmin', 'vmax') if (u1 - u0) >= (v1 - v0) else ('umin', 'umax')
    rng = random.Random(seed)
    for side in faces:
        F = faces[side]
        L = F.len
        ops = []
        if side in long_sides:
            nb = max(2, round(L / 3.2))
            sp = L / nb
            for i in range(nb):
                uc = i * sp + sp / 2
                for (w2, z0, z1, kind) in ((1.2, PL + 1.0, PL + 3.4, 'corr'),
                                           (1.1, PL + 4.6, PL + 7.3, 'hall')):
                    if floors == 1 and kind == 'hall':
                        continue
                    a, b = uc - w2, uc + w2
                    if covered(neighbours, side, r, s_world(side, r, a), s_world(side, r, b), z0):
                        continue
                    window_lite(F, a, b, z0, z1, 'wood_white', rng, kind, 3)
                    ops.append((a, b, z0, z1))
            a, b = (0, L) if side in ('vmin', 'vmax') else (T, L - T)
            wall(F, a, b, 0, par, ops)
            plinth_and_cap(F, a, b, par)
            F.box('band', 0, L, -0.03, 0, PL + 3.4, PL + 3.62)
            F.box('band', 0, L, -0.03, 0, PL + 7.3, PL + 7.52)
            downpipe(F, 0.35, par)
            downpipe(F, L - 0.35, par)
        else:
            uc = L / 2
            o = (uc - 0.8, uc + 0.8, PL + 1.1, PL + 2.5)
            if not covered(neighbours, side, r, s_world(side, r, o[0]), s_world(side, r, o[1]), o[2]):
                window_lite(F, *o, 'wood_white', rng, 'corr', 2)
                ops.append(o)
            end_side = 'umax' if (u1 - u0) >= (v1 - v0) else 'vmax'
            if side == end_side and not covered(neighbours, side, r,
                                                s_world(side, r, uc - 0.7), s_world(side, r, uc + 0.7), 0.15):
                door(F, uc - 0.7, uc + 0.7, 0.15, 2.4)
                ops.append((uc - 0.7, uc + 0.7, 0.15, 2.4))
            wall(F, T, L - T, 0, par, ops)
            plinth_and_cap(F, T, L - T, par)
    if duct_side:
        F = faces[duct_side]
        F.box('galv', F.len * 0.72, F.len * 0.72 + 0.6, -0.75, -0.15, 2.6, par + 1.6)
        F.box('galv', F.len * 0.72 - 0.1, F.len * 0.72 + 0.7, -0.85, -0.05, par + 1.6, par + 1.75)
    roof(u0, u1, -v1, -v0, top - 0.0, rng, 4)
    for fr in (0.2, 0.5, 0.75):
        cu, cv = u0 + fr * (u1 - u0), v0 + (v1 - v0) * (0.3 + 0.2 * fr)
        box('galv', cu, cu + 1.2, -cv - 1.2, -cv, top, top + 0.9)
        box('metal_dark', cu - 0.1, cu + 1.3, -cv - 1.3, -cv + 0.1, top + 0.9, top + 1.0)
    return par


def glass_block_lite(F, u0, u1, z0, z1):
    F.box('glassblock', u0, u1, 0.2, 0.3, z0, z1)
    z = z0
    while z <= z1 + 1e-6:
        F.box('mortar', u0, u1, 0.18, 0.2, z - 0.012, z + 0.012)
        z += 0.4
    u = u0
    while u <= u1 + 1e-6:
        F.box('mortar', u - 0.012, u + 0.012, 0.18, 0.2, z0, z1)
        u += 0.4
    F.box('galv', u0 - 0.06, u1 + 0.06, -0.08, 0.2, z0 - 0.04, z0)


def gym_block(r, roof_type='flat', neighbours=(), seed=88, eaves=7.0):
    """Gym wing: glass-block windows; roof 'flat' or 'pitched_red' (red metal gable)."""
    u0, u1, v0, v1 = r
    faces = rect_faces(r)
    rng = random.Random(seed)
    pitched = roof_type == 'pitched_red'
    top = eaves if pitched else 8.4
    par = eaves + 0.15 if pitched else 8.8
    gz1 = eaves - 0.4 if pitched else 7.4
    long_sides = ('vmin', 'vmax') if (u1 - u0) >= (v1 - v0) else ('umin', 'umax')
    for side in faces:
        F = faces[side]
        L = F.len
        ops = []
        if side in long_sides:
            ng = max(3, min(5, round(L / 5.4)))
            for k in range(ng):
                uc = L * (k + 0.5) / ng
                o = (uc - 2.1, uc + 2.1, 3.8, gz1)
                if covered(neighbours, side, r, s_world(side, r, o[0]), s_world(side, r, o[1]), o[2]):
                    continue
                glass_block_lite(F, *o)
                ops.append(o)
            cu = L * 0.16 if side in ('vmin', 'umin') else L * 0.84
            for z0 in (1.6, 5.2):
                if z0 + 1.2 > gz1 + 0.8:
                    continue
                o = (cu - 0.9, cu + 0.9, z0, z0 + 1.2)
                if covered(neighbours, side, r, s_world(side, r, o[0]), s_world(side, r, o[1]), z0):
                    continue
                window_lite(F, *o, 'wood_white', rng, 'class', 2, frost=True)
                ops.append(o)
        else:
            o = (L / 2 - 1.2, L / 2 + 1.2, 0.15, 2.5)
            if not covered(neighbours, side, r, s_world(side, r, o[0]), s_world(side, r, o[1]), 0.15):
                door(F, o[0], o[1], 0.15, 2.5, leaves=2)
                ops.append(o)
            for uc in (L * 0.28, L * 0.72):
                o = (uc - 2.0, uc + 2.0, 4.2, gz1)
                if covered(neighbours, side, r, s_world(side, r, o[0]), s_world(side, r, o[1]), 4.2):
                    continue
                glass_block_lite(F, *o)
                ops.append(o)
            F.box('sign_green', L / 2 - 0.45, L / 2 + 0.45, -0.05, 0, 3.3, 3.6)
        a, b = (0, L) if side in ('vmin', 'vmax') else (T, L - T)
        wall(F, a, b, 0, par if not pitched else eaves, ops)
        plinth_and_cap(F, a, b, par)
        if side in long_sides:
            F.box('band', 0, L, -0.03, 0, gz1, gz1 + 0.22)
            if not pitched:
                downpipe(F, L / 2, par)
            else:
                downpipe(F, L / 2, eaves)
    if not pitched:
        roof(u0, u1, -v1, -v0, top, rng, 6)
        for fr in (0.3, 0.5, 0.7):
            cu = u0 + fr * (u1 - u0) if (u1 - u0) >= (v1 - v0) else (u0 + u1) / 2
            cv = (v0 + v1) / 2 if (u1 - u0) >= (v1 - v0) else v0 + fr * (v1 - v0)
            box('galv', cu - 0.6, cu + 0.6, -cv - 0.6, -cv + 0.6, top, top + 0.6)
            cyl('metal_dark', cu, -cv, 0.45, top + 0.6, top + 0.75, 10)
        return par
    # Pitched red standing-seam roof: ridge along the long side, ~25 degrees.
    long_u = (u1 - u0) >= (v1 - v0)
    tan25 = math.tan(math.radians(25))
    cen_in = ((u0 + u1) / 2, -(v0 + v1) / 2, eaves - 1)

    def slab(along0, along1, p_lo, p_hi):
        # p_lo/p_hi: (perp_blender_coord, z) at eave (with overhang) and ridge.
        ring = lambda a: [(a, p_lo[0], p_lo[1]), (a, p_hi[0], p_hi[1]),
                          (a, p_hi[0], p_hi[1] + 0.1), (a, p_lo[0], p_lo[1] + 0.1)] \
            if long_u else [(p_lo[0], a, p_lo[1]), (p_hi[0], a, p_hi[1]),
                            (p_hi[0], a, p_hi[1] + 0.1), (p_lo[0], a, p_lo[1] + 0.1)]
        from school_geo import solid
        solid('roof_red', [ring(along0), ring(along1)])

    if long_u:
        half = (v1 - v0) / 2
        z_ridge = eaves + tan25 * half
        yr = -(v0 + v1) / 2
        for vlo in (v0, v1):
            ye = -(vlo - 0.35) if vlo == v0 else -(vlo + 0.35)
            ze = eaves - 0.35 * tan25 - 0.05
            slab(u0 - 0.35, u1 + 0.35, (ye, ze), (yr, z_ridge))
            a = u0 + 0.25
            while a < u1:
                beam('roof_red', (a, ye, ze + 0.12), (a, yr, z_ridge + 0.12), 0.055)
                a += 0.5
        box('roof_red', u0 - 0.4, u1 + 0.4, yr - 0.1, yr + 0.1, z_ridge, z_ridge + 0.1)
        for uu in (u0, u1):
            add_face('brick', [(uu, -v0, eaves), (uu, -v1, eaves), (uu, yr, z_ridge)], cen_in)
        return z_ridge + 0.1
    half = (u1 - u0) / 2
    z_ridge = eaves + tan25 * half
    xr = (u0 + u1) / 2
    for ulo in (u0, u1):
        xe = ulo - 0.35 if ulo == u0 else ulo + 0.35
        ze = eaves - 0.35 * tan25 - 0.05
        slab(-v1 - 0.35, -v0 + 0.35, (xe, ze), (xr, z_ridge))
        a = -v1 + 0.25
        while a < -v0:
            beam('roof_red', (xe, a, ze + 0.12), (xr, a, z_ridge + 0.12), 0.055)
            a += 0.5
    box('roof_red', xr - 0.1, xr + 0.1, -v1 - 0.4, -v0 + 0.4, z_ridge, z_ridge + 0.1)
    for vv in (v0, v1):
        add_face('brick', [(u0, -vv, eaves), (u1, -vv, eaves), (xr, -vv, z_ridge)], cen_in)
    return z_ridge + 0.1
