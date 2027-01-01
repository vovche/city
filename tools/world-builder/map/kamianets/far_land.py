"""The land round a small town: its heights in drive.json, its pictures and the map of the HUD.

    python far_land.py --work BUILD --package CITY

Kinds of land come from ESA WorldCover 2021 (10 m, CC BY 4.0); their colours are ours, no satellite
picture is used. The game cuts the pictures out under the tiles of the town.
"""
import argparse
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'generator'))
import city_site  # noqa: E402
from world_paths import WORLD_MAP  # noqa: E402

PICTURE_HALF_M = 3200.0      # the finer picture; `pictureHalfM` in app/src/app/town.ts
SIDE_PX, MAP_PX = 2048, 4096
HORIZON_STEPS = 70
TREES, SHRUBS, GRASS, CROPS, BUILT, BARE, WATER, WETLAND = 10, 20, 30, 40, 50, 60, 80, 90
# Reflectance in high summer, linear; the same scale as tools/horizon/compose-land.py.
COLOUR = {TREES: (.032, .055, .016), SHRUBS: (.055, .075, .026), GRASS: (.075, .100, .030),
          CROPS: (.150, .140, .050), BUILT: (.135, .125, .105), BARE: (.220, .190, .130),
          WATER: (.020, .035, .035), WETLAND: (.050, .070, .025)}
MAP_COLOUR = {TREES: (32, 47, 31), SHRUBS: (44, 58, 38), GRASS: (56, 70, 42), CROPS: (78, 80, 51),
              BUILT: (76, 77, 66), BARE: (92, 88, 58), WATER: (38, 82, 108), WETLAND: (50, 66, 44)}


def srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= .0031308, 12.92 * a, 1.055 * a ** (1 / 2.4) - .055)


def linear(c):
    c = np.asarray(c) / 255
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def noise(x, z, size, seed):
    """Smooth value noise 0..1 on world metres."""
    rng = np.random.default_rng(seed)
    table = rng.random((256, 256))
    u, v = x / size, z / size
    i, j = np.floor(u).astype(int), np.floor(v).astype(int)
    f, g = u - i, v - j
    f, g = f * f * (3 - 2 * f), g * g * (3 - 2 * g)
    at = lambda a, b: table[(j + b) % 256, (i + a) % 256]
    return (at(0, 0) * (1 - f) + at(1, 0) * f) * (1 - g) + (at(0, 1) * (1 - f) + at(1, 1) * f) * g


def crop_fields(x, z):
    """Strips of crops along one direction, each of its own tone; where they lie is invented."""
    angle = .35 + .9 * np.floor(noise(x, z, 2600, 3) * 3)
    u, v = x * np.cos(angle) + z * np.sin(angle), -x * np.sin(angle) + z * np.cos(angle)
    i, j = np.floor(u / 310).astype(int), np.floor(v / 760).astype(int)
    tone = np.random.default_rng(11).random((128, 128))[j % 128, i % 128][..., None]
    green, ripe = np.array([.070, .100, .030]), np.array([.230, .185, .075])
    return green + (ripe - green) * tone


def share(cover, kind, half, side):
    """How much of every pixel of a picture is of one kind, 0..1, softly from pixel to pixel."""
    full = cover.shape[0]
    cut = half / city_site.FAR_HALF_M * full / 2
    image = Image.fromarray(np.where(cover == kind, 255, 0).astype(np.uint8))
    box = (full / 2 - cut, full / 2 - cut, full / 2 + cut, full / 2 + cut)
    return np.asarray(image.resize((side, side), Image.BILINEAR, box=box)) / 255


def pictures(cover, out):
    kinds = []
    for name, half in (('region', city_site.FAR_HALF_M), ('town', PICTURE_HALF_M)):
        axis = (np.arange(SIDE_PX) + .5) / SIDE_PX * 2 * half - half
        x, z = np.meshgrid(axis, axis)
        shares = {k: share(cover, k, half, SIDE_PX) for k in COLOUR}
        total = np.maximum(sum(shares.values()), 1e-6)
        colour = sum(shares[k][..., None] * (crop_fields(x, z) if k == CROPS else np.array(COLOUR[k])) for k in COLOUR)
        colour = colour / total[..., None]
        colour *= (.82 + .24 * noise(x, z, 420, 5) + .14 * noise(x, z, 60, 6))[..., None]
        Image.fromarray(np.round(srgb(colour) * 255).astype(np.uint8)).save(out / f'land-{name}.webp', quality=80, method=6)
        kinds.append(np.stack([np.clip(shares[TREES] + .4 * shares[SHRUBS], 0, 1), shares[WATER], shares[BUILT]], -1))
    both = Image.fromarray(np.round(np.concatenate(kinds, 1) / 1 * 255).clip(0, 255).astype(np.uint8))
    both.resize((SIDE_PX, SIDE_PX // 2), Image.BOX).save(out / 'land-kinds.webp', quality=85, method=6)


def minimap(cover, package):
    """The drawn country with the detailed map of the town in its middle."""
    half = city_site.FAR_HALF_M
    base = sum(share(cover, k, half, MAP_PX)[..., None] * np.array(MAP_COLOUR[k], float) for k in MAP_COLOUR)
    image = Image.fromarray(base.clip(0, 255).astype(np.uint8))
    town = Image.open(package / 'minimap.png').convert('RGB')
    span = round(MAP_PX * city_site.HALF_M / half)
    image.paste(town.resize((span, span), Image.LANCZOS), ((MAP_PX - span) // 2,) * 2)
    image.save(package / 'minimap.jpg', quality=82, optimize=True, progressive=True)
    return image


def rim(far, image):
    """Heights and colours of the edge of the known country, clockwise from the north-west."""
    n, edge, colour = len(far) - 1, [], []
    for side in range(4):
        for k in range(HORIZON_STEPS):
            f = k / HORIZON_STEPS
            u, v = ((f, 0), (1, f), (1 - f, 1), (0, 1 - f))[side]
            edge.append(round(float(far[round(v * n), round(u * n)]), 2))
            pixel = image.getpixel((min(MAP_PX - 1, int(u * MAP_PX)), min(MAP_PX - 1, int(v * MAP_PX))))
            colour.append([round(float(c), 4) for c in linear(pixel)])
    return {'halfX': city_site.FAR_HALF_M, 'halfZ': city_site.FAR_HALF_M, 'steps': HORIZON_STEPS,
            'edge': edge, 'colour': colour}


def main():
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('--work', required=True, type=Path)
    parser.add_argument('--package', required=True, type=Path)
    args = parser.parse_args()
    half = city_site.FAR_HALF_M
    far = np.load(args.work / 'relief.npz')['far']
    cover = np.asarray(Image.open(WORLD_MAP / 'inputs/land-cover.png'))
    (args.package / 'land').mkdir(exist_ok=True)
    pictures(cover, args.package / 'land')
    image = minimap(cover, args.package)

    frame = {'x0': -half, 'z0': -half}
    path = args.package / 'drive.json'
    drive = json.loads(path.read_text(encoding='utf-8'))
    drive['regionTerrain'] = {**frame, 'cell': city_site.FAR_CELL_M, 'n': len(far) - 1, 'heights': far.round(2).tolist()}
    drive['map'] = {**frame, 'size': 2 * half, 'px': MAP_PX}
    path.write_text(json.dumps(drive, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')

    path = args.package / 'world.json'
    world = json.loads(path.read_text(encoding='utf-8'))
    world['horizon'] = rim(far, image)
    world['region'] = {'halfM': half, 'bounds': {'minX': -half, 'maxX': half, 'minZ': -half, 'maxZ': half},
                       'minimap': {'image': 'minimap.jpg', 'px': MAP_PX}}
    path.write_text(json.dumps(world, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(f'far land: {far.shape} heights {far.min():.1f}..{far.max():.1f} m, land cover {cover.shape}')


if __name__ == '__main__':
    main()
