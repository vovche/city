"""Build seamless photo wall tiles for Soviet blocks >= 5 storeys from the Gemini references.

The block walls in the city are tiled textures (WT-65: brick 2.4 x 1.2 m, panel
3 x 3 m, see build_brick_textures.py), not kit-atlas cells, so this script makes
photo-derived replacements for the same three 512 x 512 tiles. The reference
sheets are 2720 x 1530 four-view compositions; each tile comes from one flat,
front-facing wall patch:

  brick-red.png    blank wall patch on the frontal facade, sheet ql TL panel
                   (the blind gable was rejected: its courses slope ~10 deg in
                   perspective and mirror assembly turns that into diamonds;
                   2.4 x 1.2 m tile)
  brick-white.png  blind silicate gable, sheet ql(3) BL panel (2.4 x 1.2 m tile)
  panel-gray.png   blind panel gable, sheet ql(1) BL panel; the mirrored tile
                   represents 6 x 6 m so panel joints stay 3 m apart
                   (build_data.py reads OKHTYRKA_BLOCK_PHOTO_TILES for this)

Crops are too small in the source to tile directly (the OKH-G2 note in
build_glb.py: sheet crops fail the 1.15 seam gate at ratios 1.5-4.8), so each
crop becomes one 256 x 256 quadrant and the tile is the 2 x 2 mirror assembly
of it. The mirrored wrap is continuous by construction (seam ratio ~0), the
price is a visible mirror symmetry on close inspection and a soft image: the
source walls carry only ~30-40 px per metre. Brightness is normalised to the
procedural tiles' target means so client lighting does not shift.

Usage:
  python3 map/generator/build_block_photo_tiles.py --out DIR [--refs-dir DIR]

Output: brick-red.png / brick-white.png / panel-gray.png (512 x 512), a
manifest JSON, the native crops and 3x2 tiling previews for visual checks.
Feed the directory to build_brick_textures.py --photo-dir DIR.
"""
import argparse
import json
import os
import sys
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import build_brick_textures as bbt  # noqa: E402  (reuse its seam/contrast gates)

SIZE = 512
QUADRANT = SIZE // 2
SHEET_SIZE = (2720, 1530)  # every Gemini reference sheet; crop boxes are placed against it
REF_FILES = {
    'brick': 'Gemini_Generated_Image_54qlo954qlo954ql.jpeg',
    'panel': 'Gemini_Generated_Image_54qlo954qlo954ql(1).jpeg',
    'white': 'Gemini_Generated_Image_54qlo954qlo954ql(3).jpeg',
}
# (file key, crop box in the 2720x1530 sheet, metres the crop represents)
# Brick/white crops are one quadrant of a 2.4 x 1.2 m tile (1.2 x 0.6 m each);
# the panel crop is one quadrant of a 6 x 6 m tile (3 x 3 m, centred on a
# panel-joint cross so the joints land every 3 m in the assembled tile).
CROPS = {
    'brick-red.png': ('brick', (868, 341, 903, 358), (1.2, 0.6)),
    'brick-white.png': ('white', (600, 1060, 644, 1082), (1.2, 0.6)),
    'panel-gray.png': ('panel', (712, 1025, 814, 1127), (3.0, 3.0)),
}
TARGET_MEAN = {spec['name']: spec['mean'] for spec in bbt.SPECS}
MIN_STD = 10.0


def refs_dir(given):
    if given:
        return Path(given)
    env = os.environ.get('OKHTYRKA_BLOCK_REFS')
    if env:
        return Path(env)
    raise SystemExit('pass --refs or set OKHTYRKA_BLOCK_REFS (see map/AGENTS.md, inputs outside git)')


def mirror_tile(quadrant):
    """512 x 512 tile from one 256 x 256 quadrant mirrored into 2 x 2."""
    top = np.concatenate([quadrant, np.flip(quadrant, axis=1)], axis=1)
    both = np.flip(np.flip(quadrant, axis=0), axis=1)
    bottom = np.concatenate([np.flip(quadrant, axis=0), both], axis=1)
    return np.concatenate([top, bottom], axis=0)


def check_box(size, box, label):
    """Refuse a crop outside its sheet: PIL would pad it with black edges instead."""
    width, height = size
    x0, y0, x1, y1 = box
    if not (0 <= x0 < x1 <= width and 0 <= y0 < y1 <= height):
        raise SystemExit(f'{label}: crop box {box} outside the {width}x{height} sheet')


def normalise(array, target_mean):
    """Scale to the procedural tile's mean brightness; lift contrast if the photo is flat."""
    mean = float(array.astype(np.float64).mean())
    if mean <= 0:
        raise ValueError('cannot normalise a solid-black crop (mean brightness is 0)')
    array = array.astype(np.float64) * (target_mean * 255.0 / mean)
    gray = array.mean(axis=2)
    std = float(gray.std())
    if 0 < std < MIN_STD:
        centre = array.mean(axis=(0, 1), keepdims=True)
        array = centre + (array - centre) * (MIN_STD / std)
        clipped_mean = float(np.clip(array, 0, 255).mean())
        if clipped_mean <= 0:
            raise ValueError('cannot normalise: contrast lift clipped the crop to black')
        array = array * (target_mean * 255.0 / clipped_mean)
    return np.clip(array, 0, 255).astype(np.uint8)


def build_tile(sheet, box, name):
    check_box(sheet.size, box, name)
    crop = sheet.crop(box)
    quadrant = np.asarray(crop.resize((QUADRANT, QUADRANT), Image.LANCZOS))
    quadrant = normalise(quadrant, TARGET_MEAN[name])
    return mirror_tile(quadrant), crop


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', required=True, help='tile output directory (created if missing)')
    parser.add_argument('--refs-dir', help='Gemini reference sheets directory (default: work/gemini/...)')
    parser.add_argument('--guides-out', help='also write filled photo_cells guide PNGs here')
    parser.add_argument('--sections-out', help='also write block section guides + opening masks here')
    args = parser.parse_args()

    refs = refs_dir(args.refs_dir)
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    sheets = {}
    for key, filename in REF_FILES.items():
        path = refs / filename
        if not path.exists():
            raise SystemExit(f'reference sheet missing: {path}')
        sheet = Image.open(path).convert('RGB')
        if sheet.size != SHEET_SIZE:
            raise SystemExit(
                f'reference sheet {path} is {sheet.width}x{sheet.height}, '
                f'expected {SHEET_SIZE[0]}x{SHEET_SIZE[1]} (crop boxes are placed against it)')
        sheets[key] = sheet

    manifest = {'refs_dir': str(refs), 'panel_tile_m': [6.0, 6.0], 'tiles': []}
    tiles = {}
    for name, (key, box, metres) in CROPS.items():
        tile, crop = build_tile(sheets[key], box, name)
        tiles[name] = tile
        Image.fromarray(tile).save(out / name)
        crop.resize((crop.width * 4, crop.height * 4), Image.NEAREST).save(out / f'crop-{name}')
        preview = Image.fromarray(np.tile(tile, (2, 3, 1)))
        preview.resize((768, 512), Image.LANCZOS).save(out / f'preview-{name}')
        gray = tile.astype(np.float64).mean(axis=2)
        ratio_x, _, _ = bbt.seam_ratio(gray, axis=1)
        ratio_y, _, _ = bbt.seam_ratio(gray, axis=0)
        spec = next(s for s in bbt.SPECS if s['name'] == name)
        metrics = bbt.evaluate(tile, spec, (out / name).read_bytes())
        manifest['tiles'].append({
            'name': name, 'sheet': REF_FILES[key], 'crop_box': list(box),
            'crop_metres': list(metres), 'source_px': list(crop.size),
            'mean': round(bbt.brightness(tile), 4), 'contrast_std': round(float(gray.std()), 2),
            'seam_ratio': [round(ratio_x, 4), round(ratio_y, 4)],
            'gate_errors': metrics['errors'],
        })
        print(f"{name}: crop {box} -> mean {round(bbt.brightness(tile), 4)} "
              f"std {float(gray.std()):.1f} seam {ratio_x:.3f}/{ratio_y:.3f} errors={metrics['errors']}")
    (out / 'photo-tiles-manifest.json').write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False), encoding='utf-8')

    # The gates decide whether a tile may ship: a failed tile fails the whole run
    # (guides/sections are only written for a green set).
    gate_errors = {t['name']: t['gate_errors'] for t in manifest['tiles'] if t['gate_errors']}
    if gate_errors:
        raise SystemExit(f'photo tile gates failed: {gate_errors}')

    if args.guides_out:
        write_guides(Path(args.guides_out), tiles, sheets)
    if args.sections_out:
        write_sections(Path(args.sections_out), sheets)
    print(f'tiles -> {out}')


DOOR_PANEL_BOX = (2448, 500, 2532, 640)   # panel entrance leaves, sheet ql(1) TR panel


def write_guides(out, tiles, sheets):
    """Filled photo_cells guides (960 x 960) for the kit facade cells of the blocks.

    facade.red-brick / facade.white-lime repeat the brick tile over the cell,
    facade.grey-panel shows one panel tile. The masks stay empty (the facade
    cells have no openings), so photo_cells import accepts them unchecked;
    build_kit_atlas.py --photo-dir then puts them in the kit atlas.
    """
    out.mkdir(parents=True, exist_ok=True)
    for name, cell in (('brick-red.png', 'facade.red-brick'), ('brick-white.png', 'facade.white-lime')):
        tile = Image.fromarray(tiles[name]).resize((480, 480), Image.LANCZOS)
        guide = Image.new('RGB', (960, 960))
        for ty in (0, 480):
            for tx in (0, 480):
                guide.paste(tile, (tx, ty))
        guide.save(out / f'{cell}.png')
    Image.fromarray(tiles['panel-gray.png']).resize((960, 960), Image.LANCZOS).save(out / 'facade.grey-panel.png')
    check_box(sheets['panel'].size, DOOR_PANEL_BOX, 'door.panel')
    sheets['panel'].crop(DOOR_PANEL_BOX).resize((960, 960), Image.LANCZOS).save(out / 'door.panel.png')
    print(f'guides -> {out}')


# Block section guides in photo_cells export format (whole-factor enlargement
# to ~1024 px on the long side, white = opening mask). The rectangles are
# hand-placed over the windows, glazed balconies and entrance door visible in
# each crop (fractions of the crop). Sections have no registry cell, so these
# guides document the source sections the tiles and kit cells were cut from;
# the IoU acceptance path is the kit-cell import in photo_cells.py.
SECTIONS = {
    'block.brick5.section': ('brick', (240, 130, 660, 620), [
        (0.00, 0.10, 0.17, 0.24),
        (0.20, 0.11, 0.27, 0.20), (0.20, 0.27, 0.27, 0.36), (0.20, 0.42, 0.27, 0.51),
        (0.20, 0.58, 0.27, 0.66), (0.20, 0.75, 0.27, 0.83),
        (0.37, 0.12, 0.45, 0.26), (0.37, 0.28, 0.45, 0.43), (0.37, 0.44, 0.45, 0.59),
        (0.37, 0.60, 0.45, 0.76),
        (0.52, 0.13, 0.59, 0.21), (0.52, 0.29, 0.59, 0.37), (0.52, 0.45, 0.59, 0.53),
        (0.52, 0.61, 0.59, 0.69), (0.52, 0.78, 0.59, 0.85),
        (0.66, 0.13, 0.84, 0.23), (0.66, 0.28, 0.84, 0.38), (0.66, 0.43, 0.84, 0.56),
        (0.65, 0.59, 0.83, 0.70),
        (0.00, 0.27, 0.14, 0.36), (0.00, 0.42, 0.16, 0.56), (0.00, 0.57, 0.15, 0.68),
        (0.37, 0.88, 0.45, 0.99),
    ]),
    'block.panel5.section': ('panel', (150, 40, 900, 620), [
        (0.17, 0.14, 0.35, 0.25), (0.17, 0.28, 0.35, 0.38), (0.17, 0.40, 0.35, 0.52),
        (0.17, 0.54, 0.35, 0.66),
        (0.37, 0.17, 0.44, 0.24), (0.37, 0.32, 0.44, 0.39), (0.37, 0.47, 0.44, 0.54),
        (0.37, 0.62, 0.44, 0.69), (0.37, 0.84, 0.46, 0.91),
        (0.50, 0.20, 0.57, 0.29), (0.50, 0.36, 0.57, 0.45), (0.50, 0.52, 0.57, 0.61),
        (0.50, 0.68, 0.57, 0.78),
        (0.63, 0.23, 0.69, 0.30), (0.63, 0.39, 0.69, 0.46), (0.63, 0.55, 0.69, 0.62),
        (0.63, 0.71, 0.69, 0.78),
        (0.72, 0.27, 0.87, 0.38), (0.72, 0.42, 0.87, 0.52), (0.72, 0.57, 0.87, 0.67),
        (0.72, 0.72, 0.87, 0.80),
        (0.50, 0.90, 0.58, 1.00),
    ]),
    'block.panel-entrance.section': ('panel', (1950, 10, 2720, 600), [
        (0.13, 0.16, 0.40, 0.27), (0.13, 0.32, 0.40, 0.44), (0.13, 0.48, 0.40, 0.62),
        (0.43, 0.09, 0.50, 0.18), (0.43, 0.27, 0.50, 0.36), (0.43, 0.45, 0.50, 0.54),
        (0.43, 0.63, 0.50, 0.71), (0.41, 0.75, 0.48, 0.85),
        (0.56, 0.11, 0.66, 0.21), (0.56, 0.31, 0.66, 0.42), (0.56, 0.51, 0.66, 0.63),
        (0.76, 0.13, 0.86, 0.23), (0.76, 0.34, 0.86, 0.45), (0.76, 0.70, 0.86, 0.81),
        (0.05, 0.20, 0.10, 0.28), (0.05, 0.34, 0.10, 0.42), (0.05, 0.48, 0.10, 0.56),
        (0.05, 0.62, 0.10, 0.70),
        (0.27, 0.78, 0.35, 0.86),
        (0.52, 0.82, 0.62, 1.00),
    ]),
}


def write_sections(out, sheets):
    """Section guide PNGs + opening masks + red-outline overlays for eyeballing."""
    from PIL import ImageDraw
    # Rectangles were read off downscaled previews; the overlay check showed a
    # systematic up-left bias, corrected here (+4.5% x, +4% y of the crop).
    dx, dy = 0.045, 0.04
    out.mkdir(parents=True, exist_ok=True)
    for section_id, (key, box, rects) in SECTIONS.items():
        check_box(sheets[key].size, box, section_id)
        crop = sheets[key].crop(box)
        factor = max(1, round(1024 / max(crop.size)))
        ew, eh = crop.width * factor, crop.height * factor
        guide = crop.resize((ew, eh), Image.LANCZOS)
        rects = [(min(1, x0 + dx), min(1, y0 + dy), min(1, x1 + dx), min(1, y1 + dy))
                 for x0, y0, x1, y1 in rects]
        mask = Image.new('L', (ew, eh), 0)
        draw = ImageDraw.Draw(mask)
        for x0, y0, x1, y1 in rects:
            draw.rectangle((x0 * ew, y0 * eh, x1 * ew, y1 * eh), fill=255)
        guide.save(out / f'{section_id}.png')
        mask.save(out / f'{section_id}.mask.png')
        overlay = guide.convert('RGB')
        odraw = ImageDraw.Draw(overlay)
        for x0, y0, x1, y1 in rects:
            odraw.rectangle((x0 * ew, y0 * eh, x1 * ew, y1 * eh), outline=(255, 0, 0), width=3)
        overlay.save(out / f'{section_id}.overlay.png')
        print(f'section {section_id}: {crop.size} -> {ew}x{eh}, {len(rects)} openings')
    print(f'sections -> {out}')


if __name__ == '__main__':
    main()
