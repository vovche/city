"""Panel 9-storey apartment block (Ukrainian 1-464 style), 3 entrance sections.

Deterministic Blender build: geometry is generated from a seeded RNG, one mesh per material.
Outputs (next to this file): panel9.blend, panel9.glb, renders/*.png.

Run: blender --background --python build_panel9.py -- [--no-render] [--samples N]
Frame: +X along the long facade, -Y = entrance facade, +Z up, origin at ground centre.
"""
import json
import math
import os
import random
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
ARGS = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
RENDER = '--no-render' not in ARGS
SAVE_BLEND = '--no-blend' not in ARGS
SAMPLES = int(ARGS[ARGS.index('--samples') + 1]) if '--samples' in ARGS else 64

def _arg(flag, default, cast=str):
    return cast(ARGS[ARGS.index(flag) + 1]) if flag in ARGS else default

# Hero-panel pilot parameterisation (2026-12-16). With no flags this reproduces the
# original 3-section, 57.6 x 12 m, 9-storey, seed 9464 model. `--length` picks the
# number of 6-bay entrance sections and scales the bay module so the wall outline
# matches the OSM MRR; `--depth`, `--floors` come from the footprint / OSM levels;
# `--seed` (from the OSM way id) drives the random details.
SEED = _arg('--seed', 9464, int)
LENGTH = _arg('--length', 57.6, float)
DEPTH = _arg('--depth', 12.0, float)
FLOORS = _arg('--floors', 9, int)
OUT_GLB = _arg('--out', os.path.join(HERE, 'panel9.glb'))
OUT_BLEND = _arg('--blend', os.path.join(HERE, 'panel9.blend'))
# LOD stages (see build_panel9_lod.py): `bake` renders orthographic facade views of the full
# model, `build` exports the box-massed model_lod.glb with the composed atlas. Neither stage
# runs on the default path, which stays byte-identical to the original full model.
LOD_STAGE = _arg('--lod-stage', None)
LOD_OUT_DIR = _arg('--lod-out-dir', None)
LOD_ATLAS = _arg('--lod-atlas', None)
LOD_LAYOUT = _arg('--lod-layout', None)
LOD_ID = _arg('--lod-id', None)
SEED_OFFSET = SEED - 9464

R = random.Random(SEED)

BAY_BASE = 3.2     # original panel module along the facade
NB = 6             # bays per entrance section
SECTIONS = max(1, int(round(LENGTH / (BAY_BASE * NB))))
BAY = LENGTH / (SECTIONS * NB)   # exact 3.2 at the default 57.6 m length
FH = 2.8           # storey height
PLINTH = 1.1       # ground floor level above grade
WALL = 0.3
ATTIC = 1.5        # technical floor band
L = BAY * NB * SECTIONS
X0, X1 = -L / 2, L / 2
Y0, Y1 = -DEPTH / 2, DEPTH / 2
ZTOP = PLINTH + FLOORS * FH
ZROOF = ZTOP + ATTIC

FRONT = ['W', 'B', 'W', 'S', 'W', 'B']   # S = stair + entrance
BACK = ['B', 'W', 'K', 'K', 'W', 'B']    # K = kitchen window (narrower)


def zf(f):
    return PLINTH + f * FH


# ---------------------------------------------------------------- geometry store
GEO = {}
BUILDING = set()


def add_face(mat, pts):
    v, f = GEO.setdefault(mat, ([], []))
    i = len(v)
    v.extend(pts)
    f.append(tuple(range(i, i + len(pts))))


def box(mat, x0, x1, y0, y1, z0, z1):
    x0, x1 = sorted((x0, x1))
    y0, y1 = sorted((y0, y1))
    z0, z1 = sorted((z0, z1))
    if x1 - x0 < 1e-4 or y1 - y0 < 1e-4 or z1 - z0 < 1e-4:
        return
    p = {(i, j, k): ((x0, x1)[i], (y0, y1)[j], (z0, z1)[k]) for i in (0, 1) for j in (0, 1) for k in (0, 1)}
    for q in ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)), ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)), \
             ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)), ((0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)), \
             ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)), ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)):
        add_face(mat, [p[c] for c in q])


def disc(mat, c, n, r, seg=12, depth=0.03):
    """Thin disc (satellite dish / fan) at centre c facing horizontal normal n=(nx, ny)."""
    nx, ny = n
    tx, ty = -ny, nx
    front, back = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        u, w = math.cos(a) * r, math.sin(a) * r
        front.append((c[0] + tx * u + nx * depth, c[1] + ty * u + ny * depth, c[2] + w))
        back.append((c[0] + tx * u, c[1] + ty * u, c[2] + w))
    add_face(mat, front if (tx * ny - ty * nx) < 0 else front[::-1])
    add_face(mat, back[::-1] if (tx * ny - ty * nx) < 0 else back)
    for i in range(seg):
        j = (i + 1) % seg
        add_face(mat, [back[i], back[j], front[j], front[i]])


# Facade-relative helpers: `d` is depth from the outer wall plane, positive = into the building.
def yo(side):
    return Y0 if side < 0 else Y1


def yd(side, d):
    return yo(side) - side * d


def fbox(mat, side, x0, x1, d0, d1, z0, z1):
    box(mat, x0, x1, yd(side, d0), yd(side, d1), z0, z1)


# ---------------------------------------------------------------- facade parts
def column(side, xa, xb, openings):
    """Wall slab of one bay over full height with rectangular openings (sorted by z)."""
    z = 0.0
    for (ox0, ox1, oz0, oz1) in sorted(openings, key=lambda o: o[2]):
        fbox('concrete', side, xa, xb, 0, WALL, z, oz0)
        fbox('concrete', side, xa, ox0, 0, WALL, oz0, oz1)
        fbox('concrete', side, ox1, xb, 0, WALL, oz0, oz1)
        z = oz1
    fbox('concrete', side, xa, xb, 0, WALL, z, ZROOF)


def interior(side, x0, x1, z0, z1, rng):
    mat = rng.choices(['interior', 'curtain_beige', 'curtain_white', 'curtain_brown'], [6, 2, 2, 1])[0]
    fbox(mat, side, x0 - 0.3, x1 + 0.3, 0.75, 0.78, z0 - 0.2, z1 + 0.2)
    if mat != 'interior':
        # Curtains hang from the top: leave a dark gap at the bottom on some windows.
        fbox('interior', side, x0 - 0.3, x1 + 0.3, 0.8, 0.83, z0 - 0.2, z1 + 0.2)


def window(side, x0, x1, z0, z1, frame, rng, door=False, sashes=None, grille=False):
    t, f0, f1 = 0.06, 0.10, 0.17
    fbox(frame, side, x0, x1, f0, f1, z0, z0 + t)
    fbox(frame, side, x0, x1, f0, f1, z1 - t, z1)
    fbox(frame, side, x0, x0 + t, f0, f1, z0, z1)
    fbox(frame, side, x1 - t, x1, f0, f1, z0, z1)
    n = sashes or (2 if x1 - x0 < 1.6 else 3)
    for i in range(1, n):
        x = x0 + (x1 - x0) * i / n
        fbox(frame, side, x - t / 2, x + t / 2, f0, f1, z0, z1)
    if frame == 'wood_old':
        zt = z0 + (z1 - z0) * 0.72
        fbox(frame, side, x0, x1, f0, f1, zt - t / 2, zt + t / 2)
    gz0 = z0
    if door:
        gz0 = z0 + 0.9
        fbox(frame, side, x0, x1, f0 + 0.01, f1 - 0.01, z0, gz0)
    fbox('glass', side, x0, x1, 0.135, 0.145, gz0, z1)
    # Outer sill
    fbox('flashing', side, x0 - 0.05, x1 + 0.05, -0.06, 0.1, z0 - 0.04, z0)
    interior(side, x0, x1, z0, z1, rng)
    if grille:
        for i in range(int((x1 - x0) / 0.14) + 1):
            x = x0 + 0.05 + i * 0.14
            if x < x1 - 0.03:
                fbox('grille', side, x - 0.012, x + 0.012, -0.08, -0.055, z0, z1)
        for z in (z0 + 0.05, (z0 + z1) / 2, z1 - 0.05):
            fbox('grille', side, x0 - 0.02, x1 + 0.02, -0.09, -0.065, z - 0.015, z + 0.015)


def ac_unit(side, x, z):
    fbox('ac_white', side, x - 0.4, x + 0.4, -0.32, -0.02, z, z + 0.55)
    disc('vent_dark', (x, yd(side, -0.33), z + 0.28), (0, -1 if side < 0 else 1), 0.19, 10, 0.005)
    fbox('metal_dark', side, x - 0.38, x - 0.34, -0.3, 0, z - 0.12, z)
    fbox('metal_dark', side, x + 0.34, x + 0.38, -0.3, 0, z - 0.12, z)


def dish(side, x, z):
    disc('ac_white', (x, yd(side, -0.45), z), (0, -1 if side < 0 else 1), 0.3, 14, 0.06)
    fbox('metal_dark', side, x - 0.02, x + 0.02, -0.45, 0, z - 0.02, z + 0.02)


def balcony(side, xa, xb, f, kind, rng):
    z = zf(f)
    x0, x1 = xa + 0.12, xb - 0.12
    out = 1.15
    fbox('concrete', side, x0, x1, -out, 0, z - 0.16, z)        # slab
    if kind == 'open':
        fbox('balcony_panel', side, x0, x1, -out, -out + 0.05, z, z + 1.0)
        for x in (x0, x1 - 0.05):
            fbox('balcony_panel', side, x, x + 0.05, -out, 0, z, z + 1.0)
        fbox('metal_dark', side, x0, x1, -out - 0.02, -out + 0.07, z + 1.0, z + 1.05)
        if rng.random() < 0.4:   # washing line
            for i in range(3):
                fbox('curtain_white', side, x0 + 0.3 + i * 0.6, x0 + 0.65 + i * 0.6, -out + 0.4, -out + 0.42, z + 1.25, z + 1.7)
        return
    panel = {'glazed_pvc': rng.choice(['siding_white', 'siding_beige']),
             'glazed_wood': 'balcony_panel', 'clad': rng.choice(['siding_beige', 'siding_white'])}[kind]
    frame = 'wood_old' if kind == 'glazed_wood' else 'pvc'
    top = zf(f + 1) - 0.16 if f < FLOORS - 1 else zf(f + 1) - 0.25
    fbox(panel, side, x0, x1, -out, -out + 0.06, z, z + 1.0)
    for x in (x0, x1 - 0.06):
        fbox(panel, side, x, x + 0.06, -out, 0, z, z + 1.0)
    if kind == 'clad':           # fully clad with a small window strip
        fbox(panel, side, x0, x1, -out, -out + 0.06, z + 1.0, top)
        window_strip(side, x0 + 0.4, x1 - 0.4, z + 1.25, top - 0.25, -out, frame, 2)
    else:
        window_strip(side, x0, x1, z + 1.0, top, -out, frame, 4)
        # side glazing
        for x in (x0, x1 - 0.06):
            fbox(frame, side, x, x + 0.06, -out, 0, z + 1.0, top)
            fbox('glass', side, x + 0.02, x + 0.04, -out, 0, z + 1.0, top)
    if f == FLOORS - 1:          # roof over the top balcony
        fbox('flashing', side, x0 - 0.05, x1 + 0.05, -out - 0.1, 0, top, top + 0.08)


def window_strip(side, x0, x1, z0, z1, d, frame, n):
    t = 0.06
    fbox(frame, side, x0, x1, d, d + 0.06, z0, z0 + t)
    fbox(frame, side, x0, x1, d, d + 0.06, z1 - t, z1)
    for i in range(n + 1):
        x = x0 + (x1 - x0 - t) * i / n
        fbox(frame, side, x, x + t, d, d + 0.06, z0, z1)
    fbox('glass', side, x0, x1, d + 0.025, d + 0.035, z0, z1)
    if frame == 'wood_old':
        zt = z0 + (z1 - z0) * 0.7
        fbox(frame, side, x0, x1, d, d + 0.06, zt - t / 2, zt + t / 2)


def seams_h(side, xa, xb, openings):
    for f in list(range(1, FLOORS + 1)) + [None]:
        z = zf(f) if f is not None else ZROOF - 0.02
        if any(o[2] - 0.05 < z < o[3] + 0.05 for o in openings):
            continue
        fbox('seam', side, xa, xb, -0.012, 0.0, z - 0.025, z + 0.025)


def seam_v(side, x):
    fbox('seam', side, x - 0.025, x + 0.025, -0.012, 0.0, PLINTH, ZROOF)


def facade_bay(side, xa, kind, f_rng):
    xb = xa + BAY
    cx = (xa + xb) / 2
    openings, jobs = [], []
    for f in range(FLOORS):
        z = zf(f)
        if kind == 'S':
            if f == 0:
                continue
            openings.append((cx - 0.6, cx + 0.6, z - 0.5, z + 0.7))
            jobs.append(('win', cx - 0.6, cx + 0.6, z - 0.5, z + 0.7, {'sashes': 2}))
        elif kind == 'B' and f > 0:
            openings.append((cx - 1.05, cx + 0.95, z + 0.05, z + 2.25))
            jobs.append(('spandrel', cx - 0.3, cx + 0.95, z + 0.05, z + 0.85, {}))
            jobs.append(('win', cx - 1.05, cx - 0.3, z + 0.05, z + 2.25, {'door': True, 'sashes': 1}))
            jobs.append(('win', cx - 0.3, cx + 0.95, z + 0.85, z + 2.25, {'sashes': 2}))
            jobs.append(('balcony', f))
        else:
            w = 1.2 if kind == 'K' else (1.8 if kind == 'B' else 1.5)
            openings.append((cx - w / 2, cx + w / 2, z + 0.85, z + 2.35))
            jobs.append(('win', cx - w / 2, cx + w / 2, z + 0.85, z + 2.35, {'grille': f == 0 and f_rng.random() < 0.5}))
    if kind == 'S' and side < 0:
        openings.append((cx - 0.75, cx + 0.75, 0.45, 2.55))
    # technical floor vent slot
    openings.append((cx - 0.45, cx + 0.45, ZTOP + 0.45, ZTOP + 0.8))
    fbox('vent_dark', side, cx - 0.45, cx + 0.45, 0.2, 0.25, ZTOP + 0.45, ZTOP + 0.8)
    column(side, xa, xb, openings)
    seams_h(side, xa, xb, openings)
    seam_v(side, xa)
    balcony_kind = f_rng.choices(['open', 'glazed_pvc', 'glazed_wood', 'clad'], [3, 4, 2, 2])[0]
    for job in jobs:
        if job[0] == 'spandrel':
            _, x0, x1, z0, z1, _ = job
            fbox('concrete', side, x0, x1, 0, WALL, z0, z1)
        elif job[0] == 'balcony':
            # Each flat glazes its own balcony: mostly the stack keeps one look, some differ.
            k = balcony_kind if f_rng.random() < 0.55 else f_rng.choice(['open', 'glazed_pvc', 'glazed_wood', 'clad'])
            balcony(side, xa, xb, job[1], k, f_rng)
        else:
            _, x0, x1, z0, z1, kw = job
            frame = 'pvc' if f_rng.random() < 0.65 else 'wood_old'
            window(side, x0, x1, z0, z1, frame, f_rng, **kw)
            if not kw.get('door') and kind in 'WK' and f_rng.random() < 0.16:
                ac_unit(side, x1 + 0.55, z0 + 0.3)
            if f_rng.random() < 0.035:
                dish(side, x0 - 0.5, z1 - 0.2)
    # plinth cladding
    if kind == 'S' and side < 0:
        fbox('plinth', side, xa, cx - 0.75, -0.05, 0, 0, PLINTH)
        fbox('plinth', side, cx + 0.75, xb, -0.05, 0, 0, PLINTH)
    else:
        fbox('plinth', side, xa, xb, -0.05, 0, 0, PLINTH)
        fbox('vent_dark', side, cx - 0.3, cx + 0.3, -0.06, 0, 0.35, 0.6)


def entrance(cx):
    s = -1
    fbox('door_metal', s, cx - 0.7, cx + 0.7, 0.12, 0.17, 0.45, 2.45)
    fbox('glass', s, cx - 0.4, cx - 0.1, 0.11, 0.12, 1.6, 2.1)
    fbox('metal_dark', s, cx + 0.45, cx + 0.6, 0.08, 0.12, 1.3, 1.6)          # handle plate
    fbox('ac_white', s, cx + 0.8, cx + 1.0, -0.04, 0, 1.3, 1.6)              # intercom
    fbox('interior', s, cx - 1.0, cx + 1.0, 1.5, 1.53, 0.3, 2.7)
    for i in range(3):                                                        # steps
        fbox('step_concrete', s, cx - 1.2, cx + 1.2, -1.7 + i * 0.3, 0.0, 0, 0.15 * (i + 1))
    fbox('step_concrete', s, cx - 1.2, cx + 1.2, -0.8, 0.0, 0, 0.45)
    fbox('concrete', s, cx - 1.4, cx + 1.4, -1.6, 0, 2.95, 3.1)             # canopy
    fbox('flashing', s, cx - 1.45, cx + 1.45, -1.65, 0.0, 3.1, 3.13)
    for x in (cx - 1.3, cx + 1.25):
        fbox('metal_dark', s, x, x + 0.05, -1.55, -1.5, 0.45, 2.95)
    fbox('ac_white', s, cx - 0.15, cx + 0.15, -0.12, 0, 2.62, 2.75)          # lamp


def gable(sign, rng, ladder):
    x_out = X0 if sign < 0 else X1
    xa, xb = sorted((x_out, x_out - sign * WALL))
    box('concrete', xa, xb, Y0, Y1, 0, ZROOF)
    xs0, xs1 = sorted((x_out, x_out + sign * 0.012))
    for k in range(1, 4):
        y = Y0 + k * DEPTH / 4
        box('seam', xs0, xs1, y - 0.025, y + 0.025, PLINTH, ZROOF)
    for f in range(1, FLOORS + 1):
        box('seam', xs0, xs1, Y0, Y1, zf(f) - 0.025, zf(f) + 0.025)
    xp0, xp1 = sorted((x_out, x_out + sign * 0.006))
    for _ in range(4):   # lighter repaired panels
        k, f = rng.randrange(4), rng.randrange(1, FLOORS)
        row0, row1 = Y0 + k * DEPTH / 4, Y0 + (k + 1) * DEPTH / 4
        box('patch', xp0, xp1, row0 + 0.05, row1 - 0.05, zf(f) + 0.05, zf(f + 1) - 0.05)
    xc0, xc1 = sorted((x_out, x_out + sign * 0.05))
    box('plinth', xc0, xc1, Y0, Y1, 0, PLINTH)
    if not ladder:
        return
    lx = x_out + sign * 0.35
    yc = -1.0
    for y in (yc - 0.3, yc + 0.3):
        box('metal_rust', lx - 0.025, lx + 0.025, y - 0.025, y + 0.025, 2.4, ZROOF + 1.0)
    z = 2.6
    while z < ZROOF + 0.9:
        box('metal_rust', lx - 0.012, lx + 0.012, yc - 0.3, yc + 0.3, z - 0.012, z + 0.012)
        z += 0.3
    z = 2.6
    while z < ZROOF:
        a0, a1 = sorted((x_out, lx))
        box('metal_rust', a0, a1, yc - 0.32, yc - 0.28, z, z + 0.04)
        box('metal_rust', a0, a1, yc + 0.28, yc + 0.32, z, z + 0.04)
        z += 2.0
    z = 5.0
    while z < ZROOF:   # safety hoops
        ho = x_out + sign * 1.05
        h0, h1 = sorted((lx, ho))
        box('metal_rust', h0, h1, yc - 0.42, yc - 0.39, z, z + 0.03)
        box('metal_rust', h0, h1, yc + 0.39, yc + 0.42, z, z + 0.03)
        hh0, hh1 = sorted((ho, ho + sign * 0.03))
        box('metal_rust', hh0, hh1, yc - 0.42, yc + 0.42, z, z + 0.03)
        for y in (yc - 0.4, yc, yc + 0.4):
            pass
        z += 0.9
    hb0, hb1 = sorted((x_out + sign * 0.8, x_out + sign * 1.05))
    for y in (yc - 0.4, yc + 0.4):
        box('metal_rust', hb0, hb1, y - 0.015, y + 0.015, 5.0, ZROOF)


def roof(rng, stair_xs):
    box('roof', X0, X1, Y0, Y1, ZROOF - 0.2, ZROOF + 0.05)
    t = WALL
    for (a, b, c, d) in ((X0, X1, Y0, Y0 + t), (X0, X1, Y1 - t, Y1), (X0, X0 + t, Y0, Y1), (X1 - t, X1, Y0, Y1)):
        box('concrete', a, b, c, d, ZROOF, ZROOF + 0.45)
    box('flashing', X0 - 0.04, X1 + 0.04, Y0 - 0.04, Y0 + t + 0.02, ZROOF + 0.45, ZROOF + 0.49)
    box('flashing', X0 - 0.04, X1 + 0.04, Y1 - t - 0.02, Y1 + 0.04, ZROOF + 0.45, ZROOF + 0.49)
    box('flashing', X0 - 0.04, X0 + t + 0.02, Y0, Y1, ZROOF + 0.45, ZROOF + 0.49)
    box('flashing', X1 - t - 0.02, X1 + 0.04, Y0, Y1, ZROOF + 0.45, ZROOF + 0.49)
    # roof railing
    x = X0 + 0.2
    while x <= X1 - 0.1:
        for y in (Y0 + 0.15, Y1 - 0.15):
            box('metal_dark', x - 0.02, x + 0.02, y - 0.02, y + 0.02, ZROOF + 0.49, ZROOF + 1.15)
        x += 2.4
    for y in (Y0 + 0.15, Y1 - 0.15):
        box('metal_dark', X0 + 0.2, X1 - 0.2, y - 0.02, y + 0.02, ZROOF + 1.12, ZROOF + 1.16)
        box('metal_dark', X0 + 0.2, X1 - 0.2, y - 0.01, y + 0.01, ZROOF + 0.8, ZROOF + 0.82)
    for cx in stair_xs:
        y0, y1 = Y0 + 0.6, Y0 + 5.0
        box('concrete', cx - 1.7, cx + 1.7, y0, y1, ZROOF, ZROOF + 2.7)
        box('roof', cx - 1.8, cx + 1.8, y0 - 0.1, y1 + 0.1, ZROOF + 2.7, ZROOF + 2.85)
        box('door_metal', cx - 1.72, cx - 1.69, y1 - 1.6, y1 - 0.7, ZROOF, ZROOF + 2.0)
        box('vent_dark', cx - 0.5, cx + 0.5, y0 - 0.01, y0, ZROOF + 1.7, ZROOF + 2.2)
        for dx, dy in ((-4.5, 2.5), (4.5, 2.5), (-3.0, 8.0), (3.5, 8.5)):
            vx, vy = cx + dx + rng.uniform(-0.4, 0.4), Y0 + dy
            box('brick', vx - 0.35, vx + 0.35, vy - 0.5, vy + 0.5, ZROOF, ZROOF + 1.0)
            box('flashing', vx - 0.42, vx + 0.42, vy - 0.57, vy + 0.57, ZROOF + 1.0, ZROOF + 1.06)
            box('vent_dark', vx - 0.25, vx + 0.25, vy - 0.4, vy + 0.4, ZROOF + 1.06, ZROOF + 1.07)
    for ax, ay in ((X0 + 9, 1.5), (X1 - 13, -1.0)):
        box('metal_dark', ax - 0.02, ax + 0.02, ay - 0.02, ay + 0.02, ZROOF, ZROOF + 3.2)
        for k, w in enumerate((1.4, 1.1, 0.8)):
            z = ZROOF + 2.2 + k * 0.35
            box('metal_dark', ax - w / 2, ax + w / 2, ay - 0.01, ay + 0.01, z, z + 0.02)


def gas_pipe(front_entrances):
    z = zf(1) + 0.3
    s = -1
    fbox('gas_yellow', s, X0 + 0.4, X1 - 0.4, -0.22, -0.14, z, z + 0.08)
    x = X0 + 0.6
    while x < X1 - 0.5:
        fbox('gas_yellow', s, x - 0.02, x + 0.02, -0.16, 0, z - 0.02, z + 0.02)
        x += 2.0
    for x in (X0 + 0.5, X1 - 0.5):   # risers down to grade
        fbox('gas_yellow', s, x - 0.04, x + 0.04, -0.22, -0.14, 0.6, z + 0.08)
        fbox('gas_yellow', s, x - 0.04, x + 0.04, -0.9, -0.14, 0.6, 0.68)
        fbox('gas_yellow', s, x - 0.04, x + 0.04, -0.9, -0.82, 0, 0.68)
    for cx in front_entrances:      # gas inlet into each stair
        fbox('gas_yellow', s, cx + 1.1, cx + 1.18, -0.22, 0, z - 0.6, z)


def build():
    stair_xs = []
    for s in range(SECTIONS):
        base = X0 + s * NB * BAY
        front = FRONT if s % 2 == 0 else FRONT[::-1]
        back = BACK if s % 2 == 0 else BACK[::-1]
        for i in range(NB):
            xa = base + i * BAY
            facade_bay(-1, xa, front[i], random.Random(SEED_OFFSET + 1000 * s + i))
            facade_bay(1, xa, back[i], random.Random(SEED_OFFSET + 5000 + 1000 * s + i))
            if front[i] == 'S':
                stair_xs.append(xa + BAY / 2)
                entrance(xa + BAY / 2)
    seam_v(-1, X1)
    seam_v(1, X1)
    gable(-1, R, ladder=False)
    gable(1, R, ladder=True)
    roof(R, stair_xs)
    gas_pipe(stair_xs)
    box('step_concrete', X0 - 1.0, X1 + 1.0, Y0 - 1.0, Y1 + 1.0, -0.05, 0.02)   # blind area


# ---------------------------------------------------------------- materials
PAL = {
    'concrete': ((0.36, 0.345, 0.31), 0.92, 'concrete'),
    'seam': ((0.50, 0.49, 0.46), 0.85, None),
    'patch': ((0.46, 0.46, 0.44), 0.9, 'concrete'),
    'plinth': ((0.24, 0.23, 0.21), 0.95, 'concrete'),
    'roof': ((0.08, 0.08, 0.08), 0.95, None),
    'flashing': ((0.55, 0.57, 0.58), 0.45, None),
    'pvc': ((0.70, 0.70, 0.68), 0.4, None),
    'wood_old': ((0.17, 0.14, 0.11), 0.85, None),
    'glass': ((0.05, 0.065, 0.075), 0.04, 'glass'),
    'interior': ((0.035, 0.032, 0.03), 1.0, None),
    'curtain_beige': ((0.62, 0.52, 0.38), 0.9, None),
    'curtain_white': ((0.80, 0.79, 0.76), 0.9, None),
    'curtain_brown': ((0.36, 0.22, 0.14), 0.9, None),
    'balcony_panel': ((0.42, 0.42, 0.40), 0.9, 'concrete'),
    'siding_white': ((0.66, 0.66, 0.64), 0.6, 'siding'),
    'siding_beige': ((0.60, 0.52, 0.38), 0.6, 'siding'),
    'metal_dark': ((0.10, 0.10, 0.10), 0.6, None),
    'metal_rust': ((0.24, 0.12, 0.07), 0.8, None),
    'gas_yellow': ((0.80, 0.62, 0.10), 0.55, None),
    'door_metal': ((0.30, 0.31, 0.32), 0.5, None),
    'ac_white': ((0.88, 0.88, 0.86), 0.45, None),
    'brick': ((0.45, 0.20, 0.13), 0.9, None),
    'vent_dark': ((0.03, 0.03, 0.03), 1.0, None),
    'step_concrete': ((0.33, 0.32, 0.30), 0.95, 'concrete'),
    'grille': ((0.12, 0.12, 0.12), 0.6, None),
}


def make_material(name, color, rough, kind):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = (*color, 1)
    bsdf.inputs['Roughness'].default_value = rough
    m['flat_color'] = color
    if kind == 'glass':
        bsdf.inputs['Metallic'].default_value = 0.3
        bsdf.inputs['Specular IOR Level'].default_value = 0.8
        bsdf.inputs['Alpha'].default_value = 0.55   # curtains and dark rooms show through
        if hasattr(m, 'surface_render_method'):
            m.surface_render_method = 'DITHERED'
        elif hasattr(m, 'blend_method'):
            m.blend_method = 'HASHED'
    if kind in ('concrete', 'siding'):
        tc = nt.nodes.new('ShaderNodeTexCoord')
        if kind == 'concrete':
            # Large blotches + vertical rain streaks + fine grain bump.
            mp = nt.nodes.new('ShaderNodeMapping')
            mp.inputs['Scale'].default_value = (0.25, 0.25, 0.25)
            n1 = nt.nodes.new('ShaderNodeTexNoise')
            n1.inputs['Scale'].default_value = 3.0
            n1.inputs['Detail'].default_value = 6.0
            ms = nt.nodes.new('ShaderNodeMapping')
            ms.inputs['Scale'].default_value = (1.3, 1.3, 0.09)
            n2 = nt.nodes.new('ShaderNodeTexNoise')
            n2.inputs['Scale'].default_value = 4.0
            n2.inputs['Detail'].default_value = 3.0
            r1 = nt.nodes.new('ShaderNodeMapRange')
            r1.inputs['From Min'].default_value = 0.35
            r1.inputs['From Max'].default_value = 0.65
            r1.inputs['To Min'].default_value = 0.82
            r1.inputs['To Max'].default_value = 1.12
            r2 = nt.nodes.new('ShaderNodeMapRange')
            r2.inputs['From Min'].default_value = 0.45
            r2.inputs['From Max'].default_value = 0.7
            r2.inputs['To Min'].default_value = 1.0
            r2.inputs['To Max'].default_value = 0.86
            mul = nt.nodes.new('ShaderNodeMath')
            mul.operation = 'MULTIPLY'
            mix = nt.nodes.new('ShaderNodeVectorMath')
            mix.operation = 'SCALE'
            rgb = nt.nodes.new('ShaderNodeRGB')
            rgb.outputs[0].default_value = (*color, 1)
            nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
            nt.links.new(mp.outputs['Vector'], n1.inputs['Vector'])
            nt.links.new(tc.outputs['Object'], ms.inputs['Vector'])
            nt.links.new(ms.outputs['Vector'], n2.inputs['Vector'])
            nt.links.new(n1.outputs['Fac'], r1.inputs['Value'])
            nt.links.new(n2.outputs['Fac'], r2.inputs['Value'])
            nt.links.new(r1.outputs['Result'], mul.inputs[0])
            nt.links.new(r2.outputs['Result'], mul.inputs[1])
            nt.links.new(rgb.outputs[0], mix.inputs[0])
            sep = nt.nodes.new('ShaderNodeSeparateXYZ')
            hz = nt.nodes.new('ShaderNodeMapRange')
            hz.inputs['From Min'].default_value = 0.0
            hz.inputs['From Max'].default_value = 3.5
            hz.inputs['To Min'].default_value = 0.72
            hz.inputs['To Max'].default_value = 1.0
            mul2 = nt.nodes.new('ShaderNodeMath')
            mul2.operation = 'MULTIPLY'
            nt.links.new(tc.outputs['Object'], sep.inputs[0])
            nt.links.new(sep.outputs['Z'], hz.inputs['Value'])
            nt.links.new(mul.outputs[0], mul2.inputs[0])
            nt.links.new(hz.outputs['Result'], mul2.inputs[1])
            nt.links.new(mul2.outputs[0], mix.inputs['Scale'])
            nt.links.new(mix.outputs[0], bsdf.inputs['Base Color'])
            n3 = nt.nodes.new('ShaderNodeTexNoise')
            n3.inputs['Scale'].default_value = 60.0
            bump = nt.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = 0.12
            nt.links.new(tc.outputs['Object'], n3.inputs['Vector'])
            nt.links.new(n3.outputs['Fac'], bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
        else:
            # Horizontal siding boards: bump from a Z wave.
            wave = nt.nodes.new('ShaderNodeTexWave')
            wave.bands_direction = 'Z'
            wave.inputs['Scale'].default_value = 1.6
            wave.inputs['Distortion'].default_value = 0.0
            bump = nt.nodes.new('ShaderNodeBump')
            bump.inputs['Strength'].default_value = 0.35
            nt.links.new(tc.outputs['Object'], wave.inputs['Vector'])
            nt.links.new(wave.outputs['Fac'], bump.inputs['Height'])
            nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    return m


def create_objects():
    col = bpy.data.collections.new('panel9')
    bpy.context.scene.collection.children.link(col)
    tris = 0
    for name in sorted(GEO):
        verts, faces = GEO[name]
        me = bpy.data.meshes.new(name)
        me.from_pydata(verts, [], faces)
        me.validate()
        mat = make_material(name, *PAL[name])
        me.materials.append(mat)
        uv = me.uv_layers.new(name='UVMap')
        for poly in me.polygons:
            n = poly.normal
            ax = max(range(3), key=lambda i: abs(n[i]))
            for li in poly.loop_indices:
                co = me.vertices[me.loops[li].vertex_index].co
                u, v = [(co.y, co.z), (co.x, co.z), (co.x, co.y)][ax]
                uv.data[li].uv = (u / 3.2, v / 2.8)
        ob = bpy.data.objects.new('panel9_' + name, me)
        col.objects.link(ob)
        BUILDING.add(ob.name)
        tris += sum(len(p.vertices) - 2 for p in me.polygons)
    return col, tris


# ---------------------------------------------------------------- LOD (box massing + baked atlas)
# Atlas layout in a 1024x1024 image, pixels with a top-left origin. The view renders are made
# at exactly these region sizes, so the composer only pastes them (plus flat swatches); the LOD
# box faces sample the region their world rectangle was rendered from.
LOD_REGIONS = {
    'front': (8, 8, 820, 372),
    'gable_east': (840, 8, 176, 372),
    'back': (8, 392, 820, 372),
    'gable_west': (840, 392, 176, 372),
    'roof': (8, 776, 820, 168),
    'swatches': (840, 776, 176, 168),
}
LOD_SWATCH_NAMES = ('concrete', 'roof', 'brick', 'plinth', 'metal_dark', 'flashing',
                    'balcony_panel', 'step_concrete')


def lod_frames():
    """World rectangle each orthographic view covers, and whether image-right is -u.

    front/gable/roof keep u increasing to the right; back and the west gable are viewed from
    the opposite side, so their image u runs against the world axis (mirror_u). The frame
    aspect equals the atlas region aspect, so texels stay square in world units.
    """
    fw = L + 3.0
    fh = fw * LOD_REGIONS['front'][3] / LOD_REGIONS['front'][2]
    gw = DEPTH + 3.0
    gh = gw * LOD_REGIONS['gable_east'][3] / LOD_REGIONS['gable_east'][2]
    rw = L + 3.0
    rh = rw * LOD_REGIONS['roof'][3] / LOD_REGIONS['roof'][2]
    return {
        'front': {'u': 'x', 'u_min': -fw / 2, 'u_max': fw / 2, 'v': 'z', 'v_min': -1.0, 'v_max': -1.0 + fh, 'mirror_u': False},
        'back': {'u': 'x', 'u_min': -fw / 2, 'u_max': fw / 2, 'v': 'z', 'v_min': -1.0, 'v_max': -1.0 + fh, 'mirror_u': True},
        'gable_east': {'u': 'y', 'u_min': -gw / 2, 'u_max': gw / 2, 'v': 'z', 'v_min': -1.0, 'v_max': -1.0 + gh, 'mirror_u': False},
        'gable_west': {'u': 'y', 'u_min': -gw / 2, 'u_max': gw / 2, 'v': 'z', 'v_min': -1.0, 'v_max': -1.0 + gh, 'mirror_u': True},
        'roof': {'u': 'x', 'u_min': -rw / 2, 'u_max': rw / 2, 'v': 'y', 'v_min': -rh / 2, 'v_max': rh / 2, 'mirror_u': False},
    }


def lod_positions():
    """Entrance centres and balcony stacks (same pattern mirroring as build())."""
    stair_xs, balconies = [], []
    for s in range(SECTIONS):
        base = X0 + s * NB * BAY
        front = FRONT if s % 2 == 0 else FRONT[::-1]
        back = BACK if s % 2 == 0 else BACK[::-1]
        for side, pattern in ((-1, front), (1, back)):
            for i, kind in enumerate(pattern):
                if kind == 'S' and side < 0:
                    stair_xs.append(base + i * BAY + BAY / 2)
                if kind == 'B':
                    for f in range(1, FLOORS):
                        balconies.append({'side': side, 'xa': base + i * BAY, 'xb': base + (i + 1) * BAY, 'floor': f})
    return stair_xs, balconies


def _emission_material(name, color):
    m = bpy.data.materials.new(name)
    nt = m.node_tree
    nt.nodes.clear()
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = 1.0
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(em.outputs[0], out.inputs[0])
    return m


def bake_renders():
    """Render the full model (flat emission colours, Standard view transform) from five
    orthographic directions into --lod-out-dir, plus lod_bake.json with frames and regions."""
    out_dir = LOD_OUT_DIR
    if not out_dir:
        raise SystemExit('--lod-stage bake needs --lod-out-dir')
    os.makedirs(out_dir, exist_ok=True)
    for name in BUILDING:
        ob = bpy.data.objects[name]
        mat_name = name[len('panel9_'):]
        bake_mat = _emission_material(mat_name + '_bake', PAL[mat_name][0])
        ob.data.materials.clear()
        ob.data.materials.append(bake_mat)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    if hasattr(sc, 'eevee') and hasattr(sc.eevee, 'taa_render_samples'):
        sc.eevee.taa_render_samples = 16
    sc.view_settings.view_transform = 'Standard'
    try:
        sc.view_settings.look = 'None'
    except Exception:
        pass
    sc.view_settings.exposure = 0.0  # EV stops: 0.0 is neutral (1.0 would double the brightness)
    sc.view_settings.gamma = 1.0
    world = bpy.data.worlds.new('lod_bake_world')
    world.use_nodes = True
    bg = world.node_tree.nodes['Background']
    bg.inputs[0].default_value = (0.18, 0.18, 0.18, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = world
    cam_data = bpy.data.cameras.new('lod_cam')
    cam_data.type = 'ORTHO'
    cam_data.clip_start = 0.1
    cam_data.clip_end = 1000
    cam = bpy.data.objects.new('lod_cam', cam_data)
    sc.collection.objects.link(cam)
    sc.camera = cam
    frames = lod_frames()
    # Camera position / target / up per view; up hint only steers the top view (its up is +Y).
    for view, fr in frames.items():
        uc, vc = (fr['u_min'] + fr['u_max']) / 2, (fr['v_min'] + fr['v_max']) / 2
        if view == 'front':
            pos, tgt = (uc, Y0 - 80, vc), (uc, 0, vc)
        elif view == 'back':
            pos, tgt = (uc, Y1 + 80, vc), (uc, 0, vc)
        elif view == 'gable_east':
            pos, tgt = (X1 + 80, uc, vc), (0, uc, vc)
        elif view == 'gable_west':
            pos, tgt = (X0 - 80, uc, vc), (0, uc, vc)
        else:  # roof: image up is +Y (the back side at the top of the render)
            pos, tgt = (uc, vc, 80), (uc, vc, 0)
        import mathutils
        direction = mathutils.Vector(tgt) - mathutils.Vector(pos)
        cam.location = pos
        cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
        frame_w, frame_h = fr['u_max'] - fr['u_min'], fr['v_max'] - fr['v_min']
        cam_data.ortho_scale = max(frame_w, frame_h)
        rw, rh = LOD_REGIONS[view][2], LOD_REGIONS[view][3]
        sc.render.resolution_x, sc.render.resolution_y = rw, rh
        sc.render.resolution_percentage = 100
        sc.render.film_transparent = False
        sc.render.filepath = os.path.join(out_dir, view + '.png')
        bpy.ops.render.render(write_still=True)
        print('BAKED', view, rw, rh)
    stair_xs, balconies = lod_positions()
    doc = {
        'params': {'L': L, 'DEPTH': DEPTH, 'FLOORS': FLOORS, 'ZROOF': ZROOF, 'PLINTH': PLINTH,
                   'BAY': BAY, 'SECTIONS': SECTIONS, 'X0': X0, 'X1': X1, 'Y0': Y0, 'Y1': Y1},
        'frames': frames, 'regions': LOD_REGIONS, 'stair_xs': stair_xs, 'balconies': balconies,
        'swatch_names': list(LOD_SWATCH_NAMES),
    }
    with open(os.path.join(out_dir, 'lod_bake.json'), 'w', encoding='utf-8') as fh:
        json.dump(doc, fh, indent=1, sort_keys=True)
    print('BAKE_DONE', out_dir)


def _lod_uv_point(view, fr, region, u_world, v_world):
    """Atlas UV (glTF: origin bottom-left) for a world point on a view's plane."""
    fu = (u_world - fr['u_min']) / (fr['u_max'] - fr['u_min'])
    if fr['mirror_u']:
        fu = 1.0 - fu
    fv = (v_world - fr['v_min']) / (fr['v_max'] - fr['v_min'])
    x, y, w, h = region
    inset_u, inset_v = 2.0 / w, 2.0 / h
    fu = min(1.0 - inset_u, max(inset_u, fu))
    fv = min(1.0 - inset_v, max(inset_v, fv))
    return ((x + fu * w) / 1024.0, 1.0 - (y + (1.0 - fv) * h) / 1024.0)


def lod_build_stage():
    """Box-massed LOD: one mesh, one atlas material, faces sample the baked view they came from."""
    import json as _json
    if not (LOD_ATLAS and LOD_LAYOUT and LOD_ID):
        raise SystemExit('--lod-stage build needs --lod-id, --lod-atlas and --lod-layout')
    with open(LOD_LAYOUT, encoding='utf-8') as fh:
        layout = _json.load(fh)
    frames, regions, swatches = layout['frames'], layout['regions'], layout['swatches']

    def view_fn(view):
        fr, region = frames[view], regions[view]
        return lambda a, b: _lod_uv_point(view, fr, region, a, b)

    front_fn, back_fn = view_fn('front'), view_fn('back')
    geast_fn, gwest_fn = view_fn('gable_east'), view_fn('gable_west')
    roof_fn = view_fn('roof')

    def swatch_fn(name):
        x, y, w, h = swatches[name]
        uv = ((x + w / 2) / 1024.0, 1.0 - (y + h / 2) / 1024.0)
        return lambda a, b: uv

    conc = swatch_fn('concrete')
    verts, uvs, faces = [], [], []

    def add_box(x0, x1, y0, y1, z0, z1, face_fns):
        corners = {(i, j, k): ((x0, x1)[i], (y0, y1)[j], (z0, z1)[k])
                   for i in (0, 1) for j in (0, 1) for k in (0, 1)}
        quads = {
            'bottom': ((0, 0, 0), (0, 1, 0), (1, 1, 0), (1, 0, 0)),
            'top': ((0, 0, 1), (1, 0, 1), (1, 1, 1), (0, 1, 1)),
            'front': ((0, 0, 0), (1, 0, 0), (1, 0, 1), (0, 0, 1)),
            'back': ((0, 1, 0), (0, 1, 1), (1, 1, 1), (1, 1, 0)),
            'west': ((0, 0, 0), (0, 0, 1), (0, 1, 1), (0, 1, 0)),
            'east': ((1, 0, 0), (1, 1, 0), (1, 1, 1), (1, 0, 1)),
        }
        axes = {'front': (0, 2), 'back': (0, 2), 'west': (1, 2), 'east': (1, 2), 'top': (0, 1), 'bottom': (0, 1)}
        for face, quad in quads.items():
            fn = face_fns[face]
            base = len(verts)
            for c in quad:
                p = corners[c]
                verts.append(p)
                a, b = axes[face]
                uvs.append(fn(p[a], p[b]))
            faces.append((base, base + 1, base + 2, base + 3))

    def box_faces(front, back, west, east, top):
        return {'front': front, 'back': back, 'west': west, 'east': east, 'top': top, 'bottom': conc}

    stair_xs, balconies = lod_positions()
    # Main volume and roof slab; the parapet is four thin boxes on the roof edge.
    add_box(X0, X1, Y0, Y1, 0.0, ZROOF,
            box_faces(front_fn, back_fn, gwest_fn, geast_fn, roof_fn))
    add_box(X0, X1, Y0, Y1, ZROOF - 0.05, ZROOF + 0.05,
            box_faces(front_fn, back_fn, gwest_fn, geast_fn, roof_fn))
    add_box(X0, X1, Y0, Y0 + 0.3, ZROOF + 0.05, ZROOF + 0.5,
            box_faces(front_fn, conc, conc, conc, roof_fn))
    add_box(X0, X1, Y1 - 0.3, Y1, ZROOF + 0.05, ZROOF + 0.5,
            box_faces(conc, back_fn, conc, conc, roof_fn))
    add_box(X0, X0 + 0.3, Y0, Y1, ZROOF + 0.05, ZROOF + 0.5,
            box_faces(conc, conc, gwest_fn, conc, roof_fn))
    add_box(X1 - 0.3, X1, Y0, Y1, ZROOF + 0.05, ZROOF + 0.5,
            box_faces(conc, conc, conc, geast_fn, roof_fn))
    # Stair machine rooms, their caps and roof vents (positions mirror roof()).
    brick = swatch_fn('brick')
    for cx in stair_xs:
        add_box(cx - 1.7, cx + 1.7, Y0 + 0.6, Y0 + 5.0, ZROOF + 0.05, ZROOF + 2.75,
                box_faces(front_fn, back_fn, conc, conc, roof_fn))
        add_box(cx - 1.8, cx + 1.8, Y0 + 0.5, Y0 + 5.1, ZROOF + 2.75, ZROOF + 2.9,
                box_faces(conc, back_fn, conc, conc, roof_fn))
        for dx, dy in ((-4.5, 2.5), (4.5, 2.5), (-3.0, 8.0), (3.5, 8.5)):
            vx, vy = cx + dx, Y0 + dy
            add_box(vx - 0.35, vx + 0.35, vy - 0.5, vy + 0.5, ZROOF + 0.05, ZROOF + 1.05,
                    box_faces(brick, brick, brick, brick, roof_fn))
    # Entrance canopies and steps on the front facade.
    for cx in stair_xs:
        add_box(cx - 1.4, cx + 1.4, Y0 - 1.65, Y0, 2.95, 3.13,
                box_faces(front_fn, conc, conc, conc, roof_fn))
        add_box(cx - 1.2, cx + 1.2, Y0 - 1.7, Y0, 0.0, 0.45,
                box_faces(front_fn, conc, conc, conc, roof_fn))
    # Balcony slabs and front panels: shallow boxes proud of the facade silhouette.
    for bal in balconies:
        bx0, bx1, f, side = bal['xa'] + 0.12, bal['xb'] - 0.12, bal['floor'], bal['side']
        z = zf(f)
        if side < 0:
            add_box(bx0, bx1, Y0 - 1.15, Y0, z - 0.16, z,
                    box_faces(front_fn, conc, conc, conc, roof_fn))
            panel = swatch_fn('balcony_panel')
            add_box(bx0, bx1, Y0 - 1.2, Y0 - 1.14, z, z + 1.0,
                    {'front': front_fn, 'back': conc, 'west': panel, 'east': panel, 'top': conc, 'bottom': conc})
        else:
            add_box(bx0, bx1, Y1, Y1 + 1.15, z - 0.16, z,
                    box_faces(conc, back_fn, conc, conc, roof_fn))
            panel = swatch_fn('balcony_panel')
            add_box(bx0, bx1, Y1 + 1.14, Y1 + 1.2, z, z + 1.0,
                    {'front': conc, 'back': back_fn, 'west': panel, 'east': panel, 'top': conc, 'bottom': conc})
    # Blind area around the footprint.
    add_box(X0 - 1.0, X1 + 1.0, Y0 - 1.0, Y1 + 1.0, -0.05, 0.02,
            box_faces(swatch_fn('step_concrete'), swatch_fn('step_concrete'),
                      swatch_fn('step_concrete'), swatch_fn('step_concrete'), roof_fn))

    me = bpy.data.meshes.new('panel9_lod')
    me.from_pydata(verts, [], faces)
    me.validate()
    uv_layer = me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li in poly.loop_indices:
            uv_layer.data[li].uv = uvs[me.loops[li].vertex_index]
    aid = LOD_ID
    img = bpy.data.images.load(os.path.abspath(LOD_ATLAS))
    img.name = f'panel9-atlas-{aid}.jpg'
    mat = bpy.data.materials.new(f"panel9_lod_{aid.replace('-', '_')}")
    nt = mat.node_tree
    nt.nodes.clear()
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Roughness'].default_value = 0.92
    tex = nt.nodes.new('ShaderNodeTexImage')
    tex.image = img
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    me.materials.append(mat)
    ob = bpy.data.objects.new('panel9_lod', me)
    bpy.context.scene.collection.objects.link(ob)
    bpy.ops.object.select_all(action='DESELECT')
    ob.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.abspath(OUT_GLB), export_format='GLB', use_selection=True,
                              export_image_format='JPEG', export_jpeg_quality=82, export_yup=True)
    print(f'PANEL9_LOD id={aid} boxes={len(faces) // 6} triangles={len(faces) * 2} out={OUT_GLB}')


# ---------------------------------------------------------------- scene for preview renders
def simple_mat(name, color, rough=0.9, noise=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    if noise:
        nt = m.node_tree
        n = nt.nodes.new('ShaderNodeTexNoise')
        n.inputs['Scale'].default_value = 0.4
        n.inputs['Detail'].default_value = 8
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].color = (*[c * (1 - noise) for c in color], 1)
        ramp.color_ramp.elements[1].color = (*[min(1, c * (1 + noise)) for c in color], 1)
        nt.links.new(n.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], b.inputs['Base Color'])
    return m


def ground_plane(name, x0, x1, y0, y1, z, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata([(x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z)], [], [(0, 1, 2, 3)])
    me.materials.append(mat)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)


def tree(x, y, h, r, mat_trunk, mat_crown, seed):
    bpy.ops.mesh.primitive_cylinder_add(vertices=8, radius=0.18, depth=h * 0.55, location=(x, y, h * 0.275))
    bpy.context.object.data.materials.append(mat_trunk)
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3, radius=r, location=(x, y, h * 0.62))
    cr = bpy.context.object
    cr.scale = (1, 1, 1.35)
    tex = bpy.data.textures.new(f'crown{seed}', 'VORONOI')
    tex.noise_scale = 0.9
    d = cr.modifiers.new('d', 'DISPLACE')
    d.texture = tex
    d.strength = r * 0.35
    cr.data.materials.append(mat_crown)
    bpy.ops.object.shade_smooth()


def scene_setup():
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 1600, 900
    if hasattr(sc, 'eevee'):
        ev = sc.eevee
        if hasattr(ev, 'taa_render_samples'):
            ev.taa_render_samples = SAMPLES
        for attr in ('use_raytracing', 'use_shadows', 'use_gtao'):
            if hasattr(ev, attr):
                setattr(ev, attr, True)
    w = bpy.data.worlds.new('overcast')
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    wn = w.node_tree
    gtc = wn.nodes.new('ShaderNodeTexCoord')
    gsep = wn.nodes.new('ShaderNodeSeparateXYZ')
    gramp = wn.nodes.new('ShaderNodeValToRGB')
    gramp.color_ramp.elements[0].position = 0.45
    gramp.color_ramp.elements[0].color = (0.16, 0.16, 0.15, 1)
    gramp.color_ramp.elements[1].position = 0.56
    gramp.color_ramp.elements[1].color = (0.78, 0.80, 0.83, 1)
    e = gramp.color_ramp.elements.new(1.0)
    e.color = (0.52, 0.58, 0.66, 1)
    gmr = wn.nodes.new('ShaderNodeMapRange')
    gmr.inputs['From Min'].default_value = -1.0
    gmr.inputs['From Max'].default_value = 1.0
    wn.links.new(gtc.outputs['Generated'], gsep.inputs[0])
    wn.links.new(gsep.outputs['Z'], gmr.inputs['Value'])
    wn.links.new(gmr.outputs['Result'], gramp.inputs['Fac'])
    wn.links.new(gramp.outputs['Color'], bg.inputs['Color'])
    bg.inputs['Strength'].default_value = 1.15
    sc.world = w
    sun = bpy.data.lights.new('sun', 'SUN')
    sun.energy = 1.3
    sun.angle = math.radians(25)
    so = bpy.data.objects.new('sun', sun)
    so.rotation_euler = (math.radians(55), 0, math.radians(-35))
    sc.collection.objects.link(so)
    grass = simple_mat('grass', (0.16, 0.22, 0.08), 0.95, 0.35)
    asphalt = simple_mat('asphalt', (0.12, 0.12, 0.12), 0.9, 0.25)
    walk = simple_mat('walk', (0.36, 0.35, 0.33), 0.92, 0.2)
    ground_plane('grass', -250, 250, -250, 250, -0.02, grass)
    ground_plane('road', -250, 250, Y0 - 16, Y0 - 9, -0.01, asphalt)
    ground_plane('walk', X0 - 6, X1 + 6, Y0 - 5, Y0 - 3, -0.005, walk)
    ground_plane('drive', X0 - 6, X1 + 6, Y0 - 9, Y0 - 5, -0.008, asphalt)
    trunk = simple_mat('trunk', (0.2, 0.17, 0.14))
    crown = simple_mat('crown', (0.06, 0.11, 0.03), 0.85, 0.5)
    rng = random.Random(7)
    for i, (x, y) in enumerate(((X0 - 7, Y0 - 4), (X0 + 14, Y0 - 3.5), (X1 - 6, Y0 - 4.2),
                                (X1 + 8, Y1 + 5), (X0 - 5, Y1 + 7), (6, Y1 + 9))):
        tree(x, y, rng.uniform(9, 15), rng.uniform(2.6, 3.6), trunk, crown, i)
    sc.view_settings.view_transform = 'AgX'


def camera(name, loc, target, lens):
    cam = bpy.data.cameras.new(name)
    cam.lens = lens
    cam.clip_end = 2000
    ob = bpy.data.objects.new(name, cam)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = [target[i] - loc[i] for i in range(3)]
    yaw = math.atan2(d[1], d[0]) - math.pi / 2
    pitch = math.atan2(d[2], math.hypot(d[0], d[1]))
    ob.rotation_euler = (math.pi / 2 + pitch, 0, yaw)
    return ob


VIEWS = {
    'v1_street': ((X0 - 16, Y0 - 34, 1.7), (X0 + 18, 0, 13), 22),
    'v2_entrance': ((-4, Y0 - 13, 1.6), (0, Y0, 7.5), 20),
    'v3_gable': ((X1 + 26, -14, 1.7), (X1, -1, 14), 24),
    'v4_aerial': ((X1 + 36, Y1 + 42, 34), (0, 0, 12), 28),
}


def export_glb(path):
    # glTF cannot carry the procedural node trees: export flat base colours.
    saved = []
    for name in BUILDING:
        ob = bpy.data.objects[name]
        m = ob.data.materials[0]
        b = m.node_tree.nodes['Principled BSDF']
        for inp in ('Base Color', 'Normal'):
            for link in list(b.inputs[inp].links):
                saved.append((m, link.from_socket, inp))
                m.node_tree.links.remove(link)
    bpy.ops.object.select_all(action='DESELECT')
    for name in BUILDING:
        bpy.data.objects[name].select_set(True)
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True)
    for m, sock, inp in saved:
        m.node_tree.links.new(sock, m.node_tree.nodes['Principled BSDF'].inputs[inp])


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    if LOD_STAGE == 'build':
        lod_build_stage()
        return
    build()
    _, tris = create_objects()
    print(f'PANEL9 materials={len(GEO)} triangles={tris} size={L:.1f}x{DEPTH:.1f}x{ZROOF:.1f} m '
          f'sections={SECTIONS} bay={BAY:.4f} floors={FLOORS} seed={SEED}')
    if LOD_STAGE == 'bake':
        bake_renders()
        return
    export_glb(OUT_GLB)
    scene_setup()
    if SAVE_BLEND:
        bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
    if not RENDER:
        return
    os.makedirs(os.path.join(HERE, 'renders'), exist_ok=True)
    sc = bpy.context.scene
    for name, (loc, tgt, lens) in VIEWS.items():
        sc.camera = camera(name, loc, tgt, lens)
        sc.render.filepath = os.path.join(HERE, 'renders', name + '.png')
        bpy.ops.render.render(write_still=True)
        print('RENDERED', name)


main()
