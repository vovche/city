#!/usr/bin/env python3
"""Build one Okhtyrka school hero LOD (model_lod.glb + atlas.jpg + atlas_layout.json).

The full vendored school model is rendered by Blender (lod_bake.py) from five
orthographic directions in flat emission colours; this coordinator pastes the
renders into a 1024x1024 atlas, draws flat swatches, then writes a low-poly box
massing GLB (from the asset's lod_blocks.json) whose faces sample the atlas with
world-projected UVs. One material `panel9_lod_<id>` (the shared hero-LOD contract
in map/generator/assets.py) and an embedded JPEG atlas.

    python3 assets/schools/build_school_lod.py --asset school-2 \
        --asset-dir assets/schools/school-2
"""
import argparse
import json
import math
import os
import shutil
import struct
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
if str(HERE) not in sys.path:
    sys.path.insert(0, str(HERE))
from school_lod_mesh import Mesh, glb_from_arrays  # noqa: E402
ATLAS_PX = 1024


def srgb(linear):
    def enc(c):
        c = max(0.0, min(1.0, c))
        return 12.92 * c if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return tuple(round(255 * enc(c)) for c in linear)


def run_bake(asset, out_dir, swatches):
    blender = os.environ.get('BLENDER') or shutil.which('blender') or 'blender'
    cmd = [blender, '--background', '--python-exit-code', '1', '--python', str(HERE / 'lod_bake.py'), '--',
           '--asset', asset, '--out-dir', str(out_dir), '--swatches', ','.join(swatches)]
    print('+', ' '.join(cmd), flush=True)
    proc = subprocess.run(cmd, capture_output=True, text=True)
    print(proc.stdout[-3000:])
    if proc.returncode != 0:
        print(proc.stderr[-3000:], file=sys.stderr)
        raise SystemExit(f'blender bake failed ({proc.returncode})')


def compose_atlas(bake_dir, asset_dir):
    from PIL import Image
    bake = json.loads((bake_dir / 'lod_bake.json').read_text(encoding='utf-8'))
    regions = {k: list(v) for k, v in bake['regions'].items()}
    palette = bake['palette']
    base_linear = palette.get(bake['swatch_names'][0], (0.34, 0.33, 0.31))
    atlas = Image.new('RGB', (ATLAS_PX, ATLAS_PX), srgb(base_linear))
    for view in ('top', 'north', 'south', 'west', 'east'):
        x, y, w, h = regions[view]
        img = Image.open(bake_dir / f'{view}.png').convert('RGB')
        if img.size != (w, h):
            print(f'warning: {view} render {img.size} != region {(w, h)}; resizing')
            img = img.resize((w, h), Image.LANCZOS)
        atlas.paste(img, (x, y))
    sx, sy, sw, sh = regions['swatches']
    names = bake['swatch_names']
    cols = 4
    rows = max(1, math.ceil(len(names) / cols))
    cw, ch = sw // cols, sh // rows
    swatches = {}
    for i, name in enumerate(names):
        cx, cy = sx + (i % cols) * cw, sy + (i // cols) * ch
        swatches[name] = [cx, cy, cw, ch]
        color = palette.get(name, base_linear)
        atlas.paste(Image.new('RGB', (cw, ch), srgb(color)), (cx, cy))
    atlas_path = asset_dir / 'atlas.jpg'
    atlas.save(atlas_path, quality=88)
    layout = {
        'image': ATLAS_PX,
        'regions': regions,
        'frames': bake['frames'],
        'swatches': swatches,
        'swatch_names': names,
        'bounds': bake['bounds'],
    }
    (asset_dir / 'atlas_layout.json').write_text(
        json.dumps(layout, indent=1, sort_keys=True) + '\n', encoding='utf-8')
    print(f'atlas {atlas_path} {atlas_path.stat().st_size} B')
    return atlas_path, layout


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--asset', required=True)
    parser.add_argument('--asset-dir', type=Path, required=True)
    args = parser.parse_args(argv)
    asset_dir = args.asset_dir.resolve()
    blocks = json.loads((asset_dir / 'lod_blocks.json').read_text(encoding='utf-8'))
    swatches = blocks.get('swatches') or ['step', 'roof', 'metal_dark']
    work = HERE / '.lod-work' / args.asset
    bake_dir = work / 'bake'
    if bake_dir.exists():
        shutil.rmtree(bake_dir)
    bake_dir.mkdir(parents=True)
    try:
        run_bake(args.asset, bake_dir, swatches)
        atlas_path, layout = compose_atlas(bake_dir, asset_dir)
        mesh = Mesh(layout)
        for spec in blocks.get('prisms', []):
            mesh.add_prism(spec)
        for spec in blocks.get('gables', []):
            mesh.add_gable(spec)
        jpeg = atlas_path.read_bytes()
        material = f"panel9_lod_{args.asset.replace('-', '_')}"
        blob = glb_from_arrays(mesh.verts, mesh.normals, mesh.uvs, mesh.indices, jpeg, material)
        out = asset_dir / 'model_lod.glb'
        out.write_bytes(blob)
    except SystemExit:
        print(f'lod work kept for inspection: {work}', file=sys.stderr)
        raise
    shutil.rmtree(work, ignore_errors=True)
    tris = len(mesh.indices) // 3
    print(f'model_lod.glb: {tris} triangles, {len(blob)} B, material={material}')
    if not 12 <= tris <= 6000:
        raise SystemExit(f'lod triangles {tris} outside budget (12-6000)')
    if len(blob) > 450_000:
        raise SystemExit(f'lod glb {len(blob)} B over the 450 KB hard cap')


if __name__ == '__main__':
    main()
