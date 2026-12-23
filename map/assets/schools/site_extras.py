"""Stair tower and mosaic panel in the site frame (see site_parts)."""
import math
import random

from school_geo import FH, PL, T, box, door, downpipe, plinth_and_cap, wall, zf
from site_parts import rect_faces, window_lite


def stair_tower(r, outer_side, floors=3, seed=9):
    """Stair tower attached to a block; outer_side gets tall windows and the door."""
    u0, u1, v0, v1 = r
    faces = rect_faces(r)
    top = PL + floors * FH + 2.0
    rng = random.Random(seed)
    for side in ('umin', 'umax', 'vmin', 'vmax'):
        F = faces[side]
        if side == outer_side:
            ops = []
            uc = F.len / 2
            for f in range(floors):
                o = (uc - 0.8, uc + 0.8, zf(f) + 2.3, min(zf(f) + 4.1, top - 0.4))
                window_lite(F, *o, 'wood_white', rng, 'corr', 2)
                ops.append(o)
            d = (uc - 0.7, uc + 0.7, 0.15, 2.3)
            door(F, *d)
            ops.append(d)
            wall(F, 0, F.len, 0, top, ops)
            plinth_and_cap(F, 0, F.len, top)
            downpipe(F, 0.3, top)
        else:
            # side or attached face: blank inset wall (attached face is hidden inside)
            wall(F, T, F.len - T, 0, top, [])
            plinth_and_cap(F, T, F.len - T, top)
    box('roof', u0 + T, u1 - T, -v1 + T, -v0 - T, top - 0.6, top - 0.3)
    return top


def mosaic_panel(F):
    """Lite mosaic panel (30x20 tiles): sun, open book, blue sky, green base."""
    MP, MW, MH = 0.35, 30, 20
    u0 = (F.len - MW * MP) / 2
    z0 = 2.7
    F.box('band', u0 - 0.2, u0 + MW * MP + 0.2, -0.04, 0, z0 - 0.2, z0 + MH * MP + 0.2)
    F.box('mortar', u0, u0 + MW * MP, -0.05, -0.04, z0, z0 + MH * MP)
    rng = random.Random(42)

    def color(i, j):
        x, y = i / (MW - 1), j / (MH - 1)
        r = math.hypot(x - 0.72, y - 0.72)
        a = math.degrees(math.atan2(y - 0.72, x - 0.72)) % 30
        if r < 0.09:
            return 'm_yellow'
        if r < 0.15:
            return 'm_orange'
        if 0.19 < r < 0.27 and (a < 5 or a > 25):
            return 'm_yellow'
        k = abs(x - 0.5) / 0.42
        if k <= 1.0:
            topy = 0.55 + 0.25 * k
            boty = 0.16 + 0.12 * k
            if boty - 0.07 <= y < boty:
                return 'm_red'
            if boty <= y <= topy:
                if abs(x - 0.5) < 0.02:
                    return 'm_red'
                if j % 4 == 1 and (0.22 < x < 0.47 or 0.53 < x < 0.78) and y < topy - 0.08:
                    return 'm_grey'
                return 'm_white'
        if j <= 1:
            return 'm_green' if (i + 2 * j) // 3 % 2 == 0 else 'm_blue_d'
        if rng.random() < 0.12:
            return 'm_blue_d'
        return 'm_blue_l' if y > 0.65 else 'm_blue'

    for i in range(MW):
        for j in range(MH):
            if rng.random() < 0.025:
                continue
            e = rng.uniform(-0.004, 0.004)
            u, z = u0 + i * MP, z0 + j * MP
            F.box(color(i, j), u + 0.012, u + MP - 0.012, -0.075 + e, -0.05, z + 0.012, z + MP - 0.012)
