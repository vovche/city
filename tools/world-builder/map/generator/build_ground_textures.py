"""Seamless street-level ground tiles for the Okhtyrka generator.

Writes four tiles into the work dir, all normalised to the same mean brightness
as ground-detail.png (0.86) so `build_glb.detail_material` keeps the base colours:
  ground-asphalt.png  512 px  worn asphalt from the reference photo, 4 m tile
  ground-paving.png   512 px  concrete slabs with mossy joints, 2.4 m tile
  ground-dirt.png     256 px  packed dirt shoulder, 2.4 m tile
  ground-marking.png  256 px  worn road paint with chips, 4 m tile

Usage: python build_ground_textures.py --out DIR [--photo FILE] [--check]
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
from world_paths import shared

DEFAULT_PHOTO = shared('refs/ground/asphalt.jpg')
MEAN = 0.86 * 255.0
TILE = 512


def smoothstep(edge0, edge1, x):
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def value_noise(size, cells, rng):
    """Tileable bilinear value noise in [0, 1] with `cells` lattice cells per axis."""
    grid = rng.random((cells, cells))
    axis = (np.arange(size) + 0.5) / size * cells
    i0 = np.floor(axis).astype(int) % cells
    i1 = (i0 + 1) % cells
    f = axis - np.floor(axis)
    f = f * f * (3.0 - 2.0 * f)
    top = grid[i0[:, None], i0[None, :]] * (1 - f[None, :]) + grid[i0[:, None], i1[None, :]] * f[None, :]
    bot = grid[i1[:, None], i0[None, :]] * (1 - f[None, :]) + grid[i1[:, None], i1[None, :]] * f[None, :]
    return top * (1 - f[:, None]) + bot * f[:, None]


def fractal(size, base_cells, octaves, rng, gain=0.5):
    total = np.zeros((size, size))
    amp, norm = 1.0, 0.0
    cells = base_cells
    for _ in range(octaves):
        total += amp * value_noise(size, cells, rng)
        norm += amp
        amp *= gain
        cells *= 2
    return total / norm


def normalise(luma, lo=0.55, hi=1.0):
    """Centre the tile on MEAN with the requested contrast window."""
    luma = luma - luma.mean()
    span = max(abs(luma.min()), abs(luma.max()), 1e-6)
    scaled = MEAN + luma / span * (MEAN * (1.0 - lo))
    return np.clip(scaled, 0, 255)


def make_tileable(rgb, band=0.18):
    """Blend the wrapped copy over a narrow border band so opposite edges meet."""
    h, w = rgb.shape[:2]
    bw, bh = int(w * band), int(h * band)
    rolled = np.roll(rgb, (h // 2, w // 2), axis=(0, 1))
    x = np.arange(w)[None, :]
    y = np.arange(h)[:, None]
    wx = np.minimum(smoothstep(0, bw, x), smoothstep(0, bw, w - 1 - x))
    wy = np.minimum(smoothstep(0, bh, y), smoothstep(0, bh, h - 1 - y))
    weight = (wx * wy)[..., None]
    return rgb * weight + rolled * (1.0 - weight)


def asphalt_tile(photo_path):
    """Reference asphalt grain, resynthesised with periodic FFT phases.

    The photo crop itself is not periodic: cross-fading its borders left a darker blend band on
    every tile edge that showed as a grid once roads tiled it. Randomising the phase of the
    photo's amplitude spectrum keeps its gravel frequency content while making the tile exactly
    periodic on all four edges (FFT synthesis is circular), so dihedral tiling has no seams.
    """
    src = np.asarray(Image.open(photo_path).convert('RGB'), np.float64)
    side = min(src.shape[0], src.shape[1], 1024)
    y0, x0 = (src.shape[0] - side) // 2, (src.shape[1] - side) // 2
    crop = Image.fromarray(np.clip(src[y0:y0 + side, x0:x0 + side], 0, 255).astype(np.uint8))
    crop = np.asarray(crop.resize((TILE, TILE), Image.LANCZOS), np.float64)
    luma = crop @ np.array([0.299, 0.587, 0.114])
    luma = luma - luma.mean()
    rng = np.random.RandomState(1612)
    amp = np.abs(np.fft.rfft2(luma))
    phase = np.exp(2j * np.pi * rng.random(amp.shape))
    synth = np.fft.irfft2(amp * phase, s=(TILE, TILE))
    synth = synth / max(synth.std(), 1e-6)
    grain = MEAN + synth * (MEAN * 0.24)
    # Keep a little of the photo's own warm/cool chroma as a zero-mean tint around the luminance.
    chroma = crop - crop.mean(axis=2, keepdims=True)
    out = np.stack([grain + chroma[..., c] * 0.40 for c in range(3)], axis=2)
    return np.clip(out, 0, 255).astype(np.uint8)


def paving_tile(rng):
    """2.4 m square = 4 x 4 slabs (0.6 m each) with dark joints, moss and wear."""
    slabs = 4
    step = TILE // slabs
    fine = fractal(TILE, 16, 4, rng, 0.55)
    blotch = fractal(TILE, 3, 3, rng, 0.5)
    luma = 0.86 + 0.16 * (blotch - 0.5) + 0.06 * (fine - 0.5)
    # per-slab tone and slight tilt
    yy, xx = np.mgrid[0:TILE, 0:TILE]
    # Shift the slab grid by half a slab so the tile border crosses slab faces, not joints:
    # the periodic tile then continues a joint straight across the wrap without doubling it.
    xo = (xx + step // 2) % TILE
    yo = (yy + step // 2) % TILE
    sx, sy = xo // step, yo // step
    slab_tone = (rng.random((slabs, slabs)) - 0.5) * 0.11
    luma += slab_tone[sy, sx]
    luma += ((xo % step) / step - 0.5) * (rng.random((slabs, slabs))[sy, sx] - 0.5) * 0.045
    # joints: 5 px dark seam + irregular mortar edge
    joint_w = 3
    edge = np.minimum(np.minimum(xo % step, step - 1 - (xo % step)),
                      np.minimum(yo % step, step - 1 - (yo % step)))
    wobble = (fractal(TILE, 24, 2, rng) - 0.5) * 1.6
    joint = 1.0 - smoothstep(joint_w - 0.8, joint_w + 1.0, edge + wobble)
    luma = luma * (1 - 0.62 * joint) + 0.20 * joint * rng.random((TILE, TILE))
    # moss / grass in seams: clustered along joints, stronger on some edges
    moss_field = fractal(TILE, 5, 4, rng, 0.55)
    moss_band = 1.0 - smoothstep(joint_w + 0.6, joint_w + 3.4, edge + wobble * 2.0)
    moss = smoothstep(0.54, 0.70, moss_field) * moss_band
    moss = np.clip(moss * 1.1, 0.0, 1.0)
    # chips / worn slab corners
    chip = smoothstep(0.68, 0.82, fractal(TILE, 9, 3, rng)) * (1.0 - smoothstep(0, 34, edge)) * 0.4
    luma = luma * (1 - chip) + 0.42 * chip
    luma255 = normalise(luma * 255.0, lo=0.50)
    out = np.stack([luma255] * 3, axis=2)
    # moss colour: green-grey, slightly darker in value terms
    moss_rgb = np.array([0.46, 0.58, 0.36]) * 255.0
    out = out * (1 - moss[..., None] * 0.62) + moss_rgb * (moss[..., None] * 0.62)
    # a hint of warm concrete in the slab face
    out[..., 0] *= 1.025
    out[..., 2] *= 0.965
    return np.clip(out, 0, 255).astype(np.uint8)


def dirt_tile(rng):
    size = 256
    big = fractal(size, 3, 4, rng, 0.55)
    grit = fractal(size, 24, 3, rng, 0.6)
    luma = 0.86 + 0.34 * (big - 0.5) + 0.16 * (grit - 0.5)
    # pebbles: sparse bright and dark flecks
    fleck = rng.random((size, size))
    luma = np.where(fleck > 0.985, luma + 0.18, luma)
    luma = np.where(fleck < 0.012, luma - 0.16, luma)
    val = normalise(luma * 255.0, lo=0.55)
    out = np.stack([val * 1.03, val * 0.99, val * 0.92], axis=2)
    return np.clip(out, 0, 255).astype(np.uint8)


def marking_tile(rng):
    size = 256
    wear = fractal(size, 2, 4, rng, 0.55)
    chips = fractal(size, 12, 3, rng, 0.6)
    cracks = np.abs(fractal(size, 5, 3, rng, 0.55) - 0.5)
    luma = 0.86 + 0.22 * (wear - 0.5) + 0.05 * (chips - 0.5)
    luma = np.where(chips > 0.66, 0.38 + 0.25 * wear, luma)   # chipped paint holes
    luma = np.where(cracks < 0.022, luma * 0.62, luma)
    val = normalise(luma * 255.0, lo=0.42)
    return np.clip(np.stack([val, val, val * 0.97], axis=2), 0, 255).astype(np.uint8)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', required=True)
    ap.add_argument('--photo', default=str(DEFAULT_PHOTO))
    ap.add_argument('--check', action='store_true')
    args = ap.parse_args()
    out = Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    rng = np.random.RandomState(20261216)
    tiles = {
        'ground-asphalt.png': asphalt_tile(Path(args.photo)),
        'ground-paving.png': paving_tile(rng),
        'ground-dirt.png': dirt_tile(rng),
        'ground-marking.png': marking_tile(rng),
    }
    for name, arr in tiles.items():
        path = out / name
        Image.fromarray(arr).save(path, optimize=True)
        if args.check:
            f = arr.astype(float)
            seam_x = float(np.abs(f[:, 0] - f[:, -1]).mean())
            seam_y = float(np.abs(f[0, :] - f[-1, :]).mean())
            inner_x = float(np.abs(f[:, 1:] - f[:, :-1]).mean())
            inner_y = float(np.abs(f[1:, :] - f[:-1, :]).mean())
            if seam_x > inner_x * 1.35 + 2 or seam_y > inner_y * 1.35 + 2:
                raise SystemExit(f'{name}: seam break ({seam_x:.1f}/{inner_x:.1f}, {seam_y:.1f}/{inner_y:.1f})')
        print(f'{name}: {path.stat().st_size} B, mean {arr.mean():.1f}')


if __name__ == '__main__':
    main()
