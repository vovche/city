# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "pillow"]
# ///
"""Skies of the game from panoramas of Poly Haven (CC0).

    uv run app/tools/sky/pack-sky.py <folder with one folder per panorama>

A panorama folder holds `game_4k.jpg` (the picture as it shall look on the screen, 4096 x 2048,
equirectangular) and `<name>_2k.hdr` (its light, linear). For every hour this writes
  app/public/assets/sky/<hour>-4k.webp, -2k.webp   the upper half (night: 2k only); the sun in the middle column
  app/src/render/light/sky-numbers.ts              ambient light and mean colours
The picture is turned and gently stretched so that its sun stands where the game has it.
"""
import math
import re
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter

APP = Path(__file__).resolve().parents[2]
PICTURES = APP / "public/assets/sky"
NUMBERS = APP / "src/render/light/sky-numbers.ts"

# azimuth, elevation: sun of the game, degrees; u, height: its place in the panorama.
# ambient: light of the open sky on level ground, exposed; tint: white balance of that light.
# glow: colour of the air around the sun; haze: the lowest sky against that of the picture.
# stars=False: takes them out, the shader draws sharp ones.
HOURS = {
    "day": dict(
        name="kloofendal_48d_partly_cloudy_puresky", azimuth=128.66, elevation=42.0,
        u=0.59515, height=47.88, ambient=0.667, tint=(1.04, 1.0, 0.9),
        glow=(1.05, 1.0, 0.88), quality=94, haze=(0.95, 1.08, 1.2),
    ),
    "dusk": dict(
        name="kloppenheim_06_puresky", azimuth=292.0, elevation=8.0,
        u=0.61304, height=4.66, ambient=0.42, tint=(1.0, 1.0, 1.0),
        glow=(1.0, 0.58, 0.2), quality=94, haze=(1.0, 1.0, 1.0),
    ),
    "night": dict(
        name="kloppenheim_02_puresky", azimuth=128.66, elevation=26.0,
        u=0.59905, height=17.01, ambient=0.14, tint=(0.8, 0.95, 1.2),
        glow=(0.7, 1.0, 1.5), quality=96, haze=(1.0, 1.0, 1.0), stars=False,
    ),
}
LUMA = np.array([0.2126, 0.7152, 0.0722])

# The tone curve of src/render/light/tone.ts, to be able to run it backwards.
BEND, KNEE, KEEP_HUE = 0.444, 0.8, 0.3


def press(x):
    t = x / (1 + BEND * x)
    over = np.maximum(t - KNEE, 0) / (1 - KNEE)
    return np.minimum(t, KNEE) + (1 - KNEE) * over / (1 + over)


def toned(x):
    top = np.maximum(x.max(-1, keepdims=True), 1e-6)
    return (1 - KEEP_HUE) * press(x) + KEEP_HUE * x * press(top) / top


def untoned(c):
    """Light that `toned` turns into c, by a few rounds of correction."""
    c = np.minimum(c, 0.93)
    x = c / (1 - BEND * c)
    for _ in range(12):
        x = x * np.clip(c / np.maximum(toned(x), 1e-6), 0.5, 2)
    return x


def to_linear(s):
    return np.where(s > 0.04045, ((s + 0.055) / 1.055) ** 2.4, s / 12.92)


def to_srgb(c):
    return np.where(c > 0.0031308, 1.055 * np.maximum(c, 1e-9) ** (1 / 2.4) - 0.055, c * 12.92)


def read_hdr(path):
    data = path.read_bytes()
    end = data.index(b"\n\n") + 2
    line = data.index(b"\n", end)
    height, width = map(int, re.match(rb"-Y (\d+) \+X (\d+)", data[end:line]).groups())
    at = line + 1
    out = np.zeros((height, width, 4), np.uint8)
    for y in range(height):
        assert data[at] == 2 and data[at + 1] == 2, "only run-length coded rows"
        at += 4
        for channel in range(4):
            x = 0
            while x < width:
                n = data[at]
                if n > 128:
                    out[y, x : x + n - 128, channel] = data[at + 1]
                    x += n - 128
                    at += 2
                else:
                    out[y, x : x + n, channel] = np.frombuffer(data, np.uint8, n, at + 1)
                    x += n
                    at += n + 1
    scale = np.ldexp(1.0, out[..., 3].astype(int) - 136) * (out[..., 3] > 0)
    return ((out[..., :3] + 0.5) * scale[..., None]).astype(np.float32)


def stretch(elevation, hour):
    """Elevation in the panorama of an elevation in the game: the sun moves, the zenith stays."""
    fine = np.linspace(-20, 110, 1301)
    game, picture = hour["elevation"], hour["height"]
    bent = np.where(fine < game, fine * picture / game,
                    90 - (90 - fine) * (90 - picture) / (90 - game))
    window = np.hanning(41)  # rounds the bend over 4 degrees
    bent = np.convolve(np.pad(bent, 20, mode="edge"), window / window.sum(), mode="valid")
    return np.interp(elevation, fine, bent)


def sample(image, u, v):
    """Bilinear, u wraps, v clamps."""
    h, w = image.shape[:2]
    x, y = u * w - 0.5, np.clip(v * h - 0.5, 0, h - 1)
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = (x - x0)[..., None].astype(np.float32), (y - y0)[..., None].astype(np.float32)
    x1, y1 = (x0 + 1) % w, np.minimum(y0 + 1, h - 1)
    x0 %= w
    return ((image[y0, x0] * (1 - fx) + image[y0, x1] * fx) * (1 - fy)
            + (image[y1, x0] * (1 - fx) + image[y1, x1] * fx) * fy)


def upper_half(image, hour, width):
    """Rows from the zenith to the horizon, the sun in the middle column."""
    height = width // 4
    u = (np.arange(width) + 0.5) / width - 0.5 + hour["u"]
    game = 90 - (np.arange(height) + 0.5) / height * 90
    v = (90 - stretch(game, hour)) / 180
    return sample(image, *np.broadcast_arrays(u[None, :], v[:, None]))


def directions(hour, width):
    """East, up, south of every pixel of an upper half, and its solid angle."""
    height = width // 4
    azimuth = ((np.arange(width) + 0.5) / width - 0.5) * 2 * math.pi + math.radians(hour["azimuth"])
    elevation = (1 - (np.arange(height) + 0.5) / height) * math.pi / 2
    a, e = np.meshgrid(azimuth, elevation)
    d = np.stack([np.sin(a) * np.cos(e), np.sin(e), -np.cos(a) * np.cos(e)], -1)
    return d, np.cos(e) * (2 * math.pi / width) * (math.pi / 2 / height)


def towards(hour):
    a, e = math.radians(hour["azimuth"]), math.radians(hour["elevation"])
    return np.array([math.sin(a) * math.cos(e), math.sin(e), -math.cos(a) * math.cos(e)])


# Spherical harmonics up to the second order and what a matte surface keeps of them, over pi.
SCALE = np.array([0.282095, *[0.488603] * 3, 1.092548, 1.092548, 0.315392, 1.092548, 0.546274])
MATTE = np.array([1, *[2 / 3] * 3, *[1 / 4] * 5])
UP = np.array([[0.0, 1.0, 0.0]])


def basis(d):
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    return np.stack([np.ones_like(x), y, z, x, x * y, y * z, 3 * z * z - 1, x * z, x * x - y * y], -1)


def ambient(light, d, solid, hour):
    """Nine colours in the order of `uAmbient`: light of the sky by direction of a matte surface."""
    parts = np.einsum("hwk,hwc,hw->kc", basis(d), light, solid) * (SCALE**2 * MATTE)[:, None]
    parts *= np.array(hour["tint"])
    return parts * hour["ambient"] / ((basis(UP) @ parts)[0] @ LUMA)


def fit(light, d, solid, hour):
    """Zenith, horizon and halo of `skyAt` (sky-model.ts) that come closest to the picture."""
    sun = towards(hour)
    band = (1 - d[..., 1]) ** 4
    near = np.maximum(d @ sun, 0)
    # The haze of the far land has the colour of the lowest sky, seen away from the sun.
    low = (d[..., 1] > 0.02) & (d[..., 1] < 0.12) & (near < 0.7)
    horizon = light[low].mean(0) * np.array(hour["haze"])
    glow = (0.35 * near**6 + 0.65 * near**48) * (0.35 + 0.65 * band)
    weight = np.sqrt(solid).ravel()[:, None]
    parts = np.stack([1 - band, glow], -1).reshape(-1, 2) * weight
    rest = (light - horizon * band[..., None]).reshape(-1, 3) * weight
    zenith, halo = np.maximum(np.linalg.lstsq(parts, rest, rcond=None)[0], 0)
    # The camera shows the air around the sun white; its light is that of the sun.
    warm = np.array(hour["glow"])
    return zenith, horizon, warm * (halo @ LUMA) / (warm @ LUMA)


HEAD = """// Written by tools/sky/pack-sky.py from panoramas of the sky: do not edit.
import type { Rgb } from './sky-model';

export interface SkyNumbers {
  /** Towards the sun or the moon: east, up, south. */
  towards: Rgb;
  /** Mean colours of the picture for `skyAt`, exposed. */
  zenith: Rgb;
  horizon: Rgb;
  halo: Rgb;
  /** Light of the sky by direction of a matte surface, nine parts, exposed. */
  ambient: readonly Rgb[];
}
"""


def main(source):
    PICTURES.mkdir(parents=True, exist_ok=True)
    text = [HEAD]
    rgb = lambda c: "[" + ", ".join(f"{v:.4g}" for v in c) + "]"
    for name, hour in HOURS.items():
        folder = source / hour["name"]
        picture = np.asarray(Image.open(folder / "game_4k.jpg").convert("RGB")).astype(np.float32) / 255
        wanted = np.minimum(to_linear(upper_half(picture, hour, 4096)), 0.93).astype(np.float32)
        light = untoned(wanted)
        # The shader reads light = p / (1 - BEND * p): the steps of 8 bits stay where the eye is.
        packed = to_srgb(np.minimum(light / (1 + BEND * light), 1))
        full = Image.fromarray((packed * 255 + 0.5).astype(np.uint8))
        sizes = ((4096, "4k"), (2048, "2k"))
        if not hour.get("stars", True):
            full = full.filter(ImageFilter.MedianFilter(9)).filter(ImageFilter.GaussianBlur(2))
            sizes = sizes[1:]  # nothing sharp is left
        for size, label in sizes:
            path = PICTURES / f"{name}-{label}.webp"
            scaled = full if size == 4096 else full.resize((size, size // 4), Image.LANCZOS)
            scaled.save(path, quality=hour["quality"], method=5)
            print(path.name, path.stat().st_size, "bytes", flush=True)
        back = to_linear(np.asarray(full).astype(np.float32) / 255)
        error = np.abs(to_srgb(toned(back / (1 - BEND * back))) - to_srgb(wanted))
        print("  packed and shown again, error in steps of 255:", round(float(error.mean() * 255), 2))

        small = light.reshape(256, 4, 1024, 4, 3).mean((1, 3))
        d, solid = directions(hour, 1024)
        sun = towards(hour)
        zenith, horizon, halo = fit(small, d, solid, hour)
        seen = np.einsum("hwc,hw,hw->c", small, d[..., 1], solid) / math.pi
        print("  light of the shown picture on level ground", seen.round(3))
        hdr = upper_half(read_hdr(folder / f"{hour['name']}_2k.hdr"), hour, 1024)
        near = d @ sun
        ring = (near > math.cos(math.radians(9))) & (near < math.cos(math.radians(5)))
        hdr[near > math.cos(math.radians(5))] = np.median(hdr[ring], 0)
        parts = ambient(hdr, d, solid, hour)
        print("  ambient of level ground", (basis(UP) @ parts)[0].round(3), flush=True)
        text += [f"export const {name.upper()}_NUMBERS: SkyNumbers = {{", f"  towards: {rgb(sun)},",
                 f"  zenith: {rgb(zenith)},", f"  horizon: {rgb(horizon)},", f"  halo: {rgb(halo)},",
                 "  ambient: [", *(f"    {rgb(c)}," for c in parts), "  ],", "};"]
    NUMBERS.write_text("\n".join(text) + "\n", encoding="utf8", newline="\n")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
