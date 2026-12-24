# Packs the pictures of grass, flowers and bushes into public/assets/plants: square layers, each a
# WebP with the colours above and the mask below, and plants.json with the place of every picture.
#   python tools/pack-plants.py <folder of leaf sheets> <folder of own sheets>
# A sheet is a folder with albedo.png and alpha.png; the colour runs on under the mask.
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

LAYER = 512
GAP = 8
QUALITY = 86
MASK_QUALITY = 82
OUT = Path(__file__).resolve().parent.parent / 'public/assets/plants'

# name: sheet, rectangle in it (x, y, w, h), its width in metres (None = the sheet knows it), scale
# of the pixels, and what it is: a piece of a row, one plant from the side, a clump of leaves around
# its middle, or a tile that repeats.
# Foot line of the rows by the height of their picture.
ROW_FOOT = {256: (0.5, 0.976), 512: (0.5, 0.988)}
ROW, SIDE, MIDDLE, TILE = 'row', 'side', 'middle', 'tile'
PICTURES = {
    'tuft': ('grass', (512, 512, 512, 512), None, 0.8, SIDE),
    'tall_tuft': ('grass', (0, 512, 512, 512), None, 1, SIDE),
    'meadow_a': ('grass', (0, 0, 512, 256), 1.0, 1, ROW),
    'meadow_b': ('grass', (512, 0, 512, 256), 1.0, 1, ROW),
    'lawn': ('grass', (0, 256, 1024, 256), 0.64, 0.5, ROW),
    'dandelion_lawn': ('flowers', (0, 0, 1024, 256), 0.8, 0.5, ROW),
    'bed_a': ('flowers', (0, 256, 512, 256), 1.0, 0.9, ROW),
    'dandelions': ('flowers', (0, 512, 512, 512), None, 0.7, SIDE),
    'weeds_a': ('weeds', (0, 0, 512, 512), 1.0, 1, ROW),
    'weeds_b': ('weeds', (512, 0, 512, 512), 1.0, 1, ROW),
    'nettles': ('weeds', (0, 512, 512, 512), None, 0.9, SIDE),
    'dock': ('weeds', (512, 512, 512, 512), None, 0.9, SIDE),
    'sunflower': ('cover1', (0, 0, 256, 512), None, 1, SIDE),
    'sunflowers': ('cover1', (256, 0, 256, 512), None, 1, SIDE),
    'mallow_pink': ('cover1', (512, 0, 256, 512), None, 1, SIDE),
    'mallow_red': ('cover1', (768, 0, 256, 512), None, 1, SIDE),
    'chamomile': ('cover1', (0, 512, 512, 512), None, 0.8, SIDE),
    'burdock': ('cover1', (512, 512, 512, 512), None, 0.9, SIDE),
    'fern': ('cover2', (0, 0, 512, 512), None, 1, SIDE),
    'litter': ('cover2', (512, 0, 512, 512), None, 0.6, MIDDLE),
    'plantain': ('cover2', (0, 512, 512, 256), None, 0.75, SIDE),
    'clover': ('cover2', (0, 768, 512, 256), 0.5, 1, ROW),
    'marigolds_a': ('cover3', (0, 512, 512, 256), 0.7, 0.9, ROW),
    'wild_a': ('cover3', (0, 768, 512, 256), 0.9, 1, ROW),
    'wild_b': ('cover3', (512, 768, 512, 256), 0.9, 1, ROW),
    'maple_sapling': ('maple', (0, 512, 512, 512), None, 0.6, SIDE),
    'oak_sapling': ('oak', (0, 512, 512, 512), None, 0.6, SIDE),
    'lilac': ('lilac', (512, 512, 512, 512), None, 0.5, MIDDLE),
    'box': ('hedge', (512, 512, 512, 512), None, 0.5, MIDDLE),
    'fruit': ('fruit', (512, 512, 512, 512), None, 0.5, MIDDLE),
    'rose': ('cover2', (512, 512, 512, 512), None, 0.5, MIDDLE),
    'currant': ('cover3', (512, 0, 512, 512), None, 0.5, MIDDLE),
    'hedge': ('hedge', (512, 0, 512, 512), 1.0, 1, TILE),
    'ivy': ('cover3', (0, 0, 512, 512), 1.0, 1, TILE),
}


def metres_of(folder: Path, rect):
    for file in (folder / 'meta.json', folder.parent.parent / 'passes' / f'{folder.name}.json'):
        if file.exists():
            for cell in json.loads(file.read_text(encoding='utf8'))['cells']:
                if tuple(cell['rect']) == rect:
                    return cell['metres'], cell['pivot']
    raise SystemExit(f'No size for {folder.name} {rect}')


def linear(srgb):
    value = np.asarray(srgb, np.float32) / 255
    return np.where(value <= 0.04045, value / 12.92, ((value + 0.055) / 1.055) ** 2.4)


def load(roots, name):
    sheet, (x, y, w, h), metres, scale, foot = PICTURES[name]
    folder = next(root / sheet for root in roots if (root / sheet).exists())
    stated, pivot = metres_of(folder, (x, y, w, h)) if metres is None else (metres, ROW_FOOT[h])
    per_pixel = stated / w
    colour = Image.open(folder / 'albedo.png').convert('RGB').crop((x, y, x + w, y + h))
    mask = Image.open(folder / 'alpha.png').convert('L').crop((x, y, x + w, y + h))
    seen = np.asarray(mask) > 60
    rows, columns = np.nonzero(seen.any(1))[0], np.nonzero(seen.any(0))[0]
    top, bottom = int(rows[0]), int(rows[-1]) + 1
    left, right = (0, w) if foot in (ROW, TILE) else (int(columns[0]), int(columns[-1]) + 1)
    if foot in (ROW, SIDE):
        bottom = min(bottom, round(pivot[1] * h))
    if foot == TILE:
        top, bottom = 0, h
    box = (left, top, right, bottom)
    size = (max(1, round((right - left) * scale)), max(1, round((bottom - top) * scale)))
    middle = 0.5 if foot in (ROW, TILE) else (pivot[0] * w - left) / (right - left)
    return {
        'colour': colour.crop(box).resize(size, Image.LANCZOS),
        'mask': mask.crop(box).resize(size, Image.LANCZOS),
        'metres': ((right - left) * per_pixel, (bottom - top) * per_pixel),
        'middle': middle,
        'tile': foot == TILE,
    }


def main():
    roots = [Path(p) for p in sys.argv[1:]]
    cells = {name: load(roots, name) for name in PICTURES}
    layers, shelves, places = [], [], {}
    order = sorted(cells, key=lambda n: (cells[n]['tile'], -cells[n]['mask'].height))
    for name in order:
        width, height = cells[name]['mask'].size
        gap = 0 if cells[name]['tile'] else GAP
        for shelf in shelves:
            if shelf['height'] >= height and shelf['x'] + width <= LAYER:
                break
        else:
            used = {}
            for shelf in shelves:
                used[shelf['layer']] = shelf['y'] + shelf['height'] + GAP
            layer = next((k for k, y in used.items() if y + height <= LAYER), len(used))
            shelf = {'layer': layer, 'x': 0, 'y': used.get(layer, 0), 'height': height}
            shelves.append(shelf)
        places[name] = (shelf['layer'], shelf['x'], shelf['y'])
        shelf['x'] += width + gap
    count = max(layer for layer, _, _ in places.values()) + 1
    colours = [np.zeros((LAYER, LAYER, 3), np.float32) for _ in range(count)]
    masks = [np.zeros((LAYER, LAYER), np.uint8) for _ in range(count)]
    filled = [np.zeros((LAYER, LAYER), bool) for _ in range(count)]
    entries = {}
    for name, (layer, x, y) in places.items():
        cell = cells[name]
        colour = np.asarray(cell['colour'], np.float32)[:LAYER, :LAYER]
        mask = np.asarray(cell['mask'])[:LAYER, :LAYER]
        h, w = mask.shape
        # The picture runs on into the gap, so that small levels do not mix two plants.
        rim = GAP // 2
        wide = np.pad(colour, ((rim, rim), (rim, rim), (0, 0)), 'edge')
        top, left = max(0, y - rim), max(0, x - rim)
        bottom, right = min(LAYER, y + h + rim), min(LAYER, x + w + rim)
        part = wide[top - y + rim : bottom - y + rim, left - x + rim : right - x + rim]
        colours[layer][top:bottom, left:right] = part
        filled[layer][top:bottom, left:right] = True
        masks[layer][y : y + h, x : x + w] = mask
        weight = (mask > 100)[..., None]
        mean = (linear(colour) * weight).sum((0, 1)) / weight.sum()
        entries[name] = {
            'layer': layer,
            'rect': [x / LAYER, y / LAYER, (x + w) / LAYER, (y + h) / LAYER],
            'metres': [round(v, 3) for v in cell['metres']],
            'middle': round(float(cell['middle']), 3),
            'mean': [round(float(v), 4) for v in mean],
        }
    OUT.mkdir(parents=True, exist_ok=True)
    for old in OUT.glob('*.webp'):
        old.unlink()
    for layer in range(count):
        colour = colours[layer]
        colour[~filled[layer]] = colour[filled[layer]].mean(0)
        picture = Image.fromarray(colour.clip(0, 255).astype(np.uint8))
        mask = Image.fromarray(masks[layer])
        # Two files, because colours and mask need different care of the encoder.
        picture.save(OUT / f'{layer}.webp', quality=QUALITY, method=6)
        mask.save(OUT / f'{layer}-a.webp', quality=MASK_QUALITY, method=6)
    text = json.dumps({'size': LAYER, 'layers': count, 'pictures': entries}, indent=1)
    (OUT / 'plants.json').write_text(text + '\n', encoding='utf8', newline='\n')
    total = sum(f.stat().st_size for f in OUT.iterdir())
    print(f'{len(entries)} pictures, {count} layers, {total / 1e6:.2f} MB')


if __name__ == '__main__':
    main()
