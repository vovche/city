"""Parametrized school blocks in a site frame (u, v) in metres.

Blender frame: X = u, Y = -v, Z = up (so glTF gets x = u, y = up, z = v).
Every block takes a rect (u0, u1, v0, v1) plus a list of neighbour rects
(rect, top) whose covered facade segments get no windows.
"""
import math
import random

from school_geo import (FH, PL, T, WALL_IN, Face, ac_unit, add_face, beam, box, cyl, door,
                        downpipe, plinth_and_cap, roof, wall, zf)


def frame_for(group, seed):
    # Some classrooms have PVC windows, most still have white-painted wood.
    return 'pvc' if random.Random(seed * 31 + group).random() < 0.35 else 'wood_white'


def rect_faces(r):
    """Faces of a rect: side -> Face whose local u runs along the facade."""
    u0, u1, v0, v1 = r
    return {
        'vmin': Face(u1, -v0, 0, 1, u1 - u0),    # local u = u1 - u
        'vmax': Face(u0, -v1, 0, -1, u1 - u0),   # local u = u - u0
        'umin': Face(u0, -v0, -1, 0, v1 - v0),   # local u = v - v0
        'umax': Face(u1, -v1, 1, 0, v1 - v0),    # local u = v1 - v
    }


def s_world(side, r, s):
    """World along-axis coordinate (u or v) for a local facade position s."""
    return {'vmin': r[1] - s, 'vmax': r[0] + s, 'umin': r[2] + s, 'umax': r[3] - s}[side]


def covered(neighbours, side, r, a, b, z0):
    """True if a neighbour block covers facade interval [a, b] (world coords) at height z0."""
    lo, hi = min(a, b), max(a, b)
    for nr, ntop in neighbours:
        if ntop <= z0 + 0.25:
            continue
        if side in ('vmin', 'vmax'):
            ov = min(hi, nr[1]) - max(lo, nr[0])
            face, p0, p1 = (r[2] if side == 'vmin' else r[3]), nr[2], nr[3]
        else:
            ov = min(hi, nr[3]) - max(lo, nr[2])
            face, p0, p1 = (r[0] if side == 'umin' else r[1]), nr[0], nr[1]
        if ov > 0.25 and p0 <= face + 0.7 and p1 >= face - 0.7:
            return True
    return False


def window_lite(F, u0, u1, z0, z1, frame, rng, kind='class', n=3, frost=False, t=T):
    w, f0, f1 = 0.065, 0.12, 0.2
    F.box(frame, u0, u1, f0, f1, z0, z0 + w)
    F.box(frame, u0, u1, f0, f1, z1 - w, z1)
    F.box(frame, u0, u0 + w, f0, f1, z0, z1)
    F.box(frame, u1 - w, u1, f0, f1, z0, z1)
    for i in range(1, n):
        x = u0 + (u1 - u0) * i / n
        F.box(frame, x - w / 2, x + w / 2, f0, f1, z0, z1)
    if z1 - z0 > 1.8 and kind == 'class':
        zt = z0 + (z1 - z0) * 0.74
        F.box(frame, u0, u1, f0, f1, zt - w / 2, zt + w / 2)
    F.box('glass_frost' if frost else 'glass', u0, u1, 0.155, 0.165, z0, z1)
    F.box('galv', u0 - 0.06, u1 + 0.06, -0.08, 0.12, z0 - 0.04, z0)
    if frost:
        return
    d = t + 1.2
    F.box(rng.choice(WALL_IN[kind]), max(0.05, u0 - 0.8), min(F.len - 0.05, u1 + 0.8),
          d, d + 0.03, z0 - 0.7, z1 + 0.4)
    F.box('sill_white', u0 - 0.05, u1 + 0.05, 0.21, t + 0.14, z0 - 0.06, z0)
    c = rng.random()
    if c < 0.5:
        mat = rng.choice(['curtain_white', 'curtain_white', 'curtain_beige'])
        wcur = rng.uniform(0.25, 0.45)
        F.box(mat, u0 - 0.1, u0 + wcur, t + 0.22, t + 0.26, z0 - 0.1, z1 + 0.2)
        F.box(mat, u1 - wcur, u1 + 0.1, t + 0.22, t + 0.26, z0 - 0.1, z1 + 0.2)
    elif c < 0.75:
        F.box('blind', u0, u1, t + 0.18, t + 0.2, z1 - (z1 - z0) * rng.uniform(0.15, 0.6), z1)
    if rng.random() < 0.3:
        u = rng.uniform(u0 + 0.3, u1 - 0.3)
        h = rng.uniform(0.2, 0.45)
        F.box('pot', u - 0.08, u + 0.08, t - 0.12, t + 0.04, z0, z0 + 0.15)
        F.box('plant', u - 0.14, u + 0.14, t - 0.17, t + 0.09, z0 + 0.15, z0 + 0.15 + h)


def facade_windows(F, side, r, kind, floors, neighbours, seed):
    """Build the windows of one facade; return the opening list for wall()."""
    ops = []
    L = F.len
    if kind in ('class', 'corr'):
        nb = max(1, round(L / 3.0))
        sp = L / nb
        for f in range(floors):
            for i in range(nb):
                if kind == 'class':
                    a, b, z0, z1, n = i * sp + 0.45, i * sp + 2.55, zf(f) + 0.85, zf(f) + 3.0, 3
                    frame = frame_for(i // 3 + 10 * f, seed)
                else:
                    a, b, z0, z1, n = i * sp + 0.6, i * sp + 2.4, zf(f) + 1.2, zf(f) + 2.9, 2
                    frame = 'wood_white'
                b = min(b, L - 0.3)
                if b - a < 1.0:
                    continue
                if covered(neighbours, side, r, s_world(side, r, a), s_world(side, r, b), z0):
                    continue
                window_lite(F, a, b, z0, z1, frame, random.Random(seed * 7919 + 100 * f + i), kind, n)
                ops.append((a, b, z0, z1))
    elif kind == 'frost':            # toilet / storage windows at the ends
        centres = (0.32, 0.68) if L >= 13 else (0.5,)
        for f in range(floors):
            for fr in centres:
                a, b = fr * L - 0.6, fr * L + 0.6
                z0, z1 = zf(f) + 1.5, zf(f) + 2.9
                if covered(neighbours, side, r, s_world(side, r, a), s_world(side, r, b), z0):
                    continue
                window_lite(F, a, b, z0, z1, 'wood_white', random.Random(seed + f), 'class', 2, frost=True)
                ops.append((a, b, z0, z1))
    return ops


def roof_details(r, top, seed, big=True):
    u0, u1, v0, v1 = r
    rng = random.Random(seed * 13 + 5)
    roof(u0, u1, -v1, -v0, top, rng, 8 if big else 3)
    uc, vc = (u0 + u1) / 2, (v0 + v1) / 2
    long_u = (u1 - u0) >= (v1 - v0)
    for fr in ((0.28, 0.62) if big else (0.45,)):
        cu = u0 + fr * (u1 - u0) if long_u else uc
        cv = vc if long_u else v0 + fr * (v1 - v0)
        box('band', cu - 0.7, cu + 0.7, -cv - 0.7, -cv + 0.7, top, top + 0.9)
        box('galv', cu - 0.75, cu + 0.75, -cv - 0.75, -cv + 0.75, top + 0.9, top + 0.96)
    for fr in (0.12, 0.38, 0.58, 0.82) if big else (0.3, 0.7):
        cu = u0 + fr * (u1 - u0) if long_u else uc + rng.uniform(-2, 2)
        cv = vc + rng.uniform(-2, 2) if long_u else v0 + fr * (v1 - v0)
        box('brick', cu - 0.45, cu + 0.45, -cv - 0.33, -cv + 0.33, top, top + 1.4)
        box('band', cu - 0.53, cu + 0.53, -cv - 0.41, -cv + 0.41, top + 1.4, top + 1.5)
    if big:
        for fr, ofr, h in ((0.4, 0.3, 3.2), (0.68, 0.72, 2.6)):
            cu = u0 + fr * (u1 - u0) if long_u else uc
            cv = vc + (ofr - 0.5) * (v1 - v0) if long_u else v0 + fr * (v1 - v0)
            y = -cv
            beam('metal_dark', (cu, y, top), (cu, y, top + h), 0.05)
            for k in range(3):
                z = top + h - 0.3 - 0.45 * k
                beam('metal_dark', (cu - 0.6 + 0.1 * k, y, z), (cu + 0.6 - 0.1 * k, y, z), 0.025)
            for dx, dy in ((1.6, 0), (-0.8, 1.4), (-0.8, -1.4)):
                beam('metal_dark', (cu, y, top + h * 0.8), (cu + dx, y + dy, top), 0.012)
        beam('galv', (u1 - 0.6, -vc, top + 0.8), (u1 - 0.6, -vc, top + 3.8), 0.03)


def classroom_block(r, floors=3, neighbours=(), side_kinds=None, seed=1):
    """Classroom bar: classroom windows on 'class' sides, corridor on 'corr', frosted ends."""
    u0, u1, v0, v1 = r
    faces = rect_faces(r)
    top, par = PL + floors * FH, PL + floors * FH + 0.8
    if side_kinds is None:
        long_u = (u1 - u0) >= (v1 - v0)
        side_kinds = {s: ('class' if (s in ('vmin', 'vmax')) == long_u else 'frost')
                      for s in faces}
    for side, F in faces.items():
        kind = side_kinds[side]
        ops = facade_windows(F, side, r, kind, floors, neighbours, seed + len(side))
        a, b = (0, F.len) if side in ('vmin', 'vmax') else (T, F.len - T)
        wall(F, a, b, 0, par, ops)
        plinth_and_cap(F, a, b, par)
        if kind in ('class', 'corr'):
            zb = 3.0 if kind == 'class' else 2.9
            for f in range(floors):
                F.box('band', 0, F.len, -0.03, 0, zf(f) + zb, zf(f) + zb + 0.22)
            F.box('band', 0, F.len, -0.05, 0, top, top + 0.28)
            for fr in (0.02, 0.36, 0.67, 0.98):
                s = fr * F.len
                if not covered(neighbours, side, r, s_world(side, r, s - 0.3),
                               s_world(side, r, s + 0.3), 1.0):
                    downpipe(F, s, par)
            if kind == 'class':
                ac_unit(F, F.len * 0.18, zf(floors - 1) + 0.5)
                if F.len > 30:
                    ac_unit(F, F.len * 0.78, zf(1) + 0.4)
    roof_details(r, top, seed, big=(u1 - u0) * (v1 - v0) > 250)
    return par


GLYPHS = {
    'Ш': ['X.X.X', 'X.X.X', 'X.X.X', 'X.X.X', 'X.X.X', 'X.X.X', 'XXXXX'],
    'К': ['X...X', 'X..X.', 'X.X..', 'XX...', 'X.X..', 'X..X.', 'X...X'],
    'О': ['.XXX.', 'X...X', 'X...X', 'X...X', 'X...X', 'X...X', '.XXX.'],
    'Л': ['..XXX', '.X..X', '.X..X', '.X..X', '.X..X', 'X...X', 'X...X'],
    'А': ['.XXX.', 'X...X', 'X...X', 'XXXXX', 'X...X', 'X...X', 'X...X'],
}


def lettering(F, text, uc, z0, cell, mat='letters'):
    gap = cell * 2
    width = len(text) * 5 * cell + (len(text) - 1) * gap
    u = uc - width / 2
    for ch in text:
        for row, line in enumerate(GLYPHS[ch]):
            z = z0 + (6 - row) * cell
            c = 0
            while c < 5:
                if line[c] == 'X':
                    e = c
                    while e < 5 and line[e] == 'X':
                        e += 1
                    F.box(mat, u + c * cell, u + e * cell, -0.1, -0.03, z, z + cell)
                    c = e
                else:
                    c += 1
        u += 5 * cell + gap


def ring_block(outer, courtyard, floors=3, neighbours_ext=(), seed=3, mosaic_on=None):
    """Classroom ring around an open courtyard with one continuous roof.

    The outer and courtyard walls are separate shells (class windows outside, corridor
    windows into the courtyard); the roof is a single flat ring slab at ztop with only
    the outer and courtyard parapet walls rising above it. Older versions built four
    classroom_block bars, which left internal walls/parapets across the ring corners.
    """
    ou0, ou1, ov0, ov1 = outer
    cu0, cu1, cv0, cv1 = courtyard
    par = PL + floors * FH + 0.8
    top = PL + floors * FH
    rng = random.Random(seed * 13 + 5)
    outer_faces = rect_faces(outer)
    # Courtyard faces point into the courtyard; local u runs as seen from the courtyard.
    hole_faces = {
        'vmin': Face(cu0, -cv0, 0, -1, cu1 - cu0),
        'vmax': Face(cu1, -cv1, 0, 1, cu1 - cu0),
        'umin': Face(cu0, -cv1, 1, 0, cv1 - cv0),
        'umax': Face(cu1, -cv0, -1, 0, cv1 - cv0),
    }
    for side, F in outer_faces.items():
        ops = facade_windows(F, side, outer, 'class', floors, neighbours_ext, seed + ord(side[0]))
        wall(F, 0, F.len, 0, par, ops)
        plinth_and_cap(F, 0, F.len, par)
        for f in range(floors):
            F.box('band', 0, F.len, -0.03, 0, zf(f) + 3.0, zf(f) + 3.22)
        F.box('band', 0, F.len, -0.05, 0, top, top + 0.28)
        for fr in (0.02, 0.36, 0.67, 0.98):
            s = fr * F.len
            if not covered(neighbours_ext, side, outer, s_world(side, outer, s - 0.3),
                           s_world(side, outer, s + 0.3), 1.0):
                downpipe(F, s, par)
        ac_unit(F, F.len * 0.18, zf(floors - 1) + 0.5)
        if F.len > 30:
            ac_unit(F, F.len * 0.78, zf(1) + 0.4)
    for side, F in hole_faces.items():
        L = F.len
        nb = max(1, round(L / 3.0))
        sp = L / nb
        ops = []
        rng_f = random.Random(seed * 7919 + 100 * sum(ord(ch) for ch in side))
        for f in range(floors):
            for i in range(nb):
                a, b = i * sp + 0.6, min(i * sp + 2.4, L - 0.3)
                if b - a < 1.0:
                    continue
                z0, z1 = zf(f) + 1.2, zf(f) + 2.9
                window_lite(F, a, b, z0, z1, 'wood_white', rng_f, 'corr', 2)
                ops.append((a, b, z0, z1))
        wall(F, 0, L, 0, par, ops)
        plinth_and_cap(F, 0, L, par)
        for f in range(floors):
            F.box('band', 0, L, -0.03, 0, zf(f) + 2.9, zf(f) + 3.12)
        F.box('band', 0, L, -0.05, 0, top, top + 0.28)
        downpipe(F, 0.3, par)
        downpipe(F, L - 0.3, par)
    # Single flat roof ring slab, tiled into four non-overlapping rectangles around the hole.
    slabs = (
        (ou0, ou1, ov0, cv0),   # north bar
        (ou0, ou1, cv1, ov1),   # south bar
        (ou0, cu0, cv0, cv1),   # west bar
        (cu1, ou1, cv0, cv1),   # east bar
    )
    for u0, u1, v0, v1 in slabs:
        box('roof', u0, u1, -v1, -v0, top - 0.3, top)
        for _ in range(2):
            pu = rng.uniform(u0 + 1.5, max(u0 + 1.6, u1 - 3.5))
            pv = rng.uniform(v0 + 1.5, max(v0 + 1.6, v1 - 2.5))
            pu1 = min(u1 - 0.3, pu + rng.uniform(1.0, 2.6))
            pv1 = min(v1 - 0.3, pv + rng.uniform(0.8, 1.8))
            box('roof_patch', pu, pu1, -pv1, -pv, top, top + 0.01)
    # Roof vents / machine-room boxes sit well inside the wide bars, clear of the parapets.
    for fr in (0.24, 0.66):
        cu = ou0 + fr * (ou1 - ou0)
        cv = (cv1 + ov1) / 2 + (0.18 if fr < 0.5 else -0.12) * (ov1 - cv1)
        box('band', cu - 0.8, cu + 0.8, -cv - 0.8, -cv + 0.8, top, top + 0.9)
        box('galv', cu - 0.88, cu + 0.88, -cv - 0.88, -cv + 0.88, top + 0.9, top + 0.97)
    if mosaic_on:
        from site_extras import mosaic_panel
        mosaic_panel(rect_faces(outer)[mosaic_on])
    return par
