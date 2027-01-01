"""River valley content for Okhtyrka (worker 'river'): natural banks, meadow, shore plants,
leaning willows/alders, riverside paths with footbridges/piers/benches/lamps, and the shared
bank data for the heightfield / client walkability.

One procedural pass over the OSM river bodies (merged Okhtyrka river, Vorskla, Husynka):
  * a swept cross-section every 8 m near streets / 16 m elsewhere with rings at the water
    edge, wet bank, sand point bars on inner bends, meadow tones, mowed lawn near parks and
    wildflower patches, all draped on `river_bank.bank_ground` (no cliffs, walkable slopes);
  * reeds/sedge/grass/flower cards and leaning willow/alder cards (river_atlas), forest-edge
    undergrowth; planted deterministically per station by hash, dense near drives;
  * the path network and furniture come from river_paths.py; textures from river_atlas.py.
Outputs: geometry in the generator groups, `ROOT/river-atlas.png` + ground maps, and
`ROOT/river-valley.json` (banks, paths, props, shallow-water note) copied to the package by
build_world.py. Returns the compact bank list stored in data.json (`riverBanks`).
"""
import json
import math
from pathlib import Path

import numpy as np
import shapely
from shapely.geometry import LineString, Point, box, Polygon
from shapely.ops import unary_union
from shapely.prepared import prep

import city_site
import shoreline
import river_atlas
import river_bank
import river_paths
import river_props as rp

STEP_M = 4.0
NEAR_STEP = 2          # selections: 8 m near streets, 16 m elsewhere
FAR_STEP = 4
NEAR_ZONE_M = 52.0
D_RINGS = (-2.5, -0.15, 1.6, 4.2, 9.0, 26.0)
if city_site.RELIEF:       # a street may lie in the dip between the bank and a slope
    D_RINGS = D_RINGS[:-1] + (12.0, 15.0, 18.0, 22.0, 26.0)
DETAIL_M = 12.0
FLOWER_M = 6.0
MEADOW_TONES = ('green_meadow_a', 'green_meadow_b', 'green_meadow_c')
WATER_LEVEL_LIFT = 0.025


def instanced_tree_yaw(x, z):
    """Deterministic yaw in [0, 2*pi) from a world position hash (matches build_data.py)."""
    return ((math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1.0) * math.tau


def _record_instanced_tree(instanced_trees, x, base, z, scale, species_idx, yaw=None):
    if yaw is None:
        yaw = instanced_tree_yaw(x, z)
    instanced_trees.append([float(x), float(base), float(z), float(scale),
                            int(species_idx), float(yaw)])


def _tri_add(mesh, material, a, b, c, detail=None):
    if detail == 'ground':
        uv = ((a[0] / DETAIL_M, a[2] / DETAIL_M), (b[0] / DETAIL_M, b[2] / DETAIL_M),
              (c[0] / DETAIL_M, c[2] / DETAIL_M))
    else:
        uv = None
    mesh.tri(material, a, b, c, uv)


def _smooth_samples(body, half_x, half_z, near_zone, plant_zone):
    """Smoothed 4 m centreline samples: x, z, tx, tz, nx, nz, kappa, level, s, near."""
    raw = LineString(body['pts']).intersection(box(-half_x - 80, -half_z - 80, half_x + 80, half_z + 80))
    if raw.is_empty:
        return []
    parts = [raw] if raw.geom_type == 'LineString' else [g for g in getattr(raw, 'geoms', []) if g.geom_type == 'LineString']
    if not parts:
        return []
    line = max(parts, key=lambda g: g.length)
    if line.length < 30.0:
        return []
    dense = np.asarray(line.segmentize(STEP_M).coords)
    win = 3
    pad = np.pad(dense, ((win, win), (0, 0)), mode='edge')
    kernel = np.ones(2 * win + 1) / (2 * win + 1)
    sm = np.column_stack([np.convolve(pad[:, 0], kernel, 'valid'), np.convolve(pad[:, 1], kernel, 'valid')])
    smooth = LineString(sm)
    length = smooth.length
    count = int(length // STEP_M)
    if count < 2:
        return []
    s_arr = (np.arange(count) + 0.5) * STEP_M
    pts = [smooth.interpolate(float(s)) for s in s_arr]
    xs = np.array([p.x for p in pts])
    zs = np.array([p.y for p in pts])
    tx = np.gradient(xs)
    tz = np.gradient(zs)
    norm = np.maximum(np.hypot(tx, tz), 1e-9)
    tx, tz = tx / norm, tz / norm
    nx, nz = -tz, tx
    # signed curvature: positive turns toward +n (left side is the inner bank)
    i0 = np.clip(np.arange(count) - 1, 0, count - 1)
    i1 = np.clip(np.arange(count) + 1, 0, count - 1)
    cross = tx[i0] * tz[i1] - tz[i0] * tx[i1]
    kappa = -cross / (2.0 * STEP_M)
    kappa = np.convolve(np.pad(kappa, (2, 2), mode='edge'), np.ones(5) / 5, 'valid')
    near = shapely.intersects_xy(near_zone, xs, zs)
    lush = shapely.intersects_xy(plant_zone, xs, zs)
    samples = []
    levels = {}
    for i in range(count):
        key = round(float(xs[i]), 1), round(float(zs[i]), 1)
        if key not in levels:
            levels[key] = float(body['level_at'](xs[i], zs[i]))
        samples.append(dict(x=float(xs[i]), z=float(zs[i]), tx=float(tx[i]), tz=float(tz[i]),
                            nx=float(nx[i]), nz=float(nz[i]), kappa=float(kappa[i]),
                            level=levels[key], s=float(s_arr[i]), near=bool(near[i]), lush=bool(lush[i]),
                            half_w=float(body['width']) * 0.5, index=i))
    return samples


def _select_stations(samples):
    chosen = []
    i = 0
    while i < len(samples):
        chosen.append(i)
        i += NEAR_STEP if samples[i]['near'] else FAR_STEP
    if chosen[-1] != len(samples) - 1:
        chosen.append(len(samples) - 1)
    return chosen


def _meadow_material(mid_x, mid_z, key, seed, ctx):
    """Muted floodplain tones: b=lush dark, a=normal, c=drier warm; mowed lawn only next to
    mapped park parts. Coherent 14 m patches come from a coordinate hash (no imagery), with the
    three tones differing subtly so cross-valley strips never read as flat lime blocks."""
    if ctx['park_p'].contains(Point(mid_x, mid_z)) and rp.h01(key, 7.3) < 0.8:
        return 'green_lawn'
    cell = (int(mid_x // 14), int(mid_z // 14))
    px = ctx['tone_cache'].get(cell)
    if px is None:
        pick = rp.h01(cell[0] * 0.371 + 11.3, cell[1] * 0.529 + 3.7, 5.1)
        px = 'green_meadow_b' if pick < 0.24 else ('green_meadow_c' if pick < 0.42 else 'green_meadow_a')
        ctx['tone_cache'][cell] = px
    pick = rp.h01(key, 3.1)
    if pick < 0.12:
        return MEADOW_TONES[(MEADOW_TONES.index(px) + 1) % 3]
    if pick > 0.9:
        return MEADOW_TONES[(MEADOW_TONES.index(px) + 2) % 3]
    return px


def _ribbon(mesh, body, samples, chosen, half_w, ctx, stats):
    for k in range(len(chosen) - 1):
        ia, ib = chosen[k], chosen[k + 1]
        sa, sb = samples[ia], samples[ib]
        for side in (1, -1):
            # clamped outer rings on the inner bank (no self-intersecting sweep at sharp bends)
            def offsets(smp):
                o = []
                inner = smp['kappa'] * side > 0.0
                radius = 0.86 / max(abs(smp['kappa']), 1e-6)
                prev = half_w - 0.15
                for d in D_RINGS:
                    off = half_w + d
                    if d >= 1.6 and inner:
                        off = min(off, max(half_w + 0.6, radius))
                        off = max(off, prev + 0.02)
                    o.append(off)
                    prev = off
                return o
            oa, ob = offsets(sa), offsets(sb)
            va, vb = [], []
            for kk, d in enumerate(D_RINGS):
                ax, az = sa['x'] + side * sa['nx'] * oa[kk], sa['z'] + side * sa['nz'] * oa[kk]
                bx, bz = sb['x'] + side * sb['nx'] * ob[kk], sb['z'] + side * sb['nz'] * ob[kk]
                if kk <= 1:
                    ay = sa['level'] + WATER_LEVEL_LIFT
                    by = sb['level'] + WATER_LEVEL_LIFT
                else:
                    da, db = oa[kk] - half_w, ob[kk] - half_w
                    ay = float(river_bank.mesh_y(ctx['terr'](ax, az), sa['level'], da))
                    by = float(river_bank.mesh_y(ctx['terr'](bx, bz), sb['level'], db))
                va.append((ax, ay, az))
                vb.append((bx, by, bz))
            # flat water skirt on every second pair (spans 2 stations, half the triangles)
            if k % 2 == 0:
                ic = chosen[min(k + 2, len(chosen) - 1)]
                sc = samples[ic]
                oc = offsets(sc)
                wx = [(half_w - 2.5, half_w - 0.15)]
                for (d0, d1) in wx:
                    p0 = (sa['x'] + side * sa['nx'] * d0, sa['level'] + WATER_LEVEL_LIFT,
                          sa['z'] + side * sa['nz'] * d0)
                    p1 = (sa['x'] + side * sa['nx'] * d1, sa['level'] + WATER_LEVEL_LIFT,
                          sa['z'] + side * sa['nz'] * d1)
                    q0 = (sc['x'] + side * sc['nx'] * d0, sc['level'] + WATER_LEVEL_LIFT,
                          sc['z'] + side * sc['nz'] * d0)
                    q1 = (sc['x'] + side * sc['nx'] * d1, sc['level'] + WATER_LEVEL_LIFT,
                          sc['z'] + side * sc['nz'] * d1)
                    _tri_add(mesh, 'water', p0, p1, q1)
                    _tri_add(mesh, 'water', p0, q1, q0)
                    stats['ribbon_tris'] += 2
            mid_s = (sa['s'] + sb['s']) * 0.5
            mid_x = (sa['x'] + sb['x']) * 0.5 + side * (sa['nx'] + sb['nx']) * 0.5 * (half_w + 8.0)
            mid_z = (sa['z'] + sb['z']) * 0.5 + side * (sa['nz'] + sb['nz']) * 0.5 * (half_w + 8.0)
            inner = (sa['kappa'] * side + sb['kappa'] * side) * 0.5 > 0.0025
            for kk in range(len(D_RINGS) - 1):
                if kk == 0:
                    continue
                a0, a1 = va[kk], va[kk + 1]
                b0, b1 = vb[kk], vb[kk + 1]
                if kk == 1:
                    mat, detail = 'ground_wet_bank', 'ground'
                elif kk == 2:
                    strong = min(sa['kappa'] * side, sb['kappa'] * side) > 0.0045
                    if strong and rp.h01(body['seed'], int(mid_s // 16), side, 2.2) < 0.8:
                        mat, detail = 'ground_sand', 'ground'
                    elif rp.h01(body['seed'], int(mid_s // 16), side, 2.6) < 0.32:
                        mat, detail = 'ground_wet_bank', 'ground'
                    else:
                        mat, detail = 'green_meadow_b', 'ground'
                else:
                    key = (body['seed'], int(mid_s // 26), side)
                    if kk == 3 and min(sa['kappa'] * side, sb['kappa'] * side) > 0.011 and \
                            rp.h01(key, 1.7) < 0.65:
                        mat, detail = 'ground_sand', 'ground'
                    elif kk == 3:
                        mat, detail = 'green_meadow_b', 'ground'
                    else:
                        mat = _meadow_material(mid_x, mid_z, key, body['seed'], ctx)
                        if kk == 4 and mat != 'green_lawn' and rp.h01(key, 9.3) < 0.55:
                            mat = 'green_meadow_b'
                        detail = 'ground'
                _tri_add(mesh, mat, a0, a1, b1, detail)
                _tri_add(mesh, mat, a0, b1, b0, detail)
                stats['ribbon_tris'] += 2


def _plant_shore(mesh, body, smp, side, ctx, stats):
    """Reeds, sedge and meadow grass cards at one station side."""
    s, far = smp['s'], not smp['lush']
    noise = 0.5 * math.sin(s * 0.043 + body['seed'] * 1.3 + side * 2.1) + \
        0.3 * math.sin(s * 0.11 + body['seed'] * 2.3 - side) + \
        0.2 * math.sin(s * 0.31 + body['seed'] * 4.1 + side * 3.3)
    if not far:
        if noise + 0.34 * rp.h01(s, side, 1.1) < 0.32:
            return
        count = 2 if noise > 0.65 else 1
    else:
        if noise + 0.3 * rp.h01(s, side, 1.1) < 0.78:
            return
        count = 1
    for c in range(count):
        hv = rp.h01(s, side, 2.4 + c * 1.7)
        d = 0.10 + 1.55 * hv ** 1.3
        px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d)
        pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d)
        pt = Point(px, pz)
        if shoreline.too_far(ctx['water'], px, pz) or ctx['road_p'].contains(pt) or ctx['bridge_p'].contains(pt):
            continue
        gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT + 0.035
        cellpick = rp.h01(s, side, 6.1 + c)
        ang = rp.h01(s, side, 7.3 + c) * math.pi
        if cellpick < 0.26:
            rp.clump(mesh, px, gy, pz, 1.0 + 0.55 * hv, 0.62 + 0.38 * hv, 'sedge', ang)
        elif far and cellpick > 0.68:
            rp.clump(mesh, px, gy, pz, 0.9 + 0.5 * hv, 0.55 + 0.35 * hv, 'grass_tuft', ang)
        else:
            rp.clump(mesh, px, gy, pz, 1.55 + 0.75 * hv, 1.85 + 1.05 * hv,
                     'reed' if cellpick < 0.80 else 'sedge', ang)
        stats['plant_cards'] += 1
    if not far and rp.h01(s, side, 9.4) < 0.12:
        d = 0.7 + 1.6 * rp.h01(s, side, 9.9)
        px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d)
        pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d)
        if not (shoreline.too_far(ctx['water'], px, pz) or ctx['road_p'].contains(Point(px, pz))
                or ctx['bridge_p'].contains(Point(px, pz))):
            gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT + 0.03
            rp.clump(mesh, px, gy, pz, 0.9 + 0.5 * rp.h01(s, side, 8.2), 0.55 + 0.4 * rp.h01(s, side, 8.7),
                     'sedge', rp.h01(s, side, 8.9) * math.pi)
            stats['plant_cards'] += 1


def _plant_meadow(mesh, body, smp, side, ctx, stats):
    """Wildflower cards (dense patches), tall grass tufts and forest-edge undergrowth."""
    s = smp['s']
    patch = 0.5 * math.sin(s * 0.021 + body['seed'] + side * 1.1) + 0.5 * math.sin(s * 0.057 + side * 2.7)
    if patch + 0.3 * rp.h01(s, side, 3.7) > 0.45:
        n = 2 if patch > 0.88 else 1
        for c in range(n):
            hv = rp.h01(s, side, 4.8 + c * 2.3)
            d = 4.4 + 7.6 * hv
            along = (rp.h01(s, side, 11.2 + c) - 0.5) * 6.0
            px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d) + smp['tx'] * along
            pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d) + smp['tz'] * along
            if (shoreline.too_far(ctx['water'], px, pz) or ctx['road_p'].contains(Point(px, pz))
                    or ctx['bridge_p'].contains(Point(px, pz))):
                continue
            gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT + 0.035
            cell = 'flowers_white' if rp.h01(s, side, 12.3 + c) < 0.55 else 'flowers_purple'
            rp.clump(mesh, px, gy, pz, 1.25 + 0.6 * hv, 0.58 + 0.3 * hv, cell,
                     rp.h01(s, side, 13.1 + c) * math.pi)
            stats['plant_cards'] += 1
    if rp.h01(s, side, 14.6) < 0.10:
        d = 2.4 + 3.2 * rp.h01(s, side, 15.1)
        px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d)
        pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d)
        if not (shoreline.too_far(ctx['water'], px, pz) or ctx['road_p'].contains(Point(px, pz))
                or ctx['bridge_p'].contains(Point(px, pz))):
            gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT + 0.035
            rp.clump(mesh, px, gy, pz, 0.85 + 0.45 * rp.h01(s, side, 15.7), 0.5 + 0.32 * rp.h01(s, side, 16.2),
                     'grass_tuft', rp.h01(s, side, 16.9) * math.pi)
            stats['plant_cards'] += 1
    # forest-edge undergrowth: dark bushes where the outer bank enters mapped forest
    if rp.h01(s, side, 17.8) < 0.10:
        d = 18.0 + 6.5 * rp.h01(s, side, 18.4)
        px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d)
        pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d)
        if (not shoreline.too_far(ctx['water'], px, pz) and ctx['forest_p'].contains(Point(px, pz))
                and not ctx['road_p'].contains(Point(px, pz))):
            gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT + 0.03
            rp.clump(mesh, px, gy, pz, 1.5 + 0.6 * rp.h01(s, side, 19.1), 1.1 + 0.5 * rp.h01(s, side, 19.6),
                     'bush', rp.h01(s, side, 19.9) * math.pi)
            stats['plant_cards'] += 1


def _plant_trees(mesh, body, smp, ctx, stats, placed):
    """Leaning willows and alders along the wet bank (hash per station side, >= 4 m apart)."""
    s = smp['s']
    for side in (1, -1):
        if rp.h01(s, side, 21.4 + body['seed']) > 0.16:
            continue
        hv = rp.h01(s, side, 22.1)
        d = 1.05 + 3.7 * hv
        px = smp['x'] + side * smp['nx'] * (smp['half_w'] + d)
        pz = smp['z'] + side * smp['nz'] * (smp['half_w'] + d)
        pt = Point(px, pz)
        if ctx['road_p'].contains(pt) or ctx['bridge_p'].contains(pt) or ctx['building_p'].contains(pt):
            continue
        if shoreline.too_far(ctx['water'], px, pz, shoreline.TREE_REACH_M):
            continue
        # WT-136: a session `clear` polygon removes generator trees, the bank willows and alders too.
        cleared = ctx.get('tree_cleared')
        if cleared is not None and cleared(px, pz):
            continue
        if any((px - qx) ** 2 + (pz - qz) ** 2 < 5.2 ** 2 for qx, qz in ctx.get('props', ())):
            continue
        key = (int(px // 6), int(pz // 6))
        if any(abs(px - ox) < 4.6 and abs(pz - oz) < 4.6 for ox, oz in placed.get(key, ())):
            continue
        placed.setdefault(key, []).append((px, pz))
        gy = float(river_bank.bank_ground(ctx['terr'](px, pz), smp['level'], d)) + river_bank.LIFT
        wx, wz = -side * smp['nx'], -side * smp['nz']
        scale = 0.82 + 0.42 * rp.h01(s, side, 23.3)
        seed = body['seed'] + s + side * 7.0
        is_willow = rp.h01(s, side, 24.6) < 0.62
        if is_willow:
            stats['willows'] += 1
        else:
            stats['alders'] += 1
        instanced = ctx.get('instanced_trees')
        if instanced is not None:
            _record_instanced_tree(instanced, px, gy, pz, scale, 5)
        if ctx.get('instanced_only'):
            continue
        if is_willow:
            rp.willow(mesh, px, gy, pz, wx, wz, scale, seed)
        else:
            rp.alder(mesh, px, gy, pz, wx, wz, scale, seed)


def _manifest(bank_rows, ctx, stats):
    profile = {'dM': [float(v) for v in river_bank.D], 'riseM': [float(v) for v in river_bank.RISE],
               'fadeStartM': river_bank.FADE_START_M, 'fadeEndM': river_bank.FADE_END_M,
               'bandM': river_bank.BAND_M, 'liftM': river_bank.LIFT}
    return {
        'format': 1,
        'worker': 'river',
        'note': ('Okhtyrka river valley overlay: gentle banks (ground = terrain raised toward '
                 'level + RISE(d), faded to 26 m), meadow tones, paths and furniture. '
                 'All coordinates are world metres (x, z); levels are water surface metres.'),
        'profile': profile,
        'walk': {
            'formula': 'd = distance_to_centerline(nearest body) - halfWidthM; ground = bank_ground(terrain, level, d)',
            'bankBandM': river_bank.BAND_M,
            'shallowDepthM': 0.35,
            'shallowNote': ('The bank shelf rises from the riverbed at d=-1.6 m to the waterline '
                            '(depth 0.30 m at d=-1.6, 0.02 m at d=0), so the wadeable strip is ~1.6 m wide '
                            'from every shore; deeper water keeps the base terrain bed.'),
            'driveTerrain': 'drive.json terrain heights already include the bank profile (walkable ground)',
            'heightfield': 'heightfield.png G channel (ground elevation) already includes the bank profile',
        },
        'bodies': bank_rows,
        'paths': ctx['manifest']['paths'],
        'footbridges': ctx['manifest']['footbridges'],
        'piers': ctx['manifest']['piers'],
        'benches': ctx['manifest']['benches'],
        'lamps': ctx['manifest']['lamps'],
        'stats': stats,
    }


def build(inp, instanced_trees=None, instanced_only=False):
    if instanced_trees is None:
        instanced_trees = inp.get('instanced_trees')
    if not instanced_only:
        instanced_only = bool(inp.get('instanced_only', False))
    root = Path(inp['work'])
    river_atlas.build(root)
    half_x, half_z = inp['half_x'], inp['half_z']
    heights, cell_x, cell_z = inp['heights'], inp['cell_x'], inp['cell_z']
    terrain_scalar = inp['terrain_at']
    h = np.asarray(heights, dtype=np.float64)

    def terr_arr(x, z):
        x = np.asarray(x, dtype=np.float64)
        z = np.asarray(z, dtype=np.float64)
        gx = (x + half_x) / cell_x
        gz = (z + half_z) / cell_z
        ix = np.clip(gx.astype(np.int64), 0, len(heights[0]) - 2)
        iz = np.clip(gz.astype(np.int64), 0, len(heights) - 2)
        fx = np.clip(gx - ix, 0.0, 1.0)
        fz = np.clip(gz - iz, 0.0, 1.0)
        h00, h10, h01, h11 = h[iz, ix], h[iz, ix + 1], h[iz + 1, ix], h[iz + 1, ix + 1]
        lower = h00 + fx * (h10 - h00) + fz * (h11 - h10)
        upper = h00 + fz * (h01 - h00) + fx * (h11 - h01)
        return np.where(fz <= fx, lower, upper)

    def terr(x, z):
        return float(terr_arr(x, z))
    mesh = rp.Mesh(inp['add_triangle'], inp['group_uvs'])

    road_lines = [(kind, pts, width) for kind, pts, width in inp['road_segments']]
    road_geom = unary_union([LineString(pts).buffer(width / 2, cap_style=2, join_style=2)
                             for kind, pts, width in road_lines if len(pts) >= 2])
    near_zone = unary_union([LineString(pts).buffer(width / 2 + NEAR_ZONE_M, cap_style=2, join_style=2)
                             for kind, pts, width in road_lines if kind in inp['drive_kinds'] and len(pts) >= 2])
    plant_zone = unary_union([LineString(pts).buffer(width / 2 + 160.0, cap_style=2, join_style=2)
                              for kind, pts, width in road_lines if kind in inp['drive_kinds'] and len(pts) >= 2])
    bridge_geom = unary_union([rec['corridor'] for rec in inp['bridge_records']]) if inp['bridge_records'] else Point(1e9, 1e9).buffer(0.1)
    bridge_near_geom = bridge_geom.buffer(75.0)
    water = unary_union([b['poly'] for b in inp['water_bodies']])
    water_geom = water.buffer(1.0)
    building_geom = inp['building_union'].buffer(2.2) if not inp['building_union'].is_empty else Point(1e9, 1e9).buffer(0.1)
    park_geom = unary_union([p for p in inp['surface_polys'].get('park', []) if not p.is_empty]).buffer(48.0) \
        if inp['surface_polys'].get('park') else Point(1e9, 1e9).buffer(0.1)
    forest_geom = inp['mapped_forest'] if not inp['mapped_forest'].is_empty else Point(1e9, 1e9).buffer(0.1)

    def prepped(geom):
        shapely.prepare(geom)
        return geom

    near_p = prepped(near_zone)
    plant_p = prepped(plant_zone)
    road_p = prepped(road_geom.buffer(0.75))
    ctx = {
        'terrain_at': terrain_scalar, 'terr': terr, 'ground_at': None,
        'road_geom': road_geom, 'road_p': road_p, 'bridge_p': prepped(bridge_geom),
        'bridge_near_p': prepped(bridge_near_geom), 'props': [],
        'water': prepped(water), 'supports': inp.get('supports', []),
        'water_p': prepped(water_geom), 'building_p': prepped(building_geom), 'park_p': prepped(park_geom),
        'forest_p': prepped(forest_geom), 'tone_cache': {},
        'instanced_trees': instanced_trees, 'instanced_only': instanced_only,
        'tree_cleared': inp.get('tree_cleared'),
        'stats': {'ribbon_tris': 0, 'plant_cards': 0, 'willows': 0, 'alders': 0, 'path_segments': 0,
                  'connectors': 0, 'footbridges': 0, 'piers': 0, 'benches': 0, 'lamps': 0, 'spurs': 0},
        'manifest': {'paths': [], 'footbridges': [], 'piers': [], 'benches': [], 'lamps': []},
    }
    bank_rows = []
    prepared_for_ground = []
    bodies = [b for b in inp['water_bodies'] if b.get('kind') == 'river' and b.get('pts')]
    body_work = []
    for b_index, body in enumerate(bodies):
        samples = _smooth_samples(body, half_x, half_z, near_p, plant_p)
        if not samples:
            continue
        chosen = _select_stations(samples)
        seed = round(rp.h01(b_index + 1.0, len(samples), 3.3) * 97.0, 2)
        body_work.append((body, samples, chosen, seed))
        row_st = []
        for i in range(0, len(samples), 2):
            smp = samples[i]
            row_st.append([round(smp['x'], 1), round(smp['z'], 1), round(smp['level'], 2)])
        if row_st[-1] != [round(samples[-1]['x'], 1), round(samples[-1]['z'], 1), round(samples[-1]['level'], 2)]:
            smp = samples[-1]
            row_st.append([round(smp['x'], 1), round(smp['z'], 1), round(smp['level'], 2)])
        bank_rows.append({'id': body['id'], 'kind': 'river', 'halfWidthM': float(body['width']) * 0.5,
                          'stations': row_st})
        prepared_for_ground.append({'halfWidth': float(body['width']) * 0.5, 'stations': row_st})
    prepared_for_ground = river_bank.prepare(prepared_for_ground)

    def ground_at(x, z):
        xs, zs = np.atleast_1d(np.asarray(x, dtype=np.float64)), np.atleast_1d(np.asarray(z, dtype=np.float64))
        out = np.empty(len(xs))
        for k in range(0, len(xs), 4096):
            sl = slice(k, k + 4096)
            out[sl] = river_bank.apply_banks(xs[sl], zs[sl], terr_arr(xs[sl], zs[sl]), prepared_for_ground)
        return out if np.ndim(x) else float(out[0])

    ctx['ground_at'] = ground_at

    placed = {}
    for body, samples, chosen, seed in body_work:
        body = dict(body, seed=seed)
        _ribbon(mesh, body, samples, chosen, float(body['width']) * 0.5, ctx, ctx['stats'])
        path_by_side = {1: [None] * len(samples), -1: [None] * len(samples)}
        for side in (1, -1):
            entries = river_paths.build_body_paths(ctx, mesh, body, samples, side, 1.3 + side * 2.2 + seed)
            path_by_side[side] = entries
        river_paths.place_props(ctx, mesh, body, samples, path_by_side)
        for idx in chosen:
            smp = samples[idx]
            for side in (1, -1):
                _plant_shore(mesh, body, smp, side, ctx, ctx['stats'])
                if smp['lush']:
                    _plant_meadow(mesh, body, smp, side, ctx, ctx['stats'])
            if smp['lush']:
                _plant_trees(mesh, body, smp, ctx, ctx['stats'], placed)

    manifest = _manifest(bank_rows, ctx, ctx['stats'])
    (root / 'river-valley.json').write_text(json.dumps(manifest, separators=(',', ':')), encoding='utf-8')
    print('river valley', ctx['stats'], 'bodies', len(bank_rows), flush=True)
    return bank_rows
