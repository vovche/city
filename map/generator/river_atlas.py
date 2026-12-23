"""Procedural textures for the Okhtyrka river valley (river worker 'river').

One RGBA card atlas (4 x 2 cells of 256 x 512 px = 1024 x 1024) and five seamless ground/prop
maps, all deterministic numpy/PIL (no external art, no per-spot work):

    river-atlas.png              reed clump, sedge tussock, 2 wildflower clusters, willow crown,
                                 alder crown, meadow grass tuft, undergrowth bush
    ground-detail-meadow.png     grey grass mottling (multiplies the green_meadow_* tints)
    ground-detail-flowers.png    meadow with wildflower specks (RGB, 6 m tile)
    ground-detail-path-gravel.png / ground-detail-path-dirt.png  footpath surfaces
    river-wood.png               weathered planks for piers, footbridges and benches

Cell order is part of the contract (cell_uv). Run `python river_atlas.py <out-dir>` to write
the maps for inspection; build_data.py calls `build(ROOT)`.
"""
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

CELL_W, CELL_H = 256, 512
COLS, ROWS = 4, 2
ATLAS_W, ATLAS_H = CELL_W * COLS, CELL_H * ROWS
PAD_PX = 6
SS = 2  # cell supersampling before downsample

CELLS = ('reed', 'sedge', 'flowers_white', 'flowers_purple',
         'willow', 'alder', 'grass_tuft', 'bush')
CELL_INDEX = {name: i for i, name in enumerate(CELLS)}


def cell_uv(name):
    """(u0, u1, v0, v1) of one card cell in glTF UV space (v up), padded for mip bleed."""
    index = CELL_INDEX[name]
    col, row = index % COLS, index // COLS
    x0, x1 = col * CELL_W + PAD_PX, (col + 1) * CELL_W - PAD_PX
    y0, y1 = row * CELL_H + PAD_PX, (row + 1) * CELL_H - PAD_PX
    return (x0 / ATLAS_W, x1 / ATLAS_W, 1.0 - y1 / ATLAS_H, 1.0 - y0 / ATLAS_H)


def _cell_canvas():
    return Image.new('RGBA', (CELL_W * SS, CELL_H * SS), (0, 0, 0, 0))


def _done(canvas):
    img = canvas.resize((CELL_W, CELL_H), Image.LANCZOS)
    # clear a 3 px transparent frame so mip filters never bleed into the neighbouring cell
    px = img.load()
    for x in range(CELL_W):
        for y in (0, 1, 2, CELL_H - 3, CELL_H - 2, CELL_H - 1):
            px[x, y] = (0, 0, 0, 0)
    for y in range(CELL_H):
        for x in (0, 1, 2, CELL_W - 3, CELL_W - 2, CELL_W - 1):
            px[x, y] = (0, 0, 0, 0)
    return img


def _rgba(rgb, a=255):
    return (int(rgb[0]), int(rgb[1]), int(rgb[2]), a)


def _reed(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    d.polygon([(W * 0.12, H), (W * 0.88, H), (W * 0.80, H * 0.46), (W * 0.67, H * 0.14),
               (W * 0.5, H * 0.05), (W * 0.36, H * 0.17), (W * 0.22, H * 0.50)],
              fill=(62, 92, 46, 255))
    for _ in range(84):
        x0 = W * (0.5 + rng.uniform(-0.26, 0.26)) + rng.uniform(-8, 8)
        lean = rng.uniform(-0.16, 0.16)
        top = H * rng.uniform(0.06, 0.42)
        g = int(rng.uniform(84, 126))
        col = _rgba((g - 24, g + 2, 46 + rng.randint(0, 16)))
        mid = ((x0 + W * lean * 0.35), H * 0.62)
        end = (x0 + W * lean, top)
        w = int(rng.uniform(11, 19))
        d.line([(x0, H), mid, end], fill=col, width=w, joint='curve')
        if rng.random() < 0.55:  # seed head
            hx, hy = end
            r = rng.uniform(11, 18)
            d.ellipse([hx - r * 0.55, hy - r * 1.8, hx + r * 0.55, hy + r * 0.5],
                      fill=_rgba((142, 112, 68, 235)))
        if rng.random() < 0.8:  # long blade leaf
            bx, by = x0, H * rng.uniform(0.55, 0.85)
            tip = (bx + rng.uniform(-110, 110), by - rng.uniform(90, 240))
            d.line([(bx, by), tip], fill=_rgba((76, 104, 50)), width=int(rng.uniform(9, 16)))
    return _done(img)


def _sedge(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    d.polygon([(W * 0.25, H), (W * 0.75, H), (W * 0.86, H * 0.40), (W * 0.64, H * 0.19),
               (W * 0.5, H * 0.15), (W * 0.34, H * 0.24), (W * 0.14, H * 0.44)], fill=(58, 88, 44, 255))
    for _ in range(170):
        bx = W * (0.5 + rng.uniform(-0.14, 0.14))
        spread = rng.uniform(-1.0, 1.0)
        reach = rng.uniform(0.22, 0.48) * W
        height = rng.uniform(0.35, 0.80) * H
        tip = (bx + spread * reach, H - height)
        ctrl = (bx + spread * reach * 0.35, H - height * 1.12)
        pts = []
        for t in np.linspace(0, 1, 10):
            x = (1 - t) ** 2 * bx + 2 * (1 - t) * t * ctrl[0] + t * t * tip[0]
            y = (1 - t) ** 2 * H + 2 * (1 - t) * t * ctrl[1] + t * t * tip[1]
            pts.append((x, y))
        g = int(rng.uniform(78, 122))
        d.line(pts, fill=_rgba((g - 26, g + 4, 44 + rng.randint(0, 16))), width=int(rng.uniform(10, 17)),
               joint='curve')
    for _ in range(6):  # a few brown seed spikes
        x0 = W * (0.5 + rng.uniform(-0.1, 0.1))
        y0 = H * rng.uniform(0.25, 0.5)
        d.line([(x0, H), (x0 + rng.uniform(-30, 30), y0)], fill=_rgba((112, 128, 68)), width=8)
        d.ellipse([x0 - 7, y0 - 30, x0 + 7, y0 + 10], fill=_rgba((128, 104, 68, 230)))
    return _done(img)


def _flowers(rng, head_colours, accent):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    d.polygon([(W * 0.14, H), (W * 0.86, H), (W * 0.88, H * 0.34), (W * 0.72, H * 0.22),
               (W * 0.5, H * 0.18), (W * 0.28, H * 0.23), (W * 0.12, H * 0.36)], fill=(50, 78, 40, 255))
    for _ in range(52):  # stems and leaves
        bx = rng.uniform(W * 0.10, W * 0.90)
        top_x = bx + rng.uniform(-28, 28)
        top_y = rng.uniform(H * 0.16, H * 0.58)
        d.line([(bx, H), ((bx + top_x) / 2 + rng.uniform(-14, 14), (H + top_y) / 2), (top_x, top_y)],
               fill=_rgba((60, 90, 44)), width=int(rng.uniform(7, 11)), joint='curve')
        for _k in range(2):
            ly = rng.uniform(top_y + 40, H - 20)
            lx = bx + rng.uniform(-18, 18)
            d.ellipse([lx - 20, ly - 11, lx + 20, ly + 11], fill=_rgba((64, 94, 46)))
    for _ in range(46):  # flower heads
        bx = rng.uniform(W * 0.12, W * 0.88)
        top_y = rng.uniform(H * 0.14, H * 0.55)
        col = head_colours[rng.randint(0, len(head_colours) - 1)]
        d.line([(bx + rng.uniform(-20, 20), H), (bx, top_y)], fill=_rgba((60, 90, 44)), width=8)
        r = rng.uniform(12, 19)
        for a in range(6):  # petals
            ang = a * math.tau / 5 + rng.uniform(0, 0.5)
            px, py = bx + math.cos(ang) * r * 0.75, top_y + math.sin(ang) * r * 0.75
            d.ellipse([px - r * 0.55, py - r * 0.55, px + r * 0.55, py + r * 0.55], fill=_rgba(col, 250))
        d.ellipse([bx - r * 0.38, top_y - r * 0.38, bx + r * 0.38, top_y + r * 0.38], fill=_rgba(accent, 255))
    return _done(img)


def _willow(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    for _ in range(380):
        sx = W * (0.5 + rng.uniform(-0.22, 0.22))
        sy = H * rng.uniform(0.03, 0.26)
        drift = rng.uniform(-1.0, 1.0)
        drop = rng.uniform(0.42, 0.96) * H
        reach = rng.uniform(0.08, 0.44) * W
        pts = []
        for t in np.linspace(0, 1, 16):
            x = sx + drift * reach * (t ** 0.8) + math.sin(t * 5 + sx) * 7
            y = sy + drop * (1 - (1 - t) ** 1.6)
            pts.append((x, y))
        g = int(rng.uniform(86, 126))
        col = _rgba((g - 28, g + 4, int(g * 0.48)), int(rng.uniform(210, 255)))
        w = int(rng.uniform(7, 12))
        d.line(pts, fill=col, width=w, joint='curve')
        # small hanging leaves along the strand
        for k in range(4, 16, 2):
            x, y = pts[k]
            lx = x + rng.uniform(-6, 6)
            ly = y + rng.uniform(0, 9)
            d.ellipse([lx - 4, ly - 7, lx + 4, ly + 6],
                      fill=_rgba((g - 34, g - 2, int(g * 0.44)), 240))
    # denser crown top so it reads as one mass from below
    for _ in range(160):
        cx = W * (0.5 + rng.normal(0, 0.18))
        cy = H * rng.uniform(0.04, 0.30)
        r = rng.uniform(12, 26)
        d.ellipse([cx - r, cy - r * 0.6, cx + r, cy + r * 0.6], fill=_rgba((70, 102, 54, 245)))
    return _done(img).filter(ImageFilter.GaussianBlur(0.3))


def _alder(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    for _ in range(16):  # branch skeleton
        bx, by = W * 0.5 + rng.uniform(-20, 20), H
        tx, ty = W * (0.5 + rng.uniform(-0.3, 0.3)), H * rng.uniform(0.2, 0.5)
        d.line([(bx, by), (tx, ty)], fill=_rgba((72, 58, 42)), width=int(rng.uniform(5, 10)))
    for _ in range(520):
        ang = rng.uniform(0, math.tau)
        rad = math.sqrt(rng.random())
        cx = W * 0.5 + math.cos(ang) * rad * W * 0.42
        cy = H * 0.50 + math.sin(ang) * rad * H * 0.44
        if not (W * 0.06 < cx < W * 0.94 and H * 0.035 < cy < H * 0.96):
            continue
        r = rng.uniform(8, 21)
        g = int(rng.uniform(74, 114))
        d.ellipse([cx - r, cy - r * 0.78, cx + r, cy + r * 0.78],
                  fill=_rgba((g - 34, g + 6, int(g * 0.50)), int(rng.uniform(210, 250))))
    return _done(img).filter(ImageFilter.GaussianBlur(0.3))


def _grass_tuft(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    d.polygon([(W * 0.18, H), (W * 0.82, H), (W * 0.76, H * 0.36), (W * 0.5, H * 0.12), (W * 0.24, H * 0.4)],
              fill=(80, 106, 54, 255))
    for _ in range(120):
        bx = W * (0.5 + rng.uniform(-0.22, 0.22))
        tipx = bx + rng.uniform(-0.32, 0.32) * W
        tipy = H * rng.uniform(0.12, 0.55)
        g = int(rng.uniform(92, 138))
        d.line([(bx, H), ((bx + tipx) / 2 + rng.uniform(-12, 12), (H + tipy) / 2), (tipx, tipy)],
               fill=_rgba((g - 30, g - 2, 44)), width=int(rng.uniform(9, 15)), joint='curve')
        if rng.random() < 0.3:
            d.ellipse([tipx - 6, tipy - 22, tipx + 6, tipy + 6], fill=_rgba((170, 146, 84, 235)))
    return _done(img)


def _bush(rng):
    img = _cell_canvas()
    d = ImageDraw.Draw(img)
    W, H = CELL_W * SS, CELL_H * SS
    for _ in range(70):  # twigs fanning up
        bx = W * (0.5 + rng.uniform(-0.12, 0.12))
        tipx = bx + rng.uniform(-0.42, 0.42) * W
        tipy = H * rng.uniform(0.16, 0.72)
        d.line([(bx, H), ((bx + tipx) / 2 + rng.uniform(-20, 20), (H + tipy) / 2), (tipx, tipy)],
               fill=_rgba((74, 62, 44)), width=int(rng.uniform(4, 8)), joint='curve')
    for _ in range(300):
        ang = rng.uniform(0, math.tau)
        rad = math.sqrt(rng.random())
        cx = W * 0.5 + math.cos(ang) * rad * W * 0.42
        cy = H * 0.55 + math.sin(ang) * rad * H * 0.42
        if not (0 < cx < W and H * 0.12 < cy < H):
            continue
        r = rng.uniform(6, 15)
        g = int(rng.uniform(66, 98))
        d.ellipse([cx - r, cy - r * 0.7, cx + r, cy + r * 0.7], fill=_rgba((g - 20, g + 18, int(g * 0.45)), 225))
    return _done(img)


def _write_cells():
    rng = np.random.RandomState(20261216)
    atlas = Image.new('RGBA', (ATLAS_W, ATLAS_H), (0, 0, 0, 0))
    makers = {
        'reed': lambda: _reed(rng),
        'sedge': lambda: _sedge(rng),
        'flowers_white': lambda: _flowers(rng, [(232, 226, 204), (224, 214, 184), (220, 198, 92)], (206, 164, 66)),
        'flowers_purple': lambda: _flowers(rng, [(148, 116, 180), (184, 156, 198), (218, 192, 92)], (198, 164, 66)),
        'willow': lambda: _willow(rng),
        'alder': lambda: _alder(rng),
        'grass_tuft': lambda: _grass_tuft(rng),
        'bush': lambda: _bush(rng),
    }
    for name in CELLS:
        col, row = CELL_INDEX[name] % COLS, CELL_INDEX[name] // COLS
        atlas.paste(makers[name](), (col * CELL_W, row * CELL_H))
    return atlas


def _fft_noise(rng, size, beta=0.7, aniso_x=1.0):
    fy = np.fft.fftfreq(size)[:, None] * aniso_x
    fx = np.fft.rfftfreq(size)[None, :]
    freq = np.sqrt(fx * fx + fy * fy)
    spec = rng.standard_normal(freq.shape) + 1j * rng.standard_normal(freq.shape)
    spec = spec / np.maximum(freq, 1.0 / size) ** beta
    spec[0, 0] = 0
    out = np.fft.irfft2(spec, s=(size, size))
    return out / max(out.std(), 1e-9)


def _meadow_detail():
    rng = np.random.RandomState(5101)
    low = _fft_noise(rng, 128, 1.0)
    grain = _fft_noise(rng, 128, 0.25)
    blades = _fft_noise(rng, 128, 0.9, aniso_x=0.35)
    d = 0.85 + 0.035 * low + 0.075 * grain + 0.06 * blades
    d = np.clip(d, 0.52, 1.0)
    return Image.fromarray(np.repeat((d * 255).astype(np.uint8)[:, :, None], 3, axis=2), 'RGB')


def _flowers_detail():
    rng = np.random.RandomState(5102)
    size = 256
    green = np.stack([54 + 10 * _fft_noise(rng, size, 0.9), 78 + 12 * _fft_noise(rng, size, 0.9),
                      42 + 8 * _fft_noise(rng, size, 0.9)], axis=2)
    speck = _fft_noise(rng, size, 0.2)
    green += speck[:, :, None] * 7.0
    img = Image.fromarray(np.clip(green, 0, 255).astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(img)
    palette = [(224, 218, 196), (216, 202, 126), (184, 160, 204), (206, 160, 176)]
    for _ in range(70):  # wrapped flower specks
        x, y = rng.randint(0, size), rng.randint(0, size)
        r = rng.uniform(1.4, 3.2)
        col = palette[rng.randint(0, len(palette))]
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                d.ellipse([x + ox - r, y + oy - r, x + ox + r, y + oy + r], fill=col)
    return img


def _path_gravel():
    rng = np.random.RandomState(5103)
    size = 256
    base = np.stack([96 + 11 * _fft_noise(rng, size, 0.6), 85 + 9 * _fft_noise(rng, size, 0.6),
                     68 + 8 * _fft_noise(rng, size, 0.6)], axis=2)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(img)
    for _ in range(260):  # wrapped pebbles
        x, y = rng.randint(0, size), rng.randint(0, size)
        r = rng.uniform(1.2, 3.8)
        tone = rng.randint(68, 134)
        col = (tone, int(tone * 0.93), int(tone * 0.82))
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                d.ellipse([x + ox - r, y + oy - r * 0.75, x + ox + r, y + oy + r * 0.75], fill=col)
    return img


def _path_dirt():
    rng = np.random.RandomState(5104)
    size = 256
    low = _fft_noise(rng, size, 1.1)
    grain = _fft_noise(rng, size, 0.3)
    ruts = _fft_noise(rng, size, 1.0, aniso_x=6.0)
    base = np.stack([106 + 12 * low + 8 * grain + 7 * ruts, 88 + 10 * low + 7 * grain + 5 * ruts,
                     64 + 8 * low + 5 * grain + 4 * ruts], axis=2)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(img)
    for _ in range(80):
        x, y = rng.randint(0, size), rng.randint(0, size)
        r = rng.uniform(1.0, 2.8)
        tone = rng.randint(120, 176)
        for ox in (-size, 0, size):
            for oy in (-size, 0, size):
                d.ellipse([x + ox - r, y + oy - r, x + ox + r, y + oy + r], fill=(tone, int(tone * 0.88), int(tone * 0.72)))
    return img


def _wood():
    rng = np.random.RandomState(5105)
    size = 128
    grain = _fft_noise(rng, size, 0.8, aniso_x=0.25)   # streaks along x
    fine = _fft_noise(rng, size, 0.2, aniso_x=0.3)
    base = np.stack([128 + 18 * grain + 8 * fine, 106 + 15 * grain + 6 * fine,
                     82 + 12 * grain + 5 * fine], axis=2)
    img = Image.fromarray(np.clip(base, 0, 255).astype(np.uint8), 'RGB')
    d = ImageDraw.Draw(img)
    boards = 6  # horizontal plank seams (across v)
    for k in range(boards):
        y = int(k * size / boards)
        d.line([(0, y), (size, y)], fill=(62, 50, 36), width=1)
        d.line([(0, y + 1), (size, y + 1)], fill=(168, 148, 118), width=1)
    return img


def build(root):
    root = Path(root)
    root.mkdir(parents=True, exist_ok=True)
    files = {
        'river-atlas.png': _write_cells(),
        'ground-detail-meadow.png': _meadow_detail(),
        'ground-detail-flowers.png': _flowers_detail(),
        'ground-detail-path-gravel.png': _path_gravel(),
        'ground-detail-path-dirt.png': _path_dirt(),
        'river-wood.png': _wood(),
    }
    sizes = {}
    for name, image in files.items():
        path = root / name
        if name in ('ground-detail-flowers.png', 'ground-detail-path-gravel.png',
                    'ground-detail-path-dirt.png', 'river-wood.png'):
            image = image.quantize(colors=128, method=Image.MEDIANCUT)
        image.save(path, optimize=True)
        sizes[name] = path.stat().st_size
    return sizes


if __name__ == '__main__':
    import sys
    out = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/river-atlas')
    result = build(out)
    print('wrote', result)
    atlas = Image.open(out / 'river-atlas.png')
    assert atlas.size == (ATLAS_W, ATLAS_H) and atlas.mode == 'RGBA'
    alpha = np.asarray(atlas)[..., 3]
    for name in CELLS:
        col, row = CELL_INDEX[name] % COLS, CELL_INDEX[name] // COLS
        cell = alpha[row * CELL_H:(row + 1) * CELL_H, col * CELL_W:(col + 1) * CELL_W]
        cover = float((cell > 128).mean())
        assert 0.05 < cover < 0.75, (name, cover)
        assert cell[0, :].max() == 0 and cell[-1, :].max() == 0, name
        print(f'{name:14s} cover {cover:.2f}  uv {tuple(round(v, 4) for v in cell_uv(name))}')
    for name in ('ground-detail-meadow.png', 'ground-detail-flowers.png', 'ground-detail-path-gravel.png',
                 'ground-detail-path-dirt.png', 'river-wood.png'):
        assert (out / name).exists()
    print('river_atlas self-check OK')
