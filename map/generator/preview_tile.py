#!/usr/bin/env python3
"""Build a one-tile Okhtyrka preview package without baking the whole world.

    python3 map/generator/preview_tile.py --work ~/.cache/okhtyrka --tile 5_5 \
        --out ~/.cache/okhtyrka/preview/5_5

The pipeline is the same as the release one (data.json -> build_glb.py -> tile_world.mjs),
but data.json is filtered to one 920 m grid cell first, so Blender only exports a few tens of
thousands of triangles and tile_world only builds a single tile.

New files only: this script never writes to public/ or to the live package.
"""
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys
import time
from pathlib import Path

# The release grid: 10 x 10 tiles of 920 m starting at -4600 m (see tile_world.mjs/build_world.py).
GRID = 10
HALF_SPAN = 4600.0
TILE_SIZE = (2 * HALF_SPAN) / GRID
ORIGIN = -HALF_SPAN

# build_glb.py reads these from OKHTYRKA_WORK; symlink whichever exist so Blender still finds them.
TEXTURES = (
    'kit-atlas.png',
    'sign-atlas.png',
    'street-atlas.png',
    'ground-detail.png',
    'ground-detail-field.png',
)

REPO = Path(__file__).resolve().parents[1]
BUILD_GLB = REPO / 'generator/build_glb.py'
TILE_WORLD = REPO / 'generator/tile_world.mjs'
DEFAULT_LIVE = REPO.parent / 'app/public/okhtyrka'


def log(message):
    print(message, flush=True)


def mb(n):
    return n / 1048576


def parse_bbox(value):
    parts = [float(p) for p in value.split(',')]
    if len(parts) != 4:
        raise argparse.ArgumentTypeError('--bbox wants x0,z0,x1,z1')
    x0, z0, x1, z1 = parts
    if x0 >= x1 or z0 >= z1:
        raise argparse.ArgumentTypeError('--bbox min must be smaller than max')
    return x0, z0, x1, z1


def parse_tile(value):
    try:
        i, j = (int(p) for p in value.split('_'))
    except ValueError as exc:
        raise argparse.ArgumentTypeError('--tile wants i_j, e.g. 5_5') from exc
    if not (0 <= i < GRID and 0 <= j < GRID):
        raise argparse.ArgumentTypeError(f'--tile must be within 0..{GRID - 1} on both axes')
    return i, j


def tile_bbox(tile):
    i, j = tile
    x0 = ORIGIN + i * TILE_SIZE
    z0 = ORIGIN + j * TILE_SIZE
    return x0, z0, x0 + TILE_SIZE, z0 + TILE_SIZE


def filter_groups(data, aoi):
    """Keep a triangle when any vertex is in the AOI, not when its centroid is.

    Long terrain and road triangles span hundreds of metres; a centroid test drops them and
    leaves holes at the AOI edge. UVs follow their triangles.
    """
    x0, z0, x1, z1 = aoi
    groups = []
    kept = 0
    for group in data['groups']:
        tris = group['triangles']
        uvs = group.get('uvs')
        keep = []
        for index, tri in enumerate(tris):
            for vx, _vy, vz in tri:
                if x0 <= vx <= x1 and z0 <= vz <= z1:
                    keep.append(index)
                    break
        if not keep:
            continue
        out = {'material': group['material'], 'triangles': [tris[k] for k in keep]}
        if uvs is not None:
            out['uvs'] = [uvs[k] for k in keep]
        groups.append(out)
        kept += len(keep)
    filtered = dict(data)
    filtered['groups'] = groups
    return filtered, kept


def link_textures(work, temp):
    linked = []
    for name in TEXTURES:
        src = work / name
        if not src.exists():
            continue
        dst = temp / name
        if dst.exists() or dst.is_symlink():
            continue
        dst.symlink_to(src.resolve())
        linked.append(name)
    return linked


def find_blender():
    """Return {'path': ..., 'flatpak': bool} for the first candidate that answers --version."""
    candidates = []
    env = os.environ.get('BLENDER')
    if env:
        candidates.append(Path(env).expanduser())
    candidates.append(Path.home() / '.local/bin/blender')
    which = shutil.which('blender')
    if which:
        candidates.append(Path(which))
    for path in sorted((Path.home() / '.local/blender').glob('*/blender')):
        candidates.append(path)
    seen = set()
    for candidate in candidates:
        key = str(candidate)
        if key in seen:
            continue
        seen.add(key)
        if not candidate.exists():
            continue
        try:
            probe = subprocess.run(
                [str(candidate), '--version'],
                capture_output=True,
                text=True,
                timeout=120,
            )
        except (OSError, subprocess.TimeoutExpired):
            continue
        if probe.returncode == 0 and 'Blender' in probe.stdout:
            text = ''
            try:
                text = candidate.read_text(errors='ignore')
            except (OSError, UnicodeDecodeError):
                pass
            return {'path': str(candidate), 'flatpak': 'flatpak' in candidate.name or 'flatpak' in text}
    raise SystemExit('Blender not found: set $BLENDER or install one')


def blender_command(blender, work, out):
    if blender['flatpak']:
        filesystems = sorted({str(work.resolve()), str(out.resolve())})
        prefix = ['flatpak', 'run']
        for path in filesystems:
            prefix.append(f'--filesystem={path}')
        prefix += [f'--env=OKHTYRKA_WORK={work.resolve()}', f'--env=OKHTYRKA_OUT={out.resolve()}']
        prefix.append('org.blender.Blender')
    else:
        prefix = [blender['path']]
    return prefix + [
        '-b',
        '--factory-startup',
        '--python-exit-code',
        '1',
        '--python',
        str(BUILD_GLB),
    ]


def run(cmd, env=None, label=None):
    log('$ ' + ' '.join(str(c) for c in cmd))
    result = subprocess.run(cmd, env=env)
    if result.returncode != 0:
        raise SystemExit(f'{label or cmd[0]} failed with exit code {result.returncode}')


def glb_triangles(path):
    """Count triangles in a GLB by reading its JSON chunk (stdlib only)."""
    with path.open('rb') as handle:
        header = handle.read(12)
        if len(header) != 12:
            raise SystemExit(f'{path}: not a GLB')
        magic, _version, _length = struct.unpack('<III', header)
        if magic != 0x46546C67:
            raise SystemExit(f'{path}: not a GLB')
        while True:
            head = handle.read(8)
            if len(head) != 8:
                raise SystemExit(f'{path}: no JSON chunk')
            length, kind = struct.unpack('<II', head)
            payload = handle.read(length)
            if kind == 0x4E4F534A:
                doc = json.loads(payload.decode().rstrip(' \0'))
                break
    total = 0
    accessors = doc.get('accessors', [])
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            if 'indices' in prim:
                total += accessors[prim['indices']]['count'] // 3
            else:
                total += accessors[prim['attributes']['POSITION']]['count'] // 3
    return total, doc


def sample_terrain(data, x, z):
    terrain = data.get('terrain')
    if not terrain:
        return 0.0
    heights = terrain['heights']
    grid = terrain['grid']
    cell_x = terrain['cellX']
    cell_z = terrain['cellZ']
    half_x = data['bounds']['halfX']
    half_z = data['bounds']['halfZ']
    gx = (x + half_x) / cell_x
    gz = (z + half_z) / cell_z
    ix = min(max(int(gx), 0), grid - 1)
    iz = min(max(int(gz), 0), grid - 1)
    fx = min(max(gx - ix, 0), 1)
    fz = min(max(gz - iz, 0), 1)
    return (
        (heights[iz][ix] * (1 - fx) + heights[iz][ix + 1] * fx) * (1 - fz)
        + (heights[iz + 1][ix] * (1 - fx) + heights[iz + 1][ix + 1] * fx) * fz
    )


def bbox_tile(bbox):
    """Grid cell that contains the bbox centre; a bbox preview still builds one tile."""
    x0, z0, x1, z1 = bbox
    cx = (x0 + x1) / 2
    cz = (z0 + z1) / 2
    i = min(GRID - 1, max(0, int((cx - ORIGIN) / TILE_SIZE)))
    j = min(GRID - 1, max(0, int((cz - ORIGIN) / TILE_SIZE)))
    return i, j


def num(value):
    return int(value) if float(value).is_integer() else value


def write_package(data, out, tile, world_json, world_version, drive_json, crossings_json):
    out.mkdir(parents=True, exist_ok=True)
    glb = out / f'okhtyrka-{tile}.glb'
    if not glb.exists():
        raise SystemExit(f'tile_world did not write {glb}')
    triangles, _doc = glb_triangles(glb)
    size = glb.stat().st_size
    i, j = (int(p) for p in tile.split('_'))
    centre = [num(ORIGIN + (i + 0.5) * TILE_SIZE), num(ORIGIN + (j + 0.5) * TILE_SIZE)]
    manifest = {
        'format': 1,
        'world': world_version,
        'grid': GRID,
        'tileSize': num(TILE_SIZE),
        'origin': [num(ORIGIN), num(ORIGIN)],
        'spawn': tile,
        'totalBytes': size,
        'totalTriangles': triangles,
        'chunks': [
            {
                'id': tile,
                'glb': glb.name,
                'centre': centre,
                'bytes': size,
                'triangles': triangles,
            }
        ],
    }
    (out / 'chunks.json').write_text(json.dumps(manifest, indent=2) + '\n')
    (out / 'world.version').write_text(world_version + '\n')

    world = json.loads(world_json.read_text())
    y = round(sample_terrain(data, centre[0], centre[1]), 2)
    world['spawn'] = {'x': round(centre[0], 2), 'y': y, 'z': round(centre[1], 2), 'yaw': 0}
    (out / 'world.json').write_text(json.dumps(world, indent=1) + '\n')
    if drive_json:
        shutil.copyfile(drive_json, out / 'drive.json')
    if crossings_json:
        shutil.copyfile(crossings_json, out / 'crossings.json')
    return manifest, size, triangles


def main():
    parser = argparse.ArgumentParser(description='One-tile Okhtyrka preview package')
    parser.add_argument('--work', default='~/.cache/okhtyrka', help='directory with data.json and textures')
    parser.add_argument('--out', required=True, help='output package directory')
    parser.add_argument('--tile', type=parse_tile, help='grid cell i_j (10x10, origin -4600)')
    parser.add_argument('--bbox', type=parse_bbox, help='AOI x0,z0,x1,z1 instead of --tile')
    parser.add_argument('--pad', type=float, default=120.0, help='grow the AOI by this many metres')
    parser.add_argument('--grid', type=int, default=GRID, help='tile grid (must match the release package)')
    parser.add_argument('--budget', choices=('low', 'medium', 'off'), default='low',
                        help='tile budget tier passed to tile_world (default low, same as the release)')
    parser.add_argument('--no-blender', action='store_true', help='stop after the filtered data.json')
    parser.add_argument('--keep', action='store_true', help='keep the temporary work directory')
    parser.add_argument('--spawn-from', help='world.json to copy for spawn/drive (default: live package)')
    parser.add_argument('--live', default=str(DEFAULT_LIVE), help='live Okhtyrka package directory')
    args = parser.parse_args()

    if bool(args.tile) == bool(args.bbox):
        parser.error('pass exactly one of --tile or --bbox')
    if args.grid != GRID:
        parser.error(f'this preview only supports --grid {GRID} (920 m cells)')

    t_start = time.perf_counter()
    work = Path(args.work).expanduser().resolve()
    out = Path(args.out).expanduser().resolve()
    data_path = work / 'data.json'
    if not data_path.exists():
        raise SystemExit(f'{data_path} is missing')

    if args.tile:
        tile = f'{args.tile[0]}_{args.tile[1]}'
        x0, z0, x1, z1 = tile_bbox(args.tile)
    else:
        x0, z0, x1, z1 = args.bbox
        i, j = bbox_tile(args.bbox)
        tile = f'{i}_{j}'
        log(f'--bbox falls in tile {tile}; only that tile is built')

    aoi = (x0 - args.pad, z0 - args.pad, x1 + args.pad, z1 + args.pad)
    log(f'tile {tile}: AOI {aoi[0]:.0f},{aoi[1]:.0f} .. {aoi[2]:.0f},{aoi[3]:.0f} (pad {args.pad:g} m)')

    t = time.perf_counter()
    data = json.loads(data_path.read_text())
    filtered, kept = filter_groups(data, aoi)
    log('load data.json: {:.1f} s, {} groups'.format(time.perf_counter() - t, len(data['groups'])))
    log('filter: {} triangles in {} groups'.format(kept, len(filtered['groups'])))

    out.mkdir(parents=True, exist_ok=True)
    temp = out / 'work'
    if temp.exists():
        shutil.rmtree(temp)
    temp.mkdir(parents=True)
    filtered_path = temp / 'data.json'
    t = time.perf_counter()
    filtered_path.write_text(json.dumps(filtered, separators=(',', ':')))
    log(f'write filtered data.json: {time.perf_counter() - t:.1f} s, {mb(filtered_path.stat().st_size):.1f} MB')

    linked = link_textures(work, temp)
    log('textures linked: {} ({})'.format(len(linked), ', '.join(linked) or 'none'))

    spawn_from = Path(args.spawn_from).expanduser().resolve() if args.spawn_from else None
    if spawn_from is None:
        live = Path(args.live).expanduser().resolve()
        if (live / 'world.json').exists():
            spawn_from = live / 'world.json'
    if args.no_blender:
        log(f'--no-blender: filtered data.json at {filtered_path}')
        log(f'seconds: {time.perf_counter() - t_start:.1f}')
        return
    if spawn_from is None or not spawn_from.exists():
        raise SystemExit('world.json not found: pass --spawn-from or --live')

    shutil.copyfile(spawn_from, temp / 'world.json')
    version_src = spawn_from.parent / 'world.version'
    if version_src.exists():
        shutil.copyfile(version_src, temp / 'world.version')

    stale = list(out.glob('okhtyrka-*.glb'))
    if stale:
        log(f'removing {len(stale)} stale tile GLB(s) from {out}')
        for path in stale:
            path.unlink()

    blender = find_blender()
    flavour = ' (flatpak)' if blender['flatpak'] else ''
    log('blender: {}{}'.format(blender['path'], flavour))
    env = os.environ.copy()
    env['OKHTYRKA_WORK'] = str(temp)
    env['OKHTYRKA_OUT'] = str(out)
    t = time.perf_counter()
    run(blender_command(blender, temp, out), env=env, label='Blender')
    glb_path = temp / 'okhtyrka.glb'
    if not glb_path.exists():
        raise SystemExit(f'Blender did not write {glb_path}')
    log(f'blender: {time.perf_counter() - t:.1f} s, GLB {mb(glb_path.stat().st_size):.1f} MB')

    t = time.perf_counter()
    run(
        [
            'bun',
            str(TILE_WORLD),
            '--input',
            str(glb_path),
            '--out',
            str(out),
            '--grid',
            str(GRID),
            '--only',
            tile,
            '--span',
            str(HALF_SPAN),
            '--spawn-from',
            str(temp / 'world.json'),
            '--budget',
            args.budget,
        ],
        label='tile_world',
    )
    log(f'tile_world: {time.perf_counter() - t:.1f} s')

    world_version = f'preview-{tile}'
    live = Path(args.live).expanduser().resolve()
    drive_json = live / 'drive.json'
    crossings_json = live / 'crossings.json'
    manifest, size, triangles = write_package(
        data,
        out,
        tile,
        temp / 'world.json',
        world_version,
        drive_json if drive_json.exists() else None,
        crossings_json if crossings_json.exists() else None,
    )

    log(f'package {out}')
    log(
        'tile {}: {} triangles, {:.2f} MB tile, {:.2f} MB package GLB'.format(
            tile, triangles, mb(size), mb(manifest['totalBytes'])
        )
    )
    log(f'seconds: {time.perf_counter() - t_start:.1f}')
    if args.keep:
        log(f'temp kept at {temp}')
    else:
        shutil.rmtree(temp)


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        sys.exit(130)
