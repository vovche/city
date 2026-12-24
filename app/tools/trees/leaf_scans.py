"""The leaves everything is cut from: `leaves/<kind>.webp`, one row of upright leaves per kind.

Run as a script it makes that folder from the working strips of the material hunt (one time):
    python leaf_scans.py <folder with <kind>_color.png, <kind>_alpha.png, <kind>_normal.png, strips.json>
"""

import json
import os
import sys

import numpy as np
from PIL import Image

from colour import to_linear

HERE = os.path.dirname(os.path.abspath(__file__))
FOLDER = os.path.join(HERE, 'leaves')
ROW_HEIGHT = 256
KINDS = {
    'linden': 'Poly Haven shrub_03, Rico Cilliers',
    'chestnut': 'ambientCG LeafSet014, Lennart Demes',
    'maple': 'ambientCG LeafSet010, Lennart Demes',
    'oak': 'ambientCG LeafSet016, Lennart Demes',
    'birch': 'Poly Haven shrub_01, Rico Cilliers',
    'poplar': 'Poly Haven shrub_01, Rico Cilliers',
    'willow': 'Poly Haven shrub_02, Rico Cilliers',
    'lilac': 'ambientCG LeafSet004, Lennart Demes',
    'fruit': 'ambientCG LeafSet024, Lennart Demes',
    'spruce': 'Poly Haven fir_tree_01, Rob Tuytel and Rico Cilliers',
    'pine': 'Poly Haven pine_tree_01, Rob Tuytel and Rico Cilliers',
    'thuja': 'ambientCG LeafSet019, Lennart Demes',
}


class Leaf:
    """One leaf, stalk at the bottom centre: linear colour, alpha and normal in ever smaller sizes."""

    def __init__(self, colour, alpha, normal):
        self.aspect = colour.shape[1] / colour.shape[0]
        self.sizes = []
        packed = np.concatenate([colour * alpha[..., None], alpha[..., None], normal * alpha[..., None]], 2)
        while min(packed.shape[:2]) >= 6:
            self.sizes.append(packed)
            h, w = (packed.shape[0] // 2) * 2, (packed.shape[1] // 2) * 2
            p = packed[:h, :w]
            packed = (p[0::2, 0::2] + p[1::2, 0::2] + p[0::2, 1::2] + p[1::2, 1::2]) / 4

    def for_height(self, pixels):
        """The smallest stored size that is still sharp for a leaf drawn `pixels` tall."""
        best = self.sizes[0]
        for size in self.sizes:
            if size.shape[0] >= pixels * 0.9:
                best = size
        return best


def load(kind):
    frames = json.load(open(os.path.join(FOLDER, 'leaves.json'), encoding='utf8'))[kind]['frames']
    picture = np.asarray(Image.open(os.path.join(FOLDER, f'{kind}.webp')).convert('RGBA'), np.float32) / 255
    relief = np.asarray(Image.open(os.path.join(FOLDER, f'{kind}-n.webp')).convert('RGB'), np.float32) / 255 * 2 - 1
    width = picture.shape[1]
    leaves = []
    for u0, u1 in frames:
        a, b = int(round(u0 * width)), int(round(u1 * width))
        cut = picture[:, a:b]
        leaves.append(Leaf(to_linear(cut[..., :3]), cut[..., 3], relief[:, a:b]))
    return leaves


def make(strips):
    layout = json.load(open(os.path.join(strips, 'strips.json'), encoding='utf8'))
    os.makedirs(FOLDER, exist_ok=True)
    out = {}
    for kind, source in KINDS.items():
        colour = Image.open(os.path.join(strips, f'{kind}_color.png')).convert('RGB')
        size = (round(colour.width * ROW_HEIGHT / colour.height), ROW_HEIGHT)
        alpha = Image.open(os.path.join(strips, f'{kind}_alpha.png')).convert('L').resize(size, Image.LANCZOS)
        colour = colour.resize(size, Image.LANCZOS)
        colour.putalpha(alpha)
        colour.save(os.path.join(FOLDER, f'{kind}.webp'), quality=90, method=4, exact=True)
        normal = Image.open(os.path.join(strips, f'{kind}_normal.png')).convert('RGB').resize(size, Image.LANCZOS)
        normal.save(os.path.join(FOLDER, f'{kind}-n.webp'), quality=80, method=4)
        out[kind] = {
            'source': source,
            'licence': 'CC0-1.0',
            'frames': [[round(f['u0'], 4), round(f['u1'], 4)] for f in layout[kind]],
        }
    with open(os.path.join(FOLDER, 'leaves.json'), 'w', encoding='utf8', newline='\n') as file:
        json.dump(out, file, indent=2)
        file.write('\n')


if __name__ == '__main__':
    make(sys.argv[1])
