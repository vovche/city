"""Building blocks of the school: main block, entrance, wings, towers, mosaic, lettering, roofs."""
import math
import random

from school_geo import (FH, MAIN_PAR, MAIN_TOP, PL, R, T, Face, ac_unit, add_face, beam, box, cyl, door,
                        downpipe, plinth_and_cap, roof, wall, window, zf)

EX0, EX1, EY0 = -9.0, 9.0, -15.5      # entrance block
ENT_TOP, ENT_PAR = 7.8, 8.5
CX0, CX1, CY1 = -33.0, -15.0, 28.0    # canteen wing
CAN_TOP, CAN_PAR = PL + 7.8, PL + 8.3
GX0, GX1, GY1 = 15.0, 33.0, 37.0      # gym wing
GYM_TOP, GYM_PAR = 8.4, 8.8
TOWERS = ((-13.0, -8.0), (8.0, 13.0))
TW_Y1, TW_TOP = 10.5, 13.4


def frame_for(group, rng_seed):
    # Some classrooms got PVC windows from sponsors, most still have white-painted wood.
    return 'pvc' if random.Random(rng_seed * 31 + group).random() < 0.35 else 'wood_white'


# ---------------------------------------------------------------- main classroom block
def main_block():
    front = Face(-33, -7.5, 0, -1, 66)
    back = Face(33, 7.5, 0, 1, 66)
    west = Face(-33, 7.5, -1, 0, 15)
    east = Face(33, -7.5, 1, 0, 15)

    ops = []
    for f in range(3):
        for i in range(22):
            if f < 2 and 8 <= i <= 13:
                continue                    # hidden behind the entrance block
            u = 3 * i
            z0 = zf(f) + 0.85
            rng = random.Random(100 * f + i)
            if i in (0, 21):                # toilets / storage: narrow frosted windows
                o = (u + 0.9, u + 2.1, zf(f) + 1.5, zf(f) + 2.9)
                window(front, *o, 'wood_white', rng, frost=True, n=2)
            else:
                g = (i - 1) // 3
                o = (u + 0.45, u + 2.55, z0, zf(f) + 3.0)
                window(front, *o, frame_for(g + 10 * f, 1), rng, 'class', n=3)
            ops.append(o)
    wall(front, 0, 66, 0, MAIN_PAR, ops)

    ops = []
    tower_u = [(33 - b, 33 - a) for a, b in TOWERS]
    for f in range(3):
        for i in range(22):
            u = 3 * i
            if f < 2 and (i <= 5 or i >= 16):
                continue                    # behind the gym and canteen wings
            o = (u + 0.6, u + 2.4, zf(f) + 1.2, zf(f) + 2.9)
            if any(o[0] < b + 0.2 and o[1] > a - 0.2 for a, b in tower_u):
                continue
            window(back, *o, 'wood_white', random.Random(7000 + 100 * f + i), 'corr', n=3, grille=(f == 0))
            ops.append(o)
    wall(back, 0, 66, 0, MAIN_PAR, ops)

    wall(west, T, 15 - T, 0, MAIN_PAR, [])
    ops = []
    for f in range(3):
        o = (6.75, 8.25, zf(f) + 1.3, zf(f) + 2.9)
        window(east, *o, 'wood_white', random.Random(900 + f), 'corr', n=2)
        ops.append(o)
    wall(east, T, 15 - T, 0, MAIN_PAR, ops)

    for F in (front, back):
        plinth_and_cap(F, 0, 66, MAIN_PAR)
        for f in range(3):        # concrete lintel band over each window row
            F.box('band', 0, 66, -0.03, 0, zf(f) + 3.0, zf(f) + 3.22)
        F.box('band', 0, 66, -0.05, 0, MAIN_TOP, MAIN_TOP + 0.28)
    for F in (west, east):
        plinth_and_cap(F, 0, 15, MAIN_PAR)
    for u in (0.35, 23.6, 42.4, 65.65):
        downpipe(front, u, MAIN_PAR)
    for u in (19.0, 47.0):
        downpipe(back, u, MAIN_PAR)
    ac_unit(front, 4.5, zf(2) + 0.5)
    ac_unit(front, 52.5, zf(1) + 0.4)

    roof(-33, 33, -7.5, 7.5, MAIN_TOP, R, 9)
    for x in (-24.0, -2.0, 21.0):   # roof hatches
        box('band', x, x + 1.4, 1.5, 2.9, MAIN_TOP, MAIN_TOP + 0.9)
        box('galv', x - 0.05, x + 1.45, 1.45, 2.95, MAIN_TOP + 0.9, MAIN_TOP + 0.96)
    for x in (-29.0, -16.5, 6.0, 15.5, 28.0):   # brick vent stacks
        y = R.uniform(-3.5, 3.5)
        box('brick', x, x + 0.9, y, y + 0.65, MAIN_TOP, MAIN_TOP + 1.4)
        box('band', x - 0.08, x + 0.98, y - 0.08, y + 0.73, MAIN_TOP + 1.4, MAIN_TOP + 1.5)
    for x, y, h in ((-6.0, -4.5, 3.5), (11.0, 4.0, 2.6), (-20.0, 5.0, 3.0)):   # TV / radio masts
        beam('metal_dark', (x, y, MAIN_TOP), (x, y, MAIN_TOP + h), 0.05)
        for k in range(3):
            z = MAIN_TOP + h - 0.3 - 0.45 * k
            beam('metal_dark', (x - 0.6 + 0.1 * k, y, z), (x + 0.6 - 0.1 * k, y, z), 0.025)
        for dx, dy in ((1.6, 0), (-0.8, 1.4), (-0.8, -1.4)):
            beam('metal_dark', (x, y, MAIN_TOP + h * 0.8), (x + dx, y + dy, MAIN_TOP), 0.012)
    beam('galv', (32.5, 0, MAIN_PAR), (32.5, 0, MAIN_PAR + 3.0), 0.03)   # lightning rod
    mosaic(west)


# ---------------------------------------------------------------- mosaic «Знання — світло»
MW, MH, MP = 42, 28, 0.25


def mosaic_color(i, j, rng):
    r = math.hypot(i - 30.5, j - 20.5)
    a = math.degrees(math.atan2(j - 20.5, i - 30.5)) % 30
    if r < 3.2:
        return 'm_yellow'
    if r < 5.0:
        return 'm_orange'
    if 5.7 < r < 9.2 and (a < 5 or a > 25):
        return 'm_yellow'
    k = abs(i - 20.5) / 14.5
    if k <= 1.0:
        top = 11.0 + 1.6 * k
        bot = 3.0 + 1.0 * k
        if bot - 1.2 <= j < bot:
            return 'm_red'
        if bot <= j <= top:
            if abs(i - 20.5) < 0.6:
                return 'm_red'
            if j in (5, 7, 9) and (8 <= i <= 18 or 23 <= i <= 33) and j < top - 1:
                return 'm_grey'
            return 'm_white'
    if i in (20, 21) and 12 <= j <= 20:
        return 'm_green'
    for cx, cy, s in ((17.5, 17.0, -1), (24.0, 19.0, 1)):
        du, dv = i - cx, j - cy
        if (du / 3.0) ** 2 + ((dv - s * 0.45 * du) / 1.1) ** 2 < 1:
            return 'm_green'
    for sx, sy in ((5, 23), (11, 25), (4, 16), (14, 21), (8, 19)):
        if abs(i - sx) + abs(j - sy) <= 1 and (i == sx or j == sy):
            return 'm_yellow'
    if j <= 1:
        return 'm_green' if (i + 2 * j) // 3 % 2 == 0 else 'm_blue_d'
    if rng.random() < 0.14:
        return 'm_blue_d'
    return 'm_blue_l' if j >= 14 + (i % 3 == 0) else 'm_blue'


def mosaic(F):
    rng = random.Random(42)
    u0 = (F.len - MW * MP) / 2
    z0 = 2.7
    F.box('band', u0 - 0.2, u0 + MW * MP + 0.2, -0.04, 0, z0 - 0.2, z0 + MH * MP + 0.2)
    F.box('mortar', u0, u0 + MW * MP, -0.05, -0.04, z0, z0 + MH * MP)
    for i in range(MW):
        for j in range(MH):
            if rng.random() < 0.025:
                continue                  # fallen-out tiles
            m = mosaic_color(i, j, rng)
            e = rng.uniform(-0.004, 0.004)
            u, z = u0 + i * MP, z0 + j * MP
            F.box(m, u + 0.012, u + MP - 0.012, -0.075 + e, -0.05, z + 0.012, z + MP - 0.012)


# ---------------------------------------------------------------- lettering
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


# ---------------------------------------------------------------- entrance block
def entrance_block():
    front = Face(EX0, EY0, 0, -1, 18)
    west = Face(EX0, -7.5, -1, 0, 8)
    east = Face(EX1, EY0, 1, 0, 8)
    rng = random.Random(55)
    lobby = (1.5, 16.5, PL, 4.0)
    ribbon = (1.0, 17.0, 5.0, 6.9)
    wall(front, 0, 18, 0, ENT_PAR, [lobby, ribbon], mat='plaster')
    # Glazed lobby: aluminium curtain wall with a double door in the middle.
    for k in range(11):
        u = 1.5 + 1.5 * k
        front.box('alu', u - 0.04, u + 0.04, 0.08, 0.26, PL, 4.0)
    for z in (PL, 2.9, 3.96):
        front.box('alu', 1.5, 16.5, 0.08, 0.26, z, z + 0.06)
    front.box('glass', 1.5, 16.5, 0.16, 0.17, PL, 4.0)
    door(front, 7.8, 10.2, PL, 2.9, mat='alu', leaves=2, canopy=False)
    front.box('lobby_wall', 0, 18, 5.5, 5.55, PL, 4.2)
    front.box('lobby_floor', 0, 18, 0.2, 5.5, PL - 0.05, PL)
    front.box('ceiling', 0, 18, 0.2, 5.5, 4.0, 4.05)
    for u in (4.0, 14.0):                  # ficus tubs in the lobby
        front.box('pot', u - 0.3, u + 0.3, 2.0, 2.6, PL, PL + 0.5)
        front.box('plant', u - 0.55, u + 0.55, 1.75, 2.85, PL + 0.5, PL + 2.0)
    for k in range(8):                     # second floor ribbon: library + teachers' room
        u = 1.0 + 2.0 * k
        window(front, u, u + 2.0, 5.0, 6.9, 'pvc', rng, 'office', n=2)
    front.box('plaster_trim', 0, 18, -0.04, 0, 6.9, 7.05)
    lettering(front, 'ШКОЛА', 9.0, 7.2, 0.155)
    plinth_and_cap(front, 0, 18, ENT_PAR)
    # Plaque, school bell, CCTV camera.
    front.box('sign_blue', 0.25, 1.25, -0.03, 0, 1.6, 2.3)
    front.box('letters', 0.6, 0.9, -0.035, -0.03, 2.05, 2.2)
    front.disc('bell_red', 0.75, 3.5, 0.16, 0.12)
    front.box('metal_dark', 0.72, 0.78, -0.05, 0, 3.2, 3.5)
    front.box('cam_white', 17.1, 17.4, -0.35, -0.1, 3.7, 3.9)
    front.box('metal_dark', 17.22, 17.28, -0.12, 0, 3.75, 3.85)
    for F in (west, east):
        ops = [(3.25, 4.75, 1.5, 3.4), (3.25, 4.75, 5.0, 6.9)]
        window(F, *ops[0], 'pvc', rng, 'office', n=2)
        window(F, *ops[1], 'pvc', rng, 'office', n=2)
        wall(F, T, 8, 0, ENT_PAR, ops, mat='plaster')
        plinth_and_cap(F, T, 8, ENT_PAR)
    ac_unit(east, 5.6, 5.3)
    ac_unit(west, 2.4, 5.4)
    roof(EX0, EX1, EY0, -7.5 + T, ENT_TOP, rng, 3)
    downpipe(front, 0.3, ENT_PAR)
    downpipe(front, 17.7, ENT_PAR)
    # Porch, steps, canopy on columns, ramp with handrails.
    box('granite', -6.5, 6.5, -19.0, EY0, 0, PL)
    for k in (1, 2):
        box('step', -6.5, 6.5, -19.0 - 0.35 * k, -19.0 - 0.35 * (k - 1), 0, PL - 0.2 * k)
    box('band', -6.8, 6.8, -19.2, EY0, 4.15, 4.45)
    box('alu_comp', -6.85, 6.85, -19.25, -19.15, 4.0, 4.6)
    for x in (-6.85, 6.75):
        box('alu_comp', x, x + 0.1, -19.25, EY0, 4.0, 4.6)
    for x in (-5.5, -2.0, 2.0, 5.5):
        cyl('column_white', x, -18.6, 0.2, PL, 4.15, 12)
        box('granite', x - 0.3, x + 0.3, -18.9, -18.3, PL, PL + 0.15)
    y0, y1 = -18.4, -16.9
    add_ramp('step', 6.5, 13.7, y0, y1, PL)
    for y in (y0 + 0.05, y1 - 0.05):
        for k in range(7):
            x = 6.6 + 1.15 * k
            zr = PL * (1 - (x - 6.5) / 7.2)
            beam('rail', (x, y, zr), (x, y, zr + 0.9), 0.04)
        beam('rail', (6.5, y, PL + 0.9), (13.7, y, 0.9), 0.045)
        beam('rail', (6.5, y, PL + 0.7), (13.7, y, 0.7), 0.03)
    for x in (-6.4, 6.4):                  # handrails along the steps
        beam('rail', (x, -19.7, 0.9), (x, -18.9, PL + 0.9), 0.04)
        beam('rail', (x, -19.7, 0.0), (x, -19.7, 0.9), 0.04)


def add_ramp(mat, x0, x1, y0, y1, h):
    a, b = (x0, y0, h), (x0, y1, h)
    c, d = (x1, y1, 0.0), (x1, y0, 0.0)
    e, f = (x0, y0, 0.0), (x0, y1, 0.0)
    cen = ((x0 * 2 + x1) / 3, (y0 + y1) / 2, h / 3)
    for q in ([a, b, c, d], [e, d, c, f], [a, e, f, b], [a, d, e], [b, f, c]):
        add_face(mat, q, cen)


# ---------------------------------------------------------------- canteen / assembly wing
def canteen_wing():
    west = Face(CX0, CY1, -1, 0, 20.5)
    east = Face(CX1, 7.5, 1, 0, 20.5)
    end = Face(CX1, CY1, 0, 1, 18)
    rng = random.Random(77)
    for F, flip in ((west, True), (east, False)):
        ops = []
        for k in range(6):
            uc = 2.75 + 3.0 * k
            if not flip and k == 5:
                door(F, uc - 0.7, uc + 0.7, 0.15, 2.4)       # kitchen goods entrance
                ops.append((uc - 0.7, uc + 0.7, 0.15, 2.4))
            else:
                o = (uc - 1.2, uc + 1.2, 1.6, 4.0)
                window(F, *o, 'wood_white', rng, 'corr', n=3)
                ops.append(o)
            o = (uc - 1.1, uc + 1.1, 5.2, 7.9)
            window(F, *o, 'wood_white', rng, 'hall', n=3)
            ops.append(o)
        wall(F, 0, 20.5, 0, CAN_PAR, ops)
        plinth_and_cap(F, 0, 20.5, CAN_PAR)
        F.box('band', 0, 20.5, -0.03, 0, 4.0, 4.22)
        F.box('band', 0, 20.5, -0.03, 0, 7.9, 8.12)
    # Kitchen exhaust duct climbing the courtyard wall.
    east.box('galv', 13.6, 14.2, -0.75, -0.15, 2.6, CAN_PAR + 1.6)
    east.box('galv', 13.5, 14.3, -0.85, -0.05, CAN_PAR + 1.6, CAN_PAR + 1.75)
    east.box('galv', 13.6, 14.2, -0.15, 0, 2.6, 3.2)
    ops = [(3.0, 4.6, 1.7, 3.1), (13.4, 14.6, 0.15, 2.3)]
    window(end, *ops[0], 'wood_white', rng, 'corr', n=2, grille=True)
    door(end, *ops[1], leaves=1)
    wall(end, T, 18 - T, 0, CAN_PAR, ops)
    plinth_and_cap(end, T, 18 - T, CAN_PAR)
    downpipe(end, 0.3, CAN_PAR)
    downpipe(end, 17.7, CAN_PAR)
    roof(CX0, CX1, 7.5 - T, CY1, CAN_TOP, rng, 4)
    for x, y in ((-28, 14), (-21, 22), (-25, 19)):
        box('galv', x, x + 1.2, y, y + 1.2, CAN_TOP, CAN_TOP + 0.9)
        box('metal_dark', x - 0.1, x + 1.3, y - 0.1, y + 1.3, CAN_TOP + 0.9, CAN_TOP + 1.0)


# ---------------------------------------------------------------- gym wing
def glass_block(F, u0, u1, z0, z1):
    F.box('glassblock', u0, u1, 0.2, 0.3, z0, z1)
    z = z0
    while z <= z1 + 1e-6:
        F.box('mortar', u0, u1, 0.18, 0.2, z - 0.012, z + 0.012)
        z += 0.2
    u = u0
    while u <= u1 + 1e-6:
        F.box('mortar', u - 0.012, u + 0.012, 0.18, 0.2, z0, z1)
        u += 0.2
    F.box('galv', u0 - 0.06, u1 + 0.06, -0.08, 0.2, z0 - 0.04, z0)


def gym_wing():
    west = Face(GX0, GY1, -1, 0, 29.5)
    east = Face(GX1, 7.5, 1, 0, 29.5)
    end = Face(GX1, GY1, 0, 1, 18)
    rng = random.Random(88)
    for F, changing_u in ((west, 26.5), (east, 3.0)):
        ops = []
        for k in range(4):
            uc = (6.0 + 5.4 * k) if F is east else (23.5 - 5.4 * k)
            o = (uc - 2.1, uc + 2.1, 3.8, 7.4)
            glass_block(F, *o)
            ops.append(o)
        for z0 in (1.6, 5.2):              # changing rooms: two levels of frosted windows
            o = (changing_u - 0.9, changing_u + 0.9, z0, z0 + 1.2)
            window(F, *o, 'wood_white', rng, frost=True, n=2)
            ops.append(o)
        wall(F, 0, 29.5, 0, GYM_PAR, ops)
        plinth_and_cap(F, 0, 29.5, GYM_PAR)
        F.box('band', 0, 29.5, -0.03, 0, 7.4, 7.62)
        downpipe(F, 14.75, GYM_PAR)
    ops = [(7.8, 10.2, 0.15, 2.5), (2.5, 6.5, 4.2, 7.4), (11.5, 15.5, 4.2, 7.4)]
    door(end, *ops[0], leaves=2)
    glass_block(end, *ops[1])
    glass_block(end, *ops[2])
    wall(end, T, 18 - T, 0, GYM_PAR, ops)
    plinth_and_cap(end, T, 18 - T, GYM_PAR)
    end.box('sign_green', 8.55, 9.45, -0.05, 0, 3.3, 3.6)   # emergency exit sign
    roof(GX0, GX1, 7.5 - T, GY1, GYM_TOP, rng, 6)
    for y in (14.0, 22.0, 30.0):           # roof fans
        box('galv', 23.4, 24.6, y, y + 1.2, GYM_TOP, GYM_TOP + 0.6)
        cyl('metal_dark', 24.0, y + 0.6, 0.45, GYM_TOP + 0.6, GYM_TOP + 0.75, 10)


# ---------------------------------------------------------------- stair towers
def stair_towers():
    for a, b in TOWERS:
        back = Face(b, TW_Y1, 0, 1, b - a)
        west = Face(a, TW_Y1, -1, 0, 3.0)
        east = Face(b, 7.5, 1, 0, 3.0)
        rng = random.Random(int(a * 10))
        ops = []
        uc = (b - a) / 2
        for f in range(3):
            o = (uc - 0.8, uc + 0.8, zf(f) + 2.3, zf(f) + 4.1)
            window(back, *o, 'wood_white', rng, 'corr', n=2)
            ops.append(o)
        d = (uc - 0.7, uc + 0.7, 0.15, 2.3)
        door(back, *d)
        ops.append(d)
        wall(back, 0, b - a, 0, TW_TOP, ops)
        wall(west, 0, 3.0 - T, 0, TW_TOP, [])
        wall(east, T, 3.0, 0, TW_TOP, [])
        plinth_and_cap(back, 0, b - a, TW_TOP)
        plinth_and_cap(west, 0, 3.0, TW_TOP)
        plinth_and_cap(east, 0, 3.0, TW_TOP)
        box('roof', a + T, b - T, 7.5, TW_Y1 - T, TW_TOP - 0.6, TW_TOP - 0.3)


def build():
    main_block()
    entrance_block()
    canteen_wing()
    gym_wing()
    stair_towers()
    # Blind area around the whole building.
    for x0, x1, y0, y1 in ((-34, 34, -8.5, 8.5), (EX0 - 1, EX1 + 1, EY0 - 1, -7.5),
                           (CX0 - 1, CX1 + 1, 7.5, CY1 + 1), (GX0 - 1, GX1 + 1, 7.5, GY1 + 1),
                           (-14, 14, 7.5, TW_Y1 + 1)):
        box('step', x0, x1, y0, y1, -0.05, 0.02)
