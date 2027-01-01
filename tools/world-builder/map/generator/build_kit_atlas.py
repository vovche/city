"""Generate the 2048 px kit atlas with edge-extended 8 px gutters.

Cells 0-61 follow map/sources/kits.json; 62-63 stay neutral. The atlas is a
staging/local asset: it is generated into OKHTYRKA_WORK, not committed.

Usage:
  python3 map/generator/build_kit_atlas.py --out /tmp/okhtyrka-kitstage/kit-atlas.png
  python3 map/generator/build_kit_atlas.py --check --out /tmp/opencode/kit-atlas-v2.png
  # D15: fresh-ness gate. Rebuilds into --out and compares cell by cell with the atlas that
  # packaging actually uses; any differing cell is stale and fails --check.
  python3 map/generator/build_kit_atlas.py --check --out <scratch>/kit-atlas.png \\
      --against $OKHTYRKA_WORK/kit-atlas.png
"""
import argparse
import hashlib
import json
import random
from pathlib import Path

import numpy as np
from PIL import Image

import facade_relief as fr

HERE = Path(__file__).resolve().parent
SIZE = 2048
GRID = 8
CELL = SIZE // GRID
GUTTER = 8
INNER = CELL - 2 * GUTTER


def rgb(value, fallback=(150, 140, 125)):
    if not value:
        return fallback
    value = value.lstrip('#')
    if len(value) != 6:
        return fallback
    return tuple(int(value[i:i + 2], 16) for i in (0, 2, 4))


def shade(color, factor):
    return tuple(max(0, min(255, int(channel * factor))) for channel in color)


def noise(draw, box, seed, amount=8, step=9):
    rng = random.Random(seed)
    x0, y0, x1, y1 = box
    for y in range(y0, y1, step):
        for x in range(x0, x1, step):
            delta = rng.randint(-amount, amount)
            draw.point((x, y), fill=tuple(max(0, min(255, 128 + delta)) for _ in range(3)))


# Heights come from facade_relief (H_*): every shape states its colour and its relief once.
WALL, JOINT, GLASS_H, FRAME_H, TRIM_H, PROUD_H, SILL_H = (
    fr.H_WALL, fr.H_JOINT, fr.H_GLASS, fr.H_FRAME, fr.H_TRIM, fr.H_PROUD, fr.H_SILL)
# Glass colours of the atlas: windows and glazed doors. The relief marks exactly these as openings.
WINDOW_GLASS = (44, 64, 78)
DOOR_GLASS = (56, 80, 92)


def facade(draw, item):
    params = item.get('params') or {}
    palette = params.get('palette') or ['#A65C45', '#DFD4C0']
    base = rgb(palette[0])
    accent = rgb(palette[1])
    pattern = params.get('pattern', item['id'])
    draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
    seed = int(hashlib.sha1(item['id'].encode()).hexdigest()[:8], 16)

    if 'brick' in pattern:
        mortar = shade(base, 0.72)
        for y in range(0, INNER, 12):
            draw.line((0, y, INNER, y), fill=mortar, width=1, h=JOINT)
            offset = 12 if (y // 12) % 2 else 0
            for x in range(offset, INNER, 24):
                draw.line((x, y, x, min(INNER, y + 12)), fill=mortar, width=1, h=JOINT)
        noise(draw, (0, 0, INNER, INNER), seed, 6, 11)
    elif 'boards' in pattern:
        for x in range(0, INNER, 12):
            draw.rectangle((x, 0, x + 10, INNER), fill=shade(base, 0.92 + (x % 24) / 300), h=WALL + 0.03)
            draw.line((x + 11, 0, x + 11, INNER), fill=shade(base, 0.62), h=JOINT)
    elif 'seam' in pattern:
        # Flat concrete panels: thin horizontal joints, sparse vertical seams.
        for y in range(0, INNER, 24):
            draw.line((0, y, INNER, y), fill=shade(base, 0.78), width=1, h=JOINT)
        for x in range(0, INNER, 96):
            draw.line((x, 0, x, INNER), fill=shade(base, 0.88), width=1, h=JOINT)
        noise(draw, (0, 0, INNER, INNER), seed, 4, 13)
    elif 'panel' in pattern:
        for x in range(0, INNER, 48):
            draw.line((x, 0, x, INNER), fill=shade(base, 0.72), width=2, h=JOINT)
        for y in range(0, INNER, 48):
            draw.line((0, y, INNER, y), fill=shade(base, 0.78), width=2, h=JOINT)
        noise(draw, (0, 0, INNER, INNER), seed, 4, 13)
    elif 'shopfront' in pattern:
        draw.rectangle((0, INNER - 80, INNER, INNER), fill=shade(base, 0.55), h=fr.H_PLINTH)
        for x in range(0, INNER, 60):
            draw.line((x, 0, x, INNER), fill=shade(base, 0.86), width=1, h=WALL - 0.04)
        draw.rectangle((0, 0, INNER, 18), fill=accent, h=TRIM_H)
        noise(draw, (0, 0, INNER, INNER), seed, 5, 12)
    elif 'ornate' in pattern:
        for x in range(0, INNER, 60):
            draw.rectangle((x, 0, x + 10, INNER), fill=shade(base, 0.9), h=PROUD_H)
            draw.line((x + 10, 0, x + 10, INNER), fill=shade(base, 0.7), h=JOINT)
        draw.rectangle((0, 0, INNER, 26), fill=accent, h=TRIM_H)
        draw.line((0, 40, INNER, 40), fill=shade(accent, 0.85), width=3, h=PROUD_H)
        noise(draw, (0, 0, INNER, INNER), seed, 4, 13)
    elif 'utility' in pattern:
        for y in range(0, INNER, 24):
            draw.line((0, y, INNER, y), fill=shade(base, 0.72), width=1, h=JOINT)
            offset = 24 if (y // 24) % 2 else 0
            for x in range(offset, INNER, 48):
                draw.line((x, y, x, min(INNER, y + 24)), fill=shade(base, 0.78), width=1, h=JOINT)
        noise(draw, (0, 0, INNER, INNER), seed, 5, 11)
    elif 'rustic' in pattern:
        # Rusticated ground floor below smooth upper-storey plaster.
        for y in range(0, INNER * 2 // 3, 18):
            draw.line((0, y, INNER, y), fill=shade(base, 0.97), width=1, h=WALL - 0.02)
        for y in range(INNER * 2 // 3, INNER, 20):
            draw.line((0, y, INNER, y), fill=shade(base, 0.66), width=2, h=JOINT - 0.05)
        noise(draw, (0, 0, INNER, INNER), seed, 5, 9)
    else:
        # plaster / render: subtle trowel bands and grain
        for y in range(0, INNER, 18):
            draw.line((0, y, INNER, y), fill=shade(base, 0.97), width=1, h=WALL - 0.02)
        noise(draw, (0, 0, INNER, INNER), seed, 5, 9)


def window(draw, item):
    params = item.get('params') or {}
    panes = int(params.get('panes', 1))
    rows = int(params.get('rows', 1))
    frame = (232, 228, 216)
    glass = WINDOW_GLASS
    draw.rectangle((0, 0, INNER, INNER), fill=frame, h=WALL)
    margin = 14
    draw.rectangle((margin, margin, INNER - margin, INNER - margin), fill=glass, h=GLASS_H)
    if panes > 1:
        for index in range(1, panes):
            x = margin + (INNER - 2 * margin) * index / panes
            draw.line((x, margin, x, INNER - margin), fill=frame, width=4, h=FRAME_H)
    if rows > 1:
        for index in range(1, rows):
            y = margin + (INNER - 2 * margin) * index / rows
            draw.line((margin, y, INNER - margin, y), fill=frame, width=4, h=FRAME_H)
    draw.line((margin, INNER - margin, INNER - margin, INNER - margin), fill=(160, 150, 135), width=5, h=SILL_H)


def door(draw, item):
    params = item.get('params') or {}
    form = params.get('form', '')
    base = (124, 74, 42) if 'glazed' not in form else (96, 66, 44)
    if 'steel' in form:
        base = (100, 106, 108)
    draw.rectangle((0, 0, INNER, INNER), fill=(72, 62, 52), h=WALL - 0.05)
    draw.rectangle((10, 10, INNER - 10, INNER - 10), fill=base, h=WALL)
    if 'glazed' in form:
        draw.rectangle((24, 18, INNER - 24, 96), fill=DOOR_GLASS, h=GLASS_H)
    elif 'board' in form:
        for x in range(24, INNER - 12, 12):
            draw.line((x, 18, x, INNER - 12), fill=shade(base, 0.7), width=2, h=JOINT)
    elif 'steel' in form:
        draw.line((INNER // 2, 10, INNER // 2, INNER - 10), fill=(70, 76, 78), width=4, h=JOINT)
    else:
        for y in (54, 118, 182):
            draw.rectangle((24, y, INNER - 24, y + 38), outline=shade(base, 0.7), width=2, h=JOINT)


def roof(draw, item):
    if 'flat' in item['id']:
        base = (104, 106, 104)
        draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
        for y in range(0, INNER, 24):
            draw.line((0, y, INNER, y), fill=shade(base, 0.9), width=1, h=WALL - 0.03)
        return
    base = (86, 88, 92)
    draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
    for y in range(0, INNER, 16):
        draw.line((0, y, INNER, y), fill=shade(base, 0.72), width=1, h=JOINT)
        offset = 12 if (y // 16) % 2 else 0
        for x in range(offset, INNER, 24):
            draw.line((x, y, x, min(INNER, y + 16)), fill=shade(base, 0.8), width=1, h=JOINT)
    if 'shed' in item['id'] or 'hip' in item['id']:
        draw.line((0, 0, INNER, INNER), fill=shade(base, 1.12), width=2, h=PROUD_H)


def fence(draw, item):
    item_id = item['id']
    if 'wood' in item_id:
        base = (152, 116, 72)
        draw.rectangle((0, 0, INNER, INNER), fill=(108, 86, 58), h=JOINT)
        for x in range(6, INNER - 6, 14):
            draw.rectangle((x, 10, x + 8, INNER - 10), fill=shade(base, 1.0 + (x % 20) / 200), h=WALL)
    elif 'metal' in item_id:
        base = (128, 132, 134)
        draw.rectangle((0, 0, INNER, INNER), fill=shade(base, 0.8), h=JOINT)
        for x in range(8, INNER, 20):
            draw.line((x, 0, x, INNER), fill=shade(base, 1.1), width=6, h=WALL)
    elif 'mesh' in item_id:
        draw.rectangle((0, 0, INNER, INNER), fill=(154, 156, 150), h=WALL)
        for x in range(0, INNER, 16):
            draw.line((x, 0, x, INNER), fill=(112, 114, 110), width=2, h=JOINT)
            draw.line((0, x, INNER, x), fill=(112, 114, 110), width=2, h=JOINT)
    elif 'brick' in item_id:
        base = (146, 104, 84)
        draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
        for y in range(0, INNER, 14):
            draw.line((0, y, INNER, y), fill=shade(base, 0.7), width=1, h=JOINT)
            offset = 12 if (y // 14) % 2 else 0
            for x in range(offset, INNER, 24):
                draw.line((x, y, x, min(INNER, y + 14)), fill=shade(base, 0.76), width=1, h=JOINT)
    else:
        base = (168, 166, 158)
        draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
        for y in range(0, INNER, 30):
            draw.line((0, y, INNER, y), fill=shade(base, 0.82), width=2, h=JOINT)


def gate(draw, item):
    if 'wood' in item['id']:
        base = (132, 96, 58)
    elif 'mesh' in item['id']:
        base = (130, 132, 128)
    else:
        base = (120, 126, 128)
    draw.rectangle((0, 0, INNER, INNER), fill=shade(base, 0.8), h=JOINT)
    draw.rectangle((8, 8, INNER - 8, INNER - 8), fill=base, h=WALL)
    for y in range(16, INNER - 8, 18):
        draw.line((10, y, INNER - 10, y), fill=shade(base, 0.7), width=2, h=JOINT)


def flat(draw, item):
    colors = {
        'tree': (58, 92, 48), 'pole': (100, 104, 108), 'shelter': (86, 112, 128),
        'bin': (70, 82, 64), 'car': (120, 72, 62),
    }
    base = next((color for key, color in colors.items() if key in item['id']), (130, 130, 130))
    draw.rectangle((0, 0, INNER, INNER), fill=base, h=WALL)
    seed = int(hashlib.sha1(item['id'].encode()).hexdigest()[:8], 16)
    noise(draw, (0, 0, INNER, INNER), seed, 10, 7)


# Relief scales at the cell's 240 px: cavity radii of a hairline joint, a frame bar and a reveal.
RELIEF = dict(radii=(1.0, 3.0, 8.0), gains=(1.6, 1.2, 0.9), strength=3.0)
GLASS_COLOURS = (WINDOW_GLASS, DOOR_GLASS)
NEUTRAL_NHA = None


def edge_extend(inner, channels):
    """CELL x CELL image from an INNER x INNER one: edge texels replicated into the 8 px gutter."""
    full = np.empty((CELL, CELL, channels), dtype=np.uint8) if channels else np.empty((CELL, CELL), np.uint8)
    full[GUTTER:CELL - GUTTER, GUTTER:CELL - GUTTER] = inner
    full[:, :GUTTER] = full[:, GUTTER:GUTTER + 1]
    full[:, CELL - GUTTER:] = full[:, CELL - GUTTER - 1:CELL - GUTTER]
    full[:GUTTER, :] = full[GUTTER:GUTTER + 1, :]
    full[CELL - GUTTER:, :] = full[CELL - GUTTER - 1:CELL - GUTTER, :]
    return full


def draw_cell(item):
    """(RGB cell image, nha RGBA cell array) of one registry item, both with edge-extended gutters."""
    draw = fr.LayerDraw(Image.new('RGB', (INNER, INNER), (128, 128, 128)))
    item_id = item['id']
    if item_id.startswith('facade.'):
        facade(draw, item)
    elif item_id.startswith('window.'):
        window(draw, item)
    elif item_id.startswith('door.'):
        door(draw, item)
    elif item_id.startswith('roof.'):
        roof(draw, item)
    elif item_id.startswith('fence.'):
        fence(draw, item)
    elif item_id.startswith('gate.'):
        gate(draw, item)
    else:
        flat(draw, item)
    color = edge_extend(np.asarray(draw.image), 3)
    nha = edge_extend(fr.relief(draw.heights(), **RELIEF), 4)
    return Image.fromarray(color), nha


def neutral_nha():
    """nha of an unused cell: flat wall face, no occlusion."""
    cell = np.zeros((CELL, CELL, 4), np.uint8)
    cell[..., 0] = cell[..., 1] = 128
    cell[..., 2] = int(round(fr.H_WALL * 255))
    cell[..., 3] = 255
    return cell


def opening_iou(atlas, nha):
    """IoU of the glass openings in the nha height layer with the glass-coloured pixels of the atlas."""
    return fr.mask_iou(fr.opening_mask(nha), fr.colour_mask(np.asarray(atlas), GLASS_COLOURS))


MIN_OPENING_IOU = 0.98


def stale_cells(fresh, existing_path):
    """Atlas cells (slot numbers) where `existing_path` differs from the fresh atlas.

    A missing or differently sized file makes every cell stale.
    """
    path = Path(existing_path)
    if not path.exists():
        return list(range(GRID * GRID))
    old = np.asarray(Image.open(path).convert('RGB'))
    new = np.asarray(fresh)
    if old.shape != new.shape:
        return list(range(GRID * GRID))
    stale = []
    for slot in range(GRID * GRID):
        col, row = slot % GRID, slot // GRID
        box = (slice(row * CELL, (row + 1) * CELL), slice(col * CELL, (col + 1) * CELL))
        if not np.array_equal(old[box], new[box]):
            stale.append(slot)
    return stale


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    from world_paths import shared

    parser.add_argument('--registry', default=str(shared('sources/kits.json')))
    parser.add_argument('--out', default='/tmp/okhtyrka-kitstage/kit-atlas.png')
    parser.add_argument('--check', action='store_true',
                        help='exit non-zero on bad gutters, duplicate IDs or invalid cells')
    parser.add_argument('--against', metavar='ATLAS_PNG',
                        help='compare with this existing atlas; with --check a stale cell fails')
    args = parser.parse_args()

    registry = json.loads(Path(args.registry).read_text(encoding='utf-8'))
    atlas = Image.new('RGB', (SIZE, SIZE), (118, 118, 118))
    nha = np.zeros((SIZE, SIZE, 4), np.uint8)
    for slot in range(GRID * GRID):
        nha[(slot // GRID) * CELL:(slot // GRID + 1) * CELL, (slot % GRID) * CELL:(slot % GRID + 1) * CELL] = neutral_nha()
    items = [item for group in registry['items'].values() for item in group]
    ids = [item['id'] for item in items]
    slots = [item.get('atlas_slot') for item in items]
    valid_slots = [slot for slot in slots if type(slot) is int and 0 <= slot < GRID * GRID]
    duplicate_ids = len(ids) - len(set(ids))
    duplicate_slots = len(valid_slots) - len(set(valid_slots))
    invalid_slots = [item['id'] for item in items
                     if type(item.get('atlas_slot')) is not int
                     or not (0 <= item['atlas_slot'] < GRID * GRID)]
    for item in items:
        slot = item.get('atlas_slot')
        if slot is None or not (0 <= slot < GRID * GRID):
            continue
        col, row = slot % GRID, slot // GRID
        color, relief = draw_cell(item)
        atlas.paste(color, (col * CELL, row * CELL))
        nha[row * CELL:(row + 1) * CELL, col * CELL:(col + 1) * CELL] = relief
    arr = np.asarray(atlas)
    bad_gutters = 0
    for slot in range(GRID * GRID):
        col, row = slot % GRID, slot // GRID
        cell = arr[row * CELL:(row + 1) * CELL, col * CELL:(col + 1) * CELL]
        if not np.array_equal(cell[:, :GUTTER], np.repeat(cell[:, GUTTER:GUTTER + 1], GUTTER, axis=1)):
            bad_gutters += 1
        if not np.array_equal(cell[:, -GUTTER:], np.repeat(cell[:, -GUTTER - 1:-GUTTER], GUTTER, axis=1)):
            bad_gutters += 1
        if not np.array_equal(cell[:GUTTER, :], np.repeat(cell[GUTTER:GUTTER + 1, :], GUTTER, axis=0)):
            bad_gutters += 1
        if not np.array_equal(cell[-GUTTER:, :], np.repeat(cell[-GUTTER - 1:-GUTTER, :], GUTTER, axis=0)):
            bad_gutters += 1
    # Compared before saving, so `--against` may point at `--out` and still sees the old file.
    stale = stale_cells(atlas, args.against) if args.against else []
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    iou = opening_iou(atlas, nha)
    nha_file = fr.nha_path(out)
    # Compared before writing, like the atlas: `--against` may point at `--out`.
    against_nha = fr.nha_path(args.against) if args.against else None
    nha_stale = bool(against_nha and against_nha.exists()
                     and not np.array_equal(fr.read_nha(against_nha), nha))
    atlas.save(out, optimize=True)
    fr.write_nha(nha_file, nha)
    print(json.dumps({
        'out': str(out), 'size': [SIZE, SIZE], 'cells': len(items),
        'occupied': len(set(valid_slots)),
        'free_cells': sorted(set(range(GRID * GRID)) - set(valid_slots)),
        'gutter': GUTTER, 'bad_gutters': bad_gutters,
        'nha': str(nha_file), 'nha_bytes': nha_file.stat().st_size, 'opening_iou': round(iou, 4),
        'nha_stale': nha_stale,
        'duplicate_ids': duplicate_ids, 'duplicate_slots': duplicate_slots,
        'invalid_slots': invalid_slots,
        **({'against': args.against, 'stale_cells': stale} if args.against else {}),
    }))
    if args.check and (bad_gutters or duplicate_ids or duplicate_slots or invalid_slots or stale
                       or nha_stale or iou < MIN_OPENING_IOU):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
