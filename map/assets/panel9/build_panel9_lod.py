#!/usr/bin/env python3
"""Build one panel-9 hero LOD (model_lod.glb + atlas.jpg) from the full model in build_panel9.py.

Pure-Python orchestrator (Blender has no PIL): runs the Blender `bake` stage (orthographic
emission renders of the full model), composes the 1024x1024 atlas (view renders in their
regions, flat colour swatches in the swatch region, concrete gutters against mip bleeding),
then runs the Blender `build` stage (box massing, one material, JPEG atlas in the GLB).

    python3 build_panel9_lod.py --length 76.1062 --depth 11.2571 --floors 9 \
        --seed 184779883 --asset-dir <assets/panel9/peremohy-11> --id peremohy-11

Per-asset build_lod.py wrappers pass that building's parameters. Blender must be on PATH
(flatpak 5.3 wrapper); all script and output paths handed to it are absolute.
"""
import argparse
import json
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SCRIPT = HERE / 'build_panel9.py'
ATLAS_PX = 1024
# Linear palette values copied from build_panel9.py PAL (the swatch colours).
PAL_LINEAR = {
    'concrete': (0.36, 0.345, 0.31), 'roof': (0.08, 0.08, 0.08), 'brick': (0.45, 0.20, 0.13),
    'plinth': (0.24, 0.23, 0.21), 'metal_dark': (0.10, 0.10, 0.10), 'flashing': (0.55, 0.57, 0.58),
    'balcony_panel': (0.42, 0.42, 0.40), 'step_concrete': (0.33, 0.32, 0.30),
}


def srgb(linear):
    """Linear -> sRGB 8-bit, matching the Standard view transform used for the bake renders."""
    def enc(c):
        return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1.0 / 2.4) - 0.055
    return tuple(round(255 * enc(c)) for c in linear)


def run_blender(params, stage_args):
    blender = os.environ.get('BLENDER') or shutil.which('blender') or 'blender'
    cmd = [blender, '--background', '--python', str(SCRIPT), '--',
           '--length', str(params.length), '--depth', str(params.depth),
           '--floors', str(params.floors), '--seed', str(params.seed),
           '--no-render', '--no-blend', *stage_args]
    print('+', ' '.join(cmd), flush=True)
    proc = subprocess.run(cmd, capture_output=True, text=True)
    print(proc.stdout[-3000:])
    if proc.returncode != 0:
        print(proc.stderr[-3000:], file=sys.stderr)
        raise SystemExit(f'blender stage failed ({proc.returncode}): {stage_args[:1]}')


def compose_atlas(bake_dir, asset_dir):
    from PIL import Image
    bake = json.loads((bake_dir / 'lod_bake.json').read_text(encoding='utf-8'))
    regions = {k: list(v) for k, v in bake['regions'].items()}
    atlas = Image.new('RGB', (ATLAS_PX, ATLAS_PX), srgb(PAL_LINEAR['concrete']))
    for view in ('front', 'back', 'gable_east', 'gable_west', 'roof'):
        x, y, w, h = regions[view]
        img = Image.open(bake_dir / f'{view}.png').convert('RGB')
        if img.size != (w, h):
            print(f'warning: {view} render {img.size} != region {(w, h)}; resizing')
            img = img.resize((w, h), Image.LANCZOS)
        atlas.paste(img, (x, y))
    sx, sy, sw, sh = regions['swatches']
    cols, rows = 4, 2
    cw, ch = sw // cols, sh // rows
    swatches = {}
    for i, name in enumerate(bake['swatch_names']):
        cx, cy = sx + (i % cols) * cw, sy + (i // cols) * ch
        rect = [cx, cy, cw, ch]
        swatches[name] = rect
        atlas.paste(Image.new('RGB', (cw, ch), srgb(PAL_LINEAR[name])), (cx, cy))
    atlas_path = asset_dir / 'atlas.jpg'
    atlas.save(atlas_path, quality=88)
    # The GLB gets a single JPEG encode by the Blender exporter, so it is fed the lossless PNG
    # (kept in the bake work dir, not committed); atlas.jpg above is the inspectable copy.
    png_path = bake_dir / 'atlas.png'
    atlas.save(png_path)
    layout = {'image': ATLAS_PX, 'regions': regions, 'frames': bake['frames'], 'swatches': swatches}
    (asset_dir / 'atlas_layout.json').write_text(
        json.dumps(layout, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(f'atlas {atlas_path} {atlas_path.stat().st_size} B')
    return png_path, asset_dir / 'atlas_layout.json'


def glb_triangles(path):
    raw = path.read_bytes()
    doc = json.loads(raw[20:20 + struct.unpack_from('<I', raw, 12)[0]])
    total = 0
    for mesh in doc.get('meshes', []):
        for prim in mesh.get('primitives', []):
            acc = doc['accessors'][prim['indices'] if 'indices' in prim else prim['attributes']['POSITION']]
            total += acc['count'] // 3
    mats = [m.get('name') for m in doc.get('materials', [])]
    return total, mats


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--length', type=float, required=True)
    parser.add_argument('--depth', type=float, required=True)
    parser.add_argument('--floors', type=int, default=9)
    parser.add_argument('--seed', type=int, required=True)
    parser.add_argument('--asset-dir', type=Path, required=True)
    parser.add_argument('--id', required=True)
    args = parser.parse_args(argv)
    asset_dir = args.asset_dir.resolve()
    work = HERE / '.lod-work' / args.id
    bake_dir = work / 'bake'
    if bake_dir.exists():
        shutil.rmtree(bake_dir)
    bake_dir.mkdir(parents=True)
    try:
        run_blender(args, ['--lod-stage', 'bake', '--lod-out-dir', str(bake_dir)])
        atlas, layout = compose_atlas(bake_dir, asset_dir)
        lod_glb = asset_dir / 'model_lod.glb'
        run_blender(args, ['--lod-stage', 'build', '--lod-id', args.id,
                           '--lod-atlas', str(atlas), '--lod-layout', str(layout),
                           '--out', str(lod_glb)])
    except SystemExit:
        print(f'lod work kept for inspection: {work}', file=sys.stderr)
        raise
    shutil.rmtree(work, ignore_errors=True)
    tris, mats = glb_triangles(lod_glb)
    size = lod_glb.stat().st_size
    print(f'model_lod.glb: {tris} triangles, {size} B, materials={mats}')
    if not 1000 <= tris <= 6000:
        raise SystemExit(f'lod triangles {tris} outside the 3-5k target band (allowed 1-6k)')
    if size > 450_000:
        raise SystemExit(f'lod glb {size} B over the ~400 KB target (allowed 450 KB)')


if __name__ == '__main__':
    main()
