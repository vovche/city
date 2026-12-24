"""Paints the leaf atlas: `leaves-<n>.webp` (colour, alpha), `leaves-<n>-n.webp` (normal x, y,
thickness) and `cells.json`, what every cell is. The mip chain is checked here, not shipped.

    python atlas.py <output folder>
"""

import json
import os
import sys
import zlib
from multiprocessing import Pool

import numpy as np
from PIL import Image

import leaf_scans
from atlas_layout import CELL, KINDS, LAYER_PIXELS, LAYERS, cells
from colour import halve, to_linear, to_srgb
from cluster_cards import cluster_card
from twig_cards import twig_card

ALPHA_TEST = 0.4
MARGIN = 5  # empty pixels at the rim of a cell
PROCESSES = 5
# Mean linear reflectance of a leaf area in summer, by kind; the greens of the town differ.
ALBEDO = {
    'linden': (0.043, 0.078, 0.019),
    'chestnut': (0.035, 0.067, 0.017),
    'maple': (0.045, 0.080, 0.019),
    'oak': (0.040, 0.068, 0.017),
    'birch': (0.050, 0.083, 0.022),
    'poplar': (0.042, 0.072, 0.024),
    'willow': (0.058, 0.088, 0.033),
    'fruit': (0.042, 0.072, 0.019),
    'lilac': (0.031, 0.060, 0.018),
    'locust': (0.056, 0.092, 0.026),
    'walnut': (0.046, 0.080, 0.019),
    'spruce': (0.021, 0.035, 0.015),
    'spruce_blue': (0.040, 0.060, 0.055),
    'pine': (0.036, 0.053, 0.022),
    'thuja': (0.029, 0.050, 0.017),
}
SCAN_OF = {'locust': 'fruit', 'walnut': 'fruit', 'spruce_blue': 'spruce'}
# Share of the sunlight that comes out on the other side of a leaf.
THROUGH = {'spruce': 0.10, 'spruce_blue': 0.10, 'pine': 0.12, 'thuja': 0.10, 'chestnut': 0.40}


def seeded(*names):
    return np.random.default_rng(zlib.crc32('/'.join(names).encode()))


def coverage_of_mips(alpha, steps=6):
    """Share of the cell over the alpha test, for every size of the mip chain."""
    out = []
    for _ in range(steps):
        out.append(float((alpha > ALPHA_TEST).mean()))
        alpha = halve(alpha)
    return out


def keep_coverage(alpha):
    """Harder alpha until the small mips cover as much as the full picture does."""
    want = coverage_of_mips(alpha)[0]
    best, score = 1.0, 9.0
    for gain in np.arange(0.8, 2.6, 0.05):
        mips = coverage_of_mips(np.clip(alpha * gain, 0, 1))
        miss = max(abs(m / want - 1) for m in mips[:5])
        if miss < score:
            best, score = gain, miss
    return np.clip(alpha * best, 0, 1), coverage_of_mips(np.clip(alpha * best, 0, 1))


def bleed(colour, alpha):
    """Fills empty pixels with the colours around them, so mips and filters never see black."""
    weight = np.clip(alpha, 0, 1)[..., None]
    levels = [(colour * weight, weight)]
    while levels[-1][1].shape[0] > 1:
        c, w = (halve(p) for p in levels[-1])
        levels.append((c, w))
    c, w = levels[-1]
    full = c / np.maximum(w, 1e-6)
    for c, w in reversed(levels[:-1]):
        up = np.repeat(np.repeat(full, 2, 0), 2, 1)
        share = np.clip(w * 4, 0, 1)
        full = np.where(w > 1e-5, c / np.maximum(w, 1e-5), 0) * share + up * (1 - share)
    return full


def fitted(cell, painter):
    """Paints twice: once to see how much room the card takes, then to fill its cell."""
    picture, wide, pivot = painter(None)
    big = (wide * 1.7, (0.5 + (pivot[0] - 0.5) / 1.7, 0.5 + (pivot[1] - 0.5) / 1.7))
    picture, wide, pivot = painter(big)
    h, w = picture.shape[:2]
    rows, columns = np.nonzero(picture[..., 3].max(1) > 0.3)[0], np.nonzero(picture[..., 3].max(0) > 0.3)[0]
    per = wide / w
    left, right = columns[0] * per, (columns[-1] + 1) * per
    low, high = (h - rows[-1] - 1) * per, (h - rows[0]) * per
    free = 1 - 2 * MARGIN / np.array([w, h])
    wide_new = max((right - left) / free[0], (high - low) / free[1] * w / h)
    tall_new = wide_new * h / w
    x, y = pivot[0] * wide - (left + right) / 2, pivot[1] * wide * h / w - (low + high) / 2
    return painter((wide_new, (0.5 + x / wide_new, 0.5 + y / tall_new)))


def paint_kind(kind):
    """All cells of one kind: the twigs first, then the clusters made of them."""
    leaves = leaf_scans.load(SCAN_OF.get(kind, kind))
    out, own = [], []
    for cell in (c for c in cells() if c.kind == kind):
        name = 'spruce' if kind == 'spruce_blue' else kind
        if cell.name.startswith('cluster'):
            twigs = [c for n, c in own if n.startswith('twig')]
            strands = [c for n, c in own if n.startswith('strand')]
            card = fitted(cell, lambda f: cluster_card(kind, twigs, strands, seeded(name, cell.name), f))
        else:
            card = fitted(cell, lambda f: twig_card(kind, cell.name, leaves, seeded(name, cell.name), f))
            own.append((cell.name, card))
        out.append((cell, card))
    return out


def paint():
    colour = np.zeros((LAYERS, LAYER_PIXELS, LAYER_PIXELS, 3), np.float32)
    alpha = np.zeros((LAYERS, LAYER_PIXELS, LAYER_PIXELS), np.float32)
    normal = np.zeros((LAYERS, LAYER_PIXELS, LAYER_PIXELS, 3), np.float32)
    normal[..., 2] = 1
    facts = []
    with Pool(PROCESSES) as pool:
        painted = [item for kind in pool.map(paint_kind, KINDS, 1) for item in kind]
    for cell, (picture, metres, pivot) in painted:
        a = picture[..., 3]
        light = picture[..., :3] / np.maximum(a, 1e-4)[..., None]
        mean = (light * a[..., None]).sum((0, 1)) / a.sum()
        light = light * (np.array(ALBEDO[cell.kind]) / mean)
        a, mips = keep_coverage(a)
        n = picture[..., 4:7]
        n = n / np.maximum(np.linalg.norm(n, axis=2, keepdims=True), 1e-4)
        window = np.s_[cell.layer, cell.y:cell.y + cell.height, cell.x:cell.x + cell.width]
        colour[window], alpha[window], normal[window] = light, a, n
        rows, columns = np.nonzero(a.max(1) > ALPHA_TEST)[0], np.nonzero(a.max(0) > ALPHA_TEST)[0]
        facts.append({
            'kind': cell.kind, 'name': cell.name, 'layer': cell.layer,
            'rect': [cell.x, cell.y, cell.width, cell.height],
            'box': [int(columns[0]), int(rows[0]), int(columns[-1]) + 1, int(rows[-1]) + 1],
            'metres': round(metres, 4), 'pivot': [round(p, 4) for p in pivot],
            'through': THROUGH.get(cell.kind, 0.45),
            'mips': [round(m, 4) for m in mips],
        })
    return colour, alpha, normal, facts


def save(folder):
    os.makedirs(folder, exist_ok=True)
    colour, alpha, normal, facts = paint()
    for i in range(LAYERS):
        rgb = to_srgb(bleed(colour[i], alpha[i]))
        rgba = np.concatenate([rgb, alpha[i][..., None]], 2)
        picture = Image.fromarray((rgba * 255 + 0.5).astype(np.uint8), 'RGBA')
        picture.save(os.path.join(folder, f'leaves-{i}.webp'), quality=80, alpha_quality=90, method=4, exact=True)
        n = bleed(normal[i] * 0.5 + 0.5, alpha[i])
        n[..., 2] = 0.5  # thickness: thin blades let light through, twigs and overlaps do not
        n[..., 2] = np.clip(1 - 0.75 * alpha[i] * (colour[i].sum(2) < 0.5 * colour[i].sum(2).max()), 0, 1)
        Image.fromarray((np.clip(n, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB').save(
            os.path.join(folder, f'leaves-{i}-n.webp'), quality=72, method=4
        )
    with open(os.path.join(folder, 'cells.json'), 'w', encoding='utf8', newline='\n') as file:
        json.dump(facts, file)
    return facts


def check(folder, facts):
    """Reads the shipped pictures back: colours under the transparent edge, coverage of the mips."""
    worst = 0
    for i in range(LAYERS):
        rgba = np.asarray(Image.open(os.path.join(folder, f'leaves-{i}.webp')), np.float32) / 255
        used = [f for f in facts if f['layer'] == i]
        for f in used:
            x, y, w, h = f['rect']
            cut = rgba[y:y + h, x:x + w]
            mips = coverage_of_mips(cut[..., 3])
            miss = max(abs(m / mips[0] - 1) for m in mips[:5])
            worst = max(worst, miss)
            lin = to_linear(cut[..., :3])
            solid = cut[..., 3] > ALPHA_TEST
            rim = (cut[..., 3] < 0.02)
            print(f"{f['kind']:12}{f['name']:9} fill {mips[0]:.3f} mips " + ' '.join(f'{m / mips[0]:.2f}' for m in mips),
                  'albedo', np.round(lin[solid].mean(0), 3), 'rim', np.round(lin[rim].mean(0), 3))
    print('worst change of coverage down to 16 px:', round(worst, 3))


if __name__ == '__main__':
    target = sys.argv[1]
    check(target, save(target))
