"""Paints the far land: two square pictures of the country as the game sees it from the air.

    land-region.webp  +-15640 m    outside the town: Sentinel-2, graded to real reflectances
    land-town.webp    +-5120 m     inside the town: only the ground and roofs of the map itself
    land-kinds.webp   both kinds side by side (region | town): red = forest, green = water,
                      blue = built-up land

Run after raster-map.ts:
    python tools/horizon/compose-land.py <repo> <map package> <raster dir> <out dir>

No satellite picture goes into the inner square (map/AGENTS.md). Contains modified Copernicus
Sentinel data 2025, processed by ESA; (c) OpenStreetMap contributors, ODbL.
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image

from map_areas import CELLS, axes, crowns, mapped
from patterns import blur, fields, gardens, smooth, value_noise

Image.MAX_IMAGE_PIXELS = None
REGION_HALF = 15640.0
TOWN_HALF = 5120.0
INNER_HALF = 4600.0
# The colours of the town fade into the photographed country over this many metres.
SEAM_M = 560.0
NUMBERS = 8  # per cell of raster-map.ts: r g b, seen, water, forest, house, road

# Two surfaces of known reflectance fix the scale of the satellite picture, channel by channel: the
# mean of all mapped woods and that of pale dry fields. The offset is the light of the air itself.
WOOD_SEEN, WOOD_IS = np.array([34.3, 53.5, 36.3]), np.array([0.034, 0.057, 0.017])
# Kinds of the map that are neither lawn nor crop, and their mean reflectance.
ROUGH = {'wood', 'forest', 'scrub', 'wetland', 'grassland', 'meadow', 'heath'}
ROUGH_IS = np.array([0.045, 0.066, 0.021])
FIELD_SEEN, FIELD_IS = np.array([126.0, 111.0, 85.0]), np.array([0.275, 0.225, 0.110])
CROWN_IS = np.array([0.032, 0.055, 0.016])
LEAF_RATIO = np.array([0.93, 1.6, 0.47])
LAWN_IS = np.array([0.066, 0.094, 0.026])


def graded(seen):
    """Satellite brightness -> reflectance in high summer."""
    slope = (FIELD_IS - WOOD_IS) / (FIELD_SEEN - WOOD_SEEN)
    c = np.where(seen > WOOD_SEEN, WOOD_IS + (seen - WOOD_SEEN) * slope, WOOD_IS * (seen / WOOD_SEEN) ** 0.7)
    # Leaves send back some red too: the picture shows woods as emerald.
    c[..., 0] = np.maximum(c[..., 0], 0.56 * c[..., 1])
    c[..., 2] = np.minimum(c[..., 2], 0.42 * c[..., 1] + 0.12 * c[..., 0])
    # The picture is from the 9th of June: what is bare soil there carries crops in the game.
    bare = smooth(0.0, 0.22, c[..., 0] / np.maximum(c[..., 1], 1e-3) - 0.88)[..., None]
    light = c.mean(-1, keepdims=True)
    ripe = light * np.array([1.36, 1.13, 0.46])
    young = light * np.array([0.92, 1.12, 0.40])
    crop = young + (ripe - young) * smooth(0.075, 0.15, light)
    return np.clip(c + (crop - c) * bare * 0.75, 0.006, 0.6)


def compose(half, sentinel, raster, elements, trees):
    x, z = axes(half)
    beyond = np.maximum(np.abs(x), np.abs(z)) - INNER_HALF
    inside = beyond < 0
    side = sentinel.shape[0] if hasattr(sentinel, 'shape') else sentinel.size[0]
    cut = half / REGION_HALF * side / 2
    seen = sentinel.resize(
        (CELLS, CELLS), Image.BOX, box=(side / 2 - cut, side / 2 - cut, side / 2 + cut, side / 2 + cut)
    )
    seen = np.asarray(seen).astype(np.float32)
    # Not one pixel of the satellite picture stays in the town.
    seen[inside] = 0
    country = graded(seen)

    drawn, share = raster[..., :3], raster[..., 3]
    water, floor, house, road = (raster[..., k] for k in (4, 5, 6, 7))
    town = drawn + LAWN_IS * (1 - share)[..., None]
    # Yards: rows of gardens round the houses. Meadows: drier and greener stretches.
    near_house = np.clip(blur(house, round(45 / (2 * half / CELLS))) * 9, 0, 1)
    green = np.clip(1 - water - floor - house - road, 0, 1) * (town[..., 1] > town[..., 0] * 1.1)
    plot = (near_house * green * 0.75)[..., None]
    town = town * (1 - plot) + gardens(x, z) * plot
    # What the map names and the tiles leave as lawn: fields, rough pasture, wet meadows.
    tilled = mapped(elements, half, lambda t: t.get('landuse') == 'farmland')
    rough = mapped(elements, half, lambda t: t.get('natural') in ROUGH or t.get('landuse') in ROUGH)
    tilled = (tilled * green * (1 - near_house))[..., None]
    town = town * (1 - tilled) + fields(x, z) * tilled
    tufts = value_noise(x, z, 70, 14) * 0.5 + value_noise(x, z, 26, 15) * 0.5
    rough = (rough * green * (1 - near_house))[..., None] * smooth(0.25, 0.6, tufts)[..., None]
    town = town * (1 - rough) + ROUGH_IS * rough
    dry = (value_noise(x, z, 640, 1) * 0.55 + value_noise(x, z, 210, 2) * 0.45 - 0.5) * green * (1 - near_house)
    town = town * (1 + dry[..., None] * np.array([1.1, 0.55, 0.7]))

    # The rim of the town, carried outwards, is what the country fades from.
    edge = lambda c: np.clip(np.round((np.clip(c, -INNER_HALF + 30, INNER_HALF - 30) + half) / (2 * half) * CELLS - 0.5), 0, CELLS - 1).astype(int)
    open_land = inside & (green > 0.9)
    rim = np.stack([blur(np.where(open_land, town[..., k], LAWN_IS[k]), 6) for k in range(3)], -1)
    rim = rim[edge(z), edge(x)]
    # The border wanders between bays and tongues: a straight one shows from the air at once.
    wander = value_noise(x, z, 420, 5) * 0.6 + value_noise(x, z, 130, 6) * 0.3 + value_noise(x, z, 40, 8) * 0.1
    fade = smooth(0.3, 0.62, wander * 0.8 - 0.1 + beyond / SEAM_M)[..., None]
    outside = rim * (1 - fade) + country * fade
    outside = outside * (1 - share)[..., None] + drawn
    colour = np.where(inside[..., None], town, outside)

    # Woods: what the map calls wood and space sees as dark; outside also dark unmapped thickets.
    wood = mapped(elements, half, lambda t: t.get('natural') == 'wood' or t.get('landuse') == 'forest')
    field = mapped(elements, half, lambda t: t.get('landuse') == 'farmland')
    dark = 1 - smooth(52, 74, seen[..., 1] + 0.6 * np.maximum(seen[..., 0] - 40, 0))
    leafy = 1 - smooth(44, 56, seen[..., 2])
    thicket = dark * leafy * (1 - field) * 0.9
    forest = np.where(inside, np.clip(floor, 0, 1), np.maximum(wood * np.clip(dark + 0.25, 0, 1), thicket))
    crown = crowns(trees, half)
    # Inside the town trees stand on their mapped forest floor; the crowns are the picture.
    forest = np.where(inside, np.clip(floor * 0.35 + blur(crown, 1) * 1.6, 0, 1) * (blur(floor, 2) > 0.2), forest)
    forest *= 1 - np.clip(water + road + house, 0, 1)
    forest = np.where(inside, forest, forest * fade[..., 0])
    # Pines and shade look brown and grey from space; in the light of the game woods are leaf green.
    leaves = colour.mean(-1, keepdims=True) * LEAF_RATIO
    colour = colour + (leaves - colour) * (forest * np.where(inside, 0, 0.75))[..., None]
    cover = np.where(inside, np.clip(crown * 1.15 + forest * 0.95, 0, 1), crown * (1 - forest) * 0.8)[..., None]
    colour = colour * (1 - cover) + CROWN_IS * cover

    lakes = np.maximum(water, 0)
    built = np.clip(blur(house, 3) * 6, 0, 1) * (1 - np.clip(forest * 2, 0, 1))
    return colour, np.stack([forest, lakes, built], -1)


def to_srgb(a):
    a = np.clip(a, 0, 1)
    return np.where(a <= 0.0031308, 12.92 * a, 1.055 * a ** (1 / 2.4) - 0.055)


def picture(a):
    return Image.fromarray(np.round(np.clip(a, 0, 1) * 255).astype(np.uint8), 'RGB')


def main():
    repo, package, raster_dir, out = map(Path, sys.argv[1:5])
    sentinel = Image.open(repo / 'map/region-inputs/region-sentinel.jpg').convert('RGB')
    osm = json.loads((repo / 'map/region-inputs/osm-region.json').read_text(encoding='utf-8'))
    town = json.loads((repo / 'map/inputs/osm.json').read_text(encoding='utf-8'))
    osm['elements'] += [e for e in town['elements'] if e['type'] != 'node']
    trees = json.loads((package / 'trees.json').read_text(encoding='utf-8'))['trees']
    kinds = []
    for name, half in (('region', REGION_HALF), ('town', TOWN_HALF)):
        raster = np.fromfile(raster_dir / f'{name}.f32', np.float32).reshape(CELLS, CELLS, NUMBERS)
        colour, kind = compose(half, sentinel, raster, osm['elements'], trees)
        picture(to_srgb(colour)).save(out / f'land-{name}.webp', quality=80, method=6)
        kinds.append(kind)
    # Half as fine as the colours: their edges carry the detail.
    both = picture(np.concatenate(kinds, 1)).resize((CELLS, CELLS // 2), Image.BOX)
    both.save(out / 'land-kinds.webp', quality=70, method=6)
    for file in sorted(out.glob('land-*.webp')):
        print(file.name, file.stat().st_size)


main()
