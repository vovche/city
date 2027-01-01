"""Procedural roof and fence textures of the private sector (imported by build_data.py).

    python map/generator/house_textures.py --out DIR

Bakes into OKHTYRKA_WORK:
  roof-slate.png           corrugated asbestos slate: one sheet panel cut from the operator's
                           slate.jpeg reference (mild moss/lichen), repeated over roof planes
                           in metres so the ribs follow the slope;
  roof-metal-{red,brown,green,blue}.png
                           painted metal tile: vertical corrugations, two tile steps per repeat;
  fence-atlas.png          RGBA 512 x 1152, nine horizontal strips: painted boards (green, blue,
                           light wood, dark wood), profiled sheet (green, grey metal), chain-link
                           (alpha mask), brick and concrete. One material `fence_tex` maps every
                           fence and gate through the strip's v-range, so a near tile draws all
                           fences in one primitive.

Every texture is periodic in both axes: UV tiles in metres in build_data.py.
The textures are staging files for build_glb.py, never written into public/.
"""
import argparse
import math
from pathlib import Path

import numpy as np
from PIL import Image

from world_paths import shared

SLATE_REF = shared('refs/materials/slate.jpeg')
FENCE_STRIPS = 9                   # see FENCE_STRIP_ORDER below
STRIP_PX = 128
FENCE_H = FENCE_STRIPS * STRIP_PX   # 1152 px: 9 strips, 512 px wide
# order of the strips in fence-atlas.png (v from top): name, builder, colour multiplier
FENCE_STRIP_ORDER = (
    ('boards_green', 'boards', (0.22, 0.50, 0.40)),
    ('boards_blue', 'boards', (0.21, 0.39, 0.69)),
    ('boards_wood', 'boards', (0.79, 0.65, 0.46)),
    ('boards_wood_dark', 'boards', (0.48, 0.36, 0.26)),
    ('sheet_green', 'sheet', (0.19, 0.48, 0.34)),
    ('sheet_metal', 'sheet', (0.73, 0.75, 0.78)),
    ('mesh', 'mesh', (0.42, 0.62, 0.50)),
    ('brick', 'brick', (1.0, 1.0, 1.0)),
    ('concrete', 'concrete', (0.95, 0.93, 0.88)),
)
FENCE_TILE_M = 1.2                 # horizontal repeat of every fence strip, metres


def _noise(rng, h, w, scale, octaves=3):
    """Smooth periodic noise in 0..1 (sum of random sinusoids, exact wrap on the tile)."""
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / np.array([h, w], np.float32)[:, None, None]
    out = np.zeros((h, w), np.float32)
    amp = 1.0
    total = 0.0
    for _ in range(octaves):
        out += amp * np.sin(2 * math.pi * (scale * xx + rng.uniform(0, 1)) + rng.uniform(0, 2 * math.pi)) \
               * np.cos(2 * math.pi * (scale * yy + rng.uniform(0, 1)) + rng.uniform(0, 2 * math.pi))
        total += amp
        amp *= 0.5
        scale *= 2.0
    return 0.5 + 0.5 * out / total


def _procedural_slate(size, rng):
    """Fallback corrugated slate sheet when the operator's reference image is not on disk."""
    yy, xx = np.mgrid[0:size, 0:size].astype(np.float32) / size
    rib = 0.5 + 0.5 * np.cos(2 * math.pi * 4.2 * xx)
    course = 0.72 + 0.28 * np.clip(((yy * 1.0) % 1.0) / 0.08, 0.0, 1.0)
    shade = (0.35 + 0.42 * rib ** 0.8) * course
    grain = 0.90 + 0.20 * _noise(rng, size, size, 12.0, 3)
    lichen = np.clip((_noise(rng, size, size, 4.0, 2) - 0.55) * 3.0, 0.0, 1.0)
    base = np.array([0.52, 0.53, 0.51], np.float32) * (shade * grain)[..., None]
    base = base * (1.0 - 0.35 * lichen[..., None]) + np.array([0.62, 0.66, 0.56], np.float32) * (0.35 * lichen[..., None])
    return Image.fromarray(np.clip(base * 255.0, 0, 255).astype(np.uint8), 'RGB')


def slate_texture(size=512):
    """One 512 x 512 sheet of the operator's slate.jpeg, cleaned up and given mild moss."""
    rng0 = np.random.default_rng(4073)
    if SLATE_REF is None:
        return _procedural_slate(size, rng0)
    src = Image.open(SLATE_REF).convert('RGB')
    # The reference is a 4 x 4 grid of 512 px sheet panels; the panel at column 2, row 2 lies
    # clear of the crop's borders. Both of its edges are the sheet joints, so the crop tiles.
    crop = src.crop((1050, 1026, 1562, 1538))
    if crop.size != (size, size):
        crop = crop.resize((size, size), Image.LANCZOS)
    a = np.asarray(crop, np.float32) / 255.0
    rng = np.random.default_rng(4073)
    h, w = a.shape[:2]
    # Mild moss/lichen: greenish blotches in the valleys, kept subtle so the grey ribs read.
    blotch = _noise(rng, h, w, 2.0, 2) * _noise(rng, h, w, 5.0, 1)
    moss = np.clip((blotch - 0.22) * 1.5, 0.0, 1.0)
    lum = a.mean(axis=2, keepdims=True)
    moss_col = np.array([0.36, 0.41, 0.26], np.float32) * (0.75 + 0.5 * lum)
    a = a * (1.0 - 0.34 * moss[..., None]) + moss_col * (0.34 * moss[..., None])
    # Lift the darkest joints a little so roofs do not turn into black lines under classic-look.
    a = 0.06 + 0.94 * a
    return Image.fromarray(np.clip(a * 255.0, 0, 255).astype(np.uint8), 'RGB')


def metal_texture(rgb, size=256, seed=1):
    """Painted metal tile: vertical corrugation (5 ribs) with two horizontal tile steps."""
    h = w = size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32) / size
    rng = np.random.default_rng(seed)
    base = np.array(rgb, np.float32)
    ribs = 5.0
    rib = np.cos(2 * math.pi * ribs * xx)                     # -1 valley .. +1 crest
    # Each tile step is slightly proud at its lower edge, casting a dark line on the sheet below.
    row = yy * 2.0
    step = np.abs(((row + 0.08) % 1.0) - 0.5) * 2.0             # 0 at the step line, 1 mid-panel
    step_shade = 0.70 + 0.30 * np.clip(step / 0.18, 0.0, 1.0) * 0.55 + 0.30 * np.clip((step - 0.15) / 0.85, 0.0, 1.0)
    wave = 0.86 + 0.14 * rib
    grit = _noise(rng, h, w, 9.0, 2)
    streak = _noise(rng, h, w, 7.0, 1)
    val = step_shade * wave * (0.92 + 0.10 * grit) * (0.95 + 0.08 * streak)
    # A washed-out crest highlight like the painted corrugated sheet in the lane reference.
    crest = np.power(np.clip(rib, 0.0, 1.0), 3.0)
    out = base[None, None, :] * val[..., None] + np.array([0.10, 0.10, 0.10], np.float32) * (0.35 * crest[..., None] * val[..., None])
    return Image.fromarray(np.clip(out * 255.0, 0, 255).astype(np.uint8), 'RGB')


def _boards_strip(size=512, height=STRIP_PX):
    """Painted vertical boards, neutral light so build_glb tints them green / blue / brown."""
    rng = np.random.default_rng(11)
    boards = 10
    bw = size / boards
    img = np.zeros((height, size, 3), np.float32)
    for b in range(boards):
        x0, x1 = int(round(b * bw)), int(round((b + 1) * bw))
        tone = 0.88 + rng.uniform(-0.07, 0.07)
        col = np.full((height, x1 - x0, 3), tone, np.float32)
        # wood grain: vertical wavy dark lines
        xs = np.arange(x0, x1, dtype=np.float32) - x0
        yy = np.arange(height, dtype=np.float32)[:, None]
        grain = 0.95 + 0.035 * np.sin(xs[None, :] * 1.9 + b * 1.7) \
                + 0.025 * np.sin(yy * 0.35 + xs[None, :] * 0.4 + b)
        col *= grain[..., None]
        # dark gap on the right edge of each board
        gap = max(2, int(round(bw * 0.085)))
        col[:, -gap:] *= 0.32
        col[:, :2] *= 0.80
        img[:, x0:x1] = col
    # Weathered paint: a few horizontal scuffs / darker lower band near the ground.
    yy = np.linspace(0.0, 1.0, height, dtype=np.float32)[:, None]
    img *= (0.80 + 0.20 * np.clip(yy * 2.4, 0.0, 1.0))[..., None]
    blot = _noise(rng, height, size, 2.0, 2)
    img *= (0.93 + 0.10 * blot)[..., None]
    return img


def _sheet_strip(size=512, height=STRIP_PX):
    """Profiled metal sheeting, neutral light grey so build_glb tints it."""
    rng = np.random.default_rng(12)
    yy, xx = np.mgrid[0:height, 0:size].astype(np.float32)
    xx /= size
    ribs = 12.0
    rib = np.cos(2 * math.pi * ribs * xx)
    val = 0.78 + 0.22 * rib
    # A dark seam where two sheets meet once per repeat.
    seam = np.exp(-((xx * size - 3.0) ** 2) / 2.0)
    val *= 1.0 - 0.45 * seam
    blot = _noise(rng, height, size, 3.0, 2)
    val *= 0.92 + 0.12 * blot
    img = np.repeat(val[..., None], 3, axis=2).astype(np.float32)
    return img


def _mesh_strip(size=512, height=STRIP_PX):
    """Chain-link in RGBA: diamond wire lattice, transparent openings (alpha mask)."""
    yy, xx = np.mgrid[0:height, 0:size].astype(np.float32)
    # Coarse enough that mip levels keep > 50 % coverage: with a thin lattice the mesh
    # vanished entirely at street distance under the alpha cut-off, leaving bare posts.
    cells = 8.0                                # diamonds across one repeat
    u = xx / size * cells
    v = yy / height * (cells * height / size)
    a = np.abs(((u + v) % 1.0) - 0.5)
    b = np.abs(((u - v) % 1.0) - 0.5)
    wire = np.exp(-((0.5 - a) / 0.15) ** 2) + np.exp(-((0.5 - b) / 0.15) ** 2)
    wire = np.clip(wire, 0.0, 1.0)
    lum = 0.58 + 0.30 * wire
    img = np.repeat(lum[..., None], 3, axis=2).astype(np.float32)
    alpha = (wire > 0.35).astype(np.float32)
    return img, alpha


def _brick_strip(size=512, height=STRIP_PX):
    """Red brick fence panel: running bond, mortar joints, per-brick tone scatter."""
    rng = np.random.default_rng(13)
    img = np.zeros((height, size, 3), np.float32)
    brick = np.array([0.56, 0.25, 0.17], np.float32)
    mortar = np.array([0.72, 0.70, 0.64], np.float32)
    img[:] = mortar
    rows = 9
    cols = 4
    rh = height / rows
    cw = size / cols
    for r in range(rows):
        off = (0.5 if r % 2 else 0.0) * cw
        for c in range(-1, cols + 1):
            y0, y1 = int(round(r * rh)) + 1, int(round((r + 1) * rh)) - 1
            x0 = int(round(c * cw + off)) + 2
            x1 = int(round((c + 1) * cw + off)) - 2
            tone = 1.0 + rng.uniform(-0.16, 0.14)
            xa, xb = max(0, x0), min(size, x1)
            if xb <= xa or y1 <= y0:
                continue
            img[y0:y1, xa:xb] = brick * tone
    # wrap the brick pattern horizontally by rolling the half-brick shift at the seam: the
    # per-brick layout already repeats every 4 columns, so edges join cleanly.
    grit = _noise(rng, height, size, 10.0, 2)
    img *= (0.86 + 0.22 * grit)[..., None]
    return img


def _concrete_strip(size=512, height=STRIP_PX):
    """Concrete fence panels: pale slabs with vertical joints and a mottled cement surface."""
    rng = np.random.default_rng(14)
    yy, xx = np.mgrid[0:height, 0:size].astype(np.float32)
    xx /= size
    val = np.ones((height, size), np.float32) * 0.94
    # two panel joints per 1.6 m repeat, dark seams with a soft bevel highlight
    for joint in (0.0, 0.5):
        d = np.abs(((xx - joint + 0.5) % 1.0) - 0.5) * size
        val *= 0.62 + 0.38 * np.clip(d / 2.5, 0.0, 1.0)
    blot = _noise(rng, height, size, 3.0, 3)
    streak = _noise(rng, height, size, 5.0, 1)
    val *= 0.86 + 0.16 * blot + 0.06 * streak
    return np.repeat(val[..., None], 3, axis=2).astype(np.float32)


def fence_atlas(size=512):
    """RGBA atlas: nine 128 px strips in FENCE_STRIP_ORDER, colours baked in."""
    h = FENCE_H
    rgb = np.zeros((h, size, 3), np.float32)
    alpha = np.ones((h, size), np.float32)
    builders = {
        'boards': lambda: (_boards_strip(size), None),
        'sheet': lambda: (_sheet_strip(size), None),
        'mesh': _mesh_strip,
        'brick': lambda: (_brick_strip(size), None),
        'concrete': lambda: (_concrete_strip(size), None),
    }
    cache = {}
    for index, (name, kind, tint) in enumerate(FENCE_STRIP_ORDER):
        if kind not in cache:
            cache[kind] = builders[kind]()
        img, a = cache[kind]
        tint_arr = np.array(tint, np.float32)
        y0 = index * STRIP_PX
        rgb[y0:y0 + STRIP_PX] = img * tint_arr[None, None, :]
        if a is not None:
            alpha[y0:y0 + STRIP_PX] = a
    out = np.dstack([np.clip(rgb * 255.0, 0, 255), np.clip(alpha * 255.0, 0, 255)]).astype(np.uint8)
    return Image.fromarray(out, 'RGBA')


def write(out):
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    slate_texture().save(out / 'roof-slate.png', 'PNG', optimize=True)
    for index, (name, rgb) in enumerate((
            ('red', (0.42, 0.11, 0.07)), ('brown', (0.30, 0.16, 0.09)),
            ('green', (0.11, 0.24, 0.12)), ('blue', (0.10, 0.20, 0.38)))):
        metal_texture(rgb, seed=21 + index).save(out / f'roof-metal-{name}.png', 'PNG', optimize=True)
    fence_atlas().save(out / 'fence-atlas.png', 'PNG', optimize=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', required=True)
    args = parser.parse_args()
    write(args.out)
    print('house textures written to', args.out)


if __name__ == '__main__':
    main()
