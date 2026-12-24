"""Packs the five barks: `bark-<n>.webp` colour and `bark-<n>-n.webp` relief (normal x, y, and how
open the place is in blue). Needs the CC0 scans of the material hunt, which are not in the repository:

    python barks.py <folder with bark_rough, bark_pine, ...> <output folder>

All CC0: rough and the ground of the lime wash: Bark012 (ambientCG, Lennart Demes); pine: pine_bark
(Poly Haven, Dimitrios Savva); both birches: Bark001, Bark009 (ambientCG, Lennart Demes) and
sakura_bark (Poly Haven, Charlotte Baglioni), put together by script.
"""

import os
import sys

import numpy as np
from PIL import Image

from colour import to_linear, to_srgb
from mesh import BARKS

SCAN = {
    'rough': 'bark_rough', 'pine': 'bark_pine', 'birch': 'bark_birch', 'birch_old': 'bark_birch_old',
    'whitewash': 'bark_rough',
}
PIXELS = 512
LIME = np.array([0.66, 0.65, 0.60])  # lime wash, a little grey after the winter


def read(folder, name, mode):
    picture = Image.open(os.path.join(folder, name)).convert(mode).resize((PIXELS, PIXELS), Image.LANCZOS)
    return np.asarray(picture, np.float32) / 255


def pack(scans, out):
    for i, bark in enumerate(BARKS):
        folder = os.path.join(scans, SCAN[bark])
        colour = to_linear(read(folder, 'albedo.png', 'RGB'))
        normal = read(folder, 'normal.png', 'RGB')
        open_ = read(folder, 'ao.png', 'L')
        if bark == 'whitewash':  # the brush misses the deepest cracks
            height = read(folder, 'height.png', 'L')
            deep = np.clip((np.quantile(height, 0.16) - height) / 0.10 + 0.5, 0, 1)[..., None]
            lime = LIME * (0.72 + 0.28 * open_[..., None]) * (0.93 + 0.14 * height[..., None])
            colour = lime * (1 - 0.8 * deep) + colour * 0.8 * deep
        Image.fromarray((to_srgb(colour) * 255 + 0.5).astype(np.uint8)).save(
            os.path.join(out, f'bark-{i}.webp'), quality=74, method=4
        )
        relief = np.dstack([normal[..., 0], normal[..., 1], open_])
        Image.fromarray((relief * 255 + 0.5).astype(np.uint8)).save(
            os.path.join(out, f'bark-{i}-n.webp'), quality=62, method=4
        )
        print(bark, np.round(colour.mean((0, 1)), 3))


if __name__ == '__main__':
    pack(sys.argv[1], sys.argv[2])
