"""Generate the facade atlas of generated private houses (WT-134), using supplied generated material sheets.

    python map/generator/build_house_facades.py --out $OKHTYRKA_WORK [--check]

One image, `house-facades.png`, with a row per house type of `build_data.py` PRIVATE_TYPES and
three walls per row, drawn in metres after the operator's references
(map/refs/private-house): concrete plinth, brick courses, corner pilasters, cornice
band, windows with surrounds, the door and the yellow gas pipe. `build_data.py` maps the walls of
the 10 x 8 m generated houses onto it, so this detail costs no triangle (the decoration drawn as
quads did not fit the `low` tile budget). The photograph shows one yard and one lane; the types
and their colours are a reading of those, not a survey of the city.

Walls, left to right in a row: street wall 10 x 3.85 m, yard wall 10 x 3.85 m, end wall 8 x 3.85 m.
The wall runs from 0.3 m below the terrain (base_h) to the eave, so the plinth is part of it.

Assets are staging/local files: generate into OKHTYRKA_WORK, never into public/.
`--check` exits non-zero when the image next to --out is not what this script draws now.
"""
import argparse
import hashlib
import math
import sys
import subprocess
import tempfile
from pathlib import Path

import numpy as np
from PIL import Image

import facade_relief as fr

PX_M = 32                 # texels per metre: the atlas is carried by every near tile that has such a house
GUTTER = 4                # px between walls (and round the atlas), filled by dilating the wall edges (D12)
ATLAS_W, ATLAS_H = 1024, 512   # power of two, so every mip level is whole; build_data.py maps UVs on these
WALL_H_M = 3.85           # 0.3 below ground + 0.55 plinth + 3.0 wall (build_data.py HOUSE_*)
WALLS_M = (10.0, 10.0, 8.0)
DOOR_BOTTOM_M = 0.85  # includes the buried 0.30 m skirt
DOOR_FRAME_H_M = 2.14
OPENING_HEAD_M = DOOR_BOTTOM_M + DOOR_FRAME_H_M

SILICATE = (213, 207, 194)     # #D5CFC2
TERRACOTTA = (166, 94, 70)     # #A65E46
CONCRETE = (150, 146, 134)
BLUE = (63, 111, 181)
WHITE = (236, 236, 232)
GLASS = (112, 133, 148)
WOOD = (96, 64, 38)
GLASS_HIGHLIGHT = tuple(max(0, min(255, int(round(c * 1.28)))) for c in GLASS)
GAS = (232, 196, 40)
DARK = (52, 40, 32)

# material, base colour, trim, shutter, gas pipe
TYPES = (
    ('silicate-trim', SILICATE, TERRACOTTA, None, True),
    ('red-brick', TERRACOTTA, None, None, True),
    ('white-blue', SILICATE, BLUE, BLUE, False),
    ('modern-2000s', SILICATE, TERRACOTTA, None, True),
)


def hexc(rgb):
    return '#%02x%02x%02x' % rgb


def shade(rgb, k):
    return tuple(max(0, min(255, int(round(c * k)))) for c in rgb)


def rect_m(draw, ox, oy, x, y, w, h, fill, relief=None):
    """Rectangle given in wall metres, y up from the wall foot; `relief` is its height layer value."""
    x0, y0 = ox + math.floor(x * PX_M), oy + math.floor((WALL_H_M - y - h) * PX_M)
    x1, y1 = ox + math.ceil((x + w) * PX_M) - 1, oy + math.ceil((WALL_H_M - y) * PX_M) - 1
    draw.rectangle([x0, y0, max(x1, x0), max(y1, y0)], fill=fill, h=relief)


# Curtains drawn inside the glass are opaque fabric: they are NOT glass-coloured and their
# height layer is above GLASS_HEIGHT_MAX, so the client interior-mapping shader keeps them as
# painted cloth in front of the lit room (and opening_iou still matches the glass texels).
CURTAIN_COLOURS = (
    (228, 218, 192),   # cream
    (208, 188, 152),   # beige
    (198, 168, 158),   # dusty rose
    (170, 186, 204),   # pale blue
    (188, 202, 182),   # sage
)


def _hash01(*values):
    r = math.sin(sum(v * k for v, k in zip(values, (12.9898, 78.233, 37.719, 4.581)))) * 43758.5453
    return r - math.floor(r)


def window(draw, ox, oy, x, w, h, trim, shutter=None):
    """Window centred `w` wide at x; surround 0.12 m, frame 0.06 m. Glass is the only opening layer."""
    y = OPENING_HEAD_M - h
    if trim:
        rect_m(draw, ox, oy, x - 0.12, y - 0.10, w + 0.24, h + 0.22, hexc(trim), fr.H_TRIM)
        rect_m(draw, ox, oy, x - 0.16, y - 0.13, w + 0.32, 0.07, hexc(shade(trim, 1.15)), fr.H_SILL)   # sill
    if shutter:
        for side in (-1, 1):
            sx = x - 0.44 if side < 0 else x + w + 0.04
            rect_m(draw, ox, oy, sx, y, 0.4, h, hexc(shutter), fr.H_PROUD)
            for k in range(1, 5):
                rect_m(draw, ox, oy, sx, y + k * h / 5 - 0.012, 0.4, 0.024, hexc(shade(shutter, 0.72)), fr.H_JOINT)
    frame = shade(WHITE, 0.94)
    rect_m(draw, ox, oy, x, y, w, h, hexc(WHITE), fr.H_FRAME)
    gx, gy, gw, gh = x + 0.06, y + 0.06, w - 0.12, h - 0.12
    rect_m(draw, ox, oy, gx, gy, gw, gh, hexc(GLASS), fr.H_GLASS)
    # The pale reflection band stays in the glass colour pair, so the colour key still finds it.
    rect_m(draw, ox, oy, gx + gw * 0.12, gy + gh * 0.45, gw * 0.76, gh * 0.14, hexc(GLASS_HIGHLIGHT), fr.H_GLASS)
    # Curtains: two panels gathered at the sides, a few vertical folds each, colour and width by
    # a hash of the window position so neighbours differ.
    r1 = _hash01(x, y, w * 3.1, 0.0)
    r2 = _hash01(x, y, w * 2.3, 1.7)
    r3 = _hash01(y, x, h * 1.9, 3.1)
    col = CURTAIN_COLOURS[int(r3 * len(CURTAIN_COLOURS)) % len(CURTAIN_COLOURS)]
    left_frac = 0.15 + 0.17 * r1
    right_frac = 0.15 + 0.17 * r2
    if left_frac + right_frac > 0.78:
        right_frac = 0.78 - left_frac
    for side, frac in ((0, left_frac), (1, right_frac)):
        cw = gw * frac
        cx0 = gx if side == 0 else gx + gw - cw
        folds = 4
        fw = cw / folds
        rect_m(draw, ox, oy, cx0, gy, cw, gh, hexc(col), fr.H_FRAME)
        for k in range(folds):
            if k % 2 == 1:
                rect_m(draw, ox, oy, cx0 + k * fw, gy, fw, gh, hexc(shade(col, 0.86)), fr.H_FRAME)
            elif k + 1 < folds:
                rect_m(draw, ox, oy, cx0 + (k + 1) * fw - 0.012, gy, 0.024, gh, hexc(shade(col, 0.78)), fr.H_FRAME)
        # a darker hem at the top and bottom of the curtain
        rect_m(draw, ox, oy, cx0, gy + gh - 0.05, cw, 0.05, hexc(shade(col, 0.74)), fr.H_FRAME)
        rect_m(draw, ox, oy, cx0, gy, cw, 0.035, hexc(shade(col, 0.82)), fr.H_FRAME)
    # Sash: an inner white border and the two bars (a cross) stand in front of the curtains.
    sash = shade(frame, 0.96)
    rect_m(draw, ox, oy, gx, gy, gw, 0.028, hexc(sash), fr.H_FRAME)
    rect_m(draw, ox, oy, gx, gy + gh - 0.028, gw, 0.028, hexc(sash), fr.H_FRAME)
    rect_m(draw, ox, oy, gx, gy, 0.028, gh, hexc(sash), fr.H_FRAME)
    rect_m(draw, ox, oy, gx + gw - 0.028, gy, 0.028, gh, hexc(sash), fr.H_FRAME)
    rect_m(draw, ox, oy, x + w / 2 - 0.032, y, 0.064, h, hexc(frame), fr.H_FRAME)                # mullion
    rect_m(draw, ox, oy, x, y + h * 0.62, w, 0.05, hexc(frame), fr.H_FRAME)                     # transom
    # A small latch / handle shadow on the mullion.
    rect_m(draw, ox, oy, x + w / 2 - 0.045, y + h * 0.50, 0.03, 0.09, hexc(shade(frame, 0.65)), fr.H_FRAME)


def draw_wall(spec, materials, wall_index):
    """(RGB image, float height layer) of one wall: `spec` is a TYPES row, `wall_index` 0 street, 1 yard, 2 end."""
    name, wall, trim, shutter, gas = spec
    length = WALLS_M[wall_index]
    w_px, h_px = int(length * PX_M), int(WALL_H_M * PX_M)
    img = Image.open(materials / f'{name}-{w_px}.png').convert('RGB')
    if img.size != (w_px, h_px):
        raise ValueError('material bake and house atlas dimensions disagree')
    draw = fr.LayerDraw(img)
    # Course and mortar texture of the material bake rides on the wall face as a faint high-pass.
    lum = np.asarray(img.convert('L'), np.float32) / 255.0
    micro = np.clip((lum - fr.blur(lum, 4.0)) * 0.25, -0.05, 0.05)
    draw.set_base(fr.H_WALL + micro)
    # Concrete plinth: 0.3 m buried + HOUSE_PLINTH_M, with a shadow line under the brick.
    rect_m(draw, 0, 0, 0, 0, length, 0.85, hexc(CONCRETE), fr.H_PLINTH)
    rect_m(draw, 0, 0, 0, 0.80, length, 0.05, hexc(shade(CONCRETE, 0.78)), fr.H_JOINT)
    rect_m(draw, 0, 0, 0, 0.85, length, 0.03, hexc(shade(wall, 0.72)), fr.H_JOINT)
    # Cornice band under the eave and the corner pilasters, in the trim colour.
    if trim:
        rect_m(draw, 0, 0, 0, WALL_H_M - 0.45, length, 0.45, hexc(trim), fr.H_TRIM)
        for c in range(int(length / 0.2) + 1):                      # dentils, as on the photographs
            rect_m(draw, 0, 0, c * 0.2 + 0.05, WALL_H_M - 0.30, 0.1, 0.12, hexc(shade(trim, 0.70)), fr.H_JOINT)
        for side in (0, 1):
            x = 0.0 if side == 0 else length - 0.54
            rect_m(draw, 0, 0, x, 0.85, 0.54, WALL_H_M - 0.85, hexc(trim), fr.H_PROUD)
            for r in range(int((WALL_H_M - 0.85) / 0.154) + 1):      # the darker checker of the pilasters
                if r % 2 == 0:
                    rect_m(draw, 0, 0, x + 0.27, 0.85 + r * 0.154, 0.27, 0.142, hexc(shade(trim, 0.76)), fr.H_TRIM)
    elif name == 'red-brick':
        rect_m(draw, 0, 0, 0, WALL_H_M - 0.45, length, 0.45, hexc(shade(wall, 0.78)), fr.H_TRIM)
    lintel = trim or (shade(wall, 0.70) if name == 'red-brick' else None)
    frame = shade(WHITE, 0.9) if name == 'red-brick' else WHITE
    big = name == 'modern-2000s'
    if wall_index == 0:
        # Street wall: the door at 3.3 m, two windows to its right (where build_data.py put them).
        rect_m(draw, 0, 0, 2.58, 0.85, 1.44, 0.08, hexc(shade(CONCRETE, 1.12)), fr.H_SILL)   # doorstep, centred on the door (3.30 m)
        rect_m(draw, 0, 0, 2.74, 0.85, 1.12, 2.22, hexc(lintel), fr.H_TRIM)
        rect_m(draw, 0, 0, 2.82, DOOR_BOTTOM_M, 0.96, DOOR_FRAME_H_M, hexc(frame), fr.H_WALL)
        rect_m(draw, 0, 0, 2.90, 0.85, 0.80, 2.06, hexc(WOOD), fr.H_FRAME + 0.05)
        rect_m(draw, 0, 0, 3.02, 0.9 + 1.5, 0.56, 0.42, hexc(shade(WOOD, 0.72)), fr.H_FRAME + 0.12)
        rect_m(draw, 0, 0, 3.02, 0.9 + 0.95, 0.56, 0.42, hexc(shade(WOOD, 0.72)), fr.H_FRAME + 0.12)
        rect_m(draw, 0, 0, 3.56, 0.9 + 1.0, 0.05, 0.16, hexc(GAS), fr.H_PROUD)
        if big:
            window(draw, 0, 0, 5.55, 1.1, 1.5, lintel)
            window(draw, 0, 0, 7.3, 1.5, 1.5, lintel)
        else:
            window(draw, 0, 0, 5.55, 1.1, 1.2, lintel, shutter)
            window(draw, 0, 0, 7.45, 1.1, 1.2, lintel, shutter)
        if gas:
            rect_m(draw, 0, 0, 0.54, WALL_H_M - 0.62, length - 1.08, 0.06, hexc(GAS), fr.H_PROUD)
            rect_m(draw, 0, 0, 1.6, 1.9, 0.06, WALL_H_M - 0.62 - 1.9, hexc(GAS), fr.H_PROUD)
            rect_m(draw, 0, 0, 1.44, 1.55, 0.38, 0.38, hexc(shade(GAS, 0.9)), fr.H_PROUD)
    else:
        centres = (2.8, 7.2) if wall_index == 1 else (2.4, 5.6)
        for c in centres:
            window(draw, 0, 0, c - (0.75 if big else 0.55), 1.5 if big else 1.1, 1.5 if big else 1.2,
                   lintel, shutter)
    return img, draw.heights()


ROW_H = int(WALL_H_M * PX_M) + GUTTER


def cell_origin(row, wall):
    """Top-left texel of wall `wall` in the row of house type `row`; size is WALLS_M[wall] x WALL_H_M at PX_M."""
    return (GUTTER + sum(int(WALLS_M[k] * PX_M) + GUTTER for k in range(wall)), GUTTER + row * ROW_H)


def u_span(tx, tz, nx, nz, u0, u1):
    """(u at the wall's start p0 = c - t*half, u at its end p1) so the texture reads left to right from outside.

    Seen from outside (normal n, y up) the right-hand direction is (nz, -nx). When the wall's tangent t
    points that way the wall runs p0 -> p1 left to right; otherwise p0 is on the right and u must be reversed.
    """
    return (u0, u1) if tx * nz - tz * nx >= 0 else (u1, u0)


def dilate_gutters(canvas, filled):
    """Fill every texel outside the wall cells with the nearest texel of the nearest cell (D12).

    `filled` is a bool mask of wall texels. Cells share one column grid and one row grid, so nearest-edge
    replication per axis is exact: no black gutter reaches a wall edge under trilinear/REPEAT sampling.
    """
    def nearest(inside):
        idx = np.flatnonzero(inside)
        pos = np.arange(len(inside))
        at = np.clip(np.searchsorted(idx, pos), 1, len(idx) - 1)
        left, right = idx[at - 1], idx[at]
        return np.where(pos - left <= right - pos, left, right)
    xs = nearest(filled.any(axis=0))
    ys = nearest(filled.any(axis=1))
    return canvas[np.ix_(ys, xs)]


def build(materials):
    """The atlas image alone (see build_with_relief for its nha companion)."""
    return build_with_relief(materials)[0]


def build_with_relief(materials):
    """(atlas image, nha RGBA array) drawn from one layout."""
    canvas = np.zeros((ATLAS_H, ATLAS_W, 3), np.uint8)
    nha = np.zeros((ATLAS_H, ATLAS_W, 4), np.uint8)
    filled = np.zeros((ATLAS_H, ATLAS_W), bool)
    assert GUTTER + sum(int(m * PX_M) + GUTTER for m in WALLS_M) <= ATLAS_W
    assert GUTTER + ROW_H * len(TYPES) <= ATLAS_H
    for index, spec in enumerate(TYPES):
        for wall_index in range(3):
            x, y = cell_origin(index, wall_index)
            img, height = draw_wall(spec, materials, wall_index)
            img = np.asarray(img)
            canvas[y:y + img.shape[0], x:x + img.shape[1]] = img
            nha[y:y + img.shape[0], x:x + img.shape[1]] = fr.relief(height, **RELIEF)
            filled[y:y + img.shape[0], x:x + img.shape[1]] = True
    return Image.fromarray(dilate_gutters(canvas, filled)), dilate_gutters(nha, filled)


# Relief scales for 32 px/m: cavity radii of a joint, a frame bar and a window reveal.
RELIEF = dict(radii=(1.0, 3.0, 8.0), gains=(1.6, 1.2, 0.9), strength=3.0)
GLASS_COLOURS = (GLASS, GLASS_HIGHLIGHT)


def opening_iou(atlas, nha):
    """IoU of the glass openings in the nha height layer with the glass-coloured pixels of the atlas."""
    return fr.mask_iou(fr.opening_mask(nha), fr.colour_mask(np.asarray(atlas), GLASS_COLOURS))


MIN_OPENING_IOU = 0.98
GAME_WALL_MAPS = ('brick-red', 'brick-white', 'panel-gray')   # what build_glb.py maps with REPEAT


def game_map(work, stem):
    """The file build_glb.py maps for this wall texture."""
    order = ('png', 'jpg') if stem == 'panel-gray' else ('jpg', 'png')   # as TEXTURE_IMAGES in build_glb.py
    for candidate in (work / f'{stem}.{ext}' for ext in order):
        if candidate.exists():
            return candidate
    sys.exit(f'{work}/{stem}.png is missing: run build_data.py (build_brick_textures.py) first')


def seam_report(work):
    """seam_ratio (x, y) of every wall map the game takes; threshold shared with build_brick_textures.py."""
    from build_brick_textures import seam_ratio
    report = {}
    for stem in GAME_WALL_MAPS:
        path = game_map(work, stem)
        gray = np.asarray(Image.open(path).convert('RGB')).astype(np.float64).mean(axis=2)
        report[stem] = (path, seam_ratio(gray, axis=1)[0], seam_ratio(gray, axis=0)[0])
    return report


def check_seams(work):
    from build_brick_textures import MAX_SEAM_RATIO
    bad = []
    for stem, (path, x, y) in seam_report(work).items():
        print(f'seam_ratio {stem}: x {x:.2f} y {y:.2f} ({path.name})')
        if max(x, y) > MAX_SEAM_RATIO:
            bad.append(f'{path} seam_ratio x {x:.2f} y {y:.2f} above {MAX_SEAM_RATIO}')
    if bad:
        sys.exit('\n'.join(bad))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('--out', required=True, help='directory for house-facades.png (OKHTYRKA_WORK)')
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as tmp:
        materials = Path(tmp) if args.check else Path(args.out) / 'materials'
        subprocess.run(['bun', str(Path(__file__).with_name('build_materials.mjs')),
                        str(materials)], check=True)
        atlas, nha = build_with_relief(materials)
        if args.check:
            for texture in materials.iterdir():
                current = Path(args.out) / 'materials' / texture.name
                if not current.exists() or texture.read_bytes() != current.read_bytes():
                    sys.exit(f'{current} is out of date')
    if args.check:
        check_seams(Path(args.out))
    path = Path(args.out) / 'house-facades.png'
    nha_file = fr.nha_path(path)
    digest = hashlib.sha256(atlas.tobytes()).hexdigest()
    iou = opening_iou(atlas, nha)
    if iou < MIN_OPENING_IOU:
        sys.exit(f'opening IoU {iou:.4f} below {MIN_OPENING_IOU}')
    if args.check:
        if not path.exists() or hashlib.sha256(np.asarray(Image.open(path).convert('RGB')).tobytes()).hexdigest() != digest:
            sys.exit(f'{path} differs from what this script draws: rerun without --check')
        if nha_file.exists():
            if not np.array_equal(fr.read_nha(nha_file), nha):
                sys.exit(f'{nha_file} differs from what this script draws: rerun without --check')
        else:
            print(f'warning: {nha_file.name} not generated yet (rerun without --check)')
        print(f'house-facades.png is current ({atlas.size[0]}x{atlas.size[1]}, sha256 {digest[:12]}, opening IoU {iou:.4f})')
        return
    path.parent.mkdir(parents=True, exist_ok=True)
    atlas.save(path, 'PNG', optimize=True)
    fr.write_nha(nha_file, nha)
    print(f'{path} {atlas.size[0]}x{atlas.size[1]} {path.stat().st_size // 1024} kB sha256 {digest[:12]}')
    print(f'{nha_file} {nha_file.stat().st_size // 1024} kB opening IoU {iou:.4f}')


if __name__ == '__main__':
    main()
