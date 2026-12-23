"""Generate seamless street-level brick and concrete-panel textures.

The three 512 x 512 PNGs are deterministic (seed 20261201) and tile without
visible seams. Sizes follow the wall UV contract from WT-65:

  brick-red.png   512 x 512 px = 2.4 x 1.2 m  (red khrushchevka brick)
  brick-white.png 512 x 512 px = 2.4 x 1.2 m  (school / exception white brick)
  panel-gray.png  512 x 512 px = 3.0 x 3.0 m  (9-storey concrete panel)

Texel density of the brick maps is anisotropic on purpose: 512 px cover 2.4 m
horizontally but only 1.2 m vertically, so a 250 x 70 mm brick occupies about
52 x 30 px, exactly as seen on the wall. Panel tiles are square.

Brightness below is mean RGB channel value / 255. --check validates size,
brightness, contrast, wrap seams and determinism, then prints the sha256 of
each PNG.

Assets are staging/local files: generate them into OKHTYRKA_WORK or a temp
directory, never into public/.

Usage:
  python3 map/generator/build_brick_textures.py --out ~/.cache/okhtyrka
  python3 map/generator/build_brick_textures.py --out /tmp/opencode/brick-tex --check
  # Blocks photo tiles (build_block_photo_tiles.py): a tile present in
  # --photo-dir replaces the procedural map of the same name; the size, mean,
  # contrast and seam gates below still decide whether it may ship.
  python3 map/generator/build_brick_textures.py --out DIR --photo-dir PHOTO_TILES --check
"""
import argparse
import hashlib
import json
from pathlib import Path

import numpy as np
from PIL import Image

SIZE = 512
SEED = 20261201

# Brick lattice. Integer counts keep the pattern periodic; the joints are
# 4.5 px wide, the modules are 512/9 and 512/15 px.
BRICK_COLS = 9
BRICK_ROWS = 15
BRICK_JOINT = 7.0
# Move the tile border away from a joint so the wrap lands mid-brick.
BRICK_ROLL_X = 14
BRICK_ROLL_Y = 17

# Blocks-realism (work/blocks): measured from the Gemini reference sheets
# (wall medians in overcast light: red brick ~(140,110,90) incl. openings,
# panel ~(160,155,145), silicate ~(150,146,141) median / ~190 p75). The old
# bases were too saturated (brick) / too neutral-light (panel, white brick);
# these stay a step brighter than the shaded medians because sunlit walls in
# the client render lighter than the overcast references.
BRICK_RED = ((176, 98, 68), (188, 180, 168))
BRICK_WHITE = ((216, 212, 200), (158, 154, 146))

PANEL_JOINT = 4
PANEL_JOINT_X = 180
PANEL_JOINT_Y = 160
PANEL_BASE = (184, 180, 169)   # warm beige-grey, as in the reference panels
PANEL_JOINT_RGB = (118, 119, 116)
PANEL_AGING = 0.945            # weathered concrete reads darker than fresh #b8b4a9

MEAN_TOLERANCE = 0.02
MIN_CONTRAST = 6.0
MAX_CONTRAST = 45.0
MAX_SEAM_RATIO = 1.15

SPECS = (
    {
        'name': 'brick-red.png',
        'kind': 'brick',
        'tile': [2.4, 1.2],
        'mean': 0.50,
        'colors': BRICK_RED,
        'warmth': 0.02,
        'seed': SEED,
    },
    {
        'name': 'brick-white.png',
        'kind': 'brick',
        'tile': [2.4, 1.2],
        'mean': 0.74,
        'colors': BRICK_WHITE,
        'warmth': 0.005,
        'seed': SEED + 1,
    },
    {
        'name': 'panel-gray.png',
        'kind': 'panel',
        'tile': [3.0, 3.0],
        'mean': 0.65,
        'seed': SEED + 2,
    },
)


def periodic_field(rng, size, sigma_x, sigma_y=None):
    """Gaussian low-pass white noise on a torus (zero mean, unit std).

    Filtering in the Fourier domain keeps the field exactly periodic, so it can
    be used for blotches and streaks without seams.
    """
    sigma_y = sigma_x if sigma_y is None else sigma_y
    white = rng.standard_normal((size, size))
    spectrum = np.fft.fft2(white)
    freq = np.fft.fftfreq(size)
    fy = freq[:, None]
    fx = freq[None, :]
    filt = np.exp(-2.0 * np.pi ** 2 * ((sigma_x * fx) ** 2 + (sigma_y * fy) ** 2))
    field = np.real(np.fft.ifft2(spectrum * filt))
    field -= field.mean()
    std = field.std()
    return field / std if std > 0 else field


def torus_distance(values, start, width, size):
    """Distance in px from each coordinate to the nearest band [start, start+width)."""
    delta = np.mod(values - start, size)
    outside = np.minimum(delta - width, size - delta)
    return np.where(delta < width, 0.0, np.maximum(outside, 0.0))


def build_brick(seed, colors, warmth):
    brick_rgb, mortar_rgb = (np.asarray(color, dtype=np.float64) for color in colors)
    rng = np.random.default_rng(seed)

    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float64)
    module_w = SIZE / BRICK_COLS
    module_h = SIZE / BRICK_ROWS

    row = np.floor(yy / module_h).astype(np.int32)
    local_y = yy - row * module_h
    shift = (row % 2) * (module_w * 0.5)
    xs = np.mod(xx + shift, SIZE)
    col = np.floor(xs / module_w).astype(np.int32)
    local_x = xs - col * module_w
    joint = (local_y < BRICK_JOINT) | (local_x < BRICK_JOINT)

    # Slight tone and warmth variation per brick, wrapped so both axes tile.
    # Blocks-realism: wider spread plus a few burnt-dark bricks, as the
    # reference walls mix pale and darkened units instead of one flat tone.
    tone = 1.0 + rng.normal(0.0, 0.12, (BRICK_ROWS, BRICK_COLS))
    tone = np.where(rng.random((BRICK_ROWS, BRICK_COLS)) < 0.04, tone * 0.72, tone)
    warm = rng.normal(0.0, warmth, (BRICK_ROWS, BRICK_COLS))
    tone_map = tone[row % BRICK_ROWS, col % BRICK_COLS]
    warm_map = warm[row % BRICK_ROWS, col % BRICK_COLS]

    brick = brick_rgb[None, None, :] * tone_map[..., None]
    brick[..., 0] *= 1.0 + 0.6 * warm_map
    brick[..., 1] *= 1.0 - 0.4 * warm_map
    brick[..., 2] *= 1.0 - 0.5 * warm_map
    mortar = np.broadcast_to(mortar_rgb, (SIZE, SIZE, 3)).copy()

    image = np.where(joint[..., None], mortar, brick)

    # Recessed brick faces shade slightly darker next to the mortar.
    edge = np.minimum(local_y - BRICK_JOINT, local_x - BRICK_JOINT)
    shade = 0.93 + 0.07 * np.clip(edge / 1.5, 0.0, 1.0)
    image[~joint] *= np.repeat(shade[~joint, None], 3, axis=1)

    # Weathering: fine mottling, a few dark damp spots and film grain.
    blotches = 0.6 * periodic_field(rng, SIZE, 9.0) + 0.4 * periodic_field(rng, SIZE, 34.0)
    spots = np.clip(-periodic_field(rng, SIZE, 11.0) - 1.35, 0.0, 1.6)
    grain = rng.standard_normal((SIZE, SIZE))

    modulation = 1.0 + 0.050 * blotches - 0.07 * spots + 0.018 * grain
    image *= modulation[..., None]

    image = np.roll(image, (BRICK_ROLL_Y, BRICK_ROLL_X), axis=(0, 1))
    return np.clip(image, 0, 255).astype(np.uint8)


def build_panel(seed):
    base = np.asarray(PANEL_BASE, dtype=np.float64)
    joint_rgb = np.asarray(PANEL_JOINT_RGB, dtype=np.float64)
    rng = np.random.default_rng(seed)

    yy, xx = np.mgrid[0:SIZE, 0:SIZE].astype(np.float64)
    image = np.broadcast_to(base, (SIZE, SIZE, 3)).copy()

    # Concrete mottle, then rain washes that drip down from the horizontal joint.
    # Blocks-realism: stronger mottle/patches so a 3 m tile does not read as
    # one flat slab at street distance (reference panels are heavily washed).
    mottle = 0.5 * periodic_field(rng, SIZE, 36.0) + 0.5 * periodic_field(rng, SIZE, 14.0)
    image *= (1.0 + 0.045 * mottle)[..., None]

    below = np.mod(yy - (PANEL_JOINT_Y + PANEL_JOINT), SIZE)
    wash = np.exp(-below / 150.0)
    fine_drips = np.maximum(periodic_field(rng, SIZE, 2.5, 44.0) - 0.45, 0.0) * wash
    broad_drips = np.maximum(periodic_field(rng, SIZE, 14.0, 90.0) - 0.20, 0.0) * wash
    image *= (1.0 - 0.045 * fine_drips - 0.040 * broad_drips)[..., None]
    image *= (1.0 - 0.050 * np.exp(-below / 10.0))[..., None]

    patches = periodic_field(rng, SIZE, 18.0)
    patches = np.clip(-patches - 1.05, 0.0, 1.8)
    image *= (1.0 - 0.10 * patches)[..., None]

    # Aggregate speckles and fine grain.
    speckles = rng.standard_normal((SIZE, SIZE))
    image *= (1.0 - 0.10 * (speckles < -2.6))[..., None]
    grain = rng.standard_normal((SIZE, SIZE))
    image *= (1.0 + 0.016 * grain)[..., None]

    # Grime gathers along the panel joints; the joints themselves are dark,
    # slightly cool concrete gaps.
    dx = torus_distance(xx, PANEL_JOINT_X, PANEL_JOINT, SIZE)
    dy = torus_distance(yy, PANEL_JOINT_Y, PANEL_JOINT, SIZE)
    distance = np.minimum(dx, dy)
    grime = np.exp(-distance / 7.0)
    image *= (1.0 - 0.14 * grime)[..., None]

    joints = (dx == 0.0) | (dy == 0.0)
    joint_layer = joint_rgb[None, None, :] * (1.0 + 0.05 * grain[..., None])
    image = np.where(joints[..., None], joint_layer, image)

    # Cool cast: blue survives weathering slightly better than red.
    image *= np.array([0.994, 1.002, 1.008])[None, None, :] * PANEL_AGING
    return np.clip(image, 0, 255).astype(np.uint8)


def build(spec):
    if spec['kind'] == 'brick':
        return build_brick(spec['seed'], spec['colors'], spec['warmth'])
    return build_panel(spec['seed'])


def brightness(array):
    return float(array.astype(np.float64).mean() / 255.0)


def seam_ratio(gray, axis):
    """Boundary difference divided by the mean interior neighbour difference."""
    rolled = np.roll(gray, 1, axis=axis)
    diff = np.abs(gray - rolled)
    seam = float(np.take(diff, 0, axis=axis).mean())
    interior = float(np.delete(diff, 0, axis=axis).mean())
    if interior <= 1e-6:
        return float('inf'), seam, interior
    return seam / interior, seam, interior


def evaluate(array, spec, file_bytes):
    errors = []
    height, width = array.shape[:2]
    if (width, height) != (SIZE, SIZE):
        errors.append(f"size {width}x{height}, expected {SIZE}x{SIZE}")

    mean = brightness(array)
    if abs(mean - spec['mean']) > MEAN_TOLERANCE:
        errors.append(f"mean {mean:.3f} outside {spec['mean']:.2f}±{MEAN_TOLERANCE}")

    gray = array.astype(np.float64).mean(axis=2)
    contrast = float(gray.std())
    if not MIN_CONTRAST <= contrast <= MAX_CONTRAST:
        errors.append(f"contrast {contrast:.1f} outside {MIN_CONTRAST}-{MAX_CONTRAST}")

    ratio_x, seam_x, interior_x = seam_ratio(gray, axis=1)
    ratio_y, seam_y, interior_y = seam_ratio(gray, axis=0)
    worst = max(ratio_x, ratio_y)
    if worst > MAX_SEAM_RATIO:
        errors.append(f"seam ratio {worst:.2f} above {MAX_SEAM_RATIO}")

    percentiles = np.percentile(gray, [5, 95]).tolist()
    return {
        'name': spec['name'],
        'size': [width, height],
        'tile_m': spec['tile'],
        'mean': round(mean, 4),
        'target_mean': spec['mean'],
        'contrast_std': round(contrast, 2),
        'p5_p95': [round(value, 1) for value in percentiles],
        'seam': {
            'x_ratio': round(ratio_x, 3),
            'y_ratio': round(ratio_y, 3),
            'x_edge': round(seam_x, 2),
            'y_edge': round(seam_y, 2),
            'x_interior': round(interior_x, 2),
            'y_interior': round(interior_y, 2),
        },
        'sha256': hashlib.sha256(file_bytes).hexdigest(),
        'bytes': len(file_bytes),
        'errors': errors,
    }


def main():
    parser = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', default='~/.cache/okhtyrka',
                        help='output directory (created if missing)')
    parser.add_argument('--check', action='store_true',
                        help='verify size, brightness, contrast and seams; exit non-zero on failure')
    parser.add_argument('--photo-dir', help='directory with photo tiles (same PNG names) '
                        'from build_block_photo_tiles.py; a present tile replaces the procedural map')
    args = parser.parse_args()

    out = Path(args.out).expanduser()
    out.mkdir(parents=True, exist_ok=True)
    photo_dir = Path(args.photo_dir).expanduser() if args.photo_dir else None

    report = {'out': str(out), 'seed': SEED, 'textures': [], 'errors': [],
              # build_data.py's panel-tile gate reads this report: the photo panel tile
              # represents 6 x 6 m, the procedural one 3 x 3 m (single source of truth).
              # Promoted to [6.0, 6.0] below only when the photo set is complete.
              'panel_tile_m': [3.0, 3.0],
              'photo_tiles_dir': str(photo_dir) if photo_dir else None}
    photo_incomplete = False
    for spec in SPECS:
        photo = photo_dir / spec['name'] if photo_dir else None
        if photo is not None and photo.exists():
            with Image.open(photo) as image:
                array = np.asarray(image.convert('RGB'))
            again = array
            source = f'photo:{photo}'
        else:
            if photo is not None:
                # A partial --photo-dir must not silently mix procedural tiles in:
                # the set is either all photo (6 m panel) or the run fails.
                photo_incomplete = True
                report['errors'].append(
                    f"{spec['name']}: photo tile missing in {photo_dir} "
                    '(procedural fallback is disabled for --photo-dir)')
            array = build(spec)
            again = build(spec)
            source = 'procedural'
        deterministic = bool(np.array_equal(array, again))
        if not deterministic:
            report['errors'].append(f"{spec['name']}: generation is not deterministic")

        path = out / spec['name']
        Image.fromarray(array).save(path, format='PNG', optimize=True)
        data = path.read_bytes()

        with Image.open(path) as image:
            loaded = np.asarray(image.convert('RGB'))
        metrics = evaluate(loaded, spec, data)
        if source.startswith('photo:') and spec['name'] == 'panel-gray.png':
            metrics['tile_m'] = [6.0, 6.0]  # mirrored photo tile: joints every 3 m
        metrics['deterministic'] = deterministic
        metrics['source'] = source
        report['textures'].append(metrics)
        report['errors'].extend(f"{spec['name']}: {message}" for message in metrics['errors'])

    if photo_dir and not photo_incomplete:
        report['panel_tile_m'] = [6.0, 6.0]
    report['passed'] = not report['errors']
    # Staged next to the textures: build_data.py gates PANEL_TILE on this file.
    (out / 'brick-textures-report.json').write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding='utf-8')
    print(json.dumps(report, indent=2, ensure_ascii=False))

    if report['errors'] and (args.check or photo_incomplete):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
